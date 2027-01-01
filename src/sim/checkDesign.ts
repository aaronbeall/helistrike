import { objectivesMet } from "../worldgen/design";
import { campaignEnemies } from "./campaignEnemies";
import { deckCells } from "../render/deckCells";
import { groundZ, isWater, WORLD, type WorldData } from "../worldgen/world";
import { partsRollPickIds, isInfantryBehavior, isAerial, isGroundVehicle, isWaterCraft, specOf } from "./roster";
import { exitApproach, groundStepOk, hullOf } from "./navigation";
import { navMode, NavGrid } from "./navGrid";
import type { Point } from "../worldgen/design";

export function designGrid(world: WorldData): NavGrid {
  const grid = new NavGrid(world);
  let decks = 0;
  for (const s of world.settlements)
    for (const p of s.parts) {
      if (p.kind === "bridge" || p.kind === "bridge_steel") {
        grid.setDeck(deckCells(grid, { kind: p.kind, x: p.x, y: p.y, angle: p.rot }), decks++);
      }
    }
  if (decks) grid.rebuildLand();
  return grid;
}

export function checkDesign(world: WorldData, grid = designGrid(world)): void {
  if (!world.layout) throw Error("No mission layout");
  const { plan, points, placements } = world.layout;
  const point = (id: string) => {
    if (!Object.hasOwn(points, id)) throw Error("Unknown anchor " + id);
    return points[id]!;
  };
  const group = (id: string) => {
    const g = plan.groups.find((g) => g.id === id);
    if (!g) throw Error("Unknown group " + id);
    return g;
  };
  function dry(id: string, p: Point) {
    if (isWater(world, p.x, p.y)) throw Error(id + " in water");
    const z = groundZ(world, p.x, p.y);
    for (const dx of [-10, 10])
      for (const dy of [-10, 10]) {
        if (Math.abs(z - groundZ(world, p.x + dx, p.y + dy)) > 10) throw Error(id + " on cliff");
      }
  }
  dry(plan.start, point(plan.start));
  function route(kind: Parameters<typeof specOf>[0], from: Point, ids: string[]) {
    if (!isGroundVehicle(kind) && !isInfantryBehavior(specOf(kind).behavior)) throw Error(kind + " cannot follow a ground route");
    const h = hullOf(specOf(kind)),
      mode = navMode(h.underwater ? "seabed" : "land", h.maxGrade);
    const region = grid.region(mode, grid.cellAt(from.x, from.y));
    for (const [i, id] of ids.entries()) {
      const goal = point(id);
      const p = goal.exit ? exitApproach(goal) : goal;
      if (goal.exit) {
        if (i !== ids.length - 1 || !isGroundVehicle(kind)) throw Error("Invalid vehicle exit " + id);
        const steps = Math.ceil(Math.hypot(goal.x - p.x, goal.y - p.y) / 8);
        let x = p.x, y = p.y;
        for (let j = 1; j <= steps; j++) {
          const nx = p.x + (goal.x - p.x) * j / steps, ny = p.y + (goal.y - p.y) * j / steps;
          if (!groundStepOk(world, x, y, nx, ny, undefined, h)) throw Error("Blocked exit " + id);
          x = nx;
          y = ny;
        }
      }
      dry(id, p);
      if (region < 0 || grid.region(mode, grid.cellAt(p.x, p.y)) !== region) throw Error("No route to " + id);
    }
  }
  for (const g of plan.groups) {
    if (g.angle != null && !Number.isFinite(g.angle)) throw Error("Invalid heading " + g.id);
    if (g.formation && !["line", "column", "ring", "loose"].includes(g.formation)) throw Error("Invalid formation " + g.id);
    if (!specOf(g.kind)) throw Error("Unknown unit " + g.kind);
    if (g.mount && !partsRollPickIds(g.kind).includes(g.mount)) throw Error("Invalid mount " + g.id);
    if (g.escort) {
      const convoy = group(g.escort);
      const behavior = specOf(g.kind).behavior;
      if ((behavior !== "orbit_attack_heli" && behavior !== "kite_attack_heli") ||
          !isGroundVehicle(convoy.kind) || !convoy.route?.length)
        throw Error("Air escort needs a helicopter and routed convoy: " + g.id);
    }
    const roster = campaignEnemies(plan.chapter);
    roster?.check(g.kind, g.mount);
    const { launch, deploy } = specOf(g.kind);
    if (launch) roster?.check(launch.kind);
    if (deploy) for (const passenger of deploy.troops) roster?.check(passenger);
    for (const p of placements[g.id]!) {
      if (![p.x, p.y].every((v) => v >= 60 && v <= WORLD - 60)) throw Error(g.id + " outside map");
      if (isWaterCraft(g.kind)) {
        if (!isWater(world, p.x, p.y)) throw Error(g.id + " needs water");
      } else if (!isAerial(g.kind)) dry(g.id, p);
      if (g.route) route(g.kind, p, g.route);
    }
  }
  for (const at of plan.airbase?.guards ?? []) dry(at, point(at));
  for (const line of plan.powerLines ?? []) {
    if (line.length < 2) throw Error("Power line requires at least two nodes");
    for (const [index, id] of line.entries()) {
      const g = group(id);
      const terminal = (index === 0 || index === line.length - 1) && (g.kind === "fob" || g.kind === "radar");
      if (
        g.reserve ||
        (g.count ?? 1) !== 1 ||
        (!terminal && !["military_power_station", "military_pylon", "power_station", "pylon"].includes(g.kind))
      )
        throw Error("Invalid power node " + id);
    }
  }
  const ids = new Set<string>();
  if (!plan.defense && !plan.objectives.length) throw Error("Add an objective");
  for (const o of plan.objectives) {
    if (!o.id || ids.has(o.id) || (o.after && !objectivesMet(ids, o.after)))
      throw Error("Duplicate or out-of-order objective " + o.id);
    if (!["hold", "land", "enter", "intercept", "destroy", "clear"].includes(o.type))
      throw Error("Unknown objective " + o.id);
    if (o.limit != null && !(o.limit > 0)) throw Error("Invalid time limit " + o.id);
    if (o.type === "land" && (o.seconds != null || !((o.maxAgl ?? 0) > 0)))
      throw Error("Landing requires altitude and no timer");
    if (o.type === "hold" && (!((o.seconds ?? 1) > 0) || (o.maxAgl ?? 1) < 0)) throw Error("Invalid hold " + o.id);
    if (o.boss && (!("group" in o) || group(o.group).kind !== "battleship" || !group(o.group).reserve))
      throw Error("Boss must be a reserve battleship");
    if (
      o.board != null &&
      (o.type !== "land" || !Number.isInteger(o.board) || o.board < 1 || (o.maxAgl ?? Infinity) > 11)
    )
      throw Error("Boarding needs a low landing zone and a crew count");
    if (o.handoff != null && (o.type !== "land" || !Number.isInteger(o.handoff) || o.handoff < 1))
      throw Error("Handoff needs a landing zone and passenger count");
    if (o.advance) {
      if (!o.escort || (o.type !== "hold" && o.type !== "enter")) throw Error("Advance needs a drop zone");
      route("lav", point(o.at), [o.advance]);
    }
    if (o.escort && o.type !== "hold" && o.type !== "enter") throw Error("Escort needs a capture zone");
    ids.add(o.id);
    if ("group" in o) {
      const g = group(o.group);
      if (o.type === "destroy" && o.also) {
        for (const id of o.also) {
          if (group(id).reserve && !plan.triggers.some((t) => t.spawn === id)) throw Error("Unscheduled target " + id);
        }
      }
      if (o.type === "intercept" && o.pickup) {
        const { vehicle, approach, escape, speed } = o.pickup;
        const v = group(vehicle);
        if (!isInfantryBehavior(specOf(g.kind).behavior) || !isGroundVehicle(v.kind) ||
            [g, v].some(gr => gr.reserve || gr.route || gr.scaleGuards || (gr.count ?? 1) !== 1))
          throw Error("Pickup requires a single passenger and idle vehicle");
        if (!approach.length || approach.some(id => point(id).exit) || !escape.length ||
            !point(escape[escape.length - 1]!).exit || !(speed > 0)) throw Error("Pickup needs a rendezvous and map exit");
        const meet = point(approach[approach.length - 1]!);
        if (Math.hypot(meet.x - point(g.at).x, meet.y - point(g.at).y) > 120) throw Error("Passenger too far from pickup");
        route(v.kind, point(v.at), [...approach, ...escape]);
      } else if (o.type === "intercept" && !g.route?.length) throw Error("Intercept requires a route");
      if (g.reserve && !plan.triggers.some((t) => t.spawn === g.id)) throw Error("Unscheduled target " + g.id);
    } else {
      point(o.at);
      if (o.radius === "map" ? o.type !== "clear" : !(o.radius > 0)) throw Error("Invalid zone " + o.id);
    }
  }
  if (plan.bonus) {
    const b = plan.bonus;
    if (b.group === b.before || group(b.group).reserve || group(b.before).reserve)
      throw Error("Bonus needs two starting groups");
  }
  for (const t of plan.triggers) {
    if ("bonus" in t.when && !plan.bonus) throw Error("Bonus trigger needs a bonus");
    if (t.spawn && !group(t.spawn).reserve) throw Error("Spawn requires a reserve group");
    const w = t.when;
    if (t.radioDelay != null && !(t.radioDelay >= 0)) throw Error("Invalid radio delay");
    if ("enter" in w && !(w.radius > 0)) throw Error("Invalid trigger radius");
    if ("time" in w && !(w.time >= 0)) throw Error("Invalid trigger time");
    if (t.timer && !(t.timer.seconds >= 0)) throw Error("Invalid timer");
    if ("enter" in w) point(w.enter);
    if ("dead" in w) group(w.dead);
    if ("objective" in w && !objectivesMet(ids, w.objective)) throw Error("Unknown objective " + w.objective);
    if ("objective" in w && w.nearGroup) {
      group(w.nearGroup.id);
      if (!(w.nearGroup.radius > 0)) throw Error("Invalid group proximity radius");
    }
    if ("timer" in w && !plan.triggers.some((t) => t.timer?.id === w.timer)) throw Error("Unknown timer " + w.timer);
  }
  const d = plan.defense;
  if (d) {
    const base = group(d.base);
    if (base.reserve || !d.entries.length || !(d.interval > 0 && d.breachRadius > 0)) throw Error("Invalid defense");
    if (plan.objectives.length) throw Error("Defense uses the command post instead of a finite objective list");
    if (!specOf(base.kind).neutral || !specOf(base.kind).building || (base.count ?? 1) !== 1)
      throw Error("Defense requires one neutral command building");
    for (const id of d.entries) {
      const p = point(id);
      dry(id, p);
      if (Math.hypot(p.x - point(base.at).x, p.y - point(base.at).y) <= d.breachRadius)
        throw Error("Entry inside base " + id);
      route("tank", p, [base.at]);
    }
  }
}
