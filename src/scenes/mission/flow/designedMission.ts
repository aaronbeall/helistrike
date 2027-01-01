import { exitApproach } from "../../../sim/navigation";
import { brokenMounts } from "../../../sim/fortifiedHull";
import { FieldTeam } from "./fieldTeam";
import { CampaignHud } from "../hud/campaignHud";
import type { MissionScene } from "../../missionScene";
import type { Unit } from "../../../sim/combat";
import { makeUnit, spawnCrewFor } from "../../../sim/units";
import { isNeutral } from "../../../sim/roster";
import { objectivesMet, type Group, type Layout, type Objective, type Point, type Trigger } from "../../../worldgen/design";
import { groundZ, WORLD } from "../../../worldgen/world";
import { SP_ANY } from "../world/spatial";

function near(p: Point, q: Point, r: number): boolean {
  return Math.hypot(p.x - q.x, p.y - q.y) <= r;
}

/** Authored sortie state, scripted arrivals, objective progress and base defense. */
export class DesignedMission {
  private targets = new Map<string, Objective>();
  private groups = new Map<string, Unit[]>();
  private fired = new Set<Trigger>();
  private timers = new Map<string, number>();
  private waveUnits: Unit[] = [];
  escortGoal?: Point;
  aboard = 0;
  private readonly teams = new Map<number, FieldTeam>();
  private courier?: FieldTeam;
  private readonly sweepTargets = new Map<string, Unit>();
  private readonly drawTeam = (team: FieldTeam) => team.draw();
  private cargo = -1;
  private port?: Point;
  private captureId = "";
  private lastStrike?: Unit;
  private hostiles = 0;
  private sweepShown = false;
  private pickups = new Map<string, { vehicle: Unit; passenger: Unit; phase: "parked" | "approach" | "boarding" | "escape" | "stranded" }>();
  private elapsed = 0;
  private radioTime = 0;
  private radioUntil = 0;
  private pendingCall = "";
  private callAt = 0;
  private waveDelay = 6;
  private remaining = 0;
  private cadence = 0;
  private entry = "";
  private score = 0;
  private text?: Phaser.GameObjects.Text;
  private campaignHud?: CampaignHud;
  readonly progress: { remaining: number; nextCheck: number; held: number; elapsed: number; hint: string }[];
  bonus?: boolean;
  private bonusTargets = new Map<Unit, boolean>();
  wave = 0;
  radio = "";

  constructor(
    readonly s: MissionScene,
    readonly layout: Layout
  ) {
    this.onUnitsAdded(s.units);
    for (const o of layout.plan.objectives) {
      this.targets.set(o.id, o);
      if (o.escort && !o.advance && "at" in o) {
        this.cargo = s.loadout.findIndex((w) => w.payload?.remote?.kind === "ground_escort");
        this.port = layout.points[o.at];
        this.captureId = o.id;
      }
    }
    this.progress = layout.plan.objectives.map((o, i) => {
      if (o.type === "land" && (o.board || o.handoff))
        this.teams.set(i, new FieldTeam(s, layout.points[o.at]!, o.board ?? o.handoff!, !!o.handoff));
      return { remaining: 0, nextCheck: 0, held: 0, elapsed: 0, hint: "" };
    });
    for (const g of layout.plan.groups) {
      if (!g.reserve) this.groups.set(g.id, []);
    }
    s.world.spawns.forEach((p, i) => {
      if (p.group) this.groups.get(p.group)!.push(s.units[i]!);
    });
    for (const g of layout.plan.groups) {
      if (!g.reserve) for (const u of this.groups.get(g.id)!) this.assignOrders(u, g);
    }
    for (const o of layout.plan.objectives) {
      if (o.type !== "intercept" || !o.pickup) continue;
      const vehicle = this.live(o.pickup.vehicle)!;
      const passenger = this.live(o.group)!;
      vehicle.scriptHold = passenger.scriptHold = true;
      this.pickups.set(o.id, { vehicle, passenger, phase: "parked" });
    }
    const bonus = layout.plan.bonus;
    if (bonus) {
      for (const u of this.groups.get(bonus.group)!) this.bonusTargets.set(u, true);
      for (const u of this.groups.get(bonus.before)!) this.bonusTargets.set(u, false);
    }
    if (s.campaign || layout.plan.commander) {
      this.campaignHud = new CampaignHud(s);
      return;
    }
    this.text = s.add
      .text(s.scale.width / 2, 100, "", {
        fontFamily: "Share Tech Mono, monospace",
        fontSize: "16px",
        color: "#ffe1a0",
        backgroundColor: "#14120ee8",
        padding: { x: 10, y: 5 },
        align: "center",
        wordWrap: { width: 540 },
      })
      .setOrigin(0.5, 0);
    s.adoptHud(this.text);
    this.say(layout.plan.briefing);
  }

  private say(message: string, priority = false): void {
    if (priority) this.pendingCall = "";
    this.radio = message;
    this.radioUntil = this.radioTime + 11;
    this.campaignHud?.radio(message, this.radioTime, priority);
    this.text?.setText(this.layout.plan.title + "   /   " + message).setVisible(true);
  }

  recall(): void {
    this.campaignHud?.recall(this.radioTime);
    if (this.text && this.radio) {
      this.radioUntil = this.radioTime + 11;
      this.text.setVisible(true);
    }
  }

  private order(u: Unit, route: string[], speed?: number): void {
    const path = route.map((id) => this.layout.points[id]!);
    const end = path[path.length - 1]!;
    if (end.exit) path.splice(path.length - 1, 0, exitApproach(end));
    u.orders = { path, index: 0, speed };
    u.angle = Math.atan2(path[0]!.y - u.y, path[0]!.x - u.x);
  }

  private assignOrders(u: Unit, g: Group): void {
    if (g.route?.length) this.order(u, g.route, g.speed);
    if (g.escort) {
      const anchor = this.layout.placements[g.escort]![0]!;
      u.escort = { group: g.escort, dx: u.x - anchor.x, dy: u.y - anchor.y };
    }
  }

  private spawn(id: string): void {
    if (this.groups.has(id)) return;
    const g = this.layout.plan.groups.find((g) => g.id === id)!;
    const units: Unit[] = [],
      crew: Unit[] = [];
    for (const p of this.layout.placements[id]!) {
      const u = makeUnit(this.s.world, p.kind, p.x, p.y, undefined, undefined, p.mount);
      u.hv = p.hv;
      if (p.hv && this.targets.get(p.hv)?.boss) {
        u.health = u.max *= 3;
        u.disabledGuns = 0;
      }
      if (p.angle != null) u.angle = u.turret = p.angle;
      this.assignOrders(u, g);
      units.push(u);
      crew.push(...spawnCrewFor(this.s.world, this.s.textures, u));
    }
    this.groups.set(id, units);
    this.s.addUnits(units.concat(crew));
  }

  deadCount(id: string): number {
    const units = this.groups.get(id);
    let count = 0;
    if (units) for (const u of units) if (u.dead) count++;
    return count;
  }

  live(id: string): Unit | undefined {
    const units = this.groups.get(id);
    if (units) for (const u of units) if (!u.dead) return u;
  }

  active(id: string): boolean {
    const o = this.targets.get(id);
    return !!o && !this.s.completedHv.has(id) && (!o.after || objectivesMet(this.s.completedHv, o.after));
  }

  target(id: string): Unit | undefined {
    const o = this.targets.get(id);
    if (o?.type === "clear") return this.sweepTargets.get(id);
    if (!o || !("group" in o)) return;
    const first = this.live(o.group);
    if (first || o.type !== "destroy" || !o.also) return first;
    for (const id of o.also) {
      const next = this.live(id);
      if (next) return next;
    }
  }

  marksTarget(id: string, unit: Unit): boolean {
    if (!this.active(id)) return false;
    const o = this.targets.get(id);
    return o?.type !== "destroy" || !o.also || this.target(id) === unit;
  }

  private dead(id: string): boolean {
    return this.groups.has(id) && !this.live(id);
  }

  onUnitsAdded(units: readonly Unit[]): void {
    if (!this.layout.plan.chapter) return;
    for (const u of units) if (!u.dead && !isNeutral(u.kind)) this.hostiles++;
  }

  private cleanSweep(ending: boolean): void {
    const plan = this.layout.plan;
    if (!plan.chapter || this.sweepShown || this.hostiles || this.s.over) return;
    // A quiet gap between scripted waves isn't a sweep.
    if (!ending) for (const t of plan.triggers) {
      if (!t.spawn || this.groups.has(t.spawn)) continue;
      if ("bonus" in t.when && this.bonus !== undefined && this.bonus !== t.when.bonus) continue;
      return;
    }
    this.sweepShown = true;
    this.s.flow.showStinger("CLEAN SWEEP", "100% OF HOSTILES ELIMINATED", 0xffce65, 2.6, undefined, undefined, "notice");
  }

  onDeath(u: Unit): void {
    if (this.layout.plan.chapter && !isNeutral(u.kind)) this.hostiles--;
    if (u.hv && this.active(u.hv)) this.lastStrike = u;
    const b = this.layout.plan.bonus;
    if (!b || this.bonus !== undefined) return;
    const target = this.bonusTargets.get(u);
    if (target === false) this.bonus = false;
    else if (target && this.dead(b.group)) {
      this.bonus = true;
      if (!this.s.over && !this.s.missionEndQueued) this.s.flow.bonusComplete(b.label);
    }
  }

  private nearGroup(id: string, radius: number): boolean {
    const units = this.groups.get(id);
    if (units) for (const u of units) if (!u.dead && near(this.s.player, u, radius)) return true;
    return false;
  }

  private triggers(): void {
    for (const t of this.layout.plan.triggers) {
      if (this.fired.has(t)) continue;
      const w = t.when;
      const fire =
        "bonus" in w
          ? this.bonus === w.bonus
          : "time" in w
            ? this.elapsed >= w.time
            : "enter" in w
              ? near(this.s.player, this.layout.points[w.enter]!, w.radius)
              : "objective" in w
                ? objectivesMet(this.s.completedHv, w.objective) && (!w.nearGroup || this.nearGroup(w.nearGroup.id, w.nearGroup.radius))
                : "dead" in w
                  ? this.dead(w.dead)
                  : this.elapsed >= (this.timers.get(w.timer) ?? Infinity);
      if (!fire) continue;
      this.fired.add(t);
      if (t.spawn) this.spawn(t.spawn);
      if (t.timer) this.timers.set(t.timer.id, this.elapsed + t.timer.seconds);
      const line = t.craftRadio?.[this.s.player.spec.kind] ?? t.radio;
      if (line && t.radioDelay) {
        this.pendingCall = line;
        this.callAt = this.elapsed + t.radioDelay;
      } else if (line) this.say(line, t.urgent ?? "objective" in w);
    }
  }

  escortAt(at: Point, radius: number): boolean {
    for (const r of this.s.remotes)
      if (
        !r.post && r.spec.kind === "ground_escort" &&
        !r.dock &&
        !r.detonate &&
        r.health > 0 &&
        (radius === Infinity || (!r.airborne && near(r, at, radius)))
      )
        return true;
    return false;
  }

  /** Dispatch on activation, then let the original target ride as pinned crew. */
  private pickup(o: Extract<Objective, { type: "intercept" }>): boolean {
    const trip = o.pickup!;
    const state = this.pickups.get(o.id)!;
    const { vehicle, passenger } = state;
    if (passenger.dead) {
      vehicle.scriptHold = false;
      vehicle.orders = undefined;
      return true;
    }
    if (vehicle.dead) {
      if (state.phase !== "stranded") {
        state.phase = "stranded";
        passenger.orders = undefined;
        passenger.scriptHold = true;
        if (trip.stranded) this.say(trip.stranded, true);
      }
      return false;
    }
    if (state.phase === "parked") {
      vehicle.scriptHold = false;
      this.order(vehicle, trip.approach, trip.speed);
      state.phase = "approach";
    } else if (state.phase === "boarding") {
      // Board within the vehicle avoidance buffer.
      if (near(passenger, vehicle, 65)) {
        passenger.orders = undefined;
        passenger.pinId = vehicle.id;
        passenger.scriptHold = true;
        vehicle.scriptHold = false;
        this.order(vehicle, trip.escape, trip.speed);
        state.phase = "escape";
        if (trip.boarded) this.say(trip.boarded, true);
      }
    } else if (vehicle.orders && vehicle.orders.index === vehicle.orders.path.length) {
      if (state.phase === "escape") this.s.flow.end(false, o.label + " ESCAPED");
      else {
        vehicle.scriptHold = true;
        passenger.scriptHold = false;
        passenger.orders = { boarding: true, path: [{ x: vehicle.x, y: vehicle.y }], index: 0, speed: 48 };
        state.phase = "boarding";
      }
    }
    return false;
  }

  private objective(o: Objective, i: number, dt: number): boolean {
    const s = this.s,
      p = this.progress[i]!;
    p.elapsed += dt;
    if (o.limit && p.elapsed > o.limit) {
      s.flow.end(false, o.label + " · TIME EXPIRED");
      return false;
    }
    if (o.type === "intercept" && o.pickup) return this.pickup(o);
    if ("group" in o) {
      const units = this.groups.get(o.group);
      if (o.type === "intercept" && units)
        for (const u of units) {
          if (!u.dead && u.orders && u.orders.index === u.orders.path.length) {
            s.flow.end(false, o.label + " ESCAPED");
            return false;
          }
        }
      if (o.boss && units) {
        const ship = units[0]!;
        const lost = brokenMounts(ship);
        if (!ship.dead && lost > (ship.disabledGuns ?? 0)) {
          ship.disabledGuns = lost;
          this.say(
            lost === ship.turrets.length
              ? "All guns offline. Hit the engine core!"
              : "Mount destroyed. " + (ship.turrets.length - lost) + " guns still firing.",
            true
          );
        }
      }
      if (o.type === "destroy" && o.also) {
        for (const id of o.also) if (!this.dead(id)) return false;
      }
      return this.dead(o.group);
    }
    const at = this.layout.points[o.at]!;
    if (o.type === "clear") {
      if (p.elapsed < p.nextCheck && !this.sweepTargets.get(o.id)?.dead) return false;
      p.nextCheck = p.elapsed + 0.35;
      const hits = o.radius === "map"
        ? s.spatial.near(WORLD / 2, WORLD / 2, WORLD, SP_ANY)
        : s.spatial.near(at.x, at.y, o.radius, SP_ANY);
      const current = this.sweepTargets.get(o.id);
      let nearest: Unit | undefined, distance = Infinity;
      p.remaining = 0;
      for (let k = 0; k < hits.n; k++) {
        const u = hits.at(k);
        if (u.dead || isNeutral(u.kind) || (o.radius !== "map" && !near(u, at, o.radius))) continue;
        p.remaining++;
        // Keep the current contact unless a challenger is at least 25% closer.
        const d = ((u.x - s.player.x) ** 2 + (u.y - s.player.y) ** 2) * (u === current ? 0.5625 : 1);
        if (d < distance) {
          nearest = u;
          distance = d;
        }
      }
      hits.done();
      if (nearest) this.sweepTargets.set(o.id, nearest);
      else this.sweepTargets.delete(o.id);
      return !nearest;
    }
    if (o.escort && o.type === "enter") return this.escortAt(at, o.radius);
    const inside = near(s.player, at, o.radius);
    const agl = s.player.z - groundZ(s.world, s.player.x, s.player.y);
    const steady = o.type !== "land" || Math.hypot(s.player.vx, s.player.vy) < 22;
    p.hint = !steady
      ? "BRAKE"
      : agl > (o.maxAgl ?? Infinity)
        ? "DESCEND · SHIFT"
        : o.escort && !this.escortAt(at, o.radius)
          ? "NEED HUMVEE"
          : "";
    if (o.type === "land" && (o.board || o.handoff)) {
      const team = this.teams.get(i)!;
      if ((!inside || p.hint) && !(o.handoff && team.departed)) return false;
      if (o.handoff && this.aboard + team.transferred < o.handoff) return false;
      const before = team.transferred;
      const done = team.advance(dt);
      if (done && o.handoff) this.courier = team;
      this.aboard += (team.transferred - before) * (o.handoff ? -1 : 1);
      p.hint = o.handoff ? "UNLOADING" : "BOARDING";
      return done;
    }
    if (o.type === "land" || o.type === "enter") return inside && !p.hint;
    p.held = inside && !p.hint ? p.held + dt : 0;
    return p.held >= (o.seconds ?? 1);
  }

  private defense(dt: number): void {
    const d = this.layout.plan.defense!;
    const base = this.live(d.base);
    if (!base) {
      this.s.flow.end(false, "BASE LOST  /  WAVE " + this.wave + "  /  " + this.score + " PTS");
      return;
    }
    for (let i = this.waveUnits.length - 1; i >= 0; i--) {
      const u = this.waveUnits[i]!;
      if (u.dead) {
        this.score += 100;
        this.waveUnits.splice(i, 1);
      } else if (near(u, base, d.breachRadius)) {
        this.s.destruction.destroyUnit(u, true, true);
        this.waveUnits.splice(i, 1);
        base.health -= base.max / 3;
        if (base.health < 1) {
          this.s.destruction.destroyUnit(base);
          this.s.flow.end(false, "BASE LOST  /  WAVE " + this.wave + "  /  " + this.score + " PTS");
          return;
        }
        this.say("Breach! Command post hit.");
      }
    }
    if (!this.remaining && !this.waveUnits.length) {
      if (this.waveDelay <= 0) this.waveDelay = d.interval;
      this.waveDelay -= dt;
      if (this.waveDelay > 0) return;
      this.entry = d.entries[this.wave % d.entries.length]!;
      this.wave++;
      this.remaining = Math.min(16, 1 + this.wave);
      this.cadence = 0;
      this.say("Wave " + this.wave + " from " + this.entry.toUpperCase());
    }
    if (this.remaining && (this.cadence -= dt) <= 0) {
      const p = this.layout.points[this.entry]!;
      const u = makeUnit(this.s.world, "tank", p.x, p.y);
      u.angle = Math.atan2(base.y - p.y, base.x - p.x);
      u.orders = { path: [base], index: 0 };
      this.waveUnits.push(u);
      this.s.addUnits([u]);
      this.remaining--;
      this.cadence = Math.max(1.5, 4 - this.wave * 0.25);
    }
  }

  tick(dt: number, wallDt: number): void {
    const s = this.s,
      plan = this.layout.plan;
    if (dt <= 0 || s.player.phase !== "flight" || s.missionEndQueued || s.over) return;
    this.elapsed += dt;
    this.radioTime += wallDt;
    if (this.courier?.driveHome(dt)) this.courier = undefined;
    if (plan.protectCivilians) this.bonus = s.stats.collateral === 0;
    if (
      this.port &&
      !s.completedHv.has(this.captureId) &&
      !s.fireControl.ammo[this.cargo] &&
      !this.escortAt(this.port, Infinity)
    ) {
      s.flow.end(false, "GROUND TEAM LOST");
      return;
    }
    if (this.pendingCall && this.elapsed >= this.callAt) this.say(this.pendingCall, true);
    if (this.radioTime >= this.radioUntil) this.text?.setVisible(false);
    this.triggers();
    if (plan.defense) this.defense(dt);
    const strike = this.lastStrike;
    this.lastStrike = undefined;
    let completed: Objective | undefined;
    for (let i = 0; i < plan.objectives.length && !s.over; i++) {
      const o = plan.objectives[i]!;
      if (!this.active(o.id)) continue;
      if (!this.objective(o, i, dt)) {
        if (s.over) return;
        continue;
      }
      s.completedHv.add(o.id);
      if (o.advance) this.escortGoal = this.layout.points[o.advance];
      s.stats.objective();
      // Credit early kills without replaying the camera cut later.
      if (plan.chapter && (!("group" in o) || strike?.hv === o.id)) completed = o;
      if (!this.campaignHud) this.say(o.label + " complete");
      this.triggers();
    }
    if (!plan.defense && !s.over && s.completedHv.size === plan.objectives.length) {
      this.cleanSweep(true);
      s.missionEndQueued = true;
      s.campaign?.settle(true, plan.title);
      s.flow.showStinger("MISSION COMPLETE", plan.title, 0xe8b84a, 4, undefined, () => s.flow.end(true), "dramatic");
    } else if (completed && !s.over) {
      const focus = "group" in completed && strike?.hv === completed.id ? { x: strike.x, y: strike.y, z: strike.z + 36 } : undefined;
      s.flow.objectiveComplete(completed.label, focus);
    }
    if (!s.missionEndQueued) this.cleanSweep(false);
  }

  teamAt(index: number): FieldTeam | undefined {
    return this.teams.get(index);
  }

  drawTeams(): void {
    if (this.teams.size) this.teams.forEach(this.drawTeam);
  }

  syncHud(): void {
    this.campaignHud?.draw(this, this.radioTime);
  }

  defenseStatus(): string {
    const d = this.layout.plan.defense;
    if (!d) return "";
    const base = this.live(d.base);
    const hp = base ? Math.ceil((100 * base.health) / base.max) : 0;
    const info =
      this.waveDelay > 0
        ? d.entries[this.wave % d.entries.length]!.toUpperCase() + " IN " + Math.ceil(this.waveDelay) + "s"
        : this.entry.toUpperCase() + "  /  " + (this.remaining + this.waveUnits.length) + " LEFT";
    return "BASE " + hp + "%   /   " + this.score + " PTS\nWAVE " + this.wave + "   " + info;
  }
}
