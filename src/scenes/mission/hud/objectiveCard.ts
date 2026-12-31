import { RADIO_BOTTOM } from "./campaignRadio";
import { setTextColor } from "../../../render/textStyle";
import type { MissionScene } from "../../missionScene";
import type { ObjectiveFeed } from "../flow/objectiveFeed";

type Text = Phaser.GameObjects.Text;
const GOLD = "#ffc659", GREEN = "#a8cf97", WHITE = "#f5f0dd", MUTED = "#bab8a4";
const WIDTH = 300;

/** Shared flight objectives and progress, owned by the same HUD camera as the flight instruments. */
export class FlightChecklist {
  private panel: Phaser.GameObjects.Container;
  private card: Phaser.GameObjects.Container;
  private strip: Phaser.GameObjects.Container;
  private icons: Text[];
  private star?: Text;
  private alert: Text;
  private frame: Phaser.GameObjects.Rectangle;
  private ring: Phaser.GameObjects.Graphics;
  private counter: Text;
  private rows: Text[];
  private bonus?: Text;
  private action: Text;
  private fill = -1;
  private refresh = 0;

  private count?: Text;
  private completed = -1;

  get bottom(): number {
    return this.strip.visible ? 82 + (this.alert.visible ? 4 + this.alert.height : 0) : 51 + this.frame.height;
  }

  constructor(private s: MissionScene, private feed: ObjectiveFeed) {
    const w = s.scale.width;
    this.panel = s.add.container(0, 0);
    const card = this.card = s.add.container(w - WIDTH - 15, 51);
    this.frame = s.add.rectangle(0, 0, WIDTH, 1, 0x0c110f, 0.91).setOrigin(0).setStrokeStyle(1, 0xb39b65, 0.55);
    card.add(this.frame);
    const fontFamily = "Share Tech Mono, monospace";
    const line = (x: number, y: number, value: string, color: string, fontSize = 12) => {
      const text = s.add.text(x, y, value, { fontFamily, fontSize, color, wordWrap: { width: WIDTH - x - 10 } });
      card.add(text);
      return text;
    };
    line(12, 9, feed.defense ? "BASE DEFENSE" : "[O] OBJECTIVES", GOLD);
    if (!feed.defense) {
      const right = line(12, 9, "", MUTED).setOrigin(1, 0).setX(WIDTH - 12);
      if (feed.difficulty) right.setText(feed.difficulty);
      else this.count = right;
    }
    let y = 30;
    this.rows = feed.objectives.map((label) => {
      const row = line(12, y, "◇ " + label, MUTED);
      y += row.height + 5;
      return row;
    });
    if (feed.bonus) {
      this.bonus = line(12, y, "☆ " + feed.bonus, GOLD);
      y += this.bonus.height + 10;
    } else y += 5;
    this.frame.setSize(WIDTH, y);
    this.action = line(12, y, "", "#9fe7d8");
    const holdY = s.scale.height * 0.72 + 48;
    this.ring = s.add.graphics({ x: w / 2, y: holdY }).setVisible(false);
    this.counter = s.add.text(w / 2, holdY, "HOLD", { fontFamily, fontSize: 12, color: WHITE }).setOrigin(0.5).setVisible(false);
    const extra = feed.difficulty ? 64 : 0;
    const width = extra + (feed.bonus ? 68 : 48) + this.rows.length * 21;
    this.strip = s.add.container(w - width - 15, 51).setVisible(false);
    this.strip.add(s.add.rectangle(0, 0, width, 31, 0x0c110f, 0.91).setOrigin(0).setStrokeStyle(1, 0xb39b65, 0.55));
    const icon = (x: number, value: string, color: string, fontSize = 17) => {
      const text = s.add.text(x, 15, value, { fontFamily, fontSize, color }).setOrigin(0.5);
      this.strip.add(text);
      return text;
    };
    icon(20, "[O]", MUTED, 12);
    this.icons = this.rows.map((_, i) => icon(48 + i * 21, "◇", MUTED));
    if (feed.bonus) this.star = icon(width - extra - 17, "☆", GOLD);
    if (feed.difficulty) icon(width - 37, feed.difficulty, MUTED, 12);
    this.alert = s.add.text(width, 35, "", {
      fontFamily, fontSize: 12, color: "#9fe7d8", backgroundColor: "#0c110f", padding: { x: 6, y: 3 },
    }).setOrigin(1, 0).setVisible(false);
    this.strip.add(this.alert);
    this.panel.add([card, this.strip, this.ring, this.counter]);
    s.adoptHud(this.panel);
    s.markHudTree(this.panel);
    if (s.world.layout?.plan.commander) {
      const warning = s.hudLocal(s.scale.width / 2, RADIO_BOTTOM + 22);
      s.threatHud.paintTxt.setPosition(warning.x, warning.y);
      s.threatHud.missileTxt.setPosition(warning.x, warning.y);
    }
  }

  draw(): void {
    const now = this.s.time.now;
    this.panel.setVisible(!this.s.uiOverlayOpen() && !this.s.missionEndQueued && !this.s.over && this.s.player.phase !== "dead");
    const compact = this.s.cornerHud.compact;
    if (this.strip.visible !== compact) {
      this.strip.setVisible(compact);
      this.card.setVisible(!compact);
    }
    const done = this.s.completedHv;
    if (!this.panel.visible || (now < this.refresh && done.size === this.completed)) return;
    this.refresh = now + 150;
    if (this.completed !== done.size) {
      this.completed = done.size;
      this.count?.setText(done.size + "/" + this.rows.length);
    }
    this.feed.refresh();
    const { fraction, detail } = this.feed;
    if (this.action.text !== detail) {
      this.action.setText(detail);
      this.alert.setText(detail).setVisible(!!detail);
      const height = this.action.y + (detail ? this.action.height + 9 : 0);
      if (height !== this.frame.height) this.frame.setSize(WIDTH, height);
    }
    const amount = Math.round(fraction * 100);
    if (this.fill !== amount) {
      this.fill = amount;
      this.counter.setVisible(amount > 0);
      this.ring.setVisible(amount > 0);
      if (amount) {
        const g = this.ring.clear();
        g.fillStyle(0x101711).fillCircle(0, 0, 24);
        g.lineStyle(5, 0xf5e5bd, 0.3).strokeCircle(0, 0, 20);
        g.lineStyle(5, 0xffc659).beginPath();
        g.arc(0, 0, 20, -Math.PI / 2, Math.PI * (amount / 50 - 0.5)).strokePath();
      }
    }
    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i]!;
      let complete = true,
        active = false;
      for (const id of this.feed.steps[i]!) {
        if (!done.has(id)) complete = false;
        if (this.feed.active(id)) active = true;
      }
      const color = complete ? GREEN : active ? WHITE : MUTED;
      if (row.style.color !== color) {
        setTextColor(this.icons[i]!, complete ? GREEN : active ? GOLD : MUTED).setText(complete ? "◆" : active ? "◈" : "◇");
        setTextColor(row, color).setText((complete ? "◆ " : "◇ ") + this.feed.objectives[i]);
      }
    }
    if (!this.bonus || !this.star) return;
    const missed = this.feed.bonusState === false;
    const earned = this.feed.bonusState === true;
    const color = missed ? "#ba9984" : earned ? GREEN : GOLD;
    if (this.bonus.style.color !== color) {
      setTextColor(this.star, color).setText(missed ? "×" : earned ? "★" : "☆");
      setTextColor(this.bonus, color).setText((missed ? "× " : earned ? "★ " : "☆ ") + this.feed.bonus);
    }
  }
}
