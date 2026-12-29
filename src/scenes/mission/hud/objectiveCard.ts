import { RADIO_BOTTOM } from "./campaignRadio";
import { CHAPTERS, type Chapter } from "../../../catalog/campaign";
import { setTextColor } from "../../../render/textStyle";
import type { MissionScene } from "../../missionScene";
import type { DesignedMission } from "../flow/designedMission";

type Sortie = NonNullable<Chapter["sortie"]>;
type Text = Phaser.GameObjects.Text;
const GOLD = "#ffc659", GREEN = "#a8cf97", WHITE = "#f5f0dd", MUTED = "#bab8a4";
const WIDTH = 340;

/** Briefing objectives and progress, owned by the same HUD camera as the flight instruments. */
export class FlightChecklist {
  private panel: Phaser.GameObjects.Container;
  private card: Phaser.GameObjects.Container;
  private strip: Phaser.GameObjects.Container;
  private icons: Text[];
  private star: Text;
  private alert: Text;
  private frame: Phaser.GameObjects.Rectangle;
  private ring: Phaser.GameObjects.Graphics;
  private counter: Text;
  private rows: Text[];
  private bonus: Text;
  private action: Text;
  private fill = -1;
  private refresh = 0;

  static create(s: MissionScene) {
    const chapter = s.world.layout?.plan.chapter;
    const sortie = chapter && CHAPTERS.find((c) => c.id === chapter)?.sortie;
    if (sortie) return new FlightChecklist(s, sortie);
  }

  private constructor(private s: MissionScene, private sortie: Sortie) {
    const w = s.scale.width;
    this.panel = s.add.container(0, 0);
    const card = this.card = s.add.container(w - WIDTH - 15, 51);
    this.frame = s.add.rectangle(0, 0, WIDTH, 1, 0x0c110f, 0.91).setOrigin(0).setStrokeStyle(1, 0xb39b65, 0.55);
    card.add(this.frame);
    const fontFamily = "Share Tech Mono, monospace";
    const line = (x: number, y: number, value: string, color: string, fontSize = 14) => {
      const text = s.add.text(x, y, value, { fontFamily, fontSize, color, wordWrap: { width: WIDTH - x - 10 } });
      card.add(text);
      return text;
    };
    line(12, 9, "[O] OBJECTIVES", GOLD, 14);
    const par = Math.floor(sortie.par / 60) + ":" + String(sortie.par % 60).padStart(2, "0");
    line(12, 9, "PAR " + par, MUTED, 14).setOrigin(1, 0).setX(WIDTH - 12);
    let y = 34;
    this.rows = sortie.objectives.map((label) => {
      const row = line(12, y, "◇ " + label, MUTED);
      y += row.height + 6;
      return row;
    });
    this.bonus = line(12, y, "☆ " + sortie.bonus, GOLD);
    y += this.bonus.height + 10;
    this.frame.setSize(WIDTH, y);
    this.action = line(12, y, "", "#9fe7d8");
    const holdY = s.scale.height * 0.72 + 48;
    this.ring = s.add.graphics({ x: w / 2, y: holdY }).setVisible(false);
    this.counter = s.add.text(w / 2, holdY, "HOLD", { fontFamily, fontSize: 14, color: WHITE }).setOrigin(0.5).setVisible(false);
    const width = 68 + this.rows.length * 21;
    this.strip = s.add.container(w - width - 15, 51).setVisible(false);
    this.strip.add(s.add.rectangle(0, 0, width, 31, 0x0c110f, 0.91).setOrigin(0).setStrokeStyle(1, 0xb39b65, 0.55));
    const icon = (x: number, value: string, color: string, fontSize = 17) => {
      const text = s.add.text(x, 15, value, { fontFamily, fontSize, color }).setOrigin(0.5);
      this.strip.add(text);
      return text;
    };
    icon(20, "[O]", MUTED, 14);
    this.icons = this.rows.map((_, i) => icon(48 + i * 21, "◇", MUTED));
    this.star = icon(width - 17, "☆", GOLD);
    this.alert = s.add.text(width, 35, "", {
      fontFamily, fontSize: 14, color: "#9fe7d8", backgroundColor: "#0c110f", padding: { x: 6, y: 3 },
    }).setOrigin(1, 0).setVisible(false);
    this.strip.add(this.alert);
    this.panel.add([card, this.strip, this.ring, this.counter]);
    s.adoptHud(this.panel);
    s.markHudTree(this.panel);
    const warning = s.hudLocal(s.scale.width / 2, RADIO_BOTTOM + 22);
    s.threatHud.paintTxt.setPosition(warning.x, warning.y);
    s.threatHud.missileTxt.setPosition(warning.x, warning.y);
    s.cornerHud.hvHud.setAlpha(0);
    for (const row of s.cornerHud.hvRows) row.setAlpha(0);
  }

  hide() {
    this.panel.setVisible(false);
  }

  draw(m: DesignedMission, now: number) {
    this.panel.setVisible(!this.s.uiOverlayOpen());
    const compact = this.s.cornerHud.compact;
    if (this.strip.visible !== compact) {
      this.strip.setVisible(compact);
      this.card.setVisible(!compact);
    }
    if (!this.panel.visible || now < this.refresh) return;
    this.refresh = now + 0.15;
    const plan = m.layout.plan,
      done = this.s.completedHv;
    let fraction = 0;
    let detail = "";
    for (let i = 0; i < plan.objectives.length; i++) {
      const o = plan.objectives[i]!;
      if (!m.active(o.id)) continue;
      const p = m.progress[i]!;
      if (o.type === "hold" && p.held > 0) {
        fraction = Math.min(1, p.held / (o.seconds ?? 1));
      }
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
      for (const id of this.sortie.steps[i]!) {
        if (!done.has(id)) complete = false;
        if (m.active(id)) active = true;
      }
      const color = complete ? GREEN : active ? WHITE : MUTED;
      if (row.style.color !== color) {
        setTextColor(this.icons[i]!, complete ? GREEN : active ? GOLD : MUTED).setText(complete ? "◆" : active ? "◈" : "◇");
        setTextColor(row, color).setText((complete ? "◆ " : "◇ ") + this.sortie.objectives[i]);
      }
    }
    const missed = m.bonus === false;
    const earned = m.bonus === true && !plan.protectCivilians;
    const color = missed ? "#ba9984" : earned ? GREEN : GOLD;
    if (this.bonus.style.color !== color) {
      setTextColor(this.star, color).setText(missed ? "×" : earned ? "★" : "☆");
      setTextColor(this.bonus, color).setText((missed ? "× " : earned ? "★ " : "☆ ") + this.sortie.bonus);
    }
  }
}
