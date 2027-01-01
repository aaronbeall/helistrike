import Phaser from "phaser";
import { radius, type Shot, type Unit } from "../../../sim/combat";
import { WORLD } from "../../../worldgen/world";
import type { MissionScene } from "../../missionScene";
import { isNeutral, specOf } from "../../../sim/roster";
import { footprintHalfX, footprintHalfY, footprintInto } from "../../../render/footprint";
import { fillCircleFast, lineFast, strokeCircleFast } from "../../../render/fastShapes";

/** Map disc radius (px) and the world diameter it shows (larger = zoomed out). */
const MAP_R = 84;
const CENTER_INSET = 18 + 88;
const FRIENDLY = 0x81cbff;
const MAP_SPAN = 2600;
/** Screen px per world unit. */
const MAP_SCALE = (MAP_R * 2) / MAP_SPAN;
/** Minimap terrain texture (topographic, built at mission start), sized 1:1 with the screen so its lines stay crisp. */
export const MINIMAP_TEX = "map_topo";
export const MINIMAP_TEX_PX = Math.ceil(WORLD * MAP_SCALE);
/** Civilian structures: gray, not hostile red. */
const NEUTRAL_MARK = 0x9a9890;
/** Power pylons: tiny dots so a line reads as a dotted trace, not a row of buildings. */
const PYLON_DOT_R = 1;
/** Smallest blip radius (px) so small units still read. */
const MIN_BLIP_R = 1.25;
/** Unit (not building) blip radius (px) = K × √(world radius): small hulls stay visible, big ones don't balloon. */
const UNIT_BLIP_K = 0.6;
/** Smallest unit blip radius (px). */
const MIN_UNIT_BLIP_R = 2;
/** HV target arrows (px): gap past the blip, length, half-width. */
const HV_ARROW_GAP = 2;
const HV_ARROW_LEN = 6.5;
const HV_ARROW_HALF_W = 3.5;
/** Arrow fill + dark outline (px) so they read on any terrain. */
const HV_ARROW_RGB = 0xffe08a;
const HV_ARROW_EDGE_RGB = 0x12100c;
const HV_ARROW_EDGE = 1.25;
const ARROW_PASSES = [HV_ARROW_EDGE, 0] as const;

/** Minimap: missiles / rockets / seekers — not gun tracers or beams. */
function shotShowsOnRadar(s: Shot): boolean {
  // Call-strike shells are tagged bomblet to skip lock HUD, but should still blip.
  if (s.st?.callStrikeMarkId != null) return true;
  if (s.st?.bomblet) return false;
  if (s.beh?.launch.mode === "beam") return false;
  if (s.beh?.payload?.remote) return false;
  if (s.beh?.guidance) return true;
  if (s.motor != null || s.cruise != null) return true;
  if (s.beh?.exhaust) return true;
  const look = s.look ?? s.beh?.art.look ?? "";
  return /missile|guided|rocket|aam|photon|mini_rocket|artillery/i.test(look);
}

/** Corner radar: topographic terrain under live unit / remote / shot blips. */
export class Minimap {
  gfx!: Phaser.GameObjects.Graphics;
  bg!: Phaser.GameObjects.Graphics;
  terrain!: Phaser.GameObjects.Image;
  mask!: Phaser.GameObjects.Graphics;

  private hv: Unit[] = [];
  private mobile: Unit[] = [];

  constructor(readonly s: MissionScene) {}

  private readonly friendly = (x: number, y: number): void => {
    const dx = (x - this.s.player.x) * MAP_SCALE, dy = (y - this.s.player.y) * MAP_SCALE;
    if (dx * dx + dy * dy > MAP_R * MAP_R) return;
    const mx = CENTER_INSET + dx, my = this.s.scale.height - CENTER_INSET + dy;
    this.gfx.fillStyle(0x0a2034, 1).fillTriangle(mx - 4, my - 3, mx + 4, my - 3, mx, my + 4);
    this.gfx.fillStyle(FRIENDLY, 1).fillTriangle(mx - 3, my - 2, mx + 3, my - 2, mx, my + 3);
  };

  draw(): void {
    const cx = CENTER_INSET;
    const cy = this.s.scale.height - CENTER_INSET;
    const mapR = MAP_R;
    const s = MAP_SCALE;
    this.terrain.setDisplaySize(WORLD * s, WORLD * s);
    const tp = this.s.hudLocal(cx - (this.s.player.x - WORLD / 2) * s, cy - (this.s.player.y - WORLD / 2) * s);
    // Whole pixels: the 1:1 texture's lines stay sharp instead of smearing between texels.
    this.terrain.setPosition(Math.round(tp.x), Math.round(tp.y));
    this.gfx.clear();
    const rimR = 90;
    const g = this.gfx;
    strokeCircleFast(g, cx, cy, rimR, 2, 0xe8b84a, 0.85);
    strokeCircleFast(g, cx, cy, 45, 1, 0xe8b84a, 0.2);
    const px = this.s.player.x;
    const py = this.s.player.y;
    const mark = 0xe8b84a;
    // Structures first so units (e.g. on bridge decks) mark above them; HV arrows over everything.
    const hv = this.hv;
    const mobile = this.mobile;
    hv.length = 0;
    mobile.length = 0;
    for (const u of this.s.units) {
      if (u.dead) continue;
      if (Math.hypot(u.x - px, u.y - py) * s > mapR) continue;
      if (specOf(u.kind).building) this.mark(u, cx, cy, px, py, s);
      else mobile.push(u);
    }
    for (const u of mobile) this.mark(u, cx, cy, px, py, s);
    const designed = this.s.designed;
    if (designed) {
      const { plan, points } = designed.layout;
      const optional=plan.bonus && designed.bonus==null && designed.live(plan.bonus.group);
      if(optional){
        const dx=(optional.x-px)*s,dy=(optional.y-py)*s;
        const k=Math.min(1,rimR/Math.max(1,Math.hypot(dx,dy)));
        strokeCircleFast(g,cx+dx*k,cy+dy*k,6,2,0xffcd54,1);
      }
      const base = plan.defense && designed.live(plan.defense.base);
      if (base) this.friendly(base.x, base.y);
      for (let i = 0; i < plan.objectives.length; i++) {
        const o = plan.objectives[i]!;
        const team = o.board || o.handoff ? designed.teamAt(i) : undefined;
        team?.visitContacts(this.friendly);
        if (!("at" in o) || !designed.active(o.id)) continue;
        const target = o.type === "clear" && designed.target(o.id);
        if (target) {
          const tx = (target.x - px) * s, ty = (target.y - py) * s;
          const f = Math.min(1, rimR / Math.max(1, Math.hypot(tx, ty)));
          this.s.drawMiniDiamond(cx + tx * f, cy + ty * f, 6, 0xff7045);
          continue;
        }
        if (o.radius === "map") continue;
        const p = points[o.at]!, dx = (p.x-px)*s, dy = (p.y-py)*s;
        const k = Math.min(1, rimR/Math.max(1,Math.hypot(dx,dy)));
        if (!team) this.s.drawMiniDiamond(cx+dx*k,cy+dy*k,6,0x68ffff);
        if (k === 1) strokeCircleFast(g,cx+dx,cy+dy,o.radius*s,2,0x68ffff,0.9);
      }
    }
    for (const u of hv) this.hvArrows(u, cx + (u.x - px) * s, cy + (u.y - py) * s, s);
    for (const r of this.s.remotes) {
      if (r.detonate || r.dock) continue;
      // Posted guards belong to the mission. Player remotes keep their rim marker on autopilot.
      if (r.post) {
        this.friendly(r.x, r.y);
        continue;
      }
      const dx = (r.x - px) * s;
      const dy = (r.y - py) * s;
      const d = Math.hypot(dx, dy);
      const k = d > rimR ? rimR / d : 1;
      this.s.drawMiniDiamond(cx + dx * k, cy + dy * k, 4.5, mark);
    }
    for (const shot of this.s.shots) {
      if (!shotShowsOnRadar(shot)) continue;
      const mx = cx + (shot.x - px) * s;
      const my = cy + (shot.y - py) * s;
      if (Math.hypot(mx - cx, my - cy) > mapR) continue;
      // Player/friendly yellow; enemy red.
      const shotMark = shot.from === "enemy" ? 0xff5a3a : mark;
      this.s.drawMiniMissileTick(mx, my, shot.angle, shotMark);
    }
    g.fillStyle(0xe8b84a, 1);
    fillCircleFast(g, cx, cy, 3);
    lineFast(g, cx, cy, cx + Math.cos(this.s.player.angle) * 12, cy + Math.sin(this.s.player.angle) * 12, 1.5, 0xe8b84a, 1);
  }

  private mark(u: Unit, cx: number, cy: number, px: number, py: number, s: number): void {
    this.gfx.fillStyle(u.hv ? 0xff5a3a : isNeutral(u.kind) ? NEUTRAL_MARK : 0xc45c28, 1);
    this.blip(u, cx + (u.x - px) * s, cy + (u.y - py) * s, s);
    if (u.hv && (!this.s.designed || this.s.designed.marksTarget(u.hv, u))) this.hv.push(u);
  }

  /** Buildings mark their footprint (rotated rect or circle); units a circle at their scaled radius. */
  private blip(u: Unit, mx: number, my: number, s: number): void {
    const g = this.gfx;
    if (u.kind === "pylon") return fillCircleFast(g, mx, my, PYLON_DOT_R);
    if (!specOf(u.kind).building) return fillCircleFast(g, mx, my, unitBlipR(u));
    const fp = footprintInto(u);
    if (fp.shape === "circle") return fillCircleFast(g, mx, my, Math.max(MIN_BLIP_R, fp.r * s));
    const hl = Math.max(MIN_BLIP_R, fp.halfL * s);
    const hw = Math.max(MIN_BLIP_R, fp.halfW * s);
    const c = Math.cos(fp.angle);
    const n = Math.sin(fp.angle);
    const ax = c * hl;
    const ay = n * hl;
    const bx = -n * hw;
    const by = c * hw;
    g.fillTriangle(mx + ax + bx, my + ay + by, mx + ax - bx, my + ay - by, mx - ax - bx, my - ay - by);
    g.fillTriangle(mx + ax + bx, my + ay + by, mx - ax - bx, my - ay - by, mx - ax + bx, my - ay + by);
  }

  /** Four arrows pointing in at an HV target from each side of its blip. */
  private hvArrows(u: Unit, mx: number, my: number, s: number): void {
    const g = this.gfx;
    const fp = footprintInto(u);
    const building = !!specOf(u.kind).building;
    const rx = (building ? Math.max(MIN_BLIP_R, footprintHalfX(fp) * s) : unitBlipR(u)) + HV_ARROW_GAP;
    const ry = (building ? Math.max(MIN_BLIP_R, footprintHalfY(fp) * s) : unitBlipR(u)) + HV_ARROW_GAP;
    // Outline pass (grown arrow), then the fill.
    for (const e of ARROW_PASSES) {
      g.fillStyle(e ? HV_ARROW_EDGE_RGB : HV_ARROW_RGB, e ? 0.9 : 1);
      const l = HV_ARROW_LEN + e;
      const w = HV_ARROW_HALF_W + e;
      const gy = ry - e;
      const gx = rx - e;
      g.fillTriangle(mx, my - gy, mx - w, my - gy - l, mx + w, my - gy - l);
      g.fillTriangle(mx, my + gy, mx - w, my + gy + l, mx + w, my + gy + l);
      g.fillTriangle(mx - gx, my, mx - gx - l, my - w, mx - gx - l, my + w);
      g.fillTriangle(mx + gx, my, mx + gx + l, my - w, mx + gx + l, my + w);
    }
  }
}

function unitBlipR(u: Unit): number {
  return Math.max(MIN_UNIT_BLIP_R, UNIT_BLIP_K * Math.sqrt(radius(u.kind)));
}
