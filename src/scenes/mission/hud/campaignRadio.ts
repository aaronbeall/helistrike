import type { MissionScene } from "../../missionScene";

const RATE = 43;
const LINGER = 9;
const FADE = 0.16;
const CENTER_Y = 90;
export const RADIO_BOTTOM = CENTER_Y + 48;

/** A transmission is rasterized once per line. Cropping reveals the letters during flight. */
export class CampaignRadio {
  private panel: Phaser.GameObjects.Container;
  private replay: Phaser.GameObjects.Text;
  private rows: Phaser.GameObjects.Text[];
  private readonly restY: number;
  private entered = 0;
  private start = 0;
  private until = 0;
  private shown = -1;
  private length = 0;
  private pending = "";
  constructor(s: MissionScene) {
    const fontFamily = "Share Tech Mono, monospace";
    const frame = s.add.rectangle(0, 0, 500, 96, 0x0e120f, 0.95).setStrokeStyle(1, 0xb39b65, 0.7);
    const name = s.add.text(-154, -37, "CMDR. OKAFOR     /     TALON WING", {
      fontFamily,
      fontSize: "13px",
      color: "#ffc659",
    });
    this.rows = [0, 1, 2].map((i) =>
      s.add.text(-154, -17 + i * 19, "", { fontFamily, fontSize: "16px", color: "#fff4d7", wordWrap: { width: 382 } })
    );
    this.panel = s.add.container(s.scale.width / 2, CENTER_Y, [frame, name, ...this.rows]).setVisible(false);
    if (s.textures.exists("okafor")) this.panel.add(s.add.image(-201, 0, "okafor").setDisplaySize(76, 76));
    this.replay = s.add
      .text(s.scale.width / 2, 50, "[R] Replay radio", {
        fontFamily, fontSize: "13px", color: "#d2ceba", shadow: { offsetY: 1, color: "#000", blur: 3, fill: true },
      })
      .setOrigin(0.5).setAlpha(0.85).setVisible(false);
    s.adoptHud(this.replay);
    s.adoptHud(this.panel);
    this.restY = this.panel.y;
    s.markHudTree(this.panel);
  }
  hide() {
    this.panel.setVisible(false);
    this.replay.setVisible(false);
  }
  private open(now: number) {
    this.replay.setVisible(false);
    this.entered = now;
    this.panel.setVisible(true).setAlpha(0);
  }
  send(line: string, now: number, urgent: boolean) {
    if (!urgent && this.panel.visible && now < this.until) {
      this.pending = line;
      return;
    }
    this.open(now);
    this.pending = "";
    const wrapped = this.rows[0]!.getWrappedText(line);
    this.length = 0;
    for (let i = 0; i < this.rows.length; i++) {
      const text = wrapped[i]?.trim() ?? "";
      this.rows[i]!.setText(text).setCrop().setVisible(false);
      this.length += text.length;
    }
    this.shown = -1;
    this.start = now;
    this.until = now + this.length / RATE + LINGER;
  }
  recall(now: number) {
    if (!this.length) return;
    this.start = now - this.length / RATE - 1;
    this.until = now + LINGER;
    if (!this.panel.visible) this.open(now);
    this.draw(now);
  }
  draw(now: number) {
    if (!this.panel.visible) return;
    if (now >= this.until) {
      if (this.pending) this.send(this.pending, now, true);
      else {
        this.panel.setVisible(false);
        this.replay.setVisible(true);
        return;
      }
    }
    const t = Math.min(1, (now - this.entered) / FADE, (this.until - now) / FADE);
    const alpha = t * (2 - t);
    if (this.panel.alpha !== alpha) {
      this.panel.setAlpha(alpha);
      this.panel.y = this.restY - 10 * (1 - alpha);
    }
    const n = Math.min(this.length, Math.floor((now - this.start) * RATE));
    if (n === this.shown) return;
    this.shown = n;
    let remaining = n;
    for (const row of this.rows) {
      const size = row.text.length;
      if (!size) continue;
      row.setVisible(remaining > 0);
      if (remaining >= size) row.setCrop();
      else if (remaining > 0) row.setCrop(0, 0, Math.round((row.width * remaining) / size), row.height);
      remaining -= size;
    }
  }
}
