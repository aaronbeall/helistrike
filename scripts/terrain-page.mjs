import { chartPixels } from "../src/worldgen/topoMap";
import { paintNavCell } from "../src/render/previewNavigation";
import { previewData } from "./preview-data.mjs";
import Phaser from "phaser";
import { preloadArt, prepareArt, extractBiomeTiles } from "../src/art/sprites";
import { TEST_MAPS } from "../src/catalog/testMaps";
import { MISSIONS } from "../src/catalog/missions";
import { loadShapeImage } from "../src/worldgen/shapeImage";
import { generateWorld, worldFromGen, applyTerrainLight, doodadTex, SCALE, TEX } from "../src/worldgen/world";
import { doodadIsObject, printDecor } from "../src/scenes/mission/world/doodads";
import { applyDevForces, testMapLaunch } from "../src/scenes/devLaunch";
import { isUnitStructure } from "../src/worldgen/settlements";
import { specOf } from "../src/sim/roster";
import { designGrid } from "../src/sim/checkDesign";
import { NAV_N, LAND_MODE, WATER_MODE, LAND_SHALLOW } from "../src/sim/navGrid";

let textures, tiles;
export function init() {
  return new Promise((resolve, reject) => {
    new Phaser.Game({
      type: Phaser.CANVAS, width: 32, height: 32, audio: { noAudio: true },
      scene: {
        preload() {
          this.load.on("loaderror", file => reject(Error("Missing asset " + file.src)));
          preloadArt(this);
        },
        create() {
          try {
            textures = this.textures;
            prepareArt(textures);
            tiles = extractBiomeTiles(textures);
            resolve(TEST_MAPS.map(m => m.id));
          } catch (err) { reject(err); }
        },
      },
    });
  });
}

function navigation(world) {
  const grid = designGrid(world);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = NAV_N;
  const g = canvas.getContext("2d");
  for (let c = 0; c < NAV_N * NAV_N; c++) {
    const land = grid.passable(LAND_MODE, c), water = grid.passable(WATER_MODE, c);
    let grade = 0;
    for (let d = 0; d < 8; d++) grade = Math.max(grade, grid.crossingGrade(c, d));
    const kind = grid.hasDeck(c) ? "Deck" : !land ? water ? "Water" : "Blocked"
      : grade > LAND_MODE.maxGrade ? "Slope" : grid.land[c] === LAND_SHALLOW ? "Shallows" : "Land";
    paintNavCell(g, kind, c % NAV_N, Math.floor(c / NAV_N));
  }
  return canvas.toDataURL();
}

export async function bake({ id, size }) {
  const map = TEST_MAPS.find(m => m.id === id);
  const profile = { ...MISSIONS[map.mission].profile, ...map.profile };
  if (profile.shapeImage) await loadShapeImage(profile.shapeImage);
  const w = worldFromGen(generateWorld(map.seed, tiles, undefined, profile));
  applyDevForces(w, testMapLaunch(map));
  printDecor(w, textures);
  const g = w.canvas.getContext("2d");
  function sprite(key, x, y, angle, size) {
    if (!textures.exists(key)) return;
    const img = textures.get(key).getSourceImage();
    const frame = textures.getFrame(key);
    const width = size ?? frame.width / SCALE, height = size ?? frame.height / SCALE;
    g.save();
    g.translate(x / SCALE, y / SCALE);
    g.rotate(angle);
    g.drawImage(img, -width / 2, -height / 2, width, height);
    g.restore();
  }
  for (const d of w.doodads) if (doodadIsObject(d)) sprite(doodadTex(d.kind), d.x, d.y, d.rot, d.size);
  for (const s of w.settlements) for (const p of s.parts) {
    if (!isUnitStructure(p.kind)) continue;
    const sp = specOf(p.kind);
    sprite(sp.texture, p.x, p.y, p.rot + sp.rotOff);
  }
  for (const p of w.spawns) {
    const sp = specOf(p.kind);
    if (sp.building) sprite(sp.texture, p.x, p.y, (p.angle ?? 0) + sp.rotOff);
  }
  applyTerrainLight(w.canvas, w.height);
  const out = document.createElement("canvas");
  out.width = out.height = 1064;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(w.canvas, 0, 0, TEX, TEX, 0, 0, out.width, out.height);
  const pixels = chartPixels(w, size);
  let raw = "";
  for (let i = 0; i < pixels.length; i += 32768) raw += String.fromCharCode(...pixels.subarray(i, i + 32768));
  return {
    terrain: out.toDataURL("image/webp", 0.9), nav: navigation(w),
    chart: btoa(raw), data: previewData(w),
  };
}
