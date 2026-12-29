import { addGarrisons } from "./greenLineForces";
import type { TestMap } from "./testMaps";
import type { Design, Group, Objective, Trigger, Point } from "../worldgen/design";

// Tributary density for each watershed. The heightmaps supply the main channels.
const drainage: Record<string, number> = {
  s1m1: 14, s1m2: 32, s1m3: 18, s1m4: 28, s1m5: 12, s1m6: 5, s1m7: 12,
};

function sortie(
  id: string,
  title: string,
  briefing: string,
  mission: TestMap["mission"],
  craft: TestMap["craft"],
  anchors: Record<string, Point>,
  groups: Group[],
  objectives: Objective[],
  triggers: Trigger[],
  bonus?: Design["bonus"],
  water: string[] = [],
  protectCivilians = false,
  facilities?: Pick<Design, "airbase" | "powerLines">
): TestMap {
  const stamps = Object.keys(anchors)
    .filter((at) => !water.includes(at))
    .flatMap((at) => {
      const landing =
        at === "pad" ||
        !!facilities?.airbase?.guards.includes(at) ||
        objectives.some((o) => "at" in o && o.at === at && o.board);
      const site = groups.find((g) => g.at === at);
      if (!landing && !site) return [];
      const structure = site && ["tower", "lookout", "radar", "bunker", "hangar", "fob"].includes(site.kind);
      const radius = facilities?.airbase?.guards.includes(at)
        ? 24
        : at === "relay" && site?.kind === "military_power_station"
          ? 44
          : landing
            ? 56
            : structure
              ? 41
              : site?.count
                ? 48
                : 21;
      return [{ at, radius, clearBuildings: true, flatten: true, feather: landing ? 32 : 22 }];
    });
  addGarrisons(id, anchors, groups);
  return {
    id,
    label: title + " / " + briefing,
    mission,
    craft,
    seed: 7,
    profile: {
      shapeImage: { url: `maps/${id}.png`, mode: "height" },
      warp: 0,
      landBias: 0,
      edgeFalloff: 0,
      mainRivers: 0,
      riverTarget: drainage[id]!,
      landforms: { mesa: 0, crater: 0, volcano: 0, pyramid: 0, dunes: 0 },
      design: {
        commander: true,
        chapter: id,
        ...facilities,
        title,
        briefing,
        anchors,
        start: "pad",
        stamps,
        groups,
        objectives,
        triggers,
        bonus,
        protectCivilians,
      },
    },
  };
}
const unit = (at: string, kind: Group["kind"], extra: Partial<Group> = {}): Group => ({ id: at, at, kind, ...extra });
const squad = (at: string) => unit(at, "soldier", { count: 4, scaleGuards: true, formation: "ring", spacing: 32 });
const strike = (group: string, label: string, after?: string): Objective => ({
  type: "destroy",
  id: group,
  group,
  label,
  after,
});
const hold = (at: string, label: string, seconds: number, maxAgl: number, after?: string, radius = 110): Objective => ({
  type: "hold",
  at,
  id: at,
  label,
  seconds,
  maxAgl,
  after,
  radius,
});
const land = (at: string, label: string, after: string, board?: number): Objective => ({
  type: "land",
  at,
  id: at,
  label,
  after,
  radius: board ? 84 : 95,
  maxAgl: 11,
  board,
});
const home = (after: string) => land("pad", "LAND AT BASE", after);
const done = (objective: string, radio: string, spawn?: string): Trigger => ({ when: { objective }, radio, spawn });
const afterStrike = (objective: string, radio: string, spawn?: string): Trigger => ({
  ...done(objective, radio, spawn),
  radioDelay: 1.5,
});
const approach = (enter: string, radio: string, radius = 850): Trigger => ({ when: { enter, radius }, radio });
const opening = (radio: string): Trigger => ({ when: { time: 1 }, radio });
const first = (group: string, before: string, label: string) => ({ group, before, label });

export const GREEN_LINE = [
  sortie(
    "s1m1",
    "FIRST LIGHT",
    "Open the relief corridor and bring the Apache home.",
    "river_run",
    "apache",
    {
      pad: { x: 600, y: 650 },
      westPost: { x: 507, y: 698 },
      eastPost: { x: 688, y: 610 },
      scouts: { x: 570, y: 1720 },
      troops: { x: 498, y: 1710 },
      fuel: { x: 490, y: 1800 },
      column: { x: 824, y: 3260 },
      gunWest: { x: 815, y: 3610 },
      gunEast: { x: 1030, y: 3460 },
      south: { x: 2300, y: 4825 },
      road: { x: 2425, y: 4750 },
      relay: { x: 1920, y: 1890 },
      line1: { x: 1920, y: 2080 },
      line2: { x: 1920, y: 2270 },
      line3: { x: 1920, y: 2460 },
      perimeter: { x: 1770, y: 1920 },
      sentries: { x: 1790, y: 2100 },
      gate: { x: 1930, y: 1750 },
      station: { x: 4625, y: 2975 },
      guard: { x: 4525, y: 3025 },
      battery: { x: 4320, y: 3180 },
      reserve: { x: 4125, y: 2800 },
      north: { x: 4775, y: 500 },
      ridge: { x: 1790, y: 690 },
    },
    [
      unit("scouts", "truck"),
      squad("troops"),
      unit("fuel", "tanker"),
      unit("column", "tank", { count: 3, angle: Math.PI / 2, spacing: 84 }),
      unit("gunWest", "tower", { mount: "arty" }),
      unit("gunEast", "tower", { mount: "arty" }),
      unit("south", "sam"),
      unit("road", "gunner"),
      unit("relay", "military_power_station"),
      unit("line1", "military_pylon", { angle: 0 }),
      unit("line2", "military_pylon", { angle: 0 }),
      unit("line3", "military_pylon", { angle: 0 }),
      unit("perimeter", "tank"),
      unit("sentries", "lav"),
      squad("gate"),
      unit("station", "radar"),
      unit("battery", "tower", { mount: "sam" }),
      squad("guard"),
      unit("reserve", "tank", { reserve: true, route: ["station"] }),
      unit("north", "tower", { mount: "sam" }),
      unit("ridge", "heli_small", { reserve: true }),
    ],
    [
      { type: "destroy", id: "scouts", group: "scouts", also: ["fuel"], label: "TRUCKS" },
      strike("column", "TANKS", "scouts"),
      strike("south", "SAM TRUCK", "column"),
      { type: "destroy", id: "station", group: "battery", also: ["station"], label: "RADAR SITE", after: "south" },
      strike("north", "SAM TOWER", "station"),
      home("north"),
    ],
    [
      { when: { time: 0.1 }, radio: "Fly south. Point the mouse, WASD to move and strafe." },
      {
        when: { enter: "scouts", radius: 780 },
        urgent: true,
        radio: "Two trucks ahead. Destroy the transport and the fuel tanker.",
        craftRadio: {
          apache: "Two trucks ahead. Take them out with chain gun [1]. Aim and press the mouse to fire.",
        },
      },
      afterStrike(
        "scouts",
        "Tanks to the south. Use the river ravines to hide your approach: fly low [Shift], then pop up [Space] to surprise ambush."
      ),
      {
        when: { objective: "scouts", nearGroup: { id: "column", radius: 580 } },
        radio: "Tanks in range. Hit the lead tank and duck back behind the bank.",
        craftRadio: {
          apache: "Use Hellfires [3] to one-shot heavy armor. You can lock-on and fire even from behind cover.",
        },
      },
      afterStrike("column", "Careful, SAM truck armed with heatseekers ahead! When you see the missile warning, drop flares [F] to break away."),
      {
        when: { enter: "south", radius: 960 },
        urgent: true,
        radio: "SAM truck ahead. Take it out before it gets a shot off.",
        craftRadio: {
          apache: "Hit the armor with a volley of Hydras [2] to quickly destroy them!",
        },
      },
      afterStrike(
        "south",
        "Radar’s northeast. The power station is due north. Knock it out first and we can keep their armor away."
      ),
      { when: { bonus: true }, radio: "Power’s out. The radar crew can’t call for armor." },
      { when: { bonus: false }, spawn: "reserve", radio: "The radar crew called for backup. Armor’s moving in." },
      {
        when: { enter: "battery", radius: 1800 },
        urgent: true,
        radio: "Radar site ahead. Destroy the SAM tower and the dish.",
        craftRadio: {
          apache:
            "The radar site is heavily guarded. Use SPIKEs [4] to hit it from a safe distance.",
        },
      },
      afterStrike(
        "station",
        "One last SAM tower due north. Weapons free. Bullet time [E] can buy you a clean shot."
      ),
      afterStrike(
        "north",
        "Scout helicopter inbound! Head west for home. Watch for him on approach. Descend [Shift] onto the H.",
        "ridge"
      ),
    ],
    first("relay", "station", "RELAY BEFORE RADAR"),
    [],
    false,
    { airbase: { guards: ["westPost", "eastPost"] }, powerLines: [["relay", "line1", "line2", "line3"]] }
  ),
  sortie(
    "s1m2",
    "LOW AND FAST",
    "Trace a radio call across the lakes and intercept the fleeing officer.",
    "autumn_lakes",
    "little_bird",
    {
      pad: { x: 650, y: 650 },
      listen: { x: 1200, y: 4450 },
      east: { x: 4475, y: 3900 },
      truck: { x: 4100, y: 3140 },
      post: { x: 4775, y: 1100 },
      guards: { x: 4300, y: 850 },
      flak: { x: 3600, y: 1025 },
      shore: { x: 2600, y: 3000 },
      picket: { x: 955, y: 4120 },
      exfil: { x: 1900, y: 1400 },
    },
    [
      unit("truck", "truck"),
      unit("post", "officer"),
      squad("guards"),
      unit("flak", "lav_aa"),
      unit("shore", "boat"),
      unit("picket", "lookout"),
      unit("exfil", "heli_small", { reserve: true }),
    ],
    [
      hold("listen", "WEST RECEIVER ≤12m", 9, 12),
      hold("east", "EAST RECEIVER ≤12m", 8, 12, "listen"),
      { ...strike("post", "OFFICER", "east"), limit: 75 },
      hold("exfil", "HANDOFF ≤18m", 7, 18, "post"),
      home("exfil"),
    ],
    [
      opening(
        "His signal is weak. Fly low [Shift] over the west receiver. Stay below 12 m until the signal clears."
      ),
      done("listen", "That gives us a bearing. Cross the lake to the east receiver. Watch for boats in the channel."),
      done("east", "Found him. You’ve got 75 seconds before he gets away. For the manifest, hit his truck first."),
      approach("post", "He’s on foot. Line up your nose with the marker and fire short bursts."),
      done("post", "Meet our courier west of the ridge. Watch for a hostile scout.", "exfil"),
      done("exfil", "Recording received. Head back to the northwest pad."),
    ],
    first("truck", "post", "TRUCK BEFORE OFFICER"),
    ["shore"]
  ),
  sortie(
    "s1m3",
    "BRIDGE OUT",
    "Stop two armored advances before they reach the town.",
    "river_run",
    "cobra",
    {
      pad: { x: 4825, y: 525 },
      dish: { x: 4100, y: 2900 },
      column: { x: 650, y: 850 },
      bend: { x: 1700, y: 2600 },
      town: { x: 2400, y: 3525 },
      depot: { x: 2200, y: 4750 },
      west: { x: 900, y: 1100 },
      guard: { x: 2275, y: 4650 },
      gate: { x: 2100, y: 3200 },
      relay: { x: 1350, y: 4250 },
    },
    [
      unit("dish", "radar"),
      unit("column", "tank", { count: 3, spacing: 50, route: ["bend", "town"], reserve: true }),
      unit("west", "lav", { count: 2, spacing: 50, route: ["bend", "town"], reserve: true }),
      unit("depot", "fob"),
      squad("guard"),
      unit("gate", "pickup"),
      unit("relay", "tower"),
    ],
    [
      strike("dish", "TRAFFIC RADAR"),
      { id: "column", type: "intercept", group: "column", label: "ARMOR", limit: 160, after: "dish" },
      strike("depot", "MOTOR POOL", "column"),
      { id: "west", type: "intercept", group: "west", label: "SECOND COLUMN", limit: 135, after: "column" },
      hold("town", "SIGNAL BUSES ≤18m", 7, 18, "west"),
      home("town"),
    ],
    [
      opening("Disable the traffic radar. They’ll make a break for town once their screens go dark."),
      done("dish", "Three tanks rolling from the northwest. Stop them before they reach the gate.", "column"),
      done(
        "column",
        "More vehicles coming down the same road. Stop them first, then wreck the depot south of town.",
        "west"
      ),
      done("west", "The buses are waiting for your signal. Hover low [Shift] over the gate until they roll."),
      done("town", "Civilians moving. Finish any remaining targets and return northeast."),
    ],
    undefined,
    [],
    true
  ),
  sortie(
    "s1m4",
    "DUSTOFF",
    "Find both halves of a downed flight and bring everyone home.",
    "autumn_lakes",
    "blackhawk",
    {
      pad: { x: 4300, y: 850 },
      crash: { x: 850, y: 4225 },
      signal: { x: 900, y: 850 },
      ridge: { x: 1500, y: 4150 },
      picket: { x: 2025, y: 1200 },
      shore: { x: 2800, y: 2800 },
      rescue: { x: 3750, y: 4100 },
      watch: { x: 4300, y: 3625 },
      truck: { x: 1150, y: 4800 },
    },
    [
      unit("signal", "lookout"),
      unit("picket", "tower"),
      unit("ridge", "lav"),
      unit("shore", "ptboat"),
      unit("watch", "tower"),
      unit("truck", "truck"),
      unit("guards", "soldier", { at: "truck", reserve: true, count: 4, formation: "ring", spacing: 40 }),
    ],
    [
      strike("signal", "JAMMER"),
      land("crash", "PICK UP PILOTS", "signal", 2),
      land("rescue", "PICK UP MEDICS", "crash", 3),
      home("rescue"),
    ],
    [
      opening("Their jammer is masking two beacons. Silence it, then check the southwest shore."),
      done(
        "signal",
        "Both pilots are on the southwest shore. Slow over their beacon and descend [Shift] to pick them up."
      ),
      approach("crash", "Riflemen coming from the road. Watch the ridge."),
      { when: { enter: "crash", radius: 850 }, spawn: "guards" },
      done("crash", "Two aboard. The medics made it across the lake. Pick them up on the east shore."),
      done("rescue", "Five aboard. The hospital’s expecting us. Fly north and land on the pad."),
    ],
    first("picket", "signal", "TOWER BEFORE JAMMER"),
    ["shore"]
  ),
  sortie(
    "s1m5",
    "HEAVY LIFT",
    "Open an air corridor and escort a Humvee platoon into the port.",
    "coastal_strike",
    "chinook",
    {
      pad: { x: 600, y: 4600 },
      tower: { x: 950, y: 850 },
      aa: { x: 3400, y: 900 },
      drop: { x: 2650, y: 2750 },
      port: { x: 3725, y: 3175 },
      patrol: { x: 5025, y: 3450 },
      road: { x: 3225, y: 2700 },
      guard: { x: 3850, y: 2900 },
      depot: { x: 4000, y: 3075 },
      relief: { x: 700, y: 3000 },
    },
    [
      unit("tower", "tower"),
      unit("aa", "sam"),
      unit("road", "pickup"),
      unit("guard", "lav", { reserve: true, route: ["road"] }),
      unit("depot", "bunker"),
      unit("patrol", "ptboat"),
      unit("relief", "lookout"),
    ],
    [
      strike("tower", "WEST TOWER"),
      strike("aa", "NORTH SAM", "tower"),
      { ...hold("drop", "DROP HUMVEE ≤40m", 2, 40, "aa", 240), escort: true, advance: "port" },
      strike("depot", "PORT BUNKER", "drop"),
      { ...hold("port", "SECURE PORT ≤65m", 10, 65, "depot", 375), escort: true },
      home("port"),
    ],
    [
      opening("Sweep north, then east. Keep your Humvees in the bay until the air defenses are down."),
      done("tower", "Turn east for the launcher. Stay low until you can fire."),
      done("aa", "Fly low [Shift] over the drop zone. Deploy a Humvee [5, left click] and cover its advance to the port."),
      done("drop", "Our trucks are rolling. Take the bunker before its guns can rake the road.", "guard"),
      done("depot", "Hover over the docks while the ground team secures the port."),
      done("port", "Harbor secured. Leave the garrison in place and fly southwest to base."),
    ],
    first("relief", "tower", "LOOKOUT BEFORE TOWER"),
    ["patrol"]
  ),
  sortie(
    "s1m6",
    "ISLAND HOPPER",
    "Dismantle the island network under naval patrols.",
    "island_chain",
    "osprey",
    {
      pad: { x: 650, y: 875 },
      west: { x: 650, y: 3600 },
      south: { x: 4900, y: 4850 },
      east: { x: 4250, y: 1250 },
      central: { x: 1800, y: 2200 },
      aa: { x: 4300, y: 2950 },
      boat1: { x: 1100, y: 2900 },
      channel: { x: 2600, y: 4300 },
      boat2: { x: 3000, y: 4400 },
      boat3: { x: 4800, y: 4075 },
      boat4: { x: 3000, y: 900 },
      boat5: { x: 3150, y: 2150 },
      radar: { x: 1700, y: 1200 },
    },
    [
      unit("west", "fob"),
      unit("south", "hangar"),
      unit("east", "tower"),
      unit("central", "bunker"),
      unit("aa", "sam"),
      unit("radar", "radar"),
      unit("boat1", "boat"),
      unit("boat2", "ptboat"),
      unit("boat3", "boat"),
      unit("boat4", "boat"),
      unit("boat5", "ptboat"),
    ],
    [
      strike("west", "WEST FOB"),
      hold("channel", "LOCATE FLEET ≤25m", 9, 25, "west", 170),
      strike("south", "SOUTH HANGAR", "channel"),
      strike("aa", "STRAIT SAM", "south"),
      strike("east", "EAST TOWER", "aa"),
      strike("central", "COMMAND", "east"),
      home("central"),
    ],
    [
      opening("The west garrison covers the crossing. Hit their radar first if you can spare the detour."),
      done("west", "Head southeast. Stay below 25 m [Shift] over the channel while we track the ships."),
      done("channel", "Fleet located. The southern hangar is east of you."),
      done("south", "Follow the chain north. A mobile launcher covers the strait."),
      done("aa", "They’re calling the fleet. Cut the east tower."),
      done("east", "Command bunker identified on the inner island. Make your run from the water."),
      done("central", "We have the ship’s position. Return northwest."),
    ],
    first("radar", "west", "RADAR BEFORE OUTPOST"),
    ["channel", "boat1", "boat2", "boat3", "boat4", "boat5"]
  ),
  sortie(
    "s1m7",
    "IRONCLAD",
    "Break the shore batteries and sink the dreadnought.",
    "coastal_strike",
    "apache",
    {
      pad: { x: 575, y: 4600 },
      west: { x: 750, y: 750 },
      east: { x: 3650, y: 850 },
      dock: { x: 3875, y: 3075 },
      ship: { x: 4300, y: 4475 },
      boat: { x: 3400, y: 4325 },
      escort: { x: 4875, y: 3875 },
      fleet: { x: 4500, y: 5100 },
      guard: { x: 3400, y: 1050 },
      aa: { x: 1350, y: 1250 },
      relay: { x: 2450, y: 2850 },
      reserve: { x: 3600, y: 4775 },
    },
    [
      unit("west", "radar"),
      unit("east", "tower"),
      unit("aa", "sam"),
      squad("guard"),
      unit("relay", "lookout"),
      unit("dock", "fob"),
      unit("ship", "battleship", { reserve: true, angle: -0.65 }),
      unit("boat", "boat"),
      unit("escort", "ptboat"),
      unit("fleet", "ptboat", { reserve: true }),
      unit("reserve", "boat", { reserve: true }),
    ],
    [
      strike("west", "RADAR"),
      strike("east", "UPLINK", "west"),
      hold("relay", "TAP CABLE ≤18m", 10, 18, "east", 155),
      strike("dock", "FLEET HQ", "relay"),
      { ...strike("ship", "IRONCLAD", "dock"), boss: true },
    ],
    [
      opening("Break their coastal fire control. The lookout in the center is relaying our position."),
      done("west", "Radar blind. Silence the eastern uplink before they can reroute."),
      done("east", "There’s a cable under the central lookout. Hover below 18 m [Shift] while we listen for fleet orders."),
      done("relay", "Fleet HQ exposed on the coast. Save missiles for Ironclad."),
      done(
        "dock",
        "There she is. Ironclad, out in the bay. Keep firing at the ship. Each gun you knock out buys you breathing room.",
        "ship"
      ),
      { when: { objective: "dock" }, spawn: "fleet" },
      { when: { dead: "ship" }, radio: "Dreadnought sinking. Green Line is open." },
      { when: { bonus: false }, spawn: "reserve", radio: "Lookout called a second patrol. Watch your western flank." },
    ],
    first("relay", "west", "LOOKOUT BEFORE RADAR"),
    ["ship", "boat", "escort", "fleet", "reserve"]
  ),
];
