import type { TestMap } from "./testMaps";
import type { WorldGenProfile } from "../worldgen/world";
import type { Design } from "../worldgen/design";

const pad = (at: string, radius = 72) => ({ at, radius, flatten: true, clearBuildings: true });
const field = { x: 1800, y: 1200 };
const approach = { x: 1000, y: 1000 };
const east = { x: 2200, y: 1200 };
const south = { x: 1800, y: 1800 };
const north = { x: 1800, y: 600 };

function mission(id: string, plan: Design, profile: Partial<WorldGenProfile> = {}): TestMap {
  return {
    id,
    label: plan.title + " / " + plan.briefing,
    mission: "river_run",
    seed: 7,
    craft: "apache",
    profile: { ...profile, design: plan },
  };
}

export const FIRST_LIGHT = mission("s1m1", {
  title: "FIRST LIGHT",
  briefing: "Destroy the radar and both SAM pickets.",
  anchors: {
    pad: approach,
    station: field,
    battery: east,
    reserve: south,
    guard: { from: "station", dy: 80 },
    relay: { from: "station", dx: 90 },
  },
  start: "pad",
  stamps: [pad("pad"), pad("station", 112), pad("battery", 92), pad("reserve")],
  groups: [
    { id: "radar", at: "station", kind: "radar" },
    { id: "relay", at: "relay", kind: "tower" },
    { id: "guards", at: "guard", kind: "soldier", count: 4, spacing: 22 },
    { id: "pickets", at: "battery", kind: "sam", count: 2, formation: "column", spacing: 114 },
    { id: "response", at: "reserve", kind: "tank", reserve: true, route: ["station"] },
  ],
  objectives: [
    { id: "blind", type: "destroy", group: "radar", label: "RADAR" },
    { id: "suppress", type: "destroy", group: "pickets", label: "SAM PICKETS" },
  ],
  triggers: [
    { when: { time: 1 }, radio: "TALON / Fly low with Shift. Pop up with Space to fire over ridges." },
    {
      when: { enter: "station", radius: 560 },
      radio: "Two SAM vehicles east of the dish. Use flares against missiles.",
    },
    { when: { objective: "blind" }, spawn: "response", radio: "Radar down. Armor inbound from the south." },
    { when: { dead: "pickets" }, radio: "SAM screen down. Check the radar site." },
  ],
});

export const CROSSROADS = mission("crossroads", {
  title: "CROSSROADS",
  briefing: "Stop the tanks before they reach the command post.",
  anchors: { base: field, pad: { from: "base", dx: -86, dy: 65 }, north, south, west: approach, east },
  start: "pad",
  stamps: [pad("base", 126), pad("north"), pad("south"), pad("east"), pad("west")],
  groups: [{ id: "command", kind: "warehouse", at: "base" }],
  objectives: [],
  triggers: [],
  defense: { base: "command", entries: ["west", "south", "north", "east"], interval: 12, breachRadius: 92 },
});

export const SCRIPT_RANGE = mission("script_range", {
  title: "SIGNAL HILL",
  briefing: "Enter the relay zone, clear it and hover low for extraction.",
  anchors: {
    pad: approach,
    relay: field,
    camp: { from: "relay", dx: 72 },
    town: { feature: "town" },
    strip: { feature: "airfield" },
    crossing: { feature: "bridge", nearest: "town" },
    drop: { from: "relay", dy: -72 },
  },
  start: "pad",
  stamps: [pad("pad"), pad("relay", 125)],
  groups: [
    { id: "post", at: "camp", kind: "bunker" },
    { id: "detail", at: "drop", kind: "soldier", formation: "ring", count: 5, spacing: 32, reserve: true },
  ],
  objectives: [
    { id: "arrive", type: "enter", at: "relay", label: "RELAY", radius: 250 },
    { id: "secure", after: "arrive", type: "clear", at: "relay", radius: 260, label: "CLEAR ZONE" },
    {
      id: "extract",
      after: "secure",
      type: "hold",
      at: "relay",
      radius: 60,
      seconds: 5,
      maxAgl: 20,
      limit: 90,
      label: "HOVER LOW",
    },
  ],
  triggers: [
    { when: { enter: "relay", radius: 300 }, spawn: "detail", radio: "Infantry moving in from the north." },
    {
      when: { objective: "secure" },
      timer: { id: "pickup", seconds: 2 },
      radio: "Perimeter secure. Return to the center.",
    },
    { when: { timer: "pickup" }, radio: "Hold Shift and stay low for five seconds." },
  ],
});

export const CONVOY = mission("convoy", {
  title: "ROADBLOCK",
  briefing: "Stop both trucks before they reach the east gate.",
  anchors: { pad: north, start: approach, junction: field, gate: east },
  start: "pad",
  stamps: [pad("pad"), pad("start"), pad("gate")],
  groups: [{ id: "column", at: "start", kind: "truck", count: 2, spacing: 72, route: ["junction", "gate"] }],
  objectives: [{ id: "stop", type: "intercept", group: "column", label: "SUPPLY TRUCKS" }],
  triggers: [{ when: { time: 1 }, radio: "Convoy moving east through the junction. No survivors through the gate." }],
});

export const FORK_OUTPOST = mission(
  "fork_outpost",
  {
    title: "FORK OUTPOST",
    briefing: "Strike the north bank depot. Return to the pad.",
    anchors: {
      pad: { x: 1480, y: 1420 },
      depot: { x: 2650, y: 1550 },
      sentry: { from: "depot", dx: -85 },
      shore: { feature: "shore", nearest: "depot" },
    },
    start: "pad",
    stamps: [pad("pad"), pad("depot", 120)],
    groups: [
      { id: "depot", at: "depot", kind: "fob" },
      { id: "sentry", at: "sentry", kind: "gunner", count: 3, spacing: 24, formation: "column" },
    ],
    objectives: [
      { id: "strike", type: "destroy", group: "depot", label: "DEPOT" },
      { id: "rtb", after: "strike", type: "enter", at: "pad", radius: 95, label: "RETURN TO PAD" },
    ],
    triggers: [{ when: { objective: "strike" }, radio: "Depot destroyed. Return to the cyan marker." }],
  },
  {
    shapeImage: { url: "maps/river_fork.png", mode: "color" },
    warp: 0.4,
    landBias: 0,
    edgeFalloff: 0,
    mainRivers: 0,
    riverTarget: 0,
  }
);

export const DESIGNED_MAPS = [FIRST_LIGHT, CROSSROADS, SCRIPT_RANGE, CONVOY, FORK_OUTPOST];
