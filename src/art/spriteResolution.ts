import type Phaser from "phaser";
import { MAX_CRAFT_ZOOM_SCALE } from "../sim/crafts";
import { BASE_PLAY_ZOOM } from "../worldgen/dims";

/** Source pixels per projected pixel at the tightest normal gameplay framing. */
export const SPRITE_QUALITY = 1;
const MAX_EDGE = 512;

export type SpriteSize = { width: number; height: number };

/** Preserve the old integer frame, even when source art is smaller than that frame. */
export function spritePixels(logical: SpriteSize, sourceEdge: number, quality = SPRITE_QUALITY): SpriteSize {
  const edge = Math.max(logical.width, logical.height);
  const maxZoom = BASE_PLAY_ZOOM * MAX_CRAFT_ZOOM_SCALE;
  const density = Math.max(1, Math.min(maxZoom * quality, sourceEdge / edge, MAX_EDGE / edge));
  return { width: Math.round(logical.width * density), height: Math.round(logical.height * density) };
}

/** Canvas crops by cut size. Only WebGL can sample the full backing image with a smaller quad. */
export function bakePixels(textures: Phaser.Textures.TextureManager, logical: SpriteSize, sourceEdge: number): SpriteSize {
  return "gl" in textures.game.renderer ? spritePixels(logical, sourceEdge) : logical;
}

/** Standalone sprites only. Leave atlas cuts and sheet UVs untouched. */
export function addSpriteCanvas(
  textures: Phaser.Textures.TextureManager, key: string, canvas: HTMLCanvasElement, logical: SpriteSize = canvas
): void {
  const { width, height } = logical;
  if (textures.exists(key)) textures.remove(key);
  const tex = textures.addCanvas(key, canvas);
  if (!tex || (canvas.width === width && canvas.height === height)) return;
  tex.get().setSize(width, height).setUVs(canvas.width, canvas.height, 0, 0, 1, 1);
}

/** Fixed-resolution inputs for pixel-based effects, wrecks and HUD outlines. */
export function logicalCanvas(tex: Phaser.Textures.Texture): HTMLCanvasElement {
  const image = tex.getSourceImage() as HTMLCanvasElement;
  const { width, height } = tex.get();
  if (image.width === width && image.height === height) return image;
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, width, height);
  return c;
}
