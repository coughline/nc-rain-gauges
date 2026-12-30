# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "matplotlib", "shapely"]
# ///
"""Make the Helene page's data file: storm totals at blurred spots, and 20 picks to compare with.

Usage: uv run scripts/prepare_helene.py

The rain map is ordinary kriging, a weighted average that trusts nearby gauges most. The page does the
same sums in docs/rain.js, and scripts/check_rain.mjs checks that the two agree.

How a map is scored: each volunteer gauge is hidden in turn, the map guesses its total from the other
gauges that are switched on, and the guess is compared with what the gauge measured. Every map is
scored on the same gauges, whichever ones are switched on.
"""
import csv
import json
import tarfile
from pathlib import Path

import numpy as np
from shapely.geometry import MultiPolygon, Polygon, mapping
from shapely.ops import unary_union

from count_gauges import MOUNTAINS, county
from export_map import blur, homes_near
from measure_distance import from_grid, to_grid
from storm_totals import official, places, volunteers

HERE = Path(__file__).parent.parent
REACH, NOISE = 40, 0.05    # km over which gauges stop agreeing, and how much two side by side differ
PICKS, RANDOM_TRIES = 20, 2000


def misses(on, x, y, total, volunteer):
    """How far off the map is at each volunteer gauge, in inches, with that gauge hidden."""
    n = len(on)
    away = np.hypot(x[:, None] - x[on], y[:, None] - y[on])
    system = np.ones((n + 1, n + 1))
    system[n, n] = 0
    system[:n, :n] = np.exp(-away[on] / REACH) + NOISE * np.eye(n)
    inverse = np.linalg.inv(system)
    weights = inverse @ np.append(total[on], 0)
    guess = np.exp(-away / REACH) @ weights[:n] + weights[n]
    miss = guess - total
    miss[on] = -weights[:n] / np.diag(inverse)[:n]    # the same as refitting without each gauge
    return miss[volunteer]


def region():
    """The outline of the 23 counties, and the lines between them."""
    with tarfile.open(HERE / "data/raw/us_atlas.tgz") as packed:
        atlas = json.load(packed.extractfile("package/counties-10m.json"))
    (sx, sy), (tx, ty) = atlas["transform"]["scale"], atlas["transform"]["translate"]
    arcs = []
    for arc in atlas["arcs"]:
        steps = np.cumsum(arc, axis=0)
        arcs.append([(a * sx + tx, b * sy + ty) for a, b in steps.tolist()])

    def ring(ids):
        points = []
        for i in ids:
            arc = arcs[i] if i >= 0 else arcs[~i][::-1]
            points += arc[1:] if points else arc
        return points
    shapes = []
    for item in atlas["objects"]["counties"]["geometries"]:
        if str(item["id"]).startswith("37") and item["properties"]["name"] in MOUNTAINS.values():
            parts = item["arcs"] if item["type"] == "MultiPolygon" else [item["arcs"]]
            shapes.append(MultiPolygon([Polygon(ring(p[0]), [ring(h) for h in p[1:]]) for p in parts]).buffer(0))
    assert len(shapes) == len(MOUNTAINS)

    def rounded(shape):
        return json.loads(json.dumps(mapping(shape)), parse_float=lambda v: round(float(v), 4))
    outline = unary_union(shapes)
    lines = unary_union([s.boundary for s in shapes]).difference(outline.boundary.buffer(1e-6))
    return rounded(outline), rounded(lines)


def main():
    with open(HERE / "scripts/official_stations.csv", encoding="utf-8", newline="") as file:
        listed = {row["station"]: row for row in csv.DictReader(file)}
    towns, gauges, silent = places(), [], []
    for station, (lon, lat, total) in official().items():
        row = listed[station]
        gauges.append([station, lon, lat, total, 2 if row["network"] == "automatic" else 1, row["name"], row["county"]])
    for station, (lon, lat, total) in volunteers().items():
        gauges.append([station, lon, lat, total, 0, towns[station], MOUNTAINS[county(station)]])

    spot = np.array([g[1:3] for g in gauges], dtype=float).T
    exact = to_grid(*spot)
    x, y, _ = blur(*exact, homes_near(*exact))
    lon, lat = from_grid(x, y)
    known = np.array([g[3] is not None for g in gauges])
    silent = [[round(float(a), 3), round(float(b), 3)] for a, b in zip(lon[~known], lat[~known])]
    order = np.flatnonzero(known)
    # Volunteers in an order that says nothing about their station numbers.
    order = np.array(sorted(order, key=lambda i: (gauges[i][4] == 0, x[i], y[i], gauges[i][3])))
    x, y, lon, lat = x[order] / 1000, y[order] / 1000, lon[order], lat[order]
    total = np.array([gauges[i][3] for i in order], dtype=float)
    kind = np.array([gauges[i][4] for i in order])
    volunteer, start = np.flatnonzero(kind == 0), np.flatnonzero(kind > 0)

    def score(on):
        return float(np.abs(misses(np.asarray(on), x, y, total, volunteer)).mean())
    everyone = np.arange(len(total))
    print(f"{len(start)} official gauges, {len(volunteer)} volunteer gauges, {len(silent)} with reports missing")
    print("Average miss at the volunteer gauges")
    print(f"  4 automatic stations only: {score(np.flatnonzero(kind == 2)):.2f} inches")
    print(f"  {len(start)} official gauges:       {score(start):.2f}")
    chance = np.random.default_rng(12)
    luck = [score(np.append(start, chance.choice(volunteer, PICKS, replace=False))) for _ in range(RANDOM_TRIES)]
    print(f"  plus 20 at random:         {np.median(luck):.2f} (9 in 10 between {np.percentile(luck, 5):.2f} and {np.percentile(luck, 95):.2f})")
    best = list(start)
    for _ in range(PICKS):
        best.append(min((i for i in volunteer if i not in best), key=lambda i: score([*best, i])))
    print(f"  plus the computer's 20:    {score(best):.2f}")
    print(f"  every gauge:               {score(everyone):.2f}")

    outline, lines = region()
    seen, rows = {}, []
    for i, g in enumerate(order):
        # Gauges blurred to the same spot are drawn side by side, so each can be picked.
        again = seen[x[i], y[i]] = seen.get((x[i], y[i]), -1) + 1
        rows.append({"x": int(x[i]), "y": int(y[i]), "lon": round(float(lon[i]) + again * 0.011, 3), "lat": round(float(lat[i]), 3),
                     "inches": float(total[i]), "kind": int(kind[i]), "place": gauges[g][5], "county": gauges[g][6]})
    checks = {"automatic": score(np.flatnonzero(kind == 2)), "official": score(start), "best": score(best), "everyone": score(everyone)}
    data = {"reach": REACH, "noise": NOISE, "scores": {name: round(value, 6) for name, value in checks.items()}, "random": round(float(np.median(luck)), 2),
            "best": [int(i) for i in best[len(start):]], "gauges": rows, "silent": silent, "outline": outline, "lines": lines}
    path = HERE / "docs/data/helene.json"
    path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Saved docs/data/helene.json: {path.stat().st_size / 1e3:,.0f} KB")


if __name__ == "__main__":
    main()
