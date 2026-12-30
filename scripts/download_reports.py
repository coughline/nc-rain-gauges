"""Download the rain reports this project uses into data/raw. Files already there are skipped.

Usage: uv run --no-project python scripts/download_reports.py

The files hold volunteers' exact locations, so they stay in data/, which Git ignores.
"""
import csv
import urllib.parse
import urllib.request
from pathlib import Path

URL = "https://data.cocorahs.org/cocorahs/export/exportreports.aspx"
RAW = Path(__file__).parent.parent / "data/raw"
FILES = {
    "helene_daily.csv": ("Daily", "NC", "9/25/2024", "9/28/2024"),
    # A week longer, to catch people who emptied the gauge late.
    "helene_multiday.csv": ("MultiDay", "NC", "9/25/2024", "10/5/2024"),
}
# November 2026 is the month of the Census address counts. The neighboring states are here
# because the nearest gauge to a home near the border may be across it.
for state in ("NC", "VA", "TN", "GA", "SC"):
    FILES[f"november_2026_{state}.csv"] = ("Daily", state, "11/1/2026", "11/30/2026")


# The official gauges' reports, from NOAA. A week longer, for the same reason as above.
OFFICIAL = "https://www.ncei.noaa.gov/access/services/data/v1"


def official():
    name = "helene_official.csv"
    if (RAW / name).exists():
        print(f"{name}: already here")
        return
    with open(Path(__file__).parent / "official_stations.csv", encoding="utf-8", newline="") as file:
        stations = [row["station"] for row in csv.DictReader(file)]
    query = urllib.parse.urlencode({
        "dataset": "daily-summaries", "stations": ",".join(stations), "startDate": "2024-09-24",
        "endDate": "2024-10-05", "dataTypes": "PRCP,MDPR,DAPR", "format": "csv",
        "units": "standard", "includeStationLocation": "1"})
    with urllib.request.urlopen(f"{OFFICIAL}?{query}", timeout=180) as answer:
        body = answer.read()
    rows = list(csv.DictReader(body.decode("utf-8").splitlines()))
    if not rows or "STATION" not in rows[0]:
        raise SystemExit(f"{name}: the answer isn't a table of reports, so nothing was saved. "
                         "Wait a few minutes and run this again.")
    (RAW / name).write_bytes(body)
    print(f"{name}: {len(rows):,} days from {len({row['STATION'] for row in rows})} stations saved")


# County shapes from the Census Bureau, packed for the web by the us-atlas project.
COUNTIES = "https://registry.npmjs.org/us-atlas/-/us-atlas-3.0.1.tgz"


def counties():
    if (RAW / "us_atlas.tgz").exists():
        print("us_atlas.tgz: already here")
        return
    with urllib.request.urlopen(COUNTIES, timeout=180) as answer:
        (RAW / "us_atlas.tgz").write_bytes(answer.read())
    print("us_atlas.tgz: county shapes saved")


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, (kind, state, start, end) in FILES.items():
        if (RAW / name).exists():
            print(f"{name}: already here")
            continue
        query = urllib.parse.urlencode({
            "ReportType": kind, "dtf": 1, "Format": "CSV", "State": state,
            "ReportDateType": "reportdate", "StartDate": start, "EndDate": end,
            "TimesInGMT": "False", "responsefields": "all"})
        with urllib.request.urlopen(f"{URL}?{query}", timeout=180) as answer:
            body = answer.read()
        # Some volunteers' notes run over several lines, so count only lines with a station number.
        rows = [row for row in csv.DictReader(body.decode("utf-8-sig", "replace").splitlines(),
                                              skipinitialspace=True)
                if (row.get("StationNumber") or "").startswith(f"{state}-")]
        if not rows:
            raise SystemExit(f"{name}: the answer isn't a table of reports, so nothing was saved. "
                             "Wait a few minutes and run this again.")
        (RAW / name).write_bytes(body)
        print(f"{name}: {len(rows):,} reports saved")
    official()
    counties()


if __name__ == "__main__":
    main()
