import type { CraftKind } from "../sim/crafts";
import type { TestMap } from "./testMaps";
import { GREEN_LINE } from "./greenLine";

export const DIFFICULTIES = {
  recruit: {
    name: "Recruit",
    damage: 0.65,
    seeker: 0.75,
    armor: 0.8,
    guards: 2,
    hint: "Lighter patrols and slower missile tracking. Learn the valley.",
  },
  regular: {
    name: "Regular",
    damage: 1,
    seeker: 1,
    armor: 1,
    guards: 4,
    hint: "Standard defenses. Use terrain and flares to break a lock.",
  },
  veteran: {
    name: "Veteran",
    damage: 1.18,
    seeker: 1.12,
    armor: 1.15,
    guards: 5,
    hint: "Reinforced positions and sharper tracking. Choose your entry.",
  },
  elite: {
    name: "Elite",
    damage: 1.4,
    seeker: 1.25,
    armor: 1.3,
    guards: 6,
    hint: "Heavy guards and fast seekers. Minimize exposed time.",
  },
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;
export const SECTORS = [
  { name: "Green Line", terrain: "River valley", boss: "Ironclad" },
  { name: "Dust Belt", terrain: "Desert ranges", boss: "Crawler" },
  { name: "Black Sun", terrain: "Volcanic frontier", boss: "The Warden" },
];
export interface Chapter {
  id: string;
  title: string;
  theater: string;
  reward?: CraftKind;
  sortie?: {
    map: TestMap;
    intended: CraftKind;
    par: number;
    briefing: string[];
    objectives: string[];
    steps: string[][];
    bonus: string;
    intel: string;
    next: string;
  };
}

export const CHAPTERS: Chapter[] = [
  {
    id: "s1m1",
    title: "First Light",
    theater: "River Run",
    reward: "little_bird",
    sortie: {
      map: GREEN_LINE[0]!,
      intended: GREEN_LINE[0]!.craft,
      par: 125,
      briefing: [
        "Two medical helicopters are waiting upriver. Missile crews have the crossing covered. You’re going in first.",
        "The river ravine west of the tanks offers cover. If you cut power at the gold star before hitting the dish, their tanks won’t get the call.",
      ],
      objectives: [
        "Destroy supply trucks",
        "Destroy the tank column",
        "Destroy the SAMs and radar site",
        "Land at home base",
      ],
      steps: [["scouts"], ["column"], ["south", "station", "north"], ["pad"]],
      bonus: "Destroy the power relay before the radar",
      intel:
        "Space to lift off. Point the mouse to turn. W/S move forward and back, A/D strafe. Press R to replay radio.",
      next: "The relief flight made it. Their intercept points to an officer at Autumn Lakes.",
    },
  },
  {
    id: "s1m2",
    title: "Low and Fast",
    theater: "Autumn Lakes",
    reward: "cobra",
    sortie: {
      map: GREEN_LINE[1]!,
      intended: GREEN_LINE[1]!.craft,
      par: 140,
      briefing: [
        "Two listening posts picked up the officer’s handset. Get under the canopy to collect their recordings.",
        "Once we triangulate, he’ll have 75 seconds to escape. His escort truck carries a convoy manifest.",
      ],
      steps: [["listen", "east"], ["post", "exfil"], ["pad"]],
      objectives: ["Trace both signals below 12 m", "Eliminate the officer and hand off intel", "Return to base"],
      bonus: "Hit the truck before the officer",
      intel: "Fly low [Shift] over each receiver. The Little Bird fires along its nose.",
      next: "We have the convoy route. Two columns are moving on a river town.",
    },
  },
  {
    id: "s1m3",
    title: "Bridge Out",
    theater: "River Run",
    reward: "blackhawk",
    sortie: {
      map: GREEN_LINE[2]!,
      intended: GREEN_LINE[2]!.craft,
      par: 155,
      briefing: [
        "The bridge is out. Civilians are trapped at the town gate. Blinding the traffic radar will flush out the column.",
        "Once the tanks go down, a second column will race for the gate. Hit the vehicles first. The depot can wait.",
      ],
      steps: [["dish", "column", "west"], ["depot", "town"], ["pad"]],
      objectives: ["Destroy radar and stop both columns", "Hit the depot and signal the buses", "Return to base"],
      bonus: "No civilian losses",
      intel: "Each marker tracks a surviving vehicle. Use short bursts near the town.",
      next: "The last bus made it out. We just lost contact with a rescue flight over the lakes.",
    },
  },
  {
    id: "s1m4",
    title: "Dustoff",
    theater: "Autumn Lakes",
    reward: "chinook",
    sortie: {
      map: GREEN_LINE[3]!,
      intended: GREEN_LINE[3]!.craft,
      par: 165,
      briefing: [
        "Two pilots are down on the southwest shore. Their medics drifted east. Silence the jammer to pick up the beacons.",
        "The pilots are waving us in, but the ridge is crawling with troops. Clear a path before you descend.",
      ],
      steps: [["signal"], ["crash", "rescue"], ["pad"]],
      objectives: ["Silence the jammer", "Board two pilots and three medics", "Deliver all five to base"],
      bonus: "Destroy the tower before the jammer",
      intel: "Slow below 22 m/s inside each beacon and descend [Shift]. At 11 m the crew boards immediately.",
      next: "The crew saw armor gathering near the port. Get the ground team ready.",
    },
  },
  {
    id: "s1m5",
    title: "Heavy Lift",
    theater: "Coastal Strike",
    reward: "osprey",
    sortie: {
      map: GREEN_LINE[4]!,
      intended: GREEN_LINE[4]!.craft,
      par: 190,
      briefing: [
        "The port is our only way to supply the islands. Your Chinook carries two armed Humvees.",
        "Clear the northern defenses, deploy on the inland approach and cover the advance. We need one truck alive on the docks.",
      ],
      steps: [["tower", "aa"], ["drop"], ["depot", "port", "pad"]],
      objectives: ["Destroy the tower and SAM", "Deploy and cover a Humvee", "Bomb the bunker, secure port and return"],
      bonus: "Hit the lookout before the tower",
      intel: "Deploy a Humvee [5, left click] low over dry land. Cover the advance to the docks.",
      next: "Our trucks hold the docks. The Osprey has clearance to cross.",
    },
  },
  {
    id: "s1m6",
    title: "Island Hopper",
    theater: "Island Chain",
    sortie: {
      map: GREEN_LINE[5]!,
      intended: GREEN_LINE[5]!.craft,
      par: 155,
      briefing: [
        "Five outposts are keeping our supply boats bottled up. Start west and work around the chain.",
        "The patrol boats are hunting in the gaps. Use the islands for cover and save ammunition for command.",
      ],
      steps: [["west", "channel", "south", "aa", "east", "central"], ["pad"]],
      objectives: ["Locate the fleet and destroy five positions", "Return to the northwest pad"],
      bonus: "Hit radar before the west outpost",
      intel: "The longest crossing is from the west outpost to the southern hangar. Watch both flanks.",
      next: "The bunker held a fleet chart. Ironclad is anchored in the bay.",
    },
  },
  {
    id: "s1m7",
    title: "Ironclad",
    theater: "Coastal Strike",
    reward: "viper",
    sortie: {
      map: GREEN_LINE[6]!,
      intended: GREEN_LINE[6]!.craft,
      par: 185,
      briefing: [
        "The dreadnought is directing fire from beyond the headland. Cut its shore network to force it into the bay.",
        "Each destroyed turret takes a weapon offline. Strip all four mounts, then finish the exposed engine.",
      ],
      steps: [["west", "east", "relay", "dock"], ["ship"], ["ship"]],
      objectives: ["Hit radar and uplink, tap cable, destroy HQ", "Disable four turrets", "Destroy the engine core"],
      bonus: "Hit the lookout before the radar",
      intel: "Save heavy weapons for the ship. Use the coast to break contact between passes.",
      next: "Green Line secured. The Viper is yours. Our next operation is in the Dust Belt.",
    },
  },
  { id: "s2m1", title: "Sand Curtain", theater: "Desert Flats", reward: "warthog" },
  { id: "s2m2", title: "Can Opener", theater: "Golden Scar", reward: "lightning_ii" },
  { id: "s2m3", title: "Shell Game", theater: "Desert Flats", reward: "gunship" },
  { id: "s2m4", title: "Overwatch", theater: "Golden Scar", reward: "reaper" },
  { id: "s2m5", title: "Cold Trail", theater: "Highland Siege", reward: "stealthhawk" },
  { id: "s2m6", title: "Ghost Lab", theater: "Highland Siege" },
  { id: "s2m7", title: "Crawler", theater: "Desert Flats", reward: "cyberhawk" },
  { id: "s3m1", title: "Blackwater", theater: "Blackwater Delta", reward: "quad_drone" },
  { id: "s3m2", title: "Hornet’s Nest", theater: "Blackwater Delta", reward: "hover_tank" },
  { id: "s3m3", title: "Ash Road", theater: "Molten Peak", reward: "vtol_dropship" },
  { id: "s3m4", title: "Drop Zone", theater: "Molten Peak", reward: "airship" },
  { id: "s3m5", title: "Sky Fortress", theater: "Xeno’s Staircase" },
  { id: "s3m6", title: "Awakening", theater: "Xeno’s Staircase" },
  { id: "s3m7", title: "The Warden", theater: "Xeno’s Staircase", reward: "prometheus" },
];
