import type { Unit } from "../../../sim/combat";
import type { RemoteCraft } from "../../../sim/remote";
import { hostileUnit, remoteTargetable } from "../../../sim/targetRules";
import type { MissionScene } from "../../missionScene";

type Point = { x: number; y: number };
type Sensors = Pick<MissionScene, "player" | "remotes" | "spatial">;

function distanceSq(a: Point, b: Point): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function sharesSensors(r: RemoteCraft): boolean {
  return r.spec.ai?.sensors === "shared" && remoteTargetable(r);
}

function known(s: Sensors, u: Unit, radiusSq: number): boolean {
  if (distanceSq(s.player, u) <= radiusSq) return true;
  for (const r of s.remotes) if (sharesSensors(r) && distanceSq(r, u) <= radiusSq) return true;
  return false;
}

function contact(s: Sensors, at: Point, radius: number): boolean {
  const hits = s.spatial.near(at.x, at.y, radius);
  let found = false;
  for (let i = 0; i < hits.n; i++) {
    const u = hits.at(i);
    if (hostileUnit(u) && distanceSq(at, u) <= radius * radius) {
      found = true;
      break;
    }
  }
  hits.done();
  return found;
}

export function sensorContact(s: Sensors, radius: number): boolean {
  if (contact(s, s.player, radius)) return true;
  for (const r of s.remotes) if (sharesSensors(r) && contact(s, r, radius)) return true;
  return false;
}

export function inGunRange(r: RemoteCraft, u: Unit): boolean {
  const range = r.spec.ai?.engageRange ?? 0;
  return distanceSq(r, u) <= range * range;
}

/** Local vehicles search around themselves. Wingmen stay within their escort's pursuit area. */
export function acquireTarget(s: Sensors & Pick<MissionScene, "unitSim">, r: RemoteCraft, host?: Point): Unit | undefined {
  const spec = r.spec.ai;
  if (!spec) return;
  const aware = spec.awareRange;
  const awareSq = aware * aware;
  const center = host ?? r;
  const radius = host && spec.domain === "air" ? spec.follow.pursuit : aware;
  const radiusSq = radius * radius;
  const current = r.aiTargetId == null ? undefined : s.unitSim.unitById(r.aiTargetId);
  // Keep the whole attack pass intact. A tracking vehicle may switch to a closer firing solution.
  if (current && hostileUnit(current) && distanceSq(center, current) <= radiusSq &&
      (distanceSq(r, current) <= awareSq || (spec.sensors === "shared" && known(s, current, awareSq))) &&
      (host || inGunRange(r, current))) return current;

  let best: Unit | undefined;
  let bestSq = radiusSq;
  const hits = s.spatial.near(center.x, center.y, radius);
  for (let i = 0; i < hits.n; i++) {
    const u = hits.at(i);
    if (!hostileUnit(u)) continue;
    const d = distanceSq(r, u);
    if (d > bestSq || (host && distanceSq(host, u) > radiusSq)) continue;
    if (d > awareSq && !(spec.sensors === "shared" && known(s, u, awareSq))) continue;
    best = u;
    bestSq = d;
  }
  hits.done();
  if (r.aiTargetId !== best?.id) r.aiPass = undefined;
  r.aiTargetId = best?.id;
  return best;
}

export function ceaseFire(r: RemoteCraft): void {
  r.gunTargetId = undefined;
  r.aimHoldTargetId = undefined;
  r.aimHoldT = 0;
}
