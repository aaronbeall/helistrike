# Designing and testing missions

Run `npm run dev`. Choose **Story Campaign** to save progress. Continue uses the same browser profile and origin. Use **M** for the theater map and **Shift** to descend. At the pad and rescue sites, slow below 22 m/s and descend to 11 m. Landing and rescue pickups are immediate. Press **R** to redisplay the latest radio call.

Wildlands has seven sorties, each with its own [authored heightmap](image-maps.md#campaign-terrain). A win opens the next assignment. The first six unlock aircraft. Island Hopper awards the Viper and Wildlands paint for Ironclad. Replaying a mission preserves earned medals. Heavy Lift requires the Chinook. Completing Wildlands marks Scorched Earth unlocked, with its missions still in development.

For unscored testing, press `/` on the main menu or use the links below. Add `&cheats=god,ammo` for exploration.

| URL query | Exercise | Success or failure |
|---|---|---|
| `?campaign=s1m1` | First Light | Destroy both trucks and the tank column, then the SAM truck, radar site (tower and dish) and final SAM tower. Return to land. The river ravine offers optional cover. Destroy the guarded relay before the dish to prevent reinforcements. |
| `?campaign=s1m2` | Low and Fast | Pick up both scouts, kill the officer before his truck crosses the eastern border, hand the scouts to the courier and return. |
| `?campaign=s1m3` | Bridge Out | For the bonus, destroy the AA-guarded substation before the radar. Watch for wires crossing the river between the substation and radar. Destroy the radar to launch both convoys together, each escorted by a scout. Stop both before the eastern edge, then ambush the ridge defenses from the rivers and use TOWs against the installations. Shooting a fuel tank can ignite the magazine. |
| `?campaign=s1m4` | Dustoff | Destroy both radar dishes, collect two pilots and three medics, then clear all five SAM sites before landing. Early kills on the two radar guards count. The AA column guards the west bank approach to the northwest lookout. |
| `?campaign=s1m5` | Heavy Lift | Break air defenses. Deploy a Humvee [5, left click] over the drop site. Intercept the inbound APC before it unloads, knock out the flak gun and bunker, secure the port with a surviving truck, hit the southern FOB and west lookout and return. |
| `?campaign=s1m6` | Island Hopper | Strike the western base and patrol leader. Catch the scout on its pad, wreck both parked bombers, hangar and tower, then clear the strait SAM, east tower, bunker and radar. |
| `?campaign=s1m7` | Ironclad | Cut the radar, uplink and power station. Destroy HQ and sink the destroyer to draw out Ironclad. Each lost gun stops firing. The final health segment is the engine. |
| `?arena=crossroads` | Crossroads · defense, route orders, escalating waves | Protect the warehouse marked in cyan. Each breach costs a third of its original health. Tank kills score 100. Clear each wave for a 12-second break. |
| `?test=script_range` | Signal Hill · generated town, airfield and bridge anchors, zone entry, ring reinforcements, timed radio, clearance and extraction | Approach the relay, clear the 260 m zone, then hold Shift within 60 m for 5 continuous seconds at 20 m AGL or less. The final stage allows 90 seconds. |
| `?test=convoy` | Roadblock · two trucks following a junction and an exit | Destroy both before either reaches the east gate. |
| `?test=fork_outpost` | Fork Outpost · painted River Fork terrain, a guarded FOB, relative positions and a return leg | Destroy the depot, then fly back within 95 m of the pad. |

Dev links skip campaign progression. All eleven also accept `?test=<id>`. Space lifts off. M shows the theater map. After a result, R reloads the same authored mission and Esc returns to the menu.

For radio lines from the second mission onward, describe the action first and put controls in brackets, as in “Fly low [Shift] over the receiver.” Keep the first mission’s approved script intact.

Use `npm run campaign:check` for progression and persistence checks and `npm run maps:check` for placement and difficulty checks. Run `npm run maps:previews` after changing terrain, placements, weapons, navigation rules, or scenarios. The command checks the resolved map and preset, source PNG, shared code and art, and hashes of the published files. It starts local Vite and Chrome only for stale maps. Shared dependencies can invalidate the whole catalog. Commit the generated files under `public/test-maps/` and any changed campaign charts under `public/artwork/`. The fingerprint lives in each map's JSON.

- `npm run maps:previews -- s1m1` checks just First Light.
- `npm run maps:previews -- s1m1 --force` always rebuilds First Light. Omit the ID to force a full bake.
- In the local Vite development browser, **Rebuild preview** forces the selected map and refreshes its layers in place. Stay in the browser until it finishes. Closing it or launching a flight cancels an outstanding request. The production build has no rebuild button or bake endpoint.
- The baker reads the current source PNGs. After editing the offline Wildlands terrain strokes, run `node scripts/campaign-terrain.mjs` first.

### Test map layers

Press / at the main menu. Click **Procedural** or press Tab to browse the Skirmish presets. The procedural list uses seed 4242 for both previews and launches, including the default Custom preset. River Run shares its test scenario. Hover a row or use ↑/↓ to select a map. Cycle the base with ←/→ or click Terrain, Topo, or Source (image maps only). Overlays stay selected across maps and bases. On a raw source, markers show final world coordinates, so procedural warping and drainage can shift the shoreline relative to the source.

- **Tactical** shows launch, guards, settlement centers, installations and initial units. Hover to inspect names and counts.
- **Mission** shows numbered objectives, zone boundaries, scripted routes, power lines and reserves. Hover a number or trigger edge for details. Event log lists dependencies, timers and reinforcements.
- **Threat** shows nominal weapon, sight and airborne seeker lock ranges from initial placements. Random mounts show possible ranges. Static radar dishes have no independent detection range. The overlay excludes movement, crew rolls, line of sight, stealth and difficulty modifiers.
- **Navigation** shows the default ground and boat grids, with bridge decks, shallow water, blocked cells and land cells touching a crossing above the default climb grade. A steep edge can still leave other directions open.

The browser loads its compositor on first open. Phaser drops the chart texture on menu shutdown. No map generation or preview drawing runs during flight.

## F8 editor

Open a mission and press **F8** with other overlays closed. This pauses the mission. The editor module is dynamically imported on first use. Closing the editor removes its DOM and handlers. No preview world or editor drawing runs during normal play.

1. Use the current map or choose a scenario and press **Use template**. Ordinary generated maps start with a single hold objective in the draft. Previewing that draft replaces random military forces. Existing civilian settlements remain.
2. Choose a terrain, source image or height base, then open **Layers**. Anchors includes attachment lines. Units includes friendlies, reserves and the player start. Buildings has its own switch. Objectives includes bonuses and zones. Routes and triggers share a switch, as do stamps and foliage. Infrastructure combines roads, bridges, power lines, settlements and runways. Navigation and threat ranges have separate switches. **None** shows the base alone. **Default** restores the standard overlay mix. Layer choices last for the editor session and don't change the draft. Hidden markers cannot be dragged. Threat rings use the starting force and show possible ranges for random gun rolls. Source falls back to terrain on procedural maps. Navigation uses the default land hull. Red is blocked and amber has low clearance. Zoom and scroll to inspect a site.
3. **Select / drag** uses the crosshair arms for an anchor and the icon for an individual placement. Use **Anchors only** or **Objects only** to separate overlapping markers. The dropdown can select an obscured anchor. **2×** zooms toward the selection. Use the mouse wheel to zoom around the pointer. Hover for names and objective details. Dots mark infantry, rectangles mark vehicles, squares mark buildings, and triangles point up for aircraft or down for boats. Cyan and gold diamonds identify required and bonus targets respectively. Orange marks reserves.
4. Moving an anchor moves its attachments. Relative anchors keep their parent, exits stay on their edge, and feature anchors need to be switched to **Fixed** before dragging. Drag a unit or authored plant to change only its position. A starred member has a manual offset (world axes, relative to its anchor). **Reset to formation** removes that override. Unit type, angle, count, formation and route are group properties.
5. Expand inspector sections for linked groups, terrain, objectives and events. **Attach here** adds units, stamps and plants to the selected anchor. **Apply edits** validates the edited draft. **Revert** discards unapplied field edits and **Undo** restores the previous applied change. Route lists take comma-separated anchor IDs. Orange lines show waypoint legs. Vehicles compute actual paths at runtime.
6. Choose **Player start**, **Level ground**, **Place unit**, **Destroy target** or **Hold zone** to create a fresh anchor and attachment on click. Advanced JSON is available for additional scripting. **Preview** regenerates in a worker. **Find seed** tries up to five subsequent seeds against the same constraints.
7. **Play draft** launches a validated draft. **Close**, F8 or Esc returns to the paused sortie. Successful previews replace the last browser-local draft. **Restore draft** retrieves it. **Export** and **Import** transfer JSON files. Export versions you want to keep. Drafts reference local PNGs by path and do not embed artwork.

## Authoring format

See [the catalog](../src/catalog/designedMaps.ts) for playable examples and [the schema](../src/worldgen/design.ts) for field types. The JSON envelope contains `mission`, `craft`, `seed`, and `profile`. Profile fields override the selected theater. Use [shapeImage](image-maps.md) with a local `maps/name.png` to provide the silhouette. The following fields live in `profile.design`.

- **anchors** names points in world units. X increases east and Y south. The terrain is 5600 by 5600. The generated `spawn` is reserved. Use `{"x":1800,"y":1200}`, `{"from":"station","dx":90,"dy":-40}` or `{"feature":"bridge","nearest":"town","index":0}`. Features include settlement kinds, shore and peak. Index counts from zero in distance order. **start** names the player anchor.
- **stamps** clear vegetation inside a radius. Set `foliage` to the fraction to retain, `flatten` to level dry ground with a blended rim and `clearBuildings` to remove overlapping generated parts. Bridge decks are preserved. Stamps run before the terrain texture is painted.
- **groups** place installations and forces using roster kind, unique id and anchor `at`. Optional count, spacing, angle in radians and line, column or ring formation control the spread. Ring spacing is the radius. Give ground vehicles an ordered `route` of anchor names. Reserve groups appear once when a trigger spawns them.
- **runways** takes a list of strips with `at` (center anchor), `angle` (radians), `width` and `length` in world units. Place `parked_bomber` groups on the apron and `military_heli_platform` for a scramble site. The scout is vulnerable on deck before takeoff.
- **objectives** support destroy and intercept by group, or enter, clear, land and hold by anchor and radius. Use `after` to require an earlier objective. A `limit` starts when the objective activates. Hold uses continuous `seconds` and optional `maxAgl`. A group must be entirely destroyed. One surviving vehicle reaching the final waypoint fails an intercept. Use an edge anchor such as `{"x":5600,"y":1490,"exit":true}` to require a vehicle to reach the boundary. Keep the last 380 m straight and dry.
- **Passenger intercepts** use the infantry group as the objective. Set `pickup.vehicle` to a single ground vehicle group, `approach` to the waypoints ending at the rendezvous, `escape` to the waypoints ending at an exit, and `speed` in m/s. Both units wait until the objective activates. The vehicle stops for boarding, then carries the passenger to the edge. Destroy the vehicle before boarding to strand the passenger or afterward to kill both. The optional `boarded` and `stranded` lines announce these events.
- **Scripted roads** can start in a town placed with a fixed anchor in `towns`. Set `roadClearance` in metres to reserve room for turns, extend bridge approaches and grade the final exit segment. On roads ending at a map exit, `gradeConvoyRoads` grades the whole route within that clearance and keeps the bridge decks bank to bank. Branch at a shared dry anchor. Check the drive in flight as well as validating the map.
- **Air escorts** use `escort` on a scout or gunship group to name a routed ground group. Set the starting offset from the first vehicle. Aircraft hold formation out of contact, engage using their own combat behavior and rejoin a surviving vehicle when contact breaks.
- **triggers** fire once per sortie. Conditions use `time` since takeoff, `enter` and `radius`, `dead` group, completed `objective` or named `timer`. Actions may combine `radio`, `spawn` and `timer: {id, seconds}`. Script time follows simulation time.
- **defense** replaces the finite objective list. Give it a single neutral building group as `base`, named approach anchors as `entries`, a wave `interval` and a `breachRadius`. The prototype cycles tank waves through the entries.

Run `npm run maps:check` to generate and validate the catalog. It uses installed Chrome to decode the local image. The checks cover references, bounds, terrain suitability, and navigation connectivity including bridge decks. They cannot guarantee tactical balance, that every script can be completed, or that moving vehicles will never jam. Play-test each route and victory/failure condition.

