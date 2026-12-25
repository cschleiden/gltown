# Bergisch Gladbach, walkable

Work happens in the repository (see the end); `/mnt/project-files/bgl-game/` is a copy of what the preview shows.

`web/` is the game: plain modules, no build step. Serve it with any file server and open index.html.
`tools/` makes `web/data/` from open map data:

    pip install pyarrow shapely pyproj scipy pillow mapbox_earcut scikit-learn pmtiles rasterio
    mkdir -p DATA/overture DATA/aerial
    python tools/fetch_overture.py theme=base/type=water DATA/overture/water.parquet   # also divisions (theme=divisions/type=division), land, land_use, infra (type=infrastructure), buildings (theme=buildings/type=building), segments (theme=transportation/type=segment), places (theme=places/type=place), addresses (theme=addresses/type=address)
    python tools/fetch_terrain.py DATA/terrain-nrw
    bash tools/fetch_horizon.sh DATA/terrain-tiles
    python tools/fetch_canopy.py DATA/canopy.tif   # tree heights
    python tools/pack_lod2.py DATA/lod2.json.gz TILES/*.gml.gz   # NRW LoD2 buildings; the NRW server only answers from Germany
    python tools/fetch_census.py DATA/census-age.json
    python -I tools/pack_cadastre.py bgl-cadastre.json.gz DATA/cadastre.json.gz   # plots, land use, recorded walls, fences and hedges; tools/fetch_cadastre.js gets the file in a browser with a German address
    mkdir -p DATA/cadastre; cp bgl-heights.bin.gz DATA/cadastre/heights.bin.gz   # how high hedges and trees stand, from tools/fetch_heights.js, also in the browser
    python tools/measure_roads.py DATA DATA/aerial/*.bin   # how wide the streets are, from the aerial photos and the map; again after adding an area
    mkdir -p web/data; python -W ignore tools/build_world.py DATA web/data   # a minute or two for all tiles; again after a change to world/, facades/ or textures/
    python -W ignore tools/build_world.py DATA web/data -5_0 -5_1   # only these tiles, or name an area; a few seconds

## The city is built in tiles

`tools/world/areas.json` lists the areas, `[x0, x1, z0, z1]` in metres from Konrad-Adenauer-Platz (x east, z south). They are cut into tiles of 500 m: tile `i_j` starts at x = 500 i, z = 500 j - 150. `build_world.py` makes each tile in a process of its own and writes `web/data/tiles/i_j.json`; `city.json` and `city.webp` hold what the game knows of the whole city from the start (streets, trees, a block for every house, the map, power lines).

A step in `tools/world/` works on one tile: what lies in `area` is written out, `wide` has 100 m of neighbours around it, so that what depends on a neighbour comes out the same on both sides of an edge. `dump("things.json", ...)` puts something into the tile; in the game it is `data.things` in `web/src/tile.js`, where a step can be added to build it. A tile (`Tile`) answers `height`, `lie`, `wall`, `solid`, `trunk` and so on like the whole `World`, so a module that builds things takes either. `World` fetches the tiles around the player (520 m, 300 m on phones), builds them a few milliseconds per picture and drops them behind the player; `web/src/backdrop.js` draws what is further away. A material made for one tile only is thrown away with it, one in `world.mats` or marked `userData.shared` is kept.

To add an area:

1. Add a line to `areas.json`, on multiples of 500 (z: minus 150), next to what is there.
2. Run the fetch commands above. All of them fetch the box around all areas (`tools/box.py`). `pack_lod2.py OUT OLD.json.gz NEW/*.gml.gz` adds new survey tiles to the old file, and `fetch_aerial.py` adds to `roofs.json`.
3. Run `build_world.py DATA web/data` (all of it: heights of houses that the survey lacks are learned from the whole city), then `tests/all.sh`.
4. Highrises, churches and other landmarks: names in `LANDMARKS` in `world/buildings.py`, fronts in `facades/`.

`tests/`: `npm i` there once, then `tests/all.sh PORT OUTDIR` runs everything side by side in about a minute. `walk` sends a walker through every tile and checks that walls hold, `return` that a place looks the same after its tiles were dropped and loaded again, `ground` that streets lie on the ground, `people` that nobody stands in a house, `holes.mjs` (not in all.sh) looks for holes in the façades of a street, `drive` measures how each car accelerates, brakes, corners, climbs and crashes, `driving` drives parked cars about the city, `shots` saves views on a computer and a phone, `views.mjs` a picture from any point.

The ground is the NRW 1 m survey, cut to a 5 m grid. `world/surfaces.py` cuts everything flat into shapes that do not overlap: carriageways of streets with sidewalks lie 12 cm lower, with kerbs that go down at driveways and crossings. `world.height(x, z)` gives where things stand, `world.lie(x, z)` the bare ground. Sidewalk widths (2 m) are assumed, not mapped. `world/markings.py` paints the lines by the German rules: crossings, signals, one-way streets and parking places come from the map, arrows follow from the turns at a junction, priority from the class of the street. The map has no cycle lanes and no lane counts. Houses are the NRW LoD2 building model: surveyed walls and roofs. Tree places and heights come from the Meta/WRI canopy height map. The few buildings that only the map has get heights estimated from similar buildings nearby (0.9 m average error against buildings with a known height).

Tree species come from the map for the few trees it names; the others are drawn by chance from what usually grows in woods, streets, parks, gardens or by water.

Made up, not mapped: façades, wall colours, roofs hidden under trees, most tree species, fences and hedges that no source shows (see Gardens), garden beds, street lamps, road signs, power boxes, covers in the road, what stands in front of shops, and cars along the kerb.

## The map

`tools/build_map.py DATA web/data` writes `map.json` (about 1 MB, fetched after the first picture): outlines of woods, water, streets and houses, names, and the stretches between junctions for finding the way. A full `build_world.py` runs it at the end; alone it takes 15 seconds. It needs `DATA/overture/divisions.parquet` (`theme=divisions/type=division`) and takes landmarks and shops from the built tiles, so that the map names what stands in the street.

- `web/src/paper.js` draws the map in squares, sharp at every zoom, for the large map and the small one. Colours are at its top.
- `web/src/symbols.js`: the kinds of places, their symbols and from which zoom on they show.
- `web/src/map.js`: zoom, drag, pinch, search, names, the card of a place, the small map, and the directions under it. `aim(place)` sets a destination, `guide()` follows it.
- `web/src/route.js` finds the way: on foot over everything, by car over streets, along one-way streets the right way only. Bans on turning are not in it. Times are for the game's walking pace and assumed speeds by class of street.
- `tests/map.mjs URL OUTDIR [touch]` uses all of it like a person would.

## Bridges and tunnels

Nothing is placed by hand: `tools/world/levels.py` finds them for the whole city before the tiles are built (`prepare`), `decks.py` cuts their surfaces per tile, `web/src/levels.js` builds them.

- Which streets: the map (Overture) marks stretches as bridge or tunnel, but gives no height and misses some bridges. The building survey has the larger ones as solids (function 53001); a street over such a solid is a bridge too.
- Heights: the top of that solid, if it fits the ground at the ends (some solids hold treetops). Otherwise a straight line between both ends. The ground survey has bridges taken out and shows the open ramps of tunnels, so ramps follow it.
- Assumed: thickness of decks, piers, railings, the height of a tunnel (4.6 m, for feet 2.7 m), its floor between the mouths, and how high a footbridge with stairs is when it was not surveyed.
- `LEVELS` holds them: `sort`, `lines` (`way.kind` is 0 street, 1 path, 2 pedestrian, 3 steps, "rail"; `p` points, `y` metres above sea level), `top(x, z)`. `EDITS` are points of the 5 m ground grid that change, so that streets below a bridge are flat across.
- `world.height(x, z, y)` gives the level that someone at height y stands on; without y the ground, with `Infinity` the topmost. Walls from `tile.block()` count only between `foot` and `stop`; ask `world.meets()`.
- `tests/levels.mjs` walks and drives over, through and under all of them.

## Surfaces and photographed houses

- `tools/fetch_materials.py` downloads the scanned surfaces (Poly Haven, CC0) into `web/textures/`.
- `facades/*.json` holds the fronts of single houses, by address (how to write one: `facades/README.md`; sources go into `web/fronts/SOURCES.txt`). After a change run `build_world.py`; `web/src/photographed.js` draws it.
- The Altes Rathaus: `web/src/rathaus.js` builds it whole, after photos, in a frame of its own (x along the front, z towards the square, metres); `materials/townhall.js` paints its ornaments, leaded panes and flower boxes. The survey still gives roofs and hidden walls. `web/src/masonry.js` holds the tools for it (walls with real openings, grilles, glazing, flower boxes); they and the surfaces `rubble`, `roughcast` and `ashlar` serve other old houses too.
- Villa Zanders (`web/src/villa.js`) and the Bergischer Löwe (`web/src/loewe.js`, its old inn in `landmarks.js`) are built the same way. Their outline comes from the survey, their heights, courts and terraces from the height map of 2025, since the survey has one flat roof over each. The west side of the villa and the back of the Löwe have no photograph and are plain. `tests/look.mjs` draws a building from the spot of a photograph; `CLEAN=1` leaves out the map and the hints.
- `tests/look.mjs URL OUTDIR VIEWS` takes pictures of a building in its own frame, to hold beside a photo taken from the same place.
- Highrises: `facades/towers.json` gives a tower a layout and its middle, `web/src/towers.js` holds the layouts: balcony stacks, windows, parapets, solar panels.
- Places modelled as a whole: `sites/NAME.json` holds paving, plant beds, hedges, and where things stand, in metres in a frame of its own, and which surveyed buildings (`replaces`) are drawn by hand instead. `tools/world/sites.py` lays the flat parts into the ground and plants the beds; the module that `look` names (`web/src/kombibad.js`) draws the rest and is listed in `SITES` in `tile.js`.
- Ponds and streams: `tools/world/water.py` settles for the whole city how high the water stands (from the ground survey; streams only go down), lifts low shores (`EDITS`), cuts the ground open over the water and its banks and fills the hole with a bed. `web/src/water.js` draws it: the water shows its bed where it is shallow and mirrors what the frame before showed there. `tile.bed(x, z)` gives the bed and the top of the water. Basins and ditches that fall dry are land.
- Swimming pools: every `swimming_pool` of the map gets clear water and a stone rim (`web/src/pools.js`); one that a site names in `lanes` also gets lane lines.
- Shops: `build_world.py` reads the Overture places (`theme=places/type=place`) and gives each shop a stretch of wall that faces a street. `web/src/shops.js` draws sign, window and room by kind.
- Cars: `tools/cars.json` lists the models, how often each is seen and who made it. `tools/fetch_cars.sh SOURCES` gets them, `tools/pack_cars.mjs` packs them into `web/cars/`, `world/props.py` decides which stands where (run `build_world.py` after a change to the list).
- People: `tools/pack_people.mjs`, then `tools/pack_people.py`, turn a checkout of Microsoft-Rocketbox into `web/people/`.
- Trees: `tools/pack_leaves.py web/trees/leaves.webp` lays scanned leaves (Poly Haven, CC0) out on twigs, one square per species; `SPECIES` in `web/src/trees.js` grows a tree from a few numbers per species; `tools/world/trees.py` chooses species and crown width. `tests/kinds.mjs URL OUTDIR` takes a picture of every kind.
- Loading screen: the town sign over a picture of the old town hall, cut for upright, normal and broad windows. `tools/take_splash.mjs` takes the pictures in the game (`web/splash/`); run it again when the town hall, the ground or the light look different. The sign names the town and its district, not the parts that are built, so it stays right as the city grows.
- Sky and light: `tools/pack_sky.py` turns a Poly Haven sky (4k .hdr) into `web/sky/sky.webp` and prints where the sun stands in it; `web/src/sky.js` holds the sun, both shadow maps (a sharp one near the player, a wide one redrawn every 80 m) and the haze, `web/src/finish.js` the corner shade, the blend with earlier frames against flicker, glow and colour (computers only). `drift` and `WIND` in `sky.js` move the clouds' shadows. `SUN_AT` in `pieces.js` must match the picture.
- Shade: `tools/world/light.py` works out in advance how much sky each 2.5 m of the city sees and what sunlit ground and walls send back (`light.webp`); `web/src/daylight.js` applies it to every material. Its `SUN` must match `SUN_AT`.
- Reflections: `web/src/reflections.js` takes the street around the player as six small pictures (computers only); every surface smoother than .4 mirrors them, and so do the shop windows.
- Wear: `web/src/materials/weather.js` adds grime, rain streaks, moss, cracks and stains by place in the city; `WEAR` in `textures.js` says which surface gets which.
- Age of houses: `AGED` in `houses.js` is the share of houses of each period that have not been done up for a long time. `bins` hands every corner of walls and roofs the age of its house and how far it lies below the eaves (attribute `old`); `rained()` and `worn()` in `weather.js` turn that into streaks under sills and eaves, moss and replaced tiles (`TILED`). Which houses are neglected is drawn by chance.
- Relief: brick, slate and plaster walls have a normal map also where the shader draws the windows (`relief` in `materials/buildings.js`); near you `weather.js` makes plaster slightly wavy and varies how dull or shiny a surface is.
- Depth in walls: `ledge()` in `houses.js` builds what stands out from old houses (ledge between the storeys, cornice, corner strips, hoods and sills); they throw real shadows and are drawn up to 160 m away. The shadow of the plain sills of newer houses is worked out in the shader (`sill` in `materials/buildings.js`). `dressed()` picks sandstone for light walls and white for coloured ones; the same rule stands in `windows.js` and in `recessed`. `PLASTER` is how much light plaster sends back; it goes with the exposure and the tone curve.
- Phones: Safari closes a page that takes too much memory. `web/src/thrift.js` gives phones pictures of half the size; pass drawn ones through `fit()` and loaded ones through `half()`. `tests/memory.mjs` counts what is on the graphics card: about 300 MB as a phone.
- Speed: `web/src/gather.js` draws everything that stands still and shares a material in one go. New things cost least when they use a material that is already there, stay opaque and are placed in the city's own coordinates.
- Garages: the survey says which building is one (`31001_2460`, carports `51009_1611`), not where its doors are. `tools/world/garages.py` picks the side by depth, by how easily a car gets there from a street and by the paving seen in `DATA/aerial/green.png` (without it, only the first two count), and lays the driveway; `surfaces.py` drops the kerb there, `props.py` keeps lamps and parked cars off it, and `web/src/garages.js` draws the doors, whose look is made up.
- True sizes: windows, bricks and slates keep their size in metres whatever the wall. `houses.js` cuts a wall into cells and hands each cell's width and height on (attribute `cell`); the shader in `materials/buildings.js` lays the window drawing into it at its own scale (`need` is the smallest cell it fits in). `BRICKS` and `SLATES` there say how many metres one scanned picture covers. A new drawing with other sizes needs no more than its own numbers; three only builds a separate program for it because of `customProgramCacheKey`.
- Fronts, sides and gardens: `web/src/layout.js` decides which windows a wall gets besides the even rows. The street front is the wall with the door; stairs show as windows between the floors above it. The wall opposite gets doors to the garden and, if there are any, the balconies (`balconies` in `extras.js`). Sides get fewer and smaller windows, unless they face a street within 9 m; a long wall counts as a garden wall instead. These windows are holes in the wall (`pierce`) with a drawing from the picture of `door`, which gives way to `windows.js` near the player. All of it is a guess from period and shape.
- Windows and doors up close: within `NEAR` metres (42, on phones 18) `web/src/windows.js` builds them from parts, with a room behind the glass; farther away the drawing in `materials/buildings.js` stands in for them. The shader leaves its opening free where a window is built (a negative cell height says so), so the sizes in `DRAWN` in `houses.js` must match the drawings. All windows of a 32 m patch are one draw call; `HAS` lists the parts a window can have, `DOOR` the kinds of door. A shop front takes away what is behind it (`behind`).
- Where windows go: `houses.js` lays rows and columns of cells over every wall, whatever its outline, and gives a cell a window if the whole window lies in the wall, above the ground and above a neighbour's roof (`covered()` in `world/buildings.py`, last field of a house). A gable without room for a row gets one window under the ridge.
- Slopes: the ground floor lies a few steps above the ground at the front door, on the wall nearest a street; storeys follow from there, so a basement shows downhill. A base follows the ground.
- Rows: `rows()` in `world/buildings.py` finds houses that share a wall and are about the same size. They get one period, wall and frame colour; a quarter of them still have a plaster of their own.
- Roof edges: the survey's roofs end at the wall. `open_edges()` in `world/buildings.py` finds the edges that no other roof joins (one bit per edge, last field of a house in `houses.json`); `rim()` in `houses.js` carries the roof on past them, `REACH` says how far. Boards, gutters, pipes and the caps of flat roofs are drawn up to 140 m away and cast no shadow.
- Gardens: `tools/world/plots.py` holds the plots, the land use and the recorded walls, fences and hedges of the property cadastre (Geobasis NRW; the whole city is in the file), barriers that only the map has, and the state's height map of 2025 (50 cm, for the areas built so far). `tools/world/gardens.py` gives every home its plots; houses that share one get the part nearer to them. What stands on an edge comes first from the records, then from the height map, where a hedge shows as a ridge with its real height, and only where a tree or roof hides the edge, or where it lies open and so carries a low wire fence at most, by chance. The build log says how many metres come from which (`record`, `seen`, `guess`). Which kind of hedge and what colour a fence has is always chance; it hangs on the place of the house, so both tiles at an edge agree, and each writes only what lies on it. Nothing stands on streets, paths, tracks or water (`python tests/fences.py DATA web/data` checks that against the map); driveways, front doors and the paths to them stay open; nothing grows on ground that the aerial photos show as paved. `tools/world/greens.py` reads green and the ground colours from those photos. `web/src/gardens.js` draws the plain shapes per tile (`gardens`) and leaves, boards and flowers only around the player, once for all tiles (`greenery`); how far each reaches is in `REACH`. `node tests/cost.mjs URL STREET ...` tells how much there is to draw in a street, for comparing two versions.
- Lawns, paths and wood floors: `web/src/lawn.js` takes the plan, a picture of the ground around the player from straight above (115 m wide, again every 18 m), which holds how much lawn and wood floor is within 25 cm, how far things creep over what lies there (`CREEPS`), the height and the colour. Everything that has to agree on where grass grows reads it with the functions in `web/src/materials/lawn.js`: the painted ground (`soil` in `streets.js`), the blades (placed in the vertex shader, 850 on a square metre at your feet, fewer and wider ones up to 36 m), and paths, lanes, car parks and driveways, over whose edges grass and earth creep (`overgrown`). The ground wears a picture of the same blades that is drawn when the game starts. A new flat material shows up in the plan once it is in `CREEPS`; one that is missing there gets grass on it. Phones have no plan and no blades. The blades are on layer 1, which mirrors do not see.
- Street furniture: `tools/world/furniture.py` places it (from the map: signals, bus stops with their shelters, benches, bins, bicycle racks, letter boxes, glass containers, bollards, boards; by rule: signs after `rules` from `markings.py`, lamps, street names, power boxes, covers, café tables; market stalls on the squares named in `tools/markets.json`). `web/src/clutter.js` holds the things as numbers and draws them all as one batch, `signs.js` paints the road signs. For a new thing, add an entry to `THINGS` and `put` it. `tests/furniture.mjs URL OUTDIR` takes a picture of every thing.
- Traffic lights: places come from the map, or stand at signalled crossings; `furniture.py` groups them into junctions (`lamps`) and `web/src/signals.js` works out from the time of day what is lit. `tests/signals.mjs` watches a whole round.
- Wear of the asphalt: `tools/world/repairs.py` draws patches, trenches, sealed joints and cracks and the manholes for each street by chance; `surfaces.py` lays them over the carriageway (`PAINT`). Bands of small stones (`hem`), streets with pavers (`setts_`) and guiding slabs (`guide`) are cut there too.
- Passers-by: `tools/world/walks.py` lays the lines they follow (kerbs around every block, crossings, pedestrian streets) and `Crowd` in `web/src/people.js` sends them along; `tests/people.mjs` counts how often one stands on a carriageway.
- Traffic: `web/src/lanes.js` turns the streets of the map into lanes, junctions and roundabouts (the map does not mark roundabouts, so they are found by their shape), and `Traffic` in `web/src/traffic.js` sends cars, buses and cyclists along them near the player: they follow each other, stop at lights, barriers, crossings and for people, give way by the German rules and overtake cyclists. New ones come and go out of sight. Whoever is stuck for long passes through what blocks it as the last resort (`traffic.wild` counts that). `tests/traffic.mjs URL OUTDIR SECONDS PLACES` looks for collisions, cars in houses and long waits.
- Buses (`web/src/buses.js`) serve the map's bus stops, where people of `Crowd` wait, get on and get off. The line numbers and the livery are made up. Cyclists are in `web/src/riders.js`, with the bicycle of `clutter.js`.
- Birds: `web/src/birds.js`, one drawing for all; pigeons fly up when the player or a car comes close. Sound: `web/src/sound.js` makes everything from noise and tones, no recordings; it starts with the first click or key, N or the button turns it off, and the bells ring by the computer's clock.
- Building periods: `tools/fetch_census.py` gets the 2022 census (100 m squares, share of houses by year built) for the whole city; `world/buildings.py` picks a period for each house and `AGES` in `web/src/houses.js` says what a period looks like.
- Roof and ground colours come from the NRW aerial photos. `tools/fetch_aerial.js`, run in a browser with a German address, saves the photos as one file (kept as `DATA/aerial/photos.bin`); `python tools/fetch_aerial.py DATA/aerial/photos.bin DATA` takes sun, sky light and shade out of them (under a minute) and writes `DATA/aerial/roofs.json` (used by `build_world.py`), `ground.webp` (1 px per m, not used yet) and `green.png` (used for garages). Colours are real reflectance, so a scanned surface is divided by its own lightness where they are used.

## Driving

Every parked car can be driven. `web/src/vehicle.js` is how a car moves and draws nothing: engine with gears, four tyres with a limit to their grip, springs, brakes, slopes, knocks, 240 steps a second. `web/src/driving.js` is getting in and out, the car's drawing with its wheels, the camera and the dashboard. How each model drives (`drive`: weight, engine, gears, top speed, driven wheels) is in `tools/cars.json`; after a change there, or after `pack_cars.mjs`, run `node tools/find_wheels.mjs`, which also finds the wheels in the packed models. A car you leave stays where it is until the page is loaded again.
The car asks `world.height(x, z, y)` for the ground; y is its own height, for places with one street above another. Walls lower than 25 cm above its wheels do not stop it.

## The S-Bahn

`tools/lines.json` names each line, where it ends in the city, how often a train leaves there (`every`, minutes), how long the last stand should be at most and how fast it may go. `world/railway.py` does the rest once for the whole city: it finds the way from the last station out of the city over the tracks of the map, evens out their height, takes platforms and stops from the map, finds the streets that cross on the level, and puts up masts. `world/rails.py` cuts that into tiles, `web/src/rails.js` draws it. The way of the line is in `city.json` (`rail`).
Every track is drawn by `web/src/track.js` (`Tracks`), also the sidings and the freight line, which `rails` in `streets.js` lays on the ground along the lines of the map. `use` says how much a track is used (1 the S-Bahn, .5 its yard, 0 a siding) and decides on concrete or wood, polish or rust, clean stone or soil and weeds. The ballast's stones and stains are in `materials/rail.js`. All of that is made up; only where the tracks lie comes from the map.
`web/src/trains.js` holds the train (after the class 423, two units of four cars), its timetable, the boards on the platforms and the barriers. Where a train is follows from the time of day alone (`Line.state(seconds)`), until somebody calls a train; `world.trains.time` can be replaced to look at any moment. The timetable is made up: the real S 11 runs less often.
Platforms are a second level: `tile.deck(four corners)` adds a floor above the ground, `world.height(x, z, y)` gives the highest one that somebody at height y can step up to, and a wall marked `low` only stops who stands below it.
Riding: `web/src/passenger.js` lets the player call a train (T near a station: `trains.call` puts the line's clock forward by `line.shift`, once no train is in sight that would vanish; the line goes back to the timetable when its train is out of the city and nobody would see the jump), get on and off at an open door (E), send a standing train off (T), and walk through a unit. `web/src/carriage.js` is the inside of a car, only drawn for the unit one rides in and seen from within. Where the city ends (`edge`) the player is put on the nearest street. `tests/ride.mjs URL [OUTDIR]` does all of that.
The sides of the cars are open where the doors are; behind them is the inside from `carriage.js`, drawn when a door is open near you or when you ride. `passenger.js` lets you walk in and out there (`through`, `step`), or with E. A train can only be called from the platform (`NEAR`).
`tests/train.mjs URL OUTDIR '{"name":[seconds after the departure, x,y,z, tx,ty,tz]}'` checks the timetable, walks onto the platform and against the train, and takes pictures.

## Working on several things at once

The repository is `/mnt/project-files/bgl-game.git`. Raw data, not in the repository, is in `/mnt/project-files/data/city` (the files right in `data/` only cover the centre).

    git clone /mnt/project-files/bgl-game.git ~/game && cd ~/game && git switch -c PIECE
    mkdir -p web/data; python -W ignore tools/build_world.py /mnt/project-files/data/city web/data

Each piece changes its own files only:

| Piece (branch) | Files |
|---|---|
| `buildings` | `web/src/houses.js`, `layout.js`, `extras.js` (dormers, chimneys, balconies), `windows.js`, `buildings.js`, `shops.js`, `landmarks.js`, `rathaus.js`, `villa.js`, `loewe.js`, `masonry.js`, `shapes.js`, `materials/townhall.js`, `materials/buildings.js`, `tools/world/buildings.py`, `shops.py` |
| `cars` | `web/src/cars.js`, `web/cars/`, `tools/pack_cars.*`, `tools/world/props.py` |
| `driving` | `web/src/vehicle.js`, `driving.js`, `tools/find_wheels.mjs`, `tests/drive.mjs`, `driving.mjs` |
| `life` | `web/src/lanes.js`, `traffic.js`, `buses.js`, `riders.js`, `birds.js`, `sound.js`, `people.js`, `tests/traffic.mjs` |
| `sbahn` | `web/src/rails.js`, `track.js`, `shape.js`, `trains.js`, `carriage.js`, `passenger.js`, `materials/rail.js`, `tools/world/railway.py`, `rails.py`, `tools/lines.json` |
| `trees` | `web/src/trees.js`, `materials/plants.js`, `web/trees/`, `tools/world/trees.py`, `tools/fetch_canopy.py` |
| `streets` | `web/src/streets.js`, `materials/ground.js`, `levels.js`, `tools/world/terrain.py`, `roads.py`, `ground.py`, `surfaces.py`, `markings.py`, `repairs.py`, `levels.py`, `decks.py`, `web/src/signals.js` |
| `garages` | `tools/world/garages.py`, `web/src/garages.js` |
| `gardens` | `tools/world/gardens.py`, `plots.py`, `greens.py`, `tools/fetch_cadastre.js`, `fetch_heights.js`, `pack_cadastre.py`, `tests/fences.py`, `web/src/gardens.js`, `web/src/materials/gardens.js` |
| `ground` | `web/src/lawn.js`, `materials/lawn.js`, `soil` in `streets.js` |
| `furniture` | `web/src/furniture.js`, `clutter.js`, `signs.js`, `tools/world/furniture.py`, `tools/markets.json` |
| `aerial` | `tools/fetch_aerial.*`, `DATA/aerial/` (ground colours for `streets` to use) |
| `facades` | `facades/*.json`, `web/src/photographed.js` |
| `map` | `web/src/map.js`, `paper.js`, `symbols.js`, `route.js`, `tools/build_map.py`, `tests/map.mjs`, the map's part of `index.html` |
| `districts` | `web/src/world.js`, `tile.js`, `backdrop.js`, `towers.js`, `pylons.js`, `pools.js`, `kombibad.js`, `sites/`, `world/sites.py`, `tools/build_world.py`, `world/base.py`, `far.py`, `heights.py`, `relief.py`, `areas.json`, `tools/box.py`, `fetch_*` |
| `main` | everything else: `main.js`, `pieces.js`, `materials/kit.js`, `textures.js`, `index.html`, `README.md`, merging, the preview |

- Need a change in a shared file? Make it small, in a commit of its own, and say so when you hand over.
- New credits go into `CREDITS-PIECE.md` (source, link, licence); `main` moves them to `index.html`.
- `random` is shared: in `tools/world/` use your own `random.Random(n)`, so that other pieces' output stays the same.
- Before handing over: `git fetch && git rebase origin/main`, build, `tests/all.sh`, push your branch. Only `main`'s keeper pushes to `main` and updates the preview.
- Keep it repeatable for the whole city: no step that places things by hand unless it is an entry in a data file.
- Budget: about 400 draw calls and 2.3 million triangles in the heaviest view, 9 MB before the first picture. Say what your piece adds.
