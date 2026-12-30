# Decisions

Entries marked **open** are starting values Claude picked. They stay open until Eric confirms or changes them.

| Choice | Now | Why | What else it could be |
|---|---|---|---|
| Storm | Helene, reports from September 25-28, 2024 (Eric's plan) | 212 mountain gauges reported and 129 reported all four days, far more than the 20 a visitor picks | Another storm, if there had been too few |
| What counts as "the mountains" | 23 western counties, listed in `count_gauges.py` (open) | Simple to explain, and a gauge's number already names its county | A line based on elevation, or the counties in the Helene disaster declaration |
| Where the reports come from | CoCoRaHS's own export (open) | It's the source, and it has 42 more reports than NOAA's copy | NOAA's GHCN-Daily, which matches on every report the two share |
| Missing days | Kept as missing, never zero (Eric's rule) | Many gauges went quiet when the storm hit | None |
| Trace amounts ("T") | Counted as 0 in totals (open) | Too little to measure | A tiny amount such as 0.005 inches |
| Published locations | Blurred to 2 km squares (**Eric chose this, December 30, 2026**) | See the table below | 1 km or 5 km squares |
| Which gauges are "official" | 49 in the mountains: 4 airport and climate stations plus 45 National Weather Service cooperative stations (**Eric chose this, December 30, 2026**) | They are the government's own networks. The page should say that volunteers read many of the cooperative gauges too | The 4 alone, all around Asheville |

## Stage one: Nobody's measuring here

| Choice | Now | Why | What else it could be |
|---|---|---|---|
| Which gauges count | Active ones: at least one daily amount in November 2026 (open) | The same month as the Census address counts. A gauge nobody reads isn't measuring | Any gauge ever registered, or only gauges that report most days |
| Gauges across the border | Counted, from Virginia, Tennessee, Georgia and South Carolina (open) | The nearest gauge to a home near the border may be across it | North Carolina gauges only: 786,693 homes past 5 miles instead of 777,768 |
| Squares on the border | Every square that touches North Carolina, with all its homes (open) | The grid doesn't split a square's homes by state. These hold 0.6% of the homes | Leave them out |
| Distance | Straight line, from the middle of the square (open) | The grid doesn't say where in a square the homes are, so a distance can be off by up to 0.44 miles | None with this data |

How much to blur. Totals on the page come from the exact spots. Only the map uses the blurred ones.

| Square | North Carolina gauges in a square with fewer than 10 homes | Homes that change color |
|---|---|---|
| 1 km | 77 of 974 | 8% |
| 2 km (**used now**) | 11 | 17% |
| 5 km | 3 | 37% |

### Gauges with very few neighbors

A 2 km square with fewer than 10 homes could still give a volunteer away. Those gauges (66 of the 2,953 used, neighboring states included) move to the nearest square with at least 10 homes (10 is **open**). They look like every other gauge, so nobody can tell which ones they are. A typical gauge moves 0.5 miles and the longest move is 5.0.

## Checks

- Square positions match the pyproj library's.
- Distances for 1,500 random squares are within 0.05 miles of pyproj's, which uses the Earth's true shape.
- The map file holds no exact locations. Every gauge in it sits at the middle of a 2 km square, and its distances match those moved gauges.
- The page was tested in Chrome at desktop and phone sizes, without the background map, which couldn't be reached from the test machine.
