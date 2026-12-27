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
- **The ground plan was surveyed in 2011.** Curbs, sidewalks, driveways and road paint are precise but some streets have changed since, most of all around the Casey Arborway at Forest Hills. OpenStreetMap is used to find and fix those.
- **Owner names and mailing addresses were never saved.** They were left out of the parcel request and dropped in memory while the assessment file streamed in.
- **Shop names come from OpenStreetMap** and are only as current as its contributors.

## Known limits of the block

- **Terrain:** 5 of the 400 test points miss the 0.5 m limit (3 in the whole area, 2 in the block). All five are on banks or retaining walls where the ground changes by about 2 m or more within 4 m. The 1 m terrain model cannot follow those. The limit was not changed.
- **Stations and bus stops:** only the 9 stops in the block can be tested so far. The full test needs the whole area.
- **Speed is over budget in the heaviest views.** At 1440×900 on an Apple M5: Centre Street 12.9 ms a frame, night 11.3 ms, aerial 30.6 ms, a garden view under large trees 29.1 ms. The target is 16.7 ms on an M1, which is slower than the M5. This is phase 4 work.
