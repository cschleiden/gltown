# House fronts after photographs

Each entry describes one real house by its address. Walls and roof come from the survey; the entry adds colours, windows, doors, bays, gables and signs. It is modelled after a photo, no photo is copied. The files are split by area so that several people can add houses at once.

## Adding a street

1. `python tools/list_photos.py CACHE "Streets in Stadtmitte (Bergisch Gladbach)"` lists the free photos by street; many are named after the address. The German Wikipedia's list of monuments gives the address of others. Do not take anything from Google Street View, its terms rule it out.
2. Open the photo, write an entry, note the photo in `source` and in `CREDITS-facades.md`.
3. Run `build_world.py`, then `CHROME=... node tests/fronts.mjs http://localhost:8000/ OUTDIR "Hauptstraße 17"`. It prints the walls it found and saves a picture to hold against the photo. `TURN`, `FAR` and `UP` move the camera when a tree is in the way.

## An entry

`"Street number": {source, cloth, wall, roof, front: [steps], left, right, back, frontleft, frontright, annex: {view: [steps]}}`

- `cloth`: render, brickwall, slatewall, stone or gravel. `wall` and `roof` are colours, `scale` the size of the pattern in metres.
- The front is the wall facing the street in the address. If that picks the wrong one, give `facing: [east, south]` or `near: [x, z]`, a point in the game's metres.
- `frontleft` and `frontright` face the same way as the front but stand forward or back of it. A view can name another one: `"left": "right"`. `annex` is for lower parts of the same house.
- `join`: how far (m) eaves may differ for pieces to count as one wall, 1.7 unless given. `least`: the narrowest wall that counts, 2.8 m.

Heights `y` count from the ground in metres, or as a share of the wall up to the eave: `"37%"`, `"100%-0.3"`. Places across run from 0 (left) to 1 (right). Widths `w`, `h` and `out` (how far it stands out) are metres.

| Step | Draws | Fields |
|---|---|---|
| `band: colour` | plinth, cornice, pilaster | `x: [a, b]`, `y: [from, to]`, `out`, `cloth` |
| `face: colour` | another surface, follows a gable | `x`, `y`, `cloth` |
| `windows: [places]` or one every n m | windows | `y` (one or several), `w`, `h`, `panes: [across, down]`, `transom` (share), `arch` (true or flatness), `frame`, `surround`, `width`, `sill`, `lintel`, `shutters` (true or colour), `leaf`, `flowers`, `grille`, `glass` 0 to 3 |
| `door: place` | door | `y`, `w`, `h`, `color`, `light` (share of glass), `leaves`, `arch`, `surround`, `width`, `out` |
| `shop: [a, b]` | shop windows | `h`, `color` |
| `sign: text` | lettering | `x`, `y`, `h`, `back`, `ink`, `out`, `font` serif or script |
| `timber: colour` | half-timbering | `x`, `y`, `fill`, `posts` (places or spacing), `rails`, `braces` ends, crosses or a list, `w` |
| `bay: [a, b]` | bay window, turret | `y: [from, to]`, `out`, `slant`, `round`, `hat` (roof height), `lean`, `tiled`, `metal`, `wall`, `roof`, `trim`, `front`, `flank` (steps) |
| `crown: [a, b]` | gable on the wall | `y`, `h`, `rise`, `shape` point, round, flat, clipped, mansard or curved, `out`, `deep`, `trim`, `base`, `eaves`, `tiled`, `front` (steps) |
| `dormers: [places]` | dormers on the roof | `w`, and all of `crown` |
| `awning: [a, b]`, `balcony: [a, b]` | | `y`, `h`, `out`, `color`, `floor` |
| `stairs: place` | steps up to a door | `w`, `n`, `color` |
| `quoins: colour`, `ribs: count` | corner stones, upright ribs | `width`; `color`, `out` |
