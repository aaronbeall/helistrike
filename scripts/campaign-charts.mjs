import { deflateSync, crc32 } from "node:zlib";
import { writeFile } from "node:fs/promises";

function int(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(key, bytes) {
  const data = Buffer.concat([Buffer.from(key), bytes]);
  return Buffer.concat([int(bytes.length), data, int(crc32(data))]);
}

// Bake a shaded topographic chart from simulation data without shipping a generator in the menu.
export async function chart(world, id) {
  const n = 900,
    stride = 1 + 3 * n,
    pixels = Buffer.alloc(stride * n);
  const size = Math.sqrt(world.height.length);
  const z = world.height;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = Math.floor((y * size) / n) * size + Math.floor((x * size) / n);
      const j = y * stride + 1 + x * 3;
      const h = z[i],
        east = z[i + 2] ?? h,
        south = z[i + size * 2] ?? h;
      const slope = Math.min(45, Math.max(-40, (east + south - h * 2) * 1150));
      const contour = Math.floor(h * 32) !== Math.floor(east * 32) || Math.floor(h * 32) !== Math.floor(south * 32);
      const k = 52 + h * 147 + slope + (contour ? 18 : 0) - (world.biome[i] === 4 ? 15 : 0);
      const wet = world.water[i] >= 0;
      pixels[j] = wet ? 25 : k * 0.87;
      pixels[j + 1] = wet ? 51 : k;
      pixels[j + 2] = wet ? 58 : k * 0.73;
    }
  const png = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.concat([int(n), int(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  await writeFile(new URL("../public/artwork/" + id + "-chart.png", import.meta.url), png);
}
