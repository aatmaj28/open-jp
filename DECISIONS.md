# Decisions

Choices made while building Open JP, with the reason for each.

## Sources (phase 1)

- **3D models:** used the City's December 2025 release, found through its download map. The older published link is out of date.
- **Roofs come from lidar.** 85% of the City's models are flat extrusions from 2011. Roof planes are rebuilt from the 2021 lidar inside City footprints with [roofer](https://github.com/3DBAG/roofer) 1.0.0 (TU Delft, GPL-3.0), run as a separate tool. No roofer code is included here.
- **City footprints, not the state ones.** Laid over the lidar, the City outlines match the roofs and the state outlines sit about 0.7 m to the north.
- **Buildings nobody lists.** Lidar building points outside every footprint become new buildings, using the OpenStreetMap outline where one fits. They are marked with their source.
- **Trees.** City, Arboretum and OpenStreetMap trees give species and position. Lidar gives height and crown width, and adds trees that no list has. Species for those is marked as estimated.
- **Aerial imagery is measured, never shown.** MassGIS spring 2025 imagery gives each roof its colour and separates planting from paving with the infrared band.
- **Assessment data** is read without owner or mailing fields, so they cannot leak later.
- **Walls and docks** (15,042 surveyed structures in the City models) are used for retaining walls.

## Coordinates

- The origin is 761000 E, 2940000 N in EPSG:2249. Local metres are x east, y up, z south.

## Pipeline (phase 2)

- **Only the block was exported at first.** Nine 250 m tiles around Monument Square, until the block had been reviewed.
- **City 3D models are used as a check, not as the visible shape**, because most are flat 2011 extrusions. Roofs are rebuilt from the 2021 lidar instead. Retaining walls do come from the City models.
- **Three-decker porches and bays are read from the footprint.** The slanted side is taken as the bay and the square corner as the porch. Where the porch has its own lower roof in the lidar, it is measured. Each porch records which way it was found.
- **Lidar trees on building edges are dropped** (5,651 across the study area). They were roof edges, not trees. Listed trees are never dropped.
- **Trees with no species record** get an estimated shape. Infrared brightness in the spring imagery decides whether they are evergreen.
- **Overhead wires are estimated** by linking neighbouring mapped poles. **Parked cars are simulated.** Neither is a record.
- **Inspector names and the owner-occupied flag** stay out of the browser as well as owner names and mailing addresses.
- **Roof height check:** the City's roof number is the average height of a roof, not its peak, so averages are compared with averages. The peak comparison is printed beside it.

## The block (phase 3)

- **Own post-processing chain**, because the usual `postprocessing` library does not support this three.js version.
- **Shadows** use three's own `SunLight` with two stable cascades.
- **Landmark details** for First Church, the Loring Greenough House and Curtis Hall are set in `src/world/landmarks.json`, each with its source.
- **Shop names** come from OpenStreetMap, in plain lettering with no logos. Colours, awnings and window goods are illustrative.
- **Season follows the date.** Leaves, autumn colour, blossom and grass all change with it.
- **Young trees have their own skeleton**, so their leaves keep a true size instead of shrinking with the tree.
- **Paint colours** come from records where they exist and are estimated elsewhere. Reference photos came later: see the fix round below.

## Fix round on the block

- **Gaps, chimneys and trim had one cause.** Roof parts, walls and trim were each simplified on their own, so their edges no longer met. They now share one set of edges. Chimneys start inside the roof below them, and trim is only drawn where a wall stands behind it.
- **`tools/solid.mjs` tests every building** for gaps, unsupported chimneys and loose trim. It looks at each building from 24 directions and counts any hole of 0.2 m or more. To test the test, 25 buildings were broken on purpose: it caught 24 and raised no false alarm.
- **First Church's tower** keeps the square outline and height measured by lidar. Its battlements, clock, windows and doors follow photographs.
- **Small closed circles in the City's pavement marking layer are read as utility covers** and drawn as iron covers, not as white paint.
- **Road cracks, patches and tar joints are illustration.** No survey of them was used.
- **Shop interiors follow the kind of shop recorded in OpenStreetMap** (cafe, groceries, salon, bank, bar, goods). The furniture, blinds, posters, opening hours and lights are illustration.
- **The small fence around the Soldiers' Monument is left out.** No measurement of it was found.
- **Three quality levels.** High has the finest shadows and trees. Medium reads shadows once per pixel and draws fewer tree parts. Low also draws at 80% size. On a sharp screen, High draws up to 1.75 times finer and Medium stays at 1.
- **Speed is measured with vsync off**, waiting for the graphics chip to finish each frame, both standing still and walking.

### Reference photos

Used only to judge shape, colour and materials. None is in the site or the repository. All are on Wikimedia Commons. Google Street View was not used.

Most of the building details come from the colour photographs taken since 1985. The older ones were used to check shape only.

**First Church**

| Photo | Date | Licence | By |
|---|---|---|---|
| [Church in Boston MA](https://commons.wikimedia.org/wiki/File:Church_in_Boston_MA.jpg) | 2004-10-26 | CC BY 2.0 | Halley |
| [First Church in Jamaica Plain Unitarian Universalist, back entrance](https://commons.wikimedia.org/wiki/File:First_Church_in_Jamaica_Plain_Unitarian_Universalist,_back_entrance.JPG) | 2011-04-17 | CC BY-SA 3.0 | Emw |
| [First Church of Jamaica Plain Boston MA](https://commons.wikimedia.org/wiki/File:First_Church_of_Jamaica_Plain_Boston_MA.jpg) | 2009-11-20 | CC BY-SA 3.0 | Jameslwoodward |
| [First Congregational Society (Unitarian church), corner of Centre Street and Eliot Stre…](https://commons.wikimedia.org/wiki/File:First_Congregational_Society_%28Unitarian_church%29,_corner_of_Centre_Street_and_Eliot_Street,_Jamaica_Plain_-_DPLA_-_8c48c66e5f48387813989f95c4a6897d.jpg) | June 1920 | Public domain | Abdalian, Leon H., 1884-1967 |
| [FirstChurchofJP](https://commons.wikimedia.org/wiki/File:FirstChurchofJP.JPG) | 2008-04 | Public domain | Biruitorul |
| [IMAG1011](https://commons.wikimedia.org/wiki/File:IMAG1011.jpg) | 2014-09-27 | CC BY-SA 3.0 | Lauren A Siegel |
| [JP monument and southbound bus stop, July 2016](https://commons.wikimedia.org/wiki/File:JP_monument_and_southbound_bus_stop,_July_2016.JPG) | 16 July 2016 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA route 41 bus at JP Monument, July 2019](https://commons.wikimedia.org/wiki/File:MBTA_route_41_bus_at_JP_Monument,_July_2019.jpg) | 2019-07-10 | CC BY 2.0 | Beantowndude316 |
| [Southbound bus stop at JP Monument (1), November 2020](https://commons.wikimedia.org/wiki/File:Southbound_bus_stop_at_JP_Monument_%281%29,_November_2020.jpg) | 2020-11-12 | CC BY-SA 4.0 | The Boston Railfan |
| [Southbound bus stop at JP Monument (2), November 2020](https://commons.wikimedia.org/wiki/File:Southbound_bus_stop_at_JP_Monument_%282%29,_November_2020.jpg) | 2020-11-12 | CC BY-SA 4.0 | The Boston Railfan |
| [The Monument & First Church in JP In The Snow](https://commons.wikimedia.org/wiki/File:The_Monument_%26_First_Church_in_JP_In_The_Snow.jpg) | 2022-02-25 | CC BY-SA 4.0 | Kdlev |

**Loring Greenough House**

| Photo | Date | Licence | By |
|---|---|---|---|
| [Front and side of Loring-Greenough House - DPLA - 59864a5829978bfd3cb089bdfb47ef62](https://commons.wikimedia.org/wiki/File:Front_and_side_of_Loring-Greenough_House_-_DPLA_-_59864a5829978bfd3cb089bdfb47ef62.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Front of Loring-Greenough House - DPLA - d7e3f3a262a994ce929fdf33d12995bf](https://commons.wikimedia.org/wiki/File:Front_of_Loring-Greenough_House_-_DPLA_-_d7e3f3a262a994ce929fdf33d12995bf.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Front of Loring-Greenough House - DPLA - f14e663729bcaeb63c9df6eab32412e3](https://commons.wikimedia.org/wiki/File:Front_of_Loring-Greenough_House_-_DPLA_-_f14e663729bcaeb63c9df6eab32412e3.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Front of Loring-Greenough House with large tree at left - DPLA - 741cce1be7fb6b339f7dc1…](https://commons.wikimedia.org/wiki/File:Front_of_Loring-Greenough_House_with_large_tree_at_left_-_DPLA_-_741cce1be7fb6b339f7dc1973df05e82.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Front of Loring-Greenough House with large tree at right - DPLA - 9d0817508a374f957a524…](https://commons.wikimedia.org/wiki/File:Front_of_Loring-Greenough_House_with_large_tree_at_right_-_DPLA_-_9d0817508a374f957a52465f0a9aaa69.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Georgian - Boston, MA - Loring-Greenough House (1)](https://commons.wikimedia.org/wiki/File:Georgian_-_Boston,_MA_-_Loring-Greenough_House_%281%29.jpg) | 1985-09 | CC BY 4.0 | Bmzuckerman |
| [Georgian - Boston, MA - Loring-Greenough House (2)](https://commons.wikimedia.org/wiki/File:Georgian_-_Boston,_MA_-_Loring-Greenough_House_%282%29.jpg) | 1985-09 | CC BY 4.0 | Bmzuckerman |
| [Grounds of the Loring-Greenough House, 12 South Street, Jamaica Plain - DPLA - 92d407f6…](https://commons.wikimedia.org/wiki/File:Grounds_of_the_Loring-Greenough_House,_12_South_Street,_Jamaica_Plain_-_DPLA_-_92d407f64a851ed32cc39c89e0d0fd35.jpg) | June 1920 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Historic American Buildings Survey Frank O. Branzetti, Photographer Aug. 21, 1940 (a) E…](https://commons.wikimedia.org/wiki/File:Historic_American_Buildings_Survey_Frank_O._Branzetti,_Photographer_Aug._21,_1940_%28a%29_EXT.-VIEW_OF_HOUSE,_LOOKING_NORTHEAST_-_Loring-Greenough_Place,_12_South_Street,_Jamaica_HABS_MASS,13-JAMP,1-2.tif) | 21 August 1940 | Public domain | not stated |
| [Historic American Buildings Survey Frank O. Branzetti, Photographer Aug. 21, 1940 (b) E…](https://commons.wikimedia.org/wiki/File:Historic_American_Buildings_Survey_Frank_O._Branzetti,_Photographer_Aug._21,_1940_%28b%29_EXT.-GARDEN,_LOOKING_NORTHWEST_-_Loring-Greenough_Place,_12_South_Street,_Jamaica_Plain,_HABS_MASS,13-JAMP,1-3.tif) | 21 August 1940 | Public domain | not stated |
| [Left side and front of Loring-Greenough House, 12 South Street, Jamaica Plain - DPLA - …](https://commons.wikimedia.org/wiki/File:Left_side_and_front_of_Loring-Greenough_House,_12_South_Street,_Jamaica_Plain_-_DPLA_-_3d679fee68e1fa3cd88c4ccbedddb1c1.jpg) | 7 September 1940 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring + Greenough House, Jamaica Plain, 1760. - DPLA - ffb95b1ce81936fb03b0ff63b3057b71](https://commons.wikimedia.org/wiki/File:Loring_%2B_Greenough_House,_Jamaica_Plain,_1760._-_DPLA_-_ffb95b1ce81936fb03b0ff63b3057b71.jpg) | between 1895 and 1905 | Public domain | not stated |
| [Loring-Greenough House - DPLA - 5d9e63c5e8cfa8386a4aa6405ab5f587](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House_-_DPLA_-_5d9e63c5e8cfa8386a4aa6405ab5f587.jpg) | 1920-06-23-1930-05 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough House Boston MA](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House_Boston_MA.jpg) | 2009-11-19 | CC BY-SA 3.0 | Jameslwoodward |
| [Loring-Greenough House in the snow - DPLA - 330df824293ecb0efd9f7b9686d35d2b](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House_in_the_snow_-_DPLA_-_330df824293ecb0efd9f7b9686d35d2b.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough House with large tree at center - DPLA - 4bfe651e865ce73cad5e48b3048dc…](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House_with_large_tree_at_center_-_DPLA_-_4bfe651e865ce73cad5e48b3048dcc71.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough House with three large trees - DPLA - 7fff5d8ae0265548e8401262724992c8](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House_with_three_large_trees_-_DPLA_-_7fff5d8ae0265548e8401262724992c8.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough House, 12 South Street, Jamaica Plain - DPLA - a1d2b8822b36f07728e8639…](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House,_12_South_Street,_Jamaica_Plain_-_DPLA_-_a1d2b8822b36f07728e8639733faa9e9.jpg) | 7 September 1940 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough House, 12 South Street, Jamaica Plain - DPLA - aed314ff6b851b358422e11…](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House,_12_South_Street,_Jamaica_Plain_-_DPLA_-_aed314ff6b851b358422e116031ab348.jpg) | 8 February 1939 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough House, Jamaica Plain - DPLA - 1cac03e3fa279a4be71df0bafb55b591](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House,_Jamaica_Plain_-_DPLA_-_1cac03e3fa279a4be71df0bafb55b591.jpg) | 1898 | Public domain | not stated |
| [Loring-Greenough House, Jamaica Plain, Mass. - DPLA - e96baf79fd579e011e3273e3bdc31aef](https://commons.wikimedia.org/wiki/File:Loring-Greenough_House,_Jamaica_Plain,_Mass._-_DPLA_-_e96baf79fd579e011e3273e3bdc31aef.jpg) | 1920-06-23-1930-05 | Public domain | Abdalian, Leon H., 1884-1967 |
| [Loring-Greenough](https://commons.wikimedia.org/wiki/File:Loring-Greenough.JPG) | 2008-03 | Public domain | Biruitorul (talk) |
| [The Loring-Greenough House, 12 South Street at corner of Centre Street, Monument Square…](https://commons.wikimedia.org/wiki/File:The_Loring-Greenough_House,_12_South_Street_at_corner_of_Centre_Street,_Monument_Square,_Jamaica_Plain_-_DPLA_-_a7c07558f3c2d3575d351bb240a5e2d7.jpg) | 7 September 1940 | Public domain | Abdalian, Leon H., 1884-1967 |
| [The Loring-Greenough House, 12 South Street, Jamaica Plain - DPLA - 39116e26f819b7c18c2…](https://commons.wikimedia.org/wiki/File:The_Loring-Greenough_House,_12_South_Street,_Jamaica_Plain_-_DPLA_-_39116e26f819b7c18c2c867c958b4c1d.jpg) | June 1920 | Public domain | Abdalian, Leon H., 1884-1967 |

**Curtis Hall**

| Photo | Date | Licence | By |
|---|---|---|---|
| [3 staple style bike stands at Curtis Hall in Boston](https://commons.wikimedia.org/wiki/File:3_staple_style_bike_stands_at_Curtis_Hall_in_Boston.jpg) | 14 October 2025 | CC BY-SA 4.0 | IlPinguinoOSM |
| [Curtis Hall Community Center and Boston Public Library Jamaica Plain branch July 2026](https://commons.wikimedia.org/wiki/File:Curtis_Hall_Community_Center_and_Boston_Public_Library_Jamaica_Plain_branch_July_2026.jpg) | 2026-07-12 | CC BY 4.0 | 4300streetcar |
| [Curtis Hall Community Center and Boston Public Library Jamaica Plain branch November 2025](https://commons.wikimedia.org/wiki/File:Curtis_Hall_Community_Center_and_Boston_Public_Library_Jamaica_Plain_branch_November_2025.jpg) | 2025-11-28 | CC BY 4.0 | 4300streetcar |
| [Curtis Hall Municipal Building in Jamaica Plain, Boston; west and south sides](https://commons.wikimedia.org/wiki/File:Curtis_Hall_Municipal_Building_in_Jamaica_Plain,_Boston;_west_and_south_sides.JPG) | 2011-04-17 | CC BY-SA 3.0 | Emw |
| [Curtis Hall Municipal Building in Jamaica Plain, Boston; west side](https://commons.wikimedia.org/wiki/File:Curtis_Hall_Municipal_Building_in_Jamaica_Plain,_Boston;_west_side.JPG) | 2011-04-17 | CC BY-SA 3.0 | Emw |

**Soldiers' Monument**

| Photo | Date | Licence | By |
|---|---|---|---|
| [Soldier's Monument in Jamaica Plain Boston, north side](https://commons.wikimedia.org/wiki/File:Soldier%27s_Monument_in_Jamaica_Plain_Boston,_north_side.JPG) | 2011-04-17 | CC BY-SA 3.0 | Emw |
| [Soldier's Monument in Jamaica Plain, Boston; detail of inscribed center](https://commons.wikimedia.org/wiki/File:Soldier%27s_Monument_in_Jamaica_Plain,_Boston;_detail_of_inscribed_center.JPG) | 2011-04-17 | CC BY-SA 3.0 | Emw |
| [Soldier's Monument in Jamaica Plain, Boston; east facade](https://commons.wikimedia.org/wiki/File:Soldier%27s_Monument_in_Jamaica_Plain,_Boston;_east_facade.JPG) | 2011-04-17 | CC BY-SA 3.0 | Emw |
| [Soldiers-Monument-First-Church-JP](https://commons.wikimedia.org/wiki/File:Soldiers-Monument-First-Church-JP.jpg) | 2022-01-23 | CC BY-SA 4.0 | Kdlev |

**Streets, shops and three deckers**

| Photo | Date | Licence | By |
|---|---|---|---|
| [2010 JamaicaPlain Boston 5309687040](https://commons.wikimedia.org/wiki/File:2010_JamaicaPlain_Boston_5309687040.jpg) | 2010-12-31 | CC BY 2.0 | Matthew Simoneau |
| [Hyde Square, Boston, MA 02130, USA - panoramio](https://commons.wikimedia.org/wiki/File:Hyde_Square,_Boston,_MA_02130,_USA_-_panoramio.jpg) | 6 September 2014 | CC BY 3.0 | bynyalcin |
| [JP double three decker](https://commons.wikimedia.org/wiki/File:JP_double_three_decker.jpg) | 26 July 2007 | Public domain | MarkinBoston |
| [Jamaica Plain, Boston, MA, USA - panoramio (1)](https://commons.wikimedia.org/wiki/File:Jamaica_Plain,_Boston,_MA,_USA_-_panoramio_%281%29.jpg) | 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Plain, Intersection of Child Street and Lee Street](https://commons.wikimedia.org/wiki/File:Jamaica_Plain,_Intersection_of_Child_Street_and_Lee_Street.jpg) | 2021-09-15 | CC BY-SA 4.0 | Kdlev |
| [MBTA route 37 bus at Burroughs Street, March 2020](https://commons.wikimedia.org/wiki/File:MBTA_route_37_bus_at_Burroughs_Street,_March_2020.jpg) | 2020-03-03 | CC BY 2.0 | Beantowndude316 |
| [MBTA route 39 bus at Burroughs Street, March 2020](https://commons.wikimedia.org/wiki/File:MBTA_route_39_bus_at_Burroughs_Street,_March_2020.jpg) | 2020-03-03 | CC BY 2.0 | Beantowndude316 |
| [MBTA route 41 bus on Centre Street, November 2026](https://commons.wikimedia.org/wiki/File:MBTA_route_41_bus_on_Centre_Street,_November_2026.jpg) | 21 November 2026 | CC BY-SA 4.0 | Pi.1415926535 |
| [MBTA route 41 bus on Centre Street, September 2019](https://commons.wikimedia.org/wiki/File:MBTA_route_41_bus_on_Centre_Street,_September_2019.jpg) | 2019-09-29 | CC BY 2.0 | Beantowndude316 |
| [Monument Square Historic District Boston MA 01](https://commons.wikimedia.org/wiki/File:Monument_Square_Historic_District_Boston_MA_01.jpg) | 2009-11-19 | CC BY-SA 3.0 | Jameslwoodward |
| [Monument Square Historic District Boston MA 02](https://commons.wikimedia.org/wiki/File:Monument_Square_Historic_District_Boston_MA_02.jpg) | 2009-11-19 | CC BY-SA 3.0 | Jameslwoodward |
| [Monument Square Historic District Boston MA 03](https://commons.wikimedia.org/wiki/File:Monument_Square_Historic_District_Boston_MA_03.jpg) | 2009-11-19 | CC BY-SA 3.0 | Jameslwoodward |
| [Monument Square Historic District Boston MA 04](https://commons.wikimedia.org/wiki/File:Monument_Square_Historic_District_Boston_MA_04.jpg) | 2009-11-19 | CC BY-SA 3.0 | Jameslwoodward |
| [Northbound bus stop at Seaverns Avenue, July 2016](https://commons.wikimedia.org/wiki/File:Northbound_bus_stop_at_Seaverns_Avenue,_July_2016.JPG) | 16 July 2016 | CC BY-SA 3.0 | Pi.1415926535 |
| [Sumner HIll house](https://commons.wikimedia.org/wiki/File:Sumner_HIll_house.jpg) | 31 July 2007 | Public domain | MarkinBoston |
| [Three deckers](https://commons.wikimedia.org/wiki/File:Three_deckers.jpg) | 28 July 2007 | Public domain | MarkinBoston |
| [Victorian-era house, Jamaica Plain](https://commons.wikimedia.org/wiki/File:Victorian-era_house,_Jamaica_Plain.jpg) | 2004-03-13 | CC BY-SA 3.0 | Brian Corr |

### Still estimated

- **First Church:** windows along the sides of the nave, and the rear of the tower.
- **Curtis Hall:** the rear and north side. Window heights are read from photographs, not measured.
- **Centre Street shops:** shopfront design, sign colours, awnings and interiors. The bus photographs show parts of the street but not enough to match each shop.
- **Three deckers and other houses:** porch details, trim and any paint colour not in the City's records. The photographs show the general type, not each house.
- **Mapillary was not used.** It needs a free access token, even to show whether it covers these streets. Put it in `.env` as `MAPILLARY_TOKEN=...`. That file is ignored by git.

## The whole area (phase 4)

- **Three levels of detail.**
  1. *Full tiles* of 250 m stand near the viewer: 262 tiles covering Jamaica Plain, Mission Hill, the Arboretum and Jamaica Pond, plus a 250 m margin.
  2. *A light version of everything* in the map box is always loaded: 12,870 buildings with their recorded walls and roofs, about 97,000 trees, the land and the ponds. Each light tile hides when its full tile is ready.
  3. *A ring beyond the box* reaches about 6 km further, so the world has no edge and downtown can be seen.
- **Distant trees are pictures of our own trees.** They are taken when the page opens and again when the season changes, from four heights, with the direction every part faces, so they catch the light like the full ones. No photographs are used.
- **Distant shadows** come from one wide shadow map that is redrawn only when the sun moves.
- **Quality picks itself from the frames that reach the screen.** The page starts at Medium. After six smooth seconds it tries High once and goes back if that is too slow. After three slow seconds it steps down, and lowers the resolution last. The graphics chip has its own timer, but a chip with little to do slows itself down, and that made the page drop to Low while it was running perfectly.
- **The ring beyond the box is simplified on purpose.** Land height is from the USGS 3DEP model and land cover from NLCD 2021. Boston buildings come from the City's building parts, with 73 taller ones outside Boston from OpenStreetMap. Other buildings outside Boston are left out because no height source was found for them. Trees there are a texture, not single trees: the share of ground they cover is the share measured for the same cover class inside the map.
- **The Arboretum outline is OpenStreetMap's**, because the official boundary layer downloads without shapes.
- **Rings in the City ground plan were being filled in.** The plan draws the path round a pond as two outlines, one inside the other. Both were filled, which paved the shore of Jamaica Pond, whole courtyards and much of Forest Hills Cemetery. Outlines inside another outline are now holes. Most of the larger holes read as planted ground in the infrared photograph.
- **Lawns were too often drawn as bare soil.** The photograph was taken in early spring, when resting grass gives a weak signal. The dividing line now sits just above the reading of plain paving.
- **Round corner towers get real cones.** The roof tool only fits flat planes and bent these roofs into twisted caps. On 62 houses the laser points fall away evenly from a peak, so a cone is built there with the measured peak and eave. Towers without that pattern were left as they were.
- **Pond levels are measured once per pond**, so the water is flat across tile borders.
- **At night from the air the exposure is longer**, as it would be on a camera. Street lamps stand at their recorded positions.
- **Files are stored compressed and unpacked by the page**, so the site is the same size on any host.
- **Surfaces that can be seen from behind get a second side.** Testing every building on the map, not only the block, found 67 buildings with a gap. Most are places where two parts of a house meet at an odd angle and leave the back of a wall in view. `tools/solid.mjs --fix` lists those surfaces, and the page draws them from both sides. This closes what the viewer sees, but it does not correct the shape underneath. The largest ones were also looked at by eye.
- **Station names and positions** are 15 points from the MBTA's own schedule file, kept in `public/data/stations.json`.
- **Bare trees far away are drawn partly see-through** and lit as whole crowns. Drawn solid, they looked like clumps of dead leaves. At Low, where there is no edge smoothing, each twig pixel is either drawn or left out in a fixed pattern.
- **Wall panels overlap by 4 mm.** Stored positions are rounded to a millimetre, which let dotted lines of light through the joints of curved walls.
- **Each vertex carries as little as possible.** three.js sent every position and direction twice for shadows. Reusing the first copy, and packing colours into single numbers, saved 1.5 to 2.3 ms a frame with no visible change.
- **The street around the viewer loads before distant squares.** Six nearby squares come first, then the full tiles, then the rest.
