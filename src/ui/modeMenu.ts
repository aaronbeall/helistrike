import type Phaser from "phaser";
import { campaignSave } from "../persist/campaignStore";
import { cleared } from "../sim/campaign";
import { CHAPTERS } from "../catalog/campaign";
import { CROSSROADS } from "../catalog/designedMaps";
import type { TestMap } from "../catalog/testMaps";

const modes = [
  ["STORY CAMPAIGN", "blackhawk-cinematic-v3", "Fly 21 missions across\nthree sectors to stop the\nVanta Consortium."],
  [
    "ROGUE OPERATION",
    "osprey-cinematic",
    "Chart a route through\nhostile territory. Every\naircraft loss is permanent.",
  ],
  ["LAST STAND", "gunship-cinematic-v3", "Defend your base against\nendless waves of attackers."],
  ["SKIRMISH", "cobra-cinematic-v2", "Choose your aircraft and\nloadout, then fly a single\ngenerated mission."],
] as const;

export function preloadModes(scene: Phaser.Scene): void {
  for (const [, art] of modes) {
    const path = `artwork/crafts/${art}.png`;
    if (!scene.textures.exists(path)) scene.load.image(path, path);
  }
}

export function showModes(
  scene: Phaser.Scene,
  open: (target: "skirmish" | "tests" | "inspector" | "campaign" | TestMap) => void
): void {
  const label = (x: number, y: number, text: string, size: number, color: string, heading = false) =>
    scene.add
      .text(x, y, text, {
        fontFamily: heading ? "Black Ops One, Impact, sans-serif" : "Share Tech Mono, monospace",
        fontSize: size + "px",
        color,
        lineSpacing: 6,
      })
      .setDepth(4);

  const gold = "#e8b84a";
  label(54, 57, "HELISTRIKE", 68, gold, true).setStroke("#1c1812", 5);
  label(60, 139, "SELECT GAME MODE", 18, "#fff0cd").setLetterSpacing(4);
  const play = (event?: KeyboardEvent) => {
    if (!event?.repeat) open("skirmish");
  };
  const save = campaignSave();
  modes.forEach(([title, art, description], index) => {
    const x = 60 + index * 294;
    const story = index === 0;
    const prototype = index === 2 ? CROSSROADS : undefined;
    const active = title === "SKIRMISH";
    const panel = scene.add.rectangle(x, 195, 278, 390, 0x16140f, 0.96).setOrigin(0).setDepth(2);
    panel.setStrokeStyle(active ? 3 : 1, active ? 0xe8b84a : 0x766d56);
    const photo = scene.add.image(x + 139, 277, `artwork/crafts/${art}.png`).setDepth(3);
    const scale = Math.max(274 / photo.width, 160 / photo.height);
    photo
      .setScale(scale)
      .setCrop((photo.width - 274 / scale) / 2, (photo.height - 160 / scale) / 2, 274 / scale, 160 / scale);
    if (!active) photo.setTint(0xbab4a6);
    label(x + 16, 377, title, 23, active ? gold : "#fff0cd", true);
    label(x + 16, 416, description, 17, "#d6cebe");
    if (active || prototype || story) {
      const bar = scene.add.rectangle(x + 139, 548, 246, 42, active ? 0xe8b84a : 0xceb98d).setDepth(3);
      if (story)
        label(
          x + 16,
          502,
          save ? cleared(save) + "/21  ·  " + CHAPTERS[save.selected]!.title.toUpperCase() : "OPERATION BLACK SUN",
          14,
          gold
        );
      if (prototype) label(x + 16, 502, "PLAYABLE PROTOTYPE", 13, gold).setLetterSpacing(2);
      label(
        x + 139,
        548,
        story
          ? save
            ? "CONTINUE  >"
            : "NEW CAMPAIGN  >"
          : prototype
            ? prototype.profile!.design!.title + "  >"
            : "SET UP MISSION  >",
        18,
        "#19150e"
      ).setOrigin(0.5);
      panel
        .setInteractive({ useHandCursor: true })
        .on("pointerover", () => bar.setFillStyle(0xffda82))
        .on("pointerout", () => bar.setFillStyle(active ? 0xe8b84a : 0xceb98d))
        .on("pointerdown", () => (story ? open("campaign") : prototype ? open(prototype) : play()));
    } else {
      label(x + 16, 539, "IN DEVELOPMENT", 15, "#beb59f").setLetterSpacing(2);
    }
  });
  label(60, 623, "[ENTER]  SKIRMISH", 17, "#fff0cd");
  label(440, 623, "[F8]  MAP EDITOR IN FLIGHT", 16, "#d6cebe").setOrigin(0.5, 0);
  label(825, 623, "[I]  CAMPAIGN INSPECTOR", 17, gold)
    .setOrigin(0.5, 0)
    .setInteractive({ useHandCursor: true })
    .on("pointerdown", () => open("inspector"));
  scene.input.keyboard?.on("keydown-I", () => open("inspector"));
  label(1220, 623, "[/]  TEST MAPS", 17, gold)
    .setOrigin(1, 0)
    .setInteractive({ useHandCursor: true })
    .on("pointerdown", () => open("tests"));
  scene.input.keyboard?.on("keydown-ENTER", play);
  scene.input.keyboard?.on("keydown-SPACE", play);
  scene.input.keyboard?.on("keydown-FORWARD_SLASH", () => open("tests"));
}
