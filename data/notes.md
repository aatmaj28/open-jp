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
- **Gaps, chimneys and trim** are tested on every building by `tools/solid.mjs`. On the block, the first version had 674 gaps, 382 badly seated chimneys and 38 loose pieces of trim, all corrected. Over the whole area the test then found 67 more buildings with a gap, most of them under 0.1 m². These were closed by drawing the surface from both sides, which hides the gap but does not correct the shape under it. The test itself was tried on 25 buildings broken on purpose and caught 24 of them.
- **Beyond the map box** the world is simplified: buildings are plain blocks, trees are a texture, and most buildings outside Boston are missing because no height source was found for them.
- **Mission Church, the boathouse and other landmarks** are still built by the general rules. The church towers have flat tops because their spires are not modelled yet.
- **The Orange Line corridor** has its walls and bridges but no tracks yet.

## Speed over the whole area

Milliseconds a frame while walking, at 1440×900. The budget is 16.7 ms (60 frames a second). Lower is better.

| View | High | Medium | Low | M1 at Medium (estimate) | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|
| High above Forest Hills, looking north | 9.7 | 6.8 | 4.8 | 16 | 11 |
| Jamaica Pond at dusk | 6.1 | 4.1 | 2.8 | 9 | 6 |
| Monument Square | 11.6 | 7.7 | 5.2 | 18 | 12 |
| Street of three deckers, Mission Hill | 14.2 | 9.8 | 6.5 | 23 | 15 |
| Mission Church | 13.3 | 9.5 | 5.4 | 22 | 12 |
| Downtown from the top of Mission Hill | 11.3 | 7.4 | 4.7 | 17 | 11 |
| Hyde Square in October | 12.8 | 8.5 | 5.1 | 20 | 12 |
| Above Forest Hills | 11.2 | 7.1 | 5.2 | 16 | 12 |
| Orange Line corridor | 14.7 | 9.3 | 5.5 | 21 | 13 |
| Arboretum in October | 25.8 | 12.6 | 6.8 | 29 | 16 |
| Centre Street, rainy night | 9.7 | 7 | 4.1 | 16 | 9 |
| Monument Square, snow | 12 | 8.2 | 4.7 | 19 | 11 |
| Garden under large trees (block view) | 15.4 | 9.8 | 5.9 | 23 | 14 |
| Above Centre Street (block view) | 14 | 9.5 | 5.8 | 22 | 13 |

**The first three columns were measured on an Apple M5, on battery. No M1 was tested. The last two columns are estimates** that assume an M1 is 2.3 times slower. On that basis the target of 60 frames a second on an M1 at Medium is met in only 4 of the 12 fixed views, and all 12 meet it at Low. No phone has been tested either.

- On the M5, every view is within budget at Medium and Low. At High, only the Arboretum in October is over.
- The page chooses its own level from the frames that reach the screen. On this M5 it settles on High. When it was made to draw about 7 times as many pixels, to stand in for a slower machine, it went to Low and held 55 to 60 frames a second.
- **Movement:** walking and flying across 168 tile changes at Medium took 7,977 frames. The slowest was 16.8 ms, so loading causes no visible stutter.

## First visit

Measured with an empty cache through a server limited to the stated speed, background files included.

| Connection | First view | Street around you in full detail | Whole map |
|---|---|---|---|
| 50 Mbit/s | 0.8 s, 3.7 MB | 2.8 s, 12.2 MB | 5.3 s, 26.4 MB |
| 10 Mbit/s | 3.1 s, 3.6 MB | 10.6 s, 12.7 MB | 21.8 s, 26.4 MB |

The budget is a first view within 3 s and under 15 MB. The built site is 125 MB, and its largest file is under 1.3 MB.
