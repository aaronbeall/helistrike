import type { CraftKind } from "../sim/crafts";
import type { Settlement } from "./settlements";
import type { DoodadKind, HvSpec, Spawn } from "./world";
import { SCALE, TEX, WORLD } from "./dims";
import { Rng } from "../util/rng";
import type { UnitKind } from "../sim/roster";

export type Point = { x: number; y: number; exit?: true };
export type Anchor =
  | Point
  | { from: string; dx?: number; dy?: number }
  | { feature: Settlement["kind"] | "peak" | "shore"; nearest?: string; index?: number };
export interface Group {
  id: string;
  at: string;
  kind: UnitKind;
  count?: number;
  scaleGuards?: boolean;
  mount?: "cannon" | "arty" | "aa" | "sam";
  formation?: "line" | "column" | "ring" | "loose";
  /** Hand-placed members use world-axis offsets from the group anchor. */
  offsets?: Record<number, { dx: number; dy: number }>;
  spacing?: number;
  angle?: number;
  reserve?: boolean;
  speed?: number;
  route?: string[];
  escort?: string;
}
/** Parallel objectives may be completed in any order. */
export type Prerequisite = string | string[];

export function objectivesMet(done: ReadonlySet<string>, required: Prerequisite): boolean {
  if (typeof required === "string") return done.has(required);
  for (const id of required) if (!done.has(id)) return false;
  return required.length > 0;
}

export type Objective = {
  id: string;
  label: string;
  after?: Prerequisite;
  limit?: number;
  boss?: boolean;
  escort?: boolean;
  advance?: string;
  board?: number;
  handoff?: number;
} & (
  | { type: "destroy"; group: string; also?: string[] }
  | { type: "intercept"; group: string; pickup?: { vehicle: string; approach: string[]; escape: string[]; speed: number; boarded?: string; stranded?: string } }
  | { type: "clear"; at: string; radius: number | "map"; seconds?: never; maxAgl?: never }
  | { type: "hold" | "land" | "enter"; at: string; radius: number; seconds?: number; maxAgl?: number }
);
export type Trigger = {
  when:
    | { bonus: boolean }
    | { objective: Prerequisite; nearGroup?: { id: string; radius: number } }
    | { dead: string }
    | { enter: string; radius: number }
    | { time: number }
    | { timer: string };
  radio?: string;
  urgent?: boolean;
  radioDelay?: number;
  craftRadio?: Partial<Record<CraftKind, string>>;
  spawn?: string;
  timer?: { id: string; seconds: number };
};
export interface Design {
  commander?: boolean;
  groves?: (string | { at: string; plants: [kind: DoodadKind, dx: number, dy: number, size: number][] })[];
  towns?: string[];
  roads?: string[][];
  roadClearance?: number;
  gradeConvoyRoads?: boolean;
  runways?: { at: string; angle: number; width: number; length: number; apron?: number }[];
  powerLines?: string[][];
  airbase?: { guards: string[]; buildingClearance?: number };
  chapter?: string;
  title: string;
  briefing: string;
  anchors: Record<string, Anchor>;
  start: string;
  stamps: {
    at: string;
    radius: number;
    feather?: number;
    flatten?: boolean;
    clearBuildings?: boolean;
    foliage?: number;
  }[];
  groups: Group[];
  objectives: Objective[];
  triggers: Trigger[];
  protectCivilians?: boolean;
  bonus?: { group: string; before: string; label: string };
  defense?: { base: string; entries: string[]; interval: number; breachRadius: number };
}
export interface Layout {
  plan: Design;
  points: Record<string, Point>;
  placements: Record<string, Spawn[]>;
}
export function position(g: Group, center: Point, i: number): Point {
  const offset = g.offsets?.[i];
  if (offset) return { x: center.x + offset.dx, y: center.y + offset.dy };
  const n = g.count ?? 1,
    gap = g.spacing ?? 52;
  const ring = g.formation === "ring";
  const a = (g.angle ?? 0) + (ring ? (i * Math.PI * 2) / n : g.formation === "column" ? Math.PI / 2 : 0);
  const d = ring ? gap : (i - (n - 1) / 2) * gap;
  return { x: center.x + Math.cos(a) * d, y: center.y + Math.sin(a) * d };
}

/** Keep authored squads reproducible and add reinforcements without moving existing troops. */
function loosePosition(
  center: Point, gap: number, placed: Spawn[], nearby: Point[], rng: Rng,
  height: Float32Array, water: Float32Array
): Point {
  for (let attempt = 0; attempt < 160; attempt++) {
    const a = rng.next() * Math.PI * 2;
    const r = gap * Math.sqrt(rng.range(0.18, 1.6 + placed.length * 0.44 + attempt / 48));
    const x = center.x + Math.cos(a) * r, y = center.y + Math.sin(a) * r;
    if (x < 60 || y < 60 || x > WORLD - 60 || y > WORLD - 60) continue;
    if (placed.some(p => Math.hypot(x - p.x, y - p.y) < gap)) continue;
    if (nearby.some(p => Math.hypot(x - p.x, y - p.y) < 43)) continue;
    const cell = Math.round(y / SCALE) * TEX + Math.round(x / SCALE);
    const pad = Math.ceil(10 / SCALE);
    let clear = true;
    for (const dy of [-pad, 0, pad]) for (const dx of [-pad, 0, pad]) {
      const j = cell + dy * TEX + dx;
      if (water[j]! >= 0 || Math.abs(height[j]! - height[cell]!) > 0.03) clear = false;
    }
    if (clear) return { x, y };
  }
  throw Error("No room for squad at " + center.x + ", " + center.y);
}

/** A null raw grid resolves placements against existing terrain without modifying it. */
export function layOut(
  plan: Design,
  spawn: Point,
  settlements: Settlement[],
  height: Float32Array,
  water: Float32Array,
  raw: Float32Array | null,
  spawns: Spawn[],
  hv: HvSpec[]
): Layout {
  const points: Record<string, Point> = Object.assign(Object.create(null), { spawn });
  const pending = new Set<string>();
  function resolve(id: string): Point {
    if (points[id]) return points[id]!;
    const a = plan.anchors[id];
    if (!a || pending.has(id)) throw Error("Missing or circular anchor " + id);
    pending.add(id);
    let p: Point;
    if ("from" in a) {
      const origin = resolve(a.from);
      p = { x: origin.x + (a.dx ?? 0), y: origin.y + (a.dy ?? 0) };
    } else if ("feature" in a) {
      const origin = resolve(a.nearest ?? "spawn");
      const dist = (q: Point) => Math.hypot(q.x - origin.x, q.y - origin.y);
      const candidates: Point[] = settlements.filter((s) => s.kind === a.feature);
      if (a.feature === "shore" || a.feature === "peak") {
        for (let y = 32; y < TEX - 32; y += 6)
          for (let x = 32; x < TEX - 32; x += 6) {
            const j = y * TEX + x;
            if (water[j]! >= 0) continue;
            const around = [j - 6, j + 6, j - TEX * 6, j + TEX * 6];
            if (
              a.feature === "shore"
                ? around.some((k) => water[k]! >= 0)
                : around.every((k) => height[k]! < height[j]!) && height[j]! > 0.5
            )
              candidates.push({ x: x * SCALE, y: y * SCALE });
          }
      }
      const hit = candidates.sort((l, r) => dist(l) - dist(r))[a.index ?? 0];
      if (!hit) throw Error(id + " needs " + a.feature);
      p = { x: hit.x, y: hit.y };
    } else p = a;
    const inside = (v: number) => v >= 60 && v <= WORLD - 60;
    const edge = (v: number) => v === 0 || v === WORLD;
    const valid = p.exit ? (edge(p.x) && inside(p.y)) || (edge(p.y) && inside(p.x)) : inside(p.x) && inside(p.y);
    if (!valid) throw Error(id + " outside map");
    pending.delete(id);
    return (points[id] = p);
  }
  if (Object.hasOwn(plan.anchors, "spawn")) throw Error("The generated spawn anchor is reserved");
  for (const id of Object.keys(plan.anchors)) resolve(id);
  if (raw) applyTerrain(plan, resolve, settlements, height, water, raw);
  const placements: Record<string, Spawn[]> = Object.create(null);
  const fixed: Point[] = [];
  if (plan.groups.some(g => g.formation === "loose")) {
    for (const g of plan.groups) {
      if (g.formation === "loose") continue;
      const origin = resolve(g.at);
      for (let i = 0; i < Math.min(g.count ?? 1, 256); i++) fixed.push(position(g, origin, i));
    }
  }
  for (const g of plan.groups) {
    if (!g.id || placements[g.id] || !Number.isInteger(g.count ?? 1) || (g.count ?? 1) < 1 || (g.count ?? 1) > 256)
      throw Error("Invalid group " + g.id);
    const list: Spawn[] = (placements[g.id] = []);
    const objective = plan.objectives.find((o) => "group" in o && (o.group === g.id || (o.type === "destroy" && o.also?.includes(g.id))));
    for (const id of g.route ?? []) resolve(id);
    const center = resolve(g.at);
    const rng = g.formation === "loose" ? new Rng(Math.imul(center.x, 73856093) ^ Math.imul(center.y, 19349663)) : undefined;
    const nearby = rng && fixed.filter(p => Math.hypot(p.x - center.x, p.y - center.y) < 200);
    for (let i = 0; i < (g.count ?? 1); i++) {
      const p = rng && nearby ? loosePosition(center, g.spacing ?? 35, list, nearby, rng, height, water) : position(g, center, i);
      const angle = rng ? (g.angle ?? 0) + rng.range(-1.3, 1.3) : g.angle;
      list.push({ ...p, kind: g.kind, mount: g.mount, angle, hv: objective?.id, group: g.id });
    }
    // Preserve the seeded scatter of every other member.
    if (rng && g.offsets) for (let i = 0; i < list.length; i++) {
      if (g.offsets[i]) Object.assign(list[i]!, position(g, center, i));
    }
    if (!g.reserve) spawns.push(...list);
  }
  for (const line of plan.powerLines ?? []) {
    const a = placements[line[0]!]?.[0], b = placements[line[line.length - 1]!]?.[0];
    if (!a || !b) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    for (const id of line) {
      const node = placements[id]?.[0];
      if (node?.kind === "military_pylon" || node?.kind === "pylon") node.angle ??= angle;
    }
  }
  for (const o of plan.objectives) {
    const target = "group" in o ? placements[o.group]?.[0] : undefined;
    const p = "at" in o ? resolve(o.at) : target;
    if (!p) throw Error("Missing target " + o.id);
    hv.push({ id: o.id, name: o.label, kind: "objective", x: p.x, y: p.y });
  }
  return { plan, points, placements };
}

function applyTerrain(
  plan: Design, resolve: (id: string) => Point, settlements: Settlement[],
  height: Float32Array, water: Float32Array, raw: Float32Array
): void {
  // Keep procedural buildings out of scripted vehicle lanes, including their turning room.
  const lane = plan.roadClearance;
  if (lane) for (const road of plan.roads ?? []) {
    const grade = plan.gradeConvoyRoads && resolve(road[road.length - 1]!).exit;
    for (let i = 1; i < road.length; i++) {
      const a = resolve(road[i - 1]!), b = resolve(road[i]!);
      const dx = b.x - a.x, dy = b.y - a.y;
      // Grade convoy lanes across steep banks without extending the deck inland.
      if (b.exit || grade) {
        const cell = (v: number) => Math.max(0, Math.min(TEX - 1, Math.floor(v / SCALE)));
        const start = cell(a.y) * TEX + cell(a.x), end = cell(b.y) * TEX + cell(b.x);
        const x1 = cell(Math.max(a.x, b.x) + lane), y1 = cell(Math.max(a.y, b.y) + lane);
        for (let y = cell(Math.min(a.y, b.y) - lane); y <= y1; y++)
          for (let x = cell(Math.min(a.x, b.x) - lane); x <= x1; x++) {
            const j = y * TEX + x;
            const px = x * SCALE - a.x, py = y * SCALE - a.y;
            const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
            const blend = Math.min(1, 2 * (1 - Math.hypot(px - t * dx, py - t * dy) / lane));
            if (blend <= 0 || water[j]! >= 0) continue;
            height[j] += (height[start]! * (1 - t) + height[end]! * t - height[j]!) * blend;
            raw[j] += (raw[start]! * (1 - t) + raw[end]! * t - raw[j]!) * blend;
          }
      }
      for (const site of settlements) {
        if (site.kind === "bridge") continue;
        site.parts = site.parts.filter(p => {
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) > lane + Math.hypot(p.w, p.l) / 2;
        });
      }
    }
  }
  const pad = resolve(plan.start);
  const clearance = plan.airbase?.buildingClearance;
  if (clearance) for (const s of settlements) {
    if (s.kind !== "bridge")
      s.parts = s.parts.filter(b => Math.hypot(b.x - pad.x, b.y - pad.y) > clearance + Math.hypot(b.w, b.l) / 2);
  }
  for (const stamp of plan.stamps) {
    const p = resolve(stamp.at),
      r = stamp.radius;
    if (stamp.feather != null && !(stamp.feather >= 0 && stamp.feather <= WORLD)) throw Error("Invalid stamp feather");
    if (stamp.foliage != null && !(stamp.foliage >= 0 && stamp.foliage <= 1))
      throw Error("Foliage fraction must be 0 to 1");
    if (!(r > 0 && r <= WORLD)) throw Error("Invalid stamp radius");
    if (stamp.clearBuildings)
      for (const s of settlements) {
        if (s.kind !== "bridge")
          s.parts = s.parts.filter((b) => Math.hypot(b.x - p.x, b.y - p.y) > r + Math.max(b.w, b.l) / 2);
      }
    if (!stamp.flatten) continue;
    const center = Math.floor(p.y / SCALE) * TEX + Math.floor(p.x / SCALE);
    if (water[center]! >= 0) throw Error(stamp.at + " is underwater");
    for (let y = Math.max(0, Math.floor((p.y - r - 32) / SCALE)); y < Math.min(TEX, (p.y + r + 32) / SCALE); y++)
      for (let x = Math.max(0, Math.floor((p.x - r - 32) / SCALE)); x < Math.min(TEX, (p.x + r + 32) / SCALE); x++) {
        const j = y * TEX + x,
          d = Math.hypot(x * SCALE - p.x, y * SCALE - p.y);
        if (d > r + 32) continue;
        if (water[j]! >= 0) {
          if (d <= r) throw Error(stamp.at + " overlaps water");
          continue;
        }
        const blend = Math.min(1, (r + 32 - d) / 32);
        const t = stamp.feather ? blend * blend * (3 - 2 * blend) : blend;
        height[j] += (height[center]! - height[j]!) * t;
        raw[j] += (raw[center]! - raw[j]!) * t;
      }
  }
  for (const strip of plan.runways ?? []) {
    const { x, y } = resolve(strip.at);
    const { angle: rot, width: w, length: l, apron = 0 } = strip;
    if (![rot, w, l, apron].every(Number.isFinite) || !(l > w && w > 0 && l <= WORLD && apron >= 0 && apron <= WORLD)) throw Error("Invalid runway " + strip.at);
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let a = -l / 2; a <= l / 2; a += 8) {
      for (let b = -w / 2; b <= w / 2 + apron; b += 8) {
        const tx = Math.round((x + a * c - b * s) / SCALE), ty = Math.round((y + a * s + b * c) / SCALE);
        if (tx < 0 || ty < 0 || tx >= TEX || ty >= TEX || water[ty * TEX + tx]! >= 0)
          throw Error("Runway crosses water or boundary " + strip.at);
      }
    }
    settlements.push({ kind: "airfield", x, y, parts: [{ kind: "runway", x, y, rot, w, l, apron }] });
  }
}
