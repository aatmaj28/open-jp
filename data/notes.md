## What did not work as described, and what was used instead

| Problem | What was done |
|---|---|
| The suggested 3D model link (`Bos3d_ModelCollection_OBJ/BOS_F_7_ModelCollection_OBJ.zip`) returns 404, and bostonplans.org timed out (HTTP 522) | The current links were read from the City's own 3D Data Download web map: `Bos3d_BldgModels_20251204_OBJ/{tile}_BldgModels_OBJ.zip`. All 19 tiles downloaded, so nothing needs to be fetched by hand |
| mass.gov pages refuse automated requests (HTTP 403) | State building outlines came from the MassGIS feature service. Terrain came from the USGS 1 m bare earth model of the same 2021 lidar project, which was the planned fallback |
| The USGS file server limited lidar downloads (HTTP 429) | The same survey was read from the USGS public point cloud bucket on AWS, only for the study area |
| `Boston_2025_Sidewalk_Areas` has only 4 rows here | Not used. Sidewalks come from the City ground plan |
| 2024 tree canopy layers are statistics by census block, not trees | Not used. Private trees come from lidar vegetation points |

## Things to know about the data

- **Most City 3D models are plain extrusions.** Of the 32,299 current building models in the 19 tiles, 27,479 are level of detail 1: a 2011 footprint pushed up to one flat height. Real roof shapes are therefore rebuilt from the 2021 lidar.
- **The City dates its ground plan 2011, but it has been updated in places.** Curbs, sidewalks, driveways and road paint are precise. The rebuilt Casey Arborway at Forest Hills was compared by eye with the 2025 aerial photograph, and the new layout is present. Smaller street changes since the survey may be missing.
- **Owner names and mailing addresses were never saved.** They were left out of the parcel request and dropped in memory while the assessment file streamed in.
- **Shop names come from OpenStreetMap** and are only as current as its contributors.

## Known limits

- **Terrain:** the few test points that miss the 0.5 m limit are on banks or retaining walls where the ground changes by about 2 m or more within 4 m. The 1 m terrain model cannot follow those. The limit was not changed.
- **The roof overlap check is not independent.** The roofs were built inside the same City footprints they are compared with, so a result near 100% only shows that nothing was lost on the way. The roof height check and the lidar ground check do use separate measurements.
- **The station and bus stop check is not independent either.** Both sides come from the MBTA schedule file, so it only shows that nothing moved. A comparison with OpenStreetMap is listed beside it as a second opinion.
- **Gaps, chimneys and trim** are tested on every building by `tools/solid.mjs`. The phase 4 report said 67 buildings had their gaps hidden instead of corrected. A fresh count with nothing hidden found 71. In phase 5, 36 of them were properly corrected, including every landmark and everything on Centre Street, South Street, Hyde Square and Brigham Circle. The other 35 are ordinary houses elsewhere. They are still drawn from both sides, which hides the gap without correcting the shape under it, and all 35 are listed below. The test itself was tried on 25 buildings broken on purpose and caught 24 of them.
- **Beyond the map box** the world is simplified: buildings are plain blocks and trees are a texture. The Brookline side of Jamaica Pond and the Riverway has 5,144 plain buildings from MassGIS outlines with heights from the 2021 lidar, marked as lower detail. Other towns outside Boston are still mostly empty, because no height source was found for them.
- **Landmarks** are modelled from openly licensed photographs and the lidar survey. Sides that no photograph shows are estimated.
- **Garden and retaining walls:** 7,240 were rebuilt to follow the ground. 1,936 have a height read from the lidar. The rest stand half a metre above the higher side, which is an estimate.
- **The railway:** tracks, the Southwest Corridor cut, platforms and wire frames are built from records and laser points. Wires, ties and the third rail are drawn from photographs.
- **The live layer:**
  - Vehicles are shown 20 seconds late, so that they move between two reported places. A reported position can itself be off by several meters.
  - The feed does not give the length or the track of a commuter train, so both are estimated.
  - Arrivals and positions are the MBTA's own and can be wrong or missing. The card says when a position is old.
  - Weather is measured at Logan Airport, about 10 km away, so a local shower can be missed. Puddles and plowed lanes are a general pattern.
  - Ice on the ponds is an estimate. No source reports it.
  - It was tested with one night and one weekday rush hour, Monday, December 28, 2026. That day ran the regular weekday schedule, with the buses that serve schools left out.
- **Property records are only as good as the City's.** Many older years that end in 0 are estimates, and the card says so. 2,041 buildings have no recorded year and stay white on the colored map. A height read from the laser survey is given for every building, and the number of stories is estimated from it where the record has none, except for public and church buildings.
- **Addresses:** search knows 15,008 addresses. 99.5% stand on a building in the map. The rest lead to the lot.
- **Snow and rain** can only be seen in live view, when they are really there.

## Speed over the whole area

Milliseconds a frame while walking, at 1440×900, with the live layer running. The budget is 16.7 ms (60 frames a second). Lower is better. "Vehicles" counts the buses and train cars drawn in that view. They come from feeds recorded on the night of December 27, 2026.

| View | Vehicles | High | Medium | Low | M1 at Medium (estimate) | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|---:|
| High above Forest Hills, looking north | 34 | 8.1 | 7.2 | 6.1 | 17 | 14 |
| Jamaica Pond at dusk | 29 | 8.7 | 8 | 7 | 18 | 16 |
| Monument Square | 0 | 8.5 | 7.5 | 5.7 | 17 | 13 |
| Street of three deckers, Mission Hill | 15 | 11.2 | 9.8 | 7.1 | 23 | 16 |
| Mission Church | 8 | 11 | 9.3 | 5.9 | 21 | 14 |
| Downtown from the top of Mission Hill | 24 | 9.3 | 7.4 | 5.4 | 17 | 12 |
| Hyde Square in October | 32 | 10.6 | 8.8 | 5.5 | 20 | 13 |
| Above Forest Hills | 44 | 10 | 7.4 | 5.9 | 17 | 14 |
| Orange Line corridor | 9 | 10.1 | 8.3 | 5.5 | 19 | 13 |
| Arboretum in October | 40 | 15.5 | 11.9 | 7.3 | 27 | 17 |
| Centre Street, rain falling at night | 35 | 8.8 | 7.6 | 5.2 | 17 | 12 |
| Monument Square, snow falling | 0 | 9.6 | 8 | 5.3 | 18 | 12 |
| Following an Orange Line train | 37 | 11.3 | 8.8 | 5.4 | 20 | 12 |
| Sitting inside a bus | 25 | 8.5 | 7.1 | 4.6 | 16 | 11 |
| Garden under large trees (block view) | 0 | 10.3 | 8.5 | 5.1 | 20 | 12 |
| Above Centre Street (block view) | 0 | 12.8 | 10.8 | 6.4 | 25 | 15 |

**The High, Medium and Low columns were measured on an Apple M5, on mains power, at the end of phase 6. No M1 was tested. The last two columns are estimates** that assume an M1 is 2.3 times slower. On that basis 1 of the 12 fixed views is within budget on an M1 at Medium, and 11 of 12 at Low. The one that misses at Low is the Arboretum in October, at an estimated 16.8 ms. That is why an M1 starts at Low. No phone has been tested either.

- On the M5, every view in the table is within budget at all three levels. The live layer, falling rain and snow add at most 0.7 ms a frame compared with phase 5.
- At a weekday rush hour there are more vehicles than in this night recording. That has not been measured yet.
- The page picks its first level from the name of the graphics chip, then adjusts it from the frames that reach the screen. On this M5 it starts at Medium and settles on High. Nine made-up devices, from an old laptop to an M5, all ended on the expected level in the test.
- **Movement:** walking and flying across 168 tile changes at Medium, with live vehicles moving, took 7,977 frames. The slowest was 16.8 ms, so loading causes no visible stutter.

## First visit

Measured with an empty cache through a server limited to the stated speed, background files included.

| Connection | First view | Street around you in full detail | Whole map |
|---|---|---|---|
| 50 Mbit/s | 0.9 s, 3.9 MB | 3.0 s, 12.4 MB | 5.7 s, 28.2 MB |
| 10 Mbit/s (phase 4) | 3.1 s, 3.6 MB | 10.6 s, 12.7 MB | 21.8 s, 26.4 MB |

The budget is a first view within 3 s and under 15 MB. The built site is 132 MB, and its largest file is under 1.3 MB.
