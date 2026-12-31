import type { CraftKind } from "../sim/crafts";

/** Small selection artwork, separate from cinematic backdrops. */
export const craftPortrait = (kind: CraftKind) => `/artwork/portraits/${kind}.jpg`;
