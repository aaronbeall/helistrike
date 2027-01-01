import type { MissionScene } from "../../missionScene";
import type { Unit } from "../../../sim/combat";
import { heightOf, radius } from "../../../sim/combat";
import { formatMeters } from "../../../util/format";
import { groundZ, projectX, projectY } from "../../../worldgen/world";
import { RADIO_BOTTOM } from "./campaignRadio";

function turn(from: number, to: number, blend: number): number {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * blend;
}

function ramp(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

const FULL_SIZE_METERS = 400;
const MIN_SIZE_METERS = 3200;
const MIN_ARROW_SCALE = 0.55;

function pointer() {
  return { x: 0, y: 0, angle: 0, bearing: 0, distance: -1, unit: undefined as Unit | undefined,
    visible: false, edge: false, pulse: 0, labelOffset: 0 };
}

/** Objective guidance follows the bearing to the HUD boundary, then settles over the target. */
export class ObjectivePointers {
  private states: ReturnType<typeof pointer>[] = [];

  constructor(private readonly s: MissionScene) {}

  create(): void {
    this.states = this.s.world.hv.map(pointer);
    for (const label of this.s.hvArrowLabels) {
      label.setFontSize(11).setStroke("#111510", 2).setBackgroundColor("rgba(13,18,16,0.84)").setPadding(4, 2);
    }
  }

  draw(): void {
    const s = this.s, mission = s.objectiveFeed, g = s.hvGfx;
    const { width: w, height: h } = s.scale;
    const cx = w / 2, cy = h / 2, cam = s.cameras.main, view = cam.worldView;
    if (!view.width || !view.height) return;
    const dt = Math.min(0.08, s.game.loop.delta / 1000);
    const follow = 1 - Math.exp(-dt * 16);
    for (let i = 0; i < this.states.length; i++) {
      const state = this.states[i]!, spec = s.world.hv[i]!, label = s.hvArrowLabels[i]!;
      if (s.camera.mapBlend > 0.12 || !mission.active(spec.id)) {
        if (state.visible) label.setVisible(false);
        state.visible = false;
        continue;
      }
      const unit = mission.target(spec.id), target = unit ?? spec;
      const z = unit?.z ?? groundZ(s.world, target.x, target.y);
      const x = (projectX(target.x, target.y, z) - view.x) * w / view.width;
      const y = (projectY(target.y, z) - view.y) * h / view.height;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        label.setVisible(false);
        state.visible = false;
        continue;
      }
      const bearing = Math.atan2(y - cy, x - cx);
      const margin = Math.min(x, w - x, y, h - y);
      const edge = margin < (state.edge ? 64 : 32);
      const fresh = !state.visible || state.unit !== unit;
      if (fresh) state.pulse = 0.65;
      state.unit = unit;
      state.bearing = !state.visible || !state.edge ? bearing : turn(state.bearing, bearing, follow);
      const dx = Math.cos(state.bearing), dy = Math.sin(state.bearing);
      // Intersect the ray with the inset screen, then ease around the HUD corners.
      const top = Math.min(RADIO_BOTTOM + 48, cy * 0.62);
      const bottom = Math.min(122, cy * 0.5);
      const reach = Math.min((cx - 46) / Math.max(0.001, Math.abs(dx)),
        (cy - (dy < 0 ? top : bottom)) / Math.max(0.001, Math.abs(dy)));
      let ax = cx + dx * reach, ay = cy + dy * reach;
      const right = ramp((ax - w + 490) / 140);
      const left = ramp((350 - ax) / 130);
      const floor = h - Math.min(cy * 0.72, bottom + 100 * left + 62 * right);
      const ceiling = top + Math.max(0, Math.min((s.checklist?.bottom ?? 51) + 45, cy) - top) * right;
      ay = Math.max(ceiling, Math.min(floor, ay));
      const above = unit ? (radius(unit.kind) + heightOf(unit.kind) * 0.35) * cam.zoom + 23 : 25;
      const blend = ramp((margin - 20) / 84);
      ax += (x - ax) * blend;
      ay += (Math.max(65, y - above) - ay) * blend;
      const angle = edge ? state.bearing : Math.PI / 2;
      const k = !state.visible || (fresh && !edge) ? 1 : edge ? follow : 1 - Math.exp(-dt * 32);
      state.x += (ax - state.x) * k;
      state.y += (ay - state.y) * k;
      state.angle = state.visible ? turn(state.angle, angle, follow) : angle;
      state.visible = true;
      state.edge = edge;
      state.pulse = Math.max(0, state.pulse - dt);
      const pulse = state.pulse / 0.65;
      const meters = Math.hypot(target.x - s.player.x, target.y - s.player.y);
      const range = ramp((meters - FULL_SIZE_METERS) / (MIN_SIZE_METERS - FULL_SIZE_METERS));
      const scale = 1 - (1 - MIN_ARROW_SCALE) * range;
      const labelGap = 20 * scale + 8;
      g.save();
      g.translateCanvas(state.x, state.y);
      g.rotateCanvas(state.angle);
      g.scaleCanvas(scale, scale);
      if (pulse > 0) g.lineStyle(2.5, 0xffcf61, pulse).strokeCircle(0, 0, 20 + 20 * (1 - pulse));
      g.fillStyle(0x10140f, 0.94).fillTriangle(19, 0, -10, -15, -10, 15);
      g.fillStyle(0xffb532, 1).fillTriangle(15, 0, -8, -11, -8, 11);
      g.fillStyle(0x10140f, 1).fillTriangle(1, 0, -11, -6, -11, 6);
      g.lineStyle(5, 0x10140f, 1).lineBetween(-17, -9, -10, 0).lineBetween(-10, 0, -17, 9);
      g.lineStyle(2.5, 0xffedba, 1).lineBetween(-17, -9, -10, 0).lineBetween(-10, 0, -17, 9);
      g.restore();
      const distance = Math.round(meters / 10) * 10;
      if (state.distance !== distance) {
        state.distance = distance;
        label.setText(spec.name + "\n" + formatMeters(distance));
      }
      label.setScale(scale);
      const halfW = label.displayWidth / 2, halfH = label.displayHeight / 2;
      let lx = Math.max(halfW + 6, Math.min(w - halfW - 6,
        state.x - Math.cos(state.angle) * (labelGap + halfW)));
      const ly = Math.max(halfH + 4, Math.min(h - halfH - 4,
        state.y - Math.sin(state.angle) * (labelGap + halfH)));
      // Leave the tip on its bearing and stagger only the captions.
      let offset = 0;
      const telemetry = ramp((100 - ly) / 42) * ramp((340 - lx) / 40);
      lx += telemetry * (halfW + 28);
      offset = Math.max(0, 85 - ly) * telemetry;
      for (let j = 0; j < i; j++) {
        const other = s.hvArrowLabels[j]!;
        if (!other.visible) continue;
        const overlap = halfW + other.displayWidth / 2 + 8 - Math.abs(lx - cx - other.x);
        if (overlap <= 0) continue;
        const gap = halfH + other.displayHeight / 2 + 6;
        const dy = ly - cy - other.y;
        if (Math.abs(dy + offset) < gap) offset = (ly < cy ? gap : -gap) - dy;
      }
      state.labelOffset += (offset - state.labelOffset) * (fresh ? 1 : follow);
      label.setVisible(true).setPosition(lx - cx, ly + state.labelOffset - cy);
    }
  }
}
