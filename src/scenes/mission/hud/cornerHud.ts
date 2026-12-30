import { groundZ, castZ, type WorldData } from "../../../worldgen/world";
import { labelOf } from "../../../sim/roster";
import { type Unit } from "../../../sim/combat";
import type Phaser from "phaser";
import { type MissionScene } from "../../missionScene";
import { setTextColor } from "../../../render/textStyle";

/** Corner readouts: top-left flight readout, upper-right objectives + FPS stack. */
export class CornerHud {
  fpsHud!: Phaser.GameObjects.Text;
  hud!: Phaser.GameObjects.Text;
  fpsHudAt = 0;
  compact = false;

  toggleObjectives(): void {
    if (!this.s.world.hv.length || this.s.world.layout?.plan.defense) return;
    this.compact = !this.compact;
  }

  constructor(readonly s: MissionScene) {}

  /** Top-left flight readout: ALT / ELV / SPD / time scale, phase, weapon + hover target. */
  syncReadoutHud(): void {
    const h = this.s.player;
    // Flight numbers and weapon from the POV being flown (host or piloted remote).
    const pov = this.s.camera.dominantSubject();
    const fc = this.s.fireControl;
    const slot = fc.hudWeapon();
    const w = fc.hudLoadout()[slot]!;
    const ammoShown = this.s.remoteFleet.povHudRemote() ? fc.hudAmmo()[slot]! : this.s.remoteFleet.remotePoolDisplayAmmo(slot, fc.ammo[slot]!);
    const ammoS =
      this.s.debugMenu.infAmmo && Number.isFinite(ammoShown)
        ? "∞"
        : Number.isFinite(ammoShown)
          ? String(ammoShown)
          : "∞";
    const phase =
      h.phase === "grounded" || h.phase === "spool"
        ? h.spec.rotor
          ? "SPOOLING ROTORS"
          : "ENGINE START"
        : h.phase === "ready"
          ? "READY"
          : h.phase === "dead"
            ? "DOWN"
            : pov.remote
              ? `${pov.hull.name.toUpperCase()} POV`
              : "AIRBORNE";
    const ptr = this.s.worldPointer();
    const elv = groundZ(this.s.world, ptr.x, ptr.y) | 0;
    const over = this.s.fireControl.reticleUnit();
    const overLine = over ? `\n${unitHudName(this.s.world, over)}` : "";
    this.hud.setText(
      `ALT ${castZ(this.s.world, pov.x, pov.y, pov.z) | 0}   ELV ${elv}   SPD ${Math.hypot(pov.vx, pov.vy) | 0}   TIME ${this.s.liveSimScale.toFixed(2)}×\n${phase}\nWPN ${w.name}  ${ammoS}${overLine}`
    );
  }

  syncFpsHud(): void {
    if (!this.fpsHud) return;
    const now = this.s.time.now;
    if (now - this.fpsHudAt < 200) return;
    this.fpsHudAt = now;
    const fps = Math.round(this.s.game.loop.actualFps);
    this.fpsHud.setText(`${fps} FPS`);
    setTextColor(this.fpsHud, fps >= 55 ? "#6dbb4a" : fps >= 30 ? "#e8b84a" : "#ff3a22");
  }

  /** Top-right stack: [ESC]/[H] → OBJECTIVES → FPS. */
  layoutUpperRightHud(): void {
    const right = this.s.scale.width - 16;
    let y = 12;
    const gap = 8;
    const helpLp = this.s.hudLocal(right, y);
    this.s.help.button.setOrigin(1, 0).setPosition(helpLp.x, helpLp.y);
    const exitX = right - this.s.help.button.width - gap;
    const exitLp = this.s.hudLocal(exitX, y);
    this.s.flow.exitButton.setOrigin(1, 0).setPosition(exitLp.x, exitLp.y);
    y += Math.max(this.s.help.button.height, this.s.flow.exitButton.height) + 12;

    const fpsLp = this.s.hudLocal(right, this.s.checklist ? this.s.checklist.bottom + 10 : y);
    this.fpsHud.setOrigin(1, 0).setPosition(fpsLp.x, fpsLp.y);
  }
}

export function unitHudName(world: WorldData, u: Unit): string {
  if (u.hv) {
    const site = world.hv.find((h) => h.id === u.hv);
    if (site) return site.name.toUpperCase();
  }
  return labelOf(u.kind);
}
