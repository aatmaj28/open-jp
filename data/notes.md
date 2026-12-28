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
- **People, parked cars and boats** are simulated. The buildings, trees and streets around them are not.
- **Road repairs, utility covers, fallen leaves, tunnel interiors and pond ripples** are drawn. No record gives their places.

## Speed over the whole area

Milliseconds a frame while walking, at 1440×900, with the live layer running in a weekday rush hour, and with simulated people, boats, rain and snow. The budget is 16.7 ms (60 frames a second). Lower is better. "Vehicles" counts the buses and train cars drawn in that view on High. They come from feeds recorded in the morning rush hour of Monday, December 28, 2026.

| View | Vehicles | High | Medium | Low | M1 at Medium (estimate) | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|---:|
| High above Forest Hills, looking north | 90 | 8.7 | 8 | 7.4 | 18 | 17 |
| Jamaica Pond at dusk | 83 | 9 | 8.5 | 7.4 | 20 | 17 |
| Monument Square | 1 | 8.8 | 8.5 | 6.7 | 20 | 15 |
| Street of three deckers, Mission Hill | 54 | 11.5 | 11 | 8.2 | 25 | 19 |
| Mission Church | 24 | 12.5 | 11 | 7.4 | 25 | 17 |
| Downtown from the top of Mission Hill | 50 | 10.3 | 8.4 | 6.4 | 19 | 15 |
| Hyde Square in October | 79 | 11.2 | 9.6 | 6.4 | 22 | 15 |
| Above Forest Hills | 105 | 11.4 | 8.3 | 6.7 | 19 | 15 |
| Orange Line corridor | 51 | 11.1 | 9.3 | 6.4 | 21 | 15 |
| Arboretum in October | 101 | 15 | 12.4 | 8.2 | 29 | 19 |
| Centre Street, rain falling at night | 93 | 9.3 | 8.5 | 6 | 20 | 14 |
| Monument Square, snow falling | 1 | 9.8 | 8.5 | 6.3 | 20 | 14 |
| Following an Orange Line train | 84 | 11.5 | 12.2 | 6.5 | 28 | 15 |
| Sitting inside a bus | 2 | 10.3 | 9.3 | 2.8 | 21 | 6 |

**The High, Medium and Low columns were measured on an Apple M5, on mains power, at the end of phase 8. No M1 was tested. The last two columns are estimates** that assume an M1 is 2.3 times slower. On that basis 0 of the 12 fixed views are within budget on an M1 at Medium, and 7 of 12 at Low. The other five (the high view, the pond, the three deckers, Mission Church and the Arboretum) come out at 17 to 19 ms, which is 53 to 59 frames a second. In the quieter night recording of phase 6 it was 11 of 12. When frames come late the page lowers its own resolution first. That is why an M1 starts at Low. No phone has been tested either.

- On the M5, every view in the table is within budget at all three levels. "Sitting inside a bus" was a different bus at each level, so that row cannot be compared across.
- **Close-ups in the Arboretum on High:** the rhododendrons take 14.9 ms, Hemlock Hill 16.0 ms and the dogwoods 14.1 ms, all within budget. At Medium they take 12.2, 14.0 and 12.1 ms, at Low 8.2, 9.9 and 7.9 ms.
- **On battery the M5 is about 15% slower.** Measured that way on High, eleven of the twelve fixed views took 13.6 ms or less. The Arboretum in October took 18.1 ms before a last saving of up to 1 ms in thick woods, and the Hemlock Hill close-up 17.5 ms after it, so on battery both can miss the budget.
- Phase 8 costs no more than phase 7: both builds were measured one after the other on the same quiet machine, and the middle ratio over 39 views was 1.00.
- The page picks its first level from the name of the graphics chip, then adjusts it from the frames that reach the screen. On this M5 it starts at Medium and settles on High. Nine made-up devices, from an old laptop to an M5, all ended on the expected level in the test.
- **Movement:** walking and flying across 168 tile changes at Medium, with live vehicles moving, took 7,977 frames. The slowest was 16.8 ms, so loading causes no visible stutter.

## First visit

Measured with an empty cache through a server limited to the stated speed, background files included.

| Connection | First view | Street around you in full detail | Whole map |
|---|---|---|---|
| 50 Mbit/s | 0.8 s, 3.0 MB | 2.7 s, 9.8 MB | 5.4 s, 26.0 MB |
| 10 Mbit/s | 2.7 s, 3.0 MB | 8.4 s, 9.8 MB | 22.8 s, 27.8 MB |

The budget is a first view within 3 s and under 15 MB. The built site is 129 MB in 373 files, and its largest file is 1.2 MB.
