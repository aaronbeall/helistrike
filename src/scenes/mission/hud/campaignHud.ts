import { FlightChecklist } from "./objectiveCard";
import { CampaignRadio } from "./campaignRadio";
import type { MissionScene } from "../../missionScene";
import type { DesignedMission } from "../flow/designedMission";
import { setTextColor } from "../../../render/textStyle";

/** Commander transmissions and the optional target, independent of the required objective count. */
export class CampaignHud {
  readonly checklist?: FlightChecklist;
  private comms: CampaignRadio;
  private guide: Phaser.GameObjects.Text;
  private bonus: Phaser.GameObjects.Text;
  private refresh = 0;
  constructor(readonly s: MissionScene) {
    this.comms = new CampaignRadio(s);
    this.checklist = FlightChecklist.create(s);
    const fontFamily = "Share Tech Mono, monospace";
    this.bonus = s.add.text(20, 70, "", {
      fontFamily,
      fontSize: "14px",
      color: "#ffdb83",
      backgroundColor: "#101510dd",
      padding: { x: 7, y: 4 },
    });
    s.adoptHud(this.bonus);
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
      this.checklist?.hide();
      this.guide.setVisible(false);
      this.bonus.setVisible(false);
      return;
    }
    this.comms.draw(now);
    this.checklist?.draw(m, now);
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
    if (this.checklist) {
      this.bonus.setVisible(false);
      return;
    }
    const b = m.layout.plan.bonus;
    if (m.layout.plan.protectCivilians) {
      this.bonus.setText(m.bonus === false ? "× CIVILIAN LOSS" : "☆ PROTECT CIVILIANS");
      return;
    }
    if (!b) return;
    const target = m.live(b.group);
    if (m.bonus != null || !target) {
      setTextColor(this.bonus, m.bonus ? "#a6da94" : "#c4ad9c").setText(
        (m.bonus ? "★ " : "× ") + b.label + (m.bonus ? "  EARNED" : "  MISSED")
      );
      return;
    }
    const dx = target.x - this.s.player.x,
      dy = target.y - this.s.player.y;
    const bearing = (Math.round((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360;
    this.bonus.setText("☆ " + b.label + "   " + bearing + "°  " + Math.round(Math.hypot(dx, dy)) + "m");
  }
}
