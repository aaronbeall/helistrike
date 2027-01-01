import { DOODAD_SPECS } from "../catalog/doodads";
import { UNIT_SPECS } from "../catalog/units";
import type { Design, Layout } from "../worldgen/design";
import type { Picked } from "./mapHandles";

function node<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  parent.append(n);
  return n;
}

/** All inputs edit a private draft. Apply submits the entire change as one undo step. */
export function inspect(
  host: HTMLElement,
  plan: Design,
  layout: Layout | undefined,
  pick: Picked,
  select: (p: Picked) => void,
  apply: (p: Picked) => void,
) {
  host.replaceChildren();
  const at = pick.at,
    a = plan.anchors[at],
    p = layout?.points[at];
  if (!a) return;
  const anchors = ["spawn", ...Object.keys(plan.anchors)],
    groups = plan.groups.map((g) => g.id);
  const own = plan.groups.filter((g) => g.at === at),
    ids = own.map((g) => g.id);
  const attached = (id?: string) => !!id && ids.includes(id);
  const form = node(host, "form");
  const head = node(form, "div");
  head.className = "heading";
  node(head, "strong", at);
  if (pick.index != null) {
    const b = node(head, "button", "↑ Anchor");
    b.type = "button";
    b.onclick = () => select({ at });
  }
  const submit = node(head, "button", "Apply edits");
  submit.type = "submit";
  submit.disabled = true;
  const revert = node(head, "button", "Revert");
  revert.hidden = true;
  revert.type = "button";
  revert.onclick = () => {
    submit.disabled = true;
    select(pick);
  };
  const dirty = () => {
    submit.disabled = false;
    revert.hidden = false;
  };
  form.oninput = dirty;
  form.onchange = dirty;
  const result = { ...pick };
  form.onsubmit = (e) => {
    e.preventDefault();
    apply(result);
  };
  const button = (parent: HTMLElement, text: string, fn: () => void) => {
    const b = node(parent, "button", text);
    b.type = "button";
    b.onclick = fn;
    return b;
  };
  function section(title: string, open = false) {
    const d = node(form, "details");
    d.open = open;
    node(d, "summary", title);
    return d;
  }
  function field(
    parent: HTMLElement,
    title: string,
    value: string | number | boolean | undefined,
    update: (s: string) => void,
    choices?: string[],
    numeric = false,
    required = false,
  ) {
    const l = node(parent, "label", title);
    const input = choices ? node(l, "select") : node(l, "input");
    if (input instanceof HTMLSelectElement) {
      for (const v of choices!) input.add(new Option(v || "—", v));
    } else if (typeof value === "boolean") {
      input.type = "checkbox";
      input.checked = value;
    } else if (numeric) {
      input.type = "number";
      input.step = "any";
    }
    input.value = String(value ?? "");
    input.required = required;
    input.onchange = () =>
      update(
        input instanceof HTMLInputElement && input.type === "checkbox" ? String(input.checked) : input.value.trim(),
      );
    return input;
  }
  function fields(parent: HTMLElement, obj: object, names: string, kind: "text" | "number" | "flag" | "list" = "text") {
    for (const key of names.split(" ")) {
      const v = Reflect.get(obj, key);
      const display = kind === "flag" ? !!v : Array.isArray(v) ? v.join(", ") : v;
      const input = field(
        parent,
        key,
        display,
        (s) => {
          if (!s) Reflect.deleteProperty(obj, key);
          else
            Reflect.set(
              obj,
              key,
              kind === "number"
                ? Number(s)
                : kind === "flag"
                  ? s === "true"
                  : kind === "list"
                    ? s.split(/[,\s]+/).filter(Boolean)
                    : s,
            );
        },
        undefined,
        kind === "number",
      );
      if (kind === "list" && input instanceof HTMLInputElement) input.placeholder = "IDs, comma separated";
    }
  }
  const link = (parent: HTMLElement, title: string, id: string, options: string[], fn: (id: string) => void) =>
    field(parent, title, id, fn, options);
  const mode = "from" in a ? "Relative" : "feature" in a ? "Feature" : a.exit ? "Exit" : "Fixed";
  const info = section(
    mode +
      " anchor" +
      (p ? " · " + Math.round(p.x) + ", " + Math.round(p.y) : "") +
      (at === plan.start ? " · START" : ""),
    pick.index == null,
  );
  const settings = node(info, "div");
  function anchorFields() {
    const current = plan.anchors[at];
    settings.replaceChildren();
    if ("from" in current) {
      link(
        settings,
        "Parent",
        current.from,
        anchors.filter((id) => id !== at),
        (v) => (current.from = v),
      );
      fields(settings, current, "dx dy", "number");
    } else if ("feature" in current) {
      link(
        settings,
        "Feature",
        current.feature,
        [
          "peak",
          "shore",
          "town",
          "port",
          "airfield",
          "dam",
          "farm",
          "oil_field",
          "power_station",
          "powerline",
          "bridge",
        ],
        (v) => (current.feature = v as typeof current.feature),
      );
      link(
        settings,
        "Nearest",
        current.nearest ?? "spawn",
        anchors.filter((id) => id !== at),
        (v) => (current.nearest = v),
      );
      fields(settings, current, "index", "number");
    } else {
      field(settings, "X", current.x, (v) => (current.x = +v), undefined, true, true);
      field(settings, "Y", current.y, (v) => (current.y = +v), undefined, true, true);
    }
  }
  if (p && mode !== "Exit") {
    const m = link(info, "Position", mode, ["Fixed", "Relative", "Feature"], (v) => {
      const origin = layout!.points.spawn;
      plan.anchors[at] =
        v === "Fixed"
          ? { x: p.x, y: p.y }
          : v === "Relative"
            ? { from: "spawn", dx: p.x - origin.x, dy: p.y - origin.y }
            : { feature: "peak" };
      anchorFields();
    });
    info.insertBefore(m.parentElement!, settings);
  }
  anchorFields();

  for (const [id, other] of Object.entries(plan.anchors))
    if (("from" in other && other.from === at) || ("feature" in other && other.nearest === at))
      button(info, "↳ " + id, () => select({ at: id }));
  if ("from" in a && a.from !== "spawn") button(info, "↑ " + a.from, () => select({ at: a.from }));
  if (plan.start === at) link(info, "Start", at, anchors, (v) => (plan.start = v));

  node(form, "h4", "PLACEMENTS · " + own.reduce((n, g) => n + (g.count ?? 1), 0));
  for (const g of own) {
    const active = g.id === pick.group;
    const d = section(g.kind + " × " + (g.count ?? 1) + " · " + g.id + (g.reserve ? " · reserve" : ""), active);
    const members = node(d, "nav");
    for (let i = 0; i < Math.min(g.count ?? 1, 256); i++) {
      const b = button(members, "#" + (i + 1) + (g.offsets?.[i] ? " *" : ""), () =>
        select({ at, group: g.id, index: i }),
      );
      if (active && i === pick.index) b.className = "picked";
    }
    if (active && pick.index != null && p) {
      const i = pick.index,
        pos = layout?.placements[g.id]?.[i];
      if (pos) {
        const offset = g.offsets?.[i] ?? { dx: Math.round(pos.x - p.x), dy: Math.round(pos.y - p.y) };
        const set = (key: "dx" | "dy", s: string) => {
          offset[key] = +s;
          (g.offsets ??= {})[i] = offset;
        };
        node(d, "small", "Member #" + (i + 1) + " · offset from " + at);
        field(d, "Offset X", offset.dx, (v) => set("dx", v), undefined, true, true);
        field(d, "Offset Y", offset.dy, (v) => set("dy", v), undefined, true, true);
        if (g.offsets?.[i])
          button(d, "Reset to formation", () => {
            delete g.offsets![i];
            apply(result);
          });
      }
    }
    node(d, "small", "Group settings · angles in radians");
    link(
      d,
      "Anchor",
      g.at,
      anchors.filter((id) => id !== "spawn"),
      (v) => {
        g.at = v;
        Object.assign(result, { at: v, group: g.id, index: 0, grove: undefined });
      },
    );
    link(d, "Unit", g.kind, Object.keys(UNIT_SPECS).sort(), (v) => (g.kind = v as typeof g.kind));
    link(
      d,
      "Formation",
      g.formation ?? "line",
      ["line", "column", "ring", "loose"],
      (v) => (g.formation = v as typeof g.formation),
    );
    const count = field(
      d,
      "Count",
      g.count ?? 1,
      (v) => {
        g.count = +v;
        if (active && (result.index ?? 0) >= +v) result.index = 0;
      },
      undefined,
      true,
      true,
    ) as HTMLInputElement;
    count.min = "1";
    count.max = "256";
    count.step = "1";
    fields(d, g, "spacing angle speed", "number");
    link(d, "Mount", g.mount ?? "", ["", "aa", "sam", "arty", "cannon"], (v) => {
      if (v) g.mount = v as typeof g.mount;
      else delete g.mount;
    });
    fields(d, g, "reserve scaleGuards", "flag");
    fields(d, g, "route", "list");
    link(d, "Escort", g.escort ?? "", ["", ...groups.filter((id) => id !== g.id)], (v) => {
      if (v) g.escort = v;
      else delete g.escort;
    });
  }
  const add = section("+ Attach here");
  let kind = "radar";
  link(add, "Unit", kind, Object.keys(UNIT_SPECS).sort(), (v) => (kind = v));
  button(add, "Add unit", () => {
    let n = 1;
    while (groups.includes(kind + "_" + n)) n++;
    const id = kind + "_" + n;
    plan.groups.push({ id, at, kind: kind as Design["groups"][number]["kind"] });
    apply({ at, group: id, index: 0 });
  });
  button(add, "Add terrain stamp", () => {
    plan.stamps.push({ at, radius: 60 });
    apply({ at });
  });
  button(add, "Add plant", () => {
    const grove = (plan.groves ??= []).push({ at, plants: [["shrub", 48, 0, 7]] }) - 1;
    apply({ at, grove, index: 0 });
  });
  node(form, "h4", "MISSION & TERRAIN");
  for (const g of plan.groups)
    if (g.route?.includes(at) || attached(g.escort)) {
      const d = section("Linked group · " + g.id);
      fields(d, g, "route", "list");
      button(d, "Go to " + g.at, () => select({ at: g.at, group: g.id, index: 0 }));
    }
  const objectiveIds: string[] = [];
  for (const o of plan.objectives) {
    if (
      !(
        ("at" in o && o.at === at) ||
        o.advance === at ||
        ("group" in o && attached(o.group)) ||
        (o.type === "destroy" && o.also?.some(attached)) ||
        (o.type === "intercept" &&
          o.pickup &&
          (attached(o.pickup.vehicle) || o.pickup.approach.includes(at) || o.pickup.escape.includes(at)))
      )
    )
      continue;
    objectiveIds.push(o.id);
    const d = section(o.type + " · " + o.label);
    fields(d, o, "label");
    if ("at" in o) {
      link(d, "Anchor", o.at, anchors, (v) => (o.at = v));
      if (o.radius !== "map") fields(d, o, "radius", "number");
      if (o.type !== "clear") fields(d, o, "seconds maxAgl", "number");
      fields(d, o, "board handoff", "number");
    } else {
      link(d, "Group", o.group, groups, (v) => (o.group = v));
      if (o.type === "destroy") fields(d, o, "also", "list");
      if (o.type === "intercept" && o.pickup) {
        fields(d, o.pickup, "vehicle boarded stranded");
        fields(d, o.pickup, "approach escape", "list");
        fields(d, o.pickup, "speed", "number");
      }
    }
    field(d, "After", [o.after ?? ""].flat().join(", "), (s) => {
      if (!s) delete o.after;
      else o.after = /[,\s]/.test(s) ? s.split(/[,\s]+/).filter(Boolean) : s;
    });
    fields(d, o, "limit", "number");
    if (o.advance) fields(d, o, "advance");
    if (o.boss != null) fields(d, o, "boss", "flag");
    if (o.escort != null) fields(d, o, "escort", "flag");
  }
  const bonus = plan.bonus;
  if (bonus && (attached(bonus.group) || attached(bonus.before))) {
    const d = section("Bonus · " + bonus.label);
    fields(d, bonus, "label");
    link(d, "Target", bonus.group, groups, (v) => (bonus.group = v));
    link(d, "Before", bonus.before, groups, (v) => (bonus.before = v));
  }

  for (const t of plan.triggers) {
    const w = t.when;
    if (
      !(
        attached(t.spawn) ||
        ("enter" in w && w.enter === at) ||
        ("dead" in w && attached(w.dead)) ||
        ("objective" in w &&
          (attached(w.nearGroup?.id) || [w.objective].flat().some((id) => objectiveIds.includes(id)))) ||
        ("bonus" in w && bonus && (attached(bonus.group) || attached(bonus.before)))
      )
    )
      continue;
    const d = section("Event · " + (t.spawn ? "spawn " + t.spawn : (t.radio?.slice(0, 38) ?? Object.keys(w)[0])));
    if ("enter" in w) {
      link(d, "Enter", w.enter, anchors, (v) => (w.enter = v));
      fields(d, w, "radius", "number");
    }
    if ("dead" in w) link(d, "Dead", w.dead, groups, (v) => (w.dead = v));
    if ("objective" in w) {
      fields(d, w, "objective", "list");
      if (w.nearGroup) {
        fields(d, w.nearGroup, "id");
        fields(d, w.nearGroup, "radius", "number");
      }
    }
    if ("time" in w) fields(d, w, "time", "number");
    if ("timer" in w) fields(d, w, "timer");
    if ("bonus" in w) fields(d, w, "bonus", "flag");
    fields(d, t, "radio spawn");
    fields(d, t, "radioDelay", "number");
    fields(d, t, "urgent", "flag");
    if (t.timer) {
      fields(d, t.timer, "id");
      fields(d, t.timer, "seconds", "number");
    }
    if (t.craftRadio) for (const key of Object.keys(t.craftRadio)) fields(d, t.craftRadio, key);
  }
  for (const stamp of plan.stamps)
    if (stamp.at === at) {
      const d = section("Terrain stamp · " + stamp.radius + " m");
      link(d, "Anchor", at, anchors, (v) => (stamp.at = v));
      fields(d, stamp, "radius feather foliage", "number");
      fields(d, stamp, "flatten clearBuildings", "flag");
    }
  for (const r of plan.runways ?? [])
    if (r.at === at) {
      const d = section("Runway");
      link(d, "Anchor", at, anchors, (v) => (r.at = v));
      fields(d, r, "angle width length apron", "number");
    }
  plan.groves?.forEach((g, grove) => {
    if (typeof g === "string") {
      if (g === at) link(section("Generated grove"), "Anchor", at, anchors, (v) => (plan.groves![grove] = v));
    } else if (g.at === at) {
      const d = section("Grove · " + g.plants.length + " plants", pick.grove === grove);
      link(d, "Anchor", at, anchors, (v) => (g.at = v));
      g.plants.forEach((plant, index) => {
        const b = button(d, plant[0] + " " + (index + 1), () => select({ at, grove, index }));
        if (pick.grove !== grove || pick.index !== index) return;
        b.className = "picked";
        link(d, "Plant", plant[0], Object.keys(DOODAD_SPECS), (v) => (plant[0] = v as (typeof plant)[0]));
        ["Offset X", "Offset Y", "Size"].forEach((name, i) =>
          field(d, name, plant[i + 1], (v) => (plant[i + 1] = +v), undefined, true, true),
        );
      });
    }
  });
  for (const [name, paths] of [
    ["Road", plan.roads],
    ["Power line", plan.powerLines],
  ] as const)
    for (const path of paths ?? [])
      if (name === "Road" ? path.includes(at) : path.some(attached))
        field(section(name + " · " + path.length + " nodes"), "Path", path.join(", "), (v) =>
          path.splice(0, path.length, ...v.split(/[,\s]+/).filter(Boolean)),
        );
  for (const o of plan.objectives)
    if (o.after && [o.after].flat().some((id) => objectiveIds.includes(id)) && !objectiveIds.includes(o.id)) {
      const d = section("Unlocks · " + o.label);
      fields(d, o, "after", "list");
      const dest = "at" in o ? o.at : plan.groups.find((g) => g.id === o.group)?.at;
      if (dest) button(d, "Go to " + dest, () => select({ at: dest }));
    }
  if (plan.towns?.includes(at)) fields(section("Town"), plan, "towns", "list");
  if (plan.airbase && (plan.start === at || plan.airbase.guards.includes(at))) {
    const d = section("Airbase");
    fields(d, plan.airbase, "guards", "list");
    fields(d, plan.airbase, "buildingClearance", "number");
  }
  if (plan.defense && (plan.defense.base === at || plan.defense.entries.includes(at) || attached(plan.defense.base))) {
    const d = section("Defense");
    fields(d, plan.defense, "base");
    fields(d, plan.defense, "entries", "list");
    fields(d, plan.defense, "interval breachRadius", "number");
  }
}
