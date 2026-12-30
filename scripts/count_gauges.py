"""Count the CoCoRaHS gauges that reported in North Carolina's mountains during Helene.

Usage: uv run --no-project python scripts/count_gauges.py

A missing report is counted as missing, never as zero rain.
"""
import csv
from collections import Counter, defaultdict
from pathlib import Path

RAW = Path(__file__).parent.parent / "data/raw"
DAYS = ["2024-09-25", "2024-09-26", "2024-09-27", "2024-09-28"]
# The middle of a station number is its county: NC-BC-1 is in Buncombe.
MOUNTAINS = {
    "AG": "Alleghany", "AS": "Ashe", "AV": "Avery", "BC": "Buncombe", "BK": "Burke",
    "CD": "Caldwell", "CK": "Cherokee", "CY": "Clay", "GH": "Graham", "HN": "Henderson",
    "HW": "Haywood", "JC": "Jackson", "MC": "Macon", "MD": "McDowell", "ML": "Mitchell",
    "MS": "Madison", "PK": "Polk", "RT": "Rutherford", "SW": "Swain", "TR": "Transylvania",
    "WL": "Wilkes", "WT": "Watauga", "YN": "Yancey"}


def read(name):
    with open(RAW / name, encoding="utf-8-sig", errors="replace", newline="") as file:
        return list(csv.DictReader(file, skipinitialspace=True))


def rain(text):
    """Inches as a number. A trace counts as 0. Anything that isn't an amount is missing."""
    text = (text or "").strip()
    if text.upper() == "T":
        return 0.0
    try:
        amount = float(text)
    except ValueError:
        return None
    return amount if amount >= 0 else None


def county(station):
    return station.split("-")[1]


def main():
    gauges = defaultdict(dict)
    for row in read("helene_daily.csv"):
        amount = rain(row["TotalPrecipAmt"])  # lines left over from long notes have none
        day = row["ObservationDate"].strip()
        if amount is not None and day in DAYS:
            gauges[row["StationNumber"].strip()][day] = amount
    if not gauges:
        raise SystemExit("No usable reports found. Run download_reports.py again.")

    mountain = {s: r for s, r in gauges.items() if county(s) in MOUNTAINS}
    full = {s: sum(r.values()) for s, r in mountain.items() if len(r) == len(DAYS)}
    print(f"North Carolina gauges with at least one report: {len(gauges):,}")
    print(f"Mountain gauges with at least one report: {len(mountain):,}")
    print(f"Mountain gauges with all four days: {len(full):,}")
    print(f"Mountain gauges missing a day or more: {len(mountain) - len(full):,}")

    print("\nMountain gauges reporting each morning")
    for day in DAYS:
        print(f"  {day}: {sum(day in r for r in mountain.values()):,}")

    some, every = Counter(map(county, mountain)), Counter(map(county, full))
    print("\nCounty          Any  All four")
    for code, name in sorted(MOUNTAINS.items(), key=lambda item: item[1]):
        print(f"{name:<14}{some[code]:>5}{every[code]:>10}")

    # A multi-day total helps only if its days overlap the storm and it has an amount.
    late = {row["StationNumber"].strip() for row in read("helene_multiday.csv")
            if rain(row["TotalPrecipAmt"]) is not None
            and row["StartDate"].strip() <= DAYS[-1] and row["EndDateTime"].strip()[:10] >= DAYS[0]}
    late = {s for s in late if county(s) in MOUNTAINS and s not in full}
    print(f"\nMountain gauges without all four days that sent a total covering some of them: {len(late):,}")
    if full:
        print(f"Highest four-day total: {max(full.values()):.2f} inches")


if __name__ == "__main__":
    main()
