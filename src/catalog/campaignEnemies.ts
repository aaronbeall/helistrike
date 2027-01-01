import type { UnitKind } from "../sim/roster";

type Introduction = { units: UnitKind[]; tower?: ("arty" | "aa" | "sam")[]; boat?: ("cannon" | "aa" | "sam")[] };

// Flight order. Empty entries reuse earlier threats until new hulls are built.
export const ENEMY_DEBUTS: Record<string, Introduction> = {
  s1m1: {
    units: ["soldier", "truck", "tanker", "tank", "sam", "tower", "radar", "military_power_station", "military_pylon", "heli_small"],
    tower: ["arty", "sam"],
  },
  s1m2: { units: ["pickup", "gunner", "officer", "rpg", "boat", "lookout"], boat: ["cannon"] },
  s1m3: { units: ["motorcycle", "heli", "lav", "fob", "ammo_depot", "fuel_tank"], tower: ["aa"] },
  s1m4: { units: ["tent"] },
  s1m5: { units: ["mounted_mg", "ptboat", "bunker", "apc", "flak"] },
  s1m6: { units: ["hangar", "control_tower", "parked_bomber", "military_heli_platform"], boat: ["aa", "sam"] },
  s1m7: { units: ["battleship", "military_heli_platform_sea", "destroyer"] },
  s2m1: { units: [] },
  s2m2: { units: ["lav_aa", "mechanic", "barn"] },
  s2m3: { units: ["stinger"] },
  s2m4: { units: [] },
  s2m5: { units: ["heli_heavy"] },
  s2m6: { units: ["drone"] },
  s2m7: { units: [] },
  s3m1: { units: [] },
  s3m2: { units: [] },
  s3m3: { units: [] },
  s3m4: { units: [] },
  s3m5: { units: [] },
  s3m6: { units: [] },
  s3m7: { units: [] },
};
