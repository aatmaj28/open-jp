# Open JP

Jamaica Plain and Mission Hill in Boston as a 3D world in the browser, made from public records and laser surveys.

**Not for navigation, surveying or digging.**

## Credits

- **[Arnold Arboretum of Harvard University](https://arboretum.harvard.edu)**: plant, path and boundary records of the Arboretum. Copyright Harvard, used with written permission and full credit.
- **City of Boston and Boston Planning Department**: 3D buildings, ground plan, trees, lamps, poles, addresses and property records (PDDL). Owner names and mailing addresses are never downloaded or shown.
- **U.S. Geological Survey, 3D Elevation Program**: 2021 laser survey and terrain (public domain).
- **© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**: paths, tracks, platforms, water, shop names and street furniture (ODbL).
- **MassGIS**: building outlines outside Boston, and aerial photographs used only for measuring.
- **MBTA and MassDOT**: stops, stations, routes and live vehicles.
- **Bluebikes**: docks and live bike counts.
- **[National Weather Service](https://www.weather.gov)** and **[Open-Meteo](https://open-meteo.com)** (CC BY 4.0): weather.
- **Yale Bright Star Catalogue**: the stars. Planets, sun and moon come from [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT).

[DATA_REPORT.md](DATA_REPORT.md) lists every file with its link, date and licence. [DECISIONS.md](DECISIONS.md) says what was estimated and lists every reference photo. No photo is in the site or in this repository.

## Run it

```
npm install
npm run dev        # http://localhost:5178
npm run build      # writes dist/, a plain static site
npm run preview -- --port 5181
```

To open it on a phone on the same wifi, build it, then run `npx vite preview --host --port 5181` and open the "Network" address it prints.

## What you can do

- **Search** by address, street or place. It runs in the browser, so what you type is not sent anywhere.
- **Walk** with W, A, S and D or a thumb stick. Walls, water, fences, parked cars and front steps behave as they should.
- **Time**: drag through the day and the year, or go back to live.
- **Layers**: color the map by year built, land use, zoning or tree species, and show lot lines, bike lanes, and train and bus routes.
- **More**: share the exact view as a link, or take a picture.

The address of the page always holds the view you see. `at` is meters east, meters north, height above sea level, compass direction and tilt. `t` is the time, `map` the coloring, `only` one color of it, and `show` and `hide` the layers that differ from the usual ones.

## Live trains, buses, bikes and weather

Choose **Go live**. The page then asks the MBTA, Bluebikes and the weather services directly from the visitor's browser. No key and no server are needed.

- It sends one request for all vehicles every 10 seconds and never more than 18 MBTA requests a minute. The MBTA allows 20 without a key.
- It stops asking when the tab is hidden or another time is chosen.
- Real vehicles are shown only in live time. Nothing on the road moves otherwise. The people on the sidewalks and the boats on the pond are simulated at all times, and can be switched off under Layers.

**Many people on one wifi.** Without a key the MBTA answers 20 questions a minute for each internet address. Three people can share that with no difference, and about twelve with slower updates. The page says so when it happens. For more, there is a small caching proxy that holds a free MBTA key, because a key must never be in browser code. It is ready but not online: see [proxy/README.md](proxy/README.md).

**Tests.** `node tools/live.mjs` replays 12 minutes of recorded feeds from one night and 12 from a weekday rush hour, including a feed that fails, and checks what the page does. `node tools/ui.mjs` works the whole interface on a desktop and a phone screen, and `node tools/walk.mjs` walks the streets looking for walls it can pass through. `node tools/proxy.mjs` checks that the proxy never gives the key away.

## The Arboretum layer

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
walls.py  walls.py join  props.py all  street.py all
node tools/solid.mjs --fix
tiles.py  far.py  node tools/far.mjs  homes.py  walks.py  brookline.py --fetch  brookline.py  outside.py --fetch  outside.py
node tools/solid.mjs  checks.py  report.py
```

## Licence

The code is under the MIT licence. The data keeps the licence of each source.
