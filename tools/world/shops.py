"""Shops: where they are and what they sell comes from the open map; how they look is shops.js."""
import math
import shapely
import shapely.affinity
from .base import dump, inside, layer, wide
from .buildings import fronts, solids

SHOP_KINDS = {k: v for v, l in dict(fashion="fashion_and_apparel_store second_hand_store department_store sporting_goods_store", food="food_and_beverage_store convenience_store kiosk superstore discount_store market", cafe="cafe coffee_shop casual_eatery smoothie_juice_bar", restaurant="restaurant bar fast_food_restaurant food_and_drink winery", beauty="personal_or_beauty_service personal_care_and_beauty_store wellness_service", pharmacy="pharmacy_and_drug_store", bank="bank_or_credit_union", books="books_music_and_video_store office_supply_store toys_and_games_store arts_crafts_and_hobby_store printing_service", home="hardware_home_and_garden_store specialty_store shopping animal_and_pet_store musical_instrument_and_pro_audio_store", electronics="electronics_store telecommunications_service", flowers="flowers_and_gifts_store", optics="vision_or_eye_care_clinic", office="travel_service real_estate_service casino laundry_service").items() for k in l.split()}
KIND_NAMES = ["fashion", "food", "cafe", "restaurant", "beauty", "pharmacy", "bank", "books", "home", "electronics", "flowers", "optics", "office", "bakery", "jewellery", "shoes"]
def shop_kind(r):
    t = " ".join((r["taxonomy"] or {}).get("hierarchy") or [])
    return next((k for w, k in (("bakery", "bakery"), ("jewel", "jewellery"), ("shoe", "shoes"), ("optic", "optics"), ("eyewear", "optics"), ("pharmacy", "pharmacy")) if w in t), SHOP_KINDS.get(r["basic_category"]))
walks_and_streets = shapely.union_all([r["g"] for r in layer("segments") if r["subtype"] == "road" and r["class"] not in ("service", "track", "path", "steps", "cycleway", "motorway")])
houses_near = shapely.STRtree(solids); blocks = shapely.STRtree([f for f, in fronts]); shapely.prepare(walks_and_streets)
def places_for(foot):  # 1 m steps along every wall that is open to a street
    for ring in [p.exterior for p in getattr(foot, "geoms", [foot]) if p.geom_type == "Polygon"]:
        q = list(shapely.geometry.polygon.orient(shapely.Polygon(ring)).exterior.coords)
        for a, b in zip(q, q[1:]):
            l = math.dist(a, b)
            if l < 3.4: continue
            t = (b[0] - a[0]) / l, (b[1] - a[1]) / l; n = t[1], -t[0]; w = min(5.4, l - .3)
            for i in range(int((l - w) // 1) + 1):
                m = i + .15 + w / 2 + ((l - w - .3) % 1) / 2; c = a[0] + t[0] * m, a[1] + t[1] * m
                span = shapely.LineString([(c[0] + t[0] * k + n[0] * 1.2, c[1] + t[1] * k + n[1] * 1.2) for k in (-w / 2, w / 2)])
                yield c, n, w, span
shops, spans, NO = [], [], {"permanently_closed", "temporarily_closed"}
for r in sorted(layer("places"), key=lambda r: (-r["confidence"], r["id"])):
    kind = shop_kind(r)
    if not kind or r["operating_status"] in NO or r["confidence"] < .65 or not wide.contains(r["g"]) or not (r["names"] or {}).get("primary"): continue
    name = r["names"]["primary"].strip(); best = None
    if any(s[6] == name and math.dist((s[0] / 10, s[1] / 10), r["g"].coords[0]) < 60 for s in shops): continue
    for i in blocks.query(r["g"].buffer(14)):
        foot = fronts[i][0]
        if foot.distance(r["g"]) > 14: continue
        for c, n, w, span in places_for(foot):
            street = walks_and_streets.distance(shapely.Point(c[0] + n[0] * 2, c[1] + n[1] * 2))
            if street > 22 or best and (d := foot.distance(r["g"]) * 2 + r["g"].distance(shapely.Point(c)) + 1.3 * street) >= best[0]: continue
            if houses_near.query(span, predicate="intersects").size or any(span.distance(o) < .3 for o in spans if abs(o.centroid.x - c[0]) < 12): continue
            best = (foot.distance(r["g"]) * 2 + r["g"].distance(shapely.Point(c)) + 1.3 * street, c, n, w, span)
    if best: _, c, n, w, span = best; spans.append(span); shops.append([round(c[0] * 10), round(c[1] * 10), round(n[0] * 1000), round(n[1] * 1000), round(w * 10), KIND_NAMES.index(kind), name[:40]])
shops = [s for s in shops if inside(s[0] / 10, s[1] / 10)]
print("shops", len(shops), {k: sum(s[5] == i for s in shops) for i, k in enumerate(KIND_NAMES)})
dump("shops.json", dict(kinds=KIND_NAMES, shops=shops))
