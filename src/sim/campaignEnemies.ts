import { ENEMY_DEBUTS } from "../catalog/campaignEnemies";
import { isNeutral, partsRollOf, pickWeighted, TROOP_WEIGHTS, type UnitKind } from "./roster";

function buildPool(chapter: string) {
  const units = new Set<UnitKind>();
  const mounts = { tower: new Set<string>(), boat: new Set<string>() };
  for (const [id, debut] of Object.entries(ENEMY_DEBUTS)) {
    for (const kind of debut.units) units.add(kind);
    for (const kind of ["tower", "boat"] as const)
      for (const mount of debut[kind] ?? []) mounts[kind].add(mount);
    if (id !== chapter) continue;

    const weights = (kind: "boat" | "tower") => {
      const roll = partsRollOf(kind);
      if (roll?.mode !== "pick") throw Error("Expected variable guns on " + kind);
      return roll.weights.filter(([key]) => mounts[kind].has(key));
    };
    const guns = { tower: weights("tower"), boat: weights("boat") };
    // Keep the marked officer unique during the forest hunt.
    const crew = TROOP_WEIGHTS.filter(([k]) => units.has(k) && !(id === "s1m2" && k === "officer"));
    function allows(kind: UnitKind) {
      return units.has(kind) || isNeutral(kind);
    }
    function check(kind: UnitKind, mount?: string) {
      if (!allows(kind)) throw Error(chapter + " unavailable enemy " + kind);
      if (mount && ((kind !== "boat" && kind !== "tower") || !mounts[kind].has(mount)))
        throw Error(chapter + " unavailable mount " + kind + "/" + mount);
    }
    function weapon(kind: UnitKind, mount?: string) {
      check(kind, mount);
      return mount ?? (kind === "boat" || kind === "tower" ? pickWeighted(guns[kind]) : undefined);
    }
    return { allows, guns, crew, check, weapon };
  }
  throw Error("Unknown campaign chapter " + chapter);
}

const pools = new Map<string, ReturnType<typeof buildPool>>();

export function campaignEnemies(chapter?: string) {
  if (!chapter) return;
  let pool = pools.get(chapter);
  if (!pool) {
    pool = buildPool(chapter);
    pools.set(chapter, pool);
  }
  return pool;
}
