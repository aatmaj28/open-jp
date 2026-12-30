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
- **Moving cars, cyclists, people, parked cars and boats** are simulated. The cars follow recorded streets, lanes, signals and stop signs, but no car stands for a real one. Two sources disagree about the direction of about 2% of the one way streets (see the checks below). The buildings, trees and streets around them are not.
- **Road repairs, utility covers, fallen leaves, tunnel interiors and pond ripples** are drawn. No record gives their places.

## Speed over the whole area

Milliseconds a frame while walking, in a window of 1440×900 points, with the live layer running in a weekday rush hour, and with simulated cars, people, boats, rain and snow. The budget is 16.7 ms (60 frames a second). Lower is better. "Vehicles" counts the buses and train cars drawn in that view on High. They come from feeds recorded in the morning rush hour of Monday, December 28, 2026.

| View | Vehicles | High | Medium | Low | M1 at Medium (estimate) | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|---:|
| High above Forest Hills, looking north | 90 | 16.5 | 8.4 | 7.4 | 19 | 17 |
| Jamaica Pond at dusk | 83 | 14.8 | 9 | 7.9 | 21 | 18 |
| Monument Square | 1 | 19.5 | 10.7 | 7.4 | 25 | 17 |
| Street of three deckers, Mission Hill | 56 | 24.2 | 12.1 | 9 | 28 | 21 |
| Mission Church | 25 | 25 | 12.4 | 8.4 | 29 | 19 |
| Downtown from the top of Mission Hill | 50 | 19.7 | 9 | 6.1 | 21 | 14 |
| Hyde Square in October | 80 | 24.7 | 10.8 | 7.7 | 25 | 18 |
| Above Forest Hills | 101 | 21.4 | 9.6 | 7.9 | 22 | 18 |
| Orange Line corridor | 52 | 22.3 | 10.6 | 7.6 | 24 | 17 |
| Arboretum in October | 105 | 35.4 | 13.3 | 9.3 | 31 | 21 |
| Centre Street, rain falling at night | 90 | 20.8 | 9.6 | 6.7 | 22 | 15 |
| Monument Square, snow falling | 2 | 18.6 | 8.8 | 7 | 20 | 16 |
| Following an Orange Line train | 90 | 23.9 | 10.9 | 8.4 | 25 | 19 |
| Sitting inside a bus | 51 | 31.5 | 10.9 | 6.2 | 25 | 14 |

**High was measured again on December 30, 2026, at the real sharpness of a Retina screen.** The earlier numbers for High, 9.6 to 16.8 ms, were wrong for such a screen: the test had opened its page as if on a screen with one pixel for each point. High draws up to 1.75 pixels for each point, here 2520×1575, which is three times as many. Medium and Low never draw more than one pixel for each point, so their numbers stand.

- **At full sharpness High is over the budget in 12 of the 14 views** on this M5: 14.8 to 35.4 ms, or 28 to 68 frames a second. This is what somebody gets who chooses High by hand on a Retina screen.
- **Automatic, which is what everybody gets who chooses nothing, stays at 60 frames a second** by drawing fewer pixels. See the table below.
- The new High numbers were taken on battery, where this M5 is about 15% slower than on mains power (measured in phase 8). Medium and Low were taken on mains power at the end of phase 11. All were taken in short runs with pauses, so that the computer stayed cool.

**No M1 was tested. The last two columns are estimates** that assume an M1 is 2.3 times slower than the M5. On that basis 0 of the 12 fixed views are within budget on an M1 at Medium, and 3 of 12 at Low. The other nine come out at 17 to 21 ms, which is 47 to 59 frames a second. Walking in third person comes out at 14 to 20 ms. When frames come late the page lowers its own resolution first. That is why an M1 starts at Low. No phone has been tested either.

"Sitting inside a bus" was a different bus at each level, so that row cannot be compared across.

### What Automatic does

The real page in a real window of 1470×836 points on the Retina screen of this M5, on battery, with nothing chosen. Each view was watched for 11 seconds, the first 4 of them while the picture still found its sharpness. The screen shows a new picture every 16.7 ms.

| Place | Pixels for each point | Average | Longest | Late pictures |
|---|---:|---:|---:|---:|
| High above Forest Hills | 1.5 | 16.7 | 17 | 0 of 660 |
| Jamaica Pond at dusk | 1.5 | 16.7 | 17 | 0 of 660 |
| Monument Square | 1.5 | 16.7 | 17 | 0 of 660 |
| Street of three deckers, Mission Hill | 1.5 | 16.8 | 33 | 3 of 657 |
| Mission Church | 1.02 | 17.1 | 50 | 15 of 644 |
| Downtown from the top of Mission Hill | 1.09 | 16.7 | 17 | 0 of 660 |
| Hyde Square in October | 1.16 | 16.7 | 17 | 0 of 660 |
| Above Forest Hills | 1.5 | 16.7 | 17 | 0 of 661 |
| Orange Line corridor | 1.41 | 16.8 | 33 | 5 of 655 |
| Arboretum in October | 1.12 | 16.8 | 33 | 6 of 654 |
| Centre Street, rain falling at night | 1.2 | 16.7 | 17 | 0 of 660 |
| Monument Square, snow falling | 1.37 | 16.7 | 33 | 1 of 660 |
| Following an Orange Line train | 1.11 | 16.9 | 33 | 10 of 651 |
| Sitting inside a bus | 1.19 | 16.7 | 17 | 0 of 660 |
| Walking, Centre Street | 1.5 | 16.7 | 33 | 2 of 659 |
| Walking, Mission Church | 1.23 | 17.0 | 33 | 11 of 650 |
| Walking, Hyde Square | 1.03 | 16.8 | 33 | 5 of 656 |
| Bike, Centre Street | 1.32 | 16.8 | 33 | 5 of 655 |
| Bike, Mission Church | 1.18 | 16.8 | 33 | 6 of 654 |
| Bike, Hyde Square | 1 | 16.8 | 33 | 4 of 656 |
| Drive, Centre Street | 1.18 | 16.8 | 34 | 7 of 653 |
| Drive, Mission Church | 1.19 | 16.8 | 33 | 7 of 652 |
| Drive, Hyde Square | 1.27 | 16.7 | 33 | 1 of 660 |
| Drone, Centre Street | 1.06 | 17.0 | 33 | 10 of 650 |
| Drone, Mission Church | 1.21 | 16.7 | 17 | 0 of 660 |
| Drone, Hyde Square | 1.39 | 16.7 | 17 | 0 of 661 |

Automatic stayed on High everywhere, with 1 to 1.5 pixels for each point. Of 17,000 pictures 98 came late, nearly all of them by one step of the screen, and the longest gap was 50 ms. It does not remove every late picture, but none of these is a freeze.

Pressing **Walk** in the moment the page has loaded holds one picture for about 0.15 s, before the camera sets off. Two thirds of that is the browser opening the sound device, which it only allows after the first press. It was 0.58 s until the walker's clothes were made ahead.

Walking and running in third person, with the character, the simulated traffic and the people of a rush hour (the pond: a Saturday afternoon) and everything moving:

| View | Cars and cyclists | People | High | Medium | Low | M1 at Low (estimate) |
|---|---:|---:|---:|---:|---:|---:|
| Centre Street, running | 13 | 71 | 23.8 | 11.5 | 8 | 18 |
| Monument Square, walking | 6 | 64 | 27.9 | 12.5 | 8.6 | 20 |
| Hyde Square in October, running | 15 | 45 | 28.8 | 11.5 | 8.4 | 19 |
| Jackson Square in the morning, walking | 27 | 68 | 19.1 | 9.2 | 6.3 | 14 |
| Mission Church, walking | 10 | 49 | 33.2 | 13.9 | 8.4 | 19 |
| Forest Hills, running | 16 | 190 | 24.7 | 11.4 | 8.4 | 19 |
| Jamaica Pond, running | 21 | 46 | 28 | 12.5 | 8.6 | 20 |
| Centre Street, wet October evening, walking | 7 | 32 | 31 | 11.2 | 8.4 | 19 |
| Monument Square in snow, walking | 7 | 26 | 30.9 | 11.6 | 8.2 | 19 |

The counts are those on High. Medium and Low have fewer. High is again at its full sharpness, measured on battery.

Riding, driving and flying on High at full sharpness, in milliseconds a frame:

| | Centre Street | Mission Church | Hyde Square |
|---|---:|---:|---:|
| Bike | 24.9 | 31.5 | 25.5 |
| Drive | 24.6 | 30.1 | 28.1 |
| Drone | 22.4 | 25.1 | 20.6 |

The same measurement for snow, moonlight and the thickest woods:

| View | High | Medium | Low |
|---|---:|---:|---:|
| Arboretum in snow | 29.8 | 13 | 9.1 |
| Three deckers in snow | 21 | 10.6 | 8.3 |
| Jamaica Pond in snow | 10.6 | 5.4 | 4.1 |
| Arboretum under the moon | 30.2 | 12.8 | 9 |
| Three deckers under the moon | 21 | 11.3 | 8.7 |
| Hyde Square under the moon | 21.8 | 10.4 | 6.6 |
| Jamaica Pond under the moon | 13.6 | 8.5 | 7.5 |
| Close-up: rhododendrons | 28.8 | 13 | 8.5 |
| Close-up: Hemlock Hill | 32.1 | 15 | 10.8 |
| Close-up: dogwoods | 28.6 | 13.3 | 8.7 |

- **Thick woods are the slowest places on High.** At full sharpness they take 29 to 35 ms. Automatic draws them with fewer pixels.
- **Low is as fast as before this round.** Measured in turn on the same machine, the version from before and this one were within 0.4 ms of each other in six views.
- **A warm computer is slower.** After an hour of tests the same views took 10 to 15% longer. The page lowers its resolution by itself in that case.
- **On battery the M5 is about 15% slower** (measured in phase 8).
- The page picks its first level from the name of the graphics chip, then adjusts it from the frames that reach the screen. On this M5 it starts on High with a little more than one pixel for each point. Eleven made-up devices, from an old laptop to an M5, all ended on the expected level in the test. Changing the sharpness costs no picture. Changing the level builds no shader while somebody is watching.
- **Movement:** walking and flying across 168 tile changes at Medium, with live vehicles moving, took 7,975 frames. Two of them, in fast flight, took 33 ms. All others took at most 16.8 ms. The first time winter appears while the year slider moves, one frame takes between 0.1 and 0.2 s.

## First visit

Measured with an empty cache through a server limited to the stated speed, background files included.

| Connection | First view | Street around you in full detail | Whole map |
|---|---|---|---|
| 50 Mbit/s | 0.8 s, 3.2 MB | 2.7 s, 10 MB | 5.6 s, 26.4 MB |
| 10 Mbit/s | 2.8 s, 3.2 MB | 8.5 s, 10 MB | 23.1 s, 28.2 MB |

The budget is a first view within 3 s and under 4 MB. The built site is 145 MB in 401 files. Its largest file is the opening film, 9.0 MB, or 4.3 MB on a phone. The film is not in the table: it comes after the first view, and it is not loaded at all with data saver or reduced motion turned on. After it, the live world follows a little later than the table says, at 10 Mbit/s after about 30 seconds.
