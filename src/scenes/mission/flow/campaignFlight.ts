import { DIFFICULTIES, CHAPTERS } from "../../../catalog/campaign";
import { finishFlight } from "../../../persist/campaignStore";
import { paintTint, type CampaignFlight, type Debrief } from "../../../sim/campaign";
import { isNeutral } from "../../../sim/roster";
import type { Unit } from "../../../sim/combat";
import type { MissionScene } from "../../missionScene";

/** Applies sortie rules once per spawn and snapshots the verdict before the result stinger. */
export class CampaignSortie {
  readonly tuning;
  readonly tint;
  readonly id;
  private debrief?: Debrief;
  constructor(
    readonly s: MissionScene,
    readonly flight: CampaignFlight
  ) {
    this.tuning = DIFFICULTIES[flight.difficulty];
    this.id = CHAPTERS[flight.chapter]!.id;
    this.tint = paintTint(flight.paint);
  }
  scale(units: readonly Unit[]): void {
    if (this.tuning.armor === 1) return;
    for (const u of units)
      if (!isNeutral(u.kind)) {
        u.max *= this.tuning.armor;
        u.health *= this.tuning.armor;
      }
  }
  settle(won: boolean, reason: string): Debrief {
    if (this.debrief) return this.debrief;
    const stats = this.s.stats;
    stats.finish(won ? "succeeded" : "failed");
    // Count all spawned hostiles once, including units destroyed by allies or chain reactions.
    let remaining = 0;
    for (const u of this.s.units) if (!u.dead && !isNeutral(u.kind)) remaining++;
    this.debrief = finishFlight({
      remaining,
      ...this.flight,
      won,
      reason,
      seconds: stats.timeFlown,
      bonus: this.s.designed?.bonus === true,
      objectives: stats.objectives,
      kills: stats.kills,
      collateral: stats.collateral,
      ...stats.totals(),
    });
    return this.debrief;
  }
  end(won: boolean, reason: string): void {
    const debrief = this.settle(won, reason);
    this.s.over = true;
    this.s.flow.win = debrief.report.won;
    this.s.scene.start("campaign", { debrief });
  }
}
