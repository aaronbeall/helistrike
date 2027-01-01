import { gunsForPartsRollOption, partsRollPickIds, specOf, type UnitKind } from "./roster";
import { unitSightBase, weaponReach } from "./targetRules";

// Fixed mounts use their actual gun. Random loadouts show the outer envelope of possible rolls.
export function previewThreat({ kind, mount }: { kind: UnitKind; mount?: string }) {
  const spec = specOf(kind);
  if (spec.neutral) return;
  const ids = mount ? [mount] : partsRollPickIds(kind);
  const options = ids.length ? ids.map((id) => gunsForPartsRollOption(kind, id)) : [spec.guns];
  let sight = 0,
    lock = 0;
  const ranges = new Set<number>();
  for (const parts of options) {
    sight = Math.max(sight, unitSightBase({ kind, parts }));
    const weapons = parts?.length ? parts.map((p) => p.weapon ?? spec.weapon) : [spec.weapon];
    weapons.push(spec.secondary?.wpn);
    for (const w of weapons) {
      if (!w) continue;
      ranges.add(w.range);
      if (w.kind === "lock-on-missile" && weaponReach(w).includes("air")) lock = Math.max(lock, w.range);
    }
  }
  if (sight || ranges.size) return { sight, lock, ranges: [...ranges], random: ids.length > 1 };
}
