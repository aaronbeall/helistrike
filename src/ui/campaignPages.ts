import { CRAFT_PAINTS, PAINT_IDS } from "../catalog/camo";
import { CHAPTERS, SECTORS, DIFFICULTIES, type Difficulty, type Chapter } from "../catalog/campaign";
import {
  available,
  validFlight,
  hangar,
  CLEAN_SWEEP,
  medalsFor,
  cleared,
  paintLock,
  type Paint,
  type Debrief,
  type CampaignSave,
  type CampaignFlight,
} from "../sim/campaign";
import { lifetimeStats } from "../persist/statsStore";
import { careerOf } from "../sim/stats";
import { craftPortrait } from "./craftPortrait";
import { craftRatings } from "./craftRatings";
import { computeThreeRegionScale, statHeatColor, threeRegionNorm } from "./menuChrome";
import { allCrafts, craftOf, craftSocketStartingAmmo, type CraftKind } from "../sim/crafts";
import { playerLoadoutFromSockets, COUNTERMEASURES, craftCountermeasure } from "../sim/combat";
import { WORLD } from "../worldgen/dims";

export type CampaignPage = "new" | "difficulty" | "reset" | "sector" | "briefing" | "hangar" | "debrief";
export const levels = Object.keys(DIFFICULTIES) as Difficulty[];
const scenes: Partial<Record<CraftKind, string>> = {
  little_bird: "littlebird-cinematic-v3",
  cobra: "cobra-cinematic-v2",
  blackhawk: "blackhawk-cinematic-v3",
  chinook: "chinook-cinematic-v4",
  osprey: "osprey-cinematic",
  viper: "viper-cinematic-v2",
};
const art = (kind: CraftKind) => (scenes[kind] ? "/artwork/crafts/" + scenes[kind] + ".png" : "/menu-splash.png");
const heli = '<svg class="actionIcon" viewBox="0 0 32 22" aria-hidden="true" fill="currentColor"><path d="M9 1h21v2H9zm9 3h3v3h3q4 0 7 7l-2 2H13l-4-4H4L0 5h3l3 4h7l3-2h2zm4 5 1 4h5l-3-4zM14 17h2v2h8v-2h2v2h4v2H10v-2h4z" fill-rule="evenodd"/></svg>';
const replay = '<svg class="actionIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 3v7h7"/></svg>';
const patch = (i: number) => `<span class="patch" aria-hidden="true" style="background-position:${i % 2 * 100}% ${i > 1 ? 100 : 0}%"></span>`;
const lock = '<svg class="lock" role="img" aria-label="Locked" viewBox="0 0 20 22"><path d="M5 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.5"/><path fill="currentColor" fill-rule="evenodd" d="M2 9h16v12H2zM9 13v5h2v-5z"/></svg>';
const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
const stars = (m: number) => [1, 2, 4].map((b) => (m & b ? "★" : "☆")).join("");
const num = (i: number) => String(i + 1).padStart(2, "0");
function button(action: string, label: string, style = "", selected?: boolean) {
  return `<button data-action="${action}" class="${style}" ${selected == null ? "" : 'aria-pressed="' + selected + '"'}>${label}</button>`;
}
function footer(back: string, extra: string, action: string, label: string) {
  return `<footer>${button("back", "‹ " + back, "link")}<nav>${extra}${action ? button(action, label, "primary") : ""}</nav></footer>`;
}
function hero(kind: CraftKind, body: string, style = "") {
  return `<div class="hero ${style}" style="--art:url('${art(kind)}')">${body}</div>`;
}
function voice(body: string) {
  return `<div class="voice"><img class="portrait" src="/artwork/okafor.png" alt="Commander Okafor"><div><small>Cmdr. Okafor &nbsp; / &nbsp; Talon Wing</small>${body}</div></div>`;
}
const chart = (id: string) => `style="--map:url('/artwork/${id}-chart.png')"`;
function levelPage(page: CampaignPage, level: Difficulty) {
  const reset = page === "reset",
    start = page === "new";
  const choice = levels
    .map((id, i) => {
      const l = DIFFICULTIES[id];
      return button(
        "level:" + id,
        `${patch(i)}
        <span class="fill"><h3>${l.name}</h3><span class="small">${l.hint}</span></span><span class="selectMark" aria-hidden="true">${level === id ? "◆" : "◇"}</span>`,
        "choice",
        level === id
      );
    })
    .join("");
  return `<section class="columns">
  ${hero(
    "apache",
    `<span class="eyebrow">Talon Wing &nbsp; / &nbsp; Story campaign</span><h1>Operation<br>Black Sun</h1>
  <p>Vanta has closed the river corridor. Lead the first flight into the valley and open a route for relief crews.</p>`
  )}
  <div class="stack"><small>${reset ? "Replace campaign" : start ? "New campaign" : "Campaign settings"}</small><h2>Choose difficulty</h2>
  <div class="stack fill" style="gap:9px">${choice}</div>
  </div></section>
  ${footer(start ? "Main menu" : "Sector map", reset ? '<span class="warn">Erase all campaign progress, medals and unlocks?</span>' : '<span class="mute">Change difficulty between missions.</span>', "accept", reset ? "Erase & restart" : start ? "Start campaign  ›" : "Apply changes")}`;
}

const route = [
  [11, 65],
  [23, 34],
  [38, 52],
  [49, 23],
  [61, 62],
  [74, 38],
  [88, 22],
];
function paintReward(chapter: Chapter): string | undefined {
  const id = PAINT_IDS.find(id => CRAFT_PAINTS[id].unlock === chapter.id);
  return id && CRAFT_PAINTS[id].name + " paint";
}
function sector(save: CampaignSave, f: CampaignFlight) {
  const i = f.chapter,
    sector = Math.floor(i / 7),
    chapter = CHAPTERS[i]!,
    mission = chapter.sortie!,
    m = medalsFor(save, i);
  const offset = sector * 7,
    done = cleared(save);
  const tabs = SECTORS.map((s, j) => {
    const label = `<img src="/artwork/${s.name.toLowerCase().replace(" ", "-")}-emblem.png" alt=""><small>Sector ${num(j)}</small><span>${s.name}</span>`;
    return j === sector ? button("sector", label, "", true)
      : `<button disabled>${label}${done >= 7 * j ? "<i>SOON</i>" : lock}</button>`;
  }).join("");
  const nodes = route
    .map(([x, y], j) => {
      const index = offset + j,
        c = CHAPTERS[index]!,
        ok = available(save, index),
        mask = medalsFor(save, index);
      return `<button class="node ${mask ? "done" : ""}" data-action="node:${index}" style="--index:${j};left:${x}%;top:${y}%" ${ok ? 'aria-pressed="' + (i === index) + '"' : "disabled"}>${ok ? num(j) : lock}
      <span class="cap">${ok ? "" : num(j) + " · "}${c.title}${mask ? "<i>" + stars(mask) + "</i>" : ""}</span></button>`;
    })
    .join("");
  const points = route.map((p) => p.join(","));
  const openCount = CHAPTERS.slice(offset, offset + route.length).filter((_, j) => available(save, offset + j)).length;
  const best = save.records[chapter.id]?.[f.difficulty];
  const next = CHAPTERS[done];
  return `<section class="route">
    <div class="stack"><div class="sectors">${tabs}</div>
    <div class="chart atlas fill"><span class="maptitle">SECTOR ${num(sector)} &nbsp; / &nbsp; ${SECTORS[sector]!.name.toUpperCase()}</span><span class="north">▲<br>N</span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke-dasharray="1.1 1">
        <polyline points="${points.slice(openCount - 1).join(" ")}" stroke="#c0cbc4" stroke-width=".28" opacity=".46"/>
        <polyline points="${points.slice(0, openCount).join(" ")}" stroke="#fff0bd" stroke-width=".4" opacity=".8"/>
      </svg>${nodes}
      <div class="legend">${done} / 7 CLEARED &nbsp; · &nbsp; ${hangar(save).length} / 19 AIRCRAFT</div>
    </div></div>
    <div class="box stack"><div class="row between"><small>Mission ${num(i)} / ${chapter.theater}</small><span class="medals">${stars(m)}</span></div>
    <h2>${chapter.title}</h2>
    ${hero(mission.intended, "", "fill")}
    <p>${mission.map.profile!.design!.briefing}</p>
    <div class="small row between"><span>${m & CLEAN_SWEEP ? "★" : "☆"} Clean Sweep</span><span>${best ? "Best " + clock(best.best) : "No time"} · ${DIFFICULTIES[f.difficulty].name}</span></div>
    <div class="rule"><small>${m ? "Available aircraft" : lock + " Completion unlock"}</small><h3>${m ? craftOf(f.craft).name : chapter.reward ? craftOf(chapter.reward).name : paintReward(chapter) ?? "Sector progress"}</h3></div>
    <div class="small mute">${next?.sortie ? "Next assignment · " + next.title : "Sector clear · Scorched Earth missions in development"}</div>
    </div></section>${footer("Main menu", button("reset", "New campaign", "link danger") + button("difficulty", patch(levels.indexOf(f.difficulty)) + DIFFICULTIES[f.difficulty].name + " ▾") + button("hangar", heli + "Hangar"), "briefing", m ? replay + "Replay briefing  ›" : "Briefing  ›")}`;
}

function tactical(c: Chapter) {
  const plan = c.sortie!.map.profile!.design!;
  const links = new Map<string, string[]>();
  const pins = [
    [plan.start, "Pad", "pad"],
    ...plan.objectives.flatMap((o) => {
      const at = "group" in o ? plan.groups.find((g) => g.id === o.group)?.at : o.at;
      if (at) {
        const rows = links.get(at) ?? [];
        c.sortie!.steps.forEach((ids, i) => {
          if (ids.includes(o.id)) rows.push(String(i));
        });
        links.set(at, rows);
      }
      return at && at !== plan.start ? [[at, o.label.split(/ [≤•]/)[0]!, ""]] : [];
    }),
  ];
  const bonus = plan.groups.find((g) => g.id === plan.bonus?.group);
  if (bonus && !pins.some((pin) => pin[0] === bonus.at))
    pins.push([bonus.at, plan.bonus!.label.split(" BEFORE ")[0]!.replace(" FIRST", ""), "bonus"]);
  if (bonus) {
    links.set(bonus.at, [...(links.get(bonus.at) ?? []), "bonus"]);
    const pin = pins.find((pin) => pin[0] === bonus.at);
    if (pin) pin[2] = "bonus";
  }
  return `<div class="chart tactical fill ${c.id}" ${chart(c.id)}><span class="maptitle">Tactical chart &nbsp; / &nbsp; ${c.theater}</span><span class="north">▲ N</span>
    <div class="plot">${pins
      .map(([id, label, type], index) => {
        const p = plan.anchors[id!]!;
        if (!("x" in p)) return "";
        const above = c.id === "s1m3" ? id === "column" || id === "westBase"
          : c.id === "s1m4" ? ["pad", "crash", "rescue", "basinSam", "westDish", "eastSam"].includes(id!)
          : p.y > 4200 || id === "ravine" || id === "battery" || id === "depot" || id === "guards";
        return `<div data-links="${links.get(id!)?.join(" ") ?? ""}" class="pin ${type} ${above ? "above" : ""} ${p.x < 1100 ? "left" : p.x > 4450 ? "right" : ""}" style="--index:${index};left:${(p.x * 100) / WORLD}%;top:${(p.y * 100) / WORLD}%">${type === "pad" ? "⊕" : type ? "☆" : "◇"}<span>${label!.toUpperCase()}</span></div>`;
      })
      .join("")}</div></div>`;
}
function objectiveCard(m: NonNullable<Chapter["sortie"]>) {
  return `<div class="box stack objectives"><div class="row between"><small>Objectives</small><b>☆ Clean Sweep · 100% kills</b></div>
    ${m.objectives.map((o, i) => `<div class="obj" data-links="${i}">${o}</div>`).join("")}<b class="bonus" data-links="bonus">☆ ${m.bonus}</b></div>`;
}
/** Bind only to this briefing's DOM so leaving the page discards the listeners. */
export function bindBriefingHighlights(panel: HTMLElement) {
  const items = Array.from(panel.querySelectorAll<HTMLElement>("[data-links]"));
  for (const item of items) {
    if (!item.dataset.links) continue;
    const keys = item.dataset.links.split(" ");
    const dim = items.filter(other => {
      if (item === other) return false;
      if (item.classList.contains("pin") === other.classList.contains("pin")) return true;
      return !other.dataset.links!.split(" ").some(key => keys.includes(key));
    });
    item.onmouseenter = () => {
      for (const other of dim) other.classList.add("dimmed");
    };
    item.onmouseleave = () => {
      for (const other of dim) other.classList.remove("dimmed");
    };
  }
}

function briefing(f: CampaignFlight) {
  const c = CHAPTERS[f.chapter]!,
    m = c.sortie!,
    a = craftOf(f.craft);
  return `<section class="columns"><div class="stack">
    <div><span class="eyebrow">${SECTORS[Math.floor(f.chapter / 7)]!.name} &nbsp; / &nbsp; Mission ${num(f.chapter)} &nbsp; / &nbsp; ${DIFFICULTIES[f.difficulty].name}</span><h1>${c.title}</h1></div>
    ${tactical(c)}
    <div class="small mute"><b>FIELD INTEL</b> &nbsp; ${m.intel}</div>
  </div><div class="stack between">
    ${voice(m.briefing.map((line) => "<p>" + line + "</p>").join(""))}
    ${objectiveCard(m)}
    <div class="craft rule"><img src="${craftPortrait(f.craft)}" alt=""><div class="fill"><small>${m.map.profile!.design!.objectives.some((o) => o.escort) ? "Cargo bay required" : m.intended === f.craft ? "Recommended" : "Selected aircraft"}</small><h3>${a.name}</h3></div>${button("hangar", heli + "Hangar ›")}</div>
  </div></section>${footer("Sector map", '<span class="mute">Space · Lift off &nbsp; M · Map &nbsp; H · Manual</span>', "deploy", "Deploy  ›")}`;
}

function hangarPage(save: CampaignSave, f: CampaignFlight) {
  const fleet = hangar(save),
    a = craftOf(f.craft),
    kit = playerLoadoutFromSockets(a.sockets);
  const next = CHAPTERS.slice(cleared(save)).find((c) => c.reward);
  const record = careerOf(lifetimeStats()).crafts.get(f.craft);
  const paintOption = (id: Paint) => {
    const { name } = CRAFT_PAINTS[id];
    const locked = paintLock(save, id);
    const preview = `<canvas data-paint="${id}" width="280" height="108" aria-hidden="true"></canvas>`;
    return locked
      ? `<button disabled title="${locked}">${preview}${lock} ${name}</button>`
      : button("paint:" + id, preview + name, "", f.paint === id);
  };
  const roster = allCrafts();
  const ratings = craftRatings.map(({label, value, fmt}) => {
    const raw = value(a);
    const count = Math.max(1, Math.round(threeRegionNorm(raw, computeThreeRegionScale(roster.map(value)))));
    const cells = Array.from({ length: 10 }, (_, i) =>
      i < count ? `<i style="background:#${statHeatColor(i / 9).toString(16).padStart(6, "0")}"></i>` : "<i></i>"
    ).join("");
    return `<span class="rating">${label}<span class="meter">${cells}</span><b>${fmt(raw)}</b></span>`;
  }).join("");
  const rows = kit
    .map((w, i) => {
      const ammo = craftSocketStartingAmmo(w.ammo, a, i);
      return `<button class="loadout" data-action="inspect:${i}"><b>${i + 1}</b><span>${w.fullName}</span><span>${Number.isFinite(ammo) ? ammo : "∞"}</span><b>›</b></button>`;
    })
    .join("");
  return `<section class="columns hangar"><div class="stack">
    <nav>${fleet.map((k) => (validFlight(save, { ...f, craft: k }) ? button("craft:" + k, `<img src="${craftPortrait(k)}" alt="">${craftOf(k).name}`, "airframe", k === f.craft) : "")).join("")}</nav>
    ${hero(f.craft, `<small>${a.role}</small><h1>${a.name}</h1>`)}
    <p>${a.description}</p>
    <button class="career" data-action="inspect:preview"><b>Career stats ›</b><span>${record?.started ?? 0} flights</span><span>${record?.kills ?? 0} kills</span><span>${clock(record?.timeFlown ?? 0)} flown</span></button>
    <small class="rule">${next ? lock + " Unlock " + craftOf(next.reward!).name + " · Complete " + next.title : "All aircraft assigned"}</small>
    </div><div class="box stack between"><div class="row between"><h2>Hangar</h2><small>${fleet.length} / 19 craft</small></div>
    <button class="profile" data-action="inspect:stats"><span class="eyebrow">Flight profile · Compare ›</span>${ratings}</button>
    <div><span class="eyebrow">Standard loadout &nbsp; / &nbsp; ammo</span>${rows}<button class="loadout" data-action="inspect:cm"><b>F</b><span>${COUNTERMEASURES[craftCountermeasure(a.countermeasure)].name}</span><span></span><b>›</b></button></div>
    <div><span class="eyebrow">Airframe paint</span><nav class="paints">
      ${PAINT_IDS.map(paintOption).join("")}
    </nav></div>
    </div></section>${footer("Back", '<span class="mute">Recommended · ' + craftOf(CHAPTERS[f.chapter]!.sortie!.intended).name + "</span>", "briefing", "Confirm craft  ›")}`;
}

function debrief(save: CampaignSave, d: Debrief) {
  const r = d.report,
    c = CHAPTERS[r.chapter]!,
    m = c.sortie!,
    next = CHAPTERS[r.chapter + 1];
  const reward = d.firstClear ? c.reward : undefined,
    accuracy = r.shots ? Math.round((100 * r.hits) / r.shots) + "%" : "—";
  const stats = [
    ["Flight time", clock(r.seconds)],
    ["Objectives", r.objectives + " / " + m.map.profile!.design!.objectives.length],
    ["Hostiles down", r.kills],
    ["Accuracy", accuracy],
    ["Damage taken", Math.round(r.damage)],
    ["Civilian losses", r.collateral],
  ];
  const awards = [
    ["Complete", "Finish the mission"],
    ["Clean Sweep", r.remaining ? `${r.remaining} hostile${r.remaining === 1 ? "" : "s"} left · 100% kills required` : "100% of hostiles eliminated"],
    ["Bonus", m.bonus],
  ];
  return `<section class="stack report"><div><span class="eyebrow">${c.title} &nbsp; / &nbsp; ${DIFFICULTIES[r.difficulty].name} &nbsp; / &nbsp; After action</span><h1>${r.won ? (r.chapter === 6 ? "Wildlands secured" : "Mission complete") : r.reason}</h1></div>
  <div class="result fill"><div class="box stack between"><h3>Sortie report</h3>${stats.map(([k, v]) => `<div><span class="mute">${k}</span><span>${v}</span></div>`).join("")}</div>
  <div class="box stack between"><h3>Medals</h3>${awards.map(([label, desc], i) => `<div class="award ${d.medals & (1 << i) ? "" : "off"}"><i>★</i><div>${label}${d.newMedals & (1 << i) ? " · NEW" : ""}<small>${desc}</small></div></div>`).join("")}
    <small class="rule">Best · ${d.best == null ? "—" : clock(d.best)} &nbsp; ${stars(save.records[c.id]?.[r.difficulty]?.medals ?? 0)}</small></div>
    ${hero(reward ?? r.craft, `<span class="eyebrow">${reward ? "Aircraft unlocked" : "Aircraft flown"}</span><h2>${craftOf(reward ?? r.craft).name}</h2>${d.firstClear && paintReward(c) ? `<b>${paintReward(c)} unlocked</b>` : ""}${d.paintUnlocked ? "<b>Sunrise paint unlocked</b>" : ""}<p>${r.won && next?.sortie ? "Next · " + next.title : craftOf(reward ?? r.craft).role}</p>`)}
  </div>${voice("<p>" + (r.won ? m.next : m.intel) + "</p>")}</section>
  ${footer("Sector map", button("hangar", heli + "Hangar") + (r.won && next?.sortie ? button("retry", replay + "Replay") : ""), r.won && next?.sortie ? "next" : "retry", r.won ? (next?.sortie ? "Next mission  ›" : replay + "Replay") : replay + "Retry")}`;
}

export function campaignPage(page: CampaignPage, save: CampaignSave, flight: CampaignFlight, report?: Debrief) {
  const content =
    page === "sector"
      ? sector(save, flight)
      : page === "briefing"
        ? briefing(flight)
        : page === "hangar"
          ? hangarPage(save, flight)
          : page === "debrief"
            ? debrief(save, report!)
            : levelPage(page, flight.difficulty);
  return `<main data-page="${page}"><header><div class="row"><svg class="emblem" viewBox="0 0 72 42" fill="currentColor"><path d="M0 6h25l11 12L47 6h25l-6 7H50L36 30 22 13H6zm10 12h10l16 19 16-19h10L36 42zM30 0h12l-6 10z"/></svg><strong>OPERATION BLACK SUN</strong><small>/ ${page === "sector" ? "Sector map" : page}</small></div>
    <nav><span class="save"></span><small>ESC &nbsp; BACK</small></nav></header>${content}</main>`;
}
