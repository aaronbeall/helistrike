import type { CraftKind } from "../sim/crafts";
import type { TestMap } from "./testMaps";
import { FIRST_LIGHT, LOW_AND_FAST } from "./designedMaps";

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
      map: FIRST_LIGHT,
      intended: "apache",
      par: 45,
      briefing: [
        "Our relief flight is holding west of the river. Vanta lit up the valley with a radar dish and two mobile launchers.",
        "Take out all three. If you hit the relay tower first, the radar crew can’t call in armor.",
        "Keep the ridge between you and the southern battery until you’re ready to strike.",
      ],
      objectives: ["Destroy the radar dish", "Eliminate both SAM vehicles"],
      bonus: "Destroy the relay before the radar",
      intel:
        "Approach from the west. The gold ring marks the relay southeast of the pad. Press F to flare when a missile tracks you.",
      next: "The relief flight is through. We traced the last transmission to an officer at Autumn Lakes.",
    },
  },
  {
    id: "s1m2",
    title: "Low and Fast",
    theater: "Autumn Lakes",
    reward: "cobra",
    sortie: {
      map: LOW_AND_FAST,
      intended: "little_bird",
      par: 30,
      briefing: [
        "The officer who signed off on those batteries is leaving his hilltop post. We have ninety seconds before his pickup arrives.",
        "Cross the ridge low and find him among the trees. The Little Bird’s fixed guns fire where the nose points.",
        "His escort carries the convoy manifest. Bring down their truck before you take your shot.",
      ],
      objectives: ["Eliminate the officer within 90 seconds"],
      bonus: "Destroy the escort truck first",
      intel: "Use the valley to the south. The officer will run for cover if he sees you.",
      next: "We have the convoy route. The column is heading for a bridge upriver.",
    },
  },
  { id: "s1m3", title: "Bridge Out", theater: "River Run", reward: "blackhawk" },
  { id: "s1m4", title: "Dustoff", theater: "Autumn Lakes", reward: "chinook" },
  { id: "s1m5", title: "Heavy Lift", theater: "Coastal Strike", reward: "osprey" },
  { id: "s1m6", title: "Island Hopper", theater: "Island Chain" },
  { id: "s1m7", title: "Ironclad", theater: "Coastal Strike", reward: "viper" },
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
