/** Remote (drone / wingman / escort) catalog. */
import type { RemoteKind, RemoteDef, RemoteBehavior } from "../sim/remote";

const airEscort = {
  domain: "air", sensors: "shared", awareRange: 560,
} as const;
const groundGun = {
  domain: "ground", sensors: "local", fireCone: 0.22, closeFireFraction: 0.45,
} as const;

const cursorGuard = {
  ...groundGun,
  awareRange: 320, engageRange: 320,
  follow: { kind: "cursor", stop: 80, leash: 420 },
  attack: { kind: "circle", radius: 150 },
  drive: "proportional",
} satisfies RemoteBehavior;

/**
 * Remote lifecycle and reusable autopilot behaviors.
 * Hull / flight / default sockets come from `craftLook`.
 */
export const REMOTE_DEFS: Record<RemoteKind, Omit<RemoteDef, "kind">> = {
  drone: {
    name: "SPECTRE",
    life: 45,
    detonateDmg: 258,
    detonateBlast: 140,
    launchSpeed: 280,
    scale: 0.42,
    thermal: true,
    craftLook: "spectre",
    // Near-invisible to enemy sensors — only noticed at very close range.
    enemyAwareMul: 0.15,
  },
  wingman: {
    name: "SKIFF",
    life: 90,
    detonateDmg: 40,
    detonateBlast: 48,
    launchSpeed: 200,
    scale: 0.55,
    craftLook: "skiff",
    ai: {
      ...airEscort,
      follow: { kind: "leader", radius: 200, pursuit: 800 },
      attack: { kind: "pass", overshoot: 280, minRange: 55 },
      engageRange: 420, fireCone: 0.22, closeFireFraction: 0,
    },
    dockable: true,
    autoLaunch: true,
  },
  fighter: {
    name: "RAPTOR",
    life: 75,
    detonateDmg: 120,
    detonateBlast: 70,
    launchSpeed: 260,
    scale: 0.72,
    craftLook: "raptor",
    ai: {
      ...airEscort,
      follow: { kind: "host", radius: 240, pursuit: 800 },
      attack: { kind: "strafe", radius: 160, lean: 0.85 },
      engageRange: 520, fireCone: 0.7, closeFireFraction: 0.45,
    },
    pilotable: true,
    dockable: true,
    hostFace: true,
  },
  agv: {
    name: "HOUND",
    life: 600,
    detonateDmg: 180,
    detonateBlast: 90,
    launchSpeed: 220,
    scale: 0.44,
    craftLook: "hound",
    ai: cursorGuard,
    pilotable: true,
    dockable: true,
    antenna: { length: 11, aft: 1.8, stiffness: 28, damping: 2.8, yawWhip: 10, lag: 1.6 },
    hostEscort: { innerRadius: 220, outerRadius: 300 },
  },
  ground_escort: {
    name: "HUMVEE",
    life: 480,
    detonateDmg: 110,
    detonateBlast: 60,
    launchSpeed: 220,
    scale: 0.4,
    craftLook: "humvee",
    ai: {
      ...groundGun,
      awareRange: 480, engageRange: 420,
      follow: { kind: "escort", inner: 90, outer: 220 },
      attack: { kind: "screen", bias: 0.75, fraction: 0.5, standoff: 60, leash: 500 },
      drive: "wheeled", missionOrders: { stop: 80 },
    },
    // Live deployed units still count as available "ammo" on the HUD (dropped only on loss).
    dockable: true,
    unlimitedLife: true,
    antenna: { length: 9, aft: 1.6, stiffness: 26, damping: 2.6, yawWhip: 9, lag: 1.4 },
  },
  ugv: {
    name: "WOLF",
    // Heavier hull than the Hound's fantasy sci-fi loadout, but a lighter, no-frills
    // real-world weapons fit and no countermeasure — same manned/pilotable, mouse-park-
    // when-autonomous behavior as the Hound.
    life: 560,
    detonateDmg: 165,
    detonateBlast: 85,
    launchSpeed: 220,
    scale: 0.44,
    craftLook: "wolf",
    ai: cursorGuard,
    pilotable: true,
    dockable: true,
    hostEscort: { innerRadius: 220, outerRadius: 300 },
  },
};
