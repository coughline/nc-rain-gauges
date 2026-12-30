# Turn off the volunteers

What would we miss in a big storm without volunteer rain gauges?

A map project about Hurricane Helene in western North Carolina, September 2024. It's in progress, and nothing is published yet.

1. **Nobody's measuring here.** How far North Carolina homes are from the nearest CoCoRaHS gauge.
2. **Turn off the volunteers.** Start with the official gauges and pick 20 volunteer gauges to switch on. Then the full network appears and shows what they missed.

## Run it

Needs [uv](https://docs.astral.sh/uv/). In PowerShell, from this folder:

    uv run --no-project python scripts\download_reports.py
    uv run --no-project python scripts\count_gauges.py

- `download_reports.py` saves North Carolina's CoCoRaHS reports for September 25-28, 2024 in `data\raw`.
- `count_gauges.py` counts the gauges that reported in the 23 mountain counties.

## Rules for this project

- A missing report is not zero rain.
- Gauges are at people's homes. Exact locations stay in `data`, which Git ignores, and anything published is blurred.
- The rain map is Eric's own estimate, not a CoCoRaHS product, and the page says so.

## Data and credit

- Rain reports: [CoCoRaHS](https://www.cocorahs.org/), the Community Collaborative Rain, Hail and Snow Network, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

See DECISIONS.md for the choices and WORKLOG.md for what was done when.
