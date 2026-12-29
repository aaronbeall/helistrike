import { storage } from "../util/storage";
import {
  newCampaign,
  resumeCampaign,
  recordFlight,
  validFlight,
  type CampaignSave,
  type CampaignFlight,
  type FlightReport,
} from "../sim/campaign";
import type { Difficulty } from "../catalog/campaign";

const KEY = "campaign.blackSun.v1";
let current: CampaignSave | undefined;
let pending = Promise.resolve();
let failed = false;
export async function loadCampaign(): Promise<void> {
  current = resumeCampaign(await storage().read(KEY));
}
export function campaignSave() {
  return current;
}
export function saveFailed() {
  return failed;
}
export function saved() {
  return pending;
}
function commit(next: CampaignSave) {
  current = next;
  const store = storage();
  pending = pending
    .then(async () => {
      await store.write(KEY, next);
      const value = await store.read(KEY);
      failed = JSON.stringify(value) !== JSON.stringify(next);
    })
    .catch(() => {
      failed = true;
    });
}
export function beginCampaign(difficulty: Difficulty) {
  commit(newCampaign(difficulty));
}
export function selectFlight(f: CampaignFlight) {
  if (!current || !validFlight(current, f)) throw Error("Locked sortie");
  commit({ ...current, selected: f.chapter, craft: f.craft, paint: f.paint, difficulty: f.difficulty });
}
export function finishFlight(report: FlightReport) {
  const result = recordFlight(current!, report);
  commit(result.save);
  return result.debrief;
}
