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
- **Rain and falling snow** can only be seen in live view, when they are really there. **Snow on the ground** is also drawn in winter outside live view, from mid December to early March. That is a picture of the season, not a record of the day, and the page says so. It can be switched off under Time.
- **Light at night:** the City's lamps stand where they are on record, 9,853 of them. No lamp was added. Of the 104 km of paths, about 36 km have a mapped lamp close enough to light them. The rest is lit by the moon, which stands where it really was and is as full as it was, and by a glow of the sky whose strength is an artistic choice.
- **Buildings newer than the survey:** 25 have a recorded year after 2021, when the laser survey was flown. Their shape can be that of the building before, or of a building site.
- **People, parked cars and boats** are simulated. The buildings, trees and streets around them are not.
- **Road repairs, utility covers, fallen leaves, tunnel interiors and pond ripples** are drawn. No record gives their places.

## Speed over the whole area

Milliseconds a frame while walking, at 1440×900, with the live layer running in a weekday rush hour, and with simulated people, boats, rain and snow. The budget is 16.7 ms (60 frames a second). Lower is better. "Vehicles" counts the buses and train cars drawn in that view on High. They come from feeds recorded in the morning rush hour of Monday, December 28, 2026.

| View | Vehicles | High | Medium | Low | M1 at Medium (estimate) | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|---:|
| High above Forest Hills, looking north | 90 | 9 | 8.6 | 7 | 20 | 16 |
| Jamaica Pond at dusk | 83 | 9.2 | 9.2 | 7.5 | 21 | 17 |
| Monument Square | 1 | 9.1 | 9 | 6.6 | 21 | 15 |
| Street of three deckers, Mission Hill | 54 | 12.1 | 11.6 | 8.5 | 27 | 20 |
| Mission Church | 23 | 13 | 11.6 | 7.7 | 27 | 18 |
| Downtown from the top of Mission Hill | 50 | 10.8 | 8.9 | 6.6 | 20 | 15 |
| Hyde Square in October | 79 | 11.9 | 10.2 | 6.6 | 23 | 15 |
| Above Forest Hills | 105 | 11.6 | 8.8 | 7 | 20 | 16 |
| Orange Line corridor | 51 | 11.6 | 10.4 | 6.7 | 24 | 15 |
| Arboretum in October | 101 | 15.8 | 13.5 | 8.7 | 31 | 20 |
| Centre Street, rain falling at night | 93 | 9.8 | 8.9 | 7.7 | 20 | 18 |
| Monument Square, snow falling | 1 | 10.5 | 9 | 6.5 | 21 | 15 |
| Following an Orange Line train | 85 | 12.7 | 12 | 6.7 | 28 | 15 |
| Sitting inside a bus | 2 | 11.6 | 8 | 2.8 | 18 | 6 |

**The High, Medium and Low columns were measured on an Apple M5, on mains power, after the snow and night changes of phase 9. No M1 was tested. The last two columns are estimates** that assume an M1 is 2.3 times slower. On that basis 0 of the 12 fixed views are within budget on an M1 at Medium, and 7 of 12 at Low. The other five (the pond, the three deckers, Mission Church, the Arboretum and rain at night) come out at 17 to 20 ms, which is 50 to 58 frames a second. When frames come late the page lowers its own resolution first. That is why an M1 starts at Low. No phone has been tested either.

On the M5, every view in the table above is within budget at all three levels. "Sitting inside a bus" was a different bus at each level, so that row cannot be compared across.

The same measurement for snow, moonlight and the thickest woods:

| View | High | Medium | Low |
|---|---:|---:|---:|
| Arboretum in snow | 17.8 | 15.4 | 10.4 |
| Three deckers in snow | 11.8 | 11.5 | 8.5 |
| Jamaica Pond in snow | 6.3 | 5.3 | 4 |
| Arboretum under the moon | 16.9 | 14.4 | 9.5 |
| Three deckers under the moon | 12.7 | 11.7 | 8.9 |
| Hyde Square under the moon | 11.1 | 9.8 | 6.7 |
| Jamaica Pond under the moon | 9.3 | 8.7 | 7.7 |
| Close-up: rhododendrons | 15.7 | 13.3 | 8.8 |
| Close-up: Hemlock Hill | 16.6 | 15.1 | 10.9 |
| Close-up: dogwoods | 15.1 | 13 | 8.3 |

- **Two views miss the budget on High:** the Arboretum in snow (17.8 ms, about 56 frames a second) and under the moon (16.9 ms). Both are within it at Medium. The Arboretum in snow was over it before too, but had never been measured. The page lowers its resolution by itself in such places.
- **A warm computer is slower.** After half an hour of tests the same views took 10 to 20% longer. Measured one after the other on the same warm machine, this build and that of phase 8 were within a few percent of each other by day, in snow outside the woods and in rain at night. A clear moonlit night costs about 3 ms more than the old dark night, because the moon now casts shadows.
- **On battery the M5 is about 15% slower** (measured in phase 8).
- The page picks its first level from the name of the graphics chip, then adjusts it from the frames that reach the screen. On this M5 it starts at Medium and settles on High. Nine made-up devices, from an old laptop to an M5, all ended on the expected level in the test.
- **Movement:** walking and flying across 168 tile changes at Medium, with live vehicles moving, took 7,977 frames. The slowest was 16.8 ms, so loading causes no visible stutter.

## First visit

Measured with an empty cache through a server limited to the stated speed, background files included.

| Connection | First view | Street around you in full detail | Whole map |
|---|---|---|---|
| 50 Mbit/s | 0.8 s, 3.0 MB | 2.7 s, 9.8 MB | 5.5 s, 26.0 MB |
| 10 Mbit/s | 2.7 s, 3.1 MB | 8.4 s, 9.8 MB | 22.9 s, 27.8 MB |

The budget is a first view within 3 s and under 15 MB. The built site is 129 MB in 375 files, and its largest file is 1.2 MB.
