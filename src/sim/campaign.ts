import { CHAPTERS, DIFFICULTIES, type Difficulty } from "../catalog/campaign";
import { CRAFT_PAINTS, type Paint } from "../catalog/camo";
import type { CraftKind } from "./crafts";
import type { TestMap } from "../catalog/testMaps";

export const COMPLETE = 1,
  CLEAN_SWEEP = 2,
  BONUS = 4;
export type { Paint } from "../catalog/camo";
export interface CampaignFlight {
  chapter: number;
  difficulty: Difficulty;
  craft: CraftKind;
  paint: Paint;
}
export interface FlightReport extends CampaignFlight {
  won: boolean;
  reason: string;
  seconds: number;
  bonus: boolean;
  kills: number;
  remaining: number;
  collateral: number;
  damage: number;
  shots: number;
  hits: number;
  objectives: number;
}
type RecordByLevel = Partial<Record<Difficulty, { medals: number; best: number }>>;
export interface CampaignSave {
  version: 2;
  legacySunrise?: boolean;
  difficulty: Difficulty;
  selected: number;
  craft: CraftKind;
  paint: Paint;
  records: Record<string, RecordByLevel>;
}
export interface Debrief {
  report: FlightReport;
  medals: number;
  newMedals: number;
  firstClear: boolean;
  best?: number;
  paintUnlocked: boolean;
}
export function newCampaign(difficulty: Difficulty): CampaignSave {
  return { version: 2, difficulty, selected: 0, craft: "apache", paint: "standard", records: {} };
}
export function medalsFor(save: CampaignSave, i: number): number {
  const record = save.records[CHAPTERS[i]!.id];
  if (!record) return 0;
  return Object.values(record).reduce((mask, r) => mask | r.medals, 0);
}
export function cleared(save: CampaignSave): number {
  let n = 0;
  while (n < CHAPTERS.length && medalsFor(save, n) & COMPLETE) n++;
  return n;
}
export function hangar(save: CampaignSave): CraftKind[] {
  const kinds: CraftKind[] = ["apache"];
  for (const c of CHAPTERS.slice(0, cleared(save))) if (c.reward) kinds.push(c.reward);
  return kinds;
}
export function hasPaint(save: CampaignSave): boolean {
  return !!save.legacySunrise || CHAPTERS.some((_, i) => medalsFor(save, i) === 7);
}
export function paintLock(save: CampaignSave, paint: Paint): string | undefined {
  const unlock = CRAFT_PAINTS[paint].unlock;
  if (!unlock) return;
  if (unlock === "medals") return hasPaint(save) ? undefined : "Earn all three medals in a mission";
  const index = CHAPTERS.findIndex(c => c.id === unlock);
  return medalsFor(save, index) & COMPLETE ? undefined : "Complete " + CHAPTERS[index]!.title;
}

export function available(save: CampaignSave, i: number): boolean {
  return Number.isInteger(i) && !!CHAPTERS[i]?.sortie && i <= cleared(save);
}
export function validFlight(save: CampaignSave, f: CampaignFlight): boolean {
  return (
    available(save, f.chapter) &&
    hangar(save).includes(f.craft) &&
    (!CHAPTERS[f.chapter]!.sortie!.map.profile!.design!.objectives.some((o) => o.escort) || f.craft === "chinook") &&
    Object.hasOwn(DIFFICULTIES, f.difficulty) &&
    Object.hasOwn(CRAFT_PAINTS, f.paint) && !paintLock(save, f.paint)
  );
}
export function resumeCampaign(value: unknown): CampaignSave | undefined {
  if (!value || typeof value !== "object") return;
  const raw = value as Partial<Omit<CampaignSave, "version">> & { version?: number };
  if ((raw.version !== 1 && raw.version !== 2) || !raw.difficulty || !Object.hasOwn(DIFFICULTIES, raw.difficulty) || !raw.records) return;
  const save = newCampaign(raw.difficulty);
  for (const c of CHAPTERS) {
    const levels = raw.records[c.id];
    if (!levels) break;
    const valid: RecordByLevel = {};
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      const record = levels[difficulty];
      if (
        record &&
        Number.isFinite(record.best) &&
        record.best >= 0 &&
        Number.isInteger(record.medals) &&
        record.medals >= 1 &&
        record.medals <= 7 &&
        record.medals & COMPLETE
      )
        valid[difficulty] = { ...record };
    }
    if (!Object.keys(valid).length) break;
    save.records[c.id] = valid;
  }
  // Preserve earned paint without crediting legacy speed medals as kills.
  if (raw.version === 1) {
    if (hasPaint(save)) save.legacySunrise = true;
    for (const levels of Object.values(save.records))
      for (const level of Object.values(levels)) level.medals &= ~CLEAN_SWEEP;
  } else if (raw.legacySunrise === true) save.legacySunrise = true;
  if (raw.selected != null && available(save, raw.selected)) save.selected = raw.selected;
  if (raw.craft && hangar(save).includes(raw.craft)) save.craft = raw.craft;
  if (raw.paint && Object.hasOwn(CRAFT_PAINTS, raw.paint) && !paintLock(save, raw.paint)) save.paint = raw.paint;
  if (!validFlight(save, { chapter: save.selected, craft: save.craft, paint: save.paint, difficulty: save.difficulty }))
    save.craft = CHAPTERS[save.selected]!.sortie!.intended;
  return save;
}

export function prepareMission(f: CampaignFlight): TestMap {
  const { map } = CHAPTERS[f.chapter]!.sortie!;
  const design = map.profile!.design!;
  const groups = design.groups.map((g) => (g.scaleGuards ? { ...g, count: DIFFICULTIES[f.difficulty].guards } : g));
  return { ...map, craft: f.craft, profile: { ...map.profile, design: { ...design, groups } } };
}

export function recordFlight(save: CampaignSave, report: FlightReport): { save: CampaignSave; debrief: Debrief } {
  if (!validFlight(save, report)) throw Error("Unavailable campaign flight");
  const { chapter, difficulty, won, seconds } = report;
  const c = CHAPTERS[chapter]!;
  const old = save.records[c.id]?.[difficulty];
  const firstClear = won && !(medalsFor(save, chapter) & COMPLETE);
  const medals = won ? COMPLETE | (report.remaining === 0 ? CLEAN_SWEEP : 0) | (report.bonus ? BONUS : 0) : 0;
  const best = won ? Math.min(old?.best ?? Infinity, seconds) : old?.best;
  let next = save;
  if (won) {
    const levels = { ...save.records[c.id], [difficulty]: { medals: (old?.medals ?? 0) | medals, best: best! } };
    next = { ...save, records: { ...save.records, [c.id]: levels } };
    if (firstClear && available(next, chapter + 1)) {
      next.selected = chapter + 1;
      next.craft = CHAPTERS[chapter + 1]!.sortie!.intended;
    }
  }
  return {
    save: next,
    debrief: {
      report,
      medals,
      newMedals: medals & ~(old?.medals ?? 0),
      firstClear,
      best,
      paintUnlocked: hasPaint(next) && !hasPaint(save),
    },
  };
}
