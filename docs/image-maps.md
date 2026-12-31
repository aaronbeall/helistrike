# Image map shapes (experimental)

An image can replace a mission's procedural map shape (`worldgen/shape.ts`). The image sets the silhouette and heights; world gen still adds noise texture, drainage, biomes, settlements, roads, foliage and forces on top.

Code: `src/worldgen/shapeImage.ts`. A profile opts in with `shapeImage: { url, mode, sea?, spawn? }`; `generateWorldAsync` decodes the image on the main thread and sends it to the world worker.

## Campaign terrain

Every playable Wildlands sortie loads its own 384 × 384 grayscale PNG from `public/maps/s1m1.png` through `s1m7.png`. The corresponding `public/artwork/*-chart.png` is a briefing preview derived from the completed world. The sector overview uses a separate static chart, `wildlands-atlas.jpg`, illustrated independently of mission world generation. Wildlands disables runtime shape warp, edge falloff, extra landforms and trunk carving. The offline bake varies the banks and relief with fractal noise, tapering into First Light’s ambush channel. Each sortie sets its own tributary density. The drainage solver steers streams around fixed campaign anchors on its flow grid before carving. The biome preset still supplies terrain detail, vegetation, settlements and roads.

Edit the contours in `scripts/campaign-terrain.mjs`. A stroke contains a height byte (waterline near 89), inner radius, feather distance and a path of world coordinates in metres. Later strokes blend over earlier strokes. Run `node scripts/campaign-terrain.mjs s1m1` to bake First Light or omit the ID for all seven. Baking replaces the corresponding source PNGs. Run `npm run maps:check` to validate placements and `npm run maps:previews` to refresh the briefing art and browser previews.

In First Light the western channel bends south of the supply trucks. The eastern bank screens the Apache from three tanks. The map checks use the enemy sightline code at four positions along the channel, testing concealment at 25 m above water and clearance at 108 m. The ravine is optional. The relay sits on the west shore of the reservoir, away from the direct route across the bay to the radar. The northern saddle leads back to the pad.

## Two image modes

| Mode | What the image is | How it's read |
|---|---|---|
| `color` | A flat, painted top-down terrain map | Each pixel blends the nearest colours in `SHAPE_PALETTE` (deep water, water, shallows, beach, grass, forest, hills, rock, dark rock, snow), each with a target height |
| `height` | A grayscale heightmap | Black = deep sea, the `sea` luminance (default 0.35, about `#595959`) = waterline, white = peaks |

Images are resampled to 384 × 384 and blurred twice, so painted edges become slopes and brush noise disappears. After drainage chooses its routes, the generator bends the image contours with a seeded displacement field sampled at five scales (roughly 190 down to 10 world units). This breaks up shorelines and ridge edges. Displacement tapers off around fixed anchors to preserve placements. Three additional noise octaves at roughly 104, 51 and 25 world units add fine vertical relief before biome classification and terracing. Features narrower than about 1% of the image (10 px at 1024) are lost; draw rivers at least 16 px wide at 1024.

Spawn defaults to the open lowland nearest the top-left spawn corner; set `spawn: { x, y }` (0–1) to pin it.

## Prompting an image generator

Ask for a square, flat, top-down map with no labels. Template for `color` mode:

> Square top-down terrain map for a video game level, flat painted colors, no text, no labels, no borders, no compass, no grid, no shading or perspective. Use only these colors: deep navy blue for deep sea, medium blue for water and rivers, light blue for shallows, pale sand for beaches, light green for grassland, dark green for forest, tan brown for hills, gray for rock, dark gray-brown for cliffs, white for snowy peaks. Layout: **[describe the layout: e.g. "a large crescent island wrapping around a central lagoon, a mountain range along its outer edge, a wide river from the mountains into the lagoon, two small islands to the south"]**.

For `height` mode:

> Square top-down grayscale heightmap for terrain, no text, no labels, no borders, smooth gradients. Black is deep ocean, dark gray is the coastline, light gray is highland, white is mountain peaks. Layout: **[describe the layout]**.

Generated images rarely hit the palette exactly; the blend tolerates near colours. If a map comes out too wet or too dry, try the other mode or adjust `sea` in height mode.

## Designing a mission on an image

Launch an image test and press F8. Use the [map editor](designed-maps.md) to place forces and objectives, then preview and play the draft. `?test=fork_outpost` is a worked example on River Fork.

## Adding a test map

1. Save the image as `public/maps/<name>.png` (any size; square works best).
2. Add an entry in `src/catalog/testMaps.ts`: `imageMap("img_<name>", "<label>", "<mission preset>", "<name>", "color" | "height")`. The mission preset supplies the theme and forces; the image replaces its shape, landforms and trunk rivers.
3. Launch from the main menu's `/` test panel, or with `?test=img_<name>`.

The four test images in `public/maps/` are stand-ins drawn by `scripts/draw-shape-maps.mjs` in the same flat painted style (`node scripts/draw-shape-maps.mjs` redraws them).
