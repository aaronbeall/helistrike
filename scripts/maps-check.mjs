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
export { containOnMap } from "./src/sim/navigation";
export { chartPixels } from "./src/worldgen/topoMap";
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
  containOnMap,
  chartPixels,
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
    for (const site of world.settlements) {
      if (site.kind !== "bridge") continue;
      if (site.parts.some(p => p.z !== site.parts[0].z)) throw Error("Uneven bridge deck");
    }
    checkDesign(world);
    checkSquads(world);
    const pool = campaignEnemies(world.layout.plan.chapter);
    if (pool) {
      if (world.spawns.filter(p => p.kind === "tanker").length !== (map.id < "s1m4" ? 0 : 1))
        throw Error("Expected one fuel tanker per mission starting with Dustoff");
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
    if (index >= 0 && world.layout.plan.objectives.some(o => o.type === "clear" && o.radius === "map"))
      throw Error("Campaign objectives must name targets instead of requiring a map sweep");
    const sites = {
      s1m3: ["magazine"], s1m5: ["depot", "battery", "relief", "reserveBase"],
      s1m6: ["south", "control", "apron", "central", "radar"], s1m7: ["escort"],
    };
    for (const id of sites[map.id] ?? [])
      if (!world.layout.plan.objectives.some(o => o.type === "destroy" && o.group === id))
        throw Error("Missing strike target " + id);
    if (map.id === "s1m6") {
      if (!world.settlements.some(s => s.parts.some(p => p.kind === "runway" && p.apron)))
        throw Error("Missing bomber apron");
      const planes = world.layout.placements.apron;
      if (planes.length !== 2 || !planes.every(p => p.kind === "parked_bomber"))
        throw Error("Expected two parked bombers");
    }
    if (map.id === "s1m4" && (world.theme !== "desert" || world.spawns.some(u => ["boat", "ptboat"].includes(u.kind))))
      throw Error("Invalid desert rescue layout");
    if (map.id === "s1m4") {
      const { plan, points, placements } = world.layout;
      const column = world.spawns.filter(p => Math.hypot(p.x - points.fuelColumn.x, p.y - points.fuelColumn.y) < 420);
      for (const kind of ["tank", "lav", "sam"])
        if (column.filter(p => p.kind === kind).length < 2) throw Error("Incomplete AA column");
      const samSites = plan.objectives.filter(o => o.type === "destroy" && o.after === "rescue");
      const landing = plan.objectives.find(o => o.id === "pad");
      const pilots = plan.objectives.find(o => o.id === "crash");
      const radars = plan.objectives.filter(o => o.type === "destroy" && !o.after);
      if (radars.length !== 2 || pilots.after.length !== 2 ||
          radars.some(o => o.also || placements[o.group][0].kind !== "radar" || !pilots.after.includes(o.id)))
        throw Error("Only the radar dishes should gate the rescue");
      if (samSites.length !== 5 || samSites.some(o => !landing.after.includes(o.id) || placements[o.group][0].mount !== "sam"))
        throw Error("All five SAM sites must gate the return");
      const reserves = samSites.filter(o => plan.groups.find(g => g.id === o.group).reserve);
      if (reserves.length !== 3) throw Error("Expected three new batteries after rescue");
      for (const o of reserves) {
        const site = placements[o.group][0];
        if (site.mount !== "sam" || !plan.triggers.some(t => t.spawn === o.group && t.when.objective === "rescue"))
          throw Error("Missing post-rescue launcher at " + o.id);
        const top = groundZ(world, site.x, site.y);
        const guards = world.spawns.filter(p => Math.hypot(p.x - site.x, p.y - site.y) < 230);
        if (top < 115 || guards.filter(p => p.kind === "tank").length < 2 || !guards.some(p => p.mount === "aa") ||
            guards.some(p => Math.abs(groundZ(world, p.x, p.y) - top) > 10))
          throw Error("Missing summit defenses at " + o.id);
        const base = world.spawns.filter(p => Math.hypot(p.x - site.x, p.y - site.y) < 700 && groundZ(world, p.x, p.y) < top - 20);
        if (!base.some(p => p.kind === "lav") || !base.some(p => p.kind === "soldier"))
          throw Error("Missing light forces at " + o.id);
      }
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
      const route = world.roads.find(r => r.fromHv === "truck" && r.toHv === "border");
      if (!route?.nodes.some(n => n.water)) throw Error("Officer route needs a river crossing");
      if (world.spawns.some(p => p.kind === "tank") || world.spawns.filter(p => p.kind === "sam").length !== 2 ||
          !world.spawns.some(p => p.kind === "rpg")) throw Error("Check Little Bird opposition");
      for (const id of ["listen", "east"]) {
        const p = world.layout.points[id];
        const guards = world.spawns.filter(u => (u.kind === "soldier" || u.kind === "gunner") &&
          Math.hypot(u.x - p.x, u.y - p.y) < 300);
        if (guards.length < 6 || guards.some(u => Math.hypot(u.x - p.x, u.y - p.y) < 80))
          throw Error("Check perimeter and landing clearance at " + id);
      }
      for (const id of ["listen", "east", "post"]) {
        const p = world.layout.points[id];
        const trees = world.trees.filter(t => Math.hypot(t.x - p.x, t.y - p.y) < 60);
        if (trees.length < 12) throw Error("Insufficient cover at " + id);
      }
    }
    if (map.id === "s1m3" && world.roads.filter(r => r.paved && r.nodes.some(n => n.water)).length < 2)
      throw Error("Missing delta crossings");
    if (map.id === "s1m3") {
      const { plan, points } = world.layout;
      if (world.spawns.filter(p => p.kind === "tower" && Math.hypot(p.x - points.dish.x, p.y - points.dish.y) < 300).length < 2)
        throw Error("Missing radar defenses");
      if (!isWater(world, (points.depot.x + points.magazine.x) / 2, (points.depot.y + points.magazine.y) / 2))
        throw Error("Expected a channel between the southern FOB and ammo dump");
      const station = points.substation;
      if (plan.bonus?.group !== "substation" || plan.bonus.before !== "dish" ||
          world.spawns.filter(p => p.kind === "tower" && p.mount === "aa" &&
            Math.hypot(p.x - station.x, p.y - station.y) < 240).length < 2)
        throw Error("Expected a guarded substation before the radar");
      const line = plan.powerLines?.[0];
      if (plan.powerLines?.length !== 1 || line[0] !== "substation" || line.at(-1) !== "dish" ||
          plan.groups.some(g => g.kind === "military_pylon" && !line.includes(g.id)))
        throw Error("Expected only the substation-to-radar line");
      if (!line.slice(1).some((id, i) => {
        const a = points[line[i]], b = points[id];
        return isWater(world, (a.x + b.x) / 2, (a.y + b.y) / 2);
      })) throw Error("Expected a river crossing on the radar line");
      const boats = world.spawns.filter(p => p.kind === "boat" || p.kind === "ptboat");
      if (boats.length !== 13 || boats.filter(p => p.kind === "ptboat").length !== 7)
        throw Error("Unexpected delta fleet mix");
      for (const convoy of ["column", "west"]) {
        if (!plan.triggers.some(t => t.when.objective === "dish" && t.spawn === convoy))
          throw Error("Radar must launch both convoys");
        const escorts = plan.groups.filter(g => g.escort === convoy);
        if (escorts.length !== 1 || escorts[0].kind !== "heli_small" || !escorts[0].reserve ||
            !plan.triggers.some(t => t.when.objective === "dish" && t.spawn === escorts[0].id))
          throw Error("Expected one scout escort for " + convoy);
      }
      for (const o of plan.objectives.filter(o => o.type === "destroy" && o.id !== "dish")) {
        if (!["column", "west"].every(id => o.after?.includes(id))) throw Error("Premature strike phase");
        const site = points[o.group];
        for (const kind of ["tank", "lav", "pickup"]) {
          const guard = world.spawns.find(p => p.kind === kind && Math.hypot(site.x - p.x, site.y - p.y) < 150);
          if (!guard) throw Error("Missing " + kind + " near " + o.id);
          for (const dx of [-35, 0, 35]) for (const dy of [-35, 0, 35])
            if (groundZ(world, guard.x + dx, guard.y + dy) < 110) throw Error(kind + " off ridge near " + o.id);
        }
      }
      const convoys = plan.objectives.filter(o => o.type === "intercept");
      if (convoys.length !== 2 || convoys.some(o => o.after !== "dish")) throw Error("Expected both delta convoys");
      for (const objective of convoys) {
        const group = plan.groups.find(g => g.id === objective.group);
        const end = points[group.route.at(-1)];
        if (objective.limit != null || !end.exit || end.x !== WORLD ||
            !world.roads.some(r => r.toHv === group.route.at(-1)))
          throw Error("Convoy needs an untimed road to the eastern edge");
        const vehicle = { kind: group.kind, x: WORLD - 1, y: end.y, orders: { path: [end], index: 0 } };
        containOnMap(vehicle, 1 / 60);
        if (vehicle.orders.index !== 0 || vehicle.x !== WORLD - 1) throw Error("Premature escape");
        vehicle.x = WORLD + 1;
        containOnMap(vehicle, 1 / 60);
        if (vehicle.orders.index !== 1 || vehicle.x !== WORLD) throw Error("Missed escape");
      }
      const sites = plan.objectives.filter(o => o.type === "destroy");
      const landing = plan.objectives.find(o => o.type === "land");
      if (plan.objectives.some(o => o.type === "clear") || sites.length !== 8 ||
          !Array.isArray(landing?.after) || sites.some(o => o.id !== "dish" && !landing.after.includes(o.id)))
        throw Error("Delta landing must require every strike site");
      for (const road of world.roads) {
        for (const end of [road.nodes[0], road.nodes.at(-1)]) {
          if (Math.min(end.x, end.y, WORLD - end.x, WORLD - end.y) <= 1) continue;
          if (!end.water && world.roads.some(other => other !== road &&
              other.nodes.some(n => !n.water && Math.hypot(n.x - end.x, n.y - end.y) < 1))) continue;
          if (!sites.some(o => Math.hypot(points[o.group].x - end.x, points[o.group].y - end.y) < 1))
            throw Error("Unconnected delta road at " + end.x + ", " + end.y);
        }
      }
      for (let x = 0; x < WORLD; x++)
        if (!isWater(world, x, WORLD - 1)) throw Error("Land on southern edge at " + x);
    }
    if (charts) await (await import("./campaign-charts.mjs")).chart(map.id, chartPixels(world, 900));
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
