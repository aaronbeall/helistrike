import { NAV_COLORS, paintNavCell } from "../render/previewNavigation";
import { WORLD } from "../worldgen/dims";

type XY = [number, number];
type Area = { at: XY; badge?: XY; radius: number; label: string };
type Threat = { ranges: number[]; sight: number; lock: number; random: boolean };
export type MapPreview = {
  topo: string;
  markers: [number, number, string, string, string | null][];
  routes: { kind: string; path: XY[] }[];
  objectives: Area[];
  zones: Area[];
  events: string[];
  threats: Record<string, Threat | null>;
};
export type Layers = { Tactical: boolean; Mission: boolean; Threat: boolean; Navigation: boolean };
export const SIZE = 532;
const k = SIZE / WORLD;
const gold = "#ffcf64", mint = "#6affd5", violet = "#efa8ff";
type Context = CanvasRenderingContext2D;
const icons: Record<string, string> = {
  armor: "M-5 -3H5V3H-5Z M-4 0A4 2 0 1 1 4 0A4 2 0 1 1 -4 0",
  vehicle: "M-4 -2H4V2H-4Z M-3 3H-2 M2 3H3",
  ship: "M0 -5L4 -1L3 4H-3L-4 -1Z M0 -1V2",
  infantry: "M-2 -2L2 2 M-2 2L2 -2",
  air: "M-5 2L0 -4L5 2L0 0Z M0 0V4",
  radar: "M-5 -4A6 6 0 0 0 5 3L-5 -4 M0 0L4 -5 M0 3V6H-4H4",
  artillery: "M-4 -2H2V4H-4Z M0 0L5 -5",
  sam: "M-5 4L0 -5L5 4Z M0 -5V1",
  tower: "M-4 4L0 -4L4 4 M-4 -3H4 M-3 1H3",
  building: "M-3 3V-1L0 -4L3 -1V3Z",
  site: "M-2 -2H2V2H-2Z",
  launch: "M0 -7L6 5L0 3L-6 5Z",
  ally: "M-2 0H2 M0 -2V2",
  reserve: "M-4 0L0 -4L4 0L0 4Z",
};
const paths = Object.fromEntries(Object.entries(icons).map(([key, path]) => [key, new Path2D(path)]));

function symbol(g: Context, x: number, y: number, kind: string, dense: boolean) {
  const color = kind === "launch" || kind === "ally" ? mint : kind === "reserve" ? violet
    : kind === "site" ? "#ccdeea" : kind === "sam" || kind === "radar" ? "#ffc46c" : "#ff8278";
  const path = paths[kind]!;
  g.save();
  g.translate(x * k, y * k);
  if (dense && kind !== "launch") g.scale(0.55, 0.55);
  g.strokeStyle = "#10161c";
  g.lineWidth = 3.5;
  g.lineJoin = "round";
  g.stroke(path);
  g.fillStyle = kind === "site" || kind === "launch" ? color : "#22181b";
  g.fill(path);
  g.lineWidth = 1.6;
  g.strokeStyle = color;
  g.stroke(path);
  g.restore();
}

function ring(g: Context, x: number, y: number, radius: number, color: string, fill?: string) {
  g.beginPath();
  g.arc(x * k, y * k, radius * k, 0, 2 * Math.PI);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  g.strokeStyle = color;
  g.stroke();
}

function sensor(g: Context, kind: "Sight" | "Fire" | "Lock", x: number, y: number, r: number, dense = false) {
  if (kind === "Sight") ring(g, x, y, r, dense ? "#85e8ff12" : "#85e8ff40");
  else if (kind === "Fire") ring(g, x, y, r, dense ? "#ff735829" : "#ff735890", dense ? "#fa302005" : "#fa302014");
  else ring(g, x, y, r, "#ffdc65", "#ffac2715");
}

function boundary(g: Context, kind: "Trigger" | "Zone", x: number, y: number, radius: number) {
  if (kind === "Trigger") {
    g.setLineDash([4, 4]);
    ring(g, x, y, radius, violet, "#cb70ff0c");
    g.setLineDash([]);
  } else ring(g, x, y, radius, gold, "#ffcf6424");
}

function route(g: Context, kind: string, path: XY[]) {
  g.save();
  g.setLineDash([4, 4]);
  g.strokeStyle = kind === "power" ? "#b7ecff" : violet;
  g.lineWidth = 2;
  g.beginPath();
  for (const [x, y] of path) g.lineTo(x * k, y * k);
  g.stroke();
  g.restore();
}

function objective(g: Context, x: number, y: number, number: number) {
  g.save();
  g.font = "bold 11px monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.strokeStyle = gold;
  g.beginPath();
  g.arc(x, y, 9, 0, 2 * Math.PI);
  g.fillStyle = "#19170f";
  g.fill();
  g.stroke();
  g.fillStyle = gold;
  g.fillText(String(number), x, y);
  g.restore();
}

function threats(g: Context, data: MapPreview) {
  const dense = data.markers.length > 300;
  for (const [x, y, kind, name] of data.markers) {
    if (kind === "reserve" || kind === "site") continue;
    const threat = data.threats[name];
    if (!threat) continue;
    if (threat.sight) sensor(g, "Sight", x, y, threat.sight, dense);
    for (const r of threat.ranges) sensor(g, "Fire", x, y, r, dense);
  }
  g.lineWidth = 2;
  for (const [x, y, kind, name] of data.markers) {
    if (kind === "reserve" || kind === "site") continue;
    const lock = data.threats[name]?.lock;
    if (lock) sensor(g, "Lock", x, y, lock);
    if (lock || kind === "radar") symbol(g, x, y, kind, false);
  }
}

function mission(g: Context, data: MapPreview) {
  for (const z of data.zones) boundary(g, "Trigger", ...z.at, z.radius || 70);
  for (const { kind, path } of data.routes) route(g, kind, path);
  for (const o of data.objectives) if (o.radius) boundary(g, "Zone", ...o.at, o.radius);
  for (const [x, y, kind] of data.markers) if (kind === "reserve") symbol(g, x, y, kind, false);
  const badges: XY[] = [];
  data.objectives.forEach(({ at: [x, y] }, i) => {
    const bx = Math.max(11, Math.min(SIZE - 11, x * k + 12));
    let by = Math.max(11, Math.min(SIZE - 11, y * k - 11));
    while (badges.some(([u, v]) => Math.hypot(bx - u, by - v) < 19)) by = by + 20 > SIZE - 11 ? 11 : by + 20;
    const badge: XY = [bx, by];
    data.objectives[i]!.badge = badge;
    badges.push(badge);
    g.strokeStyle = gold;
    g.beginPath();
    g.moveTo(x * k, y * k);
    g.lineTo(bx, by);
    g.stroke();
    objective(g, bx, by, i + 1);
  });
}

export function paintLayers(g: Context, base: HTMLImageElement, nav: HTMLImageElement | undefined, data: MapPreview, layers: Layers) {
  g.save();
  g.clearRect(0, 0, SIZE, SIZE);
  g.drawImage(base, 0, 0, SIZE, SIZE);
  if (layers.Navigation && nav) {
    g.globalAlpha = 0.68;
    g.imageSmoothingEnabled = false;
    g.drawImage(nav, 0, 0, SIZE, SIZE);
    g.globalAlpha = 1;
  }
  if (layers.Threat) threats(g, data);
  if (layers.Tactical) {
    for (const [x, y, kind] of data.markers)
      if (kind !== "reserve") symbol(g, x, y, kind, data.markers.length > 500);
  }
  if (layers.Mission) mission(g, data);
  g.restore();
}

export function inspect(data: MapPreview, layers: Layers, x: number, y: number) {
  const hits = new Set<string>();
  const distance = (u: number, v: number) => Math.hypot(u * k - x, v * k - y);
  if (layers.Mission) {
    for (const o of data.objectives) {
      if (o.badge && Math.hypot(x - o.badge[0], y - o.badge[1]) < 10) return o.label;
      if (distance(...o.at) < 9) hits.add(o.label);
    }
    for (const z of data.zones) {
      const d = distance(...z.at);
      if (d < 8 || Math.abs(d - z.radius * k) < 3) hits.add(z.label);
    }
  }
  const counts = new Map<string, number>();
  for (const [u, v, kind, name, group] of data.markers) {
    if (distance(u, v) > 9) continue;
    const threat = layers.Threat && kind !== "reserve" && kind !== "site" && data.threats[name];
    if (threat) hits.add(name + (threat.random ? " (possible)" : "") + " · sight " + threat.sight +
      (threat.ranges.length ? " · fire " + threat.ranges.join("/") : "") + (threat.lock ? " · lock " + threat.lock : ""));
    else if (kind === "reserve" ? layers.Mission : layers.Tactical) {
      const key = group ? group + " / " + name : name;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  for (const [name, count] of counts) hits.add(count > 1 ? count + "× " + name : name);
  return Math.round(x / k) + ", " + Math.round(y / k) + "   " + [...hits].join(" · ");
}

// Six rows fit below the map list, even with every overlay active.
export function paintLegend(g: Context, layers: Layers) {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.save();
  g.textBaseline = "middle";
  g.font = '13px "Share Tech Mono", monospace';
  let y = 13;
  function row(group: string, labels: string[], draw: (i: number) => void) {
    if (group) {
      g.fillStyle = "#38392d";
      g.fillRect(0, y - 13, g.canvas.width, 1);
      g.fillStyle = "#e9c583";
      g.fillText(group.toUpperCase(), 2, y);
    }
    labels.forEach((label, i) => {
      const x = 95 + i * (labels.length === 6 ? 77 : 92);
      g.save();
      g.translate(x, y);
      g.lineWidth = 1.6;
      draw(i);
      g.restore();
      g.fillStyle = "#e1d9c2";
      g.fillText(label, x + 13, y);
    });
    y += 24;
  }
  function units(group: string, entries: Record<string, string>) {
    const kinds = Object.keys(entries);
    row(group, Object.values(entries), i => {
      g.scale(1.4, 1.4);
      symbol(g, 0, 0, kinds[i]!, false);
    });
  }
  if (layers.Tactical) {
    units("Tactical", { launch: "Launch", ally: "Ally", infantry: "Infantry", armor: "Armor", vehicle: "Vehicle" });
    units("", { air: "Aircraft", ship: "Ship", sam: "SAM", artillery: "Artillery", tower: "Tower" });
    units("", { radar: "Radar", building: "Building", site: "Site" });
  }
  if (layers.Mission) {
    row("Mission", ["Goal", "Zone", "Trigger", "Reserve", "Route", "Power"], i => {
      if (i === 0) objective(g, 0, 0, 1);
      else if (i < 3) boundary(g, i === 1 ? "Zone" : "Trigger", 0, 0, 8 / k);
      else if (i === 3) { g.scale(1.5, 1.5); symbol(g, 0, 0, "reserve", false); }
      else route(g, i === 5 ? "power" : "route", [[-9 / k, 0], [10 / k, 0]]);
    });
  }
  if (layers.Threat) {
    row("Threat", ["Fire", "Lock", "Sight", "Overlap"], i => {
      g.lineWidth = 2;
      if (i === 3) {
        sensor(g, "Fire", -4 / k, 0, 6 / k);
        sensor(g, "Fire", 4 / k, 0, 6 / k);
      } else {
        const kind = (["Fire", "Lock", "Sight"] as const)[i]!;
        for (let pass = 0; pass < 3; pass++) sensor(g, kind, 0, 0, 8 / k);
      }
    });
  }
  if (layers.Navigation) {
    const names = Object.keys(NAV_COLORS) as (keyof typeof NAV_COLORS)[];
    row("Navigation", names, i => paintNavCell(g, names[i]!, -6, -6, 12));
  }
  g.restore();
}
