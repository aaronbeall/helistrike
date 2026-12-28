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
export * from "./src/catalog/designedMaps";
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
const { decodeShapeImage, registerShapeImage, SAMPLE_N, generateWorld, MISSIONS, checkDesign, DESIGNED_MAPS } =
  await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));

for (const map of DESIGNED_MAPS) {
  try {
    const shape = map.profile.shapeImage;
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
    console.log(map.id, "OK", world.spawns.length, "units");
  } catch (e) {
    console.error(map.id, e.message);
    process.exitCode = 1;
  }
}
