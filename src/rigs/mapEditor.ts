import type { MissionScene } from "../scenes/missionScene";
import { startDevLaunch, type DevLaunch } from "../scenes/devLaunch";
import { prepareMission } from "../sim/campaign";
import { DESIGNED_MAPS } from "../catalog/designedMaps";
import { UNIT_SPECS } from "../catalog/units";
import type { UnitKind } from "../sim/roster";
import { craftOf } from "../sim/crafts";
import { missionOf } from "../sim/mission";
import { checkDesign, designGrid } from "../sim/checkDesign";
import { LAND_MODE, NAV_CELL, NAV_N, NavGrid } from "../sim/navGrid";
import { generateWorldAsync, WORLD, TEX, type WorldData } from "../worldgen/world";
import type { Design, Point } from "../worldgen/design";
import { extractBiomeTiles } from "../art/sprites";

type Draft = Pick<DevLaunch, "mission" | "craft" | "seed" | "profile">;

function draw(
  canvas: HTMLCanvasElement,
  world: WorldData,
  grid: NavGrid,
  layer: string,
  source: HTMLImageElement,
  selected: string
) {
  const ctx = canvas.getContext("2d")!,
    n = canvas.width,
    k = n / WORLD;
  ctx.fillStyle = "#141512";
  ctx.fillRect(0, 0, n, n);
  if (layer === "source" && source.naturalWidth) ctx.drawImage(source, 0, 0, n, n);
  else if (layer === "height") {
    const img = ctx.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = Math.floor((y * TEX) / n) * TEX + Math.floor((x * TEX) / n),
          j = 4 * (y * n + x);
        const h = world.height[i]! * 255;
        img.data[j] = img.data[j + 1] = h;
        img.data[j + 2] = world.water[i]! >= 0 ? 210 : h;
        img.data[j + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  } else ctx.drawImage(world.canvas, 0, 0, n, n);
  if (layer === "navigation") {
    const r = NAV_CELL * k;
    for (let y = 0; y < NAV_N; y++)
      for (let x = 0; x < NAV_N; x++) {
        const c = y * NAV_N + x;
        ctx.fillStyle = !grid.passable(LAND_MODE, c)
          ? "#f0304088"
          : grid.clearAt(LAND_MODE, c) < 2
            ? "#edb63566"
            : "#0d6a4233";
        ctx.fillRect(x * r, y * r, r, r);
      }
  }
  const circle = (p: Point, radius: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k, radius, 0, Math.PI * 2);
    ctx.stroke();
  };
  ctx.lineWidth = 2;
  ctx.font = "bold 16px monospace";
  for (const st of world.settlements) {
    ctx.fillStyle = "#ffffff99";
    ctx.fillRect(st.x * k - 3, st.y * k - 3, 6, 6);
    ctx.fillText(st.kind, st.x * k + 5, st.y * k);
  }
  const layout = world.layout;
  if (!layout) return;
  const { points, plan, placements } = layout;
  for (const s of plan.stamps) circle(points[s.at]!, s.radius * k, "#eac181");
  for (const o of plan.objectives) if ("at" in o && o.radius !== "map") circle(points[o.at]!, o.radius * k, "#68ffff");
  for (const g of plan.groups) {
    for (const p of placements[g.id]!) circle(p, 5, g.reserve ? "#ffa657" : "#ff5050");
    if (!g.route) continue;
    ctx.strokeStyle = "#ffab62";
    ctx.beginPath();
    for (const id of [g.at, ...g.route]) ctx.lineTo(points[id]!.x * k, points[id]!.y * k);
    ctx.stroke();
  }
  for (const [id, p] of Object.entries(points)) {
    const color = id === selected ? "#ffe244" : id === plan.start ? "#4cff9e" : "white";
    circle(p, 9, color);
    ctx.fillStyle = color;
    ctx.strokeStyle = "#100e0b";
    ctx.lineWidth = 4;
    ctx.strokeText(id, p.x * k + 10, p.y * k - 7);
    ctx.fillText(id, p.x * k + 10, p.y * k - 7);
    ctx.lineWidth = 2;
  }
}

/** F8 only. The draft, preview worker and DOM belong to this editor session. */
export function openMapEditor(s: MissionScene): void {
  if (!s.scene.isActive() || document.getElementById("map-rig")) return;
  const root = document.createElement("div");
  root.id = "map-rig";
  const shadow = root.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
    :host{position:fixed;inset:0;z-index:99999;background:#141411;color:#e7dfc9;font:14px monospace;display:grid;grid-template-columns:1fr minmax(340px,36vw);gap:16px;padding:16px}
    section,aside{display:flex;flex-direction:column;gap:10px;min-height:0;min-width:0}
    nav{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
    strong{color:#ffc653;letter-spacing:2px}button,select,input,textarea{background:#27271f;color:inherit;border:1px solid #6a644e;padding:7px;font:inherit}
    button,select{cursor:pointer}button:hover,button:focus,#play{background:#e8b84a;color:#13110f}
    button:disabled{opacity:.45}textarea{flex:1;resize:none;white-space:pre;line-height:1.45;user-select:text}
    #view{flex:1;overflow:auto;min-height:0}canvas{display:block;margin:auto;width:min(100%,calc(100vh - 185px));cursor:crosshair}
    output{color:#ffcd70;overflow-wrap:anywhere}small{line-height:1.6;color:#c6bda2}
    </style>
    <section><nav><strong>MAP EDITOR</strong><select id="layer"><option>terrain</option><option>height</option><option>navigation</option><option>source</option></select>
    <button id="zoom">2×</button><button id="fit">Fit</button><span id="xy"></span></nav>
    <div id="view"><canvas width="1200" height="1200"></canvas></div>
    <nav>Move <select id="anchor"></select><button id="add">New anchor</button><button id="undo">Undo move</button></nav>
    <nav><select id="tool"><option value="move">Move anchor</option><option value="unit">Place unit</option><option value="target">Destroy target</option><option value="zone">Hold zone</option><option value="pad">Level ground</option><option value="start">Player start</option></select><select id="kind"></select></nav>
    <small>Choose a tool and click terrain. Use JSON for formations, routes and scripted events. Green = start · red = units · orange = reserves and route legs · cyan = zones. Navigation shows blocked cells in red and low clearance in amber.</small></section>
    <aside><nav><select id="template"></select><button id="load">Use template</button><button id="close">Close [F8]</button></nav>
    <small>Edit the mission JSON below. Preview validates placements and routes. Search tries the next five seeds for a valid layout.</small>
    <textarea spellcheck="false" aria-label="Mission JSON"></textarea>
    <output></output><nav><button id="preview">Preview</button><button id="search">Find seed</button><button id="play">Play draft</button>
    <button id="save">Export</button><button id="import">Import</button><input hidden type="file" accept=".json"></nav></aside>`;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => shadow.querySelector<T>(selector)!;
  const canvas = el<HTMLCanvasElement>("canvas"),
    json = el<HTMLTextAreaElement>("textarea");
  const anchor = el<HTMLSelectElement>("#anchor"),
    layer = el<HTMLSelectElement>("#layer"),
    templates = el<HTMLSelectElement>("#template");
  const status = el("output"),
    play = el<HTMLButtonElement>("#play"),
    source = new Image();
  const tool = el<HTMLSelectElement>("#tool"),
    kind = el<HTMLSelectElement>("#kind");
  for (const id of Object.keys(UNIT_SPECS).sort()) kind.add(new Option(id, id));
  kind.value = "radar";
  kind.hidden = true;
  tool.onchange = () => {
    kind.hidden = tool.value !== "unit" && tool.value !== "target";
  };
  const mission = missionOf();
  const empty: Design = {
    title: "CUSTOM",
    briefing: "Secure the landing zone.",
    anchors: { landing: { from: "spawn" } },
    start: "landing",
    stamps: [],
    groups: [],
    objectives: [{ id: "hold", label: "HOLD", type: "hold", at: "landing", seconds: 5, radius: 100 }],
    triggers: [],
  };
  const current: Draft = {
    mission: mission.kind,
    craft: craftOf().kind,
    seed: s.world.seed,
    profile: {
      ...(mission.kind === "custom" ? mission.profile : {}),
      ...(s.campaign ? prepareMission(s.campaign.flight).profile : s.launch?.profile),
      design: s.world.layout?.plan ?? empty,
    },
  };
  const options: Draft[] = [current, ...DESIGNED_MAPS];
  options.forEach((m, i) => templates.add(new Option(i ? m.profile!.design!.title : "Current terrain", String(i))));
  let world = s.world,
    grid = s.nav.grid,
    busy = false,
    revision = 0;
  const history: string[] = [];
  const draftKey = "helistrike.mapEditor.draft";
  const restore = document.createElement("button");
  restore.textContent = "Restore draft";
  el("#save").after(restore);
  restore.onclick = () => {
    const saved = localStorage.getItem(draftKey);
    if (!saved) {
      status.textContent = "No saved preview yet.";
      return;
    }
    json.value = saved;
    invalidate();
    void preview();
  };
  function render() {
    draw(canvas, world, grid, layer.value, source, anchor.value);
  }
  function read(): Draft {
    const draft = JSON.parse(json.value) as Draft;
    if (
      !draft.profile?.design ||
      !draft.craft ||
      craftOf(draft.craft)?.kind !== draft.craft ||
      !draft.mission ||
      missionOf(draft.mission)?.kind !== draft.mission ||
      !Number.isInteger(draft.seed)
    )
      throw Error("Expected mission, craft, integer seed and profile.design");
    if (draft.profile.shapeImage && !/^maps\/[\w.-]+\.png$/.test(draft.profile.shapeImage.url))
      throw Error("Use a local maps/*.png source");
    return draft;
  }
  function invalidate() {
    revision++;
    play.disabled = true;
    status.textContent = "Draft changed. Preview to validate.";
  }
  function write(draft: Draft) {
    json.value = JSON.stringify(draft, null, 2);
    invalidate();
    const last = anchor.value;
    anchor.replaceChildren();
    for (const id of Object.keys(draft.profile!.design!.anchors)) anchor.add(new Option(id, id));
    if (Object.hasOwn(draft.profile!.design!.anchors, last)) anchor.value = last;
  }
  async function preview(search = false) {
    if (busy) return;
    busy = true;
    play.disabled = true;
    const rev = revision;
    try {
      const draft = read();
      const tiles = extractBiomeTiles(s.textures);
      for (let attempt = 0; attempt < (search ? 5 : 1); attempt++) {
        if (search) draft.seed = (draft.seed! + 1) >>> 0;
        try {
          const profile = { ...missionOf(draft.mission).profile, ...draft.profile };
          const candidate = await generateWorldAsync(
            draft.seed!,
            tiles,
            (t, label) => {
              status.textContent = "Seed " + draft.seed + " / " + label + " " + Math.round(t * 100) + "%";
            },
            profile
          );
          if (!root.isConnected || revision !== rev) return;
          const nav = designGrid(candidate);
          world = candidate;
          grid = nav;
          source.removeAttribute("src");
          if (profile.shapeImage) source.src = profile.shapeImage.url;
          render();
          checkDesign(candidate, nav);
          write(draft);
          status.textContent = "Validated seed " + draft.seed + " / " + world.spawns.length + " initial units";
          play.disabled = false;
          try {
            localStorage.setItem(draftKey, json.value);
          } catch {
            status.textContent += " / Local save unavailable. Use Export.";
          }
          return;
        } catch (e) {
          if (!root.isConnected || revision !== rev) return;
          if (!search || attempt === 4) throw e;
        }
      }
    } catch (e) {
      status.textContent = String(e);
    } finally {
      busy = false;
    }
  }
  function close() {
    window.removeEventListener("keydown", key, true);
    s.events.off("shutdown", close);
    root.remove();
    if (s.scene.isPaused()) s.scene.resume();
  }
  function key(e: KeyboardEvent) {
    if (e.key === "F8" || e.key === "Escape") {
      e.preventDefault();
      if (!e.repeat) close();
    }
    e.stopImmediatePropagation();
  }
  function action(id: string, fn: () => void) {
    el(id).onclick = () => {
      try {
        fn();
      } catch (e) {
        status.textContent = String(e);
      }
    };
  }
  action("#close", close);
  action("#load", () => {
    write(options[templates.selectedIndex]!);
    void preview();
  });
  action("#preview", () => void preview());
  action("#search", () => void preview(true));
  action("#zoom", () => (canvas.style.width = canvas.clientWidth * 2 + "px"));
  action("#fit", () => (canvas.style.width = ""));
  action("#add", () => {
    const draft = read(),
      anchors = draft.profile!.design!.anchors;
    const id = prompt("Anchor name");
    if (!id || !/^[a-z][\w-]*$/i.test(id) || id === "spawn" || Object.hasOwn(anchors, id)) return;
    history.push(json.value);
    anchors[id] = { from: "spawn" };
    write(draft);
    anchor.value = id;
  });
  action("#undo", () => {
    const prev = history.pop();
    if (prev) {
      write(JSON.parse(prev));
      void preview();
    }
  });
  action("#play", () => {
    const draft = read();
    close();
    startDevLaunch(s, { ...draft, cheats: s.launch?.cheats ?? { ammo: false, god: false } });
  });
  action("#save", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([json.value], { type: "application/json" }));
    link.download = "helistrike-map.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  const file = el<HTMLInputElement>("input");
  action("#import", () => file.click());
  file.onchange = async () => {
    if (!file.files?.[0]) return;
    json.value = await file.files[0].text();
    invalidate();
    await preview();
  };
  const point = (e: MouseEvent) => ({
    x: Math.round((e.offsetX * WORLD) / canvas.clientWidth),
    y: Math.round((e.offsetY * WORLD) / canvas.clientHeight),
  });
  canvas.onmousemove = (e) => {
    const p = point(e);
    el("#xy").textContent = p.x + ", " + p.y;
  };
  canvas.onclick = (e) => {
    if (busy || (!anchor.value && tool.value === "move")) return;
    try {
      const draft = read();
      history.push(json.value);
      const plan = draft.profile!.design!,
        mode = tool.value;
      let id = anchor.value;
      if (mode !== "move") {
        const prefix = mode === "target" || mode === "unit" ? kind.value : mode;
        let n = 1;
        do id = prefix + "_" + n++;
        while (
          Object.hasOwn(plan.anchors, id) ||
          plan.groups.some((g) => g.id === id) ||
          plan.objectives.some((o) => o.id === id)
        );
        if (mode === "start") plan.start = id;
        if (mode === "pad" || mode === "start")
          plan.stamps.push({ at: id, radius: 72, flatten: true, clearBuildings: true });
        if (plan.defense && (mode === "target" || mode === "zone"))
          throw Error("Use a finite mission for objective tools.");
        if (mode === "zone")
          plan.objectives.push({ id, label: "HOLD " + id, type: "hold", at: id, seconds: 5, radius: 100 });
        if (mode === "target" || mode === "unit") {
          plan.groups.push({ id, kind: kind.value as UnitKind, at: id });
          if (mode === "target") plan.objectives.push({ id, label: id.toUpperCase(), type: "destroy", group: id });
        }
      }
      plan.anchors[id] = point(e);
      write(draft);
      anchor.value = id;
      void preview();
    } catch (err) {
      status.textContent = String(err);
    }
  };
  json.oninput = invalidate;
  layer.onchange = anchor.onchange = source.onload = render;
  document.body.append(root);
  s.scene.pause();
  s.events.once("shutdown", close);
  window.addEventListener("keydown", key, true);
  write(current);
  if (current.profile?.shapeImage) source.src = current.profile.shapeImage.url;
  render();
  if (world.layout) {
    play.disabled = false;
    status.textContent = "Current mission / seed " + world.seed;
  } else status.textContent = "Preview to replace generated forces with the draft.";
}
