/** Image map shapes: a painted terrain map or grayscale heightmap used as the macro silhouette instead of a procedural shape. */
import type { ShapeField } from "./shape";

/** Where the image lives (`public/`) and how to read it. */
export interface ShapeImageSpec {
  url: string;
  /** "color": painted terrain map read by palette; "height": grayscale heightmap (black deep sea → white peaks). */
  mode: "color" | "height";
  /** Height mode: image luminance of the waterline (default 0.35). */
  sea?: number;
  /** Player spawn, normalized; default the open lowland nearest the usual spawn corner. */
  spawn?: { x: number; y: number };
}

/** Decoded image: n × n target heights in world-gen height units. */
export interface ShapeImage {
  n: number;
  height: Float32Array;
}

/** Sample grid side: fine enough for drawn rivers, coarse enough to smooth brush noise. */
export const SAMPLE_N = 384;
/** Box blur passes over the sample grid (softens painted edges into slopes). */
const BLUR_PASSES = 2;
/** World-gen height bands the image maps onto (mirrors `world.ts`). */
const H_DEEP = 0.18;
const H_WATER = 0.34;
const H_SHORE = 0.4;
const H_HIGHLAND = 0.62;
const H_PEAK = 0.85;
/** Noise contrast under an image: enough for texture, not enough to move coastlines far. */
const IMAGE_RELIEF = 0.25;
const SPAWN_CORNER = 0.265;

/** Painted-map palette: sRGB colour → target height. Pixels blend the nearest entries. */
export const SHAPE_PALETTE: { name: string; rgb: [number, number, number]; h: number }[] = [
  { name: "deep water", rgb: [30, 63, 102], h: 0.2 },
  { name: "water", rgb: [47, 111, 168], h: 0.29 },
  { name: "shallows", rgb: [111, 179, 214], h: 0.325 },
  { name: "beach", rgb: [217, 198, 143], h: 0.38 },
  { name: "grass", rgb: [127, 174, 85], h: 0.46 },
  { name: "forest", rgb: [63, 107, 53], h: 0.52 },
  { name: "hills", rgb: [154, 123, 82], h: 0.62 },
  { name: "rock", rgb: [138, 133, 128], h: 0.68 },
  { name: "dark rock", rgb: [90, 82, 74], h: 0.71 },
  { name: "snow", rgb: [242, 242, 240], h: 0.8 },
];
/** Palette blend falloff (squared RGB distance). */
const PALETTE_SIGMA2 = 900;

const images = new Map<string, ShapeImage>();

function imageKey(spec: ShapeImageSpec): string {
  return JSON.stringify([spec.url, spec.mode, spec.sea]);
}

export function shapeImageOf(spec: ShapeImageSpec): ShapeImage | undefined {
  return images.get(imageKey(spec));
}

/** Make a decoded image available to sync world gen (the worker registers the one it's sent). */
export function registerShapeImage(spec: ShapeImageSpec, img: ShapeImage): void {
  images.set(imageKey(spec), img);
}

/** Fetch + decode once (main thread: needs `createImageBitmap` + `OffscreenCanvas`). */
export async function loadShapeImage(spec: ShapeImageSpec): Promise<ShapeImage> {
  const cached = shapeImageOf(spec);
  if (cached) return cached;
  const res = await fetch(spec.url);
  if (!res.ok) throw new Error(`shape image ${spec.url}: ${res.status}`);
  const bmp = await createImageBitmap(await res.blob());
  const canvas = new OffscreenCanvas(SAMPLE_N, SAMPLE_N);
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, SAMPLE_N, SAMPLE_N);
  bmp.close();
  const img = decodeShapeImage(g.getImageData(0, 0, SAMPLE_N, SAMPLE_N).data, SAMPLE_N, spec);
  registerShapeImage(spec, img);
  return img;
}

/** RGBA pixels (n × n) → smoothed target heights. */
export function decodeShapeImage(px: Uint8ClampedArray, n: number, spec: ShapeImageSpec): ShapeImage {
  const height = new Float32Array(n * n);
  const sea = spec.sea ?? 0.35;
  for (let i = 0; i < n * n; i++) {
    const r = px[i * 4]!;
    const g = px[i * 4 + 1]!;
    const b = px[i * 4 + 2]!;
    if (spec.mode === "height") {
      const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      height[i] = l < sea ? H_DEEP + (H_WATER - H_DEEP) * (l / sea) : H_WATER + (H_PEAK - H_WATER) * ((l - sea) / (1 - sea));
    } else {
      height[i] = paletteHeight(r, g, b);
    }
  }
  const tmp = new Float32Array(n * n);
  for (let p = 0; p < BLUR_PASSES; p++) {
    boxBlur(height, tmp, n);
    height.set(tmp);
  }
  return { n, height };
}

function paletteHeight(r: number, g: number, b: number): number {
  let wsum = 0;
  let hsum = 0;
  for (const e of SHAPE_PALETTE) {
    const d2 = (r - e.rgb[0]) ** 2 + (g - e.rgb[1]) ** 2 + (b - e.rgb[2]) ** 2;
    const w = Math.exp(-d2 / PALETTE_SIGMA2);
    wsum += w;
    hsum += w * e.h;
  }
  if (wsum > 1e-6) return hsum / wsum;
  // Far from every entry: nearest one.
  let best = SHAPE_PALETTE[0]!;
  let bestD = Infinity;
  for (const e of SHAPE_PALETTE) {
    const d2 = (r - e.rgb[0]) ** 2 + (g - e.rgb[1]) ** 2 + (b - e.rgb[2]) ** 2;
    if (d2 < bestD) {
      bestD = d2;
      best = e;
    }
  }
  return best.h;
}

function boxBlur(src: Float32Array, dst: Float32Array, n: number): void {
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let s = 0;
      let c = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = y + oy;
        if (yy < 0 || yy >= n) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = x + ox;
          if (xx < 0 || xx >= n) continue;
          s += src[yy * n + xx]!;
          c++;
        }
      }
      dst[y * n + x] = s / c;
    }
  }
}

function sample(img: ShapeImage, nx: number, ny: number): number {
  const n = img.n;
  const fx = Math.min(n - 1.001, Math.max(0, nx * n - 0.5));
  const fy = Math.min(n - 1.001, Math.max(0, ny * n - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const h = img.height;
  const a = h[y0 * n + x0]! + (h[y0 * n + x0 + 1]! - h[y0 * n + x0]!) * tx;
  const b = h[(y0 + 1) * n + x0]! + (h[(y0 + 1) * n + x0 + 1]! - h[(y0 + 1) * n + x0]!) * tx;
  return a + (b - a) * ty;
}

/** Shape field from a decoded image: the image sets the height, noise only textures it. */
export function imageShapeField(img: ShapeImage, spec: ShapeImageSpec): ShapeField {
  const n = img.n;
  let spawn = spec.spawn;
  if (!spawn) {
    // Open lowland nearest the usual spawn corner; else the map centre.
    let best = Infinity;
    for (let i = 0; i < n * n; i++) {
      const h = img.height[i]!;
      if (h < H_SHORE + 0.02 || h > H_HIGHLAND - 0.04) continue;
      const x = ((i % n) + 0.5) / n;
      const y = (((i / n) | 0) + 0.5) / n;
      const d = (x - SPAWN_CORNER) ** 2 + (y - SPAWN_CORNER) ** 2;
      if (d < best) {
        best = d;
        spawn = { x, y };
      }
    }
  }
  let top = 0;
  for (let i = 1; i < n * n; i++) if (img.height[i]! > img.height[top]!) top = i;
  return {
    // baseHeight centres noise on 0.5, so the offset is the target minus that.
    at: (nx, ny) => sample(img, nx, ny) - 0.5,
    relief: () => IMAGE_RELIEF,
    spawnX: spawn?.x ?? 0.5,
    spawnY: spawn?.y ?? 0.5,
    keep: { x: ((top % n) + 0.5) / n, y: (((top / n) | 0) + 0.5) / n },
  };
}
