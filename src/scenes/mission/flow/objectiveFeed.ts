import { CHAPTERS } from "../../../catalog/campaign";
import type { Unit } from "../../../sim/combat";
import type { MissionScene } from "../../missionScene";

/** Adapts mission objectives to checklist rows and live navigation targets. */
export class ObjectiveFeed {
  readonly objectives: string[];
  readonly steps: string[][];
  readonly difficulty?: string;
  readonly bonus?: string;
  readonly defense: boolean;
  private readonly targets = new Map<string, Unit>();
  fraction = 0;
  detail = "";

  constructor(private readonly s: MissionScene) {
    const plan = s.world.layout?.plan;
    const sortie = CHAPTERS.find(c => c.id === plan?.chapter)?.sortie;
    this.difficulty = s.campaign?.tuning.name.toUpperCase();
    this.defense = !!plan?.defense;
    this.bonus = sortie?.bonus ?? (plan?.protectCivilians ? "Protect civilians" : plan?.bonus?.label);
    this.objectives = sortie?.objectives ?? s.world.hv.map(h => plan ? h.name : (h.kind === "officer" ? "Eliminate " : "Destroy ") + h.name);
    this.steps = sortie?.steps ?? s.world.hv.map(h => [h.id]);
    if (!plan) for (const u of s.units) if (u.hv) this.targets.set(u.hv, u);
  }

  active(id: string): boolean {
    if (this.s.designed) return this.s.designed.active(id);
    const target = this.targets.get(id);
    return !!target && !target.dead && !this.s.completedHv.has(id);
  }

  target(id: string): Unit | undefined {
    return this.s.designed ? this.s.designed.target(id) : this.targets.get(id);
  }

  get bonusState() {
    const m = this.s.designed;
    return m?.bonus && m.layout.plan.protectCivilians ? undefined : m?.bonus;
  }

  refresh(): void {
    const m = this.s.designed;
    if (!m) return;
    this.fraction = 0;
    if (this.defense) {
      this.detail = m.defenseStatus();
      return;
    }
    const plan = m.layout.plan;
    let detail = m.aboard ? m.aboard + " ABOARD" : "";
    for (let i = 0; i < plan.objectives.length; i++) {
      const o = plan.objectives[i]!;
      if (!m.active(o.id)) continue;
      const p = m.progress[i]!;
      if (o.type === "hold" && p.held > 0) {
        this.fraction = Math.min(1, p.held / (o.seconds ?? 1));
      }
      if (o.type === "clear" && p.remaining) detail += (detail ? "\n" : "") + o.label + " · " + p.remaining + " LEFT";
      if (o.escort && "at" in o && o.radius !== "map" && !m.escortAt(m.layout.points[o.at]!, o.radius))
        detail += (detail ? "\n" : "") + "NEED HUMVEE";
      if (!o.limit && !o.boss) continue;
      const time = o.limit ? " · " + Math.ceil(o.limit - p.elapsed) + "s" : "";
      let status = "";
      if (o.boss) {
        const ship = m.target(o.id)!;
        const guns = ship.turrets.length - (ship.disabledGuns ?? 0);
        status = " · " + (guns ? guns + " GUNS" : "CORE") + " " + Math.ceil((ship.health / ship.max) * 100) + "%";
      }
      detail += (detail ? "\n" : "") + o.label + time + status;
    }
    this.detail = detail;
  }
}
