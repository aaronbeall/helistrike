import { groundZ, type WorldData } from "../worldgen/world";
import { heightOf, type Unit } from "./combat";

/** Terrain sample spacing along a sight line (world units). */
const LOS_STEP = 28;
/** Don't test near either end (a unit's own hillside / the target's own pad). */
const LOS_END_SKIP = 40;
/** Terrain must rise this far (z) above the line to block it. */
const LOS_CLEAR = 3;

/** Ray from the unit's eye to the target; blocked where the ground rises above it. */
export function traceTerrainSight(
  world: WorldData,
  u: Pick<Unit, "x" | "y" | "z" | "kind">,
  target: { x: number; y: number; z: number },
  out: { ok: boolean; bx: number; by: number }
): void {
  const x0 = u.x;
  const y0 = u.y;
  const z0 = u.z + heightOf(u.kind) * 0.8;
  const dx = target.x - x0;
  const dy = target.y - y0;
  const dz = target.z - z0;
  const len = Math.hypot(dx, dy);
  out.ok = true;
  if (len < LOS_END_SKIP * 2) return;
  const steps = Math.min(80, Math.ceil(len / LOS_STEP));
  const t0 = LOS_END_SKIP / len;
  const t1 = 1 - LOS_END_SKIP / len;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    const x = x0 + dx * t;
    const y = y0 + dy * t;
    if (groundZ(world, x, y) > z0 + dz * t + LOS_CLEAR) {
      out.ok = false;
      out.bx = x;
      out.by = y;
      return;
    }
  }
}
