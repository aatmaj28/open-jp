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
- **The railway:** tracks, the Southwest Corridor cut, platforms and wire frames are built from records and laser points. Wires, ties and the third rail are drawn from photographs. Two spots are not right: the tunnel mouth north of Green Street sits slightly over the Orange Line tracks, and the outermost track at the Forest Hills platforms dips under its gravel.
- **Two Arboretum close-ups are over budget at High:** the rhododendrons and Hemlock Hill, at about 18.6 ms against a budget of 16.7 ms.

## Speed over the whole area

Milliseconds a frame while walking, at 1440×900. The budget is 16.7 ms (60 frames a second). Lower is better.

| View | High | Medium | Low | M1 at Medium (estimate) | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|
| High above Forest Hills, looking north | 7.9 | 6.7 | 5.4 | 15 | 12 |
| Jamaica Pond at dusk | 8.5 | 8.1 | 6.9 | 19 | 16 |
| Monument Square | 8.3 | 7.1 | 5.4 | 16 | 12 |
| Street of three deckers, Mission Hill | 10.9 | 9.4 | 6.6 | 22 | 15 |
| Mission Church | 10.7 | 8.9 | 5.4 | 20 | 12 |
| Downtown from the top of Mission Hill | 9.1 | 7.2 | 4.9 | 17 | 11 |
| Hyde Square in October | 10.2 | 8.3 | 5.2 | 19 | 12 |
| Above Forest Hills | 9.6 | 7.1 | 5.5 | 16 | 13 |
| Orange Line corridor | 9.9 | 8.1 | 5.2 | 19 | 12 |
| Arboretum in October | 15.3 | 11.7 | 6.9 | 27 | 16 |
| Centre Street, rainy night | 8.5 | 7.2 | 5 | 17 | 12 |
| Monument Square, snow | 9.6 | 7.9 | 5 | 18 | 12 |
| Garden under large trees (block view) | 10.3 | 8.6 | 5.2 | 20 | 12 |
| Above Centre Street (block view) | 12.9 | 10.8 | 6.4 | 25 | 15 |

**The first three columns were measured on an Apple M5, on mains power, at the end of phase 5. No M1 was tested. The last two columns are estimates** that assume an M1 is 2.3 times slower. On that basis 5 of the 12 fixed views are within budget on an M1 at Medium, and 12 of 12 at Low. That is why an M1 starts at Low. No phone has been tested either.

- On the M5, every view in the table is within budget at all three levels. The Arboretum in October took 25.8 ms at High in phase 4.
- The page picks its first level from the name of the graphics chip, then adjusts it from the frames that reach the screen. On this M5 it starts at Medium and settles on High. Nine made-up devices, from an old laptop to an M5, all ended on a level that ran smoothly in the test.
- **Movement:** walking and flying across 168 tile changes at Medium took 7,977 frames. The slowest was 16.8 ms, so loading causes no visible stutter.

## First visit

Measured with an empty cache through a server limited to the stated speed, background files included.

| Connection | First view | Street around you in full detail | Whole map |
|---|---|---|---|
| 50 Mbit/s | 0.9 s, 3.8 MB | 3.0 s, 12.3 MB | 5.7 s, 28.1 MB |
| 10 Mbit/s (phase 4) | 3.1 s, 3.6 MB | 10.6 s, 12.7 MB | 21.8 s, 26.4 MB |

The budget is a first view within 3 s and under 15 MB. The built site is 132 MB, and its largest file is under 1.3 MB.
