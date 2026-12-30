"""Download North Carolina's CoCoRaHS reports for Helene into data/raw.

Usage: uv run --no-project python scripts/download_reports.py

The files hold volunteers' exact locations, so they stay in data/, which Git ignores.
"""
import csv
import urllib.parse
import urllib.request
from pathlib import Path

URL = "https://data.cocorahs.org/cocorahs/export/exportreports.aspx"
RAW = Path(__file__).parent.parent / "data/raw"
# Multi-day reports run a week longer, to catch people who emptied the gauge late.
FILES = {
    "helene_daily.csv": ("Daily", "9/25/2024", "9/28/2024"),
    "helene_multiday.csv": ("MultiDay", "9/25/2024", "10/5/2024"),
}


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, (kind, start, end) in FILES.items():
        query = urllib.parse.urlencode({
            "ReportType": kind, "dtf": 1, "Format": "CSV", "State": "NC",
            "ReportDateType": "reportdate", "StartDate": start, "EndDate": end,
            "TimesInGMT": "False", "responsefields": "all"})
        with urllib.request.urlopen(f"{URL}?{query}", timeout=180) as answer:
            body = answer.read()
        # Some volunteers' notes run over several lines, so count only lines with a station number.
        rows = [row for row in csv.DictReader(body.decode("utf-8-sig", "replace").splitlines(),
                                              skipinitialspace=True)
                if (row.get("StationNumber") or "").startswith("NC-")]
        if not rows:
            raise SystemExit(f"{name}: the answer isn't a table of reports, so nothing was saved. "
                             "Wait a few minutes and run this again.")
        (RAW / name).write_bytes(body)
        print(f"{name}: {len(rows):,} reports saved")


if __name__ == "__main__":
    main()
