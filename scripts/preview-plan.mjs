import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, readdir, rename, writeFile } from "node:fs/promises";
import { mapPng } from "./map-png.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");

// Map catalog modules are hashed by their resolved entries, not whole source files.
const catalogs = new Set(["testMaps", "missions", "designedMaps", "greenLine", "greenLineForces"]
  .map(name => "src/catalog/" + name + ".ts"));

async function catalog() {
  const bundle = await build({
    stdin: {
      contents: 'export { TEST_MAPS } from "./src/catalog/testMaps"; export { MISSIONS } from "./src/catalog/missions";',
      resolveDir: process.cwd(),
    },
    entryPoints: ["scripts/terrain-page.mjs"],
    outdir: "out", bundle: true, write: false, platform: "node", format: "esm", metafile: true,
    plugins: [{
      name: "no-renderer",
      setup(b) {
        b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {}" }));
      },
    }],
  });
  const code = bundle.outputFiles.find(f => f.path.endsWith("stdin.js"));
  const { TEST_MAPS, MISSIONS } = await import("data:text/javascript;base64," + Buffer.from(code.contents).toString("base64"));
  const shared = Object.keys(bundle.metafile.inputs).filter(file =>
    /^(scripts|src)\//.test(file) && !catalogs.has(file));
  shared.push("scripts/map-png.mjs", "package-lock.json");
  for (const dir of ["biome", "buildings", "roads", "decor", "doodads"]) {
    const root = "public/sprites/" + dir + "/";
    for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) shared.push((entry.parentPath + "/" + entry.name).replaceAll("\\", "/"));
    }
  }
  const inputs = createHash("sha256");
  for (const file of shared.sort()) {
    const bytes = await readFile(file);
    inputs.update(file).update(hash(file.endsWith(".ts") || file.endsWith(".mjs") || file.endsWith(".json")
      ? bytes.toString().replaceAll("\r\n", "\n") : bytes));
  }
  return { maps: TEST_MAPS, missions: MISSIONS, common: inputs.digest("hex") };
}

async function current(job) {
  try {
    const { bake, ...data } = JSON.parse(await readFile(job.json, "utf8"));
    if (bake?.input !== job.input || bake.data !== hash(JSON.stringify(data))) return false;
    for (const key of ["terrain", "nav", "chart"])
      if (bake[key] !== hash(await readFile(job[key]))) return false;
    return true;
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return false;
    throw error;
  }
}

export async function previewPlan(id, force) {
  const { maps, missions, common } = await catalog();
  if (id && !maps.some(map => map.id === id)) throw Error("Unknown test map: " + id);
  const jobs = [];
  for (const map of maps) {
    if (id && map.id !== id) continue;
    const profile = { ...missions[map.mission].profile, ...map.profile };
    const source = profile.shapeImage && hash(await readFile("public/" + profile.shapeImage.url));
    const campaign = !!profile.design?.chapter;
    const base = "public/test-maps/" + map.id;
    const job = {
      id: map.id, size: campaign ? 900 : 512,
      input: hash(JSON.stringify({ common, map, profile, source })),
      json: base + ".json", terrain: base + "-terrain.webp", nav: base + "-nav.png",
      chart: (campaign ? "public/artwork/" + map.id : base) + "-chart.png",
    };
    if (force || !await current(job)) jobs.push(job);
  }
  return jobs;
}

async function publish(file, bytes) {
  const temp = file + "." + process.pid + ".tmp";
  await writeFile(temp, bytes);
  await rename(temp, file);
}

// Publish the fingerprint last. Interrupted writes fail the next output check.
export async function savePreview(job, result) {
  const data = { topo: job.chart.slice("public/".length), ...result.data };
  const bake = { input: job.input, data: hash(JSON.stringify(data)) };
  for (const key of ["chart", "terrain", "nav"]) {
    const bytes = key === "chart" ? mapPng(job.size, Buffer.from(result.chart, "base64"), 3)
      : Buffer.from(result[key].split(",")[1], "base64");
    bake[key] = hash(bytes);
    await publish(job[key], bytes);
  }
  await publish(job.json, JSON.stringify({ ...data, bake }) + "\n");
}
