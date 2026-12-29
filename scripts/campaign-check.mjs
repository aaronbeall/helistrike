import { build } from "esbuild";
import assert from "node:assert/strict";
const bundle = await build({
  stdin: {
    contents: `
 export * from "./src/sim/campaign";
 export * from "./src/sim/fortifiedHull";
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
  segmentDamage,
  brokenMounts,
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
for (const level of Object.values(DIFFICULTIES)) {
  const max = 3360 * level.armor;
  const hull = { max, health: max, turrets: [0, 0, 0, 0], disabledGuns: 0 };
  for (let n = 1; n <= 4; n++) {
    hull.health -= segmentDamage(hull, max);
    assert.equal(segmentDamage(hull, max), 0);
    hull.disabledGuns = brokenMounts(hull);
    assert.equal(hull.disabledGuns, n);
    assert(hull.health > 0);
  }
  assert(segmentDamage(hull, max) >= hull.health);
}
for (const chapter of CHAPTERS.slice(0, 7)) {
  const { design: plan, shapeImage } = chapter.sortie.map.profile;
  assert.equal(shapeImage?.url, "maps/" + chapter.id + ".png");
  assert.equal(shapeImage.mode, "height");
  assert.equal(chapter.sortie.steps.length, chapter.sortie.objectives.length);
  assert.deepEqual(new Set(chapter.sortie.steps.flat()), new Set(plan.objectives.map((o) => o.id)));
  const sizes = Object.keys(DIFFICULTIES).map((difficulty) => {
    const map = prepareMission({ ...flight, chapter: CHAPTERS.indexOf(chapter), difficulty });
    return map.profile.design.groups.reduce((count, g) => count + (g.reserve ? 0 : (g.count ?? 1)), 0);
  });
  assert(sizes[1] >= 60 && sizes[0] < sizes[1] && sizes[1] < sizes[2] && sizes[2] < sizes[3], chapter.title);
  for (const o of plan.objectives)
    if (o.board || o.at === plan.start) {
      assert.equal(o.type, "land");
      assert.equal(o.seconds, undefined);
    }
  let last = plan.anchors[plan.start],
    distance = 0;
  for (const o of plan.objectives) {
    const point = plan.anchors[o.at ?? plan.groups.find((g) => g.id === o.group).at];
    distance += Math.hypot(point.x - last.x, point.y - last.y);
    last = point;
  }
  assert(distance > 10000, chapter.title + " route is too short");
}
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
  assert.equal(plan.groups.find((g) => g.scaleGuards).count, DIFFICULTIES[difficulty].guards);
  assert.equal(plan.objectives.length, 6);
  const radar = plan.objectives.find((o) => o.id === "station");
  assert.deepEqual([radar.group, ...radar.also], ["battery", "station"]);
  assert(!plan.objectives.some((o) => o.id === "battery"));
  const trucks = plan.objectives.find((o) => o.id === "scouts");
  assert.deepEqual(
    [trucks.group, ...trucks.also].map((id) => plan.groups.find((g) => g.id === id).kind),
    ["truck", "tanker"]
  );
  assert(plan.triggers.find((t) => t.when.objective === trucks.id && !t.when.nearGroup).radioDelay > 0);
  assert.equal(plan.objectives.find((o) => o.id === "column").after, trucks.id);
  assert(!plan.objectives.some((o) => o.id === "ravine"));
  const ambush = plan.triggers.find((t) => t.when.objective === trucks.id && t.when.nearGroup);
  assert.equal(ambush.when.nearGroup.id, "column");
  assert(ambush.when.nearGroup.radius > 0);
  assert(!plan.objectives.some((o) => o.type === "hold"));
  assert.equal(plan.groups.find((g) => g.id === "relay").kind, "military_power_station");
  assert.equal(plan.groups.filter((g) => g.mount === "arty").length, 2);
  assert.equal(plan.groups.filter((g) => g.mount === "sam").length, 2);
  assert.equal(plan.groups.filter((g) => g.kind === "sam").length, 1);
}
assert.equal(CHAPTERS[0].sortie.map.profile.design.groups.find((g) => g.scaleGuards).count, 4);
assert.equal(recordFlight(initial, { ...report, seconds: 125 }).debrief.medals, 1);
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
assert(available(second.save, 2));
let progress = second.save;
for (let chapter = 2; chapter < 7; chapter++) {
  const craft = CHAPTERS[chapter].sortie.intended;
  assert.equal(progress.selected, chapter);
  assert.equal(progress.craft, craft);
  if (chapter === 4) assert(!validFlight(progress, { ...flight, chapter }));
  assert.equal(validFlight(progress, { ...flight, chapter, craft, paint: "green" }), chapter >= 6);
  const result = recordFlight(progress, { ...report, chapter, craft });
  progress = resumeCampaign(result.save);
  assert.equal(cleared(progress), chapter + 1);
}
assert(hangar(progress).includes("viper"));
assert(!available(progress, 7));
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
