import { footprintInto, type BodyPos } from "./footprint";
import type { NavGrid } from "../sim/navGrid";

/** Deck footprint pad (world) for standing on it, and the stamping sample step (≤ pad, so no touched cell is missed). */
export const DECK_PAD = 2;
const DECK_SAMPLE = 2;
/** Nav cells under a deck's footprint (points over its bounding circle, kept when inside the footprint). */
export function deckCells(g: NavGrid, u: BodyPos): number[] {
  // Same padded footprint `deckAt` tests, sampled finer than any sliver it could put in a cell.
  const fp = footprintInto(u, DECK_PAD, 1);
  const out: number[] = [];
  const add = (x: number, y: number) => {
    const c = g.cellAt(x, y);
    if (!out.includes(c)) out.push(c);
  };
  if (fp.shape === "circle") {
    const step = DECK_SAMPLE;
    for (let oy = -fp.r; oy <= fp.r; oy += step) {
      for (let ox = -fp.r; ox <= fp.r; ox += step) if (ox * ox + oy * oy <= fp.r * fp.r) add(u.x + ox, u.y + oy);
    }
    return out;
  }
  // Rect: sample along / across in its own frame, both edges included.
  const c = Math.cos(fp.angle);
  const s = Math.sin(fp.angle);
  const step = DECK_SAMPLE;
  const nl = Math.ceil((fp.halfL * 2) / step);
  const nw = Math.ceil((fp.halfW * 2) / step);
  for (let i = 0; i <= nl; i++) {
    const a = -fp.halfL + (i / nl) * fp.halfL * 2;
    for (let j = 0; j <= nw; j++) {
      const w = -fp.halfW + (j / nw) * fp.halfW * 2;
      add(u.x + a * c - w * s, u.y + a * s + w * c);
    }
  }
  return out;
}
