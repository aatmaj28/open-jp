# Open JP

Jamaica Plain and Mission Hill in Boston as a 3D world in the browser, made from public records and laser surveys.

**Not for navigation, surveying or digging.**

**See it: [aatmaj28.github.io/open-jp](https://aatmaj28.github.io/open-jp/)**

![Jamaica Pond in October from the air, with the Boston skyline behind it](public/social.jpg)

## What is real, what is estimated, what is missing

The rule is that nothing is made up to fill a gap. What no record gives is left out, or marked as estimated or drawn, here and on the cards in the map.

**Real, from records and measurements**

- The ground, and the place, outline, height and roof shape of 12,793 buildings: City outlines with roofs measured by the 2021 laser survey.
- Streets, traffic islands, sidewalks, curbs, stairs, walls, water and road paint, from the City ground plan.
- 92,955 trees. 22,074 stand in a list of the City, the Arboretum or OpenStreetMap. The other 70,881 were found by the laser survey, which gives their place, height and width.
- 9,853 street and park lamps, each at its recorded place, and the poles, hydrants and bike docks. Which 126 junctions have traffic lights.
- Property facts: year built, use, size and assessed value, as the City has them.
- The names on 2,614 street signs, the one way streets, 267 bus stops, curb ramps, bus shelters and the openings around street trees.
- The opening hours of 221 shops and offices, from OpenStreetMap.
- The stories in Discover JP. Each links to its sources.
- The sun, the moon and the stars for the chosen date and hour.
- In live view: trains, buses, bike counts, weather and snow depth.

**Estimated, and marked so**

- The species of trees that no list names.
- Wall material on 2,059 of 11,893 main buildings and roof material on 3,878. The City's records give the rest. Most paint colors are estimates too.
- Windows, doors, porches, siding, lanterns, railings and foundations. They follow the type and age of a house, not the house itself. Landmarks and many shopfronts follow openly licensed photographs.
- The number of stories where the record has none.
- The length and the track of commuter trains.
- Which corner of a crossing carries a street sign, and which way small things on the sidewalk face.
- How many rooms are lit at an hour, and the lights of shops without recorded hours.
- How many bikes stand in a dock outside live view. Half of the places are filled.

**Drawn, not a record**

- People, boats, moving cars, cyclists and parked cars. All but the parked cars can be switched off under Layers. The cars and cyclists follow recorded streets, lanes, one way streets, signals, stop signs and bike routes. How many there are, where they turn and how long a light stays green is estimated, and so is where the posts of the traffic lights stand.
- The character you walk as, and your car, bicycle and drone.
- The opening film. It was drawn from this same world, one picture at a time: an evening in June over Jamaica Pond, with the simulated sailboats.
- The clouds. In live view their amount follows the weather report.
- All sound. Nothing is a recording: wind, birds, engines, bells and three pieces of music are worked out in the browser.
- The rooms behind the windows.
- Snow on the ground in winter outside live view, and ice on the ponds. The snow can be switched off under Time.
- How bright a night looks. The moon is where it really was, but the glow of the sky is a choice. Away from the lamps and over the pond the picture is brightened, the way eyes get used to the dark. No lamp was added to light a dark path.
- Fallen leaves, road cracks and repairs, utility covers, wires over the tracks and the inside of tunnels.

**Still missing**

- The inside of buildings.
- Detail beyond Jamaica Plain and Mission Hill. The rest of Boston and the edge of Brookline are plain blocks, and most other towns are empty because no building heights were found for them.
- Changes since the surveys. 25 buildings have a recorded year after the 2021 laser flight, so their shape can be out of date. Shops are as current as OpenStreetMap.
- The year built of about 2,040 main buildings, which the City's records do not give.
- A test on an M1 Mac and on a real phone. The speeds given for them are estimates.
- 35 ordinary houses still have a small gap in their shape, hidden and not corrected. Two of 200 test points on steep banks miss the ground by more than half a meter.

[DATA_REPORT.md](DATA_REPORT.md) has every test with its result. [DECISIONS.md](DECISIONS.md) says how each estimate was made.

## Run it

```
npm ci
npm run dev        # http://localhost:5178
npm run build      # writes dist/, a plain static site
npm run preview -- --port 5181
```

To open it on a phone on the same wifi, build it, then run `npx vite preview --host --port 5181` and open the "Network" address it prints.

## What you can do

- **Search** by address, street or place. It runs in the browser, so what you type is not sent anywhere.
- **Walk** with W, A, S and D or a thumb stick, seen from behind or through your own eyes (V, or the View button). Hold Shift to run, tap W twice to keep running, or push the stick all the way. Pick one of six characters, who dress for the season. Walls, water, fences, parked cars and front steps behave as they should, cars stop for you, and people step aside.
- **Bike, drive or fly** from where you stand, with the bar at the bottom. The bicycle can be your own or a blue one from a Bluebikes dock. The car has headlights, a horn (H) and a view from inside (V). The drone goes up to 420 meters and lands wherever you bring it down. None of them goes through walls, people or trains.
- **A round map** in the corner turns with you. A click opens the full map (M), and a click there takes you to that spot.
- **Discover JP**: 24 places with a short true story and a stamp for each, and a poster when you have them all.
- **Run the Pond**: 1.46 miles around Jamaica Pond against your own best time.
- **The guided flight**: 90 seconds through one year in the neighborhood. The opening offers it too.
- **Photo mode**: lens, focus, weather, time and a clean frame.
- **This looks wrong**: a button on the card of every building and shop. It opens a report on GitHub with the place and the view filled in. You read it there and send it yourself.
- **Sound**: street, nature and three calm pieces of music, each with its own switch.
- **Time**: drag through the day and the year, or go back to live. Winter shows snow, with a switch to clear it.
- **Layers**: color the map by year built, land use, zoning or tree species, and show lot lines, bike lanes, and train and bus routes.
- **More**: share the exact view as a link, or take a picture.

Stamps, best times and choices are kept in your own browser and sent nowhere.

The address of the page always holds the view you see. `at` is meters east, meters north, height above sea level, compass direction and tilt. `t` is the time, `map` the coloring, `only` one color of it, and `show` and `hide` the layers that differ from the usual ones.

## Live trains, buses, bikes and weather

Choose **Explore JP** in the opening, or **Go live** later. By day the visit starts over Jamaica Pond, after dark on Centre Street, among the shops and bars that are open. The page then asks the MBTA, Bluebikes and the weather services directly from the visitor's browser. It works without a key or a server.

- It sends one request for all vehicles every 10 seconds and never more than 18 MBTA requests a minute. The MBTA allows 20 without a key.
- It stops asking when the tab is hidden or another time is chosen.
- Real vehicles are shown only in live time. The cars, cyclists, people and boats are simulated at all times, and can be switched off under Layers. A click on one says so. Simulated cars make way for real buses.

**Many people on one wifi.** Without a key the MBTA answers 20 questions a minute for each internet address. Three people can share that with no difference, and about twelve with slower updates. The page says so when it happens. For more, the site has a small caching proxy that holds a free MBTA key as a secret, because a key must never be in browser code. The page turns to it only when a network has run out, and goes back to the MBTA itself if the proxy does not answer: see [proxy/README.md](proxy/README.md).

**Tests.** `node tools/live.mjs` replays 12 minutes of recorded feeds from one night and 12 from a weekday rush hour, including a feed that fails, and checks what the page does. `node tools/ui.mjs` works the whole interface on a desktop and a phone screen, and `node tools/walk.mjs` walks the streets looking for walls it can pass through. `node tools/game.mjs` tests running, the camera behind the walker, footsteps, the traffic on the screen, night, crowds, the thumb stick and the controls hint, and `node tools/traffic.mjs` drives the simulated traffic without a browser and looks for collisions and run red lights. `node tools/play.mjs` tests everything there is to do, with the development server running: the car, the bicycle and the drone against walls, people, trains and water, the maps, all 24 places, the docks, sound, the run around the pond, the guided flight, photo mode and the phone controls. `node tools/opening.mjs` tests the opening on a desktop, a phone and a slowed processor: that no picture of the film is dropped, that the live world stands exactly where the film ends, that the buttons work at once, that the camera never jumps, that the visit starts on Centre Street after dark and that the picture never stands still after a press. `node --experimental-transform-types tools/pace.mjs` tries the automatic picture quality on eleven made-up devices, and `node tools/auto.mjs` watches it on the real page. `node tools/perf.mjs` measures frame times. `node tools/proxy.mjs` checks that the proxy never gives the key away, `node tools/online.mjs` tests the public site with the real feeds, and `node tools/visit.mjs` makes one whole visit there, from the opening to the drone, on a desktop and a phone screen.

## The Arboretum layer

**This data belongs to the Arnold Arboretum of Harvard University, is used with permission, and is not covered by the MIT license.** The permission is for this site. To use the data anywhere else, ask the [Arboretum](https://arboretum.harvard.edu). Only what the site shows is published: the name, family, accession number, year planted, place and size of each plant, inside the map tiles in [public/data/full/](public/data/full/), with a [notice](public/data/full/ARBORETUM.txt) beside them. The full records are not in this repository.

The layer is on. To build the site without it, set `"arboretum": false` in [config.json](config.json) and rebuild the data:

```
for s in area ground "props all" tiles far report; do .venv/bin/python pipeline/${s%% *}.py ${s#* }; done
npm run build
```

With the switch off, no Arboretum record is in the site. Visitors can also turn the layer off for themselves under Layers.

## Rebuild the data

The scripts in [pipeline/](pipeline/) run in this order. The first download is about 4 GB of public data and is kept out of the repository. `roofs.py` needs the separate tool [roofer](https://github.com/3DBAG/roofer).

```
download.py  lidar.py  terrain.py  models.py  footprints.py  roofs.py  imagery.py  attributes.py
rails.py  transit.py  stars.py  area.py  groundplan.py  ground.py  trees.py  shells.py all
walls.py  walls.py join  props.py all  street.py all  extras.py  roads.py  signals.py  signs.py  hours.py
node tools/solid.mjs --fix
tiles.py  far.py  node tools/far.mjs  homes.py  walks.py  map.py  brookline.py --fetch  brookline.py  outside.py --fetch  outside.py
node tools/solid.mjs  checks.py  report.py
```

The opening film is drawn from the finished world and has to be drawn again when the view over the pond changes. It needs ffmpeg and cwebp. Build the site and serve it, then run this, and once more with `--tall` and another folder for the phone:

```
node tools/film.mjs --url=http://localhost:4173/ --out=folder
node tools/film.mjs --encode --out=folder
```

## Sources and credits

| Source | Used for | Terms |
|---|---|---|
| [Arnold Arboretum of Harvard University](https://arboretum.harvard.edu) | Plants and paths of the Arboretum | Belongs to the Arnold Arboretum of Harvard University. Used with permission. Not covered by the MIT license |
| [City of Boston](https://data.boston.gov) | Streets and their names, curb ramps, trees, lamps, poles, hydrants, signals, addresses and property records | [PDDL 1.0](https://opendatacommons.org/licenses/pddl/1-0/) |
| [Boston Planning Department](https://www.bostonplans.org/3d-data-maps/3d-smart-model/3d-data-download) | 3D building models and the ground plan | [PDDL 1.0](https://opendatacommons.org/licenses/pddl/1-0/) |
| [U.S. Geological Survey, 3D Elevation Program](https://www.usgs.gov/3d-elevation-program) | Laser survey of 2021 and land heights | Public domain |
| © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Paths, tracks, platforms, water, shop names, opening hours and street furniture | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| [MassGIS (Bureau of Geographic Information)](https://www.mass.gov/orgs/massgis-bureau-of-geographic-information), Commonwealth of Massachusetts | Building outlines outside Boston, and aerial photographs used only for measuring | MassGIS open data |
| [National Land Cover Database](https://www.mrlc.gov), USGS and MRLC | Woods, open land and water beyond the map | Public domain |
| [MBTA](https://www.mbta.com/developers) and MassDOT | Stops, stations, routes and live vehicles | [MassDOT Developers License](https://www.mass.gov/files/documents/2017/10/27/develop_license_agree_0.pdf) |
| [Bluebikes](https://bluebikes.com/system-data) | Docks and live bike counts | [Bluebikes data license](https://bluebikes.com/data-license-agreement) |
| [National Weather Service](https://www.weather.gov) | Weather now | Public domain |
| [Open-Meteo](https://open-meteo.com) | Snow depth, and weather when the airport does not answer | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Yale Bright Star Catalogue](http://tdc-www.harvard.edu/catalogs/bsc5.html) | The stars | Public domain |

Open JP is not run or endorsed by any of them.

- **Privacy.** Owner names and mailing addresses in the City's property records were dropped before anything was saved. They are not in the site or in this repository.
- **Sound, music and film.** No recording, stock music or stock film is used, and there is no sound file in the site. All sounds and the three pieces of music (*Centre Street, Morning*, *Pond Light* and *Last Train to Forest Hills*) were written for Open JP and are made by its code, under the MIT license. The opening film and its still pictures were drawn from this map and are © 2026 aatmaj28, outside the MIT license, with the map data in them under the terms above. [Every one of them is listed](public/licences/media.txt).
- **Photographs** were looked at for shape, color and material only. None is in the site or in this repository. DECISIONS.md lists each with its author, date and license. Many come from Wikimedia Commons and from Mapillary.
- **Code inside the site:** [three.js](https://threejs.org) (MIT), [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT) and [earcut](https://github.com/mapbox/earcut) (ISC), with their [notices](public/licences/libraries.txt). Typefaces: Young Serif and Atkinson Hyperlegible ([SIL Open Font License](public/licences/fonts.txt)). Roofs were rebuilt with [roofer](https://github.com/3DBAG/roofer) (GPL-3.0), run as a separate tool.
- **[Open Cambridge](https://github.com/burhanazeem/open-cambridge)** (MIT), a 3D map of Cambridge, was the inspiration. None of its code is used here.

## License

The code is under the [MIT license](LICENSE). The data in [public/data/](public/data/) is not: each part keeps the terms of its source in the table above. Parts made from OpenStreetMap stay under the ODbL. The Arboretum's plant and path data belongs to the Arnold Arboretum of Harvard University, is used with permission, and is not covered by the MIT license.
