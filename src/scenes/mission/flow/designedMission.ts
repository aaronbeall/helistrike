import { CampaignHud } from "../hud/campaignHud";
import type { MissionScene } from "../../missionScene";
import type { Unit } from "../../../sim/combat";
import { makeUnit, spawnCrewFor } from "../../../sim/units";
import { isNeutral } from "../../../sim/roster";
import type { Layout, Objective, Point, Trigger } from "../../../worldgen/design";
import { groundZ } from "../../../worldgen/world";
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
  private elapsed = 0;
  private radioUntil = 0;
  private refresh = 0;
  private waveDelay = 6;
  private remaining = 0;
  private cadence = 0;
  private entry = "";
  private score = 0;
  private text?: Phaser.GameObjects.Text;
  private campaignHud?: CampaignHud;
  readonly progress: { held: number; elapsed: number }[];
  bonus?: boolean;
  private bonusTargets = new Map<Unit, boolean>();
  wave = 0;
  radio = "";

  constructor(
    readonly s: MissionScene,
    readonly layout: Layout
  ) {
    for (const o of layout.plan.objectives) this.targets.set(o.id, o);
    this.progress = layout.plan.objectives.map(() => ({ held: 0, elapsed: 0 }));
    for (const g of layout.plan.groups) {
      if (!g.reserve) this.groups.set(g.id, []);
    }
    s.world.spawns.forEach((p, i) => {
      if (p.group) this.groups.get(p.group)!.push(s.units[i]!);
    });
    for (const g of layout.plan.groups) {
      if (!g.reserve && g.route?.length) for (const u of this.groups.get(g.id)!) this.order(u, g.route);
    }
    const bonus = layout.plan.bonus;
    if (bonus) {
      for (const u of this.groups.get(bonus.group)!) this.bonusTargets.set(u, true);
      for (const u of this.groups.get(bonus.before)!) this.bonusTargets.set(u, false);
    }
    if (s.campaign) {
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
    this.radio = message;
    this.radioUntil = this.elapsed + 6;
    this.campaignHud?.radio(message, this.elapsed, priority);
    this.text?.setText(this.layout.plan.title + "   /   " + message).setVisible(true);
  }

  private order(u: Unit, route: string[]): void {
    const path = route.map((id) => this.layout.points[id]!);
    u.orders = { path, index: 0 };
    u.angle = Math.atan2(path[0]!.y - u.y, path[0]!.x - u.x);
  }

  private spawn(id: string): void {
    if (this.groups.has(id)) return;
    const g = this.layout.plan.groups.find((g) => g.id === id)!;
    const units: Unit[] = [],
      crew: Unit[] = [];
    for (const p of this.layout.placements[id]!) {
      const u = makeUnit(this.s.world, p.kind, p.x, p.y);
      u.hv = p.hv;
      if (p.angle != null) u.angle = u.turret = p.angle;
      if (g.route?.length) this.order(u, g.route);
      units.push(u);
      crew.push(...spawnCrewFor(this.s.world, this.s.textures, u));
    }
    this.groups.set(id, units);
    this.s.addUnits(units.concat(crew));
  }

  live(id: string): Unit | undefined {
    const units = this.groups.get(id);
    if (units) for (const u of units) if (!u.dead) return u;
  }

  active(id: string): boolean {
    const o = this.targets.get(id);
    return !!o && !this.s.completedHv.has(id) && (!o.after || this.s.completedHv.has(o.after));
  }

  target(id: string): Unit | undefined {
    const o = this.targets.get(id);
    return o && "group" in o ? this.live(o.group) : undefined;
  }

  private dead(id: string): boolean {
    return this.groups.has(id) && !this.live(id);
  }

  onDeath(u: Unit): void {
    const b = this.layout.plan.bonus;
    if (!b || this.bonus !== undefined) return;
    const target = this.bonusTargets.get(u);
    if (target === false) this.bonus = false;
    else if (target && this.dead(b.group)) this.bonus = true;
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
                ? this.s.completedHv.has(w.objective)
                : "dead" in w
                  ? this.dead(w.dead)
                  : this.elapsed >= (this.timers.get(w.timer) ?? Infinity);
      if (!fire) continue;
      this.fired.add(t);
      if (t.spawn) this.spawn(t.spawn);
      if (t.timer) this.timers.set(t.timer.id, this.elapsed + t.timer.seconds);
      if (t.radio) this.say(t.radio, "bonus" in w);
    }
  }

  private objective(o: Objective, i: number, dt: number): boolean {
    const s = this.s,
      p = this.progress[i]!;
    p.elapsed += dt;
    if (o.limit && p.elapsed > o.limit) {
      s.flow.end(false, "TIME EXPIRED");
      return false;
    }
    if ("group" in o) {
      const units = this.groups.get(o.group);
      if (o.type === "intercept" && units)
        for (const u of units) {
          if (!u.dead && u.orders && u.orders.index === u.orders.path.length) {
            s.flow.end(false, "CONVOY ESCAPED");
            return false;
          }
        }
      return this.dead(o.group);
    }
    const at = this.layout.points[o.at]!;
    if (o.type === "clear") {
      const hits = s.spatial.near(at.x, at.y, o.radius, SP_ANY);
      let clear = true;
      for (let k = 0; k < hits.n; k++) {
        const u = hits.at(k);
        if (!u.dead && !isNeutral(u.kind) && near(u, at, o.radius)) {
          clear = false;
          break;
        }
      }
      hits.done();
      return clear;
    }
    const inside = near(s.player, at, o.radius);
    if (o.type === "enter") return inside;
    const agl = s.player.z - groundZ(s.world, s.player.x, s.player.y);
    p.held = inside && agl <= (o.maxAgl ?? Infinity) ? p.held + dt : 0;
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

  tick(dt: number): void {
    const s = this.s,
      plan = this.layout.plan;
    if (dt <= 0 || s.player.phase !== "flight" || s.missionEndQueued || s.over) return;
    this.elapsed += dt;
    if (this.elapsed >= this.radioUntil) this.text?.setVisible(false);
    this.triggers();
    if (plan.defense) this.defense(dt);
    for (let i = 0; i < plan.objectives.length && !s.over; i++) {
      const o = plan.objectives[i]!;
      if (s.completedHv.has(o.id) || (o.after && !s.completedHv.has(o.after))) continue;
      if (!this.objective(o, i, dt)) continue;
      s.completedHv.add(o.id);
      s.stats.objective();
      if (!this.campaignHud) this.say(o.label + " complete");
      this.triggers();
    }
    if (!plan.defense && !s.over && s.completedHv.size === plan.objectives.length) {
      s.missionEndQueued = true;
      s.campaign?.settle(true, plan.title);
      s.flow.showStinger("MISSION COMPLETE", plan.title, 0xe8b84a, 4, undefined, () => s.flow.end(true), "dramatic");
    }
  }

  syncHud(): void {
    const s = this.s,
      hud = s.cornerHud,
      plan = this.layout.plan;
    this.campaignHud?.draw(this, this.elapsed);
    if (s.time.now < this.refresh) return;
    this.refresh = s.time.now + 150;
    const d = plan.defense;
    if (d) {
      const base = this.live(d.base);
      const hp = base ? Math.ceil((100 * base.health) / base.max) : 0;
      const info =
        this.waveDelay > 0
          ? d.entries[this.wave % d.entries.length]!.toUpperCase() + " IN " + Math.ceil(this.waveDelay) + "s"
          : this.entry.toUpperCase() + "  /  " + (this.remaining + this.waveUnits.length) + " LEFT";
      hud.hvHud.setText("BASE " + hp + "%   /   " + this.score + " PTS\nWAVE " + this.wave + "   " + info);
      return;
    }
    const par = s.campaign
      ? this.elapsed < s.campaign.par
        ? "   PAR " + Math.ceil(s.campaign.par - this.elapsed) + "s"
        : "   OVER PAR"
      : "";
    hud.hvHud.setText(plan.title + "  " + s.completedHv.size + "/" + plan.objectives.length + par);
    for (let i = 0; i < plan.objectives.length; i++) {
      const o = plan.objectives[i]!,
        row = hud.hvRows[i]!;
      const done = s.completedHv.has(o.id);
      row.setVisible(hud.hvHud.visible && (!o.after || s.completedHv.has(o.after)));
      const target = "group" in o ? this.live(o.group) : this.layout.points[o.at];
      if (done || !target) {
        row.setText((done ? "OK  " : "WAIT  ") + o.label);
        continue;
      }
      const dx = target.x - s.player.x,
        dy = target.y - s.player.y;
      const angle = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
      const p = this.progress[i]!;
      const timer = o.limit ? "  " + Math.ceil(o.limit - p.elapsed) + "s" : "";
      const detail = o.type === "hold" ? "  " + p.held.toFixed(1) + "/" + (o.seconds ?? 1) + "s" : "";
      row.setText(o.label + "  " + angle + "°  " + Math.round(Math.hypot(dx, dy)) + "m" + detail + timer);
    }
  }
}
