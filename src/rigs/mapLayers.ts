import { previewThreat } from "../sim/previewThreat";
import type { Point } from "../worldgen/design";
import { WORLD, type WorldData } from "../worldgen/world";
import type { Handle } from "./mapHandles";

const names = {
  anchors: "Anchors",
  objectives: "Objectives",
  units: "Units",
  buildings: "Buildings",
  scripts: "Routes & triggers",
  terrain: "Stamps & foliage",
  infrastructure: "Infrastructure",
  navigation: "Navigation",
  threats: "Threat ranges",
} as const;
type Layer = keyof typeof names;
export type Layers = Set<Layer>;
const defaults: Layer[] = ["anchors", "units", "buildings", "objectives", "scripts", "terrain"];

export function layerPanel(panel: HTMLDetailsElement, change: () => void): Layers {
  const keys = Object.keys(names) as Layer[];
  const enabled = new Set(defaults);
  const summary = panel.querySelector("summary")!;
  const content = document.createElement("div");
  panel.append(content);
  const boxes = new Map<Layer, HTMLInputElement>();
  const sync = () => {
    for (const [key, input] of boxes) input.checked = enabled.has(key);
    summary.textContent = "Layers · " + enabled.size + "/" + keys.length;
  };
  const actions = document.createElement("nav");
  content.append(actions);
  for (const [name, list] of [
    ["All", keys],
    ["None", []],
    ["Default", defaults],
  ] as const) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      enabled.clear();
      for (const key of list) enabled.add(key);
      sync();
      change();
    };
    actions.append(b);
  }
  for (const key of keys) {
    const box = document.createElement("input"),
      label = document.createElement("label");
    box.type = "checkbox";
    box.onchange = () => {
      if (box.checked) enabled.add(key);
      else enabled.delete(key);
      sync();
      change();
    };
    boxes.set(key, box);
    label.append(box, names[key]);
    if (key === "anchors") {
      const count = document.createElement("span");
      count.id = "anchorCount";
      label.append(count);
    }
    content.append(label);
  }
  sync();
  return enabled;
}

/** Diamonds can remain visible with their underlying placement switched off. */
export function visibleHandles(items: Handle[], layers: Layers): Handle[] {
  const visible: Handle[] = [];
  for (const h of items) {
    const marker = layers.has(
      h.category === "building" ? "buildings" : h.category ? "units" : h.grove != null ? "terrain" : "anchors",
    );
    const objective = layers.has("objectives") ? h.objective : undefined;
    const bonus = layers.has("objectives") ? h.bonus : undefined;
    if (marker || objective || bonus) visible.push({ ...h, objective, bonus, hiddenMarker: !marker });
  }
  return visible;
}

/** Static geometry is composited once per layer change, never during a drag. */
export function drawLayers(ctx: CanvasRenderingContext2D, world: WorldData, layers: Layers) {
  const k = ctx.canvas.width / WORLD;
  ctx.save();
  ctx.scale(k, k);
  ctx.lineWidth = 1.7 / k;
  function ring(p: Point, r: number, color: string) {
    if (!p || !(r > 0)) return;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  function path(nodes: Point[], color: string) {
    ctx.beginPath();
    for (const p of nodes) if (p) ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function cross(p: Point) {
    if (!p) return;
    ctx.fillStyle = "#67ffac";
    ctx.fillRect(p.x - 12 / k, p.y - 3 / k, 24 / k, 6 / k);
    ctx.fillRect(p.x - 3 / k, p.y - 12 / k, 6 / k, 24 / k);
  }
  if (layers.has("infrastructure")) {
    for (const r of world.roads) path(r.nodes, "#ffda94");
    for (const site of world.settlements) {
      if (site.kind === "powerline") path(site.parts, "#c4a2f8");
      for (const p of site.parts) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.strokeStyle = site.kind === "bridge" ? "#fffac0" : "#d5e4f9bb";
        ctx.strokeRect(-p.l / 2, -p.w / 2, p.l, p.w);
        ctx.restore();
      }
    }
  }
  if (layers.has("threats")) {
    const cache = new Map<string, ReturnType<typeof previewThreat>>();
    for (const p of world.spawns) {
      const key = p.kind + ":" + p.mount;
      if (!cache.has(key)) cache.set(key, previewThreat(p));
      const threat = cache.get(key);
      if (!threat) continue;
      ring(p, threat.sight, "#fff1b34d");
      for (const r of threat.ranges) ring(p, r, "#ff6c5959");
      ring(p, threat.lock, "#ff59bcbb");
    }
  }
  if (world.layout) {
    const { plan, points, placements } = world.layout;
    if (layers.has("infrastructure"))
      for (const line of plan.powerLines ?? [])
        path(
          line.map((id) => placements[id]?.[0]),
          "#c4a2f8",
        );
    if (layers.has("terrain")) for (const s of plan.stamps) ring(points[s.at], s.radius, "#eac181");
    if (layers.has("scripts"))
      for (const g of plan.groups)
        if (g.route) path([placements[g.id][0], ...g.route.map((id) => points[id])], "#ffab62");
    if (layers.has("units")) for (const id of plan.airbase?.guards ?? []) cross(points[id]);
    for (const o of plan.objectives) {
      if ("at" in o) {
        if (layers.has("objectives") && o.radius !== "map") ring(points[o.at], o.radius, "#68ffff");
        if (layers.has("units") && (o.board || o.handoff)) cross(points[o.at]);
      }
      if (layers.has("scripts") && o.type === "intercept" && o.pickup)
        path(
          [placements[o.pickup.vehicle]?.[0], ...[...o.pickup.approach, ...o.pickup.escape].map((id) => points[id])],
          "#ffab62",
        );
    }
    if (layers.has("scripts")) {
      ctx.setLineDash([8 / k, 5 / k]);
      if (plan.defense) ring(placements[plan.defense.base]?.[0], plan.defense.breachRadius, "#ed8cff");
      for (const { when: w } of plan.triggers) {
        if ("enter" in w) ring(points[w.enter], w.radius, "#ed8cff");
        if ("nearGroup" in w && w.nearGroup)
          for (const p of placements[w.nearGroup.id] ?? []) ring(p, w.nearGroup.radius, "#ed8cff");
      }
    }
    ctx.setLineDash([]);
    if (layers.has("units")) ring(points[plan.start], 20 / k, "#68ffaf");
  }
  ctx.restore();
}
