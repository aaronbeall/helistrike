import { type SpriteSize, addSpriteCanvas, bakePixels, logicalCanvas } from "./spriteResolution";
import type Phaser from "phaser";
import { CAMO_SUFFIX } from "../catalog/camo";
import { allCrafts, craftOf, craftPivot, EXHAUST_TRAIL_FLAME_HUES, socketGunTex } from "../sim/crafts";
import { lookupSpriteOrigin, setSpriteOrigin } from "./spriteOrigin";
import { ROAD_ART, setRoadImage, type RoadArtKind } from "./roadArt";
import { bakeHulkBreakVariants, breakApart } from "./hulkBreak";
import { DECOR_ART, decorImage, decorTexKey, setDecorImage, type DecorKind } from "./decorArt";
import { BRIDGE_ENDS, BRIDGE_CUTS } from "./bridgeEnds";
import { BUILDING_ART, type BuildingArtSpec } from "./buildingArt";
import { DECOR_TYPICAL_LEN } from "../worldgen/settlements";
import { SCALE } from "../worldgen/dims";
import type { RGB } from "../worldgen/theme";
import { UNIT_SPECS } from "../catalog/units";

const SRC = {
  enemyHeli: "sprites/units/enemy_heli.png",
  enemyHeliHulk: "sprites/units/enemy_heli_hulk.png",
  enemyTankParts: "sprites/units/enemy_tank_parts.png",
  enemyTankWreck: "sprites/units/enemy_tank_wreck_parts.png",
  enemyRotors: "sprites/units/enemy_rotors.png",
  enemyRotorsHulk: "sprites/units/enemy_rotors_hulk.png",
  enemyVehicles: "sprites/units/enemy_vehicles.png",
  enemyVehiclesHulk: "sprites/units/enemy_vehicles_hulk.png",
  enemyTroops: "sprites/units/enemy_troops.png",
  enemyTroopsHulk: "sprites/units/enemy_troops_hulk.png",
  enemyAirShip: "sprites/units/enemy_air_ship.png",
  enemyAirShipHulk: "sprites/units/enemy_air_ship_hulk.png",
  enemyMotoMg: "sprites/units/enemy_moto_mg.png",
  enemyMotoMgHulk: "sprites/units/enemy_moto_mg_hulk.png",
  enemyMotoHulk: "sprites/units/enemy_moto_hulk.png",
  fxHulkCrater: "sprites/fx/hulk_crater.png",
  buildingTowerGuns: "sprites/buildings/building_tower_guns.png",
  buildingTowerGunsHulk: "sprites/buildings/building_tower_guns_hulk.png",
  buildingRadarDish: "sprites/buildings/building_radar_dish.png",
  buildingRadarDishHulk: "sprites/buildings/building_radar_dish_hulk.png",
  debrisMech: "sprites/debris/mech.png",
  debrisStruct: "sprites/debris/struct.png",
  debrisOrganic: "sprites/debris/organic.png",
  debrisWheels: "sprites/debris/wheels.png",
  blasts: "sprites/fx/blasts.png",
} as const;

/**
 * Unit / building / gun parts that used to live in sparse sheets — one PNG per key.
 */
const UNIT_PART_ART: readonly { key: string; size: number; hulk?: boolean; alpha?: boolean }[] = [
  { key: "enemy_tanker", alpha: true, size: 70 },
  { key: "enemy_apc", alpha: true, size: 72 },
  { key: "enemy_apc_hulk", alpha: true, size: 72, hulk: true },
  { key: "enemy_destroyer", alpha: true, size: 188 },
  { key: "enemy_destroyer_hulk", alpha: true, size: 188, hulk: true },
  { key: "enemy_boat", size: 92 },
  { key: "enemy_boat_gun", size: 36 },
  { key: "building_tower_gun", size: 52 },
  { key: "enemy_lav_gun", size: 40 },
  { key: "enemy_sam_gun", size: 48 },
  { key: "enemy_ptboat_gun", size: 32 },
  { key: "enemy_battleship_gun", size: 52 },
  { key: "enemy_battleship_gun_aa", size: 44 },
  { key: "enemy_battleship_gun_sam", size: 48 },
  { key: "enemy_heli_gun", size: 36 },
  { key: "enemy_heli_heavy_gun", size: 48 },
  { key: "enemy_drone_rotor", size: 14 },
  { key: "enemy_boat_hulk", size: 88, hulk: true },
  { key: "enemy_boat_gun_hulk", size: 36, hulk: true },
  { key: "building_tower_gun_hulk", size: 52, hulk: true },
  { key: "enemy_lav_gun_hulk", size: 40, hulk: true },
  { key: "enemy_sam_gun_hulk", size: 48, hulk: true },
  { key: "enemy_ptboat_gun_hulk", size: 32, hulk: true },
  { key: "enemy_battleship_gun_hulk", size: 52, hulk: true },
  { key: "enemy_battleship_gun_aa_hulk", size: 44, hulk: true },
  { key: "enemy_battleship_gun_sam_hulk", size: 48, hulk: true },
  { key: "enemy_heli_gun_hulk", size: 36, hulk: true },
  { key: "enemy_heli_heavy_gun_hulk", size: 48, hulk: true },
];


/**
 * Shared ordnance projectile PNGs (nose-up, magenta key) under `public/sprites/shots/`.
 * Multiple weapons map onto these looks. Cannon tracers are baked at runtime.
 * Photon uses composite flare parts (`PHOTON_FLARE_ART`); the old orb is shelved.
 */
export const PLAYER_ORDNANCE_SHOT_ART: readonly {
  look: string;
  size: number;
  keyPreserve?: boolean;
}[] = [
  { look: "shot_rocket", size: 28 },
  { look: "shot_laser_guided", size: 36 },
  { look: "shot_guided", size: 34 },
  { look: "shot_missile", size: 26 },
  { look: "shot_torpedo", size: 38 },
  { look: "shot_aam", size: 30 },
  { look: "shot_mini_rocket", size: 22 },
  { look: "shot_long", size: 34 },
  { look: "shot_bomb", size: 44 },
  { look: "shot_winged_bomb", size: 40 },
  { look: "shot_canister", size: 32 },
  { look: "shot_artillery_shell", size: 28 },
];

/** Additive Photon lens-flare layers (black-keyed). Old `shot_photon` lives in `shots/_shelf/`. */
export const PHOTON_FLARE_ART: readonly { key: string; file: string; size: number }[] = [
  { key: "shot_photon_glow", file: "sprites/shots/photon_glow.png", size: 52 },
  { key: "shot_photon_stream_h", file: "sprites/shots/photon_stream_h.png", size: 64 },
  { key: "shot_photon_stream_diag", file: "sprites/shots/photon_stream_diag.png", size: 64 },
  { key: "shot_photon_core", file: "sprites/shots/photon_core.png", size: 30 },
];

/**
 * Shared player turret gun bodies (barrel-up, magenta key) under `public/sprites/guns/`.
 * Weapons map onto these via `PlayerWpnSpec.mount` in combat.ts — no swivel track art.
 */
export const PLAYER_GUN_MOUNT_ART: readonly { key: string; size: number; procedural?: boolean }[] = [
  { key: "gun_gatling", size: 52 },
  { key: "gun_dual_chain", size: 56 },
  { key: "gun_minigun", size: 40 },
  { key: "gun_cal_pod", size: 52 },
  { key: "gun_machine", size: 38 },
  { key: "gun_silenced_cannon", size: 52 },
  { key: "gun_artillery", size: 56 },
  { key: "gun_grenade_launcher", size: 58 },
  { key: "gun_railgun", size: 52 },
  { key: "gun_plasma", size: 50 },
  { key: "gun_tesla", size: 48 },
  { key: "gun_pilot", size: 28 },
];

/**
 * Selectable craft body/hulk/rotor source sheets (magenta).
 * `fit` is the logical long edge before craft scaling, independent of texture density.
 * `keyPreserve` keeps intentional purple/magenta craft paint: only flood-key the
 * background from the image border, and skip magenta spill desaturation.
 */
const CRAFT_ART: { key: string; file: string; fit: number; rotor?: boolean; keyPreserve?: boolean }[] = [
  { key: "craft_apache", file: "sprites/craft/apache.png", fit: 120 },
  { key: "craft_apache_hulk", file: "sprites/craft/apache-hulk.png", fit: 120 },
  { key: "craft_apache_rotor", file: "sprites/craft/apache-rotor.png", fit: 134, rotor: true },
  { key: "craft_apache_rotor_hulk", file: "sprites/craft/apache-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_littlebird", file: "sprites/craft/littlebird.png", fit: 62 },
  { key: "craft_littlebird_hulk", file: "sprites/craft/littlebird-hulk.png", fit: 62 },
  { key: "craft_littlebird_rotor", file: "sprites/craft/littlebird-rotor.png", fit: 130, rotor: true },
  { key: "craft_littlebird_rotor_hulk", file: "sprites/craft/littlebird-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_quad_drone", file: "sprites/craft/quad-drone.png", fit: 28 },
  { key: "craft_quad_drone_hulk", file: "sprites/craft/quad-drone-hulk.png", fit: 28 },
  { key: "craft_quad_drone_rotor", file: "sprites/craft/quad-drone-rotor.png", fit: 36, rotor: true },
  { key: "craft_quad_drone_rotor_hulk", file: "sprites/craft/quad-drone-rotor-hulk.png", fit: 20, rotor: true },
  { key: "craft_cobra", file: "sprites/craft/cobra.png", fit: 104 },
  { key: "craft_cobra_hulk", file: "sprites/craft/cobra-hulk.png", fit: 104 },
  { key: "craft_cobra_rotor", file: "sprites/craft/cobra-rotor.png", fit: 134, rotor: true },
  { key: "craft_cobra_rotor_hulk", file: "sprites/craft/cobra-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_viper", file: "sprites/craft/viper.png", fit: 104 },
  { key: "craft_viper_hulk", file: "sprites/craft/viper-hulk.png", fit: 104 },
  { key: "craft_viper_rotor", file: "sprites/craft/viper-rotor.png", fit: 134, rotor: true },
  { key: "craft_viper_rotor_hulk", file: "sprites/craft/viper-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_blackhawk", file: "sprites/craft/blackhawk.png", fit: 132 },
  { key: "craft_blackhawk_hulk", file: "sprites/craft/blackhawk-hulk.png", fit: 132 },
  { key: "craft_blackhawk_rotor", file: "sprites/craft/blackhawk-rotor.png", fit: 151, rotor: true },
  { key: "craft_blackhawk_rotor_hulk", file: "sprites/craft/blackhawk-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_chinook", file: "sprites/craft/chinook.png", fit: 155 },
  { key: "craft_chinook_hulk", file: "sprites/craft/chinook-hulk.png", fit: 155 },
  { key: "craft_chinook_rotor", file: "sprites/craft/chinook-rotor.png", fit: 168, rotor: true },
  { key: "craft_chinook_rotor_hulk", file: "sprites/craft/chinook-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_osprey", file: "sprites/craft/osprey.png", fit: 143 },
  { key: "craft_osprey_hulk", file: "sprites/craft/osprey-hulk.png", fit: 143 },
  { key: "craft_osprey_rotor", file: "sprites/craft/osprey-rotor.png", fit: 106, rotor: true },
  { key: "craft_osprey_rotor_hulk", file: "sprites/craft/osprey-rotor-hulk.png", fit: 70, rotor: true },
  { key: "craft_stealthhawk", file: "sprites/craft/stealthhawk.png", fit: 120 },
  { key: "craft_stealthhawk_hulk", file: "sprites/craft/stealthhawk-hulk.png", fit: 120 },
  { key: "craft_stealthhawk_rotor", file: "sprites/craft/stealthhawk-rotor.png", fit: 134, rotor: true },
  { key: "craft_stealthhawk_rotor_hulk", file: "sprites/craft/stealthhawk-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_cyberhawk", file: "sprites/craft/cyberhawk.png", fit: 120 },
  { key: "craft_cyberhawk_hulk", file: "sprites/craft/cyberhawk-hulk.png", fit: 120 },
  { key: "craft_cyberhawk_rotor", file: "sprites/craft/cyberhawk-rotor.png", fit: 130, rotor: true },
  { key: "craft_cyberhawk_rotor_hulk", file: "sprites/craft/cyberhawk-rotor-hulk.png", fit: 80, rotor: true },
  { key: "craft_prometheus", file: "sprites/craft/prometheus.png", fit: 120, keyPreserve: true },
  { key: "craft_prometheus_hulk", file: "sprites/craft/prometheus-hulk.png", fit: 120, keyPreserve: true },
  { key: "craft_lightning_ii", file: "sprites/craft/lightning-ii.png", fit: 142 },
  { key: "craft_lightning_ii_hulk", file: "sprites/craft/lightning-ii-hulk.png", fit: 142 },
  { key: "craft_gunship", file: "sprites/craft/gunship.png", fit: 324 },
  { key: "craft_gunship_hulk", file: "sprites/craft/gunship-hulk.png", fit: 324 },
  { key: "craft_warthog", file: "sprites/craft/warthog.png", fit: 142 },
  { key: "craft_warthog_hulk", file: "sprites/craft/warthog-hulk.png", fit: 142 },
  { key: "craft_airship", file: "sprites/craft/airship.png", fit: 380 },
  { key: "craft_airship_hulk", file: "sprites/craft/airship-hulk.png", fit: 380 },
  { key: "craft_biplane", file: "sprites/craft/biplane.png", fit: 72 },
  { key: "craft_biplane_hulk", file: "sprites/craft/biplane-hulk.png", fit: 72 },
  { key: "craft_skiff", file: "sprites/craft/skiff.png", fit: 64 },
  { key: "craft_skiff_hulk", file: "sprites/craft/skiff-hulk.png", fit: 64 },
  { key: "craft_raptor", file: "sprites/craft/raptor.png", fit: 88 },
  { key: "craft_raptor_hulk", file: "sprites/craft/raptor-hulk.png", fit: 88 },
  { key: "craft_reaper", file: "sprites/craft/reaper.png", fit: 150 },
  { key: "craft_reaper_hulk", file: "sprites/craft/reaper-hulk.png", fit: 150 },
  { key: "craft_hover_tank", file: "sprites/craft/hover-tank.png", fit: 92 },
  { key: "craft_hover_tank_hulk", file: "sprites/craft/hover-tank-hulk.png", fit: 92 },
  { key: "craft_hover_tank_turret", file: "sprites/craft/hover-tank-turret.png", fit: 84 },
  { key: "craft_hound", file: "sprites/craft/hound.png", fit: 72 },
  { key: "craft_humvee", file: "sprites/craft/humvee.png", fit: 84 },
  { key: "craft_humvee_hulk", file: "sprites/craft/humvee-hulk.png", fit: 84 },
  { key: "craft_humvee_turret", file: "sprites/craft/humvee-turret.png", fit: 25 },
  { key: "craft_wolf", file: "sprites/craft/wolf.png", fit: 76 },
  { key: "craft_wolf_hulk", file: "sprites/craft/wolf-hulk.png", fit: 76 },
  { key: "craft_wolf_turret", file: "sprites/craft/wolf-turret.png", fit: 23 },
  { key: "craft_vtol_dropship_v2", file: "sprites/craft/vtol-dropship-v2.png", fit: 178 },
  { key: "craft_vtol_dropship_v2_hulk", file: "sprites/craft/vtol-dropship-v2-hulk.png", fit: 178 },
];

export const BIOME_TILE_NAMES = ["water", "sand", "grass", "forest", "rock", "peak"] as const;
/** Logical frame scale for foliage relative to its catalog size. */
const DOODAD_LOGICAL_SCALE = 0.4;
export const DOODAD_ART: { key: string; size: number }[] = [
  { key: "tree", size: 42 },
  { key: "pine", size: 44 },
  { key: "palm", size: 46 },
  { key: "cactus", size: 36 },
  { key: "cactus2", size: 38 },
  { key: "bush", size: 30 },
  { key: "shrub", size: 28 },
  { key: "boulder", size: 40 },
  { key: "rock", size: 36 },
  { key: "reed", size: 30 },
  { key: "dead", size: 38 },
  { key: "snowrock", size: 34 },
];

/** Theme foliage baked from the green doodads by hue shift (hue °, saturation ×, value ×). */
const FOLIAGE_TINTS: { key: string; from: string; hue: number; sat: number; val: number }[] = [
  { key: "tree_amber", from: "tree", hue: 28, sat: 1.25, val: 1.05 },
  { key: "tree_red", from: "tree", hue: 8, sat: 1.3, val: 0.92 },
  { key: "tree_gold", from: "tree", hue: 46, sat: 1.2, val: 1.1 },
  { key: "bush_rust", from: "bush", hue: 20, sat: 1.2, val: 0.98 },
  { key: "tree_olive", from: "tree", hue: 64, sat: 0.75, val: 0.95 },
  { key: "bush_dry", from: "bush", hue: 50, sat: 0.7, val: 1.02 },
  { key: "tree_swamp", from: "tree", hue: 88, sat: 0.7, val: 0.72 },
  { key: "bush_swamp", from: "bush", hue: 80, sat: 0.65, val: 0.78 },
  { key: "tree_ash", from: "tree", hue: 60, sat: 0.15, val: 0.7 },
  { key: "tree_teal", from: "tree", hue: 176, sat: 1.2, val: 1.0 },
  { key: "tree_violet", from: "tree", hue: 280, sat: 1.2, val: 0.95 },
  { key: "tree_magenta", from: "palm", hue: 318, sat: 1.25, val: 1.05 },
  { key: "bush_magenta", from: "bush", hue: 312, sat: 1.25, val: 1.0 },
];

export const FX_KINDS = ["spark", "flame", "smoke", "muzzle", "exhaust", "dirt", "splash", "zap", "ember"] as const;
export type FxKind = (typeof FX_KINDS)[number];
/** Baked sheet key for an FX kind (ember bakes single particles, not a `fx_ember` sheet). */
export function fxSheetKey(kind: FxKind): string {
  return kind === "ember" ? "fx_ember_particle" : `fx_${kind}`;
}
export const FX_VARIANTS = 4;
/** Bake cell size per FX sheet (putFxSheet). */
export const FX_SHEET_SIZE: Record<FxKind, number> = {
  spark: 22,
  flame: 28,
  smoke: 48,
  muzzle: 34,
  exhaust: 72,
  dirt: 22,
  splash: 20,
  zap: 96,
  /** Source PNGs are single ember particles (`fx_ember_particle` + blurred `_soft` glow). */
  ember: 48,
};
/** Cells from src_blasts 2×2 grid → fx_blast_0..n-1. */
export const FX_BLAST_CELLS = 4;
/** Baked pixel span for scorch stamps. */
export const FX_BLAST_FIT = 88;

/** Soft cloud banks for chase-cam parallax (all craft; scale/alpha/scroll from cruise AGL). Black/white alpha masks. */
export const CLOUD_ART: readonly { key: string; file: string; size: number }[] = [
  { key: "fx_cloud_1", file: "sprites/clouds/cloud-1.png", size: 520 },
  { key: "fx_cloud_2", file: "sprites/clouds/cloud-2.png", size: 640 },
  { key: "fx_cloud_3", file: "sprites/clouds/cloud-3.png", size: 420 },
  { key: "fx_cloud_4", file: "sprites/clouds/cloud-4.png", size: 580 },
];

/** Distant mountain peaks for leave-theater sky (planes only). Magenta-keyed. */
export const MOUNTAIN_PEAK_ART: readonly { key: string; file: string; size: number }[] = [
  { key: "fx_mountain_peak_1", file: "sprites/clouds/mountain-peak-1.png", size: 480 },
  { key: "fx_mountain_peak_2", file: "sprites/clouds/mountain-peak-2.png", size: 520 },
  { key: "fx_mountain_peak_3", file: "sprites/clouds/mountain-peak-3.png", size: 460 },
];

export function preloadArt(scene: Phaser.Scene): void {
  scene.load.image("hud_hurt_static", "sprites/hud/hurt_static.png");
  scene.load.image("hud_hurt_pulse", "sprites/hud/hurt_pulse.png");
  scene.load.image("src_enemy_heli", SRC.enemyHeli);
  scene.load.image("src_enemy_heli_hulk", SRC.enemyHeliHulk);
  scene.load.image("src_enemy_tank_parts", SRC.enemyTankParts);
  scene.load.image("src_enemy_tank_wreck_parts", SRC.enemyTankWreck);
  scene.load.image("src_enemy_rotors", SRC.enemyRotors);
  scene.load.image("src_enemy_rotors_hulk", SRC.enemyRotorsHulk);
  scene.load.image("src_enemy_vehicles", SRC.enemyVehicles);
  scene.load.image("src_enemy_vehicles_hulk", SRC.enemyVehiclesHulk);
  scene.load.image("src_enemy_troops", SRC.enemyTroops);
  scene.load.image("src_enemy_troops_hulk", SRC.enemyTroopsHulk);
  scene.load.image("src_enemy_air_ship", SRC.enemyAirShip);
  scene.load.image("src_enemy_air_ship_hulk", SRC.enemyAirShipHulk);
  scene.load.image("src_enemy_moto_mg", SRC.enemyMotoMg);
  scene.load.image("src_enemy_moto_mg_hulk", SRC.enemyMotoMgHulk);
  scene.load.image("src_enemy_moto_hulk", SRC.enemyMotoHulk);
  scene.load.image("src_fx_hulk_crater", SRC.fxHulkCrater);
  scene.load.image("src_building_tower_guns", SRC.buildingTowerGuns);
  scene.load.image("src_building_tower_guns_hulk", SRC.buildingTowerGunsHulk);
  scene.load.image("src_building_radar_dish", SRC.buildingRadarDish);
  scene.load.image("src_building_radar_dish_hulk", SRC.buildingRadarDishHulk);
  scene.load.image("src_debris_mech", SRC.debrisMech);
  scene.load.image("src_debris_struct", SRC.debrisStruct);
  scene.load.image("src_debris_organic", SRC.debrisOrganic);
  scene.load.image("src_debris_wheels", SRC.debrisWheels);
  scene.load.image("src_blasts", SRC.blasts);
  for (const art of UNIT_PART_ART) {
    scene.load.image(`src_${art.key}`, `sprites/${art.key.startsWith("building_") ? "buildings" : "units"}/${art.key}.png`);
  }
  for (const art of CRAFT_ART) {
    scene.load.image(`src_${art.key}`, art.file);
  }
  for (const name of BIOME_TILE_NAMES) {
    scene.load.image(`src_biome_${name}`, `sprites/biome/${name}.png`);
  }
  for (const d of DOODAD_ART) {
    scene.load.image(`src_doodad_${d.key}`, `sprites/doodads/${d.key}.png`);
  }
  // Buildings + civilian boats (sheets load once), then terrain decor (stub when a file is missing).
  for (const [key, art] of Object.entries(BUILDING_ART)) {
    if (art.file) scene.load.image(`src_${key}`, art.file);
    if (art.hulk) scene.load.image(`src_${key}_hulk`, art.hulk);
    if (art.sheet) {
      scene.load.image(sheetKey(art.sheet.file), art.sheet.file);
      if (art.sheet.hulk) scene.load.image(sheetKey(art.sheet.hulk), art.sheet.hulk);
    }
  }
  for (const [kind, spec] of Object.entries(DECOR_ART)) if (spec.file) scene.load.image(`src_${decorTexKey(kind as DecorKind)}`, spec.file);
  for (const [kind, file] of Object.entries(ROAD_ART)) scene.load.image(`src_road_${kind}`, file);
  for (const kind of FX_KINDS) {
    scene.load.image(`src_fx_${kind}_0`, `sprites/fx/${kind}.png`);
    for (let i = 1; i < FX_VARIANTS; i++) {
      scene.load.image(`src_fx_${kind}_${i}`, `sprites/fx/${kind}-${i}.png`);
    }
  }
  scene.load.image("src_fx_tesla_glow", "sprites/fx/tesla-glow.png");
  for (const art of CLOUD_ART) {
    scene.load.image(`src_${art.key}`, art.file);
  }
  for (const art of MOUNTAIN_PEAK_ART) {
    scene.load.image(`src_${art.key}`, art.file);
  }
  for (const art of PLAYER_ORDNANCE_SHOT_ART) {
    scene.load.image(`src_${art.look}`, `sprites/shots/${art.look}.png`);
  }
  for (const art of PHOTON_FLARE_ART) {
    scene.load.image(`src_${art.key}`, art.file);
  }
  for (const art of PLAYER_GUN_MOUNT_ART) {
    if (art.procedural) continue;
    scene.load.image(`src_${art.key}`, `sprites/guns/${art.key}.png`);
  }
}

export type HudWirePoint = { u: number; v: number };

export type HeliHudWireBake = {
  w: number;
  h: number;
  pivot: { x: number; y: number };
  srcW: number;
  srcH: number;
  cropX: number;
  cropY: number;
  /** Screen px per crop px — the wire is baked at this scale and drawn 1:1. */
  scale: number;
  /** Shadow texture is padded (offset + blur room), so it has its own origin. */
  shadowPivot: { x: number; y: number };
};

/** HUD wire never bakes / draws larger than this multiple of the craft sprite. */
const HUD_WIRE_MAX_SCALE = 2;

/** Map a full craft-body UV into cropped HUD wireframe UV space. */
export function heliHudWireUv(bake: HeliHudWireBake, u: number, v: number): { u: number; v: number } {
  return {
    u: (u * bake.srcW - bake.cropX) / bake.w,
    v: (v * bake.srcH - bake.cropY) / bake.h,
  };
}

/** Sobel edge points from a sprite alpha channel, in normalized UV space. */
export function extractHeliHudWireframe(tex: Phaser.Textures.Texture, step = 2): HudWirePoint[] {
  const src = logicalCanvas(tex);
  const w = src.width;
  const h = src.height;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src as CanvasImageSource, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return data[(y * w + x) * 4 + 3]!;
  };
  const pts: HudWirePoint[] = [];
  for (let y = 1; y < h - 1; y += step) {
    for (let x = 1; x < w - 1; x += step) {
      const a = at(x, y);
      if (a < 48) continue;
      const gx =
        -at(x - 1, y - 1) -
        2 * at(x - 1, y) -
        at(x - 1, y + 1) +
        at(x + 1, y - 1) +
        2 * at(x + 1, y) +
        at(x + 1, y + 1);
      const gy =
        -at(x - 1, y - 1) -
        2 * at(x, y - 1) -
        at(x + 1, y - 1) +
        at(x - 1, y + 1) +
        2 * at(x, y + 1) +
        at(x + 1, y + 1);
      if (Math.hypot(gx, gy) > 80) pts.push({ u: x / w, v: y / h });
    }
  }
  return pts;
}

/** 3×3 Sobel gradient magnitude of a scalar field (edge-clamped). */
function sobelMag(f: Float32Array, w: number, h: number, x: number, y: number): number {
  const at = (px: number, py: number) => f[clampN(py, 0, h - 1) * w + clampN(px, 0, w - 1)]!;
  const gx =
    -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) +
    at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
  const gy =
    -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) +
    at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
  return Math.hypot(gx, gy);
}

function clampN(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Transparent margin (body px) around the sprite so the crop can extend past trimmed edges. */
const HUD_WIRE_SRC_MARGIN = 8;

/**
 * White-on-transparent wireframe at `scale` × crop: silhouette from the local alpha range
 * (full-strength even on thin, faint tips), overlaid with softer interior detail edges
 * (luminance Sobel inside the hull, contrast normalized per craft so faint panel lines survive).
 * `cropX/Y` may be negative — the sprite sits on a transparent margin.
 */
function bakeHudWireCanvas(
  src: HTMLCanvasElement | HTMLImageElement,
  cropX: number,
  cropY: number,
  cw: number,
  ch: number,
  scale: number
): HTMLCanvasElement {
  const m = HUD_WIRE_SRC_MARGIN;
  const padded = document.createElement("canvas");
  padded.width = src.width + m * 2;
  padded.height = src.height + m * 2;
  padded.getContext("2d")!.drawImage(src, m, m);
  const tw = Math.max(1, Math.round(cw * scale));
  const th = Math.max(1, Math.round(ch * scale));
  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(padded, cropX + m, cropY + m, cw, ch, 0, 0, tw, th);
  const img = g.getImageData(0, 0, tw, th);
  const px = img.data;
  const n = tw * th;
  const alpha = new Float32Array(n);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = px[i * 4 + 3]! / 255;
    alpha[i] = a;
    lum[i] = (a * (0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!)) / 255;
  }
  // Interior = solid hull pulled back ~2px from the silhouette, so detail never doubles the outline.
  const inset = Math.max(2, Math.round(2 * scale));
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < tw && y < th && alpha[y * tw + x]! >= 0.9;
  const outline = new Float32Array(n);
  const detail = new Float32Array(n);
  const samples: number[] = [];
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const i = y * tw + x;
      // 3×3 alpha range relative to the local peak: 1 on any silhouette edge, however faint.
      let lo = 1;
      let hi = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = clampN(y + dy, 0, th - 1) * tw;
        for (let dx = -1; dx <= 1; dx++) {
          const a = alpha[yy + clampN(x + dx, 0, tw - 1)]!;
          if (a < lo) lo = a;
          if (a > hi) hi = a;
        }
      }
      outline[i] = hi < 0.1 ? 0 : clampN(((hi - lo) / hi - 0.3) * 1.6, 0, 1);
      if (
        solid(x, y) &&
        solid(x - inset, y) &&
        solid(x + inset, y) &&
        solid(x, y - inset) &&
        solid(x, y + inset)
      ) {
        const m = sobelMag(lum, tw, th, x, y);
        detail[i] = m;
        if (m > 0.01) samples.push(m);
      }
    }
  }
  samples.sort((a, b) => a - b);
  const norm = samples.length ? Math.max(0.02, samples[Math.floor(samples.length * 0.92)]!) : 1;
  for (let i = 0; i < n; i++) {
    const t = clampN(detail[i]! / norm, 0, 1);
    // Noise floor, then lift faint lines so interior structure survives.
    const d = t <= 0.14 ? 0 : Math.pow((t - 0.14) / 0.86, 0.75);
    const a = Math.max(outline[i]!, d * 0.55);
    px[i * 4] = 255;
    px[i * 4 + 1] = 255;
    px[i * 4 + 2] = 255;
    px[i * 4 + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

/** Dark drop shadow of the finished wire, padded so its offset + blur never crop. */
function bakeHudWireShadowCanvas(
  wire: HTMLCanvasElement,
  scale: number
): { canvas: HTMLCanvasElement; pad: number } {
  const offX = 2 * scale;
  const offY = 3 * scale;
  const blur = 2.6 * scale;
  const pad = Math.ceil(Math.max(offX, offY) + blur * 3);
  const canvas = document.createElement("canvas");
  canvas.width = wire.width + pad * 2;
  canvas.height = wire.height + pad * 2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(wire, pad + offX, pad + offY);
  ctx.filter = "none";
  ctx.drawImage(wire, pad + offX, pad + offY);
  const pix = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = pix.data;
  for (let p = 0; p < d.length; p += 4) {
    const a = d[p + 3]!;
    if (a < 6) continue;
    d[p] = 10;
    d[p + 1] = 8;
    d[p + 2] = 5;
    d[p + 3] = Math.min(150, Math.round(a * 0.7));
  }
  ctx.putImageData(pix, 0, 0);
  return { canvas, pad };
}

/**
 * Bake the HUD wireframe (+ shadow) from the player craft body sprite, directly at the scale
 * that fits `fitBox` (capped at HUD_WIRE_MAX_SCALE) — drawn 1:1, never stretched.
 */
export function bakeHeliHudWireTexture(
  scene: Phaser.Scene,
  fitBox: { w: number; h: number },
  bodyKey = craftOf().body,
  outKey = "hud_wire",
  shadowKey = "hud_wire_sh"
): HeliHudWireBake | null {
  if (!scene.textures.exists(bodyKey)) return null;
  const tex = scene.textures.get(bodyKey);
  const src = logicalCanvas(tex);
  const w = src.width;
  const h = src.height;
  const points = extractHeliHudWireframe(tex, 2);
  if (!points.length) return null;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (const p of points) {
    const px = p.u * w;
    const py = p.v * h;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  // Trimmed sprites touch their texture edge — let the crop run into the transparent margin
  // so tips / nose / tail keep an outline.
  const pad = 6;
  const lim = HUD_WIRE_SRC_MARGIN;
  minX = Math.max(-lim, Math.floor(minX - pad));
  minY = Math.max(-lim, Math.floor(minY - pad));
  maxX = Math.min(w + lim, Math.ceil(maxX + pad));
  maxY = Math.min(h + lim, Math.ceil(maxY + pad));
  const cw = Math.max(1, maxX - minX);
  const ch = Math.max(1, maxY - minY);

  const scale = Math.min(HUD_WIRE_MAX_SCALE, fitBox.w / cw, fitBox.h / ch);
  const wire = bakeHudWireCanvas(src, minX, minY, cw, ch, scale);
  const shadow = bakeHudWireShadowCanvas(wire, scale);
  if (scene.textures.exists(outKey)) scene.textures.remove(outKey);
  scene.textures.addCanvas(outKey, wire);
  registerArt(outKey, "generated");
  if (scene.textures.exists(shadowKey)) scene.textures.remove(shadowKey);
  scene.textures.addCanvas(shadowKey, shadow.canvas);
  registerArt(shadowKey, "generated");

  const bodyPivot = spritePivot(bodyKey);
  const pivotX = Math.max(0, Math.min(1, (bodyPivot.x * w - minX) / cw));
  const pivotY = Math.max(0, Math.min(1, (bodyPivot.y * h - minY) / ch));
  return {
    w: cw,
    h: ch,
    pivot: { x: pivotX, y: pivotY },
    srcW: w,
    srcH: h,
    cropX: minX,
    cropY: minY,
    scale,
    shadowPivot: {
      x: (pivotX * wire.width + shadow.pad) / shadow.canvas.width,
      y: (pivotY * wire.height + shadow.pad) / shadow.canvas.height,
    },
  };
}

export function spritePivot(key: string): { x: number; y: number } {
  const k = key.replace(CAMO_SUFFIX, "");
  const craft = craftPivot(k);
  if (craft) return craft;
  return lookupSpriteOrigin(k) ?? DEFAULT_ORIGIN;
}

const DEFAULT_ORIGIN = { x: 0.5, y: 0.5 };

/** How a catalog texture was produced. */
export type ArtSource = "image" | "generated";

/**
 * Sprite-rig catalog rules (keep these when adding textures):
 *
 * 1. Call `registerArt(key, source)` for every gameplay sprite that should appear
 *    in the sprite rig. `source` is `"image"` (from a loaded PNG / sheet bake) or
 *    `"generated"` (drawn or synthesized in engine).
 * 2. Do **not** register UI (Text, menus, buttons, rig chrome). Leave those as
 *    Phaser UUID canvases — the catalog omits UUIDs.
 * 3. Do **not** register menu-only chrome (menu backdrops, mission preview thumbs)
 *    or authoring intermediates (`src_*` load sheets, relief `brush_*`).
 * 4. Derived keys:
 *    - **Art variants (catalog):** alternate appearances of the subject —
 *      `{rotor}_spin`, `{base}__{camo}`, `{gun}_muzzle_glow`. Standalone generated art like `fx_shadow`
 *      counts as its own sprite, not a utility map.
 *    - **Utility maps (hidden):** runtime effect/mode buffers — `{base}_sh0..3`,
 *      `{base}_heat`, `{base}_sink`, and `hud_wire_sh`. Still bake them for gameplay;
 *      `isCatalogArt` filters them out.
 *
 * Membership = `registerArt` ∧ ¬UUID ∧ ¬`isUtilityDerived`.
 */
const ART_SOURCE = new Map<string, ArtSource>();

export function registerArt(key: string, source: ArtSource): void {
  if (!key) return;
  ART_SOURCE.set(key, source);
}

export function artSourceOf(key: string): ArtSource | undefined {
  return ART_SOURCE.get(key);
}

/**
 * Runtime utility maps — not alternate appearances of the subject.
 * Art variants (`_spin`, `__camo`) and standalone art (`fx_shadow`) stay in the catalog.
 */
const UTILITY_DERIVED = /_sh[0-3]$|_heat$|_sink$/;

export function isUtilityDerived(key: string): boolean {
  return UTILITY_DERIVED.test(key) || key === "hud_wire_sh";
}

export function isCatalogArt(key: string): boolean {
  return ART_SOURCE.has(key) && !isUtilityDerived(key);
}

const UUID_TEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidTexture(key: string): boolean {
  return UUID_TEX.test(key);
}

export function nameTexture(textures: Phaser.Textures.TextureManager, currentKey: string, newKey: string): void {
  if (!currentKey || currentKey === newKey || !textures.exists(currentKey)) return;
  if (textures.exists(newKey) && newKey !== currentKey) textures.remove(newKey);
  textures.renameTexture(currentKey, newKey);
  const src = ART_SOURCE.get(currentKey);
  if (src) {
    ART_SOURCE.delete(currentKey);
    ART_SOURCE.set(newKey, src);
  }
}

export function nameGameTexture(scene: Phaser.Scene, obj: { texture?: Phaser.Textures.Texture; name?: string }, key: string): void {
  const cur = obj.texture?.key;
  if (!cur) return;
  nameTexture(scene.textures, cur, key);
  if ("name" in obj) obj.name = key;
}

/** Rename leftover Phaser UUID canvas/dynamic textures from named game objects. */
export function nameGeneratedTextures(scene: Phaser.Scene): void {
  const used = new Set<string>();
  const visit = (child: Phaser.GameObjects.GameObject): void => {
    const any = child as Phaser.GameObjects.GameObject & { texture?: Phaser.Textures.Texture };
    const cur = any.texture?.key;
    if (cur && isUuidTexture(cur) && !used.has(cur)) {
      used.add(cur);
      const base = (any.name && !isUuidTexture(any.name) ? any.name : fallbackGenName(any)).replace(/\s+/g, "_");
      let key = base;
      let n = 2;
      while (scene.textures.exists(key) && scene.textures.get(key) !== any.texture) {
        key = `${base}_${n++}`;
      }
      nameTexture(scene.textures, cur, key);
    }
    const nest = (child as Phaser.GameObjects.Container).list;
    if (Array.isArray(nest)) for (const ch of nest) visit(ch);
  };
  for (const child of scene.children.list) visit(child);
  const tex = scene.textures as Phaser.Textures.TextureManager & { getTextureKeys?: () => string[] };
  const raw = tex.getTextureKeys ? tex.getTextureKeys() : Object.keys(tex.list);
  let n = 1;
  for (const k of raw) {
    if (!isUuidTexture(k) || k.startsWith("__") || !scene.textures.exists(k)) continue;
    let key = `gen_canvas_${n++}`;
    while (scene.textures.exists(key)) key = `gen_canvas_${n++}`;
    nameTexture(scene.textures, k, key);
  }
}

function fallbackGenName(obj: Phaser.GameObjects.GameObject): string {
  const t = obj.type.replace(/\s+/g, "").toLowerCase();
  if (t === "text") return "hud_text";
  if (t === "rendertexture") return "wreck_layer";
  if (t === "dynamictexture") return "dynamic_tex";
  return `gen_${t}`;
}

export function spriteUvPos(
  spr: { x: number; y: number; rotation: number; displayWidth: number; displayHeight: number; originX: number; originY: number },
  uvx: number,
  uvy: number
): { x: number; y: number } {
  const lx = (uvx - spr.originX) * spr.displayWidth;
  const ly = (uvy - spr.originY) * spr.displayHeight;
  const c = Math.cos(spr.rotation);
  const s = Math.sin(spr.rotation);
  return { x: spr.x + lx * c - ly * s, y: spr.y + lx * s + ly * c };
}

export function prepareArt(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists("hud_hurt_static")) registerArt("hud_hurt_static", "image");
  if (textures.exists("hud_hurt_pulse")) registerArt("hud_hurt_pulse", "image");
  putSprite(textures, "enemy_heli", keyImage(src(textures, "src_enemy_heli"), "magenta"), 104);
  if (textures.exists("src_enemy_heli_hulk")) {
    const enemyHulkSrc = keyImage(src(textures, "src_enemy_heli_hulk"), "magenta");
    put(
      textures,
      "enemy_heli_hulk",
      darkenWreck(fit(enemyHulkSrc, 104))
    );
  } else {
    const hc = document.createElement("canvas");
    const enemy = logicalCanvas(textures.get("enemy_heli"));
    hc.width = enemy.width;
    hc.height = enemy.height;
    hc.getContext("2d", { willReadFrequently: true })!.drawImage(enemy, 0, 0);
    put(textures, "enemy_heli_hulk", darkenWreck(hc));
  }
  const rotors = splitRotorSheet(keyPixels(src(textures, "src_enemy_rotors"), "magenta"));
  // Hub-centered square (axis at canvas middle) — required for spin-blur registration.
  // Sheet cell 0 unused (Apache rotor is CRAFT_ART); cell 1 = enemy heli.
  const enemyRotor = putSprite(textures, "enemy_heli_rotor", squareCenter(rotors[1]!), 135);
  put(textures, "enemy_heli_rotor_spin", radialStampBlur(enemyRotor, spritePivot("enemy_heli_rotor")), "generated", textures.getFrame("enemy_heli_rotor"));

  // Selectable craft bodies / custom rotors.
  for (const art of CRAFT_ART) {
    const srcKey = `src_${art.key}`;
    if (!textures.exists(srcKey)) continue;
    const keyed = keyImage(src(textures, srcKey), art.keyPreserve ? "edge" : "magenta");
    if (art.rotor) {
      if (art.key.endsWith("_hulk")) {
        put(textures, art.key, fit(stripBakedDropShadow(squareCenter(keyed)), art.fit));
      } else {
        const rotor = putSprite(textures, art.key, squareCenter(keyed), art.fit);
        put(textures, `${art.key}_spin`, radialStampBlur(rotor, spritePivot(art.key)), "generated", textures.getFrame(art.key));
      }
    } else if (art.key.endsWith("_hulk")) {
      put(textures, art.key, darkenWreck(fit(keyed, art.fit)));
    } else {
      putSprite(textures, art.key, keyed, art.fit);
    }
  }
  // Craft-specific turret overlays (barrel-up) get the same tip glow bake as shared gun mounts.
  if (textures.exists("craft_hover_tank_turret")) {
    const gun = logicalCanvas(textures.get("craft_hover_tank_turret"));
    put(
      textures,
      "craft_hover_tank_turret_muzzle_glow",
      bakeMuzzleGlow(gun, muzzleGlowPalette("gun_railgun")),
      "generated"
    );
  }

  const parts = sliceGrid(keyImage(src(textures, "src_enemy_tank_parts"), "magenta"), 2, 1);
  putSprite(textures, "enemy_tank", parts[0]!, 72);
  putSprite(textures, "enemy_tank_gun", parts[1]!, 56);
  // Pixel-derived pivot stays on the original sampling grid.
  setSpriteOrigin("enemy_tank_gun", cupolaOrigin(fit(parts[1]!, 56)));
  const wreck = sliceGrid(keyImage(src(textures, "src_enemy_tank_wreck_parts"), "magenta"), 2, 1);
  put(textures, "enemy_tank_hulk", darkenWreck(fit(wreck[0]!, 70)));
  const hulkTurret = darkenWreck(fit(wreck[1]!, 56));
  put(textures, "enemy_tank_gun_hulk", hulkTurret);
  setSpriteOrigin("enemy_tank_gun_hulk", cupolaOrigin(hulkTurret));

  bakeBuildings(textures);
  if (textures.exists("src_fx_hulk_crater")) put(textures, "fx_hulk_crater", darkenWreck(fit(keyPixels(src(textures, "src_fx_hulk_crater"), "magenta"), 48)));

  for (const art of UNIT_PART_ART) {
    const srcKey = `src_${art.key}`;
    if (!textures.exists(srcKey)) continue;
    const source = src(textures, srcKey);
    const img = art.alpha ? copyToCanvas(source, source.width, source.height) : keyImage(source, "magenta");
    if (art.hulk) put(textures, art.key, darkenWreck(fit(img, art.size)));
    else putSprite(textures, art.key, img, art.size);
  }
  if (textures.exists("src_building_radar_dish")) {
    putSprite(textures, "building_radar_disk", clipRadarDish(keyPixels(src(textures, "src_building_radar_dish"), "magenta")), 160);
  }
  putGrid(textures, "src_enemy_vehicles", 3, 2, [
    ["enemy_pickup", 58],
    ["enemy_truck", 68],
    ["", 0],
    ["enemy_lav", 56],
    ["enemy_sam", 68],
    ["enemy_ptboat", 50],
  ]);
  putGrid(textures, "src_enemy_moto_mg", 2, 1, [
    ["enemy_motorcycle", 46],
    ["enemy_troop_mounted_mg", 36],
  ]);
  putGrid(textures, "src_building_tower_guns", 2, 1, [
    ["building_tower_aa", 48],
    ["building_tower_sam", 48],
  ]);
  putGrid(textures, "src_enemy_troops", 3, 2, [
    ["enemy_troop_rpg", 26],
    ["enemy_troop_gunner", 26],
    ["enemy_troop_stinger", 26],
    // Unarmed: no gun barrel in the crop, so a smaller fit keeps their bodies the same size as armed troops.
    ["enemy_troop_mechanic", 18],
    ["enemy_troop_officer", 19],
    ["enemy_troop_soldier", 26],
  ]);
  putGrid(textures, "src_enemy_air_ship", 2, 2, [
    ["enemy_drone", 20],
    ["enemy_heli_small", 62],
    ["enemy_heli_heavy", 128],
    ["enemy_battleship", 280],
  ]);
  grayShiftTexture(textures, "enemy_battleship");
  for (const key of [
    "enemy_battleship_gun",
    "enemy_battleship_gun_aa",
    "enemy_battleship_gun_sam",
  ] as const) {
    grayShiftTexture(textures, key);
  }
  if (textures.exists("src_building_radar_dish_hulk")) {
    put(textures, "building_radar_disk_hulk", darkenWreck(fit(clipRadarDish(keyPixels(src(textures, "src_building_radar_dish_hulk"), "magenta")), 150)));
  }
  putHulkGrid(textures, "src_enemy_vehicles_hulk", 3, 2, [
    ["enemy_pickup_hulk", 58],
    ["enemy_truck_hulk", 68],
    ["enemy_tanker_hulk", 70],
    ["enemy_lav_hulk", 56],
    ["enemy_sam_hulk", 68],
    ["enemy_ptboat_hulk", 50],
  ]);
  for (const key of ["enemy_boat_hulk", "enemy_ptboat_hulk"] as const) {
    if (!textures.exists(key)) continue;
    const img = logicalCanvas(textures.get(key));
    put(textures, `${key}_sink`, submergeTint(img), "generated");
  }
  putHulkGrid(textures, "src_enemy_moto_mg_hulk", 2, 1, [
    ["_moto", 46],
    ["enemy_troop_mounted_mg_hulk", 36],
  ]);
  if (textures.exists("src_enemy_moto_hulk")) {
    put(
      textures,
      "enemy_motorcycle_hulk",
      darkenWreck(fit(keyImage(src(textures, "src_enemy_moto_hulk"), "magenta"), 52))
    );
  }
  putHulkGrid(textures, "src_enemy_air_ship_hulk", 2, 2, [
    ["enemy_drone_hulk", 20],
    ["enemy_heli_small_hulk", 62],
    ["enemy_heli_heavy_hulk", 128],
    ["enemy_battleship_hulk", 280],
  ]);
  grayShiftTexture(textures, "enemy_battleship_hulk");
  for (const key of [
    "enemy_battleship_gun_hulk",
    "enemy_battleship_gun_aa_hulk",
    "enemy_battleship_gun_sam_hulk",
  ] as const) {
    grayShiftTexture(textures, key);
  }
  putHulkGrid(textures, "src_enemy_troops_hulk", 3, 2, [
    ["enemy_troop_rpg_hulk", 28],
    ["enemy_troop_gunner_hulk", 28],
    ["enemy_troop_stinger_hulk", 28],
    ["enemy_troop_mechanic_hulk", 28],
    ["enemy_troop_officer_hulk", 28],
    ["enemy_troop_soldier_hulk", 28],
  ]);
  putHulkGrid(textures, "src_building_tower_guns_hulk", 2, 1, [
    ["building_tower_aa_hulk", 48],
    ["building_tower_sam_hulk", 48],
  ]);
  const rotorHulks = splitRotorSheet(keyPixels(src(textures, "src_enemy_rotors_hulk"), "magenta"));
  // ~60% of live rotor bake size (enemy 108 → 65). Apache rotor hulk is CRAFT_ART.
  put(textures, "enemy_heli_rotor_hulk", fit(stripBakedDropShadow(squareCenter(rotorHulks[1]!)), 65));
  if (textures.exists("enemy_drone_rotor")) {
    const rotor = logicalCanvas(textures.get("enemy_drone_rotor"));
    put(textures, "enemy_drone_rotor_hulk", darkenWreck(fit(rotor, 14)));
  }

  for (const d of DOODAD_ART) {
    const srcKey = `src_doodad_${d.key}`;
    if (!textures.exists(srcKey)) continue;
    putSprite(textures, `doodad_${d.key}`, keyDoodad(src(textures, srcKey)), d.size * DOODAD_LOGICAL_SCALE);
  }
  for (const f of FOLIAGE_TINTS) {
    const from = `doodad_${f.from}`;
    if (!textures.exists(from)) continue;
    const img = textures.get(from).getSourceImage() as HTMLCanvasElement;
    put(textures, `doodad_${f.key}`, shiftFoliageHue(copyCanvas(img), f.hue, f.sat, f.val), "generated", textures.getFrame(from));
  }


  putDebrisSheet(textures, "src_debris_mech", "mech");
  putDebrisSheet(textures, "src_debris_struct", "struct");
  putDebrisSheet(textures, "src_debris_organic", "organic");
  putWheelDebrisSheet(textures);

  for (const art of PLAYER_ORDNANCE_SHOT_ART) {
    const srcKey = `src_${art.look}`;
    if (!textures.exists(srcKey)) continue;
    const keyed = art.keyPreserve
      ? trim(softenKeyedEnergyMatte(keyPixels(src(textures, srcKey), "edge")))
      : keyImage(src(textures, srcKey), "magenta");
    putSprite(textures, art.look, rotateCw90(keyed), art.size);
  }
  putPhotonFlare(textures);

  for (const art of PLAYER_GUN_MOUNT_ART) {
    if (art.procedural) continue;
    const srcKey = `src_${art.key}`;
    if (!textures.exists(srcKey)) continue;
    // Gun mounts are authored barrel-up — no rotate.
    putSprite(textures, art.key, keyImage(src(textures, srcKey), "magenta"), art.size);
    const gun = logicalCanvas(textures.get(art.key));
    put(
      textures,
      `${art.key}_muzzle_glow`,
      bakeMuzzleGlow(gun, muzzleGlowPalette(art.key)),
      "generated"
    );
  }

  const blastSrc = src(textures, "src_blasts");
  const blasts = sliceGrid(matteMagenta(copyToCanvas(blastSrc, blastSrc.width, blastSrc.height)), 2, 2);
  blasts.forEach((c, i) => {
    const blast = fit(c, FX_BLAST_FIT);
    put(textures, `fx_blast_${i}`, blast);
    put(textures, `fx_blast_${i}_heat`, bakeThermalHeatFromDarkness(blast), "generated");
  });

  for (const kind of FX_KINDS) {
    putFxSheet(textures, kind, FX_SHEET_SIZE[kind], kind === "dirt");
  }
  putTeslaGlow(textures);

  for (const art of CLOUD_ART) {
    const srcKey = `src_${art.key}`;
    if (!textures.exists(srcKey)) continue;
    // Pink → transparent, white luminance → alpha (same idea as smoke's black knockout).
    put(textures, art.key, fit(bakeCloudArt(src(textures, srcKey)), art.size));
  }

  for (const art of MOUNTAIN_PEAK_ART) {
    const srcKey = `src_${art.key}`;
    if (!textures.exists(srcKey)) continue;
    put(textures, art.key, fit(bakeMountainPeakArt(src(textures, srcKey)), art.size));
  }

  const shadowSrc = [
    "enemy_apc",
    "enemy_destroyer",
    "enemy_heli",
    "enemy_heli_hulk",
    ...CRAFT_ART.map((a) => a.key),
    ...PLAYER_ORDNANCE_SHOT_ART.map((a) => a.look),
    ...PLAYER_GUN_MOUNT_ART.map((a) => a.key),
    "enemy_tank",
    "enemy_tank_gun",
    "enemy_tank_gun_hulk",
    "enemy_tank_hulk",
    "enemy_boat",
    "enemy_troop_soldier",
    "enemy_pickup",
    "enemy_motorcycle",
    "enemy_troop_mounted_mg",
    "enemy_truck",
    "enemy_tanker",
    "enemy_lav",
    "enemy_sam",
    "enemy_ptboat",
    "enemy_battleship",
    "enemy_troop_rpg",
    "enemy_troop_gunner",
    "enemy_troop_stinger",
    "enemy_troop_mechanic",
    "enemy_troop_officer",
    "enemy_drone",
    "enemy_heli_small",
    "enemy_heli_heavy",
    "building_tower_gun",
    "enemy_boat_gun",
    "building_radar_disk",
    "enemy_lav_gun",
    "enemy_sam_gun",
    "enemy_battleship_gun",
    "enemy_battleship_gun_aa",
    "enemy_battleship_gun_sam",
    "enemy_heli_heavy_gun",
    "enemy_ptboat_gun",
    "enemy_heli_gun",
    "building_tower_aa",
    "building_tower_sam",
    "enemy_drone_rotor",
    "fx_debris_metal",
    ...["mech", "struct", "organic"].flatMap((cat) =>
      Array.from({ length: 12 }, (_, i) => `fx_debris_${cat}_${i}`)
    ),
    ...Array.from({ length: 4 }, (_, i) => `fx_debris_wheel_${i}`),
  ];
  for (const key of shadowSrc) {
    if (textures.exists(key)) bakeShadows(textures, key);
  }
  // Craft turret hulks (socket `gunHulk`): darkened copy of the live turret unless authored art exists.
  for (const c of allCrafts()) {
    for (const sock of c.sockets) {
      const live = socketGunTex(sock);
      if (!sock.gunHulk || textures.exists(sock.gunHulk) || !live || !textures.exists(live)) continue;
      const img = logicalCanvas(textures.get(live));
      const copy = document.createElement("canvas");
      copy.width = img.width;
      copy.height = img.height;
      copy.getContext("2d")!.drawImage(img, 0, 0);
      put(textures, sock.gunHulk, darkenWreck(copy), "generated");
    }
  }
  // Terrain decor: the terrain paints from `decorImage`; the texture is a sprite-rig preview at typical world size.
  for (const kind of Object.keys(DECOR_ART) as DecorKind[]) {
    const srcKey = `src_${decorTexKey(kind)}`;
    if (textures.exists(srcKey)) setDecorImage(kind, src(textures, srcKey));
    const img = decorImage(kind) as HTMLImageElement;
    put(textures, decorTexKey(kind), fit(copyToCanvas(img, img.width, img.height), DECOR_TYPICAL_LEN[kind] * SCALE), textures.exists(srcKey) ? "image" : "generated");
  }
  bakeBridgeEnds(textures);
  // Broken-apart wreck variants (needs the structure hulks above); listed in the sprite rig.
  for (const key of bakeHulkBreakVariants(textures)) registerArt(key, "generated");
  for (const kind of Object.keys(ROAD_ART) as RoadArtKind[]) {
    if (textures.exists(`src_road_${kind}`)) setRoadImage(kind, src(textures, `src_road_${kind}`));
  }
  // Sunk-debris art: every hulk + debris piece gets the boat-hulk `_sink` look up front (no first-sink hitch).
  for (const key of textures.getTextureKeys()) {
    if (!(key.endsWith("_hulk") || key.startsWith("fx_debris_"))) continue;
    if (CAMO_SUFFIX.test(key) || isUtilityDerived(key)) continue;
    ensureSinkTexture(textures, key);
  }
  // Wreck / pop-hulk atlases (guns, rotors, hulls) — needed for in-flight debris shadows.
  for (const key of textures.getTextureKeys()) {
    if (!key.endsWith("_hulk")) continue;
    if (CAMO_SUFFIX.test(key)) continue;
    if (textures.exists(`${key}_sh0`)) continue;
    bakeShadows(textures, key);
  }
}

export function extractBiomeTiles(textures: Phaser.Textures.TextureManager): (ImageData | null)[] {
  const byName: Record<string, ImageData | null> = {};
  for (const name of BIOME_TILE_NAMES) {
    const key = `src_biome_${name}`;
    if (!textures.exists(key)) {
      byName[name] = null;
      continue;
    }
    const img = src(textures, key);
    const size = 320;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, size, size);
    byName[name] = g.getImageData(0, 0, size, size);
  }
  return [
    byName.water ?? null,
    byName.water ?? null,
    byName.sand ?? null,
    byName.grass ?? null,
    byName.forest ?? null,
    byName.rock ?? null,
    byName.peak ?? null,
  ];
}

export function shadowKey(base: string, z: number): string {
  const lvl = z < 22 ? 0 : z < 52 ? 1 : z < 88 ? 2 : 3;
  const bare = base.replace(CAMO_SUFFIX, "");
  return `${bare}_sh${lvl}`;
}

export function shadowAlpha(z: number): number {
  const a = 0.52 - z * 0.0009;
  return a < 0.4 ? 0.4 : a > 0.52 ? 0.52 : a;
}

function src(textures: Phaser.Textures.TextureManager, key: string): HTMLImageElement {
  return textures.get(key).getSourceImage() as HTMLImageElement;
}

function put(
  textures: Phaser.Textures.TextureManager,
  key: string,
  c: HTMLCanvasElement,
  source: ArtSource = "image",
  logical: SpriteSize = c
): void {
  addSpriteCanvas(textures, key, c, logical);
  registerArt(key, source);
}

function putSprite(textures: Phaser.Textures.TextureManager, key: string, image: HTMLCanvasElement, longSide: number): HTMLCanvasElement {
  const edge = Math.max(image.width, image.height);
  const logical = scaledSize(image.width, image.height, longSide / edge);
  const pixels = bakePixels(textures, logical, edge);
  const baked = stretchTo(image, pixels.width, pixels.height);
  put(textures, key, baked, "image", logical);
  return baked;
}

function putGrid(
  textures: Phaser.Textures.TextureManager,
  srcKey: string,
  cols: number,
  rows: number,
  entries: [string, number][]
): void {
  if (!textures.exists(srcKey)) return;
  const cells = sliceGrid(keyPixels(src(textures, srcKey), "magenta"), cols, rows);
  entries.forEach(([key, size], i) => {
    const cell = cells[i];
    if (!cell || !key || key.startsWith("_")) return;
    putSprite(textures, key, cell, size);
  });
}

function putHulkGrid(
  textures: Phaser.Textures.TextureManager,
  srcKey: string,
  cols: number,
  rows: number,
  entries: [string, number][]
): void {
  if (!textures.exists(srcKey)) return;
  const cells = sliceGrid(keyPixels(src(textures, srcKey), "magenta"), cols, rows);
  entries.forEach(([key, size], i) => {
    const cell = cells[i];
    if (!cell || !key || key.startsWith("_")) return;
    put(textures, key, darkenWreck(fit(cell, size)));
  });
}

function putDebrisSheet(
  textures: Phaser.Textures.TextureManager,
  srcKey: string,
  cat: string
): void {
  if (!textures.exists(srcKey)) return;
  const cells = sliceGrid(keyPixels(src(textures, srcKey), "magenta"), 4, 3);
  cells.forEach((c, i) => {
    if (!c.width || !c.height) return;
    put(textures, `fx_debris_${cat}_${i}`, darkenWreck(fit(c, cat === "organic" ? 12 : 22), 0.7));
  });
}

function putWheelDebrisSheet(textures: Phaser.Textures.TextureManager): void {
  if (!textures.exists("src_debris_wheels")) return;
  const cells = sliceGrid(keyPixels(src(textures, "src_debris_wheels"), "magenta"), 2, 2);
  cells.forEach((c, i) => {
    if (!c.width || !c.height) return;
    put(textures, `fx_debris_wheel_${i}`, darkenWreck(fit(c, 15), 0.65));
  });
}

function putFxSpriteSheet(
  textures: Phaser.Textures.TextureManager,
  key: string,
  cells: HTMLCanvasElement[],
  size: number,
  source: ArtSource = "image"
): void {
  const n = cells.length;
  const sheet = document.createElement("canvas");
  sheet.width = size * n;
  sheet.height = size;
  const g = sheet.getContext("2d", { willReadFrequently: true })!;
  cells.forEach((c, i) => {
    g.drawImage(c, i * size + (size - c.width) / 2, (size - c.height) / 2);
  });
  if (textures.exists(key)) textures.remove(key);
  textures.addSpriteSheet(key, sheet as unknown as HTMLImageElement, {
    frameWidth: size,
    frameHeight: size,
    endFrame: n - 1,
  });
  registerArt(key, source);
}

function putFxSheet(
  textures: Phaser.Textures.TextureManager,
  kind: string,
  size: number,
  bakeHeat = false
): void {
  const destKey = `fx_${kind}`;
  const cells: HTMLCanvasElement[] = [];
  const tintCells: HTMLCanvasElement[] = [];
  for (let i = 0; i < FX_VARIANTS; i++) {
    const srcKey = `src_fx_${kind}_${i}`;
    if (!textures.exists(srcKey)) continue;
    const img = src(textures, srcKey);
    const cell = fxKnockBlack(copyToCanvas(img, img.width, img.height));
    let baked = fit(trim(cell, 2), size);
    // Drop the left tear tip (U 0–0.25) so the nozzle reads as a wide cone.
    if (kind === "exhaust") baked = fit(cropFxU(baked, 0.25), size);
    cells.push(baked);
    // Whitened smoke for multiply-tint wing trails (exhaust/flame use hue on graded art).
    if (kind === "smoke") {
      tintCells.push(fit(trim(whitenFx(copyToCanvas(cell, cell.width, cell.height)), 2), size));
    }
  }
  if (!cells.length) return;

  // Ember sources are single particles: crisp sheet + blurred glow sheet (crater ember glows).
  if (kind === "ember") {
    const particleSize = Math.max(10, Math.round(size * 0.28));
    const particles = cells.map((c) => fit(trim(c, 1), particleSize));
    putFxSpriteSheet(textures, "fx_ember_particle", particles, particleSize, "generated");
    putFxSpriteSheet(
      textures,
      "fx_ember_particle_soft",
      particles.map((p) => softBlurFx(p, 0.42)),
      particleSize,
      "generated"
    );
    return;
  }

  putFxSpriteSheet(textures, destKey, cells, size);
  if (tintCells.length) putFxSpriteSheet(textures, `${destKey}_tint`, tintCells, size);
  // ParticleEmitter has no ColorMatrix preFX — bake craft trail hues up front.
  if (kind === "flame") {
    for (const hue of EXHAUST_TRAIL_FLAME_HUES) {
      putFxSpriteSheet(
        textures,
        `fx_flame_hue_${hue}`,
        cells.map((cell) => hueRotateCanvas(copyToCanvas(cell, cell.width, cell.height), hue)),
        size,
        "generated"
      );
    }
  }
  if (bakeHeat) {
    const bakeCell =
      kind === "dirt"
        ? bakeThermalHeatFromAlpha
        : bakeThermalHeatFromDarkness;
    putFxSpriteSheet(
      textures,
      `${destKey}_heat`,
      cells.map((cell) => bakeCell(cell)),
      size,
      "generated"
    );
  }
}

/** Keep horizontal U range [u0, u1] of an FX cell (tear tip cut for exhaust cones). */
function cropFxU(src: HTMLCanvasElement, u0: number, u1 = 1): HTMLCanvasElement {
  const a = Math.min(1, Math.max(0, u0));
  const b = Math.min(1, Math.max(0, u1));
  const x0 = Math.floor(Math.min(a, b) * src.width);
  const x1 = Math.ceil(Math.max(a, b) * src.width);
  const w = Math.max(1, x1 - x0);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = src.height;
  c.getContext("2d", { willReadFrequently: true })!.drawImage(
    src,
    x0,
    0,
    w,
    src.height,
    0,
    0,
    w,
    src.height
  );
  return c;
}

/** Soft additive bloom cookie — knockout + extra radial feather so it never reads as a disc. */
function putTeslaGlow(textures: Phaser.Textures.TextureManager): void {
  if (!textures.exists("src_fx_tesla_glow")) return;
  const img = src(textures, "src_fx_tesla_glow");
  const cell = featherRadialGlow(
    fxKnockBlack(copyToCanvas(img, img.width, img.height)),
    2.15
  );
  put(textures, "fx_tesla_glow", fit(trim(cell, 2), 64));
}

/** Photon lens-flare stack — knock black for ADD; alias core as `shot_photon` for look ids. */
function putPhotonFlare(textures: Phaser.Textures.TextureManager): void {
  for (const art of PHOTON_FLARE_ART) {
    const srcKey = `src_${art.key}`;
    if (!textures.exists(srcKey)) continue;
    const img = src(textures, srcKey);
    let cell = fxKnockBlack(copyToCanvas(img, img.width, img.height));
    // Stream art is a fat spindle; collapse to a thin centerline so spokes emit from the core.
    if (art.key === "shot_photon_stream_h") cell = photonStreamCenterRay(cell, "h");
    else if (art.key === "shot_photon_stream_diag") cell = photonStreamCenterRay(cell, "diag");
    put(textures, art.key, fit(trim(cell, 2), art.size));
  }
  if (textures.exists("shot_photon_core")) {
    const img = textures.get("shot_photon_core").getSourceImage() as CanvasImageSource;
    const w = (img as HTMLCanvasElement).width || (img as HTMLImageElement).width;
    const h = (img as HTMLCanvasElement).height || (img as HTMLImageElement).height;
    put(textures, "shot_photon", copyToCanvas(img, w, h));
  }
}

/**
 * Rebuild a stream texture as a thin ray along its major axis so lens-flare spokes
 * read as emitting from the photon center (source art hubs are wider than the core).
 */
function photonStreamCenterRay(src: HTMLCanvasElement, axis: "h" | "diag"): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, w, h);
  const d = pix.data;
  const out = g.createImageData(w, h);
  const o = out.data;
  const cx = (w - 1) * 0.5;
  const cy = (h - 1) * 0.5;
  // Perpendicular falloff — thin needle, not the fat authored hub.
  const sigma = Math.max(1.35, Math.min(w, h) * 0.011);

  const sample = (x: number, y: number) => {
    const xi = Math.max(0, Math.min(w - 1, x | 0));
    const yi = Math.max(0, Math.min(h - 1, y | 0));
    const i = (yi * w + xi) * 4;
    return { r: d[i]!, g: d[i + 1]!, b: d[i + 2]!, a: d[i + 3]! / 255 };
  };

  if (axis === "h") {
    for (let x = 0; x < w; x++) {
      let er = 0;
      let eg = 0;
      let eb = 0;
      let ea = 0;
      for (let y = 0; y < h; y++) {
        const i = (y * w + x) * 4;
        const a = d[i + 3]! / 255;
        if (a < 0.01) continue;
        er += d[i]! * a;
        eg += d[i + 1]! * a;
        eb += d[i + 2]! * a;
        ea += a;
      }
      if (ea < 0.02) continue;
      er /= ea;
      eg /= ea;
      eb /= ea;
      // Preserve authored tip fade (energy falls off toward the ends).
      const tip = Math.pow(Math.max(0, Math.min(1, 1 - Math.abs(x - cx) / Math.max(1, cx))), 0.35);
      const peakA = Math.min(1, (ea / (h * 0.035)) * tip);
      for (let y = 0; y < h; y++) {
        const wgt = Math.exp(-0.5 * Math.pow((y - cy) / sigma, 2));
        const a = Math.min(255, Math.round(peakA * wgt * 255));
        if (a < 2) continue;
        const i = (y * w + x) * 4;
        o[i] = er;
        o[i + 1] = eg;
        o[i + 2] = eb;
        o[i + 3] = a;
      }
    }
  } else {
    // Diagonal art runs bottom-left → top-right.
    const len = Math.hypot(w, h);
    const ux = w / len;
    const uy = -h / len;
    const vx = -uy;
    const vy = ux;
    const steps = Math.ceil(len);
    for (let s = 0; s < steps; s++) {
      const t = s / Math.max(1, steps - 1);
      const along = (t - 0.5) * len;
      const px = cx + ux * along;
      const py = cy + uy * along;
      let er = 0;
      let eg = 0;
      let eb = 0;
      let ea = 0;
      const half = Math.min(w, h) * 0.22;
      for (let k = -half; k <= half; k += 1) {
        const p = sample(px + vx * k, py + vy * k);
        if (p.a < 0.01) continue;
        er += p.r * p.a;
        eg += p.g * p.a;
        eb += p.b * p.a;
        ea += p.a;
      }
      if (ea < 0.02) continue;
      er /= ea;
      eg /= ea;
      eb /= ea;
      const tip = Math.pow(Math.max(0, Math.min(1, 1 - Math.abs(t - 0.5) * 2)), 0.35);
      const peakA = Math.min(1, (ea / (half * 0.55)) * tip);
      for (let k = -sigma * 4; k <= sigma * 4; k += 0.5) {
        const wgt = Math.exp(-0.5 * Math.pow(k / sigma, 2));
        const a = Math.min(255, Math.round(peakA * wgt * 255));
        if (a < 2) continue;
        const x = Math.round(px + vx * k);
        const y = Math.round(py + vy * k);
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = (y * w + x) * 4;
        if (a > o[i + 3]!) {
          o[i] = er;
          o[i + 1] = eg;
          o[i + 2] = eb;
          o[i + 3] = a;
        }
      }
    }
  }
  g.putImageData(out, 0, 0);
  return src;
}

function featherRadialGlow(src: HTMLCanvasElement, power: number): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const cx = (src.width - 1) * 0.5;
  const cy = (src.height - 1) * 0.5;
  const rMax = Math.max(cx, cy) || 1;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const i = (y * src.width + x) * 4;
      const nx = (x - cx) / rMax;
      const ny = (y - cy) / rMax;
      const t = Math.min(1, Math.sqrt(nx * nx + ny * ny));
      const w = Math.pow(1 - t, power);
      d[i + 3] = Math.round((d[i + 3] ?? 0) * w);
    }
  }
  g.putImageData(pix, 0, 0);
  return src;
}

function fxKnockBlack(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.max(d[i]!, d[i + 1]!, d[i + 2]!);
    const srcA = d[i + 3]!;
    if (srcA < 8 || lum < 10) {
      d[i + 3] = 0;
      continue;
    }
    d[i + 3] = Math.min(255, Math.round((lum / 255) * srcA * 1.08));
  }
  g.putImageData(pix, 0, 0);
  return src;
}

/** Soft blurred copy for ADD ember bloom overlays. */
function softBlurFx(src: HTMLCanvasElement, strength = 0.35): HTMLCanvasElement {
  const pad = Math.max(4, Math.round(Math.max(src.width, src.height) * strength * 0.45));
  const out = document.createElement("canvas");
  out.width = src.width + pad * 2;
  out.height = src.height + pad * 2;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  g.clearRect(0, 0, out.width, out.height);
  g.filter = `blur(${Math.max(2, Math.round(pad * 0.55))}px)`;
  g.globalAlpha = 0.95;
  g.drawImage(src, pad, pad);
  g.filter = "none";
  g.globalAlpha = 0.55;
  g.drawImage(src, pad, pad);
  // Fit back to source cell size for sheet packing.
  return fit(out, src.width);
}

/** Neutralize generated warm flame color so Phaser tint can produce energy exhaust hues. */
function whitenFx(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 2) continue;
    d[i] = 255;
    d[i + 1] = 255;
    d[i + 2] = 255;
  }
  g.putImageData(pix, 0, 0);
  return src;
}

/** Rotate opaque pixel hues in-place (degrees). Preserves value/alpha grading. */
function hueRotateCanvas(src: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  if (!degrees) return src;
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const turn = ((degrees % 360) + 360) % 360;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 2) continue;
    const r = d[i]! / 255;
    const g0 = d[i + 1]! / 255;
    const b = d[i + 2]! / 255;
    const max = Math.max(r, g0, b);
    const min = Math.min(r, g0, b);
    const span = max - min;
    let h = 0;
    const l = (max + min) * 0.5;
    const s = span < 1e-6 ? 0 : span / (1 - Math.abs(2 * l - 1));
    if (span >= 1e-6) {
      if (max === r) h = ((g0 - b) / span) % 6;
      else if (max === g0) h = (b - r) / span + 2;
      else h = (r - g0) / span + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    h = (h + turn) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let rr = 0;
    let gg = 0;
    let bb = 0;
    if (h < 60) {
      rr = c;
      gg = x;
    } else if (h < 120) {
      rr = x;
      gg = c;
    } else if (h < 180) {
      gg = c;
      bb = x;
    } else if (h < 240) {
      gg = x;
      bb = c;
    } else if (h < 300) {
      rr = x;
      bb = c;
    } else {
      rr = c;
      bb = x;
    }
    d[i] = Math.round((rr + m) * 255);
    d[i + 1] = Math.round((gg + m) * 255);
    d[i + 2] = Math.round((bb + m) * 255);
  }
  g.putImageData(pix, 0, 0);
  return src;
}

function copyToCanvas(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  return c;
}

function keyImage(img: HTMLImageElement, mode: "magenta" | "studio" | "edge" | "chroma"): HTMLCanvasElement {
  return trim(keyPixels(img, mode));
}

/**
 * Cloud PNGs are top-down black/white alpha masks (white = density, black = empty).
 * Bake like smoke FX: luminance → alpha, RGB whitened.
 */
function bakeCloudArt(img: HTMLImageElement): HTMLCanvasElement {
  const c = copyToCanvas(img, img.width, img.height);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  const n = (d.length / 4) | 0;
  const a0 = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = d[o]!;
    const gc = d[o + 1]!;
    const b = d[o + 2]!;
    const srcA = d[o + 3]! / 255;
    // Prefer authored alpha if present; else white density on black.
    const lum = (0.299 * r + 0.587 * gc + 0.114 * b) / 255;
    const a = Math.pow(Math.max(0, lum), 1.15) * Math.max(srcA, 0.001);
    a0[i] = a < 0.02 ? 0 : a;
  }

  const rad = Math.max(4, Math.round(Math.min(c.width, c.height) * 0.012));
  const soft = boxBlurAlpha(a0, c.width, c.height, rad);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = Math.min(1, soft[i]! * 1.05);
    if (a < 0.02) {
      d[o] = 0;
      d[o + 1] = 0;
      d[o + 2] = 0;
      d[o + 3] = 0;
      continue;
    }
    d[o] = 255;
    d[o + 1] = 255;
    d[o + 2] = 255;
    d[o + 3] = Math.round(a * 255);
  }
  g.putImageData(pix, 0, 0);
  return trim(keepLargestOpaque(c));
}

/** Separable box blur on a float alpha buffer. */
function boxBlurAlpha(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, radius);
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const diam = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x <= r; x++) {
      const xx = Math.max(0, Math.min(w - 1, x));
      sum += src[y * w + xx]!;
    }
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / diam;
      const leave = Math.max(0, Math.min(w - 1, x - r));
      const enter = Math.max(0, Math.min(w - 1, x + r + 1));
      sum += src[y * w + enter]! - src[y * w + leave]!;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      const yy = Math.max(0, Math.min(h - 1, y));
      sum += tmp[yy * w + x]!;
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / diam;
      const leave = Math.max(0, Math.min(h - 1, y - r));
      const enter = Math.max(0, Math.min(h - 1, y + r + 1));
      sum += tmp[enter * w + x]! - tmp[leave * w + x]!;
    }
  }
  return out;
}

/**
 * Soften hard chroma-key silhouettes on additive energy orbs (Photon).
 * Despills residual magenta fringe into alpha, then feathers the silhouette
 * so ADD blend no longer reads as a cut-out disc.
 */
function softenKeyedEnergyMatte(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const w = src.width;
  const h = src.height;
  const n = w * h;
  const aIn = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    let a = d[o + 3]! / 255;
    if (a < 0.004) {
      aIn[i] = 0;
      continue;
    }
    const r = d[o]!;
    const gc = d[o + 1]!;
    const b = d[o + 2]!;
    const chroma = (r + b) * 0.5 - gc;
    const pair = Math.min(r, b);
    // Magenta / purple fringe left by hard key → pull into soft alpha.
    if (pair > 85 && chroma > 18 && gc < 175) {
      const spill = Math.min(1, (chroma - 18) / 100);
      a *= 1 - spill * 0.92;
      const t = spill * 0.7;
      d[o] = Math.round(r * (1 - t) + Math.min(255, gc + 28) * t);
      d[o + 2] = Math.round(b * (1 - t) + Math.min(255, gc + 48) * t);
    }
    // Dim outer haze should not stay fully opaque.
    const lum = Math.max(r, gc, b) / 255;
    if (lum < 0.94) a *= Math.pow(Math.max(0.08, lum), 0.55);
    aIn[i] = a;
  }

  const rad = 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      const base = aIn[i]!;
      if (base < 0.004) {
        d[o + 3] = 0;
        continue;
      }
      let sum = 0;
      let cnt = 0;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad + 0.5) continue;
          const xx = x + dx;
          const yy = y + dy;
          cnt++;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          sum += aIn[yy * w + xx]!;
        }
      }
      const cover = cnt > 0 ? sum / cnt : 0;
      // Smoothstep cover so the rim eases out instead of clipping.
      const soft = cover * cover * (3 - 2 * cover);
      d[o + 3] = Math.round(Math.min(255, base * (0.18 + 0.82 * soft) * 255));
    }
  }
  g.putImageData(pix, 0, 0);
  return src;
}

function keyDoodad(img: HTMLImageElement): HTMLCanvasElement {
  const c = keyPixels(img, "magenta");
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  const w = c.width;
  const h = c.height;
  const n = w * h;
  const bg = new Uint8Array(n);
  const isBg = (i: number): boolean => {
    const o = i * 4;
    const r = d[o]!;
    const gc = d[o + 1]!;
    const b = d[o + 2]!;
    const a = d[o + 3]!;
    if (a < 10) return true;
    if (r > 155 && b > 155 && gc < 205 && (r + b) / 2 - gc > 20) return true;
    const mx = Math.max(r, gc, b);
    const mn = Math.min(r, gc, b);
    return mx < 24 && mx - mn < 10;
  };
  const q: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (bg[i] || !isBg(i)) return;
    bg[i] = 1;
    q.push(i);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  for (let i = 0; i < n; i++) {
    if (!bg[i] && isBg(i)) {
      bg[i] = 1;
      q.push(i);
    }
  }
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi]!;
    const x = i % w;
    const y = (i / w) | 0;
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }
  for (let i = 0; i < n; i++) {
    if (bg[i]) d[i * 4 + 3] = 0;
  }
  g.putImageData(pix, 0, 0);
  return trim(c);
}

/**
 * Magenta-key mountain peaks (edge-connected key only — keep dark rock + snow),
 * then force a solid opaque core with a soft feather at the silhouette rim.
 */
function bakeMountainPeakArt(img: HTMLImageElement): HTMLCanvasElement {
  // "edge" keys only backdrop magenta touching the frame — never punches dark rock or snow.
  const c = trim(keyPixels(img, "edge"));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  const w = c.width;
  const h = c.height;
  const n = w * h;
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    solid[i] = d[i * 4 + 3]! >= 20 ? 1 : 0;
  }
  // Chamfer distance into the silhouette (0 at rim, larger deeper inside).
  const dist = new Float32Array(n);
  const INF = 1e6;
  for (let i = 0; i < n; i++) dist[i] = solid[i] ? INF : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!solid[i]) continue;
      let best = dist[i]!;
      if (x > 0) best = Math.min(best, dist[i - 1]! + 1);
      if (y > 0) best = Math.min(best, dist[i - w]! + 1);
      if (x > 0 && y > 0) best = Math.min(best, dist[i - w - 1]! + 1.414);
      if (x + 1 < w && y > 0) best = Math.min(best, dist[i - w + 1]! + 1.414);
      dist[i] = best;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!solid[i]) continue;
      let best = dist[i]!;
      if (x + 1 < w) best = Math.min(best, dist[i + 1]! + 1);
      if (y + 1 < h) best = Math.min(best, dist[i + w]! + 1);
      if (x + 1 < w && y + 1 < h) best = Math.min(best, dist[i + w + 1]! + 1.414);
      if (x > 0 && y + 1 < h) best = Math.min(best, dist[i + w - 1]! + 1.414);
      dist[i] = best;
    }
  }
  const feather = Math.max(5, Math.round(Math.min(w, h) * 0.035));
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (!solid[i]) {
      d[o + 3] = 0;
      continue;
    }
    const t = Math.min(1, dist[i]! / feather);
    const edge = t * t * (3 - 2 * t);
    // Fully opaque past the feather band; soft only at the rim.
    d[o + 3] = Math.round(edge * 255);
  }
  g.putImageData(pix, 0, 0);
  return c;
}

/** Keep the circular dish only — drop any pedestal/yoke hanging below. */
function clipRadarDish(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  const w = c.width;
  const h = c.height;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3]! < 24) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX <= minX || maxY <= minY) return c;
  const r = ((maxX - minX) * 0.5) * 0.98;
  const cx = (minX + maxX) * 0.5;
  const cy = minY + r;
  const size = Math.ceil(r * 2 + 4);
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const og = out.getContext("2d", { willReadFrequently: true })!;
  og.beginPath();
  og.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  og.clip();
  og.drawImage(c, size / 2 - cx, size / 2 - cy);
  return out;
}

function keyPixels(img: HTMLImageElement, mode: "magenta" | "studio" | "edge" | "chroma"): HTMLCanvasElement {
  const c = copyToCanvas(img, img.width, img.height);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  const w = c.width;
  const h = c.height;
  const n = w * h;
  const bg = new Uint8Array(n);
  // Edge mode only removes background connected to the image border so purple
  // craft paint (Prometheus) is not punched out as chroma key.
  const edgeOnly = mode === "edge";
  // Clouds / soft white mattes: key pink backdrop only — never studio-white rules.
  const chromaOnly = mode === "chroma";

  const isKey = (i: number): boolean => {
    const o = i * 4;
    const r = d[o]!;
    const gc = d[o + 1]!;
    const b = d[o + 2]!;
    const chroma = (r + b) * 0.5 - gc;
    const pair = Math.min(r, b);
    // Edge / keyPreserve: only peel saturated magenta backdrop. Never treat
    // white / cyan / purple energy fills as key (Photon, Prometheus paint).
    if (edgeOnly) {
      if (gc > 120) return false;
      if (Math.min(r, gc, b) > 170) return false;
      return pair > 200 && chroma > 70 && gc < 100;
    }
    if (pair > 155 && chroma > 20) return true;
    if (r > 170 && b > 170 && gc < 205 && chroma > 16) return true;
    // Cloud exports: dusty fuchsia (~210,2,158), not pure FF00FF — catch leftovers.
    if (chromaOnly && gc < 95 && r > 150 && b > 95 && chroma > 35) return true;
    if (chromaOnly) return false;
    const mx = Math.max(r, gc, b);
    const mn = Math.min(r, gc, b);
    if (mn > 200 && mx - mn < 32) return true;
    if (r > 215 && b > 215 && gc > 170 && chroma < 48) return true;
    if (mode === "studio") {
      if (mn > 198) return true;
      if (mx > 155 && mx - mn < 24 && mn > 125) return true;
    }
    return false;
  };

  const q: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (bg[i]) return;
    if (!isKey(i)) return;
    bg[i] = 1;
    q.push(i);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  if (mode === "magenta" || mode === "chroma") {
    for (let i = 0; i < n; i++) {
      if (!bg[i] && isKey(i)) {
        bg[i] = 1;
        q.push(i);
      }
    }
  }
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi]!;
    const x = i % w;
    const y = (i / w) | 0;
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }

  for (let i = 0; i < n; i++) {
    if (!bg[i]) continue;
    const o = i * 4;
    d[o] = 0;
    d[o + 1] = 0;
    d[o + 2] = 0;
    d[o + 3] = 0;
  }
  if (!edgeOnly && !chromaOnly) {
    for (let i = 0; i < n; i++) {
      if (bg[i]) continue;
      const o = i * 4;
      const r = d[o]!;
      const gc = d[o + 1]!;
      const b = d[o + 2]!;
      if (r > 140 && b > 140 && gc < 200) {
        const spill = Math.min(r, b) - gc;
        if (spill > 8) {
          d[o] = Math.min(255, gc + 20);
          d[o + 2] = Math.min(255, gc + 12);
        }
      }
    }
  }
  g.putImageData(pix, 0, 0);
  // Cloud mattes: drop pink pepper noise so trim doesn't keep a full-frame dark box.
  if (chromaOnly) return keepLargestOpaque(c);
  return c;
}

/**
 * Tip heat overlay for a barrel-up gun: hot color from the top down to 30% height,
 * clipped to the gun's opaque pixels. Runtime alpha = tip heat.
 */
export function muzzleGlowKey(gunKey: string): string {
  return `${gunKey.replace(CAMO_SUFFIX, "")}_muzzle_glow`;
}

function muzzleGlowPalette(key: string): "hot" | "cool" {
  return key === "gun_railgun" || key === "gun_plasma" || key === "gun_tesla" ? "cool" : "hot";
}

export function bakeMuzzleGlow(
  src: HTMLCanvasElement,
  palette: "hot" | "cool" = "hot"
): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  const reach = Math.max(1, h * 0.3);
  const grad = g.createLinearGradient(0, 0, 0, reach);
  if (palette === "cool") {
    grad.addColorStop(0, "rgba(230,255,255,1)");
    grad.addColorStop(0.28, "rgba(112,232,255,0.92)");
    grad.addColorStop(0.7, "rgba(48,150,220,0.38)");
    grad.addColorStop(1, "rgba(20,90,180,0)");
  } else {
    grad.addColorStop(0, "rgba(255,250,230,1)");
    grad.addColorStop(0.28, "rgba(255,150,40,0.94)");
    grad.addColorStop(0.7, "rgba(255,70,20,0.38)");
    grad.addColorStop(1, "rgba(180,30,8,0)");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, w, reach);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(src, 0, 0);
  return out;
}

/**
 * Encode opacity into thermal semantic heat — for blood/dirt splats where coverage = warmth.
 * Hot = opaque magenta; cool/empty = transparent (never opaque cold black).
 */
export function bakeThermalHeatFromAlpha(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const pix = g.getImageData(0, 0, out.width, out.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]! / 255;
    if (a < 0.004) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
      continue;
    }
    const heat = Math.min(1, Math.pow(a, 0.68) * 1.12);
    if (heat < 0.04) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
      continue;
    }
    // Full semantic magenta; alpha is the heat so cool rims fade out instead of painting cold.
    d[i] = 255;
    d[i + 1] = 0;
    d[i + 2] = 255;
    d[i + 3] = Math.round(heat * 255);
  }
  g.putImageData(pix, 0, 0);
  return out;
}

/**
 * Encode blast darkness into thermal semantic heat.
 * Dark opaque centers → warm (magenta); soft/pale edges → transparent.
 * Peak is intentionally below open-flame semantic heat (~0.95+).
 */
export function bakeThermalHeatFromDarkness(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const pix = g.getImageData(0, 0, out.width, out.height);
  const d = pix.data;
  /** Residual scorched ground — cooler than live flame particles. */
  const peak = 0.58;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]! / 255;
    if (a < 0.004) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
      continue;
    }
    const luma = (d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114) / 255;
    // Darker scorched cores read warmer; soft rims stay transparent, not cold-opaque.
    const heat = Math.pow(Math.min(1, Math.max(0, (1 - luma) * a)), 0.92) * peak;
    if (heat < 0.04) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
      continue;
    }
    d[i] = 255;
    d[i + 1] = 0;
    d[i + 2] = 255;
    d[i + 3] = Math.round(heat * 255);
  }
  g.putImageData(pix, 0, 0);
  return out;
}

function matteMagenta(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const n = d.length / 4;
  const alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = d[o]!;
    const gc = d[o + 1]!;
    const b = d[o + 2]!;
    const spill = Math.max(0, Math.min(r, b) - gc);
    const chroma = (r + b) * 0.5 - gc;
    const key = chroma <= 10 ? 0 : Math.min(1, (chroma - 10) / 95);
    d[o] = Math.max(0, r - spill);
    d[o + 2] = Math.max(0, b - spill);
    alpha[i] = key >= 0.97 ? 0 : (d[o + 3]! / 255) * (1 - key);
  }
  const w = src.width;
  const h = src.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let s = alpha[i]! * 4;
      let c = 4;
      if (x > 0) {
        s += alpha[i - 1]!;
        c++;
      }
      if (x < w - 1) {
        s += alpha[i + 1]!;
        c++;
      }
      if (y > 0) {
        s += alpha[i - w]!;
        c++;
      }
      if (y < h - 1) {
        s += alpha[i + w]!;
        c++;
      }
      d[i * 4 + 3] = (s / c) * 255;
    }
  }
  g.putImageData(pix, 0, 0);
  return src;
}

/**
 * Keep only the largest alpha-connected blob. Drops chroma-key pepper that would
 * otherwise expand trim() to a full-frame dark rectangle.
 */
function keepLargestOpaque(src: HTMLCanvasElement, alphaMin = 12): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const w = src.width;
  const h = src.height;
  const n = w * h;
  const seen = new Uint8Array(n);
  const q = new Int32Array(n);
  let bestStart = -1;
  let bestSize = 0;
  const flood = (start: number, markBest: boolean): number => {
    let qh = 0;
    let qt = 0;
    q[qt++] = start;
    seen[start] = 1;
    let size = 0;
    while (qh < qt) {
      const i = q[qh++]!;
      size++;
      const x = i % w;
      const y = (i / w) | 0;
      const tryPush = (nx: number, ny: number) => {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
        const ni = ny * w + nx;
        if (seen[ni]) return;
        if (d[ni * 4 + 3]! < alphaMin) return;
        seen[ni] = 1;
        q[qt++] = ni;
      };
      tryPush(x - 1, y);
      tryPush(x + 1, y);
      tryPush(x, y - 1);
      tryPush(x, y + 1);
    }
    if (markBest && size > bestSize) {
      bestSize = size;
      bestStart = start;
    }
    return size;
  };
  for (let i = 0; i < n; i++) {
    if (seen[i] || d[i * 4 + 3]! < alphaMin) continue;
    flood(i, true);
  }
  if (bestStart < 0) return src;
  seen.fill(0);
  const keep = new Uint8Array(n);
  let qh = 0;
  let qt = 0;
  q[qt++] = bestStart;
  seen[bestStart] = 1;
  keep[bestStart] = 1;
  while (qh < qt) {
    const i = q[qh++]!;
    const x = i % w;
    const y = (i / w) | 0;
    const tryPush = (nx: number, ny: number) => {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
      const ni = ny * w + nx;
      if (seen[ni]) return;
      if (d[ni * 4 + 3]! < alphaMin) return;
      seen[ni] = 1;
      keep[ni] = 1;
      q[qt++] = ni;
    };
    tryPush(x - 1, y);
    tryPush(x + 1, y);
    tryPush(x, y - 1);
    tryPush(x, y + 1);
  }
  for (let i = 0; i < n; i++) {
    if (keep[i]) continue;
    const o = i * 4;
    d[o] = 0;
    d[o + 1] = 0;
    d[o + 2] = 0;
    d[o + 3] = 0;
  }
  g.putImageData(pix, 0, 0);
  return src;
}

/** Bounds of pixels with alpha ≥ 12, padded by `pad` (clamped); the whole canvas when empty. */
function contentRect(src: HTMLCanvasElement, pad: number): Rect {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  let x0 = src.width;
  let y0 = src.height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (d[(y * src.width + x) * 4 + 3]! < 12) continue;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < x0) return { x: 0, y: 0, w: src.width, h: src.height };
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(src.width - 1, x1 + pad);
  y1 = Math.min(src.height - 1, y1 + pad);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function trim(src: HTMLCanvasElement, pad = 4): HTMLCanvasElement {
  const r = contentRect(src, pad);
  if (r.w === src.width && r.h === src.height) return src;
  return cropCanvas(src, r);
}

/** +X-long structure art → nose-up canvas filling a unit footprint box (1 px = 1 world unit). */
type Rect = { x: number; y: number; w: number; h: number };

const sheetKey = (file: string) => `src_sheet_${file}`;

/** Bake each damage mask and its cast shadows before play. */
export function bakeBridgeEnds(textures: Phaser.Textures.TextureManager): void {
  for (const [key, ends] of Object.entries(BRIDGE_ENDS)) {
    if (!textures.exists(key)) continue;
    const live = textures.get(key).getSourceImage() as HTMLCanvasElement;
    const logical = textures.getFrame(key);
    BRIDGE_CUTS.forEach((mode, i) => {
      const variant = ends[i + 1]!;
      put(textures, variant, breakApart(live, key.length * 7919, undefined, mode), "generated", logical);
      bakeShadows(textures, variant);
    });
  }
}

/** Buildings + civilian boats (art/buildingArt): live art scaled to its world length; hulk at the same scale, centered, spill kept. */
function bakeBuildings(textures: Phaser.Textures.TextureManager): void {
  const raw = new Map<string, { live: HTMLCanvasElement; hulk?: HTMLCanvasElement }>();
  const sheets = new Map<string, HTMLCanvasElement[]>();
  const cells = (file: string, cols: number, rows: number): HTMLCanvasElement[] | undefined => {
    if (!sheets.has(file) && textures.exists(sheetKey(file))) sheets.set(file, sliceGrid(keyPixels(src(textures, sheetKey(file)), "magenta"), cols, rows));
    return sheets.get(file);
  };
  const read = (key: string, art: BuildingArtSpec): HTMLCanvasElement | undefined => {
    if (!textures.exists(key)) return undefined;
    const img = src(textures, key);
    return art.magenta ? keyPixels(img, "magenta") : copyToCanvas(img, img.width, img.height);
  };
  const sources = (key: string, art: BuildingArtSpec): { live: HTMLCanvasElement; hulk?: HTMLCanvasElement } | undefined => {
    if (art.crop) {
      const from = raw.get(art.crop.from);
      if (!from) return undefined;
      const { x0, x1 } = art.crop;
      const slice = (c: HTMLCanvasElement) => cropCanvas(c, { x: Math.round(c.width * x0), y: 0, w: Math.round(c.width * (x1 - x0)), h: c.height });
      return { live: slice(from.live), hulk: from.hulk && slice(from.hulk) };
    }
    if (art.sheet) {
      const { file, hulk, cols, rows, cell } = art.sheet;
      const live = cells(file, cols, rows)?.[cell];
      return live && { live, hulk: hulk ? cells(hulk, cols, rows)?.[cell] : undefined };
    }
    const live = read(`src_${key}`, art);
    return live && { live, hulk: read(`src_${key}_hulk`, art) };
  };
  for (const [key, art] of Object.entries(BUILDING_ART)) {
    const r = sources(key, art);
    if (!r) {
      if (import.meta.env.DEV) console.warn(`[sprites] no art for ${key}`);
      continue;
    }
    raw.set(key, r);
    const landscape = !!art.landscape;
    const R = art.trim ? contentRect(r.live, 4) : { x: 0, y: 0, w: r.live.width, h: r.live.height };
    const k = (art.len ?? footprintLen(key)) / (landscape ? R.w : Math.max(R.w, R.h));
    const logical = scaledSize(landscape ? R.h : R.w, landscape ? R.w : R.h, k);
    const pixels = bakePixels(textures, logical, Math.max(R.w, R.h));
    const live = scaleRect(r.live, R, k, landscape, pixels);
    put(textures, key, live, "image", logical);
    bakeShadows(textures, key);
    let hulk: HTMLCanvasElement;
    if (r.hulk && art.hulkFit === "fill") {
      hulk = scaleRect(r.hulk, { x: 0, y: 0, w: r.hulk.width, h: r.hulk.height }, 1, landscape);
      hulk = stretchTo(hulk, logical.width, logical.height);
    } else if (r.hulk) {
      // Same center as the live art (an evenly padded canvas keeps it), widened to keep spilled debris.
      const cx = R.x + R.w / 2 + (r.hulk.width - r.live.width) / 2;
      const cy = R.y + R.h / 2 + (r.hulk.height - r.live.height) / 2;
      const b = contentRect(r.hulk, 0);
      const hx = Math.max(R.w / 2, cx - b.x, b.x + b.w - cx);
      const hy = Math.max(R.h / 2, cy - b.y, b.y + b.h - cy);
      hulk = scaleRect(r.hulk, { x: cx - hx, y: cy - hy, w: hx * 2, h: hy * 2 }, k, landscape);
    } else hulk = breakApart(scaleRect(r.live, R, k, landscape), key.length * 7919);
    put(textures, `${key}_hulk`, darkenWreck(hulk), r.hulk ? "image" : "generated");
  }
}

/** Long side (world units) of the footprint of the unit drawn with `key` (body or roof). */
function footprintLen(key: string): number {
  const sp = Object.values(UNIT_SPECS).find((u) => u.texture === key || u.roof?.tex === key);
  if (!sp) throw new Error(`footprintLen: no unit uses ${key}`);
  return sp.box ? sp.box.halfL * 2 : sp.radius * 2;
}

/** `r` of `src` scaled by `k`; `landscape` rotates the long (+x) axis up. Out-of-bounds area is transparent. */
function scaleRect(src: HTMLCanvasElement, r: Rect, k: number, landscape: boolean, pixels?: SpriteSize): HTMLCanvasElement {
  const w = pixels ? (landscape ? pixels.height : pixels.width) : Math.max(1, Math.round(r.w * k));
  const h = pixels ? (landscape ? pixels.width : pixels.height) : Math.max(1, Math.round(r.h * k));
  const c = document.createElement("canvas");
  c.width = landscape ? h : w;
  c.height = landscape ? w : h;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.translate(c.width / 2, c.height / 2);
  if (landscape) g.rotate(-Math.PI / 2);
  g.drawImage(src, r.x, r.y, r.w, r.h, -w / 2, -h / 2, w, h);
  return c;
}

function stretchTo(src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, w, h);
  return c;
}

function cropCanvas(src: HTMLCanvasElement, r: Rect): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, r.w);
  c.height = Math.max(1, r.h);
  c.getContext("2d")!.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  return c;
}

function scaledSize(w: number, h: number, scale: number) {
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

function fit(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const size = scaledSize(src.width, src.height, max / Math.max(src.width, src.height));
  return stretchTo(src, size.width, size.height);
}

/** Nose-up sheet art → nose-along-+X (same as tracer shots). */
function rotateCw90(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.height;
  c.height = src.width;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.translate(c.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(src, 0, 0);
  return c;
}

function grayShiftTexture(textures: Phaser.Textures.TextureManager, key: string): void {
  if (!textures.exists(key)) return;
  const img = textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
  put(textures, key, toNavalGray(copyToCanvas(img, img.width, img.height)), "image", textures.getFrame(key));
}

/** Shift warm desert tan toward cool naval gunmetal (battleship hull + mounts). */
function toNavalGray(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    if (a < 8) continue;
    const r = d[i]!;
    const gc = d[i + 1]!;
    const b = d[i + 2]!;
    const warm = r - b;
    if (warm < 8 && gc - b < 10) continue;
    const lum = (r * 0.3 + gc * 0.59 + b * 0.11) / 255;
    const steel = lum * 0.72;
    d[i] = Math.round(steel * 255 * 0.9);
    d[i + 1] = Math.round(steel * 255 * 0.96);
    d[i + 2] = Math.round(steel * 255 * 1.08);
  }
  g.putImageData(pix, 0, 0);
  return src;
}

/** Recolor green leaves (hue 40–170°) toward `hue`, keeping their relative variation; trunks and shadows untouched. */
function shiftFoliageHue(c: HTMLCanvasElement, hue: number, satMul: number, valMul: number): HTMLCanvasElement {
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 8) continue;
    const r = d[i]! / 255;
    const gr = d[i + 1]! / 255;
    const b = d[i + 2]! / 255;
    const mx = Math.max(r, gr, b);
    const delta = mx - Math.min(r, gr, b);
    if (delta < 1e-4) continue;
    let h = mx === r ? ((gr - b) / delta) % 6 : mx === gr ? (b - r) / delta + 2 : (r - gr) / delta + 4;
    h = (h * 60 + 360) % 360;
    if (h <= 40 || h >= 170) continue;
    const nh = (hue + (h - 95) * 0.35 + 360) % 360;
    const v = Math.min(1, mx * valMul);
    const sat = Math.min(1, (delta / mx) * satMul);
    const ch = v * sat;
    const x = ch * (1 - Math.abs(((nh / 60) % 2) - 1));
    const m = v - ch;
    const k = Math.floor(nh / 60) % 6;
    const [R, G, B] = k === 0 ? [ch, x, 0] : k === 1 ? [x, ch, 0] : k === 2 ? [0, ch, x] : k === 3 ? [0, x, ch] : k === 4 ? [x, 0, ch] : [ch, 0, x];
    d[i] = (R + m) * 255;
    d[i + 1] = (G + m) * 255;
    d[i + 2] = (B + m) * 255;
  }
  g.putImageData(pix, 0, 0);
  return c;
}

function darkenWreck(src: HTMLCanvasElement, mul = 0.55): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 8) continue;
    d[i] = d[i]! * mul;
    d[i + 1] = d[i + 1]! * mul * 0.94;
    d[i + 2] = d[i + 2]! * mul * 0.88;
  }
  g.putImageData(pix, 0, 0);
  return src;
}

/** Pre-bake a dark submerged blue cast of a boat hulk. */
/** `{key}_sink` (the boat-hulk submerged look) for any texture; baked on first use if not prebaked. Returns the sink key. */
export function ensureSinkTexture(textures: Phaser.Textures.TextureManager, key: string): string {
  const sink = `${key}_sink`;
  if (textures.exists(sink)) return sink;
  if (!textures.exists(key)) return key;
  const img = logicalCanvas(textures.get(key));
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  put(textures, sink, submergeTint(c), "generated");
  return sink;
}

/** Water colour `_sink` art is tinted toward: the current mission theme's (temperate by default). */
let sinkWater: RGB = [28, 61, 87];
/** Submerged look: luminance scaled toward the water colour, plus a lift of it. */
const SINK_GAIN = 1.275;
const SINK_LIFT = 0.25;

/** Point `_sink` art at a theme's water colour; re-bakes every existing `_sink` texture when it changes. */
export function setSinkWater(textures: Phaser.Textures.TextureManager, water: RGB): void {
  if (water.every((v, i) => Math.abs(v - sinkWater[i]!) < 0.5)) return;
  sinkWater = water;
  for (const key of textures.getTextureKeys()) {
    if (!key.endsWith("_sink")) continue;
    const base = key.slice(0, -"_sink".length);
    if (!textures.exists(base)) continue;
    const img = logicalCanvas(textures.get(base));
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")!.drawImage(img, 0, 0);
    put(textures, key, submergeTint(c), "generated");
  }
}

function submergeTint(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = copyCanvas(src);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, c.width, c.height);
  const d = pix.data;
  const [wr, wg, wb] = sinkWater;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    if (a < 8) continue;
    const lum = d[i]! * 0.28 + d[i + 1]! * 0.48 + d[i + 2]! * 0.24;
    d[i] = Math.min(255, lum * SINK_GAIN * (wr / 255) + wr * SINK_LIFT);
    d[i + 1] = Math.min(255, lum * SINK_GAIN * (wg / 255) + wg * SINK_LIFT);
    d[i + 2] = Math.min(255, lum * SINK_GAIN * (wb / 255) + wb * SINK_LIFT);
    d[i + 3] = Math.min(255, Math.round(a * 0.9));
  }
  g.putImageData(pix, 0, 0);
  return c;
}

/** Remove soft gray drop-shadow fringes baked into sprite art (keeps solid blade/metal pixels). */
function stripBakedDropShadow(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    // Opaque / near-opaque pixels are metal — never strip (dark olive blades are lum < 100).
    if (a >= 128) continue;
    if (a < 8) continue;
    const r = d[i]!;
    const gc = d[i + 1]!;
    const b = d[i + 2]!;
    const lum = 0.3 * r + 0.5 * gc + 0.2 * b;
    const chroma = Math.max(r, gc, b) - Math.min(r, gc, b);
    // Soft fringe only: translucent + dark + low chroma.
    if (lum < 120 && chroma < 40) d[i + 3] = 0;
  }
  g.putImageData(pix, 0, 0);
  return src;
}

function sliceGrid(src: HTMLCanvasElement, cols: number, rows: number): HTMLCanvasElement[] {
  const xs = gutterCuts(src, cols, "x");
  const ys = gutterCuts(src, rows, "y");
  const out: HTMLCanvasElement[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = xs[col]!;
      const y0 = ys[row]!;
      const w = xs[col + 1]! - x0;
      const h = ys[row + 1]! - y0;
      const c = document.createElement("canvas");
      c.width = Math.max(1, w);
      c.height = Math.max(1, h);
      c.getContext("2d", { willReadFrequently: true })!.drawImage(src, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
      out.push(trim(c));
    }
  }
  return out;
}

function gutterCuts(src: HTMLCanvasElement, cells: number, axis: "x" | "y"): number[] {
  const size = axis === "x" ? src.width : src.height;
  const other = axis === "x" ? src.height : src.width;
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height).data;
  const empty = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    let blank = 1;
    for (let j = 0; j < other; j++) {
      const x = axis === "x" ? i : j;
      const y = axis === "x" ? j : i;
      if (pix[(y * src.width + x) * 4 + 3]! >= 12) {
        blank = 0;
        break;
      }
    }
    empty[i] = blank;
  }
  const runs: { a: number; b: number }[] = [];
  let i = 0;
  while (i < size) {
    if (!empty[i]) {
      i++;
      continue;
    }
    const a = i;
    while (i < size && empty[i]) i++;
    if (i - a >= 8) runs.push({ a, b: i });
  }
  const interior = runs.filter((r) => r.a > 4 && r.b < size - 4);
  const cuts = [0];
  const used = new Set<number>();
  for (let c = 1; c < cells; c++) {
    const target = (size * c) / cells;
    let best = -1;
    let bd = 1e9;
    for (let ri = 0; ri < interior.length; ri++) {
      if (used.has(ri)) continue;
      const r = interior[ri]!;
      const d = Math.abs((r.a + r.b) / 2 - target);
      if (d < bd) {
        bd = d;
        best = ri;
      }
    }
    if (best < 0 || bd > size * 0.22) {
      const eq: number[] = [0];
      for (let k = 1; k < cells; k++) eq.push(((size * k) / cells) | 0);
      eq.push(size);
      return eq;
    }
    used.add(best);
    cuts.push(interior[best]!.a);
  }
  cuts.push(size);
  cuts.sort((a, b) => a - b);
  return cuts;
}

function splitRotorSheet(src: HTMLCanvasElement): HTMLCanvasElement[] {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const w = src.width;
  const h = src.height;
  const empty = new Uint8Array(w);
  for (let x = 0; x < w; x++) {
    let blank = 1;
    for (let y = 0; y < h; y++) {
      if (d[(y * w + x) * 4 + 3]! >= 12) {
        blank = 0;
        break;
      }
    }
    empty[x] = blank;
  }
  const mid = w / 2;
  // Only accept a gutter near the sheet center. Edge padding gutters (common on
  // hulk sheets where soft shadows bridge the two rotors) would otherwise "win"
  // and leave the right cell blank.
  const midBand = w * 0.22;
  let split = mid | 0;
  let best = 1e9;
  let found = false;
  let x = 0;
  while (x < w) {
    if (!empty[x]) {
      x++;
      continue;
    }
    const x0 = x;
    while (x < w && empty[x]) x++;
    const len = x - x0;
    if (len < 8) continue;
    const cx = x0 + len / 2;
    const dist = Math.abs(cx - mid);
    if (dist > midBand) continue;
    if (dist < best) {
      best = dist;
      split = x0;
      found = true;
    }
  }
  if (!found) split = mid | 0;
  const cut = (x0: number, x1: number) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, x1 - x0);
    c.height = h;
    c.getContext("2d", { willReadFrequently: true })!.drawImage(src, x0, 0, c.width, c.height, 0, 0, c.width, c.height);
    return trim(c, 14);
  };
  return [cut(0, split), cut(split, w)];
}

function insetHub(src: HTMLCanvasElement): { x: number; y: number } {
  const w = src.width;
  const h = src.height;
  const a = src.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const dist = new Float64Array(w * h);
  const inf = 1e9;
  let opaqueX = 0;
  let opaqueY = 0;
  let opaqueN = 0;
  for (let i = 0; i < w * h; i++) {
    const opaque = a[i * 4 + 3]! >= 12;
    dist[i] = opaque ? inf : 0;
    if (!opaque) continue;
    opaqueX += i % w;
    opaqueY += (i / w) | 0;
    opaqueN++;
  }
  const s2 = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!dist[i]) continue;
      let m = dist[i]!;
      if (x > 0) m = Math.min(m, dist[i - 1]! + 1);
      if (y > 0) m = Math.min(m, dist[i - w]! + 1);
      if (x > 0 && y > 0) m = Math.min(m, dist[i - w - 1]! + s2);
      if (x + 1 < w && y > 0) m = Math.min(m, dist[i - w + 1]! + s2);
      dist[i] = m;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!dist[i]) continue;
      let m = dist[i]!;
      if (x + 1 < w) m = Math.min(m, dist[i + 1]! + 1);
      if (y + 1 < h) m = Math.min(m, dist[i + w]! + 1);
      if (x + 1 < w && y + 1 < h) m = Math.min(m, dist[i + w + 1]! + s2);
      if (x > 0 && y + 1 < h) m = Math.min(m, dist[i + w - 1]! + s2);
      dist[i] = m;
    }
  }
  const centroidX = opaqueN ? opaqueX / opaqueN : w / 2;
  const centroidY = opaqueN ? opaqueY / opaqueN : h / 2;
  let best = -Infinity;
  let bx = w / 2;
  let by = h / 2;
  for (let i = 0; i < dist.length; i++) {
    const x = i % w;
    const y = (i / w) | 0;
    // Broad stylized blades can contain a larger inscribed circle than the
    // hub. Favor thick regions near the rotor's mass center so asymmetric
    // three-blade art still centers on its actual mechanical hub.
    const score = dist[i]! - Math.hypot(x - centroidX, y - centroidY) * 0.25;
    if (score <= best) continue;
    best = score;
    bx = x;
    by = y;
  }
  return { x: bx, y: by };
}

/**
 * Hub-centered square: mast at canvas middle, side = 2×max blade reach.
 * Spin blur and Phaser origin (0.5, 0.5) both assume this layout.
 */
function squareCenter(src: HTMLCanvasElement): HTMLCanvasElement {
  const hub = insetHub(src);
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  let reach = 1;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (d[(y * src.width + x) * 4 + 3]! < 12) continue;
      const dd = Math.hypot(x - hub.x, y - hub.y);
      if (dd > reach) reach = dd;
    }
  }
  const half = Math.ceil(reach + 10);
  const size = half * 2;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  c.getContext("2d", { willReadFrequently: true })!.drawImage(src, half - hub.x, half - hub.y);
  return c;
}

/** Tunable spin-disc bake: faint stamps both ways around the hub (`<-----|----->`). */
const ROTOR_SPIN_STAMPS = 20;
const ROTOR_SPIN_ARC_DEG = 30;

function copyCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  c.getContext("2d", { willReadFrequently: true })!.drawImage(src, 0, 0);
  return c;
}

/**
 * Radial smear for fast-spin rotors.
 * Sharp original stays at angle 0 (hub orientation); stamps fan equally ±arc/2
 * around the authored rotor center (not assumed image center).
 */
function radialStampBlur(
  src: HTMLCanvasElement,
  origin: { x: number; y: number } = { x: 0.5, y: 0.5 },
  stamps = ROTOR_SPIN_STAMPS,
  totalDeg = ROTOR_SPIN_ARC_DEG
): HTMLCanvasElement {
  const blade = matteMagenta(copyCanvas(src));
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  const cx = out.width * origin.x;
  const cy = out.height * origin.y;
  const halfArc = ((totalDeg * Math.PI) / 180) * 0.5;
  // Center of smear = original rotor orientation.
  g.globalAlpha = 1;
  g.drawImage(blade, 0, 0);
  const side = Math.max(1, Math.floor(stamps / 2));
  const alpha = 3.2 / Math.max(1, side);
  for (let i = 1; i <= side; i++) {
    const t = i / side;
    const ang = halfArc * t;
    for (const sign of [-1, 1] as const) {
      g.save();
      g.globalAlpha = alpha * (1 - t * 0.35);
      g.translate(cx, cy);
      g.rotate(sign * ang);
      g.drawImage(blade, -cx, -cy);
      g.restore();
    }
  }
  return out;
}

function rowStats(src: HTMLCanvasElement): { count: number; minx: number; maxx: number }[] {
  const g = src.getContext("2d", { willReadFrequently: true })!;
  const pix = g.getImageData(0, 0, src.width, src.height);
  const d = pix.data;
  const rows: { count: number; minx: number; maxx: number }[] = [];
  for (let y = 0; y < src.height; y++) {
    let count = 0;
    let minx = src.width;
    let maxx = 0;
    for (let x = 0; x < src.width; x++) {
      if (d[(y * src.width + x) * 4 + 3]! < 18) continue;
      count++;
      if (x < minx) minx = x;
      if (x > maxx) maxx = x;
    }
    rows.push({ count, minx, maxx });
  }
  return rows;
}

function cupolaOrigin(src: HTMLCanvasElement): { x: number; y: number } {
  const rows = rowStats(src);
  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  let sx = 0;
  let sy = 0;
  let wsum = 0;
  const y0 = (src.height * 0.4) | 0;
  for (let y = y0; y < rows.length; y++) {
    const r = rows[y]!;
    if (r.count < maxCount * 0.5) continue;
    const cx = (r.minx + r.maxx) / 2;
    sx += cx * r.count;
    sy += y * r.count;
    wsum += r.count;
  }
  if (wsum < 8) return { x: 0.5, y: 0.78 };
  return { x: sx / wsum / src.width, y: sy / wsum / src.height };
}

export function bakeShadows(textures: Phaser.Textures.TextureManager, key: string): void {
  const img = textures.get(key).getSourceImage() as CanvasImageSource;
  const { width: w, height: h } = textures.getFrame(key);
  const blurs = [0.2, 0.9, 1.8, 3.0];
  const dens = [0.88, 0.8, 0.74, 0.68];
  blurs.forEach((blur, i) => {
    const pad = Math.ceil(blur * 2) + 4;
    const c = document.createElement("canvas");
    c.width = w + pad * 2;
    c.height = h + pad * 2;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.filter = `blur(${blur}px)`;
    g.drawImage(img, pad, pad, w, h);
    g.filter = "none";
    const pix = g.getImageData(0, 0, c.width, c.height);
    const d = pix.data;
    const mul = dens[i]!;
    for (let p = 0; p < d.length; p += 4) {
      const a = d[p + 3]!;
      if (a < 8) continue;
      d[p] = 12;
      d[p + 1] = 10;
      d[p + 2] = 6;
      d[p + 3] = Math.min(200, a * mul);
    }
    g.putImageData(pix, 0, 0);
    put(textures, `${key}_sh${i}`, c, "generated");
  });
}

/** Soft white radial glow (`fx_glow`) — impact flashes, muzzle light, preview lights. Idempotent. */
export function ensureImpactGlow(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists("fx_glow")) return;
  const s = 96;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.2, "rgba(255,255,255,0.72)");
  grd.addColorStop(0.52, "rgba(255,255,255,0.2)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  textures.addCanvas("fx_glow", c);
  registerArt("fx_glow", "generated");
}

/** Bubble: no outline, a radial fade from clear centre to 50% at the edge (edge-biased), soft highlight. */
export function ensureBubbleTexture(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists("fx_bubble")) return;
  const s = 64;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const r = s / 2 - 1;
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, r);
  // Alpha ∝ t³: mostly clear, building up toward the rim.
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    grd.addColorStop(t, `rgba(225,242,255,${(0.5 * t * t * t).toFixed(3)})`);
  }
  g.fillStyle = grd;
  g.beginPath();
  g.arc(s / 2, s / 2, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.beginPath();
  g.arc(s * 0.36, s * 0.34, s * 0.11, 0, Math.PI * 2);
  g.fill();
  textures.addCanvas("fx_bubble", c);
  registerArt("fx_bubble", "generated");
}

/** Soft engine glow: top-middle = nozzle; short soft wash behind the flame root. */
export function ensureExhaustGlow(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists("fx_exhaust_glow")) {
    const src = textures.get("fx_exhaust_glow").getSourceImage() as { width?: number; height?: number };
    // Rebuild if an older bake is still cached.
    if (src.width === 32 && src.height === 28) return;
    textures.remove("fx_exhaust_glow");
  }
  // Compact soft blob under the nozzle — origin (0.5, 0); not a long plume.
  const w = 32;
  const h = 28;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const cx = w * 0.5;
  const cy = h * 0.22;
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.72)");
  grad.addColorStop(0.62, "rgba(255,255,255,0.22)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  textures.addCanvas("fx_exhaust_glow", c);
  registerArt("fx_exhaust_glow", "generated");
}

