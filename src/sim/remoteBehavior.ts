import type { Unit } from "./combat";
import type { AirBehavior, GroundBehavior, RemoteCraft, ScreenOrbit } from "./remote";

type Point = { x: number; y: number };
type GroundGoal = Point & { state: "PARKED" | "FOLLOW" | "ATTACK"; throttle: number };
type Flight = { heading: number; throttle: number; aim: Point; canShoot: boolean };

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function limit(value: number, max: number): number {
  return Math.min(max, Math.max(-max, value));
}

/** The same ring is used by the driver and the debug overlay. */
export function screenOrbit(out: Point & { radius: number }, anchor: Point, target: Point, cfg: ScreenOrbit): void {
  const dx = target.x - anchor.x, dy = target.y - anchor.y;
  const d = Math.hypot(dx, dy) || 1;
  out.x = anchor.x + dx * cfg.bias;
  out.y = anchor.y + dy * cfg.bias;
  out.radius = Math.min(d * cfg.fraction, Math.max(20, d * (1 - cfg.bias) - cfg.standoff));
}

function orbit(out: Point, center: Point, radius: number, angle: number): void {
  out.x = center.x + Math.cos(angle) * radius;
  out.y = center.y + Math.sin(angle) * radius;
}

function circle(out: GroundGoal, r: RemoteCraft, target: Point, radius: number, dt: number): void {
  const dx = r.x - target.x, dy = r.y - target.y;
  const dist = Math.hypot(dx, dy);
  if (dist < radius * 1.35) {
    const retreat = dist < radius * 0.75;
    orbit(out, r, 120, Math.atan2(dy, dx) + (retreat ? 0 : Math.PI / 2));
    out.throttle = retreat ? 0.65 : 0.5;
  } else {
    r.orbit = (r.orbit ?? 0) + dt * 0.9;
    orbit(out, target, radius, r.orbit + r.id * 0.7);
    out.throttle = 0.75;
  }
}

/** Choose a destination. Routing and hull steering consume it separately. */
export function groundGoal(
  out: GroundGoal, ring: Point & { radius: number }, r: RemoteCraft, cfg: GroundBehavior,
  anchor: Point, target: Unit | undefined, post: Point | undefined, dt: number
): void {
  const follow = cfg.follow;
  const d = Math.hypot(anchor.x - r.x, anchor.y - r.y);
  out.x = r.x;
  out.y = r.y;
  out.throttle = 0;
  out.state = "PARKED";
  if (post) {
    out.x = post.x;
    out.y = post.y;
    if (Math.hypot(post.x - r.x, post.y - r.y) > (cfg.missionOrders?.stop ?? 80)) {
      out.state = "FOLLOW";
      out.throttle = 1;
    }
    return;
  }
  if (target && (follow.kind !== "cursor" || d <= follow.leash)) {
    out.state = "ATTACK";
    const attack = cfg.attack;
    if (attack.kind === "circle") return circle(out, r, target, attack.radius, dt);
    screenOrbit(ring, anchor, target, attack);
    r.orbit = (r.orbit ?? 0) + dt * 0.9;
    orbit(out, ring, ring.radius, r.orbit + r.id * 0.7);
    const dx = out.x - anchor.x, dy = out.y - anchor.y;
    const reach = Math.hypot(dx, dy);
    if (reach > attack.leash) {
      out.x = anchor.x + dx * attack.leash / reach;
      out.y = anchor.y + dy * attack.leash / reach;
    }
    out.throttle = Math.hypot(out.x - r.x, out.y - r.y) < 40 ? 0.35 : 1;
    return;
  }

  const stop = follow.kind === "cursor" ? follow.stop : follow.inner;
  const start = follow.kind === "cursor" || r.nav?.follow ? stop : follow.outer;
  const speed = Math.hypot(r.vx, r.vy);
  if (d <= start) {
    if (speed > 12) out.throttle = -0.6;
    return;
  }
  out.state = "FOLLOW";
  out.x = anchor.x + (r.x - anchor.x) * stop / d;
  out.y = anchor.y + (r.y - anchor.y) * stop / d;
  out.throttle = 1;
  if (follow.kind === "cursor") {
    const coast = Math.max(90, r.spec.maxSpeed / Math.max(0.1, r.spec.drag ?? 1) * 1.8);
    const remain = d - stop;
    if (remain < coast) out.throttle = speed > remain / coast * r.spec.maxSpeed + 12 ? -0.6 : 0;
    else out.throttle = d < follow.leash ? 0.55 : 0.75;
  }
}

/** Fixed-forward run, outbound break and re-entry. */
function attackPass(out: Flight, r: RemoteCraft, target: Unit, speed: number, cfg: Extract<AirBehavior["attack"], { kind: "pass" }>): void {
  const dx = target.x - r.x, dy = target.y - r.y;
  const dist = Math.hypot(dx, dy);
  const ahead = dx * Math.cos(r.angle) + dy * Math.sin(r.angle);
  const lead = Math.min(0.45, Math.max(0.04, dist / Math.max(280, speed * 0.4)));
  out.aim.x = target.x + target.vx * lead;
  out.aim.y = target.y + target.vy * lead;
  out.heading = Math.atan2(out.aim.y - r.y, out.aim.x - r.x);
  out.throttle = 1;
  if (r.aiPass !== "break") {
    out.canShoot = ahead > 0 && dist > cfg.minRange;
    r.aiPass = ahead < -20 || (dist < 52 && ahead < 0) ? "break" : "run";
  } else if (dist < cfg.overshoot) {
    out.heading = r.angle + limit(wrap(Math.atan2(-dy, -dx) - r.angle), 0.55);
  } else {
    out.throttle = 0.95;
    if (ahead > Math.max(110, dist * 0.4) && Math.abs(wrap(out.heading - r.angle)) < 0.5) r.aiPass = "run";
  }
}

export function flightGoal(
  out: Flight, r: RemoteCraft, cfg: AirBehavior, anchor: Point, hostRadius: number,
  target: Unit | undefined, projectileSpeed: number, dt: number
): void {
  r.orbit = (r.orbit ?? 0) + dt * (target ? 1.05 : 0.85);
  out.canShoot = false;
  if (!target) {
    const radius = cfg.follow.radius + hostRadius;
    orbit(out.aim, anchor, radius + Math.sin(r.orbit * 0.55 + r.id) * 55, r.orbit);
    const dx = out.aim.x - r.x, dy = out.aim.y - r.y;
    const d = Math.hypot(dx, dy);
    out.heading = Math.atan2(dy, dx);
    out.throttle = d < 50 ? 0 : d > radius * 0.85 ? 1 : 0.35;
    return;
  }
  if (cfg.attack.kind === "pass") return attackPass(out, r, target, projectileSpeed, cfg.attack);
  orbit(out.aim, target, cfg.attack.radius, r.orbit + r.id * 0.7);
  const dx = out.aim.x - r.x, dy = out.aim.y - r.y;
  const path = Math.atan2(dy, dx);
  const aim = Math.atan2(target.y - r.y, target.x - r.x);
  out.heading = path + limit(wrap(aim - path), cfg.attack.lean);
  out.throttle = Math.hypot(dx, dy) < 40 ? 0.35 : 1;
  out.aim.x = target.x;
  out.aim.y = target.y;
  out.canShoot = true;
}
