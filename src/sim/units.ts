import { campaignEnemies } from "./campaignEnemies";
import { mountAt } from "../render/spritePose";
import Phaser from "phaser";
import { resolveSkin, type CamoKind } from "../render/camo";
import { nextId, stats, textureOf, type Unit } from "./combat";
import { specOf, spawnAngle, pickTroop, gunsOf, rollParts, crewOf, type UnitKind } from "./roster";
import { groundZ, sampleBiome, type WorldData } from "../worldgen/world";
import { themeOf } from "../worldgen/theme";
import { isUnitStructure } from "../worldgen/settlements";
import { CRUISE_AGL } from "./craft";

export function makeUnit(world: WorldData, kind: Unit["kind"], x: number, y: number, pinId?: number, pinMount?: number, mount?: string): Unit {
  const st = stats(kind);
  const sp = specOf(kind);
  const pool = campaignEnemies(world.layout?.plan.chapter);
  const parts = rollParts(kind, pool ? pool.weapon(kind, mount) : mount);
  const guns = gunsOf({ kind, parts });
  const ang = spawnAngle(kind);
  return {
    id: nextId(),
    kind,
    x,
    y,
    z: sp.aerial ? groundZ(world, x, y) + CRUISE_AGL : groundZ(world, x, y),
    vx: 0,
    vy: 0,
    angle: ang,
    turret: ang,
    health: st.health,
    max: st.health,
    dead: false,
    fireCd: Math.random(),
    burstLeft: 0,
    orbit: Math.random() * Math.PI * 2,
    rotor: 0,
    track: 0,
    turrets: guns.map(() => Math.random() * Math.PI * 2),
    muzzleT: 0,
    muzzleGun: 0,
    muzzleTip: 0,
    pinId,
    pinMount,
    parts,
    camo: unitCamo(kind, world, x, y),
  };
}

/** Camo a unit wears where it spawns (none unless its spec asks for it). */
function unitCamo(kind: UnitKind, world: WorldData, x: number, y: number): CamoKind | undefined {
  const camo = specOf(kind).camo;
  const pick =
    camo === "theater"
      ? themeOf(world.theme).camo.theater
      : camo === "biome"
        ? themeOf(world.theme).camo.biome[sampleBiome(world, x, y)]
        : camo?.[Math.floor(Math.random() * camo.length)];
  return pick === "none" ? undefined : pick;
}

/** Available buildings from the world's settlements, facing their layout. */
export function makeSettlementUnits(world: WorldData): Unit[] {
  const out: Unit[] = [];
  const pool = campaignEnemies(world.layout?.plan.chapter);
  for (const st of world.settlements) {
    let previous: Unit | undefined;
    for (const p of st.parts) {
      if (!isUnitStructure(p.kind) || (pool && !pool.allows(p.kind))) continue;
      const u = makeUnit(world, p.kind, p.x, p.y);
      u.angle = u.turret = p.rot;
      if (p.z != null) u.z = p.z;
      if (st.kind === "bridge") {
        u.bridge = { previous, halfX: Math.cos(p.rot) * p.l / 2, halfY: Math.sin(p.rot) * p.l / 2 };
        if (previous?.bridge) previous.bridge.next = u;
        previous = u;
      }
      out.push(u);
    }
  }
  return out;
}

/** Spawn a parked aircraft or posted crew attached to the host until release. */
export function spawnCrewFor(world: WorldData, textures: Phaser.Textures.TextureManager, host: Unit): Unit[] {
  const pad = specOf(host.kind);
  if (pad.launch) {
    const { kind, range, spool } = pad.launch;
    const craft = makeUnit(world, kind, host.x, host.y, host.id);
    craft.z = host.z + pad.height;
    craft.angle = host.angle;
    craft.launch = { range, spool, elapsed: 0, deck: craft.z };
    return [craft];
  }
  const crew = crewOf(host.kind);
  if (!crew?.mounts.length) return [];
  const tex = resolveSkin(textures, textureOf(host.kind), host.camo);
  const weights = campaignEnemies(world.layout?.plan.chapter)?.crew;
  const chance = crew.chance ?? 1;
  const out: Unit[] = [];
  for (let i = 0; i < crew.mounts.length; i++) {
    if (Math.random() >= chance) continue;
    const m = crew.mounts[i]!;
    const at = mountAt(textures, host, tex, m);
    out.push(makeUnit(world, pickTroop(Math.random, weights), at.x, at.y, host.id, i));
  }
  return out;
}

export function rollSoldierMood(u: Unit, flee: boolean): void {
  if (u.health <= 1 && u.health < u.max) {
    u.aiMood = undefined;
    return;
  }
  if (flee || u.health < u.max) {
    u.aiMood = "flee";
    u.moodT = 2.8 + Math.random() * 1.8;
    u.burstLeft = 0;
  } else {
    u.aiMood = "kite";
    u.moodT = 10 + Math.random() * 8;
  }
}
