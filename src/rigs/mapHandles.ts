import type { Layers } from "./mapLayers";
import { specOf } from "../sim/roster";
import type { Design, Layout, Point } from "../worldgen/design";
import { WORLD } from "../worldgen/dims";

export type Picked = { at: string; group?: string; index?: number; grove?: number };
export type Handle = Picked &
  Point & {
    title: string;
    hiddenMarker?: boolean;
    reserve?: boolean;
    category?: "building" | "infantry" | "air" | "boat" | "vehicle";
    objective?: string;
    bonus?: string;
  };
export type Drag = { hit: Handle; dx: number; dy: number };

export function handles(layout: Layout): Handle[] {
  const { plan, points, placements } = layout;
  const out: Handle[] = [];
  for (const [at, a] of Object.entries(plan.anchors)) {
    const mode = "from" in a ? "relative to " + a.from : "feature" in a ? a.feature : "absolute";
    const objective = plan.objectives
      .filter((o) => "at" in o && o.at === at)
      .map((o) => o.label)
      .join(" / ");
    const links = plan.groups.filter((g) => g.at === at).map((g) => specOf(g.kind).label + " × " + (g.count ?? 1));
    out.push({ at, ...points[at], objective, title: ["Anchor · " + at + " · " + mode, ...links].join("\n") });
  }
  for (const g of plan.groups)
    placements[g.id].forEach((p, index) => {
      const spec = specOf(g.kind);
      out.push({
        x: p.x,
        y: p.y,
        at: g.at,
        group: g.id,
        reserve: g.reserve,
        category: spec.building
          ? "building"
          : spec.organic
            ? "infantry"
            : spec.aerial
              ? "air"
              : spec.water
                ? "boat"
                : "vehicle",
        objective: plan.objectives.find((o) => o.id === p.hv)?.label,
        bonus: plan.bonus?.group === g.id ? plan.bonus.label : undefined,
        index,
        title:
          (g.kind === "tower" && g.mount ? g.mount.toUpperCase() + " TOWER" : specOf(g.kind).label) +
          " #" +
          (index + 1) +
          (g.reserve ? " · Reserve" : "") +
          "\n" +
          g.id +
          " @ " +
          g.at,
      });
    });
  plan.groves?.forEach((g, grove) => {
    if (typeof g === "string") return;
    const p = points[g.at];
    g.plants.forEach(([kind, x, y], index) =>
      out.push({ at: g.at, grove, index, x: p.x + x, y: p.y + y, title: kind + " · " + g.at }),
    );
  });
  return out;
}

export function moveHandle(plan: Design, points: Layout["points"], h: Picked, x: number, y: number) {
  const a = plan.anchors[h.at],
    p = points[h.at];
  if (h.index != null) {
    const dx = Math.round(x - p.x),
      dy = Math.round(y - p.y);
    if (h.group) {
      const g = plan.groups.find((g) => g.id === h.group)!;
      (g.offsets ??= {})[h.index] = { dx, dy };
    } else {
      const g = plan.groves![h.grove!];
      if (typeof g !== "string") [g.plants[h.index][1], g.plants[h.index][2]] = [dx, dy];
    }
  } else if ("from" in a) {
    const origin = points[a.from];
    a.dx = x - origin.x;
    a.dy = y - origin.y;
  } else {
    if ("feature" in a) throw Error("Choose Fixed in the inspector before moving a feature anchor.");
    if (a.exit) {
      if (a.x === 0 || a.x === WORLD) x = a.x;
      else y = a.y;
    }
    a.x = x;
    a.y = y;
  }
}

// Object centers and crosshair arms have separate hit areas even at the same location.
function radius(h: Handle, scale: number) {
  const zoom = Math.min(1, scale * 3.6);
  return h.index == null
    ? 7 + zoom * 3
    : h.grove != null
      ? 2 + zoom * 2
      : h.category === "infantry"
        ? 1.6 + zoom * 2
        : h.category === "building"
          ? 4 + zoom * 3
          : 3.5 + zoom * 3;
}
export function hitTest(items: Handle[], p: Point, scale: number, mode: string) {
  let best = 10.1,
    hit: Handle | undefined;
  for (const h of items) {
    if (h.hiddenMarker) continue;
    if (mode === "objectives" && !h.objective && !h.bonus) continue;
    const anchor = h.index == null;
    if ((mode === "anchors" && !anchor) || (mode === "objects" && anchor)) continue;
    const d = Math.hypot(h.x - p.x, h.y - p.y) * scale;
    const r = radius(h, scale);
    const offAxis = Math.min(Math.abs(h.x - p.x), Math.abs(h.y - p.y)) * scale;
    const score = !anchor ? (d / r) * 7 : mode === "anchors" ? (d / r) * 8
      : Math.min(d + 3, Math.abs(d - r) + offAxis * 2);
    if (score < best) {
      best = score;
      hit = h;
    }
  }
  return hit;
}

export function overlay(
  canvas: HTMLCanvasElement,
  layout: Layout,
  items: Handle[],
  pick: Picked,
  mode: string,
  layers: Layers,
  drag?: Drag,
) {
  const ctx = canvas.getContext("2d")!,
    k = canvas.width / WORLD,
    u = canvas.width / (canvas.clientWidth || 900);
  const { plan, points } = layout;
  const gold = "#ffda57",
    sky = "#65eaff";
  ctx.save();
  ctx.scale(u, u);
  const scale = k / u;
  const line = (ps: Point[], color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const p of ps) if (p) ctx.lineTo(p.x * scale, p.y * scale);
    ctx.stroke();
  };
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  if (layers.has("anchors"))
    for (const h of items) {
      if (h.hiddenMarker) continue;
      const a = plan.anchors[h.at];
      if (h.at === pick.at && h.index != null) line([points[h.at], h], gold);
      if (h.index == null && "from" in a && (h.at === pick.at || a.from === pick.at)) line([points[a.from], h], sky);
    }
  if (drag) line([drag.hit, { x: drag.hit.x + drag.dx, y: drag.hit.y + drag.dy }], gold);
  ctx.setLineDash([]);
  const selected = (h: Handle) =>
    h.at === pick.at && h.index === pick.index && h.group === pick.group && h.grove === pick.grove;
  const priority = (h: Handle) =>
    selected(h)
      ? 5
      : h.at === pick.at
        ? 4
        : h.objective || h.bonus
          ? 3
          : h.category === "building"
            ? 2
            : h.category === "infantry" || h.grove != null
              ? 0
              : 1;
  const sorted = items.slice().sort((a, b) => priority(a) - priority(b));
  for (const h of sorted) {
    if (mode === "objectives" && !h.objective && !h.bonus) continue;
    const anchor = h.index == null,
      attached = h.at === pick.at;
    const active = selected(h);
    ctx.globalAlpha = attached
      ? 1
      : anchor
        ? mode === "objects"
          ? 0.55
          : 1
        : mode === "anchors"
          ? 0.45
          : 1;
    const moved = drag && (active || (attached && drag.hit.index == null));
    const x = (h.x + (moved ? drag.dx : 0)) * scale,
      y = (h.y + (moved ? drag.dy : 0)) * scale;
    const a = plan.anchors[h.at];
    const color = active
      ? gold
      : anchor
        ? layers.has("units") && h.at === plan.start
          ? "#68ffaf"
          : "from" in a
            ? sky
            : "feature" in a
              ? "#dbabff"
              : "#fff"
        : h.grove != null
          ? "#92dc73"
          : h.reserve
            ? "#ffad49"
            : "#ff6358";
    const r = radius(h, scale);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    if (!h.hiddenMarker) {
      if (anchor) {
        for (const sign of [-1, 1]) {
          ctx.moveTo(sign * 2, 0);
          ctx.lineTo(sign * r, 0);
          ctx.moveTo(0, sign * 2);
          ctx.lineTo(0, sign * r);
        }
      } else if (h.category === "building") ctx.rect(-r, -r, 2 * r, 2 * r);
      else if (h.category === "vehicle") ctx.rect(-r, -r * 0.55, 2 * r, 1.1 * r);
      else if (h.category === "air" || h.category === "boat") {
        const tip = h.category === "air" ? -r : r;
        ctx.moveTo(0, tip);
        ctx.lineTo(r, -tip);
        ctx.lineTo(-r, -tip);
        ctx.closePath();
      } else ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.lineWidth = active ? 4 : anchor ? 3 : 2.5;
      ctx.strokeStyle = "#10120edd";
      ctx.stroke();
      if (anchor) {
        ctx.lineWidth = attached ? 2 : 1.4;
        ctx.strokeStyle = color;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    if (h.objective || h.bonus) {
      ctx.globalAlpha = 1;
      const w = h.category === "building" ? 2 * r + 2 : r + 5;
      ctx.beginPath();
      ctx.moveTo(0, -w);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, w);
      ctx.lineTo(-w, 0);
      ctx.closePath();
      ctx.strokeStyle = "#10140f";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = h.bonus ? "#ffcc4a" : sky;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
