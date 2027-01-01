import { CHAPTERS, DIFFICULTIES, SECTORS, type Difficulty } from "../catalog/campaign";
import { ENEMY_DEBUTS } from "../catalog/campaignEnemies";
import { CRAFTS } from "../catalog/crafts";
import { MISSIONS } from "../catalog/missions";
import { PAINT_IDS } from "../catalog/camo";
import { prepareMission } from "../sim/campaign";
import { specOf } from "../sim/roster";
import type { Group } from "../worldgen/design";
import type { MapPreview } from "../scenes/previewLayers";
import { WORLD } from "../worldgen/dims";
import css from "./campaignInspector.css?inline";

function unitName(kind: Group["kind"], mount?: Group["mount"]) {
  const label = kind === "tower" ? "TOWER" : specOf(kind).label;
  if (!mount) return label;
  return (mount === "arty" ? "ARTILLERY" : mount.toUpperCase()) + " " + label;
}

function introductions(id: string) {
  const debut = ENEMY_DEBUTS[id];
  if (!debut) return [];
  return [
    ...debut.units.filter(kind => !((kind === "tower" || kind === "boat") && debut[kind]?.length)).map(kind => unitName(kind)),
    ...(debut.tower ?? []).map(m => unitName("tower", m)),
    ...(debut.boat ?? []).map(m => unitName("boat", m)),
  ];
}

function stats(chapter: number, difficulty: Difficulty) {
  const sortie = CHAPTERS[chapter]!.sortie;
  if (!sortie) return;
  const map = prepareMission({ chapter, difficulty, craft: sortie.intended, paint: PAINT_IDS[0]! });
  const profile = map.profile!;
  const plan = profile.design!;
  const roster = new Map<string, { label: string; initial: number; reserve: number }>();
  let initial = 0, reserve = 0;
  for (const group of plan.groups) {
    const spec = specOf(group.kind);
    if (spec.neutral) continue;
    const key = group.kind + "/" + (group.mount ?? "");
    const label = unitName(group.kind, group.mount);
    const entry = roster.get(key) ?? { label, initial: 0, reserve: 0 };
    const n = group.count ?? 1;
    if (group.reserve) {
      entry.reserve += n;
      reserve += n;
    } else {
      entry.initial += n;
      initial += n;
    }
    roster.set(key, entry);
  }
  const theme = profile.theme ?? MISSIONS[map.mission].profile.theme;
  return { initial, reserve, theme, plan, roster: [...roster.values()].sort((a, b) => b.initial + b.reserve - a.initial - a.reserve) };
}

function detail(index: number, data: NonNullable<ReturnType<typeof stats>>) {
  const chapter = CHAPTERS[index]!;
  const { plan, roster } = data;
  return `<tr class="detail"><td colspan="9"><section>
    <img src="/artwork/${chapter.id}-chart.png" alt="${chapter.title} tactical map">
    <div><h3>Mission plan</h3><ol>${chapter.sortie!.objectives.map(o => `<li>${o}</li>`).join("")}</ol>
    <strong>☆ ${chapter.sortie!.bonus}</strong>
    <p>${plan.objectives.length} tasks · ${plan.triggers.length} triggers · ${plan.airbase?.guards.length ?? 0} base guards</p>
    <p>${WORLD / 1000} km square · <span data-sites="${chapter.id}">Loading map stats…</span></p></div>
    <div><h3>Hostile roster · ${roster.length} variants</h3><div class="roster">
    ${roster.map(r => `<div><span>${r.label}</span><b>${r.initial}${r.reserve ? ` <em>+ ${r.reserve}</em>` : ""}</b></div>`).join("")}
    </div></div></section></td></tr>`;
}

/** Menu-only comparison of campaign deployments, progression and baked map features. */
export function showInspector(close: () => void) {
  const host = document.createElement("div");
  host.id = "campaign-inspector";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${css}</style><main>
    <header><div><small>HELISTRIKE / DEVELOPMENT</small><h1>Campaign inspector</h1></div>
      <label>Sector<select id="sector"><option value="">All sectors</option>${SECTORS.map((s,i) => `<option value="${i}">${s.name}</option>`).join("")}</select></label>
      <label>Difficulty<select id="difficulty">${Object.entries(DIFFICULTIES).map(([id,d]) => `<option value="${id}">${d.name}</option>`).join("")}</select></label>
      <button id="back">Esc · Back</button></header>
    <p id="summary"></p>
    <div class="scroll"><table><thead><tr>${["Mission","Map / biome","Aircraft","Objectives","Start","Reserve","Total","Bridges","Enemy introductions"].map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody></tbody></table></div>
    <footer>Expand a mission for its roster and map. Totals include hostile structures and <em>scripted reserves</em>. Crew and combat reinforcements are excluded. Map features use baked previews.</footer>
    </main>`;
  document.body.append(host);
  const sector = root.querySelector<HTMLSelectElement>("#sector")!;
  const difficulty = root.querySelector<HTMLSelectElement>("#difficulty")!;
  difficulty.value = "regular";
  const body = root.querySelector("tbody")!;
  const expanded = new Set<number>();
  const maps = new Map<string, MapPreview | null>();
  const abort = new AbortController();
  function fillMap(id: string) {
    const preview = maps.get(id);
    if (preview === undefined) return;
    const sites = preview?.markers.filter(m => m[2] === "site");
    const bridges = root.querySelector(`[data-bridges="${id}"]`);
    if (bridges) bridges.textContent = sites ? String(sites.filter(m => m[3] === "bridge").length) : "—";
    const info = root.querySelector(`[data-sites="${id}"]`);
    if (info) info.textContent = sites && preview
      ? `${sites.filter(m => m[3] === "town").length} towns · ${preview.routes.filter(r => r.kind === "route").length} scripted routes`
      : "Preview unavailable";
  }
  function render() {
    let html = "", count = 0, playable = 0;
    for (const [i, chapter] of CHAPTERS.entries()) {
      const s = Number(chapter.id[1]) - 1;
      if (sector.value && Number(sector.value) !== s) continue;
      if (chapter.id.endsWith("m1")) html += `<tr class="sector"><td colspan="9">0${s+1} / ${SECTORS[s]!.name}</td></tr>`;
      count++;
      const data = stats(i, difficulty.value as Difficulty);
      if (data) playable++;
      const open = expanded.has(i);
      const title = `${String(i+1).padStart(2,"0")}  ${chapter.title}`;
      html += `<tr class="${data ? "mission" : "planned"}">
        <td>${data ? `<button data-index="${i}" aria-expanded="${open}">${open ? "−" : "+"} ${title}</button>` : title + "<small>Planned</small>"}</td>
        <td>${chapter.theater}<small>${data?.theme ?? ""}</small></td>
        <td>${chapter.sortie ? CRAFTS[chapter.sortie.intended].name : "—"}</td>
        <td>${chapter.sortie?.steps.length ?? "—"}</td>
        <td>${data?.initial ?? "—"}</td><td><em>${data?.reserve ?? "—"}</em></td>
        <td><b>${data ? data.initial + data.reserve : "—"}</b></td>
        <td data-bridges="${chapter.id}">${data ? "…" : "—"}</td>
        <td>${introductions(chapter.id).join(" · ") || "—"}</td></tr>`;
      if (open && data) html += detail(i, data);
    }
    body.innerHTML = html;
    root.querySelector("#summary")!.textContent = `${count} missions   /   ${playable} playable   /   ${count - playable} planned`;
    for (const id of maps.keys()) fillMap(id);
  }
  sector.onchange = difficulty.onchange = render;
  body.onclick = event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-index]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const opening = !expanded.delete(index);
    if (opening) expanded.add(index);
    render();
    const row = body.querySelector<HTMLButtonElement>(`[data-index="${index}"]`)!;
    row.focus({ preventScroll: true });
    if (opening) row.closest("tr")!.nextElementSibling!.scrollIntoView({ block: "nearest" });
  };
  root.querySelector<HTMLButtonElement>("#back")!.onclick = close;
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") close();
  }, { signal: abort.signal });
  render();
  for (const { id, sortie } of CHAPTERS) {
    if (!sortie) continue;
    void fetch(`/test-maps/${sortie.map.id}.json`, { signal: abort.signal })
      .then(async response => response.ok ? await response.json() as MapPreview : null)
      .catch(() => null)
      .then(preview => {
        if (abort.signal.aborted) return;
        maps.set(id, preview);
        fillMap(id);
      });
  }
  return () => { abort.abort(); host.remove(); };
}
