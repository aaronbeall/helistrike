import type Phaser from "phaser";
import type { Paint } from "../catalog/camo";
import { bakeCraftPaints, craftSkin } from "../render/camo";
import { craftOf, type CraftKind } from "../sim/crafts";

/** Compare the painted hulls at hangar load, without rotor or weapon overlays. */
export function drawPaintOptions(panel: HTMLElement, textures: Phaser.Textures.TextureManager, kind: CraftKind): void {
  const base = craftOf(kind).body;
  bakeCraftPaints(textures, base);
  for (const canvas of panel.querySelectorAll<HTMLCanvasElement>("canvas[data-paint]")) {
    const key = craftSkin(textures, base, canvas.dataset.paint as Paint);
    const hull = textures.get(key).getSourceImage() as HTMLCanvasElement;
    const { width, height } = canvas;
    const g = canvas.getContext("2d")!;
    const scale = Math.min((width - 12) / hull.height, (height - 8) / hull.width);
    g.translate(width / 2, height / 2);
    g.rotate(Math.PI / 2);
    g.scale(scale, scale);
    g.drawImage(hull, -hull.width / 2, -hull.height / 2);
  }
}
