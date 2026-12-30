import type { CraftKind } from "../sim/crafts";
import type { TestMap } from "./testMaps";
import { DELTA_TARGETS, GREEN_LINE } from "./greenLine";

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
  { name: "Green Line", terrain: "River to coast", boss: "Ironclad" },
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
      next: "The relief flight made it. Their intercept points to an officer at Pine Lakes.",
    },
  },
  {
    id: "s1m2",
    title: "Low and Fast",
    theater: "Pine Lakes",
    reward: "cobra",
    sortie: {
      map: GREEN_LINE[1]!,
      intended: GREEN_LINE[1]!.craft,
      par: 140,
      briefing: [
        "Two scouts have a fix on an enemy officer. Pick them up under the pines on opposite sides of the lake.",
        "You have 75 seconds after the second pickup to kill him. Deliver both scouts to our courier truck.",
      ],
      steps: [["listen", "east"], ["post", "exfil"], ["pad"]],
      objectives: ["Pick up both scouts in the woods", "Kill the officer and deliver the scouts", "Return to base"],
      bonus: "Hit the truck before the officer",
      intel: "Use thermals [T] to find people and trucks under the trees. Descend [Shift] so the scouts can climb aboard.",
      next: "We have the convoy route. Two convoys are about to slip through the delta.",
    },
  },
  {
    id: "s1m3",
    title: "Bridge Out",
    theater: "Blackwater Delta",
    reward: "blackhawk",
    sortie: {
      map: GREEN_LINE[2]!,
      intended: GREEN_LINE[2]!.craft,
      par: 270,
      briefing: [
        "Enemy couriers are waiting for a gap in radar coverage. Knock out the dish to draw them onto the north bridge.",
        "Scouts cover both convoys. Stop the pickups and armored cars, then hit the four bases, lookout, AA tower and ammo dump. Fuel tanks beside the dump can set it off.",
      ],
      steps: [["dish", "column", "west"], DELTA_TARGETS, ["pad"]],
      objectives: ["Destroy radar and stop both columns", "Hit four FOBs, lookout, AA and ammo dump", "Return to base"],
      bonus: "Destroy the southwest tower before radar",
      intel: "Attack the lead vehicle first. You lose the mission if a convoy vehicle reaches the eastern map edge.",
      next: "The delta is sealed. A rescue flight went down over the sandstone canyons.",
    },
  },
  {
    id: "s1m4",
    title: "Dustoff",
    theater: "Red Rock Wash",
    reward: "chinook",
    sortie: {
      map: GREEN_LINE[3]!,
      intended: GREEN_LINE[3]!.craft,
      par: 210,
      briefing: [
        "A radar dish and a SAM tower sit on each mesa overlooking the wash. Destroy all four targets before the crews can leave cover.",
        "Two pilots are waiting in the southwest canyon. Three medics crossed the wash on foot. Pick up both teams and bring them home.",
      ],
      steps: [["eastSam", "eastDish"], ["westSam", "westDish"], ["crash", "rescue"], ["pad"]],
      objectives: ["Destroy east SAM and radar", "Destroy west SAM and radar", "Board two pilots and three medics", "Deliver all five to base"],
      bonus: "Hit the lookout before the west SAM",
      intel: "Slow below 22 m/s inside each beacon and descend [Shift]. Stay low while the crew runs aboard.",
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
        "An APC will race to block the road when you deploy. Stop it before troops spill out. Hit the flak gun from range, escort a truck to the docks and cut off reinforcements.",
      ],
      steps: [["tower", "aa"], ["drop"], ["depot", "battery", "port"], ["reserveBase", "relief", "pad"]],
      objectives: ["Destroy the tower and SAM", "Deploy and cover a Humvee", "Hit bunker and flak, then secure the port", "Hit the FOB and lookout, then return"],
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
        "Two islands choke the supply route. Start at the west outpost and circle the eastern ridge.",
        "On the southeast island, hit the helipad before the scout scrambles. Destroy both parked bombers, the hangar and the control tower before pushing north.",
      ],
      steps: [["west", "channel"], ["south", "control", "apron"], ["aa", "east", "central"], ["radar", "pad"]],
      objectives: ["Hit the west FOB and patrol leader", "Hit bombers, hangar and control tower", "Disable the SAM, east tower and bunker", "Destroy the radar and return to base"],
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
        "The dreadnought is directing fire from beyond the headland. Cut its shore network and sink the escort destroyer to force it into the bay.",
        "Each destroyed turret takes a weapon offline. Strip all four mounts, then finish the exposed engine.",
      ],
      steps: [["west", "east", "relay", "dock", "escort"], ["ship"], ["ship"]],
      objectives: ["Hit shore sites and sink the destroyer", "Disable four turrets", "Destroy the engine core"],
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
