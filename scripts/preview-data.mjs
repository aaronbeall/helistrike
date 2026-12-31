import { gunsForPartsRollOption, isAerial, isInfantry, isWaterCraft, partsRollPickIds, specOf } from "../src/sim/roster";
import { unitSightBase, weaponReach } from "../src/sim/targetRules";

function icon(kind, mount) {
  if (kind === "radar") return "radar";
  if (kind === "sam" || mount === "sam" || kind === "stinger") return "sam";
  if (mount === "arty") return "artillery";
  if (kind === "tower" || kind === "lookout" || kind === "lav_aa") return "tower";
  if (kind === "tank" || kind === "lav") return "armor";
  if (isAerial(kind)) return "air";
  if (isWaterCraft(kind)) return "ship";
  if (isInfantry(kind)) return "infantry";
  return specOf(kind).building ? "building" : "vehicle";
}

// Fixed mounts use their actual gun. Random loadouts show the outer envelope of possible rolls.
function threat({ kind, mount }) {
  const spec = specOf(kind);
  if (spec.neutral) return;
  const ids = mount ? [mount] : partsRollPickIds(kind);
  const options = ids.length ? ids.map(id => gunsForPartsRollOption(kind, id)) : [spec.guns];
  let sight = 0, lock = 0;
  const ranges = new Set();
  for (const parts of options) {
    sight = Math.max(sight, unitSightBase({ kind, parts }));
    const weapons = parts?.length ? parts.map(p => p.weapon ?? spec.weapon) : [spec.weapon];
    weapons.push(spec.secondary?.wpn);
    for (const w of weapons) {
      if (!w) continue;
      ranges.add(w.range);
      if (w.kind === "lock-on-missile" && weaponReach(w).includes("air")) lock = Math.max(lock, w.range);
    }
  }
  if (sight || ranges.size) return { sight, lock, ranges: [...ranges], random: ids.length > 1 };
}

export function previewData(world) {
  const markers = [], routes = [], zones = [], threats = {}, events = [];
  const point = p => [Math.round(p.x), Math.round(p.y)];
  const add = (p, symbol, name, group) => markers.push([...point(p), symbol, name, group]);
  for (const site of world.settlements) add(site, "site", site.kind);
  for (const p of world.spawns) {
    const name = p.kind + (p.mount ? " / " + p.mount : "");
    add(p, icon(p.kind, p.mount), name);
    if (!(name in threats)) threats[name] = threat(p) ?? null;
  }
  const layout = world.layout;
  const objectiveName = id => Array.isArray(id) ? id.map(objectiveName).join(", ") : world.hv.find(p => p.id === id)?.name ?? id;
  const objectives = world.hv.map((p, i) => {
    const o = layout?.plan.objectives.find(o => o.id === p.id);
    const after = o?.after ? " after " + objectiveName(o.after) : "";
    const time = o?.limit ? " · " + o.limit + "s limit" : "";
    return { at: point(p), label: (i + 1) + " " + p.name + after + time + (o?.seconds ? " · hold " + o.seconds + "s" : ""), radius: o?.radius === "map" ? 0 : o?.radius ?? 0 };
  });
  if (layout) {
    const { plan, placements, points } = layout;
    const place = id => plan.objectives.find(o => o.at === id || o.group === id)?.label ?? id;
    const line = (ids, kind) => routes.push({ kind, path: ids.map(id => point(points[id])) });
    const zone = (p, radius, label) => zones.push({ at: point(p), radius, label });
    for (const g of plan.groups) {
      if (g.reserve) for (const p of placements[g.id]) add(p, "reserve", g.kind, g.id);
      if (g.route) line([g.at, ...g.route], "route");
    }
    for (const o of plan.objectives) {
      if (o.pickup) {
        const truck = plan.groups.find(g => g.id === o.pickup.vehicle);
        line([truck.at, ...o.pickup.approach, ...o.pickup.escape], "route");
      }
      if (o.board) add(points[o.at], "ally", o.board + " waiting to board");
      if (o.handoff) add(points[o.at], "ally", "courier truck");
    }
    for (const id of plan.airbase?.guards ?? []) add(points[id], "ally", "base guard");
    for (const ids of plan.powerLines ?? []) line(ids, "power");
    if (plan.defense) {
      const d = plan.defense;
      events.push("Wave every " + d.interval + "s · " + d.entries.join(", "));
      zone(placements[d.base][0], d.breachRadius, "Defend");
      for (const id of d.entries) add(points[id], "reserve", "wave every " + d.interval + "s", id);
    }
    if (plan.bonus) zone(placements[plan.bonus.group][0], 0, "Bonus · " + plan.bonus.label);
    for (const t of plan.triggers) {
      const w = t.when;
      const cause = w.enter ? "Enter " + place(w.enter) + " (" + w.radius + "m)" : w.objective ? "After " + objectiveName(w.objective)
        : w.dead ? w.dead + " destroyed" : w.timer ? "Timer " + w.timer
        : "bonus" in w ? "Bonus " + (w.bonus ? "won" : "lost") : w.time + "s";
      const near = w.nearGroup ? " within " + w.nearGroup.radius + "m of " + place(w.nearGroup.id) : "";
      const effect = [t.spawn && "spawn " + t.spawn, t.timer && t.timer.id + " +" + t.timer.seconds + "s", t.radio && "radio"].filter(Boolean).join(" + ");
      const label = cause + near + " → " + effect;
      events.push(label);
      if (w.enter) zone(points[w.enter], w.radius, label);
      if (w.nearGroup) for (const p of placements[w.nearGroup.id]) zone(p, w.nearGroup.radius, label);
      if (t.spawn) zone(placements[t.spawn][0], 0, label);
    }
  }
  add({ x: world.spawnX, y: world.spawnY }, "launch", "Launch");
  return { markers, objectives, routes, zones, events, threats };
}
