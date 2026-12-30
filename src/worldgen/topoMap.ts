import { WORLD } from "./dims";
import type { WorldData } from "./world";

type ChartTerrain = Pick<WorldData, "height" | "water" | "biome">;

/** Both the briefing and the radar sample the same relief, contour and vegetation marks. */
function chartColor(world: ChartTerrain, i: number, size: number): number {
  if (world.water[i]! >= 0) return 0x19333a;
  const z = world.height;
  const h = z[i]!, east = z[i + 2] ?? h, south = z[i + size * 2] ?? h;
  const slope = Math.min(45, Math.max(-40, (east + south - h * 2) * 1150));
  const contour = Math.floor(h * 32) !== Math.floor(east * 32) || Math.floor(h * 32) !== Math.floor(south * 32);
  const k = 52 + h * 147 + slope + (contour ? 18 : 0) - (world.biome[i] === 4 ? 15 : 0);
  return ((k * 0.87 & 255) << 16) | ((k & 255) << 8) | (k * 0.73 & 255);
}

/** Bake the briefing's muted colors and survey grid once, leaving live symbols to the HUD. */
export function renderTopoMap(world: WorldData, px: number): { canvas: HTMLCanvasElement; edge: number } {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(px, px);
  const d = img.data;
  const size = Math.sqrt(world.height.length);
  const step = size / px;
  for (let y = 0; y < px; y++) {
    const row = Math.floor((y + 0.5) * step) * size;
    for (let x = 0; x < px; x++) {
      const i = row + Math.floor((x + 0.5) * step);
      const color = chartColor(world, i, size);
      const r = color >> 16, green = (color >> 8) & 255, b = color & 255;
      // Match .chart:before brightness(0.77) saturate(0.83).
      const grey = (r * 0.213 + green * 0.715 + b * 0.072) * 0.17;
      const j = (y * px + x) * 4;
      d[j] = (r * 0.83 + grey) * 0.77;
      d[j + 1] = (green * 0.83 + grey) * 0.77;
      d[j + 2] = (b * 0.83 + grey) * 0.77;
      d[j + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = "#fff1";
  for (let i = 0; i < px; i += 52) {
    g.fillRect(i, 0, 1, px);
    g.fillRect(0, i, px, 1);
  }
  drawCrossings(g, world, px / WORLD);
  return { canvas, edge: 0x0e1b1e };
}

/** Fine ink for roads, with a light deck and short crossbars at each bridge abutment. */
function drawCrossings(g: CanvasRenderingContext2D, world: WorldData, scale: number): void {
  g.lineJoin = g.lineCap = "round";
  for (const road of world.roads) {
    if (road.nodes.length < 2) continue;
    g.beginPath();
    let gap = true;
    for (const node of road.nodes) {
      if (node.water) {
        gap = true;
        continue;
      }
      if (gap) g.moveTo(node.x * scale, node.y * scale);
      else g.lineTo(node.x * scale, node.y * scale);
      gap = false;
    }
    const width = road.spur ? 0.7 : road.paved ? 1.25 : 0.95;
    g.lineWidth = width + 1.1;
    g.strokeStyle = "#20271988";
    g.stroke();
    g.lineWidth = width;
    g.strokeStyle = road.paved ? "#dbc698d9" : "#ceb687bf";
    g.stroke();
  }
  // The generated deck can straighten a bend or combine several short water gaps.
  for (const bridge of world.settlements) {
    if (bridge.kind !== "bridge" || !bridge.parts.length) continue;
    const first = bridge.parts[0]!;
    const length = first.l * bridge.parts.length * scale;
    const width = Math.max(1.6, first.w * scale);
    g.save();
    g.translate(first.x * scale, first.y * scale);
    g.rotate(first.rot);
    g.translate(-first.l * scale / 2, 0);
    g.fillStyle = "#172427";
    g.fillRect(0, -width / 2 - 0.8, length, width + 1.6);
    g.fillStyle = "#eee0bc";
    g.fillRect(0, -width / 2, length, width);
    g.fillRect(-0.5, -width / 2 - 1, 1, width + 2);
    g.fillRect(length - 0.5, -width / 2 - 1, 1, width + 2);
    g.restore();
  }
}

// Shared by the headless campaign checks and the browser terrain baker.
export function chartPixels(world: ChartTerrain, n: number): Uint8Array {
  const stride = 1 + 3 * n, pixels = new Uint8Array(stride * n);
  const size = Math.sqrt(world.height.length);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = Math.floor((y * size) / n) * size + Math.floor((x * size) / n);
      const j = y * stride + 1 + x * 3;
      const color = chartColor(world, i, size);
      pixels[j] = color >> 16;
      pixels[j + 1] = color >> 8;
      pixels[j + 2] = color;
    }
  return pixels;
}
