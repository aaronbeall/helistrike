/** Camo pattern names and the `<texture>__<camo>` skin-key suffix (data; importable from any layer). */
export const CAMO_NAMES = ["woodland", "desert", "urban", "snow", "digital", "naval", "dazzle"] as const;
export type CamoKind = (typeof CAMO_NAMES)[number];

/** "theater" = the map theme's pattern; "biome" = the theme's pattern for the spawn biome; a list = uniform pick, "none" entries spawn bare. */
export type CamoRoll = "theater" | "biome" | readonly (CamoKind | "none")[];
/** Campaign paint IDs are persisted. Keep "green" for existing Wildlands unlocks. */
export const CRAFT_PAINTS = {
  standard: { name: "Standard", skin: undefined, unlock: undefined },
  sunrise: { name: "Sunrise", skin: "sunrise", unlock: "medals" },
  green: { name: "Wildlands", skin: "woodland", unlock: "s1m6" },
  desert: { name: "Scorched Earth", skin: "desert", unlock: "s2m6" },
  blackSun: { name: "Black Sun", skin: "blackSun", unlock: "s3m5" },
} as const;
export type Paint = keyof typeof CRAFT_PAINTS;
export const PAINT_IDS = Object.keys(CRAFT_PAINTS) as Paint[];
export type SkinKind = CamoKind | NonNullable<(typeof CRAFT_PAINTS)[Paint]["skin"]>;

/** Matches a skinned texture key's camo suffix. */
export const CAMO_SUFFIX = new RegExp(`__(${[...CAMO_NAMES, "sunrise", "blackSun"].join("|")})$`);

export function stripCamoSuffix(key: string): string {
  return key.replace(CAMO_SUFFIX, "");
}
