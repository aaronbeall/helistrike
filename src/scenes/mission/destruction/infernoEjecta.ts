import Phaser from "phaser";
import { Z_GRAVITY, ZOff, worldDepth } from "../../../render/depth";
import { range } from "../../../util/rng";
import { WORLD, cameraPointVisible, groundZ, worldToScreen } from "../../../worldgen/world";
import type { MissionScene } from "../../missionScene";

const CAP = 24;
const SEGMENTS = 9;
const TAIL = 0.23;
const point = { x: 0, y: 0, scale: 1 };

/** Incandescent fuel fragments with ballistic trails and a single HE impact each. */
export class InfernoEjecta {
  private pool: { g: Phaser.GameObjects.Graphics; x: number; y: number; z: number;
    vx: number; vy: number; vz: number; age: number }[] = [];
  private count = 0;

  constructor(private readonly s: MissionScene) {}

  reset(): void {
    this.pool.length = this.count = 0;
  }

  launch(x: number, y: number, z: number, count: number): void {
    const start = range(0, Math.PI * 2);
    for (let i = 0; i < count && this.count < CAP; i++) {
      const a = start + (i + range(-0.22, 0.22)) * Math.PI * 2 / count;
      const speed = range(165, 270);
      const f = this.pool[this.count++] ??= {
        g: this.s.add.graphics().setBlendMode(Phaser.BlendModes.ADD),
        x, y, z, vx: 0, vy: 0, vz: 0, age: 0,
      };
      f.x = x;
      f.y = y;
      f.z = z;
      f.vx = Math.cos(a) * speed;
      f.vy = Math.sin(a) * speed;
      f.vz = range(295, 435);
      f.age = 0;
    }
  }

  tick(dt: number): void {
    for (let i = this.count - 1; i >= 0; i--) {
      const f = this.pool[i]!;
      const g = f.g.clear().setVisible(false);
      const t = f.age += dt;
      const x = f.x + t * f.vx, y = f.y + t * f.vy;
      const z = f.z + t * (f.vz - 0.5 * Z_GRAVITY * t);
      const outside = x < 0 || y < 0 || x >= WORLD || y >= WORLD;
      const floor = outside ? Infinity : Math.max(groundZ(this.s.world, x, y), this.s.nav.surfaceZ(x, y));
      if (z <= floor) {
        this.pool[i] = this.pool[--this.count]!;
        this.pool[this.count] = f;
        if (!outside) {
          this.s.fx.spawnToonBlast(x, y, floor + 4, { size01: 0.2, waveMul: 0.48 });
          this.s.projectiles.explode(x, y, floor, 36, 48, undefined, f.vx, f.vy, f.vz - Z_GRAVITY * t, false, "rocket", 0.6);
        }
        continue;
      }
      if (!cameraPointVisible(z, y)) continue;
      worldToScreen(x, y, z, point);
      const view = this.s.cameras.main.worldView;
      if (point.x < view.left - 200 || point.x > view.right + 200 ||
          point.y < view.top - 200 || point.y > view.bottom + 200) continue;
      g.setVisible(true).setDepth(worldDepth(z, ZOff.fire, y));
      const scale = point.scale;
      const headX = point.x, headY = point.y;
      let px = headX, py = headY;
      // Reproject the exact arc so the tail stays smooth under zoom and slow motion.
      for (let j = 0; j < SEGMENTS; j++) {
        const a = t - Math.min(t, TAIL) * (j + 1) / SEGMENTS;
        worldToScreen(f.x + f.vx * a, f.y + f.vy * a, f.z + a * (f.vz - 0.5 * Z_GRAVITY * a), point);
        const k = 1 - j / SEGMENTS, width = scale * k;
        g.lineStyle(24 * width, 0xff4506, 0.32 * k).lineBetween(px, py, point.x, point.y);
        g.lineStyle(12 * width, 0xff9e18, 0.93 * k).lineBetween(px, py, point.x, point.y);
        g.lineStyle(5 * width, 0xfffbd4, k * k).lineBetween(px, py, point.x, point.y);
        px = point.x;
        py = point.y;
      }
      g.fillStyle(0xff7216, 0.45).fillCircle(headX, headY, 12 * scale);
      g.fillStyle(0xfffbe1).fillCircle(headX, headY, 6 * scale);
    }
  }
}
