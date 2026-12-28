// Draws stand-in test map images for image map shapes (public/maps/), in the flat painted style
// an image generator is asked for. Usage: node scripts/draw-shape-maps.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";

const N = 1024;
const OUT = new URL("../public/maps/", import.meta.url);

/** Runs in the page: draws each map to a canvas and returns PNG data URLs. */
function drawAll(N) {
  // Value noise + fbm.
  const hash = (x, y, s) => {
    let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const vnoise = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, s, oct = 5) => {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += vnoise(x * f, y * f, s + i * 17) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  };
  const sm = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const segDist = (px, py, ax, ay, bx, by) => {
    const vx = bx - ax, vy = by - ay;
    const t = Math.min(1, Math.max(0, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(px - ax - vx * t, py - ay - vy * t);
  };
  const polyDist = (px, py, pts) => {
    let d = Infinity;
    for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
    return d;
  };
  // Painted palette by height band (matches SHAPE_PALETTE in src/worldgen/shapeImage.ts).
  const band = (h, forest) => {
    if (h < 0.25) return [30, 63, 102];
    if (h < 0.31) return [47, 111, 168];
    if (h < 0.34) return [111, 179, 214];
    if (h < 0.4) return [217, 198, 143];
    if (h < 0.58) return forest ? [63, 107, 53] : [127, 174, 85];
    if (h < 0.66) return [154, 123, 82];
    if (h < 0.7) return [138, 133, 128];
    if (h < 0.76) return [90, 82, 74];
    return [242, 242, 240];
  };
  // Inverse of the height-mode luminance mapping (sea luminance 0.35).
  const heightLum = (h) => (h < 0.34 ? ((h - 0.18) / 0.16) * 0.35 : 0.35 + ((h - 0.34) / 0.51) * 0.65);

  const maps = {
    // Two big islands across a winding strait, mountain spines, islets. (color)
    twin_isles: (x, y) => {
      const w = (fbm(x * 5, y * 5, 3) - 0.5) * 0.12;
      const a = Math.hypot((x - 0.29) / 1.1, y - 0.37) + w;
      const b = Math.hypot(x - 0.73, (y - 0.67) / 1.15) + w;
      let land = Math.max(sm(0.27, 0.2, a), sm(0.24, 0.17, b));
      for (const [ix, iy, r] of [[0.15, 0.82, 0.05], [0.86, 0.2, 0.06], [0.55, 0.15, 0.035], [0.5, 0.88, 0.04]]) {
        land = Math.max(land, sm(r, r * 0.4, Math.hypot(x - ix, y - iy) + w * 0.5));
      }
      const spine = Math.max(sm(0.1, 0.0, polyDist(x, y, [[0.18, 0.29], [0.31, 0.37], [0.4, 0.47]]) + w * 0.4), sm(0.09, 0.0, polyDist(x, y, [[0.65, 0.58], [0.75, 0.69], [0.83, 0.73]]) + w * 0.4));
      return { h: 0.22 + land * (0.24 + spine * 0.28 + fbm(x * 9, y * 9, 7) * 0.06), forest: fbm(x * 8, y * 8, 11) > 0.55 };
    },
    // Valley between ridgelines; a river enters east and forks into two channels to a western bay. (color)
    river_fork: (x, y) => {
      const w = (fbm(x * 6, y * 6, 5) - 0.5) * 0.06;
      const ridge = Math.max(sm(0.24, 0.04, y + w), sm(0.76, 0.96, y + w));
      let h = 0.44 + ridge * 0.36 + (fbm(x * 7, y * 7, 9) - 0.5) * 0.08;
      const bay = sm(0.16, 0.06, x + w + Math.abs(y - 0.5) * 0.25);
      const trunk = [[1.02, 0.46], [0.86, 0.5], [0.72, 0.45], [0.58, 0.5]];
      const north = [[0.58, 0.5], [0.44, 0.4], [0.3, 0.36], [0.16, 0.42], [0.02, 0.46]];
      const south = [[0.58, 0.5], [0.46, 0.6], [0.3, 0.62], [0.16, 0.56], [0.02, 0.52]];
      const river = Math.min(polyDist(x, y, trunk) - 0.004, polyDist(x, y, north), polyDist(x, y, south)) + w * 0.15;
      const wet = Math.max(sm(0.018, 0.01, river), bay);
      h = h * (1 - wet) + 0.28 * wet;
      return { h, forest: fbm(x * 10, y * 10, 13) > 0.56 && h < 0.56 };
    },
    // A horseshoe mountain ridge around a bay opening south, with an island in the bay. (color)
    horseshoe_bay: (x, y) => {
      const w = (fbm(x * 5, y * 5, 21) - 0.5) * 0.1;
      const dx = x - 0.5, dy = y - 0.52;
      const r = Math.hypot(dx, dy) + w;
      const ang = Math.atan2(dy, dx);
      // 1 except the southern gap (angle around +pi/2).
      const open = sm(0.75, 0.45, Math.abs(ang - Math.PI / 2));
      const ring = sm(0.12, 0.0, Math.abs(r - 0.3)) * (1 - open);
      // Land beyond the ring, fading out toward the southern sea.
      const outer = sm(0.3, 0.38, r) * (1 - sm(0.62, 0.76, y + w));
      const island = sm(0.06, 0.02, Math.hypot(x - 0.52, y - 0.56) + w * 0.4);
      const land = Math.max(ring, outer, island);
      const peak = sm(0.06, 0.0, Math.abs(r - 0.3)) * (1 - open);
      return { h: 0.24 + land * (0.2 + peak * 0.33 + fbm(x * 9, y * 9, 23) * 0.06), forest: fbm(x * 8, y * 8, 29) > 0.52 };
    },
    // Highland plateau with three crater lakes and a canyon down to a western sea. (height)
    crater_plateau: (x, y) => {
      const w = (fbm(x * 5, y * 5, 31) - 0.5) * 0.08;
      let h = 0.22 + sm(0.1, 0.3, x + w) * 0.24 + sm(0.32, 0.46, x + w) * 0.18 + fbm(x * 8, y * 8, 37) * 0.08;
      for (const [cx, cy, cr] of [[0.6, 0.3, 0.07], [0.74, 0.62, 0.09], [0.5, 0.74, 0.06]]) {
        const d = Math.hypot(x - cx, y - cy) + w * 0.3;
        h += sm(cr * 1.6, cr, d) * 0.1 - sm(cr, cr * 0.6, d) * 0.55;
      }
      const canyon = polyDist(x, y, [[0.74, 0.62], [0.55, 0.55], [0.38, 0.5], [0.1, 0.48]]) + w * 0.2;
      h = h - sm(0.03, 0.012, canyon) * (h - 0.3);
      return { h, forest: false };
    },
  };
  const modes = { crater_plateau: "height" };

  const out = {};
  const c = document.createElement("canvas");
  c.width = N;
  c.height = N;
  const g = c.getContext("2d");
  for (const [id, fn] of Object.entries(maps)) {
    const img = g.createImageData(N, N);
    for (let py = 0; py < N; py++) {
      for (let px = 0; px < N; px++) {
        const { h, forest } = fn(px / N, py / N);
        let rgb;
        if (modes[id] === "height") {
          const l = Math.round(Math.min(1, Math.max(0, heightLum(h))) * 255);
          rgb = [l, l, l];
        } else {
          // Slight brush jitter, like a painted image.
          const j = (hash(px, py, 99) - 0.5) * 10;
          rgb = band(h, forest).map((v) => v + j);
        }
        const o = (py * N + px) * 4;
        img.data[o] = rgb[0];
        img.data[o + 1] = rgb[1];
        img.data[o + 2] = rgb[2];
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    out[id] = c.toDataURL("image/png");
  }
  return out;
}

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const out = await page.evaluate(drawAll, N);
await browser.close();
mkdirSync(OUT, { recursive: true });
for (const [id, url] of Object.entries(out)) {
  writeFileSync(new URL(`${id}.png`, OUT), Buffer.from(url.split(",")[1], "base64"));
  console.log(`public/maps/${id}.png`);
}
