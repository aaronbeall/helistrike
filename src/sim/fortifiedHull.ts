import type { Unit } from "./combat";

type Hull = Pick<Unit, "turrets" | "disabledGuns" | "health" | "max">;

// Each mount owns one segment. The engine takes damage only after the last mount breaks.
export function segmentDamage(u: Hull, damage: number): number {
  const count = u.turrets.length;
  if (u.disabledGuns == null || u.disabledGuns >= count) return damage;
  const floor = (u.max * (count - u.disabledGuns)) / (count + 1);
  return Math.min(damage, Math.max(0, u.health - floor));
}

export function brokenMounts(u: Hull): number {
  const count = u.turrets.length;
  return Math.min(count, Math.floor((1 - u.health / u.max) * (count + 1) + 1e-7));
}
