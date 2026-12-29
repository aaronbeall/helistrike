/** Dev test maps: fixed seed + map + craft, optional test cluster (launch with `?test=<id>`; perf runner scenarios use these). */
import { MISSIONS } from "./missions";
import { DESIGNED_MAPS } from "./designedMaps";
import type { CraftKind } from "../sim/crafts";
import type { MissionKind, MissionSpec } from "../sim/mission";
import type { UnitKind } from "../sim/roster";

/** Units replacing the map's patrols / garrisons (objectives stay), `distance` ahead of the spawn. */
export interface TestCluster {
  distance: number;
  radius: number;
  units: { kind: UnitKind; count: number }[];
}

/** Extra units scattered at random on dry land: a disc `distance` ahead of the spawn, or the whole map. */
export interface TestScatter {
  distance?: number;
  radius?: number;
  units: { kind: UnitKind; count: number }[];
}

export interface TestMap {
  id: string;
  label: string;
  mission: MissionKind;
  seed: number;
  profile?: Partial<MissionSpec["profile"]>;
  craft: CraftKind;
  /** Replace the generated forces (objectives kept): "none" or a cluster. Omit to keep them. */
  forces?: TestCluster | "none";
  /** Added on top of the forces. */
  scatter?: TestScatter[];
}

/** Mixed armor + infantry block for combat load tests. */
export const TEST_CLUSTER_120: TestCluster = {
  distance: 460,
  radius: 300,
  units: [
    { kind: "soldier", count: 40 },
    { kind: "rpg", count: 15 },
    { kind: "gunner", count: 10 },
    { kind: "tank", count: 20 },
    { kind: "truck", count: 10 },
    { kind: "lav", count: 10 },
    { kind: "lav_aa", count: 5 },
    { kind: "mounted_mg", count: 10 },
  ],
};

/** Spatial-index load: a dense town around the cluster plus ~1,300 statics and ~300 mostly idle units map-wide. */
export const TEST_STRESS: TestScatter[] = [
  {
    distance: 460,
    radius: 560,
    units: [
      { kind: "house", count: 160 },
      { kind: "warehouse", count: 30 },
      { kind: "silo_single", count: 30 },
    ],
  },
  {
    units: [
      { kind: "house", count: 800 },
      { kind: "silo_single", count: 200 },
      { kind: "warehouse", count: 100 },
      { kind: "soldier", count: 160 },
      { kind: "gunner", count: 40 },
      { kind: "tank", count: 50 },
      { kind: "truck", count: 50 },
    ],
  },
];

const DESERT = { mission: "desert_flats", seed: 1337, profile: { settlement: 0 }, craft: "apache" } as const;

const riverRun: TestMap = { id: "river_run", label: "River Run, generated forces + settlements", mission: "river_run", seed: 4242, craft: "apache" };

export const TEST_SCENARIOS: TestMap[] = [
  ...DESIGNED_MAPS,
  { ...DESERT, id: "desert_empty", label: "Desert, no forces", forces: "none" },
  { ...DESERT, id: "desert_cluster", label: "Desert, 120-unit cluster ahead", forces: TEST_CLUSTER_120 },
  { ...DESERT, id: "desert_cluster_cyber", label: "Desert cluster, CyberHawk (Starscream, Tesla)", craft: "cyberhawk", forces: TEST_CLUSTER_120 },
  { ...DESERT, id: "desert_cluster_cobra", label: "Desert cluster, Cobra (TOW)", craft: "cobra", forces: TEST_CLUSTER_120 },
  { ...DESERT, id: "desert_stress", label: "Desert stress: cluster in a town, ~1,600 units map-wide", forces: TEST_CLUSTER_120, scatter: TEST_STRESS },
  riverRun,
  {
    id: "coast_nav",
    label: "Coastal Strike, generated forces + 100 ground units near spawn (navigation)",
    mission: "coastal_strike",
    seed: 4242,
    craft: "apache",
    scatter: [
      {
        distance: 420,
        radius: 520,
        units: [
          { kind: "soldier", count: 40 },
          { kind: "rpg", count: 10 },
          { kind: "tank", count: 15 },
          { kind: "truck", count: 15 },
          { kind: "lav", count: 10 },
          { kind: "pickup", count: 10 },
        ],
      },
    ],
  },
  {
    id: "swamp_forest",
    label: "Blackwater swamp, no forces or settlements: dense woods along the spawn heading",
    mission: "blackwater",
    seed: 1,
    profile: { settlement: 0, foliage: 1.7 },
    craft: "apache",
    forces: "none",
  },
  {
    id: "river_run_s0",
    label: "River Run, generated forces, no settlements",
    mission: "river_run",
    seed: 4242,
    profile: { settlement: 0 },
    craft: "apache",
  },
  // Image map shapes (experimental): the image sets the silhouette, generation fills in the rest.
  imageMap("img_twin_isles", "Image shape: two mountain islands across a strait, islets", "island_chain", "twin_isles", "color"),
  imageMap("img_river_fork", "Image shape: valley between ridgelines, river forking to a western bay", "river_run", "river_fork", "color"),
  imageMap("img_horseshoe_bay", "Image shape: horseshoe ridge around a southern bay with an island", "coastal_strike", "horseshoe_bay", "color"),
  imageMap("img_crater_plateau", "Image shape (heightmap): plateau with crater lakes, canyon to a western sea", "highland_siege", "crater_plateau", "height"),
];

// Keep the catalog defaults independent of edits in the Skirmish customizer.
export const PROCEDURAL_MAPS: TestMap[] = Object.values(MISSIONS).map(({ kind, label, briefing, profile }) => {
  if (kind === riverRun.mission) return riverRun;
  const custom = kind === "custom";
  return {
    id: kind,
    label: custom ? "CUSTOM / Default settings" : label + " / " + briefing,
    mission: kind,
    seed: 4242,
    craft: "apache",
    profile: custom ? structuredClone(profile) : undefined,
  };
});

// River Run's benchmark already uses the stock preset and seed.
export const TEST_MAPS = [...TEST_SCENARIOS, ...PROCEDURAL_MAPS.filter(map => map !== riverRun)];

/** Test map on an image shape (`public/maps/<image>.png`); the image replaces the preset's shape, landforms and trunk rivers. */
function imageMap(id: string, label: string, mission: MissionKind, image: string, mode: "color" | "height"): TestMap {
  return {
    id,
    label,
    mission,
    seed: 7,
    profile: {
      shapeImage: { url: `maps/${image}.png`, mode },
      landBias: 0,
      edgeFalloff: 0,
      warp: 0.4,
      mainRivers: 0,
      landforms: { mesa: 0, crater: 0, volcano: 0, pyramid: 0, dunes: 0 },
    },
    craft: "apache",
  };
}
