import type { MissionScene } from "../../missionScene";
import type { DesignedMission } from "../flow/designedMission";
import { setTextColor } from "../../../render/textStyle";

/** Commander transmissions and the optional target, independent of the required objective count. */
export class CampaignHud {
  private panel: Phaser.GameObjects.Container;
  private message: Phaser.GameObjects.Text;
  private bonus: Phaser.GameObjects.Text;
  private until = 0;
  private queue: string[] = [];
  private refresh = 0;
  constructor(readonly s: MissionScene) {
    const fontFamily = "Share Tech Mono, monospace";
    const frame = s.add.rectangle(0, 0, 502, 78, 0x0e120f, 0.94).setStrokeStyle(1, 0xb39b65, 0.7);
    const face = s.add.image(-211, 0, "okafor").setDisplaySize(68, 68);
    const name = s.add.text(-163, -31, "CMDR. OKAFOR   /   TALON WING", {
      fontFamily,
      fontSize: "13px",
      color: "#ffc659",
    });
    this.message = s.add.text(-163, -10, "", {
      fontFamily,
      fontSize: "16px",
      color: "#fff4d7",
      wordWrap: { width: 404 },
      lineSpacing: 2,
    });
    this.panel = s.add.container(s.scale.width / 2, 82, [frame, face, name, this.message]).setVisible(false);
    s.adoptHud(this.panel);
    s.markHudTree(this.panel);
    this.bonus = s.add.text(20, 70, "", {
      fontFamily,
      fontSize: "14px",
      color: "#ffdb83",
      backgroundColor: "#101510dd",
      padding: { x: 7, y: 4 },
    });
    s.adoptHud(this.bonus);
  }
  radio(line: string, now: number, priority = false): void {
    if (priority) this.queue.length = 0;
    if (!priority && this.panel.visible && this.until > now) {
      if (this.queue.length < 2) this.queue.push(line);
      return;
    }
    this.until = now + 4.6;
    this.message.setText(line);
    this.panel.setVisible(true);
  }
  draw(m: DesignedMission, now: number): void {
    if (this.s.missionEndQueued || this.s.over || this.s.player.phase === "dead") {
      this.panel.setVisible(false);
      this.bonus.setVisible(false);
      return;
    }
    if (now >= this.until && this.panel.visible) {
      const line = this.queue.shift();
      if (line) this.radio(line, now);
      else this.panel.setVisible(false);
    }
    if (now < this.refresh) return;
    this.refresh = now + 0.15;
    const b = m.layout.plan.bonus;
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
