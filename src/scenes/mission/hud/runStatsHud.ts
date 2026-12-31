import type Phaser from "phaser";
import { DIFFICULTIES } from "../../../catalog/campaign";
import { formatDuration } from "../../../util/format";
import { type MissionScene } from "../../missionScene";

/** Top-center run tally: kills, collateral, flight time (subtle info text). */
export class RunStatsHud {
  txt!: Phaser.GameObjects.Text;
  private difficulty?: Phaser.GameObjects.Container;
  private kills = -1;
  private collateral = -1;
  private seconds = -1;

  constructor(readonly s: MissionScene) {}

  reset(): void {
    this.difficulty = undefined;
    this.kills = this.collateral = this.seconds = -1;
  }

  /** Bake the briefing shield once per difficulty, using the same 2×2 sheet order. */
  createDifficulty(): void {
    const { campaign, textures, add } = this.s;
    if (!campaign) return;
    const level = campaign.flight.difficulty;
    const key = "hud-patch-" + level;
    if (!textures.exists(key)) {
      const sheet = textures.get("difficulty-patches").getSourceImage() as HTMLImageElement;
      const cell = sheet.width / 2;
      const index = Object.keys(DIFFICULTIES).indexOf(level);
      const patch = textures.createCanvas(key, 32, 32)!;
      const g = patch.context;
      g.scale(0.32, 0.32);
      g.clip(new Path2D("M50 4L90 15V55L82 73 50 96 18 73 10 55V15Z"));
      g.imageSmoothingQuality = "high";
      g.drawImage(sheet, index % 2 * cell, Math.floor(index / 2) * cell, cell, cell, 0, 0, 100, 100);
      patch.refresh();
    }
    const badge = add.image(0, 0, key).setDisplaySize(24, 24);
    const label = add.text(14, 0, campaign.tuning.name.toUpperCase(), {
      fontFamily: "Share Tech Mono, monospace", fontSize: "12px", color: "#d3cbe7",
      stroke: "#12100c", strokeThickness: 3,
    }).setOrigin(0, 0.5).setAlpha(0.85);
    this.difficulty = add.container(0, 0, [badge, label]).setDepth(this.txt.depth);
    this.s.adoptHud(this.difficulty);
    this.s.markHudTree(this.difficulty);
    this.txt.x = -(36 + label.width) / 2;
  }

  sync(): void {
    const st = this.s.stats;
    const sec = Math.floor(st.timeFlown);
    if (st.kills === this.kills && st.collateral === this.collateral && sec === this.seconds) return;
    this.kills = st.kills;
    this.collateral = st.collateral;
    this.seconds = sec;
    this.txt.setText(`KILLS ${st.kills}   COLLATERAL ${st.collateral}   FLIGHT ${formatDuration(sec)}`);
    if (this.difficulty)
      this.difficulty.setPosition(this.txt.x + this.txt.width / 2 + 22, this.txt.y + this.txt.height / 2);
  }
}
