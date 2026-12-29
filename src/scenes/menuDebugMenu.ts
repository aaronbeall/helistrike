import Phaser from "phaser";
import { MISSIONS } from "../catalog/missions";
import { PROCEDURAL_MAPS, TEST_SCENARIOS } from "../catalog/testMaps";
import { startDevLaunch, testMapLaunch } from "./devLaunch";
import type { TestMapPreview } from "./testMapPreview";

const FONT = "Share Tech Mono, monospace";
const ROW = 18;

/** Main-menu debug menu (/): menu diagnostics + launching dev test maps. */
export class MenuDebugMenu {
  open = false;
  private root!: Phaser.GameObjects.Container;
  private preview?: TestMapPreview;
  private highlight!: Phaser.GameObjects.Rectangle;
  private rows: Phaser.GameObjects.Text[] = [];
  private focus = 0;
  private maps = TEST_SCENARIOS;
  private tabs: Phaser.GameObjects.Text[] = [];
  private hits: Phaser.GameObjects.Zone[] = [];

  constructor(
    readonly scene: Phaser.Scene,
    private readonly statScales: { toggle: () => void; on: () => boolean }
  ) {}

  setup(): void {
    const add = this.scene.add;
    this.root = add.container(58, 20).setDepth(1e5).setScrollFactor(0).setVisible(false);
    const label = (x: number, y: number, text: string, color = "#e8b84a", size = 14) =>
      add.text(x, y, text, { fontFamily: FONT, fontSize: size, color });
    this.highlight = add.rectangle(18, 0, 550, ROW, 0xe8b84a, 0.16).setOrigin(0);
    this.root.add([
      add.rectangle(582, 340, 1280, 720, 0x070907, 0.78).setInteractive(),
      add.rectangle(582, 340, 1164, 680, 0x121410).setStrokeStyle(1, 0x867344),
      add.rectangle(584, 340, 1, 644, 0x514932),
      label(282, 18, "TAB List  ↑↓ Select  ENTER Fly  / Close", "#afa995", 13),
      this.highlight,
    ]);
    this.tabs = [TEST_SCENARIOS, PROCEDURAL_MAPS].map((maps, i) => {
      const title = (i ? "PROCEDURAL " : "TEST MAPS ") + maps.length;
      const tab = label(18 + i * 129, 12, title).setFixedSize(124, 26).setPadding(0, 5).setAlign("center")
        .setInteractive({ useHandCursor: true }).on("pointerdown", () => this.selectList(maps));
      this.root.add(tab);
      return tab;
    });
    const changeList = (event: KeyboardEvent) => {
      if (!this.open || event.repeat) return;
      event.preventDefault();
      this.selectList(this.maps === TEST_SCENARIOS ? PROCEDURAL_MAPS : TEST_SCENARIOS);
    };
    const keyboard = this.scene.input.keyboard;
    keyboard?.on("keydown-TAB", changeList);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard?.off("keydown-TAB", changeList));
    for (let i = 0; i <= Math.max(TEST_SCENARIOS.length, PROCEDURAL_MAPS.length); i++) {
      const y = 49 + i * ROW;
      const row = label(26, y, "", "#e1d9c2");
      const hit = add.zone(18, y - 2, 550, ROW).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on("pointerover", () => {
        if (this.focus === i) return;
        this.focus = i;
        this.sync();
      });
      hit.on("pointerdown", () => {
        this.focus = i;
        this.activate();
      });
      this.hits.push(hit);
      this.rows.push(row);
      this.root.add([row, hit]);
    }
    this.selectList(TEST_SCENARIOS);
  }

  private selectList(maps: typeof TEST_SCENARIOS) {
    this.maps = maps;
    this.focus = 0;
    const procedural = maps === PROCEDURAL_MAPS;
    this.tabs.forEach((tab, i) => {
      const on = procedural === (i === 1);
      tab.setBackgroundColor(on ? "#eac563" : "#30332c").setColor(on ? "#1a1b12" : "#e8e2d1");
    });
    const step = procedural ? 38 : ROW;
    this.rows.forEach((row, i) => {
      const hit = this.hits[i]!;
      const visible = i <= maps.length;
      row.setVisible(visible);
      hit.setVisible(visible);
      hit.input!.enabled = visible;
      if (!visible) return;
      const map = maps[i];
      const y = map ? 49 + step * i : 649;
      row.y = y;
      hit.y = y - 2;
      (hit.input!.hitArea as Phaser.Geom.Rectangle).height = map ? step : ROW;
      if (!map) return;
      const name = map.label.split(" / ")[0]!;
      const title = name.length > 41 ? name.slice(0, 40) + "…" : name;
      const preset = MISSIONS[map.mission];
      const profile = map.profile ?? preset.profile;
      const summary = profile.theme + "  /  " + profile.shape;
      const settings = map.mission === "custom" ? "Default settings" :
        profile.objectiveCount + " objectives · " + profile.patrolCount + " patrols";
      row.setText(procedural
        ? preset.label.padEnd(23) + summary + "\n" + " ".repeat(23) + settings
        : map.id.padEnd(23) + title);
    });
    this.sync();
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.root.setVisible(this.open);
    if (this.open) {
      if (!this.preview) void import("./testMapPreview").then(({ TestMapPreview }) => {
        if (!this.open || !this.root.scene || this.preview) return;
        this.preview = new TestMapPreview(this.scene, this.root);
        this.sync();
      });
      this.sync();
    } else this.preview?.clear();
  }

  cyclePreview(dir: number): void {
    if (this.maps[this.focus]) this.preview?.cycle(dir);
  }

  nudge(dir: number): void {
    const count = this.maps.length + 1;
    this.focus = (this.focus + dir + count) % count;
    this.sync();
  }

  activate(): void {
    const map = this.maps[this.focus];
    if (!map) {
      this.statScales.toggle();
      this.sync();
      return;
    }
    this.toggle(false);
    startDevLaunch(this.scene, testMapLaunch(map));
  }

  private sync(): void {
    const row = this.rows[this.focus]!;
    this.rows[this.maps.length]!.setText("Craft stat scales   " + (this.statScales.on() ? "ON" : "OFF"));
    this.highlight.y = row.y - 2;
    this.highlight.displayHeight = this.maps === PROCEDURAL_MAPS && this.focus < this.maps.length ? 38 : ROW;
    for (const r of this.rows) {
      const color = row === r ? "#ffce6f" : "#e1d9c2";
      if (r.style.color !== color) r.setColor(color);
    }
    const map = this.maps[this.focus];
    if (map) this.preview?.show(map);
  }
}
