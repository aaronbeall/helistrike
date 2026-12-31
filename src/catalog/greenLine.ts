import { WORLD } from "../worldgen/dims";
import { addGarrisons } from "./greenLineForces";
import type { TestMap } from "./testMaps";
import type { Design, Group, Objective, Trigger, Point, Prerequisite } from "../worldgen/design";

export const DELTA_TARGETS = ["northBase", "westBase", "depot", "southExit", "northExit", "relay", "magazine"];

const eastMesa = { x: 3780, y: 2020, radius: 285 };
const westMesa = { x: 1240, y: 1690, radius: 262 };

// Tributary density for each watershed. The heightmaps supply the main channels.
const drainage: Record<string, number> = {
  s1m1: 14, s1m2: 32, s1m3: 18, s1m4: 0, s1m5: 12, s1m6: 5, s1m7: 12,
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
  facilities?: Pick<Design, "airbase" | "powerLines" | "roads" | "roadClearance" | "towns" | "groves" | "runways">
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
      const structure = site && ["tower", "lookout", "radar", "bunker", "hangar", "fob", "control_tower", "tent", "ammo_depot", "fuel_tank", "flak", "parked_bomber", "military_heli_platform"].includes(site.kind);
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
      ...(facilities?.roads ? { roadDensity: 0 } : {}),
      warp: 0,
      landBias: 0,
      edgeFalloff: 0,
      mainRivers: 0,
      riverTarget: drainage[id]!,
      landforms: id === "s1m4"
        ? { mesa: 7, mesaSites: [eastMesa, westMesa], crater: 0, volcano: 0, pyramid: 0, dunes: 6 }
        : { mesa: 0, crater: 0, volcano: 0, pyramid: 0, dunes: 0 },
      design: {
        commander: true,
        chapter: id,
        airbase: { guards: [] },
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
const squad = (at: string) => unit(at, "soldier", { count: 4, scaleGuards: true, formation: "loose", spacing: 36 });
const strike = (group: string, label: string, after?: Prerequisite): Objective => ({
  type: "destroy",
  id: group,
  group,
  label,
  after,
});
const escort = (at: string, label: string, after: Prerequisite, radius: number, advance?: string): Objective => ({
  type: "enter", at, id: at, label, after, radius, escort: true, advance,
});
const land = (at: string, label: string, after: Prerequisite | undefined, board?: number): Objective => ({
  type: "land",
  at,
  id: at,
  label,
  after,
  radius: board ? 84 : 95,
  maxAgl: 11,
  board,
});
const home = (after: Prerequisite) => land("pad", "LAND AT BASE", after);
const done = (objective: Prerequisite, radio: string, spawn?: string): Trigger => ({ when: { objective }, radio, spawn });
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
      raiders: { x: 835, y: 1110 },
      approach: { x: 820, y: 840 },
      breach: { x: 715, y: 725 },
      westPost: { x: 507, y: 698 },
      eastPost: { x: 688, y: 610 },
      scouts: { x: 570, y: 1720 },
      troops: { x: 498, y: 1710 },
      fuel: { x: 490, y: 1800 },
      column: { x: 824, y: 3260 },
      gunWest: { x: 815, y: 3610 },
      gunEast: { x: 1030, y: 3460 },
      south: { x: 2050, y: 4650 },
      road: { x: 2150, y: 4590 },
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
      unit("raiders", "soldier", { route: ["approach", "breach"], speed: 78, count: 2, angle: -0.43, spacing: 43 }),
      unit("scouts", "truck"),
      squad("troops"),
      unit("fuel", "tanker"),
      unit("column", "tank", { count: 3, angle: Math.PI / 2, spacing: 84 }),
      unit("gunWest", "tower", { mount: "arty" }),
      unit("gunEast", "tower", { mount: "arty" }),
      unit("south", "sam"),
      unit("road", "soldier"),
      unit("relay", "military_power_station"),
      unit("line1", "military_pylon", { angle: 0 }),
      unit("line2", "military_pylon", { angle: 0 }),
      unit("line3", "military_pylon", { angle: 0 }),
      unit("perimeter", "tank"),
      unit("sentries", "tank"),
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
    { airbase: { guards: ["westPost", "eastPost"], buildingClearance: 640 }, powerLines: [["relay", "line1", "line2", "line3"]] }
  ),
  sortie(
    "s1m2",
    "LOW AND FAST",
    "Lift two scouts from the woods and hunt down their quarry.",
    "river_run",
    "little_bird",
    {
      pad: { x: 650, y: 650 },
      listen: { x: 1200, y: 4450 },
      east: { x: 4475, y: 3900 },
      truck: { x: 4380, y: 350 },
      junction: { x: 4200, y: 730 },
      turn: { x: 4280, y: 980 },
      rendezvous: { x: 4775, y: 980 },
      post: { x: 4775, y: 1080 },
      border: { x: WORLD, y: 980, exit: true },
      westSam: { x: 1050, y: 2470 },
      eastSam: { x: 4640, y: 2850 },
      guards: { x: 4300, y: 850 },
      flak: { x: 3600, y: 1025 },
      shore: { x: 2600, y: 3000 },
      picket: { x: 955, y: 4120 },
      hunter: { x: 2700, y: 1500 },
      pursuit: { x: 1140, y: 870 },
      exfil: { x: 1900, y: 1400 },
    },
    [
      unit("truck", "truck"),
      unit("post", "officer"),
      unit("westSam", "sam"),
      unit("eastSam", "sam"),
      squad("guards"),
      unit("flak", "pickup"),
      unit("shore", "boat", { mount: "cannon" }),
      unit("picket", "lookout"),
      unit("hunter", "heli_small", { reserve: true, count: 2, spacing: 580, angle: 1.12 }),
      unit("pursuit", "heli_small", { reserve: true }),
    ],
    [
      land("listen", "WEST SCOUT", undefined, 1),
      land("east", "EAST SCOUT", "listen", 1),
      {
        type: "intercept", group: "post", id: "post", label: "FIELD OFFICER", after: "east",
        pickup: {
          vehicle: "truck", approach: ["junction", "turn", "rendezvous"], escape: ["border"], speed: 32,
          boarded: "Officer aboard! Stop that truck before it reaches the eastern border.",
          stranded: "His ride is gone. Find the officer under the trees east of the bridge with thermals [T].",
        },
      },
      { ...land("exfil", "MEET COURIER", "post"), handoff: 2 },
      home("exfil"),
    ],
    [
      opening("Two scouts are hiding under the trees. Use thermals [T] to spot the first on the west bank. Set down low [Shift] beside him."),
      done("listen", "One aboard. Skirt the patrol boat and pick up his partner in the eastern woods."),
      done("east", "A truck just left the northern town. Cut it off at the bridge or kill the officer before he reaches the eastern border."),
      {
        ...done("post", "Two scout helicopters inbound. Get our scouts to the truck west of the ridge.", "hunter"),
        craftRadio: {
          little_bird: "Two scout helicopters inbound. Stingers [3] are effective against fast air. Drop our scouts at the truck west of the ridge.",
        },
      },
      done("exfil", "Scouts clear. One more helicopter between you and the northwest pad. Bring it home.", "pursuit"),
    ],
    first("truck", "post", "TRUCK BEFORE OFFICER"),
    ["shore"],
    false,
    {
      groves: ["listen", "east", "post", "picket"],
      towns: ["truck"],
      roadClearance: 73,
      roads: [["truck", "junction", "turn", "rendezvous", "border"]],
    }
  ),
  sortie(
    "s1m3",
    "BRIDGE OUT",
    "Cut off two escaping convoys at the delta crossings.",
    "blackwater",
    "cobra",
    {
      pad: { x: 4825, y: 525 },
      dish: { x: 4340, y: 2800 },
      westBase: { x: 930, y: 3290 },
      northBase: { x: 1150, y: 670 },
      column: { x: 2530, y: 1650 },
      crossing: { x: 3650, y: 1650 },
      northRoad: { x: 4450, y: 1490 },
      northEscape: { x: WORLD, y: 1490, exit: true },
      southRoad: { x: 4430, y: 2900 },
      southEscape: { x: WORLD, y: 2900, exit: true },
      northBank: { x: 2230, y: 1650 },
      northExit: { x: 4520, y: 1650 },
      bend: { x: 1600, y: 2660 },
      fork: { x: 2090, y: 2830 },
      quay: { x: 3980, y: 2830 },
      southExit: { x: 3980, y: 4610 },
      depot: { x: 2200, y: 4750 },
      magazine: { x: 2390, y: 4590 },
      tanks: { x: 2290, y: 4560 },
      airNorth: { x: 3160, y: 1240 },
      airSouth: { x: 3090, y: 3370 },
      marsh: { x: 900, y: 1100 },
      west: { x: 2320, y: 2830 },
      jetty: { x: 3440, y: 2830 },
      guard: { x: 2275, y: 4650 },
      gate: { x: 2100, y: 3200 },
      relay: { x: 1350, y: 4250 },
    },
    [
      unit("dish", "radar"),
      unit("column", "pickup", { count: 3, spacing: 160, speed: 21, route: ["crossing", "northRoad", "northEscape"], reserve: true }),
      unit("west", "lav", { count: 3, spacing: 180, speed: 21, route: ["jetty", "southRoad", "southEscape"], reserve: true }),
      unit("northBase", "fob"),
      unit("westBase", "fob"),
      unit("magazine", "ammo_depot", { angle: -Math.PI / 2 }),
      unit("tanks", "fuel_tank", { count: 2, spacing: 84, angle: Math.PI / 2 }),
      unit("airNorth", "heli_small", { reserve: true }),
      unit("airSouth", "heli_small", { reserve: true }),
      unit("northExit", "lookout"),
      unit("southExit", "fob"),
      unit("depot", "fob"),
      squad("guard"),
      unit("gate", "motorcycle"),
      unit("relay", "tower", { mount: "aa" }),
    ],
    [
      strike("dish", "TRAFFIC RADAR"),
      { id: "column", type: "intercept", group: "column", label: "NORTH CONVOY", after: "dish" },
      { id: "west", type: "intercept", group: "west", label: "SECOND COLUMN", after: "column" },
      strike("depot", "SOUTH FOB", "west"),
      strike("magazine", "AMMO DEPOT", "west"),
      strike("westBase", "WEST FOB", "west"),
      strike("northBase", "NORTH FOB", "west"),
      strike("southExit", "SOUTHEAST FOB", "west"),
      strike("northExit", "EAST LOOKOUT", "west"),
      strike("relay", "SOUTHWEST AA", "west"),
      home(DELTA_TARGETS),
    ],
    [
      opening("Blind the radar on the east bank. Their couriers will run for the bridges."),
      done("dish", "Three trucks heading east with a scout overhead. Cut them off at the north bridge.", "column"),
      done("column", "Armored cars on the southern causeway. Another scout is inbound. Stop the column before it leaves the delta.", "west"),
      { when: { objective: "dish" }, spawn: "airNorth" },
      { when: { objective: "column" }, spawn: "airSouth" },
      done("west", "Columns stopped. Hit the bases, lookout and AA. At the southern ammo dump, shoot the fuel tanks and stay clear of the cookoff."),
      done(DELTA_TARGETS, "Delta secure. Return to the northeast pad."),
    ],
    first("relay", "dish", "TOWER BEFORE RADAR"),
    ["airNorth", "airSouth"],
    false,
    {
      roads: [
        ["northBase", "northBank", "crossing", "northRoad", "northEscape"],
        ["northBase", "marsh", "westBase"],
        ["westBase", "bend", "fork", "jetty", "southRoad", "southEscape"],
        ["westBase", "relay", "depot"],
        ["northExit", "northRoad", "dish"],
        ["southExit", "quay", "northExit"],
      ],
    }
  ),
  sortie(
    "s1m4",
    "DUSTOFF",
    "Silence both mesa batteries and bring the downed flight home.",
    "desert_flats",
    "blackhawk",
    {
      pad: { x: 4300, y: 850 },
      camp: { x: 1100, y: 4430 },
      westRockets: { x: 990, y: 4340 },
      eastRockets: { x: 3580, y: 3970 },
      crash: { x: 850, y: 4225 },
      signal: { x: 900, y: 850 },
      ridge: { x: 1500, y: 4150 },
      eastSam: { x: eastMesa.x + 85, y: eastMesa.y - 75 },
      eastDish: { x: eastMesa.x - 65, y: eastMesa.y + 55 },
      westSam: { x: westMesa.x + 95, y: westMesa.y + 20 },
      westDish: { x: westMesa.x - 80, y: westMesa.y - 40 },
      mesa: { x: 2900, y: 2530 },
      rescue: { x: 3750, y: 4100 },
      watch: { x: 4300, y: 3625 },
      truck: { x: 1150, y: 4800 },
    },
    [
      unit("camp", "tent"),
      unit("westRockets", "rpg"),
      unit("eastRockets", "rpg"),
      unit("signal", "lookout"),
      unit("eastSam", "tower", { mount: "sam" }),
      unit("eastDish", "radar"),
      unit("westSam", "tower", { mount: "sam" }),
      unit("westDish", "radar"),
      unit("ridge", "lav"),
      unit("mesa", "pickup"),
      unit("watch", "tower"),
      unit("truck", "truck"),
      unit("guards", "soldier", { at: "truck", reserve: true, count: 4, formation: "loose", spacing: 42 }),
    ],
    [
      strike("eastSam", "EAST SAM"),
      strike("eastDish", "EAST RADAR", "eastSam"),
      strike("westSam", "WEST SAM", "eastDish"),
      strike("westDish", "WEST RADAR", "westSam"),
      land("crash", "PICK UP PILOTS", "westDish", 2),
      land("rescue", "PICK UP MEDICS", "crash", 3),
      home("rescue"),
    ],
    [
      opening("Two radar sites have the rescue crews pinned down. Head south to the east mesa. Take out the SAM tower and the dish on top."),
      afterStrike("eastDish", "East site down. Cross the wash and hit the western battery. Knock out the lookout to its north first if you can."),
      afterStrike("westDish", "Skies clear. Both pilots are in the southwest canyon. Slow over their beacon and descend [Shift] to pick them up."),
      approach("crash", "Riflemen coming from the road. Watch the ridge."),
      { when: { enter: "crash", radius: 850 }, spawn: "guards" },
      done("crash", "Two aboard. The medics crossed the wash. Look east behind the tall mesa."),
      done("rescue", "Five aboard. The hospital’s expecting us. Fly north and land on the pad."),
    ],
    first("signal", "westSam", "LOOKOUT BEFORE WEST SAM")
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
      northNest: { x: 3420, y: 2640 },
      battery: { x: 3680, y: 2600 },
      carrier: { x: 4050, y: 2760 },
      ramp: { x: 3390, y: 2810 },
      southNest: { x: 3560, y: 3100 },
      port: { x: 3725, y: 3175 },
      patrol: { x: 5025, y: 3450 },
      road: { x: 3225, y: 2700 },
      guard: { x: 3850, y: 2900 },
      depot: { x: 4000, y: 3075 },
      relief: { x: 700, y: 3000 },
      reserveBase: { x: 1890, y: 3750 },
    },
    [
      unit("northNest", "mounted_mg"),
      unit("battery", "flak"),
      unit("carrier", "apc", { reserve: true, route: ["ramp"], speed: 37 }),
      unit("southNest", "mounted_mg"),
      unit("tower", "tower"),
      unit("aa", "sam"),
      unit("road", "pickup"),
      unit("guard", "lav", { reserve: true, route: ["road"] }),
      unit("depot", "bunker"),
      unit("patrol", "ptboat"),
      unit("relief", "lookout"),
      unit("reserveBase", "fob"),
    ],
    [
      strike("tower", "WEST TOWER"),
      strike("aa", "NORTH SAM", "tower"),
      escort("drop", "DEPLOY HUMVEE", "aa", 240, "port"),
      strike("depot", "PORT BUNKER", "drop"),
      strike("battery", "PORT FLAK", "drop"),
      escort("port", "ESCORT TO PORT", ["depot", "battery"], 375),
      strike("reserveBase", "SOUTH FOB", "port"),
      strike("relief", "WEST LOOKOUT", "port"),
      home(["reserveBase", "relief"]),
    ],
    [
      opening("Sweep north, then east. Keep your Humvees in the bay until the air defenses are down."),
      done("tower", "Turn east for the launcher. Stay low until you can fire."),
      done("aa", "Fly low [Shift] over the drop zone. Deploy a Humvee [5, left click] and cover its advance to the port."),
      done("drop", "APC moving west. Stop it before it unloads. Engage the flak cannon from outside the port.", "guard"),
      { when: { objective: "drop" }, spawn: "carrier" },
      done(["depot", "battery"], "Cover the road until a Humvee reaches the docks."),
      done("port", "Our Humvee made the docks. Cut off reinforcements at the southern base and the west lookout."),
      done(["reserveBase", "relief"], "Harbor secured. Leave the garrison in place and fly southwest to base."),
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
      control: { x: 4730, y: 4890 },
      strip: { x: 4660, y: 4660 },
      apron: { x: 4520, y: 4820 },
      scramble: { x: 4370, y: 4890 },
      boat1: { x: 1100, y: 2900 },
      channel: { x: 2600, y: 4300 },
      boat3: { x: 4800, y: 4075 },
      boat4: { x: 3000, y: 900 },
      boat5: { x: 3150, y: 2150 },
      radar: { x: 1700, y: 1200 },
    },
    [
      unit("west", "fob"),
      unit("south", "hangar"),
      unit("control", "control_tower"),
      unit("apron", "parked_bomber", { count: 2, angle: -Math.PI / 2, spacing: 144 }),
      unit("scramble", "military_heli_platform", { angle: -Math.PI / 2 }),
      unit("east", "tower"),
      unit("central", "bunker"),
      unit("aa", "sam"),
      unit("radar", "radar"),
      unit("boat1", "boat"),
      unit("channel", "ptboat"),
      unit("boat3", "boat", { mount: "aa" }),
      unit("boat4", "boat"),
      unit("boat5", "boat", { mount: "sam" }),
    ],
    [
      strike("west", "WEST FOB"),
      strike("channel", "PATROL LEADER", "west"),
      strike("south", "SOUTH HANGAR", "channel"),
      strike("control", "CONTROL TOWER", "channel"),
      strike("apron", "PARKED BOMBERS", "channel"),
      strike("aa", "STRAIT SAM", ["south", "control", "apron"]),
      strike("east", "EAST TOWER", "aa"),
      strike("central", "COMMAND", "east"),
      strike("radar", "NORTH RADAR", "central"),
      home("radar"),
    ],
    [
      opening("The west garrison covers the crossing. Hit their radar first if you can spare the detour."),
      done("west", "A patrol boat is cutting across the southern channel. Sink it before it reaches our supply ships."),
      done("channel", "Southeast airfield ahead. Hit the pad before the scout lifts off, then wreck the parked bombers, hangar and tower."),
      done(["south", "control", "apron"], "Follow the eastern ridge north. A mobile launcher covers the strait."),
      done("aa", "They’re calling the fleet. Cut the east tower."),
      done("east", "Command bunker identified on the inner island. Make your run from the water."),
      done("central", "Bunker down. Silence the northern radar on your way home."),
      done("radar", "We have the ship’s position. Return northwest."),
    ],
    first("radar", "west", "RADAR BEFORE OUTPOST"),
    ["channel", "boat1", "boat3", "boat4", "boat5"],
    false,
    { runways: [{ at: "strip", angle: 0, width: 55, length: 560, apron: 276 }] }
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
      platform: { x: 4150, y: 3910 },
      ship: { x: 4300, y: 4475 },
      boat: { x: 3400, y: 4325 },
      escort: { x: 4875, y: 3875 },
      fleet: { x: 4500, y: 5100 },
      guard: { x: 3400, y: 1050 },
      aa: { x: 1350, y: 1250 },
      lookout: { x: 2590, y: 2930 },
      relay: { x: 2450, y: 2850 },
      reserve: { x: 3600, y: 4775 },
    },
    [
      unit("west", "radar"),
      unit("east", "tower"),
      unit("aa", "sam"),
      squad("guard"),
      unit("lookout", "lookout"),
      unit("relay", "military_power_station"),
      unit("dock", "fob"),
      unit("platform", "military_heli_platform_sea"),
      unit("ship", "battleship", { reserve: true, angle: -0.65 }),
      unit("boat", "boat"),
      unit("escort", "destroyer", { angle: Math.PI }),
      unit("fleet", "ptboat", { reserve: true }),
      unit("reserve", "boat", { reserve: true }),
    ],
    [
      strike("west", "RADAR"),
      strike("east", "UPLINK", "west"),
      strike("relay", "POWER STATION", "east"),
      strike("dock", "FLEET HQ", "relay"),
      strike("escort", "DESTROYER", "relay"),
      { ...strike("ship", "IRONCLAD", ["dock", "escort"]), boss: true },
    ],
    [
      opening("Break their coastal fire control. The lookout in the center is relaying our position."),
      done("west", "Radar blind. Silence the eastern uplink before they can reroute."),
      done("east", "Fleet HQ is on backup power. Knock out the station beside the central lookout."),
      done("relay", "Hit fleet HQ and sink the destroyer. Stay clear of its bow gun and watch for a scout lifting off offshore."),
      done(
        ["dock", "escort"],
        "There she is. Ironclad, out in the bay. Keep firing at the ship. Each gun you knock out buys you breathing room.",
        "ship"
      ),
      { when: { objective: ["dock", "escort"] }, spawn: "fleet" },
      { when: { dead: "ship" }, radio: "Dreadnought sinking. The Wildlands corridor is open." },
      { when: { bonus: false }, spawn: "reserve", radio: "Lookout called a second patrol. Watch your western flank." },
    ],
    first("lookout", "west", "LOOKOUT BEFORE RADAR"),
    ["platform", "ship", "boat", "escort", "fleet", "reserve"]
  ),
];
