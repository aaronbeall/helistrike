import { writeFile } from "node:fs/promises";
import { mapPng } from "./map-png.mjs";

import { chartPixels } from "./chart-pixels.mjs";

export async function chart(world, id) {
  const png = mapPng(900, Buffer.from(chartPixels(world, 900)), 3);
  await writeFile(new URL("../public/artwork/" + id + "-chart.png", import.meta.url), png);
}
