# HeliStrike — agent guide

Shared instructions for AI coding agents (Codex, Cursor, Claude Code, …). For what the game *is*, read `README.md`.

## Commands

```bash
npm run dev               # Vite dev server
npx tsc --noEmit -p .     # type check (run after every change; must be clean)
npm run build             # tsc + production build
npm run bench             # perf scenarios in Chrome via Playwright, real input (--compare <json>, --profile, --runs N, --record "<label>"); results → docs/perf-runs/ (commit them)
npm run bench:history     # perf trend per scenario from docs/perf-history.csv; see docs/perf-plan-2026-10.md
npm run spatial:check     # headless fuzz of the spatial grid vs brute force
```

There is no test suite. Verify with the type check + build, then a short in-game play-test of whatever you touched.

## Architecture

TypeScript + Phaser 3. The mission (the actual gameplay) is a Phaser scene composed of domain modules.

### Layers

Imports only flow **down** this list. A lower layer never imports a higher one at runtime (`import type` is fine).

| Layer | Owns | Rules |
|---|---|---|
| `src/catalog/` | Pure data: crafts, weapons (+ presets), units, enemy weapons, remotes, countermeasures, missions, tips | Data only. Type-only imports from `sim/`. |
| `src/sim/` | Game rules + model: `Craft` flight model, spec lookups, combat types, ballistics, navigation, targeting rules, unit factory, physics | No mission instance, no scene state. Pure functions with explicit inputs (`world`, specs, units…). Runs headless. |
| `src/worldgen/` | World generation, height/biome data, the 2.5D projection (`worldToScreen`, `Camera25D`) | |
| `src/art/` | Sprite processing, baking, sprite origin / mount / muzzle metadata | |
| `src/render/` | Shaders + pipelines, depth layers, thermal tint, camo, FX scaling, stateless drawing maths (`spritePose`, `ribbons`, `fxCurves`) | Stateless; no scene state. |
| `src/util/` | Generic helpers (`rng`, `vec`), `storage` (swappable async key/value backend: IndexedDB by default, localStorage / memory fallbacks), `format` | |
| `src/persist/` | Player persistence on top of `util/storage` (mission history, lifetime stats, tip show counts; later settings / unlocks) | `loadPersistence()` once at boot; reads are then sync from memory, writes save in the background at explicit commit points. |
| `src/ui/` | UI shared across scenes (Field Manual, menu chrome) | |
| `src/scenes/mission/` | The live mission's subsystems (see below) | May use everything above. |
| `src/scenes/missionScene.ts` | Wiring only | See below. |

### The mission scene (`src/scenes/missionScene.ts`)

The scene is **wiring**, not implementation. It holds:

- **Lifecycle:** `init()` calls each module's `reset()`; `create()` is an ordered list of phase methods (`createAssets`, `createWorld`, `createPlayer`, … `createHud`, `initCamera`); `update()` runs the frame pipeline (`stage(...)` blocks, timed when the perf overlay is on).
- **Shared world state:** `world`, `player`, `units`, `shots`, `remotes`, `debris`, `loadout`, `over`.
- **HUD/camera binding infrastructure:** `setupHudCam`, `bindHud`, `bindWorld`, `markHudTree`, `hudLocal`, `setHudVisible`, `uiOverlayOpen`.
- **Input bindings** that dispatch into modules, time scale, and `drawHud()` (which only calls HUD modules).
- **One field per subsystem**, grouped by domain at the top of the class.

New gameplay/rendering logic does **not** go in the scene; it goes in the owning module.

### Subsystem modules (`src/scenes/mission/<domain>/`)

```
enemy/        targeting · unitSim · unitLod · enemyFire · lineOfSight
remote/       fleet · ai · body
weapons/      fireControl · projectiles · lockOn · countermeasures · tesla · refractor · callStrike
fx/           fx · trails · groundMarks · ripples · emitters (function: createFxEmitters)
destruction/  destruction
render/       hostCraft · unitSprites · thermalMode
world/        powerLines · spatial · nav
camera/       camera
flow/         missionFlow · missionStats
hud/          weaponHud · statusHud · threatHud · reticleHud · minimap · cornerHud · runStatsHud · prompts · help · fieldBars
debug/        menu · overlays · relief · sideView · perf · postFx · spatialOverlay · navOverlay
```

Each module file starts its class with a one-line doc comment saying what it owns — read that first.

**Module pattern:**

```ts
/** Remote fleet: launch from the bay, piloting + POV view, dock approach/capture + stow, … */
export class RemoteFleet {
  remoteView = false;              // state the module owns
  constructor(readonly s: MissionScene) {}
  reset(): void { … }              // per-mission state reset, called from the scene's init()
  // methods: implementation for this domain
}
// scene: `remoteFleet = new RemoteFleet(this);`
```

- Reach other state through the scene: `this.s.player`, `this.s.units`, `this.s.weaponHud.draw()`.
- A module owns its fields; other modules read/call through it (`this.s.countermeasures.cloakT`).
- Drawing for a domain is owned by one module; others call its methods instead of drawing on its graphics objects (e.g. all aim drawing goes through `reticleHud`, whose graphics are `private`).

### Class vs. function

- **Class (subsystem module)** only when the code owns per-mission state or Phaser objects.
- **Plain exported function** for anything stateless:
  - game rule → `src/sim/…`
  - drawing maths / sprite pose → `src/render/…`
  - generic maths → `src/util/…`
  - used by one module only → file-level function in that module's file
- Stateless functions take what they read explicitly (`world: WorldData`, `textures`, `time`) instead of the scene.

### Where things go (quick guide)

| Change | Put it in |
|---|---|
| New weapon / craft / unit / remote / countermeasure stats | `src/catalog/…` |
| Weapon behaviour while firing | `weapons/fireControl` (trigger, muzzles) or `weapons/projectiles` (flight, impact, blast) |
| A new special weapon with its own state | new `weapons/<name>.ts` module |
| Enemy movement / AI | `enemy/unitSim` (+ pure steering in `sim/navigation`) |
| Where ground units / boats / autonomous ground remotes can go (terrain, water, cliffs, bridges) | `sim/navGrid` (walkable grid, regions, clearance, A*); routing, flee picks, jam detection + recovery, decks in `world/nav` (`s.nav.route(agent, x, y, layer, dt)`). One system for everything on the ground: callers only choose the target and mode (`s.nav.modeOf(agent)` from the hull's `terrain` profile; `WATER_MODE` for boats). Per-hull terrain ability (climb level, slope slowdown, underwater) is spec `terrain`, resolved by `groundHull` and applied by the one step rule `groundStepOk`. While `s.nav.stuck(agent)`, `route` returns an open cell: wheeled hulls back out toward it, zero-point-turn hulls rotate to it |
| Who enemies target | `enemy/targeting` (+ rules in `sim/targetRules`): targets are in a domain (air / ground / underwater); weapons `reach` domains (default: AA air only, else air + ground; torpedoes underwater); only `sonar` units see submerged remotes; each turret / secondary picks its own target with `targetForWeapon` |
| Enemy line of sight (terrain occlusion) | `enemy/lineOfSight` |
| Remote launch/dock/pilot | `remote/fleet`; autonomous behaviour `remote/ai`; visuals + guns `remote/body` |
| Particles / impacts / muzzle flash | `fx/fx` (emitter configs in `fx/emitters`) |
| Trails / ribbons | `fx/trails` |
| Craters, scorch, wreck stamps | `fx/groundMarks` |
| Power line wires (draw, shorting, rotor strikes) | `world/powerLines` |
| Units near a point (any many-to-many scan) | `s.spatial.near(x, y, r, mask)` from `world/spatial` (grid: `sim/spatialGrid`); call `.done()` after the loop; never loop all of `s.units` per shot / unit |
| Water ripples (splashes, wakes) | `fx/ripples` (`s.ripples.spawn` / `.splash`) |
| Deaths, crashes, debris | `destruction/destruction` |
| HUD element | the matching `hud/…` module, or a new one |
| Player stats | record in `flow/missionStats` (`s.stats.*`); fact tables + `query`/`total` rollups in `sim/stats` (add a dim or measure there, never a new fixed bucket); saved by `persist/statsStore` at mission end as a history record (one key per mission) + lifetime totals rebuilt from the history when out of step |
| Debug tool / overlay | `debug/…` |
| Dev test map (`?test=<id>`, main-menu `/` panel) | `src/catalog/testMaps.ts` (URL launch: `scenes/devLaunch.ts`) |
| Perf scenario (input script + timing) | `scripts/bench-scenarios.mjs` (runner: `scripts/bench.mjs`; reads the dev-only `window.__heli` handle) |
| Small vector icons (UI pills, HUD gauges) | `render/icons` (`drawIcon(g, name, …)`, `IconName`; triangles only, safe per frame) |
| Debug text overlay | `ui/domText` (DOM, not Phaser `Text`: no canvas raster / texture upload) |
| Dev rig (overlay tool, cycled with `` ` ``) | `src/rigs/…`, registered in `rigs.ts` |
| Map silhouette / domain warp | `src/worldgen/shape.ts`; image silhouettes (profile `shapeImage`, experimental) in `src/worldgen/shapeImage.ts`, see `docs/image-maps.md` |
| Terrain palette, tiles, decor per theme | `src/worldgen/theme.ts` |
| Landform stamps (mesas, craters, volcanoes, dunes) | `src/worldgen/landforms.ts` |
| Towns (+ street grid), ports, airfields, dams, farms, oil fields, power lines, bridges | `src/worldgen/settlements.ts` (kinds in `UNIT_STRUCTURES` spawn as units, the rest are terrain decor prints: art in `src/art/decorArt.ts`) |
| Doodads (trees, bushes, rocks) | layer + live stats per kind in `src/catalog/doodads.ts`: `decor` kinds and undergrowth (`print`) are printed into the terrain, `foliage` kinds are live objects in `world/doodads` (canopy height, thermal look, nav cover, blast damage). Placement + profile `foliage` density (per mission preset, up to `FOLIAGE_MAX`) + undergrowth in worldgen (`placeDoodads`, `growFoliage`) |
| Building / decor / civilian-boat art | buildings `public/sprites/buildings/building_<kind>.png` (+ `_hulk`), all listed in `src/art/buildingArt.ts`: live art sized in world units, hulk authored at the live art's pixel scale (evenly padded canvas for spilled debris) and centered on it; missing hulk = darkened, broken-apart copy at runtime; terrain prints `public/sprites/decor/decor_<kind>.png`; boats `public/sprites/units/civilian_<kind>.png`. Scattered rocks / plants are doodads (`sprites/doodads`, `world.doodads`) |
| Building / unit specs | hostile → enemy roster `src/catalog/units.ts`; civilian → settlement roster `src/catalog/settlementUnits.ts`; both use `building()` / `roundBuilding()` / `civilianBoat()` from `src/catalog/buildingSpec.ts` |
| Neutral (civilian) units | `neutral: true` on the `UnitSpec`; player-side auto-picks filter with `hostileUnit` (`sim/targetRules`) |

## Gotchas (learned the hard way)

- **No untyped access to the scene.** Never cast the scene to `{ someField?: … }` to read state; a refactor silently breaks it. Add a typed method on the scene/module instead (see `MissionScene.uiOverlayOpen()`).
- **`create()` order matters.** Textures must be registered before objects use them; equal-depth objects draw in creation order. Don't reorder `create()` phases or move object creation between them without checking dependencies.
- **Field initializers can't read `this.s`.** Module fields are initialized before `s` is usable; derive scene-dependent values in `reset()`/`create()`.
- **Scene events survive mission restarts.** Anything registered on `this.events` (or other long-lived emitters) must be removed on `SHUTDOWN`, or handlers stack per mission.
- **Per-mission state is reset in each module's `reset()`.** A field that isn't reset there persists across missions — make that a deliberate choice.
- **Phaser reuses the scene instance** across restarts; don't rely on constructor-time state.
- **`s.units` is append-only.** Add units only through `MissionScene.addUnits`; never remove, splice, filter or reassign it mid-mission (dead units stay with `dead` set). The spatial index, unit LOD and sprite blocks key state by list index; dev builds log if this breaks.
- **Hot paths:** see Performance below.

## Performance (hot paths)

`update()` runs every frame for hundreds of units, shots and particles. Mistakes we've made and fixed:

- **No per-frame allocations** in unit, shot, trail, particle or HUD code: no new arrays / objects / closures, and no `filter` / `map` in loops. Reuse scratch arrays (`list.length = 0`) and pooled results.
- **No string keys per call.** Never build `` `${a}:${b}` `` to look something up every frame. Resolve once and cache it on the resolved object (`WeakMap<spec | hull, …>`).
- **Resolve derived spec data once per spec** (hull ability, nav mode, weapon reach), not per unit per frame.
- **Cache a per-frame fact once per frame.** When a pair loop (unit × remote) recomputes something that depends on one side only (a remote's domain, submerged or not), cache it keyed by `game.loop.frame`.
- **Key a cache by everything it depends on.** A one-entry-per-unit cache read with different targets thrashes: every switch resets it, budgeted work runs every frame, and other users of the budget starve. Key by (unit, target) or give it slots.
- **Never scan all of `s.units` per event**, and never loop it twice per frame. Use `s.spatial.near` for anything local; for ordered drawing, do one pass and defer the rest to a scratch list.
- **Phaser `Text`:** `setColor` / `setStyle` re-render and re-upload the texture even when nothing changed. Use `setTextColor` (`render/textStyle`). `setText` already skips unchanged text.
- **Inner loops (A\*, region labelling, grid scans) read typed arrays**, not sparse arrays of arrays or optional chains. Keep a parallel `Uint8Array` / count for the hot check.
- **Expensive lazy builds happen at load** (`build()` / `create()`): per-mode nav data, baked textures. Never on first use mid-frame, which causes a hitch.
- **Measure:** `npm run bench -- --compare <json>`, only on the scenarios the change can affect.

## Conventions

- **Comments:** terse — one short line, even for a non-obvious *why*. History and rationale belong in commit messages, not code.
- **Catalog `description` strings** (weapons, countermeasures, crafts) are role/fantasy only: standalone, no references to other items, no tuning numbers, no mechanics. Mechanics and how-to go in tactical tips (`src/catalog/tips.ts`).
- **Don't add unrequested mechanics.** Implement what was asked; suggest extras separately.
- **Rigs read from the source.** A rig previews real code: it imports the module's own lists, constants and functions (export them if needed) instead of re-cataloguing values, thresholds or formulas.
- **Behaviour-preserving refactors:** keep them mechanical and verifiable (type check, build, and no new runtime import cycles).
- **Git:** don't commit unless explicitly asked. Keep commit messages short: a title, a one-sentence summary, and at most a few dash points.
