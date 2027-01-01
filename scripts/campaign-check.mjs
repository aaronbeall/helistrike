import { build } from "esbuild";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const bundle = await build({
  stdin: {
    contents: `
 export * from "./src/sim/campaign";
 export { allCraftKinds } from "./src/sim/crafts";
 export { craftPortrait } from "./src/ui/craftPortrait";
 export { campaignEnemies } from "./src/sim/campaignEnemies";
 export { ENEMY_DEBUTS } from "./src/catalog/campaignEnemies";
 export { allKinds, specOf, isNeutral, partsRollPickIds, TROOP_WEIGHTS } from "./src/sim/roster";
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
  allCraftKinds, craftPortrait,
  CHAPTERS, campaignEnemies, ENEMY_DEBUTS, allKinds, specOf, isNeutral, partsRollPickIds, TROOP_WEIGHTS,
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
  paintLock,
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
for (const kind of allCraftKinds()) assert(existsSync("public" + craftPortrait(kind)), `Missing portrait for ${kind}`);
const flight = { chapter: 0, difficulty: "regular", craft: "apache", paint: "standard" };
const report = {
  ...flight,
  won: true,
  reason: "",
  seconds: 44,
  bonus: false,
  kills: 3,
  remaining: 0,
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
assert.deepEqual(Object.keys(ENEMY_DEBUTS), CHAPTERS.map(c => c.id));
assert.deepEqual(Object.values(ENEMY_DEBUTS).flatMap(d => d.units).sort(), allKinds().filter(k => !isNeutral(k)).sort());
assert.equal(campaignEnemies(), undefined);
assert.throws(() => campaignEnemies("missing"), /Unknown campaign/);
for (const { id } of CHAPTERS) {
  const pool = campaignEnemies(id);
  for (const kind of allKinds().filter(isNeutral)) assert(pool.allows(kind));
  for (const [kind] of pool.crew) assert(pool.allows(kind));
  if (id < "s1m6") {
    assert(!pool.allows("hangar") && !pool.allows("control_tower"));
    if (id !== "s1m1") assert.equal(pool.weapon("boat"), "cannon");
  }
}
for (const [chapter, kinds] of Object.entries({
  s1m3: ["ammo_depot", "fuel_tank", "ptboat"], s1m4: ["tanker"], s2m1: ["heli"], s1m5: ["apc", "flak"],
  s1m6: ["parked_bomber", "military_heli_platform"], s1m7: ["destroyer"],
})) {
  const previous = CHAPTERS[CHAPTERS.findIndex(c => c.id === chapter) - 1].id;
  for (const kind of kinds) {
    assert(!campaignEnemies(previous).allows(kind));
    assert(campaignEnemies(chapter).allows(kind));
  }
}
assert(specOf("tanker").volatile.damage > specOf("truck").health);
assert(specOf("ammo_depot").volatile.cookoff > 1);
assert(specOf("flak").weapon.scatter.rounds > 1);
assert(specOf("flak").weapon.range < specOf("tower").weapon.range);
assert.deepEqual(specOf("destroyer").guns.map(g => g.weapon.kind), ["cannon", "cannon"]);
assert(specOf("apc").deploy.troops.every(k => campaignEnemies("s1m5").allows(k)));
for (const pad of ["military_heli_platform", "military_heli_platform_sea"])
  assert.equal(specOf(pad).launch.kind, "heli_small");
assert.equal(campaignEnemies("s1m7").weapon("battleship"), undefined);
assert.equal(campaignEnemies("s1m6").weapon("boat", "sam"), "sam");
assert.throws(() => campaignEnemies("s1m7").check("lav_aa"), /unavailable/);
assert.throws(() => campaignEnemies("s1m5").check("boat", "sam"), /unavailable/);
assert.throws(() => campaignEnemies("s1m2").check("tower", "aa"), /unavailable/);
assert.deepEqual(campaignEnemies("s1m1").crew.map(([k]) => k), ["soldier"]);
assert.deepEqual(campaignEnemies("s1m2").crew.map(([k]) => k).sort(), ["gunner", "rpg", "soldier"]);
assert.deepEqual(campaignEnemies("s3m7").crew, TROOP_WEIGHTS);
for (const kind of ["boat", "tower"])
  assert.deepEqual(campaignEnemies("s1m7").guns[kind].map(([k]) => k), partsRollPickIds(kind));
for (const chapter of CHAPTERS.slice(0, 7)) {
  const { design: plan, shapeImage } = chapter.sortie.map.profile;
  assert.equal(shapeImage?.url, "maps/" + chapter.id + ".png");
  assert.equal(shapeImage.mode, "height");
  assert(plan.airbase, chapter.title + " needs a launch pad");
  assert([1, 2].includes(plan.airbase.guards.length), chapter.title + " needs one or two base guards");
  assert(!plan.objectives.some(o => o.type === "hold"), chapter.title + " has a timed hold");
  let passengers = 0;
  for (const o of plan.objectives) {
    passengers += (o.board ?? 0) - (o.handoff ?? 0);
    assert(passengers >= 0, chapter.title + " drops passengers before pickup");
  }
  if (chapter.id === "s1m2") {
    const officer = plan.objectives.find(o => o.id === "post");
    assert.equal(officer.type, "intercept");
    assert.equal(officer.limit, undefined);
    assert.equal(officer.pickup.vehicle, "truck");
    assert.equal(plan.objectives.find(o => o.id === "exfil").after, officer.id);
    assert.deepEqual(chapter.sortie.steps.slice(1, 3), [["post"], ["exfil"]]);
  }
  assert.equal(chapter.sortie.steps.length, chapter.sortie.objectives.length);
  assert.deepEqual(new Set(chapter.sortie.steps.flat()), new Set(plan.objectives.map((o) => o.id)));
  const sizes = Object.keys(DIFFICULTIES).map((difficulty) => {
    const map = prepareMission({ ...flight, chapter: CHAPTERS.indexOf(chapter), difficulty });
    const { groups, chapter: id } = map.profile.design;
    assert.equal(id, chapter.id);
    const pool = campaignEnemies(id);
    for (const g of groups) pool.check(g.kind, g.mount);
    for (const kind of ENEMY_DEBUTS[id].units)
      assert(groups.some(g => g.kind === kind), id + " missing " + kind);
    for (const kind of ["boat", "tower"])
      for (const mount of ENEMY_DEBUTS[id][kind] ?? [])
        assert(groups.some(g => g.kind === kind && g.mount === mount), id + " missing " + kind + "/" + mount);
    return map.profile.design.groups.reduce((count, g) => count + (g.reserve ? 0 : (g.count ?? 1)), 0);
  });
  assert(sizes[1] >= 60 && sizes[0] < sizes[1] && sizes[1] < sizes[2] && sizes[2] < sizes[3], chapter.title);
  for (const o of plan.objectives)
    if (o.board || o.handoff || o.at === plan.start) {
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
assert(!resumeCampaign({ ...initial, version: 3 }));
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
    ["truck", "truck"]
  );
  assert(plan.triggers.find((t) => t.when.objective === trucks.id && !t.when.nearGroup).radioDelay > 0);
  assert.equal(plan.objectives.find((o) => o.id === "column").after, trucks.id);
  assert(!plan.objectives.some((o) => o.id === "ravine"));
  const ambush = plan.triggers.find((t) => t.when.objective === trucks.id && t.when.nearGroup);
  assert.equal(ambush.when.nearGroup.id, "column");
  assert(ambush.when.nearGroup.radius > 0);
  assert.equal(plan.groups.find((g) => g.id === "relay").kind, "military_power_station");
  assert.equal(plan.groups.filter((g) => g.mount === "arty").length, 2);
  assert.equal(plan.groups.filter((g) => g.mount === "sam").length, 2);
  assert.equal(plan.groups.filter((g) => g.kind === "sam").length, 1);
}
assert.equal(CHAPTERS[0].sortie.map.profile.design.groups.find((g) => g.scaleGuards).count, 4);
assert.equal(recordFlight(initial, { ...report, seconds: 1, remaining: 1 }).debrief.medals, 1);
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
assert.equal(recordFlight(initial, { ...report, seconds: 900 }).debrief.medals, 3);
const migrated = resumeCampaign({ ...replay.save, version: 1 });
assert.equal(medalsFor(migrated, 0), 5);
assert(hasPaint(resumeCampaign(migrated)));
const hard = recordFlight(replay.save, { ...report, difficulty: "elite", seconds: 180, remaining: 1 });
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
  assert.equal(hangar(progress).includes("viper"), chapter === 6);
  if (chapter === 6) assert.equal(craft, "viper");
  if (chapter === 4) assert(!validFlight(progress, { ...flight, chapter }));
  assert.equal(validFlight(progress, { ...flight, chapter, craft, paint: "green" }), chapter >= 6);
  const result = recordFlight(progress, { ...report, chapter, craft });
  progress = resumeCampaign(result.save);
  assert.equal(cleared(progress), chapter + 1);
}
assert(hangar(progress).includes("viper"));
assert.equal(resumeCampaign({ ...progress, paint: "green" }).paint, "green");
assert.equal(resumeCampaign({ ...replay.save, paint: "sunrise" }).paint, "sunrise");
for (const [paint, mission] of [["desert", "s2m6"], ["blackSun", "s3m5"]]) {
  assert(!validFlight(progress, { ...flight, paint }));
  assert.equal(resumeCampaign({ ...progress, paint }).paint, "standard");
  const record = { regular: { medals: 1, best: 42 } };
  assert.equal(paintLock({ ...progress, records: { ...progress.records, [mission]: record } }, paint), undefined);
}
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
console.log("Campaign checks passed: enemy progression, gating, difficulty, medals, replay, unlocks, save/load and reset.");
