# Checklist for a new city area

Copy this list into the thread that adds the area and tick it off there. Whoever finds a step that is missing or has changed corrects it here. `DATA` is `/mnt/project-files/data/city`. The commands with their arguments are in the [README](README.md); every script says at its top what it needs.

## 1. Choose the area

- [ ] Add a line to `tools/world/areas.json`: `[x0, x1, z0, z1]` in metres from Konrad-Adenauer-Platz (x east, z south), in steps of 500 (z minus 150), next to what is there.
- [ ] Ask which buildings and places there matter, before anything is built (in Hand and Paffrath: the three highrises and the Kombibad).

## 2. Get the data

Already there for the whole city, nothing to fetch:

- [ ] Plots, walls, fences and hedges of the cadastre: `cadastre.json.gz`.
- [ ] When houses were built, from the census: `census-age.json`.
- [ ] Bus lines: `buses.json`. For a newer timetable download https://download.vrs.de/gtfs/google_transit_goR.zip and run `tools/pack_buses.py`.

The cloud machine can fetch these; each script gets the box around all areas (`tools/box.py`):

- [ ] Map: `fetch_overture.py`, once for each layer that the README names.
- [ ] Ground: `fetch_terrain.py`. Far hills: `fetch_horizon.sh`. Tree heights: `fetch_canopy.py`.

The state's servers only answer from Germany. This needs a browser with a German address, so ask for all of it at once:

- [ ] Buildings with their roofs (LoD2), heights of hedges and trees, aerial photos and the street tags of OpenStreetMap: `fetch_state.js` gets all of it as one file (337 MB for Bensberg and Schildgen, about 5 minutes). Christopher answers the save dialog.
- [ ] `unpack_state.py DATA FILE` puts it where it belongs and adds the buildings to those that are there.
- [ ] `fetch_aerial.py` for the colours of roofs and ground, once for each rectangle of `areas.json`, one after the other.
- [ ] Widths of streets out of the aerial photos: `measure_roads.py` with the photos of all areas.

## 3. Fill in what is listed by name

- [ ] Look once at every street that runs under a house (`world/passages.py` opens the house): walk and drive through it.
- [ ] Landmarks: `LANDMARKS` in `tools/world/buildings.py`, fronts after free photos in `facades/` (`facades/README.md`; no Google Street View). `tools/list_photos.py` finds photos.
- [ ] Places that have to be modelled as a whole, such as a pool: `sites/NAME.json`.
- [ ] Railway or tram: `tools/lines.json`, one entry per line; the stations then come from the map.
- [ ] Squares with market stalls: `tools/markets.json`.

## 4. Build

- [ ] `build_world.py DATA web/data` for the whole city, not only the new tiles, or the rest is missing from `city.json` and the squares in `far/`. It also makes the map and then lays the bus lines over the streets.

## 5. Look at it

- [ ] Buses: does the list that `bus_ways.py` prints have the lines that should run there? Compare with the line map of wupsi. A line that is missing or stops short: its way in the timetable is only roughly drawn, or the map lacks a street or a bus lane.
- [ ] Add a place in the area to `PLACES` in `tests/traffic.mjs` and to `tests/all.sh`: nobody collides, no bus stays at its stop, no jam.
- [ ] Roundabouts are found by their shape: do cars go round each one the right way?
- [ ] Bridges, underpasses, level crossings: walk and drive over and under them.
- [ ] A bus station: do the lines start at the bays that the timetable gives them? `from_bay` and `to_bay` in `bus_ways.py` lead them there over a service lane with the bay on its right. The bays come from the map's platform edges with a number (`bays()`); where a station has them, are they as many as the timetable names, and do buses stand along their kerbs? The kerbs, roofs and signs themselves are built by hand, as in `station.js`.
- [ ] Call a bus (T) at two stops, ride along and get off: `tests/bus.mjs URL OUTDIR X,Z`.
- [ ] Traffic lights, crossings, bus stops, signs: walk along the main streets.
- [ ] Houses: large walls without windows, holes, odd roofs. Water, woods and gardens.
- [ ] Look at the edge of the area: does the far view join up, and do cars, buses and trains leave the city out of sight?
- [ ] `tests/all.sh`. Then `tests/cost.mjs` for the busiest street: about 400 draw calls and 2.3 million triangles are the most so far.
- [ ] Show pictures, with a word on what is assumed there.

## 6. Hand over

- [ ] New sources in the credits (`web/index.html`) and the README.
- [ ] Copy new raw data to `DATA`, so that the next area starts from it.
- [ ] Hand over as the README's last section says, and name the files in `web/data` that changed.
- [ ] Add to this list whatever was missing from it.
