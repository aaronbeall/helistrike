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
  isWater,
  groundZ,
  traceTerrainSight,
  MISSIONS,
  checkDesign,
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
      river.z = floor + 25;
      traceTerrainSight(world, unit, river, sight);
      if (sight.ok) throw Error("Exposed low approach at " + y);
      river.z = floor + 108;
      traceTerrainSight(world, unit, river, sight);
      if (!sight.ok) throw Error("Blocked pop-up at " + y);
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
    if (map.id === "s1m1") checkAmbush(world);
    if (charts) await (await import("./campaign-charts.mjs")).chart(world, map.id);
    if (index >= 0 && !charts) {
      for (const difficulty of Object.keys(DIFFICULTIES)) {
        if (difficulty === "regular") continue;
        const tuned = prepareMission({ chapter: index, difficulty, craft: map.craft, paint: "standard" });
        const variant = generateWorld(map.seed, [], undefined, { ...MISSIONS[map.mission].profile, ...tuned.profile });
        checkDesign(variant);
      }
    }
    console.log(map.id, "OK", world.spawns.length, "units");
  } catch (e) {
    console.error(map.id, e.message);
    process.exitCode = 1;
  }
}
