"""Where passers-by walk: along the kerbs, across the road at the crossings of the map, and through the pedestrian streets. Read by web/src/people.js."""
import shapely
from .base import area, inside, wide
from .buildings import solids
from .ground import across, bays
from .roads import clear_of, ways
from .surfaces import carriageway

KERB, WALL = 1.15, .4  # metres that people keep from the carriageway and from the houses
SIDEWALK, STREET, CROSSING = 0, 1, 2
lines = lambda g: [l for l in shapely.get_parts(g) if l.geom_type == "LineString" and l.length > 1.5]
houses = shapely.union_all([shapely.union_all(solids).buffer(WALL), clear_of])  # and nobody walks where a bridge or tunnel is
road = shapely.union_all([carriageway(ways), *[g for g, _ in bays]]).buffer(KERB, quad_segs=3).simplify(.1)  # its edge runs around every block, and never over a road
streets = shapely.union_all([l for l, w, kind, _ in ways if kind == 2]).difference(road)
walks = []
def put(l, kind): walks.append([[round(v * 10) for c in l.coords for v in c[:2]], kind])
for g, kind in ((road.boundary, SIDEWALK), (streets, STREET)):
    g = g.intersection(area).difference(houses)
    for l in lines(shapely.line_merge(g) if g.geom_type == "MultiLineString" else g): put(l.simplify(.15), kind)
for l in across:
    if not inside(*l.centroid.coords[0]): continue
    (a, b), (c, d) = l.coords; long = shapely.LineString([(a + (a - c), b + (b - d)), (c + (c - a), d + (d - b))]); piece = [p for p in lines(long.intersection(road)) if p.distance(l.centroid) < .5]
    if piece and piece[0].length < 25 and not piece[0].intersects(houses): put(piece[0], CROSSING)
print("walks", {n: sum(k == i for _, k in walks) for i, n in enumerate(("along kerbs", "in pedestrian streets", "crossings"))})
