import { writeFile } from "node:fs/promises";
import { mapPng } from "./map-png.mjs";

export async function chart(id, pixels) {
  const png = mapPng(900, Buffer.from(pixels), 3);
  await writeFile(new URL("../public/artwork/" + id + "-chart.png", import.meta.url), png);
}
