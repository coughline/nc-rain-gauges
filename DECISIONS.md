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

## Stage two: Turn off the volunteers

| Choice | Now | Why | What else it could be |
|---|---|---|---|
| Which gauges get a storm total | Only those whose reports cover all four mornings: 145 volunteer and 49 official (open) | A missing report is not zero rain | Estimate the missing days, which would mix guesses with measurements |
| Multi-day amounts | Used to fill missing days if they fit the gap, start no earlier than September 24 and end by October 3 (open) | Adds 17 volunteer gauges and 7 official ones. The extra days were nearly dry: about half an inch at a typical gauge | Leave those gauges out |
| A report of exactly 0.00 for the morning of September 26 | That gauge gets no total (open) | It rained at every other mountain gauge that reported that morning. One gauge, near Spruce Pine, is affected | Keep it |
| The highest total, near Connestee Falls | Kept, with a note on the page (open) | 32.61 inches, against 15 to 17 at the four nearest gauges. CoCoRaHS staff checked its September 26 reading with the volunteer | Leave it out |
| How rain is estimated between gauges | Ordinary kriging, with a 40 km reach (open) | The most accurate of the simple methods tested. See below | Inverse distance weighting |
| Height above sea level | Not used (open) | It improved the average miss by less than 0.1 inches in a test | Add it later |
| How a map is scored | Each volunteer gauge is hidden in turn and guessed from the rest (open) | Every map is scored on the same gauges, so the scores can be compared | Score only the gauges nobody switched on |
| The computer's 20 | Picked one at a time, each the most helpful, knowing every total (open) | Shows about the best 20 gauges could do | 20 spread out evenly, which did no better than random |
| The "4 automatic" view | Added at the end (open) | 45 of the 49 official gauges are cooperative stations, and volunteers read many of them | Drop it |

### Tests of the rain estimate

Average miss at the volunteer gauges, each hidden in turn, using exact spots and before the Spruce Pine gauge was left out:

| Method | Every gauge | Official gauges only |
|---|---|---|
| The same rain everywhere | 3.97 inches | 3.93 |
| Copy the nearest gauge | 2.07 | 2.33 |
| Inverse distance, power 2 | 2.18 | 2.33 |
| Inverse distance, power 4 | 1.74 | 2.05 |
| Kriging, 40 km reach (**used now**) | 1.68 | 2.03 |
| Kriging with height | 1.68 | 1.95 |

### What the page finds

| Map | Average miss | 20-inch totals shown, of 18 |
|---|---|---|
| 4 automatic stations | 4.19 inches | 0 |
| 49 official gauges | 1.99 | 1 |
| Plus 20 at random | 1.91 | |
| Plus the computer's 20 | 1.55 | 3 |
| Every gauge | 1.66 | 5 |

The official gauges get the broad pattern right. What they miss is how extreme it got between them.

## The look

| Choice | Now | Why | What else it could be |
|---|---|---|---|
| Style | Layered paper, from Eric's Terrain style guide (**Eric chose this, December 30, 2026**) | Matches the portfolio homepage, and flat steps are easier to read than a blend | The first look: a dark map with a background map |
| Shaded relief | On both maps, inside the edge only (**Eric asked for it, December 30, 2026**) | Shows the mountains and helps visitors pick gauges. The style guide says no textures inside a map, so this is an exception | Flat paper |
| Rain colors | Eight steps. Rust starts at 20 inches and snow at 25 (open) | 20 inches is the total the page is about | Other steps |
| Distance colors | Eight steps from under 1 mile to 15 or more. Squares inside the slider's distance turn teal (open) | Same color order as every other map on the site | Other steps |
| Background map | None. Town names are written in (open) | Keeps the map one clear shape on open water | Roads and more towns |

## Known limits

- Automatic stations report whole calendar days. Most other gauges are read around 7 a.m., so the windows differ by some hours.
- Asheville Airport lost its connection on September 27, so its total may be too low.
- Gauges in Tennessee, Virginia, Georgia and South Carolina aren't used, so the map is weakest along the state line.
- The state's ECONet and other automatic stations aren't included.
- Volunteers' totals are public on cocorahs.org. The blur keeps this page from pointing at homes, but it can't hide what is already published there.

## Checks

- Square positions match the pyproj library's.
- Distances for 1,500 random squares are within 0.05 miles of pyproj's, which uses the Earth's true shape.
- The map file holds no exact locations. Every gauge in it sits at the middle of a 2 km square, and its distances match those moved gauges.
- Both pages were tested in Chrome at four sizes, from phone to large desktop, with the shaded relief.
- The page's rain sums match the Python ones, and hiding a gauge gives the same answer as leaving it out (`check_rain.mjs`).
