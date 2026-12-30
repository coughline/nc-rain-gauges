# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "matplotlib"]
# ///
"""Measure how far North Carolina homes are from the nearest active CoCoRaHS gauge.

Usage: uv run scripts/measure_distance.py

Reads the Census grid from the move-the-disaster folder next door. Active means the gauge
sent at least one daily amount in November 2026. Saves a picture, data/distance_preview.png.
"""
import csv
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import BoundaryNorm, ListedColormap

HERE = Path(__file__).parent.parent
RAW = HERE / "data/raw"
GRID = HERE.parent / "move-the-disaster/data/raw/CONUS_Grid_ACLF_112026.txt"
STATES = ("NC", "VA", "TN", "GA", "SC")
MILE = 1609.344
BANDS = [0, 1, 2, 5, 10, 100]  # miles

# The grid's projection: Albers equal-area with the Census Bureau's settings (Snyder 1987, p. 101).
A, F = 6378137.0, 1 / 298.257222101
E2 = F * (2 - F)
E = np.sqrt(E2)


def q(s):
    return (1 - E2) * (s / (1 - E2 * s * s) - np.log((1 - E * s) / (1 + E * s)) / (2 * E))


def m2(s):
    return (1 - s * s) / (1 - E2 * s * s)


S1, S2, S0 = (np.sin(np.radians(d)) for d in (29.5, 45.5, 23))
N = (m2(S1) - m2(S2)) / (q(S2) - q(S1))
C = m2(S1) + N * q(S1)
RHO0 = A * np.sqrt(C - N * q(S0)) / N


def to_grid(lon, lat):
    rho = A * np.sqrt(C - N * q(np.sin(np.radians(lat)))) / N
    theta = N * np.radians(lon + 96)
    return rho * np.sin(theta), RHO0 - rho * np.cos(theta)


def from_grid(x, y):
    rho, theta = np.hypot(x, RHO0 - y), np.arctan2(x, RHO0 - y)
    b = np.arcsin((C - (rho * N / A) ** 2) / N / q(1.0))
    lat = (b + (E2 / 3 + 31 * E2**2 / 180 + 517 * E2**3 / 5040) * np.sin(2 * b)
           + (23 * E2**2 / 360 + 251 * E2**3 / 3780) * np.sin(4 * b) + 761 * E2**3 / 45360 * np.sin(6 * b))
    return np.degrees(theta / N) - 96, np.degrees(lat)


def read_squares():
    """Every square that touches North Carolina: center x, center y and homes."""
    squares = []
    with open(GRID, encoding="utf-8") as file:
        next(file)
        for line in file:
            grid_id, homes, _, states = line.split("|", 4)[:4]
            if "NC" in states.split("-"):
                row, col = int(grid_id[3:7]), int(grid_id[8:12])
                squares.append((-2381000 + col * 1000 - 500, 3178000 - row * 1000 + 500, int(homes)))
    return np.array(squares, dtype=float).T


def read_gauges():
    """Where each active gauge is, as longitude and latitude."""
    spots = {}
    for state in STATES:
        with open(RAW / f"november_2026_{state}.csv", encoding="utf-8-sig", errors="replace", newline="") as file:
            for row in csv.DictReader(file, skipinitialspace=True):
                amount = (row["TotalPrecipAmt"] or "").strip()
                if (row["StationNumber"] or "").startswith(f"{state}-") and amount not in ("", "NA"):
                    spots[row["StationNumber"].strip()] = float(row["Longitude"]), float(row["Latitude"])
    return spots


def nearest(lon, lat, gauge_lon, gauge_lat):
    """Meters over the ground from each square's center to its nearest gauge."""
    def unit(lon, lat):
        lon, lat = np.radians(lon), np.radians(lat)
        return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], axis=1)
    squares, gauges = unit(lon, lat), unit(gauge_lon, gauge_lat)
    best = np.concatenate([(part @ gauges.T).max(axis=1) for part in np.array_split(squares, 50)])
    return 6371008.8 * np.arccos(np.clip(best, -1, 1))



def middle(miles, homes):
    order = np.argsort(miles)
    return miles[order][np.searchsorted(homes[order].cumsum(), homes.sum() / 2)]


def main():
    x, y, homes = read_squares()
    lon, lat = from_grid(x, y)
    gauges = read_gauges()
    in_nc = sum(name.startswith("NC-") for name in gauges)
    spots = np.array(list(gauges.values())).T
    miles = nearest(lon, lat, *spots) / MILE

    print(f"Squares touching North Carolina: {len(homes):,}, with {homes.sum():,.0f} homes")
    print(f"Active gauges: {in_nc:,} in North Carolina, {len(gauges) - in_nc:,} in the four neighbors")
    print(f"The middle home is {middle(miles, homes):.1f} miles from a gauge")
    for limit in (1, 2, 5, 10):
        far = homes[miles > limit].sum()
        print(f"  Farther than {limit:>2} miles: {far:>9,.0f} homes ({far / homes.sum():.1%})")
    lived_in = homes > 0
    print(f"The farthest square with a home is {miles[lived_in].max():.1f} miles from a gauge")

    # Blurring: move every gauge to the center of a bigger square before anything is published.
    print("\nIf gauges are blurred to a square this wide")
    gauge_x, gauge_y = to_grid(*spots)
    for size in (1000, 2000, 5000):
        blurred = from_grid((np.floor(gauge_x / size) + 0.5) * size, (np.floor(gauge_y / size) + 0.5) * size)
        moved = nearest(lon, lat, *blurred) / MILE
        band = np.digitize(miles, BANDS[1:-1]) != np.digitize(moved, BANDS[1:-1])
        print(f"  {size // 1000} km: the middle home reads {middle(moved, homes):.1f} miles, "
              f"{homes[moved > 5].sum() / homes.sum():.1%} are past 5 miles, "
              f"{homes[band].sum() / homes.sum():.0%} of homes change color")
        if size == 2000:
            shown = moved

    figure, axis = plt.subplots(figsize=(13, 5.6))
    colors = ListedColormap(["#d5e8e0", "#9dc9bf", "#e9c46a", "#dd7c3f", "#8e2f2a"])
    dots = axis.scatter(x[lived_in], y[lived_in], c=shown[lived_in], s=0.5, marker="s", linewidths=0,
                        cmap=colors, norm=BoundaryNorm(BANDS, colors.N))
    axis.set_aspect("equal")
    axis.axis("off")
    axis.set_title("Miles from the nearest active CoCoRaHS gauge, squares with homes only\n"
                   "Gauges blurred to 2 km squares. Reports: CoCoRaHS, CC BY 4.0. Homes: U.S. Census Bureau.",
                   fontsize=11, loc="left")
    bar = figure.colorbar(dots, ax=axis, shrink=0.6, ticks=BANDS[:-1])
    bar.ax.set_yticklabels(["0", "1", "2", "5", "10+"])
    figure.savefig(HERE / "data/distance_preview.png", dpi=150, bbox_inches="tight")
    print("\nSaved data/distance_preview.png")


if __name__ == "__main__":
    main()
