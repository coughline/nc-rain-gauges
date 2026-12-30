# Work log

## December 30, 2026

- Set up the folder and wrote the first two scripts.
- Counted the gauges in the 23 mountain counties for September 25-28, 2024: 212 sent at least one report and 129 sent all four. Enough to go ahead with Helene.
- Mountain reports fell from 201 on the morning of September 26 to 140 on September 28. Those gaps are missing reports, not dry days.
- Another 34 mountain gauges have a multi-day total that covers some of the missing days.
- Checked against NOAA's copy: all 2,961 statewide reports that it holds match CoCoRaHS exactly. CoCoRaHS has 42 more.
- Found that some volunteers' notes run over several lines in the download, so the scripts count only lines with a station number.

- Eric ran both scripts on the PC and got the same counts.
- Eric chose the official gauges for stage two: 4 airport and climate stations plus 45 cooperative stations.
- Measured stage one. Half of North Carolina's homes are within 2.2 miles of an active gauge. 777,768 homes (14.8%) are more than 5 miles from one, and 120,772 (2.3%) more than 10.

- Eric chose 2 km squares for blurring the gauges.
- Built the stage one web map in `docs`, in the same style as the Census grid page.

- Eric added the stage one map to Git and said to start stage two.
- Added up Helene totals for 145 volunteer and 49 official gauges. Tested ways to estimate rain between gauges and chose kriging.
- Built the Helene page, `docs/helene.html`. The official map would have shown 1 of the volunteers' 18 totals of 20 inches or more.

- Eric said to publish. Checked the files for exact locations and private details first, and took two volunteers' station numbers out of the notes and scripts. The doubtful zero is now caught by a rule instead. The Helene data file came out exactly the same.
- Wrote the portfolio page and its picture.

- Eric put the folder on GitHub, turned on GitHub Pages and merged the portfolio page. Everything is live.
- Checked the live maps with the real background map: roads, town names and state lines show, and the numbers match.
- Found one problem on the live Helene map: the official gauges were brown squares, not white. The background map has its own icon called "square", and it replaced ours. Renamed ours to fix it.

- Eric pushed the fix, and the squares are white on the live map.
- Eric chose a new look for both maps, layered paper like the portfolio homepage, and asked for shaded relief. Rebuilt both pages with it. The data and results didn't change.
