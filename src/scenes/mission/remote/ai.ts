import { remoteTargetable } from "../../../sim/targetRules";
import { flightGoal, groundGoal } from "../../../sim/remoteBehavior";
import { acquireTarget, ceaseFire, inGunRange, sensorContact } from "./targeting";
import Phaser from "phaser";
import { groundHull, settleGroundMove, turnsInPlace } from "../../../sim/navigation";
import { remoteAiStickAim, remoteControls } from "../../../sim/remoteRules";
import { GUN_STATION_TURN_RATE } from "../weapons/fireControl";
import { PLAYER_WPNS, type Unit } from "../../../sim/combat";
import { remoteSpecOf, type EscortNav, type EscortNavState, type RemoteCraft, type RemoteBehavior } from "../../../sim/remote";
import { isGroundVehicle, specOf } from "../../../sim/roster";
import { circumRadiusOf, closestOnFootprint, distToFootprint, footprintInto } from "../../../render/footprint";
import { craftAimsWithTurret, craftGunId, craftSocketBarrelCount, craftSocketFireCd } from "../../../sim/crafts";
import type { MissionScene } from "../../missionScene";

/** HUD wording for a ground autopilot's movement state. */
const NAV_STATUS: Record<EscortNavState, string> = {
  FOLLOW: "FOLLOWING",
  PARKED: "HOLDING",
  ATTACK: "ATTACKING",
  AVOID: "AVOIDING",
  REVERSE: "BACKING OUT",
};

const PROBE_STEPS = [0.4, 0.75, 1];
/** Auto-launch skips the bay until a remote has at least this battery fraction. */
const AUTO_LAUNCH_MIN_BATTERY = 0.25;

/** Shared autopilot, sensor-triggered deployment and terrain steering. */
export class RemoteAi {

  private readonly obstacle = { depth: 0, nx: 0, ny: 0, px: 0, py: 0 };
  private readonly controls = remoteControls();
  private readonly flight = { heading: 0, throttle: 0, canShoot: false, aim: { x: 0, y: 0 } };
  private readonly turret = { gunAim: this.flight.aim };
  private readonly goal: Parameters<typeof groundGoal>[0] = { x: 0, y: 0, throttle: 0, state: "PARKED" };
  private readonly ring = { x: 0, y: 0, radius: 0 };
  private readonly driveOptions = { syncGun: false };

  constructor(readonly s: MissionScene) {}

  tickRemoteAi(drone: RemoteCraft, dt: number): void {
    drone.gunTargetId = undefined;
    this.tickBehavior(drone, dt);
    if (drone.gunTargetId == null) ceaseFire(drone);
    drone.aiStatus = this.statusOf(drone);
  }

  /** HUD status from what the autopilot is doing this frame. */
  private statusOf(drone: RemoteCraft): string {
    if (drone.dock || drone.dockPending) return "RETURNING";
    if (this.s.nav.stuck(drone)) return "STUCK";
    if (drone.spec.ground && drone.nav) return NAV_STATUS[drone.nav.state];
    return drone.aiTargetId != null ? "ATTACKING" : "FOLLOWING";
  }

  private tickBehavior(r: RemoteCraft, dt: number): void {
    const cfg = r.spec.ai;
    if (!cfg) return;
    const host = this.escortHost(r);
    r.aiAnchor = cfg.follow.kind === "cursor" ? "mouse" : "host";
    const target = acquireTarget(this.s, r, cfg.domain === "air" ? host : undefined);
    if (cfg.domain === "ground") {
      const anchor = cfg.follow.kind === "cursor" ? this.s.worldPointer() : host;
      const post = r.post ?? (cfg.missionOrders ? this.s.designed?.escortGoal : undefined);
      groundGoal(this.goal, this.ring, r, cfg, anchor, target, post, dt);
      const idle = cfg.follow.kind === "cursor" ? Math.atan2(anchor.y - r.y, anchor.x - r.x) : r.angle;
      const want = target ? Math.atan2(target.y - r.y, target.x - r.x) : idle;
      r.gunAngle = craftAimsWithTurret(r.spec)
        ? Phaser.Math.Angle.RotateTo(r.gunAngle ?? r.angle, want, GUN_STATION_TURN_RATE * dt)
        : want;
      if (target && this.aligned(r, cfg, target, r.gunAngle, want)) this.fire(r, dt, target);
      this.driveGround(r, dt, cfg.drive === "wheeled");
    } else {
      const gun = target && cfg.attack.kind === "pass" ? craftGunId(r.spec) : undefined;
      const plan = this.flight;
      flightGoal(plan, r, cfg, host, host.spec.radius, target, gun ? PLAYER_WPNS[gun].speed : 900, dt);
      const strafe = !!target && cfg.attack.kind === "strafe";
      const before = r.angle;
      const { stick, aim } = remoteAiStickAim(r, plan.heading, plan.throttle, this.controls);
      this.s.remoteFleet.driveRemoteCraft(r, dt, stick, aim, strafe ? this.turret : this.driveOptions);
      if (!strafe) r.gunAngle = r.angle;
      if (target && plan.canShoot) {
        const want = strafe ? Math.atan2(target.y - r.y, target.x - r.x) : plan.heading;
        if (this.aligned(r, cfg, target, strafe ? r.angle : before, want)) this.fire(r, dt, target, plan.aim);
      }
      const band = host.z + Phaser.Math.Clamp(r.spec.cruiseAgl - 30, -20, 40);
      r.vz += (band - r.z) * 1.8 * dt;
      r.vz *= Math.pow(0.25, dt);
    }
    if (r.spec.dockable && !r.spec.unlimitedLife && r.life < 8 && this.s.remoteFleet.remoteNearHost(r)) r.dock = true;
  }

  escortHost(r: RemoteCraft) {
    if (r.spec.ai?.follow.kind === "leader") {
      for (const other of this.s.remotes)
        if (other !== r && other.spec.ai?.follow.kind === "host" && remoteTargetable(other)) return other;
    }
    return this.s.player;
  }

  private aligned(r: RemoteCraft, cfg: RemoteBehavior, target: Unit, angle: number, want: number): boolean {
    const close = cfg.engageRange * cfg.closeFireFraction;
    return Math.abs(Phaser.Math.Angle.Wrap(angle - want)) < cfg.fireCone ||
      (target.x - r.x) ** 2 + (target.y - r.y) ** 2 < close * close;
  }

  private fire(drone: RemoteCraft, dt: number, target: Unit, aim: { x: number; y: number } = target): void {
    if (!inGunRange(drone, target) || !this.s.remoteBody.canFire(drone)) return;
    drone.gunTargetId = target.id;
    this.s.remoteBody.fireRemoteGun(drone, dt, aim, target.id);
  }

  tickAutoLaunch(): void {
    const h = this.s.player;
    if (h.phase !== "flight" || !this.s.fireControl.canFire) return;
    for (let slot = 0; slot < this.s.loadout.length; slot++) {
      const remote = this.s.loadout[slot]?.payload?.remote;
      if (remote && remoteSpecOf(remote.kind).autoLaunch) this.tryLaunch(slot);
    }
  }

  private tryLaunch(slot: number): void {
    if (this.s.fireControl.weaponSlotDisabled(slot) || !this.s.fireControl.hasAmmo(slot)) return;
    const h = this.s.player;
    const spec = this.s.loadout[slot]!;
    const remoteFlags = remoteSpecOf(spec.payload!.remote!.kind);
    const n = craftSocketBarrelCount(h.spec, slot);
    const cds =
      this.s.fireControl.stationFireCd[slot] ??
      (this.s.fireControl.stationFireCd[slot] = Array.from({ length: n }, () => 0));
    if ((cds[0] ?? 0) > 0) return;
    // Launch picks the fullest bay remote — hold the scramble while even that one is low.
    if (remoteFlags.dockable && !remoteFlags.unlimitedLife) {
      const lifeMax = Math.max(0.1, spec.payload!.remote!.duration);
      let best = 0;
      for (const b of this.s.remoteFleet.bayRoster(slot)) best = Math.max(best, b.life);
      if (best / lifeMax < AUTO_LAUNCH_MIN_BATTERY) return;
    }

    const aware = remoteFlags.ai?.awareRange ?? 560;
    if (!sensorContact(this.s, aware)) return;

    const cd = craftSocketFireCd(spec.fireCd, h.spec, slot);
    cds[0] = cd;
    if (h.weapon === slot) h.fireCd = Math.max(h.fireCd, cd);
    this.s.fireControl.firePlayerWeapon(slot, spec, this.s.worldPointer());
  }

  private considerObstacle(depth: number, nx: number, ny: number, px: number, py: number): void {
    const hit = this.obstacle;
    if (depth <= hit.depth) return;
    hit.depth = depth;
    hit.nx = nx;
    hit.ny = ny;
    hit.px = px;
    hit.py = py;
  }

  private considerCircle(x: number, y: number, reach: number, cx: number, cy: number, cr: number): void {
    const dx = x - cx, dy = y - cy;
    const d = Math.hypot(dx, dy);
    const nx = d > 1e-6 ? dx / d : 1;
    const ny = d > 1e-6 ? dy / d : 0;
    this.considerObstacle(reach + cr - d, nx, ny, cx + nx * cr, cy + ny * cr);
  }

  /** Deepest solid ground obstacle overlapping a circle (vehicles, buildings, ground remotes, landed player). */
  groundObstacleAt(
    self: RemoteCraft,
    x: number,
    y: number,
    r: number,
    pad = 0
  ): { depth: number; nx: number; ny: number; px: number; py: number } | null {
    this.obstacle.depth = 0;
    const nearby = this.s.spatial.near(x, y, r + pad + 2);
    for (let qi = 0; qi < nearby.n; qi++) {
      const o = nearby.at(qi);
      if (o.dead || o.pinId != null) continue;
      const osp = specOf(o.kind);
      if (osp.aerial || osp.water || osp.behavior === "patrol_boat") continue;
      if (!(osp.building || osp.behavior === "static_hold" || isGroundVehicle(o.kind))) continue;
      const dx = x - o.x;
      const dy = y - o.y;
      const maxR = circumRadiusOf(o.kind) + r + pad + 2;
      if (dx * dx + dy * dy > maxR * maxR) continue;
      const fp = footprintInto(o, 0, 1);
      const d = distToFootprint(x, y, fp);
      if (d >= r + pad) continue;
      const cp = closestOnFootprint(x, y, fp);
      const cdx = x - cp.x;
      const cdy = y - cp.y;
      const cd = Math.hypot(cdx, cdy);
      if (cd > 1e-6) this.considerObstacle(r + pad - d, cdx / cd, cdy / cd, cp.x, cp.y);
      else {
        const dd = Math.hypot(dx, dy) || 1;
        this.considerObstacle(r + pad, dx / dd, dy / dd, o.x, o.y);
      }
    }
    nearby.done();
    for (const q of this.s.remotes) {
      if (q === self || !q.spec.ground || q.detonate || q.dock || q.airborne) continue;
      this.considerCircle(x, y, r + pad, q.x, q.y, q.spec.radius);
    }
    if (this.s.player.phase !== "flight") this.considerCircle(x, y, r + pad, this.s.player.x, this.s.player.y, this.s.player.spec.radius);
    return this.obstacle.depth > 0 ? this.obstacle : null;
  }

  /** Push a ground remote out of solids and cancel velocity into them; returns total penetration. */
  resolveGroundRemote(drone: RemoteCraft): number {
    const r = drone.spec.radius;
    const x0 = drone.x;
    const y0 = drone.y;
    let total = 0;
    for (let i = 0; i < 3; i++) {
      const hit = this.groundObstacleAt(drone, drone.x, drone.y, r);
      if (!hit) break;
      drone.x += hit.nx * hit.depth;
      drone.y += hit.ny * hit.depth;
      const vn = drone.vx * hit.nx + drone.vy * hit.ny;
      if (vn < 0) {
        drone.vx -= hit.nx * vn;
        drone.vy -= hit.ny * vn;
      }
      total += hit.depth;
    }
    settleGroundMove(this.s.world, drone, x0, y0, this.s.nav.onDeck, groundHull(drone));
    return total;
  }

  /** Heading toward (tx, ty) along the shared ground route (wades shallows, uses bridges); jams detected by `s.nav`. */
  private routedWant(drone: RemoteCraft, tx: number, ty: number, dt: number): number {
    const mode = this.s.nav.modeOf(drone);
    const r = this.s.nav.route(drone, tx, ty, mode, dt);
    const p = this.s.nav.repel(drone, r.x, r.y, mode);
    return Math.atan2(p.y - drone.y, p.x - drone.x);
  }

  /**
   * Look ahead along the heading for buildings, statics, vehicles and other remotes; returns the heading to steer
   * (an away-turn while blocked, held briefly after). Shared by every ground-remote autopilot; state + debug in `drone.nav`.
   */
  avoidSolids(drone: RemoteCraft, want: number, moving: boolean, dt: number): number {
    const nav = groundNav(drone);
    const r = drone.spec.radius;
    const ca = Math.cos(drone.angle);
    const sa = Math.sin(drone.angle);
    const spd = Math.hypot(drone.vx, drone.vy);
    nav.probeHit = false;
    nav.probeX = drone.x + ca * (r + 22);
    nav.probeY = drone.y + sa * (r + 22);
    if (moving || spd > 20) {
      const look = r + 22 + spd * 0.55;
      nav.probeX = drone.x + ca * look;
      nav.probeY = drone.y + sa * look;
      for (const f of PROBE_STEPS) {
        const hit = this.groundObstacleAt(drone, drone.x + ca * look * f, drone.y + sa * look * f, r, 4);
        if (!hit) continue;
        const side = -(hit.px - drone.x) * sa + (hit.py - drone.y) * ca;
        const goalSide = Math.sign(Phaser.Math.Angle.Wrap(want - drone.angle)) || 1;
        nav.avoidOs = Math.abs(side) < r * 0.3 ? -goalSide : Math.sign(side);
        nav.avoidT = 0.35;
        nav.probeHit = true;
        nav.probeX = drone.x + ca * look * f;
        nav.probeY = drone.y + sa * look * f;
        break;
      }
    }
    if (!nav.probeHit && nav.avoidT <= 0) return want;
    nav.avoidT = Math.max(0, nav.avoidT - dt);
    return drone.angle - nav.avoidOs * (nav.probeHit ? 1.0 : 0.5);
  }

  private driveGround(drone: RemoteCraft, dt: number, wheeled: boolean): void {
    const { x: goalX, y: goalY, state, throttle } = this.goal;
    const want = state === "PARKED" ? drone.angle : throttle > 0
      ? this.routedWant(drone, goalX, goalY, dt)
      : Math.atan2(goalY - drone.y, goalX - drone.x);
    const nav = groundNav(drone);
    const spd = Math.hypot(drone.vx, drone.vy);
    const moving = throttle > 0.2;
    nav.follow = state === "FOLLOW";
    nav.goalX = goalX;
    nav.goalY = goalY;
    nav.rawWant = want;

    let stick: { up: boolean; down: boolean; left: boolean; right: boolean };
    let aim: { x: number; y: number };
    if (!turnsInPlace(drone) && this.s.nav.stuck(drone)) {
      // Shared jam recovery; wheeled hulls back out (`want` points at the open cell the router picked).
      nav.state = "REVERSE";
      nav.steerWant = drone.angle;
      nav.throttle = -1;
      ({ stick, aim } = backOut(drone, want, this.controls));
    } else {
      let thr = throttle;
      const steerWant = wheeled || moving ? this.avoidSolids(drone, want, moving, dt) : want;
      nav.state = steerWant !== want ? "AVOID" : state;
      if (wheeled && moving) {
        // Keep rolling so the wheels can turn; coast (never stop) when the heading error is large.
        const err = Math.abs(Phaser.Math.Angle.Wrap(steerWant - drone.angle));
        thr = (err > 1.0 || nav.probeHit) && spd > 60 ? 0 : 1;
      } else if (wheeled && thr >= -0.2 && spd < 12) {
        drone.vx *= Math.pow(0.02, dt);
        drone.vy *= Math.pow(0.02, dt);
      }
      nav.steerWant = steerWant;
      nav.throttle = thr;
      ({ stick, aim } = remoteAiStickAim(drone, steerWant, thr, this.controls));
    }
    nav.steer = stick.right ? 1 : stick.left ? -1 : 0;

    this.s.remoteFleet.driveRemoteCraft(drone, dt, stick, aim, this.driveOptions);
  }

}

/** Reverse with the rear swinging toward `toward` (car steering flips while rolling backward). */
function backOut(drone: RemoteCraft, toward: number, controls: ReturnType<typeof remoteControls>): ReturnType<typeof remoteAiStickAim> {
  const out = remoteAiStickAim(drone, drone.angle, -1, controls);
  const err = Phaser.Math.Angle.Wrap(toward + Math.PI - drone.angle);
  out.stick.left = err > 0.06;
  out.stick.right = err < -0.06;
  return out;
}

/** Ground-remote movement state (avoidance + debug readout), created on first use. */
function groundNav(drone: RemoteCraft): EscortNav {
  return (drone.nav ??= {
    state: "PARKED",
    follow: false,
    goalX: drone.x,
    goalY: drone.y,
    rawWant: drone.angle,
    steerWant: drone.angle,
    probeX: drone.x,
    probeY: drone.y,
    probeHit: false,
    throttle: 0,
    steer: 0,
    avoidT: 0,
    avoidOs: 0,
  });
}
