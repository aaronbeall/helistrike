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
import { layOut, type Design, type Point } from "../worldgen/design";
import { extractBiomeTiles } from "../art/sprites";

import { handles, hitTest, moveHandle, overlay, type Drag, type Handle, type Picked } from "./mapHandles";
import { drawLayers, layerPanel, visibleHandles, type Layers } from "./mapLayers";
import { inspect } from "./mapInspector";

type Draft = Pick<DevLaunch, "mission" | "craft" | "seed" | "profile">;

function draw(
  canvas: HTMLCanvasElement,
  world: WorldData,
  grid: NavGrid,
  layer: string,
  source: HTMLImageElement,
  layers: Layers,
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
  if (layers.has("navigation")) {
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
  drawLayers(ctx, world, layers);
}

/** F8 only. The draft, preview worker and DOM belong to this editor session. */
export function openMapEditor(s: MissionScene): void {
  if (!s.scene.isActive() || document.getElementById("map-rig")) return;
  const root = document.createElement("div");
  root.id = "map-rig";
  const shadow = root.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
    :host{position:fixed;inset:0;z-index:99999;background:#141411;color:#e7dfc9;font:14px monospace;display:grid;grid-template-columns:1fr minmax(355px,32vw);gap:16px;padding:16px}
    section,aside{display:flex;flex-direction:column;gap:10px;min-height:0;min-width:0}
    nav{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
    strong{color:#ffc653;letter-spacing:2px}button,select,input,textarea{background:#27271f;color:inherit;border:1px solid #6a644e;padding:7px;font:inherit}
    button,select{cursor:pointer}button:hover,button:focus,#play:enabled,#preview.dirty{background:#e8b84a;color:#13110f}
    button:disabled{opacity:.45}textarea{flex:1;resize:none;white-space:pre;line-height:1.45;user-select:text}
    #view{flex:1;overflow:auto;min-height:0}canvas{display:block;margin:auto;width:min(100%,calc(100vh - 185px));cursor:crosshair}
    output{color:#ffcd70;overflow-wrap:anywhere}small{line-height:1.6;color:#c6bda2}
    #inspect{overflow:auto;flex:1;min-height:0;padding-right:5px}
    .heading{display:flex;align-items:center;justify-content:space-between;background:#191b16;position:sticky;top:0;padding:8px;z-index:1}
    .heading button:enabled,.picked{background:#ffca61;color:#161812}
    details{border:1px solid #494937;background:#20211b;margin-bottom:5px;padding:8px}
    summary{cursor:pointer;color:#eadab2;overflow-wrap:anywhere}
    details[open]>summary{padding-bottom:9px;color:#ffce70}
    label{display:grid;grid-template-columns:34% 1fr;align-items:center;gap:6px;margin:4px 0;color:#bfbca8}
    label>*{min-width:0;padding:5px;color:#fff}input[type=checkbox]{justify-self:start;accent-color:#ffc653}
    h4{color:#aaa78f;letter-spacing:2px;font-size:11px;margin:16px 0 7px}
    #inspect button{margin:2px}#inspect small{display:block}
    #template{max-width:47%}#raw{margin:0}#raw[open]{height:40%}textarea{width:100%;height:85%;box-sizing:border-box}
    canvas{touch-action:none;width:min(100%,calc(100vh - 240px))}#hover{position:fixed;pointer-events:none;background:#131510f7;color:#ebdfbb;border:1px solid #af9757;padding:10px;box-shadow:0 3px 16px #0009;white-space:pre-line;max-width:310px;line-height:1.5;z-index:5;overflow-wrap:anywhere}
    #hover b{color:#7deaff;display:block}
    #key{font-size:12px;color:#ddd4b9;gap:12px}#key b{color:#7eeaff}#key em{color:#ffcb52;font-style:normal}
    #view{background:#0d0e0b}#inspect:empty:before{content:"Select an anchor on the map."}
    #xy{font-size:12px}#inspect input,#inspect textarea{user-select:text}
    #layers{position:relative;margin:0;background:#27271f}
    #layers summary{padding:0;color:#ffce70}
    #layers>div{position:absolute;top:calc(100% + 5px);left:0;z-index:8;width:min(365px,60vw);max-height:calc(100vh - 112px);overflow:auto;background:#191b16fa;padding:12px;box-shadow:0 8px 24px #0009;border:1px solid #817456;display:grid;grid-template-columns:1fr 1fr;gap:3px 6px}
    #layers nav{grid-column:1/-1;margin-bottom:6px}
    #layers label{display:flex;cursor:pointer;font-size:13px;margin:0;padding:3px;color:#eee6d0}
    #layers label:hover{background:#464336}#layers input{margin:1px}
    #preview.dirty{font-weight:bold;border-color:#ffde89}
    #preview.dirty::before{content:"● "}
    #autoLabel{display:flex;cursor:pointer;padding:4px}
    #toolbar{gap:5px}#toolbar button[aria-pressed=true]{background:#ffc653;color:#171610}
    #toolbar button{min-width:70px}#toolbar select,#toolbar input{max-width:165px}
    #undo{margin-left:auto}#toolbar button:disabled{cursor:default;background:#27271f;color:#aaa78f}
    #finder{position:relative}#finder input,#finder select{box-sizing:border-box;width:100%}
    #finder select{position:absolute;left:0;top:100%;z-index:6;box-shadow:0 8px 20px #0009}
    #finder option{padding:5px}#finder input{user-select:text}
    </style>
    <section><nav><strong>MAP EDITOR</strong><details id="layers"><summary>Layers</summary></details><select id="layer"><option>terrain</option><option>height</option><option>source</option></select>
    <button id="zoom">2×</button><button id="fit">Fit</button><select id="filter"><option value="all">Pick all</option><option value="anchors">Anchors only</option><option value="objects">Objects only</option><option value="objectives">Objectives only</option></select><span id="xy"></span></nav>
    <div id="view"><canvas width="1200" height="1200"></canvas></div>
    <div id="hover" hidden></div><nav id="key"><span>＋ Anchor</span><span>● Infantry</span><span>▬ Vehicle</span><span>▲ Air</span><span>▼ Boat</span><span>■ Building</span><b>◇ Objective</b><em>◇ Bonus</em><span style="color:#ffad49">Reserve</span></nav>
    <nav id="toolbar" aria-label="Map tools"><button id="select">Select</button><button id="add">+ Add</button>
    <select id="tool" aria-label="Add to map" hidden><option value="anchor">Empty anchor</option><option value="unit">Place unit</option><option value="target">Destroy target</option><option value="zone">Hold zone</option><option value="pad">Level ground</option><option value="start">Player start</option></select><select id="kind" aria-label="Unit type" hidden></select>
    <input id="name" aria-label="New anchor name" placeholder="Name (optional)" hidden>
    <button id="undo" title="Undo (Ctrl+Z)" disabled>↶ Undo</button><button id="redo" title="Redo (Ctrl+Shift+Z)" disabled>↷ Redo</button></nav>
    <small id="hint">Drag a crosshair arm to move the anchor, or drag an icon to offset one object. Hover for details. Zoom with the wheel.</small></section>
    <aside><nav><select id="template"></select><button id="load">Use template</button><button id="close">Close [F8]</button></nav>
    <div id="finder"><input type="search" id="query" placeholder="Search anchors…" aria-label="Search anchors" autocomplete="off">
    <select id="anchor" aria-label="Matching anchors" size="7" hidden></select></div>
    <div id="inspect"></div>
    <details id="raw"><summary>Advanced · mission JSON</summary><textarea spellcheck="false" aria-label="Mission JSON"></textarea></details>
    <output></output><nav><button id="preview">Regenerate</button><label id="autoLabel"><input type="checkbox" id="auto">Auto</label><button id="search">Find seed</button><button id="play">Play draft</button>
    <button id="save">Export</button><button id="import">Import</button><input hidden type="file" accept=".json"></nav></aside>`;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => shadow.querySelector<T>(selector)!;
  const canvas = el<HTMLCanvasElement>("#view canvas"),
    json = el<HTMLTextAreaElement>("textarea");
  const anchor = el<HTMLSelectElement>("#anchor"),
    layer = el<HTMLSelectElement>("#layer"),
    templates = el<HTMLSelectElement>("#template");
  const status = el("output"),
    regenerate = el<HTMLButtonElement>("#preview"),
    auto = el<HTMLInputElement>("#auto"),
    play = el<HTMLButtonElement>("#play"),
    source = new Image();
  const tool = el<HTMLSelectElement>("#tool"),
    kind = el<HTMLSelectElement>("#kind");
  for (const id of Object.keys(UNIT_SPECS).sort()) kind.add(new Option(id, id));
  kind.value = "radar";
  const name = el<HTMLInputElement>("#name"),
    query = el<HTMLInputElement>("#query");
  const hint = el("#hint"),
    guidance = hint.textContent;
  let adding = false;
  function setAdding(on: boolean) {
    adding = on;
    el("#select").setAttribute("aria-pressed", String(!on));
    el("#add").setAttribute("aria-pressed", String(on));
    tool.hidden = !on;
    kind.hidden = !on || (tool.value !== "unit" && tool.value !== "target");
    name.hidden = !on || tool.value !== "anchor";
    hint.textContent = on
      ? "Click the map to place a new anchor. Use Attach here in the inspector to add to an existing anchor. Esc cancels."
      : guidance;
    canvas.style.cursor = on ? "crosshair" : "default";
  }
  tool.onchange = () => setAdding(true);
  setAdding(false);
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
  let generated = world;
  let validated = world.layout ? JSON.stringify(current, null, 2) : "";
  let autoTimer = 0;
  type Snapshot = { text: string; selection: Picked };
  const history: Snapshot[] = [],
    future: Snapshot[] = [];
  const snapshot = (): Snapshot => ({ text: json.value, selection: { ...picked } });
  function syncHistory() {
    el<HTMLButtonElement>("#undo").disabled = busy || !history.length;
    el<HTMLButtonElement>("#redo").disabled = busy || !future.length;
  }
  function checkpoint() {
    history.push(snapshot());
    if (history.length > 100) history.shift();
    future.length = 0;
    syncHistory();
  }
  function resetHistory() {
    history.length = future.length = 0;
    syncHistory();
    setAdding(false);
  }
  function travel(from: Snapshot[], to: Snapshot[]) {
    if (busy) return;
    const entry = from.pop();
    if (!entry) return;
    to.push(snapshot());
    picked = entry.selection;
    setAdding(false);
    edit(JSON.parse(entry.text));
    syncHistory();
  }
  const draftKey = "helistrike.mapEditor.draft";
  const restore = document.createElement("button");
  restore.textContent = "Restore draft";
  el("#save").after(restore);
  restore.onclick = () => {
    if (pending()) return;
    const saved = localStorage.getItem(draftKey);
    if (!saved) {
      status.textContent = "No saved preview yet.";
      return;
    }
    resetHistory();
    json.value = saved;
    invalidate();
    void preview();
  };
  const panel = el<HTMLDetailsElement>("#layers");
  const layers = layerPanel(panel, render);
  shadow.addEventListener("pointerdown", (e) => {
    if (!panel.contains(e.target as Node)) panel.open = false;
  });
  const background = document.createElement("canvas");
  const filter = el<HTMLSelectElement>("#filter");
  let items: Handle[] = [],
    picked: Picked = { at: "" };
  function paint(drag?: Drag) {
    const size = Math.max(1200, Math.min(3000, Math.round(canvas.clientWidth * devicePixelRatio)));
    if (canvas.width !== size) canvas.width = canvas.height = size;
    canvas.getContext("2d")!.drawImage(background, 0, 0, size, size);
    if (world.layout) overlay(canvas, world.layout, items, picked, filter.value, layers, drag);
  }
  function render() {
    background.width = background.height = 1200;
    draw(background, world, grid, layer.value, source, layers);
    const count = world.layout ? Object.keys(world.layout.plan.anchors).length : 0;
    el("#anchorCount").textContent = "(" + count + ")";
    items = world.layout ? visibleHandles(handles(world.layout), layers) : [];
    paint();
  }
  const inspector = el("#inspect");
  function pending() {
    if (!inspector.querySelector("button[type=submit]:enabled")) return false;
    status.textContent = "Apply or revert inspector edits first.";
    return true;
  }
  let anchorIds: string[] = [];
  function dismissSearch() {
    anchor.hidden = true;
    query.value = "";
  }
  function matchAnchors() {
    const text = query.value.trim().toLowerCase();
    const ids = anchorIds.filter((id) => id.toLowerCase().includes(text));
    anchor.replaceChildren(...ids.map((id) => new Option(id, id)));
    if (!ids.length) anchor.add(new Option("No matching anchors", ""));
    anchor.selectedIndex = Math.max(
      0,
      ids.findIndex((id) => id.toLowerCase() === text),
    );
    anchor.hidden = false;
  }
  function chooseAnchor() {
    const id = anchor.value;
    if (!id || busy || pending()) return;
    setAdding(false);
    select({ at: id });
    query.blur();
    const p = world.layout?.points[id];
    if (p) centerMap(p);
  }
  function centerMap(p: Point) {
    const view = el("#view");
    view.scrollTo(
      (p.x * canvas.clientWidth) / WORLD - view.clientWidth / 2,
      (p.y * canvas.clientHeight) / WORLD - view.clientHeight / 2,
    );
  }
  function select(next: Picked) {
    if (pending() || busy || !anchorIds.includes(next.at)) return;
    dismissSearch();
    picked = next;
    inspector.scrollTop = 0;
    refresh();
    paint();
  }
  function refresh() {
    const draft = read();
    inspect(inspector, draft.profile!.design!, world.layout, picked, select, (next) => {
      if (busy) return;
      checkpoint();
      picked = next;
      edit(draft);
    });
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
    window.clearTimeout(autoTimer);
    const dirty = json.value !== validated;
    regenerate.classList.toggle("dirty", dirty);
    regenerate.title = dirty ? "Rebuild terrain and validate the edited draft" : "Regenerate the current map";
    play.disabled = dirty;
    status.textContent = dirty ? "Draft changed · Regenerate to validate" : "Validated seed " + generated.seed;
  }
  function write(draft: Draft) {
    json.value = JSON.stringify(draft, null, 2);
    invalidate();
    anchorIds = Object.keys(draft.profile!.design!.anchors);
    if (!anchorIds.includes(picked.at)) picked = { at: anchorIds[0] ?? "" };
    anchor.disabled = false;
    query.disabled = busy;
    dismissSearch();
    refresh();
  }
  function edit(draft: Draft) {
    let error: unknown;
    try {
      if (JSON.stringify(draft, null, 2) === validated) {
        world = generated;
      } else {
        const { settlements, height, water, spawnX, spawnY } = generated;
        const origin = generated.layout?.points.spawn ?? { x: spawnX, y: spawnY };
        const spawns: WorldData["spawns"] = [],
          hv: WorldData["hv"] = [];
        const layout = layOut(draft.profile!.design!, origin, settlements, height, water, null, spawns, hv);
        world = { ...generated, layout, spawns, hv };
      }
      render();
    } catch (e) {
      error = e;
    }
    write(draft);
    if (error) status.textContent = String(error) + " · Regenerate or undo";
    if (auto.checked && play.disabled) void preview();
  }
  auto.onchange = () => {
    window.clearTimeout(autoTimer);
    if (auto.checked && play.disabled && !pending()) void preview();
  };
  async function preview(search = false) {
    if (busy) return;
    window.clearTimeout(autoTimer);
    busy = true;
    auto.disabled = true;
    query.disabled = true;
    anchor.hidden = true;
    inspector.inert = true;
    for (const b of shadow.querySelectorAll<HTMLButtonElement>("aside>nav button:not(#close),section button"))
      b.disabled = true;
    json.readOnly = true;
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
            profile,
          );
          if (!root.isConnected || revision !== rev) return;
          const nav = designGrid(candidate);
          checkDesign(candidate, nav);
          generated = world = candidate;
          grid = nav;
          source.removeAttribute("src");
          if (profile.shapeImage) source.src = profile.shapeImage.url;
          render();
          validated = JSON.stringify(draft, null, 2);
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
      auto.disabled = false;
      query.disabled = anchor.disabled;
      inspector.inert = false;
      json.readOnly = false;
      for (const b of shadow.querySelectorAll<HTMLButtonElement>("aside>nav button:not(#close,#play),section button"))
        b.disabled = false;
      syncHistory();
    }
  }
  function close() {
    window.removeEventListener("keydown", key, true);
    s.events.off("shutdown", close);
    window.clearTimeout(autoTimer);
    resize.disconnect();
    root.remove();
    if (s.scene.isPaused()) s.scene.resume();
  }
  function key(e: KeyboardEvent) {
    e.stopImmediatePropagation();
    const focused = shadow.activeElement;
    if (e.key !== "F8" && !anchor.hidden && (focused === query || focused === anchor)) {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissSearch();
        query.blur();
      } else if (e.key === "Enter") {
        e.preventDefault();
        chooseAnchor();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        anchor.selectedIndex = Math.max(
          0,
          Math.min(anchor.length - 1, anchor.selectedIndex + (e.key === "ArrowDown" ? 1 : -1)),
        );
        anchor.selectedOptions[0]?.scrollIntoView({ block: "nearest" });
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !(focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement)) {
      const key = e.key.toLowerCase();
      if (key === "z" || key === "y") {
        e.preventDefault();
        el<HTMLButtonElement>(key === "y" || e.shiftKey ? "#redo" : "#undo").click();
        return;
      }
    }
    if (e.repeat && e.key === "Escape") return;
    if (e.key === "Escape" && adding && !panel.open) {
      e.preventDefault();
      setAdding(false);
      return;
    }
    if (e.key === "Escape" && panel.open) {
      panel.open = false;
      return;
    }
    if (e.key === "F8" || e.key === "Escape") {
      e.preventDefault();
      if (!e.repeat) close();
    }
  }
  function action(id: string, fn: () => void) {
    el(id).onclick = () => {
      if (!["#close", "#zoom", "#fit"].includes(id) && pending()) return;
      try {
        fn();
      } catch (e) {
        status.textContent = String(e);
      }
    };
  }
  action("#close", close);
  action("#load", () => {
    resetHistory();
    picked = { at: options[templates.selectedIndex]!.profile!.design!.start };
    write(options[templates.selectedIndex]!);
    void preview();
  });
  action("#preview", () => void preview());
  action("#search", () => void preview(true));
  action("#zoom", () => {
    canvas.style.width = Math.min(canvas.clientWidth * 2, 4800) + "px";
    const p = items.find(
      (h) => h.at === picked.at && h.group === picked.group && h.index === picked.index && h.grove === picked.grove,
    );
    if (p) centerMap(p);
  });
  action("#fit", () => (canvas.style.width = ""));
  action("#select", () => setAdding(false));
  action("#add", () => setAdding(true));
  action("#undo", () => travel(history, future));
  action("#redo", () => travel(future, history));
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
  const file = el<HTMLInputElement>('input[type="file"]');
  action("#import", () => file.click());
  file.onchange = async () => {
    if (!file.files?.[0]) return;
    resetHistory();
    json.value = await file.files[0].text();
    invalidate();
    await preview();
  };
  const point = (e: MouseEvent) => ({
    x: Math.round(((e.clientX - canvas.getBoundingClientRect().left) * WORLD) / canvas.clientWidth),
    y: Math.round(((e.clientY - canvas.getBoundingClientRect().top) * WORLD) / canvas.clientHeight),
  });
  let drag: Drag | undefined, origin: Point | undefined;
  const hit = (p: Point) => hitTest(items, p, canvas.clientWidth / WORLD, filter.value);
  const hover = el("#hover");
  let hovered: Handle | undefined;
  function tooltip(e: PointerEvent, h?: Handle) {
    hover.hidden = !h;
    if (!h) return;
    if (h !== hovered) {
      hovered = h;
      hover.replaceChildren();

      hover.append(h.title);
      if (h.objective || h.bonus) {
        const line = document.createElement("b");
        line.textContent = h.bonus ? "Bonus · " + h.bonus : "Objective · " + h.objective;
        if (h.bonus) line.style.color = "#ffcb52";
        hover.append(line);
      }
    }
    hover.style.left = Math.max(4, Math.min(e.clientX + 18, window.innerWidth - hover.offsetWidth - 8)) + "px";
    hover.style.top =
      (e.clientY + hover.offsetHeight + 24 > window.innerHeight
        ? e.clientY - hover.offsetHeight - 12
        : e.clientY + 18) + "px";
  }
  canvas.onpointerleave = () => (hover.hidden = true);
  canvas.onwheel = (e) => {
    e.preventDefault();
    hover.hidden = true;
    if (drag) return;
    const view = el("#view"),
      old = canvas.getBoundingClientRect();
    const min = Math.min(view.clientWidth, window.innerHeight - 240);
    canvas.style.width = Math.max(min, Math.min(4800, old.width * Math.exp(-e.deltaY * 0.0015))) + "px";
    const next = canvas.getBoundingClientRect();
    view.scrollBy(
      ((e.clientX - old.left) * next.width) / old.width + next.left - e.clientX,
      ((e.clientY - old.top) * next.height) / old.height + next.top - e.clientY,
    );
  };
  const resize = new ResizeObserver(() => paint());
  resize.observe(canvas);
  canvas.onpointermove = (e) => {
    const p = point(e);
    el("#xy").textContent = p.x + ", " + p.y;
    if (drag && origin) {
      drag.dx = p.x - origin.x;
      drag.dy = p.y - origin.y;
      paint(drag);
      hover.hidden = true;
      return;
    }
    const h = hit(p);
    canvas.style.cursor = adding ? "crosshair" : h ? "grab" : "default";
    tooltip(e, h);
  };
  canvas.onpointerdown = (e) => {
    if (busy || !e.isPrimary || e.button !== 0 || adding || pending()) return;
    const p = point(e),
      h = hit(p);
    if (!h) return;
    hover.hidden = true;
    select({ at: h.at, group: h.group, index: h.index, grove: h.grove });
    origin = p;
    drag = { hit: h, dx: 0, dy: 0 };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  };
  canvas.onpointercancel = () => {
    drag = undefined;
    paint();
  };
  canvas.onpointerup = (e) => {
    if (busy || !e.isPrimary || e.button !== 0 || pending()) return;
    try {
      const draft = read(),
        plan = draft.profile!.design!,
        mode = adding ? tool.value : "move";
      let id = picked.at;
      if (mode === "move") {
        if (!drag || !origin || !world.layout) return;
        const h = drag.hit,
          p = point(e),
          dx = p.x - origin.x,
          dy = p.y - origin.y;
        drag = undefined;
        paint();
        if ((Math.hypot(dx, dy) * canvas.clientWidth) / WORLD < 3) return;
        moveHandle(plan, world.layout.points, h, Math.round(h.x + dx), Math.round(h.y + dy));
      } else {
        const prefix = mode === "target" || mode === "unit" ? kind.value : mode;
        let n = 1;
        do id = prefix + "_" + n++;
        while (
          Object.hasOwn(plan.anchors, id) ||
          plan.groups.some((g) => g.id === id) ||
          plan.objectives.some((o) => o.id === id)
        );
        if (mode === "anchor" && name.value.trim()) {
          id = name.value.trim();
          if (!/^[a-z][\w-]*$/i.test(id) || id === "spawn" || Object.hasOwn(plan.anchors, id))
            throw Error("Choose a unique anchor name starting with a letter. Use letters, digits, - or _.");
        }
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
        plan.anchors[id] = point(e);
      }
      checkpoint();
      if (adding) {
        picked = { at: id };
        name.value = "";
        setAdding(false);
      }
      edit(draft);
    } catch (err) {
      status.textContent = String(err);
    }
  };
  json.oninput = () => {
    invalidate();
    inspector.inert = true;
    items = [];
    anchor.disabled = query.disabled = true;
    resetHistory();
    if (auto.checked && play.disabled) autoTimer = window.setTimeout(() => void preview(), 750);
  };
  query.onfocus = query.oninput = matchAnchors;
  anchor.onclick = chooseAnchor;
  el("#finder").addEventListener("focusout", (e) => {
    if (!el("#finder").contains(e.relatedTarget as Node | null)) dismissSearch();
  });
  filter.onchange = () => paint();
  layer.onchange = source.onload = render;
  document.body.append(root);
  s.scene.pause();
  s.events.once("shutdown", close);
  window.addEventListener("keydown", key, true);
  picked = { at: current.profile!.design!.start };
  write(current);
  if (current.profile?.shapeImage) source.src = current.profile.shapeImage.url;
  render();
  if (world.layout) {
    play.disabled = false;
    status.textContent = "Current mission / seed " + world.seed;
  } else status.textContent = "Regenerate to replace generated forces with the draft.";
}
