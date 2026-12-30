"""Four-day Helene totals for every gauge in the 23 mountain counties: reports of September 25-28, 2024.

Used by the other scripts. Run it alone for a summary: uv run --no-project python scripts/storm_totals.py

A gauge gets a total only if its reports cover all four mornings. Missing days can be filled by one
or more multi-day amounts, as long as they fit the gap, start no earlier than September 24 and end
by October 3. The days outside the storm were nearly dry: about half an inch in all at a typical gauge.
Anything else stays missing. It is never counted as zero.
"""
import csv
import re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

from count_gauges import MOUNTAINS, county, rain, read

DAYS = [date(2024, 9, d) for d in (25, 26, 27, 28)]
# Every other mountain gauge had rain in its report for the morning of September 26, so exactly 0.00
# can't be right. One gauge reported that, and it gets no total.
WET_DAY = date(2024, 9, 26)
EARLIEST, LATEST = date(2024, 9, 24), date(2024, 10, 3)


def total(daily, longer):
    """Add up a gauge's storm, or return None if a day can't be accounted for."""
    missing = {day for day in DAYS if day not in daily}
    amount = sum(daily[day] for day in DAYS if day in daily)
    for start, end, inches in sorted(longer):
        covered = {day for day in DAYS if start <= day <= end}
        if covered and covered <= missing and start >= EARLIEST and end <= LATEST:
            missing -= covered
            amount += inches
    return None if missing else round(amount, 2)


def volunteers():
    """{station: (longitude, latitude, total or None)} for CoCoRaHS gauges."""
    daily, longer, spots = defaultdict(dict), defaultdict(list), {}
    for row in read("helene_daily.csv"):
        station, amount = (row["StationNumber"] or "").strip(), rain(row["TotalPrecipAmt"])
        if amount is not None and county(station) in MOUNTAINS:
            daily[station][date.fromisoformat(row["ObservationDate"].strip())] = amount
            spots[station] = float(row["Longitude"]), float(row["Latitude"])
    for row in read("helene_multiday.csv"):
        station, amount = (row["StationNumber"] or "").strip(), rain(row["TotalPrecipAmt"])
        if amount is not None and county(station) in MOUNTAINS:
            start = date.fromisoformat(row["StartDate"].strip())
            end = date.fromisoformat(row["EndDateTime"].strip()[:10])
            if start <= DAYS[-1] and end >= DAYS[0]:
                longer[station].append((start, end, amount))
                spots[station] = float(row["Longitude"]), float(row["Latitude"])
    return {s: (*spots[s], None if daily[s].get(WET_DAY) == 0 else total(daily[s], longer[s])) for s in sorted(spots)}


def places():
    """The town each volunteer gauge is named for, without the distance and direction."""
    names = {}
    for file in ("helene_daily.csv", "helene_multiday.csv"):
        for row in read(file):
            if (row["StationNumber"] or "").startswith("NC-"):
                names[row["StationNumber"].strip()] = re.sub(r"\s+\d+(\.\d+)?\s+[NSEW]{1,3}$", "", row["StationName"].strip())
    return names


def official():
    """The same for the airport, climate and National Weather Service cooperative stations."""
    daily, longer, spots = defaultdict(dict), defaultdict(list), {}
    with open(Path(__file__).parent.parent / "data/raw/helene_official.csv", encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            station, day = row["STATION"], date.fromisoformat(row["DATE"])
            spots[station] = float(row["LONGITUDE"]), float(row["LATITUDE"])
            if row["PRCP"].strip():
                daily[station][day] = float(row["PRCP"])
            if row["MDPR"].strip() and row["DAPR"].strip():
                longer[station].append((day - timedelta(days=int(float(row["DAPR"])) - 1), day, float(row["MDPR"])))
    return {s: (*spots[s], total(daily[s], longer[s])) for s in sorted(spots)}


def main():
    for name, gauges in (("Official", official()), ("Volunteer", volunteers())):
        totals = sorted(t for _, _, t in gauges.values() if t is not None)
        print(f"{name} gauges: {len(gauges)} reported something, {len(totals)} have a full storm total")
        print(f"  Middle total {totals[len(totals) // 2]:.1f} inches, highest {totals[-1]:.1f}")


if __name__ == "__main__":
    main()
