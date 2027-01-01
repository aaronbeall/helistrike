# Modes plan: Campaign, Rogue, Last Stand

Design plan for the full game structure, building on `game-modes.md`. The campaign supports saved progression through all seven Wildlands missions. Later missions remain planned. Crossroads and the [authored map tools](designed-maps.md) are playable. Wireframes for every screen are in [`modes-plan.html`](modes-plan.html) (open in a browser).

| Mode | Shape | Progress |
|---|---|---|
| Story Campaign | 3 sectors played in order, 7 designed missions each (21 total) | Campaign-only craft unlocks, medals, paint |
| Rogue Operation | 3 acts on a branching map, ~12 generated missions, flown from a carrier or FOB with your whole fleet | Run ends when the fleet is gone; rogue-only research |
| Last Stand | Endless waves against your base on a fixed arena | Best wave and score per arena, craft, difficulty |
| Skirmish | Today's mode: one generated mission | Gains the debrief screen and new objective types |

---

## Decisions

Answers to the open questions in `game-modes.md`.

- **Sector order:** sequential. Beating a sector's boss opens the next sector and unlocks its starting craft. Campaign unlocks accumulate across sectors.
- **Mission count:** 7 per sector (6 + boss), 21 total, about one craft unlock per mission.
- **Loadouts:** a craft comes with its existing weapon presets (`catalog/weaponPresets`). No separate weapon unlocks in the campaign.
- **Story delivery:** briefing card (portrait + 3–5 lines), event-triggered radio lines in mission, existing stingers, a debrief line that sets up the next mission. No cutscenes.
- **Bosses:** one multi-part unit per sector (destructible sections, then a core), built from existing parts: pop-off turrets, hulk break-apart, battleship hulls.
- **Replay and medals:** any finished mission is replayable with any craft unlocked so far. Three medals: complete, Clean Sweep (100% kills), bonus objective. Earn all three on one mission to unlock Sunrise digital camo. Island Hopper unlocks Wildlands woodland camo, Ghost Lab unlocks Scorched Earth desert camo and Sky Fortress unlocks Black Sun dazzle camo.
- **Unlock tracks:** campaign unlocks and rogue research are separate and never carry into each other. Skirmish and Last Stand offer a starter set of 3 plus anything unlocked in either track.
- **Difficulty:** chosen at the start of a campaign, run or Last Stand. The campaign can change it between missions (medals record it); a rogue run locks it; in Last Stand it sets the starting wave and growth rate.

---

## Story campaign: Operation Black Sun

You fly for Talon Wing, a small coalition strike unit. The Vanta Consortium, a private military company, has taken over a border region and is moving crates of strange crystal out of it. Talon Wing follows the crates through three sectors, from river valleys to desert test ranges to an alien site under a volcano. Names are placeholders.

| Sector | Theaters | Starts with | Unlocks | Boss → reward |
|---|---|---|---|---|
| 1 · Wildlands | River Run, Pine Lakes, Blackwater Delta, Red Rock Wash, Coastal Strike, Island Chain | Apache | Little Bird, Cobra, Black Hawk, Chinook, Osprey | Ironclad (coastal dreadnought) → Viper, opens Sector 2 |
| 2 · Scorched Earth | Desert Flats, Golden Scar, Highland Siege | Viper + Sector 1 craft | Warthog, Lightning II, Gunship, Reaper, Stealth Hawk | Crawler (mobile launch platform) → Cyber Hawk, opens Sector 3 |
| 3 · Black Sun | Blackwater Delta, Molten Peak, Xeno's Staircase | Cyber Hawk + 12 earlier craft | Murder Hornet, Wraith, Marauder, Leviathan | The Warden (alien construct) → Prometheus |

**Epilogue, Flying Circus:** opens after the Warden; a biplane dogfight over River Run that unlocks Red Baron. That places all 19 playable craft. Craft and weapon names are working names pending the trademark-safe rename.

Each mission's objective shows off the craft unlocked just before it.

### Campaign enemy availability

[Enemy introductions](../src/catalog/campaignEnemies.ts) are cumulative by mission, including replays. Each sortie chooses a subset. Difficulty changes guard counts within that roster. Initial groups, reserves, settlement buildings, posted crews and random weapon mounts follow the same limits. The marked officer in Low and Fast is excluded from random crews. Fixed battleship turrets stay together.

Wildlands is playable. Scorched Earth schedules the remaining existing enemies. Mechanics currently flee and have no repair ability. Black Sun's alien roster and the proposed Scorched Earth structures and boss still need implementation. Add each new kind to its debut when its spec lands.

### Sector 1 · Wildlands

| # | Mission | Theater | Objective | Built for | Unlocks | Enemy introductions and returning threats |
|---|---|---|---|---|---|---|
| 1 | First Light | River Run | Ambush trucks and tanks, break the SAM and radar line, evade the scout and land | Apache | Little Bird | Riflemen, trucks, explosive fuel tankers, tanks, mobile SAMs, artillery and SAM towers, radar, power station, pylons, scout helicopter |
| 2 | Low and Fast | Pine Lakes | Find two scouts under canopy, kill the officer, hand off to the courier and escape three interceptors | Little Bird | Cobra | Pickups, gunners, RPG teams, marked officer, cannon boats, lookout |
| 3 | Bridge Out | Blackwater Delta | Knock out the radar, stop two simultaneous convoys and destroy the fortified ridge sites | Cobra | Black Hawk | Motorcycles, LAVs, FOBs, AA towers, explosive fuel tanks and ammo depots with cookoffs. Gunships join scout helicopters to cover the convoys |
| 4 | Dustoff | Red Rock Wash | Destroy two mesa SAMs and radars, extract pilots and medics, return to base | Black Hawk | Chinook | Tents near the rescue sites |
| 5 | Heavy Lift | Coastal Strike | Deploy a Humvee, break the flak defense, secure the port and destroy the southern FOB and west lookout | Chinook | Osprey | Mounted machine guns, PT boats, bunkers, troop-deploying APCs and close-range flak cannons |
| 6 | Island Hopper | Island Chain | Sink the patrol leader and dismantle the airfield, defenses and command network | Osprey | Wildlands paint | AA and SAM patrol boats, hangars, control towers, parked bombers and operational helicopter pads beside the runway |
| 7 | Ironclad | Coastal Strike | Break the coastal network, destroy fleet HQ and sink the destroyer and dreadnought | Any | Viper · Sector 2 | Destroyer, offshore launch platform and battleship with four fixed guns |

### Sector 2 · Scorched Earth

New strategic sites, trains, jets, VTOLs, carriers and swarm trucks are planned additions. A satellite array consists of several small dishes. The heavy helicopter fills the advanced attack role.

| # | Mission | Theater | Objective | Built for | Unlocks | Enemy introductions and returning threats |
|---|---|---|---|---|---|---|
| 1 | Sand Curtain | Desert Flats | Destroy a radar network guarded by scout helis | Viper | Warthog | Satellite arrays, returning gunships and scout launch pads |
| 2 | Can Opener | Golden Scar | Clear zone: every armored vehicle on the rift floor | Warthog | Lightning II | AA LAVs, mechanics, barns and armored trains along the rift |
| 3 | Shell Game | Desert Flats | Timed strike: four SAM sites before they relocate in 4 minutes | Lightning II | Gunship | Stinger infantry and missile silos |
| 4 | Overwatch | Golden Scar | Defend a friendly convoy; orbit and call artillery on ambushes | Gunship | Reaper | Jets, VTOL aircraft and an enemy carrier supporting convoy ambushes |
| 5 | Cold Trail | Highland Siege | Hunt mobile launchers hiding in the snow with thermal | Reaper | Stealth Hawk | Heavy attack helicopters screening the launchers |
| 6 | Ghost Lab | Highland Siege | Infiltrate and destroy a lab; an alarm brings reinforcements | Stealth Hawk | Scorched Earth paint | Drone swarm trucks and suicide drones guard a nuclear weapons research facility |
| 7 | Crawler | Desert Flats | Boss: stop the launch platform before it reaches its firing point | Any | Cyber Hawk · Sector 3 | Mobile launch platform boss proposed. Escort with AA LAVs, heavy helicopters and drones |

### Sector 3 · Black Sun

| # | Mission | Theater | Objective | Built for | Unlocks | Proposed enemies and installations |
|---|---|---|---|---|---|---|
| 1 | Blackwater | Blackwater Delta | Stop convoy: sink crystal barges before they reach the sea | Cyber Hawk | Murder Hornet | Submarines, crystal barges, swarm drones and crystal refinery |
| 2 | Hornet's Nest | Blackwater Delta | Clear zone: camps under heavy canopy | Murder Hornet | Wraith | Hunter drones, cloaked infantry and drone hives |
| 3 | Ash Road | Molten Peak | Destroy roadblocks up the volcano, on the ground | Wraith | Marauder | Hover tanks, plasma crawlers and energy barricades |
| 4 | Drop Zone | Molten Peak | Defend: drop a ground team at the crater rim and hold the dig site | Marauder | Leviathan | Alien walkers, burrowing drones and spawn vents |
| 5 | Sky Fortress | Xeno's Staircase | Destroy fortified pyramids with wingmen | Leviathan | Black Sun paint | Interceptors, shield drones, fortified pyramids and beam towers |
| 6 | Awakening | Xeno's Staircase | Extract: reach the evacuation point before the timer ends | Any | — | Alien hunters, phase drones and rift generator |
| 7 | The Warden | Xeno's Staircase | Boss: take down shield pylons, then the floating core | Any | Prometheus | Guardian drones, shield pylons and a multi-phase floating core |

### Screens

Mode select (4 tiles), sector map (route with medals; locked sector tabs say what opens them), briefing, hangar (all campaign craft so far; next locked slot names its mission), in-mission objective tracker + radio box, debrief (stats, medals, unlock reveal). See the wireframes.

---

## Rogue operation

A run crosses three regions as acts of rising difficulty (Wildlands theaters, then Scorched Earth, then Black Sun). Each act is a branching map three rows deep ending in a boss. Missions are generated from the act's theater pool, the node type and the run's difficulty. The fleet is the run's only life bar.

### Launch and loss

- Each mission starts at a **carrier** (maps with open sea near the start) or a **FOB** (land maps) with the whole fleet aboard, repaired and rearmed.
- Pick the first aircraft on the deck screen; land on the deck at any time to swap.
- A crashed aircraft is gone from the fleet for good. The mission continues; launch the next one from the deck.
- Losing the last aircraft ends the run. A win is beating the Act 3 boss. The base can't be destroyed.

### Pay and abort

- Kills pay a little, scaled by unit threat. Objectives pay more.
- **Completing the mission** pays a bonus larger than everything else combined (about 60% of a full mission's pay).
- **Abort:** land on the deck and choose End mission. Keep kill and objective pay, lose the bonus; the node is marked aborted. Then pick another node in the same row, or restock first.
- Example (Act 1 Strike): kills $640 + objectives $600 + bonus $1,800 = $3,040 complete; aborted after one target, $940. Starting points for a playtest; rates scale by act and difficulty.

### Shop (between every two missions)

| Item | What it does | Rough price |
|---|---|---|
| New aircraft | A type you don't have, from 3 offers per visit, drawn from rogue research | $1,500–4,000 by class |
| Spare airframe | Another copy of a type in the fleet | 70% of new |
| Loadout preset | Another weapon preset for a type in the fleet, for the run | $600 |
| Support call | One-use artillery or airstrike next mission (existing strike-call code) | $400 |
| Fleet cap | Fleet size 4 → 5 → 6 | $2,500, $4,000 |

### Node types

| Node | Mission | Completion bonus | Why pick it |
|---|---|---|---|
| Strike | Destroy 1–2 high-value targets | Standard | Steady default |
| Raid | Clear zone | High, lots of kill pay | Big money, more losses |
| Convoy | Stop a convoy | Standard + free spare airframe | Add a life |
| Rescue | Land, load, return to the deck | Low + free loadout preset | Light combat |
| Elite | Harder Strike with extra air / AA | High + rare aircraft offer next shop | Chase a type |
| Depot | No mission | — | Shop at 25% off |
| Boss | Act boss in a generated arena with random escorts | Very high + research | Ends the act; aborting means retrying |

### Research (permanent, rogue only)

Every run, won or lost, pays research points for rows cleared, bosses and objectives. Research adds aircraft types to the shop pool and the starting choices. A run starts with 2 aircraft from researched types; the start set is Apache, Little Bird, Viper. A few types are gated behind milestones or achievements (Cyber Hawk: beat Act 3; Prometheus: win on Ace; Red Baron: Flying Circus).

### Screens

Act map (money + fleet in the top bar; aborted nodes crossed out), deck (start of mission, after a crash, on landing), shop, run end + research. See the wireframes.

---

## Last Stand

Defend a base against growing waves. Arenas are fixed so scores compare; waves are the variable.

- **Setup:** arena, craft (starter set + campaign or rogue unlocks), difficulty.
- **Base:** a FOB, or a carrier on sea arenas. Command post (lose it, game over) plus radar, a fuel and ammo depot and two AA nests that fire on their own.
- **Airframes:** 3 of the chosen craft; after a crash the next launches from the pad in 5 s. Out of airframes, game over.
- **Waves:** enemies enter at the arena's edge entry points (roads, rivers, coast, sky); the HUD shows where the next wave comes from.
- **Breather:** 25 s between waves. Landing on the pad repairs and rearms over time.
- **Armory, every third wave:** pick 1 of 3 offers, never two of a kind: repair a structure, rebuild a destroyed AA nest or radar, +1 airframe (max 5), switch loadout preset, one support call.

### Wave ramp

Each wave spends a point budget on unit groups; the budget grows about 18% per wave. Difficulty sets the starting wave (Recruit 1, Ace 6) and growth rate.

| Waves | New in the mix | Typical wave |
|---|---|---|
| 1–3 | Infantry, RPG and gunner troops, pickups, motorcycles | Ground push along one road |
| 4–6 | Trucks, LAVs, patrol boats, Stinger troops | Two directions at once |
| 7–9 | Tanks, LAV-AA, PT boats, scout helis | Armor with air cover |
| 10 | Boss wave: battleship (sea) or heavy armor column with SAM screen (land) | One big target plus escorts |
| 11–19 | Gunships, heavy helis, dug-in SAM teams, drones | Mixed, three sides |
| 20, 30… | Boss waves with campaign bosses once they exist | Ironclad, Crawler, Warden |
| 21+ | No new tiers; budget grows and enemy health +4% per wave | Survival |

### Score

- Kills by unit threat (the same values as rogue kill pay).
- Wave clear: wave × 500, doubled for a wave with no base damage.
- Multi-kills within 2 s add a bonus (multi-kill stat from TODO.md).
- Records per arena, craft and difficulty: best wave, best score.

### Arenas

One per theater to start, built with the designed-mission tools: Delta Base (Blackwater Delta), Ridge Line (Highland Siege), Open Water (Island Chain, carrier), Crossroads (River Run).

### Screens

Setup, in-wave HUD (wave, enemies left, command post, airframes, edge arrows for incoming groups), armory pick, game over. See the wireframes.

---

## How mission maps are designed

Every map, designed or not, comes from the world generator, so no terrain is hand-drawn. The designer picks a generated world with the right shape, then places the mission by naming features the generator produced.

1. **Start from a theater preset.** Name one of the presets in `catalog/missions` and override only what matters (settlement, foliage, rivers, landforms, shape). Generated objectives and garrisons are off; the mission places its own.
2. **Find a seed.** A seed-search rig generates seeds for the profile and filters by required features ("a town within 900 m of a river crossing"). The designer pins one.
3. **Place by anchor.** Forces, objectives, convoys and the start pad are placed relative to anchors the generator produced (`spawn`, `town[0]`, bridge nearest a town, `airfield`, `peak`, shore nearest spawn), plus an offset and formation. Convoy routes are anchor lists joined by the nav grid's routes.
4. **Stamp where needed.** Small local overrides during generation: clear a landing zone, flatten a hold area, add or remove a settlement at an anchor, force foliage density in a zone.
5. **Objectives, triggers, radio.** Objectives point at placed groups or anchors. Triggers fire on events (objective done, group dead, zone entered, timer) and play radio, spawn reinforcements or start timers.
6. **Validate headlessly.** A check like `spatial:check` generates every designed mission and verifies anchors resolve, nothing sits in water or on a cliff, routes exist on the nav grid, landing zones are flat, and objectives are reachable. A generator change that breaks a mission fails this check.
7. **Playtest.** Dev launch by URL, e.g. `?campaign=s1m4`.

Mission file sketch (grows out of today's `TestMap`):

```ts
// catalog/campaign/s1m4.ts — Dustoff
export const S1M4: CampaignMission = {
  id: "s1m4", sector: 1, title: "DUSTOFF", parTime: 540,
  preset: "autumn_lakes", seed: 81233,
  profile: { objectiveCount: 0, patrolCount: 0, settlement: 0.6, foliage: 1.6 },
  stamps: [
    { kind: "clearing", at: { anchor: "lake", nearest: "spawn", offset: [420, 0] }, radius: 60, id: "crash" },
  ],
  start: { anchor: "spawn" },
  forces: [
    { id: "search1", units: [{ kind: "infantry", count: 8 }, { kind: "pickup", count: 2 }],
      at: { anchor: "crash", offset: [-500, 200] }, formation: "patrol" },
    { id: "ridgeAA", units: [{ kind: "stinger_troop", count: 3 }],
      at: { anchor: "ridge", nearest: "crash" }, formation: "dug_in" },
  ],
  friendlies: [{ id: "crew", kind: "downed_crew", count: 3, at: { anchor: "crash" } }],
  objectives: [
    { id: "land", type: "hold", at: "crash", radius: 40, maxAgl: 6, seconds: 20 },
    { id: "rtb", type: "deliver", group: "crew", to: "spawn", after: "land" },
    { id: "noLoss", type: "bonus", rule: { groupSurvives: "crew" } },
  ],
  triggers: [
    { on: { objectiveDone: "land" }, spawn: "search1", radio: "kestrel_hostiles_east" },
  ],
  radio: { kestrel_hostiles_east: { who: "Kestrel Two", text: "Two hostiles coming over the ridge, east side!" } },
  unlock: { craft: "chinook" },
};
```

A **mission rig** (in the existing rig system) draws anchors, placements and routes over the top-down map, runs the validation live, and launches the mission, reading the mission file directly.

- **Rogue maps** are fully generated per node: the act picks the theater, the node type picks an objective template that places targets around generated anchors in a compact area near the base, and the run seed plus node index picks the seed. The base is a carrier offshore when open sea is near the start, otherwise a FOB stamped at the spawn.
- **Last Stand arenas** use the designed-mission tools: pinned seed, base at an anchor, stamps for sightlines and a flat base, named edge entry points. Validation checks every entry point routes to the base.

Notes:
- Pinned seeds depend on the generator; anchors absorb small shifts and validation catches the rest.
- Maps generate at load (~25 s today). Designed missions could cache their generated world per build.
- No terrain painting for 1.0; stamps cover the 21 missions. A brush editor can come later.

---

## Shared systems

| System | Status | Today | Needed | Used by |
|---|---|---|---|---|
| Objective system | Partial | One rule: destroy every high-value target | Typed objectives with progress, bonus, win/fail rules, triggers | All |
| Anchors and stamps | Partial | Generator knows towns, ports, airfields, dams, bridges, rivers, sites | Named anchor lookup, offset placement, local stamps | Campaign, Rogue, Last Stand |
| Mission format + rig | Partial | `TestMap`, dev launch by URL, rigs | Mission files, seed search, mission rig, headless validation | Campaign, Last Stand |
| Carrier / FOB base | New | Spool-up from a pad; battleship hull | Carrier unit, FOB stamp, deck landing, deck screen, mid-mission swap | Rogue, Last Stand |
| Fleet in a mission | New | One craft per mission | Respawn into another craft, keeping mission state | Rogue, Last Stand |
| Debrief screen | New | End banner; stats recorded | One screen with mode panels: medals, pay, score | All |
| Friendly ground units | Partial | Autonomous ground remotes on the nav grid | Friendly convoys, squads, base structures enemies target | Campaign, Last Stand |
| Wave spawner | New | — | Budgeted groups from entry points; reinforcement triggers | Last Stand, Campaign |
| Detection | Exists | Spotting delay, LOS, foliage cover | "Alarm raised" event | Campaign |
| Bosses | New | Battleship hull, pop-off turrets, hulk break-apart | Multi-part units, 3 designs | All but Skirmish |
| Saves | Partial | `persist/`: history, stats, tips | Campaign progress, rogue research + run, Last Stand records, settings | All |
| Score | New | Kill stats per unit kind | Unit threat values (also rogue pay), score rules, records | Last Stand, Rogue |
| Craft paint | Done | Shared baked camo for enemies and campaign aircraft | — | Campaign |
| Difficulty | New | Knobs planned in `game-modes.md` | Four enemy knobs, money modifier, wave start and ramp | All |

### Objective types

| Type | Win when | Campaign | Rogue | Last Stand | Skirmish |
|---|---|---|---|---|---|
| Destroy | Listed targets dead | 6 | Strike, Elite | — | Today's mode |
| Clear zone | Nothing hostile left in an area | 2 | Raid | Each wave | Option |
| Stop convoy | Moving group dies before its goal | 2 | Convoy | — | Option |
| Rescue / extract | Land, hold, deliver (or reach a point in time) | 2 | Rescue | — | — |
| Defend / escort | Friendly unit or site survives | 2 | — | Whole mode | — |
| Timed strike | Targets dead before a timer | 1 | Elite modifier | — | — |
| Hunt | Mobile, hiding targets dead | 1 | Strike modifier | — | — |
| Infiltrate | Target dead; alarm brings reinforcements | 2 | — | — | — |
| Boss | Core destroyed | 3 | Act end | Boss waves | — |

---

## Build order

Each phase ships something playable and builds what the next needs. A 1.0 can ship after phase 4 with Sector 1.

1. **Foundation:** objective system (Destroy, Clear zone, Stop convoy), debrief, per-mode saves, mode select, difficulty. Skirmish benefits right away.
2. **Map tools:** anchors, stamps, mission format, seed search, mission rig, headless validation, dev launch for designed missions.
3. **Last Stand:** FOB and carrier base, base structures, airframe respawn, wave spawner, entry points, armory, score and records, four arenas. The base and respawn carry into Rogue.
4. **Wildlands + Rogue:** campaign screens, friendly units, rescue, the Ironclad and all 7 Sector 1 missions; then Rogue's act map, deck, fleet, pay, shop, research, generated objective templates. The Ironclad doubles as the Act 1 boss.
5. **Scorched Earth, Black Sun:** hunt, timed strike, infiltrate alarms; Crawler and Warden (also Rogue Act 2–3 bosses and Last Stand boss waves); 14 missions and the epilogue.

## Still open

- Final names for factions, commander and operation.
- Rogue balance: prices, pay rates, completion bonus share, fleet cap.
- Last Stand pacing: wave growth and breather length.
- Whether designed missions vary on replay (fixed, or jittered placements on the same seed).
