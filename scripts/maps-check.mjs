import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
globalThis.ImageData = class {
  constructor(width, height) {
    Object.assign(this, { width, height, data: new Uint8ClampedArray(width * height * 4) });
  }
};
const bundle = await build({
  stdin: {
    contents: `
export * from "./src/worldgen/world";
export * from "./src/worldgen/shapeImage";
export * from "./src/catalog/missions";
export * from "./src/sim/checkDesign";
export { makeSettlementUnits } from "./src/sim/units";
export { campaignEnemies } from "./src/sim/campaignEnemies";
export * from "./src/sim/terrainSight";
export * from "./src/catalog/designedMaps";
export * from "./src/catalog/campaign";
export * from "./src/sim/campaign";
`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "no-renderer",
      setup(b) {
        b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {}" }));
      },
    },
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const {
  CHAPTERS,
  DIFFICULTIES,
  prepareMission,
  decodeShapeImage,
  registerShapeImage,
  SAMPLE_N,
  generateWorld,
  WORLD,
  isWater,
  groundZ,
  traceTerrainSight,
  MISSIONS,
  checkDesign,
  makeSettlementUnits,
  campaignEnemies,
  DESIGNED_MAPS,
} = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));

function checkAmbush(world) {
  const sight = { ok: false, bx: 0, by: 0 };
  for (const y of [3000, 3120, 3260, 3340]) {
    const river = { x: 450, y, z: 0 };
    if (!isWater(world, river.x, y)) throw Error("Ambush channel blocked at " + y);
    const floor = groundZ(world, river.x, y);
    for (const tank of world.layout.placements.column) {
      const unit = { ...tank, z: groundZ(world, tank.x, tank.y) };
      river.z = floor + 55;
      traceTerrainSight(world, unit, river, sight);
      if (sight.ok) throw Error("Exposed low approach at " + y);
      river.z = floor + 108;
      traceTerrainSight(world, unit, river, sight);
      if (!sight.ok) throw Error("Blocked pop-up at " + y);
    }
  }
}

function checkSquads(world, baseline) {
  const { plan, placements } = world.layout;
  for (const g of plan.groups) {
    if (g.formation !== "loose") continue;
    const squad = placements[g.id];
    for (const [i, p] of squad.entries()) {
      const original = baseline?.[g.id]?.[i];
      if (original && (p.x !== original.x || p.y !== original.y)) throw Error(g.id + " moved with difficulty");
      for (let j = 0; j < i; j++) {
        if (Math.hypot(p.x - squad[j].x, p.y - squad[j].y) < g.spacing) throw Error(g.id + " too close");
      }
    }
  }
}

const charts = process.argv.includes("--charts");
for (const map of DESIGNED_MAPS) {
  const index = CHAPTERS.findIndex((c) => c.sortie?.map === map);
  if (charts && index < 0) continue;
  try {
    const shape = map.profile?.shapeImage ?? MISSIONS[map.mission].profile.shapeImage;
    if (shape) {
      const bytes = await readFile(new URL("../public/" + shape.url, import.meta.url));
      const browser = await chromium.launch({ channel: "chrome" });
      try {
        const page = await browser.newPage();
        const rgba = await page.evaluate(
          async ([data, n]) => {
            const image = new Image();
            image.src = "data:image/png;base64," + data;
            await image.decode();
            const ctx = new OffscreenCanvas(n, n).getContext("2d");
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(image, 0, 0, n, n);
            return Array.from(ctx.getImageData(0, 0, n, n).data);
          },
          [bytes.toString("base64"), SAMPLE_N]
        );
        registerShapeImage(shape, decodeShapeImage(new Uint8ClampedArray(rgba), SAMPLE_N, shape));
      } finally {
        await browser.close();
      }
    }
    const world = generateWorld(map.seed, [], undefined, { ...MISSIONS[map.mission].profile, ...map.profile });
    checkDesign(world);
    checkSquads(world);
    const pool = campaignEnemies(world.layout.plan.chapter);
    if (pool) {
      for (const p of world.spawns) pool.check(p.kind, p.mount);
      for (const u of makeSettlementUnits(world)) pool.check(u.kind);
    }
    if (map.id === "s1m1") {
      checkAmbush(world);
      const raiders = world.spawns.filter(p => p.group === "raiders");
      if (raiders.length !== 2 || !world.layout.plan.groups.find(g => g.id === "raiders")?.route?.length)
        throw Error("Base assault needs two marching riflemen");
      for (const p of raiders)
        for (const id of world.layout.plan.airbase.guards) {
          const guard = world.layout.points[id];
          if (Math.hypot(p.x - guard.x, p.y - guard.y) < 500) throw Error("Raiders start inside base defenses");
        }
      const sam = world.layout.points.south;
      for (let x = -150; x <= 150; x += 10)
        for (let y = -150; y <= 150; y += 10)
          if (isWater(world, sam.x + x, sam.y + y)) throw Error("River inside SAM maneuver area");
      for (const settlement of world.settlements) {
        if (settlement.kind === "bridge") continue;
        for (const part of settlement.parts)
          if (Math.hypot(part.x - world.spawnX, part.y - world.spawnY) < 640) throw Error("Building in base defense perimeter");
      }
    }
    if (["s1m3", "s1m5", "s1m6"].includes(map.id)) {
      const plan = world.layout.plan;
      const sweep = plan.objectives.find(o => o.type === "clear" && o.radius === "map");
      if (!sweep || !plan.objectives.some(o => o.type === "land" && o.after === sweep.id))
        throw Error("Map clearance must precede return to base");
      if (map.id === "s1m3" && plan.groups.filter(g => g.kind === "fob").length < 3)
        throw Error("Missing delta FOB");
    }
    if (map.id === "s1m4" && (world.theme !== "desert" || world.spawns.some(u => ["boat", "ptboat"].includes(u.kind))))
      throw Error("Invalid desert rescue layout");
    if (map.id === "s1m4") {
      for (const side of ["east", "west"]) {
        const dish = world.layout.placements[side + "Dish"][0];
        const sam = world.layout.placements[side + "Sam"][0];
        if (dish.kind !== "radar" || sam.mount !== "sam") throw Error("Missing " + side + " battery");
        const top = groundZ(world, dish.x, dish.y);
        for (let t = 0; t <= 1; t += 0.125) {
          const z = groundZ(world, dish.x + (sam.x - dish.x) * t, dish.y + (sam.y - dish.y) * t);
          if (top < 115 || Math.abs(z - top) > 10) throw Error(side + " battery off mesa");
        }
      }
    }
    if (map.id === "s1m2") {
      for (const id of ["listen", "east", "post", "truck"]) {
        const p = world.layout.points[id];
        const trees = world.trees.filter(t => Math.hypot(t.x - p.x, t.y - p.y) < 60);
        if (trees.length < 12) throw Error("Insufficient cover at " + id);
      }
    }
    if (map.id === "s1m3" && world.roads.filter(r => r.paved && r.nodes.some(n => n.water)).length < 2)
      throw Error("Missing delta crossings");
    if (map.id === "s1m3") {
      for (let x = 0; x < WORLD; x++)
        if (!isWater(world, x, WORLD - 1)) throw Error("Land on southern edge at " + x);
    }
    if (charts) await (await import("./campaign-charts.mjs")).chart(world, map.id);
    if (index >= 0 && !charts) {
      for (const difficulty of Object.keys(DIFFICULTIES)) {
        if (difficulty === "regular") continue;
        const tuned = prepareMission({ chapter: index, difficulty, craft: map.craft, paint: "standard" });
        const variant = generateWorld(map.seed, [], undefined, { ...MISSIONS[map.mission].profile, ...tuned.profile });
        checkDesign(variant);
        checkSquads(variant, world.layout.placements);
      }
    }
    console.log(map.id, "OK", world.spawns.length, "units");
  } catch (e) {
    console.error(map.id, e.message);
    process.exitCode = 1;
  }
}
