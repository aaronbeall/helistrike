import { CampaignRadio } from "./campaignRadio";
import type { MissionScene } from "../../missionScene";
import type { DesignedMission } from "../flow/designedMission";

/** Commander transmissions and local approach guidance. */
export class CampaignHud {
  private comms: CampaignRadio;
  private guide: Phaser.GameObjects.Text;
  private refresh = 0;
  constructor(readonly s: MissionScene) {
    this.comms = new CampaignRadio(s);
    const fontFamily = "Share Tech Mono, monospace";
    this.guide = s.add
      .text(s.scale.width / 2, s.scale.height * 0.72, "", {
        fontFamily,
        fontSize: "16px",
        color: "#9ff0dc",
        backgroundColor: "#0e1919ec",
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    s.adoptHud(this.guide);
  }
  radio(line: string, now: number, priority = false) {
    this.comms.send(line, now, priority);
  }
  recall(now: number) {
    this.comms.recall(now);
  }
  draw(m: DesignedMission, now: number): void {
    if (this.s.missionEndQueued || this.s.over || this.s.player.phase === "dead") {
      this.comms.hide();
      this.guide.setVisible(false);
      return;
    }
    this.comms.draw(now);
    if (now < this.refresh) return;
    this.refresh = now + 0.15;
    this.guide.setVisible(false);
    for (let i = 0; i < m.layout.plan.objectives.length; i++) {
      const o = m.layout.plan.objectives[i]!;
      if ((o.type !== "hold" && o.type !== "land" && !(o.type === "enter" && o.maxAgl)) || !m.active(o.id)) continue;
      const at = m.layout.points[o.at]!,
        p = this.s.player,
        d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d > o.radius + 200) continue;
      const state = m.progress[i]!;
      const hint =
        d > o.radius ? "MOVE IN  ·  " + Math.ceil(d - o.radius) + " m" : state.held > 0 ? "HOLD POSITION" : state.hint;
      this.guide.setText(o.label + "   /   " + (o.type === "land" ? hint || "TOUCHDOWN" : hint)).setVisible(true);
      break;
    }
  }
}
