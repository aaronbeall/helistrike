import { generateWorld, type WorldGenProfile } from "./world";
import { registerShapeImage, type ShapeImage } from "./shapeImage";

type Req = { seed: number; tiles: (ImageData | null)[]; profile: WorldGenProfile; shapeImage?: ShapeImage };

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<Req>) => void) | null;
  postMessage: (msg: unknown, xfer?: Transferable[]) => void;
};

ctx.onmessage = (ev: MessageEvent<Req>) => {
  const spec = ev.data.profile.shapeImage;
  if (spec && ev.data.shapeImage) registerShapeImage(spec, ev.data.shapeImage);
  const world = generateWorld(ev.data.seed, ev.data.tiles, (t, label) => {
    ctx.postMessage({ type: "progress", t, label });
  }, ev.data.profile);
  ctx.postMessage(
    { type: "done", world },
    [world.height.buffer, world.water.buffer, world.biome.buffer, world.terrain.data.buffer]
  );
};
