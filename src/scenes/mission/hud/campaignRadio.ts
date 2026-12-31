import type { MissionScene } from "../../missionScene";

const RATE = 43;
const LINGER = 9;
const FADE = 0.16;
const TOP = 39;
const LINE = 16;
const MAX_ROWS = 4;
const HEIGHT = 28 + MAX_ROWS * LINE;
export const RADIO_BOTTOM = TOP + HEIGHT;

/** A transmission is rasterized once per line. Cropping reveals the letters during flight. */
export class CampaignRadio {
  private frame: Phaser.GameObjects.Rectangle;
  private portrait?: Phaser.GameObjects.Image;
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
    const frame = this.frame = s.add.rectangle(0, 0, 430, HEIGHT, 0x0e120f, 0.95).setOrigin(0.5, 0).setStrokeStyle(1, 0xb39b65, 0.7);
    const name = s.add.text(-141, 6, "CMDR. OKAFOR     /     TALON WING", {
      fontFamily,
      fontSize: "10px",
      color: "#ffc659",
    });
    this.rows = Array.from({ length: MAX_ROWS }, (_, i) =>
      s.add.text(-141, 20 + i * LINE, "", { fontFamily, fontSize: "14px", color: "#fff4d7", wordWrap: { width: 346 } })
    );
    this.panel = s.add.container(s.scale.width / 2, TOP, [frame, name, ...this.rows]).setVisible(false);
    if (s.textures.exists("okafor")) {
      this.portrait = s.add.image(-178, 0, "okafor");
      this.panel.add(this.portrait);
    }
    this.replay = s.add
      .text(s.scale.width / 2, 50, "[R] Replay radio", {
        fontFamily, fontSize: "11px", color: "#d2ceba", shadow: { offsetY: 1, color: "#000", blur: 3, fill: true },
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
    const height = 28 + LINE * Math.max(2, Math.min(MAX_ROWS, wrapped.length));
    this.frame.setSize(430, height);
    const size = Math.min(60, height - 10);
    this.portrait?.setY(height / 2).setDisplaySize(size, size);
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
