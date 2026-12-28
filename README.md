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
- **National Weather Service** and **[Open-Meteo](https://open-meteo.com)**: weather.

[DATA_REPORT.md](DATA_REPORT.md) lists every file with its link, date and licence. [DECISIONS.md](DECISIONS.md) says what was estimated and lists every reference photo. No photo is in the site or in this repository.

## Run it

```
npm install
npm run dev        # http://localhost:5178
npm run build      # writes dist/, a plain static site
npm run preview -- --port 5181
```

To open it on a phone on the same wifi, build it, then run `npx vite preview --host --port 5181` and open the "Network" address it prints.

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
rails.py  area.py  groundplan.py  ground.py  trees.py  shells.py all
walls.py  walls.py join  props.py all  street.py all
node tools/solid.mjs --fix
tiles.py  far.py  node tools/far.mjs  brookline.py --fetch  brookline.py  outside.py --fetch  outside.py
node tools/solid.mjs  checks.py  report.py
```

## Licence

The code is under the MIT licence. The data keeps the licence of each source.
