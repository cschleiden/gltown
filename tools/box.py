"""The box, west south east north in degrees, that holds every area of world/areas.json and a margin of 400 m. The fetch scripts get all of it."""
import json
from pathlib import Path
from pyproj import Transformer

E0, N0 = 368785, 5650566  # as in world/base.py
a = list(json.loads((Path(__file__).parent / "world/areas.json").read_text()).values()); M = 400
x0, x1, z0, z1 = min(v[0] for v in a) - M, max(v[1] for v in a) + M, min(v[2] for v in a) - M, max(v[3] for v in a) + M
BOX = tuple(round(v, 4) for v in Transformer.from_crs(25832, 4326, always_xy=True).transform_bounds(E0 + x0, N0 - z1, E0 + x1, N0 - z0))
if __name__ == "__main__": print(*BOX)
