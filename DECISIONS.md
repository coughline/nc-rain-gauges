# Decisions

Entries marked **open** are starting values Claude picked. They stay open until Eric confirms or changes them.

| Choice | Now | Why | What else it could be |
|---|---|---|---|
| Storm | Helene, reports from September 25-28, 2024 (Eric's plan) | 212 mountain gauges reported and 129 reported all four days, far more than the 20 a visitor picks | Another storm, if there had been too few |
| What counts as "the mountains" | 23 western counties, listed in `count_gauges.py` (open) | Simple to explain, and a gauge's number already names its county | A line based on elevation, or the counties in the Helene disaster declaration |
| Where the reports come from | CoCoRaHS's own export (open) | It's the source, and it has 42 more reports than NOAA's copy | NOAA's GHCN-Daily, which matches on every report the two share |
| Missing days | Kept as missing, never zero (Eric's rule) | Many gauges went quiet when the storm hit | None |
| Trace amounts ("T") | Counted as 0 in totals (open) | Too little to measure | A tiny amount such as 0.005 inches |
| Published locations | Blurred (Eric's rule). How much is still to be decided | Gauges are at people's homes | |
| Which gauges are "official" | Not decided | See below | |

## Still to decide: which gauges are official?

In NOAA's copy of the data, the mountains have 4 airport and climate-network stations, all around Asheville, and 45 National Weather Service cooperative stations. Many cooperative stations are read by volunteers too. Counting them as official makes the starting map much better, so this choice changes the story. State ECONet and other automatic stations aren't in either number.
