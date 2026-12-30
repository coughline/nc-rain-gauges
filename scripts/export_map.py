# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "matplotlib"]
# ///
"""Make the web map's data file, with every gauge blurred. Run measure_distance.py first.

Usage: uv run scripts/export_map.py

Each gauge moves to the middle of its 2 km square. If fewer than 10 homes share that square, it
moves to the nearest square with at least 10 instead, so nobody can tell which gauges those are.
The map's distances are measured from the moved
gauges, so the exact spots can't be worked out from them. Only the statewide totals, which add up
thousands of homes, use the exact spots.

Format, before gzip: a uint32 header length, a JSON header, then four lists of uint16, one entry
for each square with homes: row, column, homes, and tenths of a mile to the nearest moved gauge.
"""
import gzip
import json
from collections import Counter
from pathlib import Path

import numpy as np

from measure_distance import GRID, MILE, from_grid, middle, nearest, read_gauges, read_squares, to_grid

OUT = Path(__file__).parent.parent / "docs/data/nc.bin.gz"
SIZE, FEWEST = 2000, 10    # a blur square's width in meters, and the fewest homes to hide among
LEFT, TOP = -2381000, 3178000


def square_of(x, y):
    return np.floor(x / SIZE).astype(int), np.floor(y / SIZE).astype(int)


def homes_near(x, y):
    """Homes in each 1 km square of the grid around the gauges, in every state."""
    left, right, bottom, top = x.min() - 30000, x.max() + 30000, y.min() - 30000, y.max() + 30000
    found = []
    with open(GRID, encoding="utf-8") as file:
        next(file)
        for line in file:
            if line.startswith("TOTAL"):
                continue
            grid_id, homes, _ = line.split("|", 2)
            if homes == "0":
                continue
            cx, cy = LEFT + int(grid_id[8:12]) * 1000 - 500, TOP - int(grid_id[3:7]) * 1000 + 500
            if left < cx < right and bottom < cy < top:
                found.append((cx, cy, int(homes)))
    return np.array(found, dtype=float).T


def blur(x, y, cells):
    """Move each gauge to the middle of its square, or of the nearest square with enough homes."""
    totals = Counter()
    for column, row, homes in zip(*square_of(cells[0], cells[1]), cells[2]):
        totals[column, row] += homes
    safe = np.array([spot for spot, homes in totals.items() if homes >= FEWEST])
    is_safe = {tuple(spot) for spot in safe.tolist()}
    centers = (safe + 0.5) * SIZE
    moved = np.empty((len(x), 2))
    sent_on = 0
    for i, spot in enumerate(zip(*(v.tolist() for v in square_of(x, y)))):
        if spot in is_safe:
            moved[i] = (np.array(spot) + 0.5) * SIZE
        else:
            moved[i] = centers[np.hypot(centers[:, 0] - x[i], centers[:, 1] - y[i]).argmin()]
            sent_on += 1
    return moved[:, 0], moved[:, 1], sent_on


def main():
    x, y, homes = read_squares()
    lon, lat = from_grid(x, y)
    gauges = read_gauges()
    names = np.array(list(gauges))
    spots = np.array(list(gauges.values())).T
    gx, gy = to_grid(*spots)
    print("Reading the Census grid. This takes about half a minute.")
    mx, my, sent_on = blur(gx, gy, homes_near(gx, gy))
    moves = np.hypot(mx - gx, my - gy) / MILE
    print(f"  {len(names):,} gauges blurred. {sent_on} went to a neighboring square, because their own has under {FEWEST} homes")
    print(f"  Typical move {np.median(moves):.1f} miles, longest {moves.max():.1f}")

    exact = nearest(lon, lat, *spots) / MILE
    shown = nearest(lon, lat, *from_grid(mx, my)) / MILE
    lived_in = homes > 0
    row, col = ((TOP - y) // 1000).astype(int), ((x - LEFT) // 1000).astype(int)

    # Moved gauges close enough to matter for the state, once each.
    close = nearest(*from_grid(mx, my), lon[lived_in], lat[lived_in]) / MILE < 30
    dots = sorted({(round(float(a), 3), round(float(b), 3)) for a, b in zip(*from_grid(mx[close], my[close]))})

    header = {
        "cells": int(lived_in.sum()), "homes": int(homes.sum()), "left": LEFT, "top": TOP,
        "gauges": int(np.char.startswith(names, "NC-").sum()), "middle": round(float(middle(exact, homes)), 1),
        "beyond": [int(homes[exact > miles].sum()) for miles in range(21)], "dots": dots}
    text = json.dumps(header, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 2)
    lists = [row[lived_in], col[lived_in], homes[lived_in], np.rint(shown[lived_in] * 10)]
    body = len(text).to_bytes(4, "little") + text + b"".join(v.astype("<u2").tobytes() for v in lists)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(gzip.compress(body, 9, mtime=0))
    print(f"Saved docs/data/nc.bin.gz: {header['cells']:,} squares, {OUT.stat().st_size / 1e3:,.0f} KB")


if __name__ == "__main__":
    main()
