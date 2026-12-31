# Turn off the rain gauge volunteers

What would we miss in a big storm without volunteer rain gauges?

**Live maps:** https://coughline.github.io/nc-rain-gauges/helene.html (Helene) and https://coughline.github.io/nc-rain-gauges/ (who's measuring?)

A map project about Hurricane Helene in western North Carolina, September 2024.

1. **Nobody's measuring here.** How far North Carolina homes are from the nearest CoCoRaHS gauge.
2. **Turn off the rain gauge volunteers.** Start with the official gauges and pick 20 volunteer gauges to switch on. Then the full network appears and shows what they missed.

## Run it

Needs [uv](https://docs.astral.sh/uv/). In PowerShell, from this folder:

    uv run --no-project python scripts\download_reports.py
    uv run --no-project python scripts\count_gauges.py
    uv run scripts\measure_distance.py
    uv run scripts\export_map.py
    uv run scripts\prepare_helene.py
    uv run --no-project python scripts\export_outline.py
    uv run --no-project python scripts\serve.py

Then open http://127.0.0.1:8768 to see the maps. The shaded relief needs the internet.

- `download_reports.py` saves the rain reports and county shapes in `data\raw`: Helene for North Carolina, and November 2026 for North Carolina and its neighbors.
- `count_gauges.py` counts the gauges that reported in the 23 mountain counties.
- `measure_distance.py` measures how far homes are from the nearest active gauge and saves a picture in `data`. It reads the Census grid from the `move-the-disaster` folder next door.
- `export_map.py` blurs the gauges and makes the web map's data file, `docs\data\nc.bin.gz`.
- `storm_totals.py` adds up each gauge's four-day Helene total. The other scripts use it.
- `prepare_helene.py` makes the Helene page's data file, `docs\data\helene.json`, and scores the maps.
- `export_outline.py` saves the state's outline, `docs\data\nc-outline.json`.
- `check_rain.mjs` checks that the page and Python agree: `node scripts\check_rain.mjs`. Needs Node.js.
- `serve.py` shows the web map on your own PC only.

## Rules for this project

- A missing report is not zero rain.
- Gauges are at people's homes. Exact locations stay in `data`, which Git ignores, and anything published is blurred.
- The rain map is Eric's own estimate, not a CoCoRaHS product, and the page says so.

## Data and credit

- Rain reports: [CoCoRaHS](https://www.cocorahs.org/), the Community Collaborative Rain, Hail and Snow Network, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Official rain gauges: NOAA Global Historical Climatology Network Daily.
- County lines: U.S. Census Bureau, through us-atlas (ISC). Shaded relief: Mapzen terrain tiles.
- Homes: U.S. Census Bureau Statistical Grid, address counts for November 2026. It counts addresses, not people.
- Map library: MapLibre GL JS (BSD-3-Clause). Font: Familjen Grotesk (SIL Open Font License).

See DECISIONS.md for the choices and WORKLOG.md for what was done when.
