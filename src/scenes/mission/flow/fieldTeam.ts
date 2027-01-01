import { resolveSkin } from "../../../render/camo";
import { LAND_MODE } from "../../../sim/navGrid";
import { infantryGait, steerUnitAngle, stepOnTerrain, hullOf } from "../../../sim/navigation";
import { specOf } from "../../../sim/roster";
import { themeOf } from "../../../worldgen/theme";
import type { MissionScene } from "../../missionScene";
import type { Point } from "../../../worldgen/design";
import { groundZ, worldToScreen } from "../../../worldgen/world";
import { worldDepth, ZOff } from "../../../render/depth";
import { applyThermalHeat } from "../../../render/thermal";

type Contact = Point & { angle: number; vx: number; vy: number; image: Phaser.GameObjects.Image };

/** Noncombatant passengers run between their pickup point, the aircraft and a waiting courier. */
export class FieldTeam {
  private readonly people: Contact[] = [];
  private readonly truck?: Contact;
  private readonly screen = { x: 0, y: 0, scale: 1 };
  private thermal?: boolean;
  departed = false;
  transferred = 0;

  constructor(private readonly s: MissionScene, private readonly at: Point, count: number, delivery: boolean) {
    if (delivery) {
      const paint = themeOf(s.world.theme).camo.theater;
      this.truck = this.contact(at.x, at.y, resolveSkin(s.textures, "enemy_pickup", paint === "none" ? "woodland" : paint));
      this.truck.angle = Math.atan2(s.world.spawnY - at.y, s.world.spawnX - at.x);
      this.truck.image.setRotation(this.truck.angle + Math.PI / 2);
    }
    for (let i = 0; i < count; i++) {
      const person = this.contact(at.x + (i - (count - 1) / 2) * 19, at.y + 32, "enemy_troop_soldier");
      if (delivery) person.image.setVisible(false);
      this.people.push(person);
    }
  }

  private contact(x: number, y: number, texture: string): Contact {
    const image = this.s.add.image(0, 0, texture);
    this.s.bindWorld(image);
    return { x, y, image, angle: 0, vx: 0, vy: 0 };
  }

  private place(c: Contact): void {
    const z = groundZ(this.s.world, c.x, c.y);
    const p = worldToScreen(c.x, c.y, z, this.screen);
    c.image.setPosition(p.x, p.y).setScale(p.scale);
    this.s.fieldBars.friendly(p.x, p.y - (c === this.truck ? 43 : 25) * p.scale, p.scale);
    const depth = worldDepth(z, ZOff.body, c.y);
    if (c.image.depth !== depth) c.image.setDepth(depth);
  }

  visitContacts(visit: (x: number, y: number) => void): void {
    if (this.truck) visit(this.truck.x, this.truck.y);
    for (const person of this.people) if (person.image.visible) visit(person.x, person.y);
  }

  draw(): void {
    if (this.truck) this.place(this.truck);
    for (const c of this.people) if (c.image.visible) this.place(c);
    const on = this.s.thermal.on;
    if (on === this.thermal) return;
    this.thermal = on;
    if (this.truck) applyThermalHeat(this.truck.image, on, 0.75);
    for (const c of this.people) applyThermalHeat(c.image, on, 1);
  }

  driveHome(dt: number): boolean {
    const c = this.truck;
    if (!c) return true;
    const { world, nav } = this.s;
    if (Math.hypot(world.spawnX - c.x, world.spawnY - c.y) < 140) return true;
    const goal = nav.route(c, world.spawnX, world.spawnY, LAND_MODE, dt);
    const bearing = Math.atan2(goal.y - c.y, goal.x - c.x);
    c.angle = steerUnitAngle(c.angle, bearing, 1.65, dt);
    const speed = Math.min(72, Math.hypot(c.vx, c.vy) + 33 * dt) * Math.max(0, Math.cos(bearing - c.angle));
    c.vx = speed * Math.cos(c.angle);
    c.vy = speed * Math.sin(c.angle);
    stepOnTerrain(world, c, c.vx * dt, c.vy * dt, false, nav.onDeck, hullOf(specOf("pickup")));
    c.image.setRotation(c.angle + Math.PI / 2);
    return false;
  }

  advance(dt: number): boolean {
    const craft = this.s.player;
    if (this.truck && !this.departed) {
      this.departed = true;
      for (let i = 0; i < this.people.length; i++) {
        const c = this.people[i]!;
        c.x = craft.x + (i ? 26 : -26);
        c.y = craft.y;
        c.image.setVisible(true);
      }
    }
    const target = this.truck ? this.at : craft;
    for (let i = 0; i < this.people.length; i++) {
      const c = this.people[i]!;
      if (!c.image.visible) continue;
      const dx = target.x - c.x, dy = target.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d <= 18) {
        c.image.setVisible(false);
        this.transferred++;
        continue;
      }
      const walk = Math.sin(this.s.time.now * 0.0075 + i * 2.1);
      const step = Math.min(1, dt * 58 * infantryGait(walk) / d);
      c.x += dx * step;
      c.y += dy * step;
      c.image.setRotation(Math.atan2(dy, dx) + Math.PI / 2 + walk * 0.12);
    }
    return this.transferred === this.people.length;
  }
}
