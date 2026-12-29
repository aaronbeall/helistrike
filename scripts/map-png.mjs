import { deflateSync, crc32 } from "node:zlib";

function int(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(key, bytes) {
  const data = Buffer.concat([Buffer.from(key), bytes]);
  return Buffer.concat([int(bytes.length), data, int(crc32(data))]);
}

// Square 8-bit heightmaps and RGB charts, with a zero filter byte per scanline.
export function mapPng(n, pixels, channels) {
  if (![1, 3].includes(channels) || pixels.length !== n * (1 + channels * n)) throw Error("Invalid map pixels");
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.concat([int(n), int(n), Buffer.from([8, channels === 1 ? 0 : 2, 0, 0, 0])])),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
