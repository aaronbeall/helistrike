// Offline only. Load the same art and terrain painters used by a flight.
import { chromium } from "playwright";
import { createServer } from "vite";
import { previewPlan, savePreview } from "./preview-plan.mjs";
import { mkdir } from "node:fs/promises";

const args = process.argv.slice(2);
const ids = args.filter(arg => arg !== "--force");
if (ids.length > 1) throw Error("Usage: npm run maps:previews -- [id] [--force]");
const jobs = await previewPlan(ids[0], args.includes("--force"));
if (!jobs.length) {
  console.log("All requested previews are current.");
  process.exit(0);
}
console.log("Baking", jobs.length, "preview(s)");
const folder = new URL("../public/test-maps/", import.meta.url);
await mkdir(folder, { recursive: true });
const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-baker", server: { host: "127.0.0.1", port: 0, hmr: false, watch: null }, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.on("pageerror", e => console.error(e.message));
  page.on("console", m => { if (m.type() === "error") console.error(m.text()); });
  await page.route("**/bake.html", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
  await page.goto(server.resolvedUrls.local[0] + "bake.html");
  await page.evaluate(async () => {
    const module = await import("/scripts/terrain-page.mjs");
    window.bake = module.bake;
    return module.init();
  });
  for (const job of jobs) {
    const result = await page.evaluate(job => window.bake(job), job);
    await savePreview(job, result);
    console.log(job.id, "ready");
  }
} finally {
  await browser?.close();
  await server.close();
}
