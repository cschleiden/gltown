"""The bus lines of the city out of the timetable of the VRS (GTFS, https://download.vrs.de/gtfs/google_transit_goR.zip, dl-de/zero-2-0): which way each line goes, where it stops and what is written on the bus.
usage: pack_buses.py google_transit_goR.zip OUT.json [WEST SOUTH EAST NORTH]      About a minute. The box is the whole of Bergisch Gladbach unless another one is given. Times are left out.
OUT: [{ "line", "by" (operator), "to", "trips" (how many in the timetable), "way": [[lon, lat], ...], "stops": [[lon, lat, name], ...] }]"""
import collections, csv, io, json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); W, S, E, N = map(float, sys.argv[3:7]) if len(sys.argv) > 6 else (7.06, 50.93, 7.22, 51.04)
def table(name): return csv.DictReader(io.TextIOWrapper(z.open(name + ".txt"), encoding="utf-8-sig"))
def here(lon, lat): return W < lon < E and S < lat < N
agency = {r["agency_id"]: r["agency_name"] for r in table("agency")}
routes = {r["route_id"]: r for r in table("routes") if r["route_type"] == "3" and "SEV" not in agency[r["agency_id"]] and "SEV" not in r["route_short_name"]}  # buses, but not those that stand in for a train
stops = {r["stop_id"]: (float(r["stop_lon"]), float(r["stop_lat"]), r["stop_name"]) for r in table("stops") if r["stop_lat"]}
stops = {k: v for k, v in stops.items() if here(*v[:2])}
trips = {r["trip_id"]: r for r in table("trips") if r["route_id"] in routes and r["shape_id"]}
halts = collections.defaultdict(list); lines = io.TextIOWrapper(z.open("stop_times.txt"), encoding="utf-8-sig"); head = next(lines).rstrip().split(","); T, P, Q = (head.index(k) for k in ("trip_id", "stop_id", "stop_sequence"))
for l in lines:
    c = l.split(",")
    if c[P] in stops and c[T] in trips: halts[c[T]].append((int(c[Q]), c[P]))
kinds = collections.Counter()
for t, h in halts.items():
    if len(h) > 1: r = trips[t]; kinds[r["route_id"], r["shape_id"], r["trip_headsign"], tuple(p for _, p in sorted(h))] += 1
shapes = {k[1] for k in kinds}; ways = collections.defaultdict(list)
for r in table("shapes"):
    if r["shape_id"] in shapes: ways[r["shape_id"]].append((int(r["shape_pt_sequence"]), float(r["shape_pt_lon"]), float(r["shape_pt_lat"])))
whole = collections.defaultdict(int)
for (route, shape, to, at), n in kinds.items():
    way, best = [], []
    for _, *p in sorted(ways[shape]):  # the longest stretch inside the box
        if here(*p): way.append(p)
        else: best, way = max(best, way, key=len), []
    best = max(best, way, key=len)
    if len(best) > 1: r = routes[route]; whole[r["route_short_name"], agency[r["agency_id"]].split(" ", 1)[0], to, tuple(tuple(p) for p in best), tuple(stops[p] for p in at)] += n
out = [dict(line=l, by=b, to=to, trips=n, way=w, stops=s) for (l, b, to, w, s), n in sorted(whole.items(), key=lambda i: (i[0][0], -i[1]))]
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":")); print(len(out), "ways of", len({o["line"] for o in out}), "lines:", *sorted({o["line"] for o in out}))
