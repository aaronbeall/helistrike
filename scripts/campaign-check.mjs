import { build } from "esbuild";
import assert from "node:assert/strict";
const bundle = await build({
  stdin: {
    contents: `
 export * from "./src/sim/campaign";
 export * from "./src/catalog/campaign";
 export * from "./src/util/storage";
 export * from "./src/persist/campaignStore";
 `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const {
  CHAPTERS,
  DIFFICULTIES,
  available,
  hangar,
  newCampaign,
  validFlight,
  prepareMission,
  recordFlight,
  medalsFor,
  cleared,
  resumeCampaign,
  hasPaint,
  MemoryStore,
  setStorage,
  beginCampaign,
  selectFlight,
  finishFlight,
  loadCampaign,
  campaignSave,
  saved,
  saveFailed,
} = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const flight = { chapter: 0, difficulty: "regular", craft: "apache", paint: "standard" };
const report = {
  ...flight,
  won: true,
  reason: "",
  seconds: 44,
  bonus: false,
  kills: 3,
  shots: 18,
  hits: 15,
  damage: 20,
  objectives: 3,
  collateral: 0,
};
const initial = newCampaign("regular");
assert.deepEqual(hangar(initial), ["apache"]);
assert(!available(initial, 1));
assert(!validFlight(initial, { ...flight, craft: "little_bird" }));
assert(!validFlight(initial, { ...flight, paint: "sunrise" }));
assert(!validFlight(initial, { ...flight, chapter: 1 }));
assert(!resumeCampaign({ version: 2 }));
assert.deepEqual(
  resumeCampaign({ ...initial, selected: 1, craft: "cobra", records: { s1m2: { regular: { best: 1, medals: 7 } } } }),
  initial
);
for (const difficulty of Object.keys(DIFFICULTIES)) {
  const map = prepareMission({ ...flight, difficulty }),
    plan = map.profile.design;
  assert.equal(plan.groups.find((g) => g.id === "guards").count, DIFFICULTIES[difficulty].guards);
  assert.equal(plan.objectives.length, 3);
  assert.equal(plan.groups.filter((g) => g.kind === "sam").length, 2);
}
assert.equal(CHAPTERS[0].sortie.map.profile.design.groups.find((g) => g.id === "guards").count, 4);
assert.equal(recordFlight(initial, { ...report, seconds: 45 }).debrief.medals, 1);
assert.equal(recordFlight(initial, { ...report, won: false, bonus: true }).debrief.medals, 0);
const first = recordFlight(initial, report);
assert.equal(first.debrief.medals, 3);
assert.equal(first.save.selected, 1);
assert.equal(first.save.craft, "little_bird");
assert.deepEqual(hangar(first.save), ["apache", "little_bird"]);
assert(available(first.save, 1));
assert(!available(first.save, 2));
assert.equal(cleared(initial), 0);
const replay = recordFlight(first.save, { ...report, craft: "little_bird", bonus: true, seconds: 140 });
assert.equal(replay.debrief.newMedals, 4);
assert(!replay.debrief.firstClear);
assert.equal(replay.debrief.best, 44);
assert.equal(medalsFor(replay.save, 0), 7);
assert(hasPaint(replay.save));
const hard = recordFlight(replay.save, { ...report, difficulty: "elite", seconds: 180 });
assert.equal(hard.save.records.s1m1.elite.medals, 1);
assert.equal(hard.save.records.s1m1.regular.medals, 7);
const loss = recordFlight(hard.save, { ...report, won: false });
assert.deepEqual(loss.save, hard.save);
const second = recordFlight(loss.save, { ...report, chapter: 1, craft: "little_bird", seconds: 65 });
assert.equal(cleared(second.save), 2);
assert.deepEqual(hangar(second.save), ["apache", "little_bird", "cobra"]);
assert(!available(second.save, 2));
setStorage(new MemoryStore());
await loadCampaign();
assert.equal(campaignSave(), undefined);
beginCampaign("regular");
finishFlight(report);
selectFlight({ ...flight, craft: "little_bird" });
await saved();
await loadCampaign();
assert.equal(campaignSave().craft, "little_bird");
assert.equal(medalsFor(campaignSave(), 0), 3);
beginCampaign("veteran");
await saved();
await loadCampaign();
assert.equal(campaignSave().difficulty, "veteran");
assert.equal(cleared(campaignSave()), 0);
assert(!saveFailed());
console.log("Campaign checks passed: gating, difficulty, medals, replay, unlocks, save/load and reset.");
