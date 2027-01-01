import Phaser from "phaser";
import { Z_GRAVITY, ZOff, worldDepth } from "../../../render/depth";
import { WORLD, cameraPointVisible, groundZ, worldToScreen } from "../../../worldgen/world";
import type { MissionScene } from "../../missionScene";

const CAP = 64;
const FLIGHT_RATE = 1.8;
const AFTERGLOW = 1.4;
const layers = [
  { width: 12, color: 0xff4400, alpha: 0.52 },
  { width: 4.5, color: 0xff6503, alpha: 1 },
  { width: 2, color: 0xffdf48, alpha: 1 },
];
const point = { x: 0, y: 0, scale: 1 };

/** Incandescent fuel fragments with ballistic trails and a single HE impact each. */
export class InfernoEjecta {
  private pool: { g: Phaser.GameObjects.Graphics; x: number; y: number; z: number;
    vx: number; vy: number; vz: number; size: number; multiplier: number; age: number; fade: number }[] = [];
  private count = 0;

  constructor(private readonly s: MissionScene) {}

  reset(): void {
    this.pool.length = this.count = 0;
  }

  launch(x: number, y: number, z: number, mean: number, multiplier = 1): void {
    const variation = Math.round(mean * 0.22) * multiplier;
    const count = mean * multiplier + Math.floor(Math.random() * (variation * 2 + 1)) - variation;
    const start = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = start + (i + (Math.random() - 0.5) * 0.96) * Math.PI * 2 / count;
      const speed = (90 + Math.random() * 205) * multiplier;
      // Retire the oldest afterglow before dropping a live fragment.
      if (this.count === CAP) {
        let oldest = -1;
        for (let j = 0; j < this.count; j++) {
          const fade = this.pool[j]!.fade;
          if (fade >= 0 && (oldest < 0 || fade > this.pool[oldest]!.fade)) oldest = j;
        }
        if (oldest < 0) break;
        this.release(oldest);
      }
      const f = this.pool[this.count++] ??= {
        g: this.s.add.graphics().setBlendMode(Phaser.BlendModes.ADD),
        x, y, z, vx: 0, vy: 0, vz: 0, size: 1, multiplier, age: 0, fade: -1,
      };
      f.multiplier = multiplier;
      f.x = x;
      f.y = y;
      f.z = z;
      f.vx = Math.cos(a) * speed;
      f.vy = Math.sin(a) * speed;
      f.vz = 165 + Math.random() * 270;
      f.size = 0.35 + Math.random() * 0.65;
      f.age = 0;
      f.fade = -1;
    }
  }

  private release(i: number): void {
    const f = this.pool[i]!;
    f.g.clear().setVisible(false);
    this.pool[i] = this.pool[--this.count]!;
    this.pool[this.count] = f;
  }

  tick(dt: number): void {
    for (let i = this.count - 1; i >= 0; i--) {
      const f = this.pool[i]!;
      const g = f.g.clear().setVisible(false);
      if (f.fade >= 0) {
        f.fade += this.s.frameWallDt;
        if (f.fade >= AFTERGLOW) {
          this.release(i);
          continue;
        }
      } else {
        // Accelerate the whole arc, sampling between frames to catch ridges and decks.
        const steps = Math.max(1, Math.ceil(dt * FLIGHT_RATE * 60 * f.multiplier));
        for (let step = 0; step < steps; step++) {
          const t = f.age += dt * FLIGHT_RATE / steps;
          const x = f.x + t * f.vx, y = f.y + t * f.vy;
          if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) {
            f.fade = 0;
            break;
          }
          const z = f.z + t * (f.vz - 0.5 * Z_GRAVITY * t);
          const floor = Math.max(groundZ(this.s.world, x, y), this.s.nav.surfaceZ(x, y));
          if (z > floor) continue;
          f.fade = 0;
          this.s.fx.spawnToonBlast(x, y, floor + 8, { size01: 0.2, waveMul: 0.36 + 0.26 * f.size });
          this.s.projectiles.explode(x, y, floor, 36 * f.size, 48, undefined, f.vx, f.vy, f.vz - Z_GRAVITY * t, false, "rocket", 0.6 * f.size);
          break;
        }
      }
      const t = f.age, x = f.x + t * f.vx, y = f.y + t * f.vy;
      const z = f.z + t * (f.vz - 0.5 * Z_GRAVITY * t);
      if (!cameraPointVisible(z, y)) continue;
      worldToScreen(x, y, z, point);
      const view = this.s.cameras.main.worldView;
      const pad = 600 * point.scale * f.multiplier;
      if (point.x < view.left - pad || point.x > view.right + pad ||
          point.y < view.top - pad || point.y > view.bottom + pad) continue;
      const fade = Math.max(0, f.fade) / AFTERGLOW;
      g.setVisible(true).setAlpha(1 - fade).setDepth(worldDepth(z, ZOff.fire, y));
      const scale = point.scale * f.size;
      const segments = Math.round(5 + 7 * f.size);
      let px = point.x, py = point.y;
      // Reproject the exact arc so the tail stays smooth under zoom and slow motion.
      for (let j = 0; j < segments; j++) {
        const a = t - t * (j + 1) / segments;
        worldToScreen(f.x + f.vx * a, f.y + f.vy * a, f.z + a * (f.vz - 0.5 * Z_GRAVITY * a), point);
        const k = 1 - j / segments, width = scale * Math.sqrt(k);
        const dx = point.x - px, dy = point.y - py;
        const normal = j === 0 || j === 1 || j === 3 ? scale / Math.max(1, Math.hypot(dx, dy)) : 0;
        for (let l = 0; l < layers.length; l++) {
          const layer = layers[l]!;
          if (j === 0) {
            const radius = normal * layer.width * 0.5;
            const nx = -dy * radius, ny = dx * radius;
            g.fillStyle(layer.color, layer.alpha).fillTriangle(px, py, point.x + nx, point.y + ny, point.x - nx, point.y - ny);
          } else {
            g.lineStyle(layer.width * width, layer.color, layer.alpha * Math.min(1, 2 * k)).lineBetween(px, py, point.x, point.y);
          }
        }
        // Short slivers peel away from the hot leading edge.
        if (f.fade < 0 && (j === 1 || j === 3)) {
          const offset = j === 1 ? normal : -normal;
          const nx = -dy * offset, ny = dx * offset;
          g.fillStyle(0xff7906, 0.85 * k).fillTriangle(
            px + nx * 2, py + ny * 2, px + nx * 4, py + ny * 4,
            px + dx * 3 + nx * 9, py + dy * 3 + ny * 9);
        }
        px = point.x;
        py = point.y;
      }
    }
  }
}
