# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Save North Carolina's outline for the web map, from the county shapes that download_reports.py gets.

Usage: uv run scripts/export_outline.py
"""
import json
import tarfile
from pathlib import Path

HERE = Path(__file__).parent.parent


def main():
    with tarfile.open(HERE / "data/raw/us_atlas.tgz") as packed:
        atlas = json.load(packed.extractfile("package/counties-10m.json"))
    (sx, sy), (tx, ty) = atlas["transform"]["scale"], atlas["transform"]["translate"]

    def arc(i):
        x = y = 0
        points = []
        for dx, dy in atlas["arcs"][i if i >= 0 else ~i]:
            x, y = x + dx, y + dy
            points.append([round(x * sx + tx, 4), round(y * sy + ty, 4)])
        return points if i >= 0 else points[::-1]

    def ring(ids):
        points = []
        for i in ids:
            points += arc(i)[1 if points else 0:]
        return points
    state = next(g for g in atlas["objects"]["states"]["geometries"] if str(g["id"]) == "37")
    parts = [[ring(r) for r in part] for part in (state["arcs"] if state["type"] == "MultiPolygon" else [state["arcs"]])]
    path = HERE / "docs/data/nc-outline.json"
    path.write_text(json.dumps({"type": "MultiPolygon", "coordinates": parts}, separators=(",", ":")), encoding="utf-8")
    print(f"Saved docs/data/nc-outline.json: {len(parts)} pieces, {path.stat().st_size / 1e3:.0f} KB")


if __name__ == "__main__":
    main()
