"""The tags of the streets that Overture leaves out: widths, lanes, sidewalks and parking, from OpenStreetMap through the Overpass API.
usage: fetch_osm.py DATA/osm-streets.json
Writes {id of the way: {tag: value}}; Overture keeps that id in a segment's sources ("w25730447@11"). measure_roads.py and world/levels.py read it through the functions here."""
import json, re, sys, urllib.parse, urllib.request
from pathlib import Path

KEEP = ("width", "width:carriageway", "lanes", "oneway", "sidewalk", "sidewalk:both", "sidewalk:left", "sidewalk:right")
SERVERS = ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter")


def load(data):
    """The tags by way, or nothing when the file has not been fetched."""
    return json.loads(p.read_text()) if (p := Path(data) / "osm-streets.json").exists() else {}


def tags(osm, r):
    """The tags of the way that an Overture segment comes from."""
    return next((osm.get(s["record_id"][1:].split("@")[0], {}) for s in r["sources"] or [] if (s["record_id"] or "").startswith("w")), {})


def metres(v):
    """A width as the map writes it ("6", "6.5 m", "6,5"), or None."""
    m = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*m?\s*", v or ""); return float(m[1].replace(",", ".")) if m else None


def no_sidewalks(t):
    """Whether the map says that the street has a sidewalk on neither side."""
    return t.get("sidewalk") in ("no", "none") or t.get("sidewalk:both") == "no" or (t.get("sidewalk:left") == "no" and t.get("sidewalk:right") == "no")


def keep(ways):
    """What goes into osm-streets.json: the tags we use, by way."""
    return json.dumps({str(w["id"]): t for w in ways if (t := {k: v for k, v in w["tags"].items() if k in KEEP or k.startswith("parking:")})}, separators=(",", ":"), sort_keys=True)


if __name__ == "__main__":
    from box import BOX
    W, S, E, N = BOX
    query = f'[out:json][timeout:120];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|pedestrian)(_link)?$"]({S},{W},{N},{E});out tags;'
    for url in SERVERS:
        try:
            ask = urllib.request.Request(url, urllib.parse.urlencode(dict(data=query)).encode(), {"User-Agent": "gltown (github.com/cschleiden/gltown)", "Accept": "application/json"})
            ways = json.load(urllib.request.urlopen(ask, timeout=180))["elements"]; break
        except Exception as e: print(url, e, file=sys.stderr)
    else: sys.exit("no Overpass server answered")
    open(sys.argv[1], "w").write(keep(ways)); print(len(ways), "ways")
