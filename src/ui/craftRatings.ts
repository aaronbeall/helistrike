import { craftAgility, type CraftSpec } from "../sim/crafts";
import { craftFirepowerRating } from "../sim/remote";

/** Common flight profile for skirmish, the manual and campaign hangar. */
export const craftRatings = [
  { label: "SPEED", value: (c: CraftSpec) => c.maxSpeed, fmt: (v: number) => Math.round(v).toString() },
  { label: "AGILITY", value: craftAgility, fmt: (v: number) => v.toFixed(2) },
  { label: "SIZE", value: (c: CraftSpec) => c.sizeM, fmt: (v: number) => Math.round(v) + "m" },
  { label: "ARMOR", value: (c: CraftSpec) => c.health, fmt: (v: number) => Math.round(v).toString() },
  { label: "FIREPOWER", value: craftFirepowerRating, fmt: (v: number) => v.toFixed(2) },
];
