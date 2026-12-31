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
- **Three quality levels.** High has the finest shadows and trees. Medium reads shadows once per pixel and draws fewer tree parts. Low also draws at 80% size. On a sharp screen, High draws up to 1.75 times finer and Medium stays at 1. (Phase 13 changed how the page moves between them and how sharp the picture is without being asked, see below.)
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
- **Mapillary was not used at this stage**, because it needs an access token. It was used in phase 5, below.

## The whole area (phase 4)

- **Three levels of detail.**
  1. *Full tiles* of 250 m stand near the viewer: 262 tiles covering Jamaica Plain, Mission Hill, the Arboretum and Jamaica Pond, plus a 250 m margin.
  2. *A light version of everything* in the map box is always loaded: 12,870 buildings with their recorded walls and roofs, about 97,000 trees, the land and the ponds. Each light tile hides when its full tile is ready.
  3. *A ring beyond the box* reaches about 6 km further, so the world has no edge and downtown can be seen.
- **Distant trees are pictures of our own trees.** They are taken when the page opens and again when the season changes, from four heights, with the direction every part faces, so they catch the light like the full ones. No photographs are used.
- **Distant shadows** come from one wide shadow map that is redrawn only when the sun moves.
- **Quality picks itself from the frames that reach the screen.** In this phase the page started at Medium. Phases 5 and 13 changed that and the steps that follow here, see below. After six smooth seconds it tries High once and goes back if that is too slow. After three slow seconds it steps down, and lowers the resolution last. The graphics chip has its own timer, but a chip with little to do slows itself down, and that made the page drop to Low while it was running perfectly.
- **The ring beyond the box is simplified on purpose.** Land height is from the USGS 3DEP model and land cover from NLCD 2021. Boston buildings come from the City's building parts, with 73 taller ones outside Boston from OpenStreetMap. Other buildings outside Boston are left out because no height source was found for them. Trees there are a texture, not single trees: the share of ground they cover is the share measured for the same cover class inside the map.
- **The Arboretum outline was OpenStreetMap's** in this phase, because the official boundary layer downloads without shapes. It is still what decides which tiles are built.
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

## Landmarks, Brookline, the pond, the railway and the Arboretum (phase 5)

### Permission from the Arnold Arboretum

- The Arnold Arboretum of Harvard University gave written permission to use its plant, path and boundary data on the public site. The one condition is full credit. Recorded December 27, 2026.
- The credit, with a link to <https://arboretum.harvard.edu>, stands in the About panel, the README and on every Arboretum plant card.
- **The switch.** `"arboretum"` in `config.json` turns the layer off for a build. With it off, no Arboretum record reaches the site: trees the laser survey also saw keep a plain shape without a name, and the rest are not drawn. Visitors have the same switch under Layers.
- **Only what the site shows is published.** The map tiles carry each plant's name, family, accession number, year planted, place and size, and the mulch paths. The records as downloaded stay out of the repository. A separate file with the outline and path names was dropped before publishing, because the site never read it.
- A notice beside the tiles, the README and the license all say that this data belongs to the Arnold Arboretum of Harvard University, is used with permission and is not covered by the MIT license.

### Landmarks

- **Mission Church** has both spires, the crossing dome, the rose window and the arched front. Heights come from the 2021 laser points. The shapes, stone and openings follow photographs. Hidden sides are estimated.
- **Also modelled by hand:** the boathouse and pavilion, Forest Hills station with its clock tower and the north entrance, Stony Brook, Roxbury Crossing, the bus shelter at Jackson Square, the brewery stack, the Hunnewell Building and the Arboretum's main gate.
- **Checked, and left to the general rules:** Brigham Circle, Hyde Square, Green Street station, Parker Hill and McLaughlin Playground, the Southwest Corridor Park, Casey Arborway, Bussey Hill and Peters Hill. Streets, paths, trees and buildings there match the records. No special parts were invented for them.
- **Shop and house colours** on 158 buildings now follow photographs. These fronts had no usable photograph and keep an estimate: Nehar Shalom, Miss Laura's, Ercolini Insurance, Italian Pizza and Subs, J.J. Foley's, Voices of Liberation, Pure Dental, Beth Israel Lahey, Stop & Shop, Walgreens and TGI Fridays.
- **The size and bar pattern of the Arboretum gate are estimated.** Its position is the opening in the City's surveyed wall.

### Garden and retaining walls

- The City model gives most walls one flat top for their whole length. On a slope that made some of them many metres too tall. Every wall was rebuilt to follow the ground, with its height read from the laser survey.
- Only about 27% of the walls had enough laser points on top. The rest get a plain height of half a metre above the higher side, which is an estimate.

### Brookline

- 5,144 buildings beside Jamaica Pond and the Riverway come from MassGIS outlines, with ground, eave and roof heights from the 2021 laser survey. They have a plain gable or a flat roof and estimated colours. The files mark them as lower detail and the About panel says so.
- There are no single trees on that side beyond the map box, only the tree texture.

### Water

- Jamaica Pond and the larger ponds show a true mirror picture of the light version of the world, drawn from below the surface at half size. It is left out high above the pond, where it hardly shows. Only the pond the viewer is at gets one.
- Reeds and boats are not drawn yet.

### The railway

- Tracks come from OpenStreetMap, with their heights from laser points on the track bed. The walls of the Southwest Corridor cut, the tunnel mouths, platforms and the 134 wire frames were found in the same survey.
- Wires, ties, the third rail and the pattern of the black wall panels are drawn from photographs.

### Arboretum plants

- Each plant is drawn with the shape of its own kind, and leaf, flower and autumn colours follow the date for that kind. The dates are typical for Boston, not a forecast. Lilacs flower from about May 3 to May 30.

### Gaps that had been hidden

- Phase 4 closed gaps by drawing the surfaces around them from both sides. That hides a gap without correcting the shape. Counted again with nothing hidden, 71 buildings had one, not 67.
- 36 were corrected properly: missing backs of gables, open ends of roofs, wall tops behind cornices, and parapets that stopped short. That covers all landmarks and everything on Centre Street, South Street, Hyde Square and Brigham Circle.
- 36 ordinary houses elsewhere are still only hidden. `DATA_REPORT.md` lists each one by address.

### Quality levels

- The page starts at a level chosen from the name of the graphics chip. An M1 laptop starts at Low and stays there unless the visitor asks for more, because by estimate only Low is smooth there in every view. Later or larger chips start at Medium. Where the browser hides the name, the page starts at Low and works up from the frames it measures.
- At High, the page first gives up some sharpness, down to one pixel per point, before it leaves that level. Since phase 13 stronger chips start on High, see below.
- Visitors can choose a level themselves under Layers.

## Live trains, buses, bikes and weather (phase 6)

### What is real and what is drawn

- **Real:** which vehicles are running, their route, destination, number, position, next stops, how full they are, alerts, bikes and docks, the weather report, and the places of the sun, moon, planets and stars.
- **Drawn:** the shape of every vehicle, what a dock looks like, the tunnel walls, and how the weather looks. Each card says so.
- **Vehicles are shown only in live time.** At any other hour or season nothing moves on the roads or rails, because there is no record to show. No simulated traffic was added.
- **Nobody is shown on board.** The card gives the MBTA's own words for how full a vehicle is.

### Movement

- **Every vehicle is shown 20 seconds late.** Reports come about every 10 seconds. Drawing a little in the past means the page moves a vehicle between two places it was really reported at, instead of guessing ahead. The card says so.
- Vehicles follow the MBTA's own route shape, or the surveyed track for trains. A bus more than 45 m from its route, or a train more than 90 m, is shown where it was reported instead.
- After a late report a vehicle catches up at no more than 22 m a second above its own speed, so it does not jump. Two buses that would overlap at a stop are moved apart along the road.
- A position older than 90 seconds is faded and the card says when it was last heard. After 10 minutes the vehicle is taken off the map.
- A train that is underground is hidden from the street. A visitor who sits inside goes on through a plain dark tunnel.

### Estimated

- The commuter rail feed does not say how long a train is or which track it is on. Six coaches with the engine at the outbound end are drawn, on the track that fits its direction.
- Vehicle sizes come from Wikipedia, read December 27, 2026. Colors come from openly licensed photographs, listed below. **No operator logos are drawn.**
- Ice on the ponds: no source reports it. Ice is drawn in January and February when snow lies and it is below freezing.
- Rain and snow strength follow the words of the report, such as "Light Rain". Puddles, wet streets and plowed lanes are a general pattern, not a record of one street.
- Snow depth comes from the Open-Meteo model for this neighborhood, because the airport report does not give it.

### Weather sources

- Logan Airport (KBOS) is the nearest official station, about 10 km away. When it does not answer or its report is old, the Open-Meteo model is used and the card names it. With neither, the page shows a plain sky and says so.

### No key in the page

- The page works without an MBTA key. `proxy/worker.js` is there for crowded networks, and runs on Cloudflare's free plan since phase 9. It keeps the key on the server and passes on only the four feeds the page uses.
- The MBTA counts by internet address and by whole minute, and a page cannot read how much is left. So each page slows down when it is refused (to 60% of its speed, at least once a minute), waits for the next minute, and speeds up again a little after each quiet minute. The numbers come from `tools/share.mjs`, which runs this code for up to 40 people at once.
- The page asks the MBTA first and the proxy only when its network is full. Asking the proxy first would use up a free plan with visitors who do not need it.
- When updates come less often, vehicles are drawn further behind the clock (up to 75 seconds), so they still move and do not stop and jump. The card says how far behind.

## Interface, colored maps and walking (phase 7)

### Fixed from phase 5
- **Houses facing the wrong street.** The street in each address was read from field names that do not exist in the City file, so every house faced its nearest street. The names are right now, and the pipeline stops if fewer than 1,000 are read. All houses were rebuilt.
- **Tunnel mouths and Forest Hills.** Mouths now sit at the height of the track, and the gravel no longer covers the outermost rails.
- **Dots of light in the trees.** The step that lays down depth covered more of each leaf than the step that colors it, so pale things behind trees showed through as dots. Both now agree.
- **Speed of plant close-ups at High.** Distant shadows are cast by every second leaf, thick woods use the finest shape for the nearest 60 trees only, and corner shading takes 8 samples instead of 12. The rhododendrons went from 17.2 to 15.5 ms and Hemlock Hill from 17.8 to 16.2 ms. In phase 8 the finest shape went to the nearest 40 or so trees, and close shadows in thick woods are redrawn every third frame while moving: 14.9 and 16.0 ms.
- **A white line across shop windows.** A ray exactly level with the eye divided by zero. It showed at some screen heights only.

### Low quality
Low is what an M1 laptop and many phones start with, so it was compared side by side with High. It now has soft shade where walls meet the ground, blades of grass nearby, finer trees farther out, and wires that are never thinner than a pixel. Trees drawn as pictures have a lit and a shaded side at every level.

### Colored maps
- On a colored map the light is fixed, from the northwest and without haze, whatever the hour. Otherwise the same year would look different at noon and at night.
- Trees are hidden, except on the tree map, which shows only trees with a recorded name.
- **Year built** runs from dark blue to light yellow, so older is always darker. The lightest color has little contrast with white paper, so each color can also be pressed in the list to see it alone.
- **Land use, zoning and tree colors** were tested for red, green and blue color blindness. Every pair can be told apart, and the names are always beside the colors.
- The colors of MBTA lines are used only for transit.

### Search
Everything it needs is one file of 103 KB, read when search is opened. No address or name leaves the browser. It forgives one or two wrong letters.

### Walking
Walls, steps and porches are read from the shapes that are drawn, so what can be seen is what can be felt. Eye height is 1.65 m. A walker cannot enter buildings or water, drop more than 1.6 m, or step up more than 55 cm. Speeds and the camera were changed in phase 10.

### Links
A link holds the camera to the centimeter, the time to the minute, and the layers. It holds nothing about the visitor. A broken link opens the map at the start.

## People and boats, and the review rounds (phase 8)

### Simulated, and labelled so

- **People** walk, run and cycle on recorded ways only: OpenStreetMap's sidewalks, crosswalks and paths (311 km). (Since phase 10 there are also simulated cars and cyclists on the streets, see below.) `pipeline/walks.py` shifts each line by up to 2 m so that nobody passes through a tree, a pole or a wall.
- **How many** are out is an estimate, not a count: about one person for every 260 m of quiet sidewalk at the busiest hour, up to ten times that near shops and stations, fewer at night, in winter, in rain and in snow. Runners keep to the path around Jamaica Pond and to other park paths, cyclists to paths open to bikes.
- **Nobody is real.** Faces, clothes, hair and skin are drawn by lot.
- **In live view** a simulated person fades away before a real bus reaches the crosswalk they are on.
- **The dock** at the boathouse stands where OpenStreetMap has it. Its height and planks are drawn.
- **Boats** lie at the dock from Patriots' Day (third Monday of April) to Halloween, the season given by [Boston University](https://www.bu.edu/2010/jamaica-pond-jewel-in-the-emerald-necklace/). They go out from noon on weekdays and from 10 on weekends until sunset, and not in rain. Published hours differ by year. Three sailboats and three rowboats are out, which is a drawing and not a count.
- All of it can be switched off under Layers.

### Drawn in phase 8 without a record behind it

These make a surface look like itself. None of them says where a real thing is, and no card mentions them.

- **Road repairs, tarred joints and utility covers.** No open record gives their places.
- **Fallen leaves** on grass and pavement. They start in late September, peak in mid November, and a few last until spring.
- **Summer growth on bare ground.** The infrared photograph was taken in early spring. Planted ground that reads bare then is shown growing in by summer, which is an estimate.
- **Parked cars** now stand on one side of streets 5.6 to 8.2 m wide, where before there were none. All 11,763 parked cars are simulated.
- **The inside of railway tunnels:** concrete walls and dim lamps. The mouths themselves are where the records put them.
- **Shop windows** after closing are lit by the street lamps outside.
- **Weathering** on the Soldiers' Monument, and marks on birch bark.
- **Land beyond the map:** tree crowns are a texture. How much of each spot they cover comes from the land cover record, but no crown there stands for a real tree. Inside the map every tree has a record.
- **Pond ripples** are drawn, and get stronger with the wind. Reflections are computed from the scene.

### The three review rounds

Twelve fixed cameras (`cameras.json`) at 1600×900 on High, and three of them at phone size on Low. Every picture was scored from 1 to 10 for realism, light, accuracy and composition, and everything under 8 was fixed before the next round. The scores were given by eye, and each round was judged more strictly than the last. That is why a camera can end one round at 8 and start the next one lower. Pictures from before and after each round are in `docs/review/phase8/`.

| Camera | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Aerial of the whole area | 6 → 8 | 7.5 → 8 | 7.5 → 8.5 |
| Jamaica Pond | 7 → 8 | 8 → 8 | 7.5 → 8.5 |
| Monument Square | 7 → 8 | 8 → 8.5 | 8.5 → 8.5 |
| Triple decker street | 6 → 8 | 7.5 → 8 | 8 → 8 |
| Mission Church | 6 → 8 | 8 → 8 | 8 → 8 |
| Parker Hill toward downtown | 7.5 → 8.5 | 8 → 8.5 | 8.5 → 8.5 |
| Hyde Square | 7 → 8 | 8 → 8 | 7.5 → 8 |
| Forest Hills | 7.5 → 8 | 7.5 → 8 | 8 → 8 |
| A train in the Southwest Corridor | 5.5 → 8 | 7.5 → 8 | 7 → 8.5 |
| The Arboretum | 6 → 8 | 8 → 8.5 | 8.5 → 8.5 |
| A rainy night street | 7 → 8 | 7.5 → 8.5 | 8.5 → 8.5 |
| A snowy morning | 8 → 8 | 8 → 8.5 | 8.5 → 8.5 |
| Phone: monument, pond, Hyde Square | not scored | 8, 8, 8 | 8, 8.5, 8 |

- **Round 1:** trees stand at their measured height (their leaves had reached past it), distant tree pictures no longer cut off branches, light and haze were rebalanced, the monument got real stone joints, and the tunnel mouths got an inside.
- **Round 2:** walls stored twice no longer cover windows (this affected houses with porches), asphalt and lawns got wear and variety, snow lost its straight seams, wet streets reflect the lamps, clouds gather in fields, and a see-through line along the pond's shore was closed.
- **Round 3:** the land beyond the map got tree crowns that match the mapped trees in summer and fall, the pond got wavelets with crests, roads got visible repairs, and the train camera shows a real train.
- **The train in the train picture is real.** The camera tool replays the feed recorded in the rush hour of Monday, December 28, 2026, and waits for an Orange Line train to come by. The light in that picture is a June afternoon, not the light at the time of the recording.

## Snow, night and publishing (phase 9)

- **Snow outside live view is a picture of the season.** Choosing Winter covers roofs, ground, branches and distant woods from mid December to early March. It is not a record of that day, and the switch under Time says so. In live view only the reported snow depth is shown.
- **The moon lights the night.** It stands where it really was and is as bright as its height, phase and the clouds allow. It casts the shadows once the sun is down.
- **The glow of the sky is a choice.** Low clouds and haze over a city do send light back, but no measurement for these streets was used. The glow is set so that a path can be followed, and it fades with height, in rain and at dusk.
- **No lamp was invented.** OpenStreetMap has 37 lamps here. 27 are already in the City's list within 1.5 m, and 10 stand on Brookline streets outside the detailed area, so none was added. Lamps on short park posts now throw their light a little wider, as such lamps do.
- **A pale wedge and stripes on the pond** showed on tall, phone-shaped screens in the opening view. The corner shading took rounding steps in the depth of far, flat water for real corners. Depth is now worked out more exactly, and steps too small to be measured at that distance are ignored.
- **Before publishing, the whole git history was searched**, not only the current files: 1,886 versions of files. No key, token, email, owner name, mailing address or reference photo was found in them. The checks were then run on a build from a fresh clone.
- **The MBTA key is a secret at Cloudflare.** It is not in the code, in the settings of the repository or in anything a browser receives. If the proxy does not answer, the page asks the MBTA itself for the next five minutes before it tries the proxy again.
- **The code is under the MIT license, the data is not.** See the README.

## Walking like a game (phase 10)

### Walking, running and the camera

- **Third person is the default**, and the last choice is remembered on the device. V or the View button changes it, in 0.55 s, along a smooth curve. With reduced motion switched on it changes at once.
- **Speeds:** 2.2 m/s for a walk and 6 m/s for a run. Reaching a run takes about 0.4 s and stopping about half a second. Steep slopes and stairs slow the walker down by up to about half. Backward steps in first person are a little slower.
- **Nobody passes through anything while running.** A step is cut into pieces of 12 cm at most, and each piece is checked against the same walls, trees, poles, fences and parked cars as before.
- **A run waits for the streets.** If the block ahead has not arrived, the walker slows down in time and stops at its edge until it has. With a normal connection this is hard to notice.
- **The camera** follows about 5 m behind. A ball of 20 cm is moved from the character to the camera, and where it meets a wall, a trunk or the ground, the camera stops short of it. Where a bank behind leaves no room, the camera rises over it. It stays above the water of the pond.
- **Leaves do not stop the camera.** With crowns treated as solid, the camera was pushed into the character's back on every street with trees. Instead, the leaves between the camera and the character thin out. Trunks and thick bushes still stop it. The thinning is a second version of the leaf shader, in use only while somebody walks in third person, because it costs 1 to 2 ms in thick woods.
- **A drop** of up to 1.6 m is now a short fall. Before, the walker slid down at once.

### The character

- **An original person,** shaped in code from soft volumes and not from a downloaded model or a portrait. The shape is made in the background before the first step, so the picture does not stop for it. There are six looks. Their names are colors from the area: Brick, Pond, Moss, Lilac, Slate and Mustard.
- **The clothes follow the day shown:** coat, hat and boots from November 10 to April 4, light clothes from May 28 to September 21, a hooded sweater between. In live view the measured temperature decides instead: a coat under 8 °C, light clothes from 20 °C.
- **Feet are placed, not played back.** Each foot is set on the ground, a step or a slope and stays there until it lifts, so stairs, slopes and turns need no separate recordings. While a foot is down it slips by about 6 cm/s at a walk of 2.2 m/s and about 13 cm/s at a run of 6 m/s (medians, measured at the joints).

### Simulated cars and cyclists

Every moving car and every cyclist is simulated. Only MBTA vehicles in live view are real. The About panel says so, and so does the card that opens when one is clicked. They carry no route number, line color or label. They can be switched off under Layers.

| What | From a record | Estimated or by lot |
|---|---|---|
| Where a lane runs | Streets, one way streets and number of lanes from OpenStreetMap, the edge of the paving and the painted middle line from the City | The exact place of a lane between them |
| Traffic lights | Which corners have one (OpenStreetMap) | How long a light stays green: 19 s, then 3.5 s of yellow and 2.2 s with all sides on red. The City publishes no timing |
| Stop signs | Those in OpenStreetMap, and only those are drawn | At a corner without a recorded sign the smaller street stops, and equal streets take turns. No sign is drawn there |
| How busy a street is | Cars on an average day, from the state's counts in the City's street file | How a day spreads over its hours: a usual city pattern with two rush hours, or one long afternoon on weekends |
| Bike routes | The City's bike network | How many people ride. Fewer in the rain, in snow and in winter |
| Cars | | Shape, paint, speed and every turn |

- **How many at most:** 45 cars and 7 cyclists within 280 m on High, 30 and 5 within 230 m on Medium, 14 and 2 within 170 m on Low. The full number is reached only near busy streets in the rush hour. At 3 in the morning there is about one car.
- **They appear and leave out of sight:** behind a building, far away or behind the viewer. None was seen to appear in the tests.
- **Parked cars make way.** Parked cars are drawn by lot, streets are measured. Where the drawn cars left too little room on a main street that is wide enough for two lanes, 405 of the 11,763 parked cars were taken out.
- **Real buses come first.** A bus follows its own reports and cannot wait for a drawn car. So the simulated lights favor it, and a simulated car that it is about to run into is taken away.
- **The network:** 196 km of lanes, 3,524 turns, 133 corners with signals and 134 recorded stop signs. A street too narrow for two cars beside the parked ones carries cars one way only (255 pieces of street).
- **Streets without traffic.** 364 pieces of street lie outside the drawn paving, most of them in Brookline, where the City's ground plan ends. They have no moving cars, and neither do 20 pieces with no room for one.
- **A check that uses another source:** the City's street file, which played no part in making the lanes, gives the same direction on 97.7% of the length of one way streets. The two sources disagree on a few small streets, such as Cedarwood, Chilcott, Hyde Park, Shandon and Alveston. The site follows OpenStreetMap there.

### People

- **There are more people** around Centre Street, the stations and the pond. The number stays an estimate, as in phase 8. They still use only recorded sidewalks, crosswalks and paths.
- **They wait** at a crosswalk for the light or a gap, and cars wait for them. They step around the visitor by up to 1.8 m and never come closer than half a meter.

### Older faults found on the way

- **A hole at Jackson Square.** Under the open bus shelter at 245 Centre Street there was no ground, so a walker saw the sky below. The paving there now has the height of 59 measured points around it.
- **Starting a walk over the pond or inside a building** put the walker in the water or in a wall. The walk now begins at the nearest dry, free spot within 600 m.

## A clearer city, and things to do (phase 11)

### Sky, light and color

- **Clouds are drawn, not recorded.** In live view their amount follows the reported cover and rain. At any other time the date picks a sky, so a day always has the same one, with more thin high clouds toward sunrise and sunset. They are followed through a layer 1,150 to 2,850 m up, and painted a thin slice at a time, because the whole sky at once would take far too long. They drift with the wind and lay their shade on the ground.
- **The light in the shade** was compared with photographs of the neighborhood (listed below). Asphalt in the shade was measured in them at about 50, 55, 63 (red, green, blue, of 255). Before, it came out here at 22, 32, 50, which is too dark and too blue. It is now 37, 45, 60. A photograph is exposed for its own scene, so this is a guide and not a measurement.
- **Haze begins farther away.** On a clear day the first 60 m have none.
- **Leaves seen exactly from the side** are left out, because they drew thin lines across the crowns.

### Houses and streets up close

- **Siding, trim, doors, lanterns, railings, mailboxes, bins and foundations of brick or rubble** follow the type and age of a house, as the windows did before. They are not records of that house. Bins stand only on level ground.
- **Rooms behind the windows** are furnished by lot. How many are lit follows the hour: most in the evening, few after midnight. That curve is an estimate.
- **Shops light up by their recorded hours.** 221 places have hours in OpenStreetMap that could be read for certain. A place with "by appointment", a season or no hours counts as not recorded. Its lights follow the usual hours of its kind, and its card gives no hours.
- **Cracks, patches, drains, salt and tire marks** on the roads are drawn, as in phase 9.
- **Clean junctions.** 2,996 gaps of no width between two road polygons are closed. They showed as white slits across driveways and corners. Stone faces were added along pond edges where a path meets the water.
- **Traffic islands.** The City records 229 of them in the same file as its roads, and until now they were paved over by mistake. The planted circle in Hyde Square, the islands beside it, the medians of the Arborway and the greens in the middle of some dead ends were missing, and 245 parked cars stood on top of islands. They now have their curbs. Whether one is planted or paved follows how green it is in the aerial picture. Simulated traffic goes around them, and people step up onto them where a crosswalk passes over one.
- **Trunks stand beside the street, not in it.** 2,562 trunks stood in the roadway. The laser survey finds the top of a crown, which often leans over the street, and a listed point can lie a step off. 2,457 of them moved to the nearest curb, by 0.7 m on average and never more than about 5 m. 105 tops that lie farther out, or would share their place with another trunk, were part of another crown and are no longer drawn as trees.
- **Moved to where they can stand.** 175 hydrants, 15 bins, 20 benches, 60 bike racks and 4 post boxes had a recorded point in the roadway. They now stand at the nearest point of the sidewalk.

- **Traffic lights stand at the corners.** The City's list of signals marks the middle of each junction, and until now one post was drawn at that point, in the middle of the street. Now a post stands at the curb beside every approach and another one across from it, and each light shows what the lanes it faces have to obey. Mast arms over wide streets and walk signals are not drawn.
- **Bus stop signs stand on the sidewalk.** The MBTA records where the bus stops, so 120 of 267 signs stood in the street or right at its edge. They moved to the curb beside it, by 1.9 m in the middle and 7.7 m at most. 8 stop signs, 25 lamps, 3 utility poles and 5 smaller things moved for the same reason. A check now looks for anything upright in a roadway and finds none among 94,621.

### Signs and small things on the sidewalk

| What | From a record | Estimated |
|---|---|---|
| 2,614 name signs for 598 streets, on 1,307 posts | The names and which streets meet (City), the poles they hang on where there is one (City) | Which corners carry a sign, and the exact spot of its post |
| 969 one way signs | Which streets run one way | Their exact spot |
| 613 posts with traffic lights at 126 junctions | Which junctions have lights (OpenStreetMap; the City lists 95 of them), and the lanes that lead there | How many posts there are and where along the curb they stand |
| 267 bus stop signs, 27 station signs | Stops, routes and station doors (MBTA) | Which way they face |
| 55 "BUS ONLY" marks | The bus lanes (City) | Their spacing. No red paint is drawn, because no record says where it is |
| 2,254 curb ramps | Their place (City) | Their exact shape |
| 4,511 openings around street trees | The trees (City, or found by the laser survey) | Their size |
| 34 bus shelters, 44 café tables, 35 picnic tables, 23 fountains, 7 book boxes, 18 boards, 8 repair stands | That they are there, and where (OpenStreetMap) | Their look and which way they face |

Brookline's street signs look different and are not drawn. The signs in the map carry no more than a name, so none can be mistaken for a rule that is not on record.

### Walk, bike, drive and drone

- **One bar, four ways to move.** Each starts from where the visitor is. The bar is at the bottom, so that one thumb reaches it on a phone.
- **Coming down from the air** always ends on the nearest sidewalk or path, looking along it, so nobody lands in a back yard, on a roof or in the pond. In open country the spot itself will do. Outside the neighborhood it is the nearest street inside it, and the page says so.
- **The car** is a made up one and copies no maker. It turns, grips and brakes as an ordinary car does: from 30 mph it stops in 32 feet, and it reaches 30 mph in 4 seconds. Rain and snow make it slip. Where the streets ahead have not loaded, it slows down.
- **Nothing solid lets the car through.** 14,544 driven steps from 24 places went through no wall. It brakes by itself for people, so nobody is ever hit. Trains stop it. Simulated cars see it, wait for it and leave it room: in the test no two cars touched.
- **There is no score and no penalty** for driving against the rules.
- **The bicycle** can be the visitor's own, or a blue one from any Bluebikes dock. Both are drawn, not copies of a real model, and carry no logo. In live view a dock shows as many bikes as it really has. At other times half of its places are filled, which is a guess, and the About panel says so.
- **The drone** flies up to 420 m above the ground and to the edge of the map, and passes through nothing solid. It is a way to look around, not a guide to the rules for real drones.

### Discover JP

- **Twenty four places with a short story each.** Every story rests on the sources linked under it: the Jamaica Plain Historical Society, the Boston Landmarks Commission, the City, the Arboretum and others.
- **The stamps and the poster** are original drawings. What has been found stays in the browser and nowhere else.

### Run the Pond, the guided flight and photo mode

- **The run** is 1.46 miles (2,348 m), the shortest closed way around the water on the paths in OpenStreetMap. Times stay in the browser.
- **The guided flight** takes 90 seconds and shows six views in one year. Any touch ends it and sets the visitor down there.
- **Photo mode** can set weather, time and season freely. The page says that such weather is drawn.

### Sound

**No recording is used.** Everything heard is worked out in the browser from noise and simple tones, so there is no list of outside sources: wind, rain, water, traffic, trains, footsteps, the bicycle, the car and the drone, the horn and the bell, the bells of Mission Church, and ten kinds of birds in the months and hours when they are usually heard. The birds are imitations. Three calm pieces of music were written for this map, as chords and melodies in [src/play/music.ts](src/play/music.ts), and are played by a soft piano made in the same way. Effects and music have a switch each. Nothing plays before the visitor's first touch.

### What was tried and not kept

- **Rough edges on clouds from fine noise alone** left loose crumbs around them. The clouds now have a firm outline with round heaps and a flat, shaded base, and are followed in short steps only where there is cloud.
- **Darker shade for more contrast** looked strong at first and was wrong beside the photographs.
- **Red paint on the bus lanes** was left out for lack of a record.

### Photos opened in phase 11

Used only to judge light, color and the look of street signs. None is in the site or the repository. All are on Wikimedia Commons. Google Street View was not used.

| Photo | Date | Licence | Author |
|---|---|---|---|
| [St. Alphonsus Street - Boston](https://commons.wikimedia.org/wiki/File:St._Alphonsus_Street_-_Boston.jpg) | 2024-05-11 | CC BY-SA 4.0 | Farragutful |
| [Hanover Street (North End, Boston) street sign](https://commons.wikimedia.org/wiki/File:Hanover_Street_%28North_End,_Boston%29_street_sign.jpg) | 2019-11-30 | CC BY-SA 4.0 | David Adam Kess |
| [Galway House restaurant in Jamaica Plain, Boston July 2026](https://commons.wikimedia.org/wiki/File:Galway_House_restaurant_in_Jamaica_Plain,_Boston_July_2026.jpg) | 2026-07-12 | CC BY 4.0 | 4300streetcar |
| [Poor Clare Monastery, Jamaica Plain, Boston](https://commons.wikimedia.org/wiki/File:Poor_Clare_Monastery,_Jamaica_Plain,_Boston.jpg) | 2025-06-24 | CC BY-SA 4.0 | Kenneth C. Zirkel |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (34)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2834%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (35)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2835%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (37)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2837%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (48)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2848%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (56)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2856%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Plain, Boston, MA, USA - panoramio (1)](https://commons.wikimedia.org/wiki/File:Jamaica_Plain,_Boston,_MA,_USA_-_panoramio_%281%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Plain, Boston, MA, USA - panoramio (2)](https://commons.wikimedia.org/wiki/File:Jamaica_Plain,_Boston,_MA,_USA_-_panoramio_%282%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (10)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2810%29.jpg) | 2011-12-29 | CC BY-SA 3.0 | DPic |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (15)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2815%29.jpg) | 2011-12-29 | CC BY-SA 3.0 | DPic |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (3)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%283%29.jpg) | 2011-12-29 | CC BY-SA 3.0 | DPic |

## The opening film (phase 12)

### Why the old opening stuttered

Measured on a MacBook Air M5 in a window of 1470 by 836 points on its Retina screen, with the browser's own performance log.

1. **A change of quality in mid flight.** The page began on Medium and moved up to High after 9.5 seconds. The picture grew from 1470 by 836 to 2573 by 1463 pixels and twelve shaders were built again while the camera moved. That was the freeze of 283 ms, with another of 100 ms after it. Each later step down in sharpness cost 67 ms.
2. **High was too heavy for that view.** About 1,600 trees in their full shape took 9 ms of the 16.7 there are, the near map tiles 4 to 10, the reflection in the pond 2 to 7 and the distant trees 4.
3. **Tiles and shaders arrived in sight** for the first 3.3 seconds.

Shadows, clouds, people and cars were not the cause. The camera was already moved by elapsed time.

### The film

- **It is this world and nothing else.** [tools/film.mjs](tools/film.mjs) draws 720 pictures, one at a time and at twice the size, and only then makes a film of them, so none can be missing. It lasts 12 seconds at 60 pictures a second.
- **One camera.** [src/ui/film.ts](src/ui/film.ts) holds the path as one smooth curve that starts and ends at rest. The film and the live page both ask it where the camera is, so they cannot drift apart.
- **An evening in June**, with a low sun and light wind. The clouds are drawn, and the sailboats are the simulated ones. No live weather is claimed: the page shows today's weather only after a press on **Explore JP**.
- **Sizes.** Desktop 1920 by 1080, 9.0 MB. Phone 810 by 1440, 4.3 MB. Four still pictures between 0.1 and 0.3 MB. A tiny blurred first picture is inside the page itself and stands there before anything has loaded.

### From the film to the live world

- The world loads behind the film, in a small picture so that the film keeps the computer's attention. When all is there the page times ten hidden pictures and chooses a sharpness that leaves room to spare. The quality level never changes while somebody is watching the opening. If pictures come late in the glide after it, the picture may lose some sharpness, which cannot be seen as a jump.
- The sun, clouds, boats and water stand in the live world as in the last picture of the film. The test finds a shift of 0 pixels and a difference in color of about 1 step of 255.
- If the world is late, the last picture stays and drifts slowly. If the film cannot arrive in time, the still picture takes its place.
- A press on a button is taken up at once. The camera then leaves from where it is and glides, and a change of light waits until the new light runs evenly behind the old picture.

### Trees far away

A distant tree is a flat picture. It used to look up its shadow as if it were flat, which made it darker than the full tree it replaces. It now looks the shadow up on a round crown and is brightened to match, within about 5 steps of 255 in January, June and October and with a low sun. This allows fewer full trees, but only while the camera is flown for the visitor: in the opening and on the guided flight. Walking, driving and the drone look as before.

### The guided flight

Each stop is prepared in the dark between two scenes. The page times the start, the middle and the end of the coming glide and sets the sharpness for the slowest of the three. The scenes are therefore a little softer than before on a Retina screen, at about one pixel for each point, and even.

### Frame times before and after

All in milliseconds, in Chrome, with the production build. 16.7 is 60 pictures a second, the most this screen shows.

| | Average before | Worst before | Average after | Worst after | Over 20 before | Over 20 after |
|---|---|---|---|---|---|---|
| Laptop | 17.1 | 166.6 | 16.7 | 16.8 | 20 | 0 |
| Processor slowed four times | 18.7 | 300.0 | 16.7 | 16.8 | 57 | 0 |
| Phone size, 390 by 844 | 16.9 | 166.7 | 16.7 | 16.8 | 12 | 0 |
| Guided flight | 18.8 | 716.6 | 16.7 | 33.4 | 393 | 12 |

Before is the first 28 seconds of the old opening. After is the live part that follows the film. The film itself has its own count: at most 1 of 720 pictures was dropped, in the first half second, while the camera is still at rest. At the moment of the handover one picture stays for about 40 to 60 ms, while both pictures stand still. The 12 slower pictures of the guided flight are all in the woods at Willow Pond.

**What is not known.** A real phone and an older Mac were not at hand. A slow processor was simulated, a slow graphics chip was not.

**What it costs.** The film adds 9.0 MB to a first visit, or 4.3 MB on a phone. The still picture and the page come first: at 50 Mbit a second the still shows after 0.3 seconds and the film runs from 0.4. At 10 Mbit the film still plays without a pause, and the live world follows after about 30 seconds.

## Before publishing round 2 (phase 13)

### High had been measured at too few pixels

The speed test opened its page as if on a screen with one pixel for each point. The numbers for High up to phase 11 therefore belong to a picture of 1440 by 900. On a Retina screen High draws 1.75 pixels for each point, 2520 by 1575, which is three times as many. The test now opens a Retina page, and [DATA_REPORT.md](DATA_REPORT.md) has the new numbers. At that full sharpness only two of the fourteen standard views on the M5 stay within 16.7 ms. Medium and Low never draw more than one pixel for each point, so their numbers stand.

High is not made plainer to fit. Someone who chooses High in the settings gets all of it, and the settings also offer Automatic.

### Automatic quality

It used to look at the average of a few seconds, and each change of sharpness built the picture's buffers again, which cost a frame or more. Now:

- **Sharpness costs nothing to change.** The picture is drawn into a part of buffers that keep their size. Drawing into a part takes as long as drawing into buffers of just that size.
- **It looks at every frame.** Four late frames in half a second, and the next picture has fewer pixels, by as much as the lateness asks for. After a good while it tries a few more. A step up that turns out too much is taken back, and the next try waits longer.
- **A change of level builds no shader while somebody is watching.** Edge smoothing, soft shadow edges and corner shading are built into the shaders, so these stay as they are until the visitor chooses a level by hand. Trees change to their new distance step by step.
- **It knows when pixels do not help**, as with a slow processor or a battery saver that holds 30 frames a second, and then gives the sharpness back.
- **While the camera is carried**, as on the guided flight, the level stays as it is, and High may go down to three quarters of a pixel for each point. A softer picture is hard to see in motion, a late one is not. This matters on a hot computer.
- **Strong chips start on High** at 1.15 pixels for each point, instead of on Medium. Nothing goes above 1.5 without being asked, because the difference can hardly be seen.
- **Shaders of things not yet in sight are built ahead**, one in a frame, so that the first step into the street does not wait for them. The walker's clothes are made in the background as soon as something can be seen. Pressing Walk in the moment the page has loaded used to hold the picture for 0.58 s, now for about 0.15 s, most of it the browser opening the sound device.

`tools/pace.mjs` tries this on eleven made-up devices, and `tools/auto.mjs` measures the real page in a real window.

### Small additions

- **This looks wrong** stands on every building and shop card. It opens a new report on the project's GitHub page with the name of the place, a link to the view and the time on the map filled in. The visitor reads it there and sends it. It says that reports are public and asks for no names of residents and no photos by others. The map itself sends nothing.
- **Data saver.** With data saver or reduced motion turned on, or on a very slow connection, the film is not loaded. The still picture stands in its place.
- **Sound, music and film** are listed one by one in [public/licences/media.txt](public/licences/media.txt), with where they come from and under what terms.

## Reference photos for phases 5 and 6

### Photos opened in phase 5

<!-- photos: written by pipeline/photolist.py -->

#### Landmarks, from Wikimedia Commons

Every photo below was opened. The second line under each heading says what it was used for. A search brings up some pictures that show something else; those were looked at once and not used.

**Mission Church**

Shape of the spires, dome and front, stone and openings

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Boston Our Lady of Perpetual Help Loewe 9584 20190501](https://commons.wikimedia.org/wiki/File:Boston_Our_Lady_of_Perpetual_Help_Loewe_9584_20190501.jpg) | 2019-05-01 | CC BY-SA 4.0 | Karlunun |
| [Boston Our Lady of Perpetual Help Mensch 9586 20190501](https://commons.wikimedia.org/wiki/File:Boston_Our_Lady_of_Perpetual_Help_Mensch_9586_20190501.jpg) | 2019-05-01 | CC BY-SA 4.0 | Karlunun |
| [Boston Basilica interior 02](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_02.jpg) | Taken on 11 May 2024 15:43:42 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 12](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_12.jpg) | Taken on 11 May 2024 15:42:54 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica 01](https://commons.wikimedia.org/wiki/File:Boston_Basilica_01.jpg) | Taken on 11 May 2024 14:48:11 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica 02](https://commons.wikimedia.org/wiki/File:Boston_Basilica_02.jpg) | Taken on 11 May 2024 14:42:26 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica 07](https://commons.wikimedia.org/wiki/File:Boston_Basilica_07.jpg) | Taken on 11 May 2024 14:49:30 | CC BY-SA 4.0 | Farragutful |
| [Harvard T.H. Chan School of Public Health](https://commons.wikimedia.org/wiki/File:Harvard_T.H._Chan_School_of_Public_Health.jpg) | Taken on 11 May 2024 14:39:16 | CC BY-SA 4.0 | Farragutful |
| [Mission Grammer School](https://commons.wikimedia.org/wiki/File:Mission_Grammer_School.jpg) | Taken on 11 May 2024 14:41:21 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 05](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_05.jpg) | Taken on 11 May 2024 14:53:11 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 07](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_07.jpg) | Taken on 11 May 2024 14:55:11 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 10](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_10.jpg) | Taken on 11 May 2024 14:52:37 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 19](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_19.jpg) | Taken on 11 May 2024 14:57:39 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 21](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_21.jpg) | Taken on 11 May 2024 14:56:49 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 24](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_24.jpg) | Taken on 11 May 2024 15:03:56 | CC BY-SA 4.0 | Farragutful |
| [Boston Basilica interior 23](https://commons.wikimedia.org/wiki/File:Boston_Basilica_interior_23.jpg) | Taken on 11 May 2024 15:01:08 | CC BY-SA 4.0 | Farragutful |

**Brewery complex**

The stack and its lettering, brick

| Photo | Date | Licence | Author |
|---|---|---|---|
| [BreweryEntrance](https://commons.wikimedia.org/wiki/File:BreweryEntrance.jpg) | 13 April 2008 (original upload … | CC BY-SA 3.0 | Kittybreath at en.wikipedia |
| [Stony Brook at Boylston Avenue, 1898](https://commons.wikimedia.org/wiki/File:Stony_Brook_at_Boylston_Avenue,_1898.jpg) | 1898 | Public domain | Edward Sutton Dorr (1854–1937) |
| [New England Brewing Company, 1898 (cropped)](https://commons.wikimedia.org/wiki/File:New_England_Brewing_Company,_1898_%28cropped%29.jpg) | 1898 | Public domain | Edward Sutton Dorr (1854–1937) |
| [Haffenreffer-large](https://commons.wikimedia.org/wiki/File:Haffenreffer-large.jpg) | not stated | Public domain | not stated |
| [Barrelz](https://commons.wikimedia.org/wiki/File:Barrelz.jpg) | not stated | CC BY-SA 3.0 | not stated |
| [Representative Ayanna Pressley outside Bikes Not Bombs HQ May 2019](https://commons.wikimedia.org/wiki/File:Representative_Ayanna_Pressley_outside_Bikes_Not_Bombs_HQ_May_2019.jpg) | 2019-05-04 | CC BY 4.0 | 4300streetcar |
| [2010-05-01 Jamaica Plain 01](https://commons.wikimedia.org/wiki/File:2010-05-01_Jamaica_Plain_01.JPG) | 2010-05-01 | CC BY-SA 4.0 | Gareth Wyn Jones |
| [2010-05-01 Jamaica Plain 02](https://commons.wikimedia.org/wiki/File:2010-05-01_Jamaica_Plain_02.JPG) | 2010-05-01 | CC BY-SA 4.0 | Gareth Wyn Jones |
| [2010-05-01 Jamaica Plain 03](https://commons.wikimedia.org/wiki/File:2010-05-01_Jamaica_Plain_03.JPG) | 2010-05-01 | CC BY-SA 4.0 | Gareth Wyn Jones |
| [Bikes Not Bombs hub October 2025](https://commons.wikimedia.org/wiki/File:Bikes_Not_Bombs_hub_October_2025.jpg) | 2025-10-05 | CC BY 4.0 | 4300streetcar |
| [Wave bike rack](https://commons.wikimedia.org/wiki/File:Wave_bike_rack.jpg) | 15 March 2026 (according to Exi… | CC BY-SA 4.0 | IlPinguinoOSM |
| [Black wave bike rack at Sam Adams](https://commons.wikimedia.org/wiki/File:Black_wave_bike_rack_at_Sam_Adams.jpg) | 15 March 2026 (according to Exi… | CC BY-SA 4.0 | IlPinguinoOSM |
| [Long wave bike rack at the JP Brewery Complex](https://commons.wikimedia.org/wiki/File:Long_wave_bike_rack_at_the_JP_Brewery_Complex.jpg) | 15 March 2026 (according to Exi… | CC BY-SA 4.0 | IlPinguinoOSM |

**Roxbury Crossing station**

Platform, canopy, braces and entrance

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Roxbury Crossing train](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_train.jpg) | 2008-08 | CC BY-SA 3.0 | myself (User:Piotrus) |
| [Roxbury Crossing station](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_station.jpg) | 2008-08 | CC BY-SA 3.0 | myself (User:Piotrus) |
| [Roxbury Crossing platform](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_platform.jpg) | 2008-08 | CC BY-SA 3.0 | myself (User:Piotrus) |
| [Roxbury Crossing MBTA](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_MBTA.jpg) | 29 October 2009 (original uploa… | CC BY-SA 3.0 | Grk1011/Stephen at en.wikipedia |
| [Architecture detail at Roxbury Crossing station, July 2016](https://commons.wikimedia.org/wiki/File:Architecture_detail_at_Roxbury_Crossing_station,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Platform at Roxbury Crossing station, May 2014](https://commons.wikimedia.org/wiki/File:Platform_at_Roxbury_Crossing_station,_May_2014.JPG) | Taken on 27 May 2014 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA Orange Line 1408 approaching Roxbury Crossing station, February 2023 (vert…](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_1408_approaching_Roxbury_Crossing_station,_February_2023_%28vertical%29.jpg) | 2023-02-27 | CC BY-SA 4.0 | Aria1561 |
| [MBTA Orange Line 1408 approaching Roxbury Crossing station, February 2023 (hori…](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_1408_approaching_Roxbury_Crossing_station,_February_2023_%28horizontal%29.jpg) | 2023-02-27 | CC BY-SA 4.0 | Aria1561 |
| [Roxbury Crossing MBTA Orange Line Platform, May 2024](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_MBTA_Orange_Line_Platform,_May_2024.jpg) | 2024-05-14 | CC BY 4.0 | IliketrainsR211T |
| [Roxbury Crossing MBTA Orange Line Station, November 2024](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_MBTA_Orange_Line_Station,_November_2024.jpg) | 2024-11-24 | CC BY 4.0 | IliketrainsR211T |
| [Roxbury Crossing from the south side April 2025](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_from_the_south_side_April_2025.jpg) | 2025-04-25 | CC BY 4.0 | 4300streetcar |
| [Dedication plaque at Roxbury Crossing station](https://commons.wikimedia.org/wiki/File:Dedication_plaque_at_Roxbury_Crossing_station.jpg) | 2025-11-24 | CC BY 4.0 | 4300streetcar |
| [Roxbury Crossing station entrance August 2026](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_station_entrance_August_2026.jpg) | 2026-08-23 | CC BY 4.0 | 4300streetcar |
| [Outbound MBTA Orange Line train at Roxbury Crossing August 2026](https://commons.wikimedia.org/wiki/File:Outbound_MBTA_Orange_Line_train_at_Roxbury_Crossing_August_2026.jpg) | 2026-08-23 | CC BY 4.0 | 4300streetcar |
| [Roxbury Crossing 1909 postcard](https://commons.wikimedia.org/wiki/File:Roxbury_Crossing_1909_postcard.jpg) | circa 1909date QS:P,+1909-00-00… | Public domain | Unknown authorUnknown author |
| [MBTA route 28 bus near Roxbury Crossing, July 2016](https://commons.wikimedia.org/wiki/File:MBTA_route_28_bus_near_Roxbury_Crossing,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |

**Jackson Square station**

Bus shelter and entrance

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Jackson Square station fare lobby, July 2016](https://commons.wikimedia.org/wiki/File:Jackson_Square_station_fare_lobby,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Northbound Orange Line train at Jackson Square station, July 2016](https://commons.wikimedia.org/wiki/File:Northbound_Orange_Line_train_at_Jackson_Square_station,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Jackson Square station from busway, July 2016](https://commons.wikimedia.org/wiki/File:Jackson_Square_station_from_busway,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Bus in Jackson Square busway, July 2016](https://commons.wikimedia.org/wiki/File:Bus_in_Jackson_Square_busway,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA route 41 bus at Jackson Square, July 2016](https://commons.wikimedia.org/wiki/File:MBTA_route_41_bus_at_Jackson_Square,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Southbound train at Jackson Square station, December 2017](https://commons.wikimedia.org/wiki/File:Southbound_train_at_Jackson_Square_station,_December_2017.jpg) | Taken on 21 December 2017 | CC BY-SA 3.0 | Pi.1415926535 |
| [Jackson Square MBTA Orange Line Station, April 2024](https://commons.wikimedia.org/wiki/File:Jackson_Square_MBTA_Orange_Line_Station,_April_2024.jpg) | 2024-04-14 | CC BY-SA 4.0 | IliketrainsR211T |
| [MBTA 22 bus at Jackson Square July 2023](https://commons.wikimedia.org/wiki/File:MBTA_22_bus_at_Jackson_Square_July_2023.jpg) | 2023-07-03 | CC BY 4.0 | 4300streetcar |
| [MBTA 41 bus at Jackson Square July 2023 1](https://commons.wikimedia.org/wiki/File:MBTA_41_bus_at_Jackson_Square_July_2023_1.jpg) | 2023-07-03 | CC BY 4.0 | 4300streetcar |
| [MBTA 22 bus boarding at Jackson Square](https://commons.wikimedia.org/wiki/File:MBTA_22_bus_boarding_at_Jackson_Square.jpg) | 2023-07-03 | CC BY 4.0 | 4300streetcar |
| [MBTA 41 bus at Jackson Square July 2023 2](https://commons.wikimedia.org/wiki/File:MBTA_41_bus_at_Jackson_Square_July_2023_2.jpg) | 2023-07-03 | CC BY 4.0 | 4300streetcar |
| [MBTA route 22 bus at Jackson Square station, September 2024](https://commons.wikimedia.org/wiki/File:MBTA_route_22_bus_at_Jackson_Square_station,_September_2024.jpg) | Taken on 5 September 2024 | CC BY-SA 4.0 | Pi.1415926535 |
| [Jackson Square MBTA Orange Line Station, May 2025](https://commons.wikimedia.org/wiki/File:Jackson_Square_MBTA_Orange_Line_Station,_May_2025.jpg) | 2025-05-03 | CC BY 4.0 | IliketrainsR211T |
| [MBTA 22 bus boarding at Jackson Square 2](https://commons.wikimedia.org/wiki/File:MBTA_22_bus_boarding_at_Jackson_Square_2.jpg) | 2023-07-03 | CC BY 4.0 | 4300streetcar |
| [Construction materials at Jackson Square station, September 2025](https://commons.wikimedia.org/wiki/File:Construction_materials_at_Jackson_Square_station,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [8 ring style bike racks across from Jackson Sq T bus depot](https://commons.wikimedia.org/wiki/File:8_ring_style_bike_racks_across_from_Jackson_Sq_T_bus_depot.jpg) | 24 December 2025 (according to … | CC BY-SA 4.0 | IlPinguinoOSM |

**Hunnewell Building**

Brick, openings and roof

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Arnold Arboretum Hunnewell Building - panoramio](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (1)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%281%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (2)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%282%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (3)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%283%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (4)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%284%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (5)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%285%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (6)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%286%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (7)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%287%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (8)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%288%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Stream - panoramio (8)](https://commons.wikimedia.org/wiki/File:Stream_-_panoramio_%288%29.jpg) | Taken on 18 May 2010 | CC BY 3.0 | gohepcat |
| [Dawn Redwood - panoramio](https://commons.wikimedia.org/wiki/File:Dawn_Redwood_-_panoramio.jpg) | Taken on 9 January 2012 | CC BY 3.0 | gohepcat |
| [Jamaica Plain, Boston, MA, USA - panoramio (2)](https://commons.wikimedia.org/wiki/File:Jamaica_Plain,_Boston,_MA,_USA_-_panoramio_%282%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (44)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2844%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |

**Stony Brook station**

Arches, brick and canopy

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Stony Brook (LIRR station) in 2008](https://commons.wikimedia.org/wiki/File:Stony_Brook_%28LIRR_station%29_in_2008.jpg) | 2008-07-03 | CC BY 2.0 | spyffe |
| [Stony Brook MBTA](https://commons.wikimedia.org/wiki/File:Stony_Brook_MBTA.jpg) | 2009-10-29 | CC BY-SA 3.0 | Grk1011 at English Wikipedia |
| [Stony Brook and Southwest Corridor](https://commons.wikimedia.org/wiki/File:Stony_Brook_and_Southwest_Corridor.jpg) | 2011-06-18 | CC BY 2.0 | Soe Lin |
| [Stony Brook MBTA station, July 2016](https://commons.wikimedia.org/wiki/File:Stony_Brook_MBTA_station,_July_2016.jpg) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA Orange Line train at Stony Brook, July 2016](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_train_at_Stony_Brook,_July_2016.JPG) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Stony Brook station platform, July 2016](https://commons.wikimedia.org/wiki/File:Stony_Brook_station_platform,_July_2016.jpg) | 2016-07-17 | CC BY-SA 3.0 | Pi.1415926535 |
| [Inbound train arriving at Stony Brook station March 2021](https://commons.wikimedia.org/wiki/File:Inbound_train_arriving_at_Stony_Brook_station_March_2021.jpg) | 2021-03-01 | CC BY-SA 4.0 | The Boston Railfan |
| [Inbound train at Stony Brook station March 2021 (1)](https://commons.wikimedia.org/wiki/File:Inbound_train_at_Stony_Brook_station_March_2021_%281%29.jpg) | 2021-03-01 | CC BY-SA 4.0 | The Boston Railfan |
| [Inbound train approaching Stony Brook station March 2021](https://commons.wikimedia.org/wiki/File:Inbound_train_approaching_Stony_Brook_station_March_2021.jpg) | 2021-03-01 | CC BY-SA 4.0 | The Boston Railfan |
| [Inbound train at Stony Brook station March 2021 (2)](https://commons.wikimedia.org/wiki/File:Inbound_train_at_Stony_Brook_station_March_2021_%282%29.jpg) | 2021-03-01 | CC BY-SA 4.0 | The Boston Railfan |
| [Outbound train leaving Stony Brook station, May 2024](https://commons.wikimedia.org/wiki/File:Outbound_train_leaving_Stony_Brook_station,_May_2024.jpeg) | 2024-05-05 | CC BY-SA 4.0 | IliketrainsR211T |
| [Stony Brook MBTA Orange Line Station, July 2024](https://commons.wikimedia.org/wiki/File:Stony_Brook_MBTA_Orange_Line_Station,_July_2024.jpg) | 2024-07-28 | CC BY 4.0 | IliketrainsR211T |
| [Inbound MBTA Orange Line train departing Stony Brook July 2025](https://commons.wikimedia.org/wiki/File:Inbound_MBTA_Orange_Line_train_departing_Stony_Brook_July_2025.jpg) | 2025-07-15 | CC BY 4.0 | 4300streetcar |
| [Stony Brook station mezzanine July 2025](https://commons.wikimedia.org/wiki/File:Stony_Brook_station_mezzanine_July_2025.jpg) | 2025-07-15 | CC BY 4.0 | 4300streetcar |

**Green Street station**

Walls of the cut, platform and frames

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Approaching Green Street station from the south](https://commons.wikimedia.org/wiki/File:Approaching_Green_Street_station_from_the_south.JPG) | 2013-06-12 | CC BY-SA 4.0 | Ktr101 |
| [Green Street station from Amory Street, July 2015](https://commons.wikimedia.org/wiki/File:Green_Street_station_from_Amory_Street,_July_2015.JPG) | 2015-07-12 | CC BY 3.0 | Pi.1415926535 |
| [Green Street station from across Green Street, May 2012](https://commons.wikimedia.org/wiki/File:Green_Street_station_from_across_Green_Street,_May_2012.JPG) | 2012-05-07 | CC BY 3.0 | Pi.1415926535 |
| [Inbound train at Green Street station, May 2024](https://commons.wikimedia.org/wiki/File:Inbound_train_at_Green_Street_station,_May_2024.jpeg) | 2024-05-05 | CC BY-SA 4.0 | IliketrainsR211T |
| [Green Street MBTA Orange Line Station Headhouse, July 2024](https://commons.wikimedia.org/wiki/File:Green_Street_MBTA_Orange_Line_Station_Headhouse,_July_2024.jpg) | 2024-07-18 | CC BY 4.0 | IliketrainsR211T |
| [Green Street MBTA Orange Line Platform, July 2024](https://commons.wikimedia.org/wiki/File:Green_Street_MBTA_Orange_Line_Platform,_July_2024.jpg) | 2024-07-18 | CC BY 4.0 | IliketrainsR211T |
| [Art gallery in Green Street station, September 2024](https://commons.wikimedia.org/wiki/File:Art_gallery_in_Green_Street_station,_September_2024.jpg) | Taken on 5 September 2024 | CC BY-SA 4.0 | Pi.1415926535 |
| [Green Street station from the northeast, September 2024](https://commons.wikimedia.org/wiki/File:Green_Street_station_from_the_northeast,_September_2024.jpg) | Taken on 5 September 2024 | CC BY-SA 4.0 | Pi.1415926535 |
| [Green Street station from the south, September 2024](https://commons.wikimedia.org/wiki/File:Green_Street_station_from_the_south,_September_2024.jpg) | Taken on 5 September 2024 | CC BY-SA 4.0 | Pi.1415926535 |
| [Fare lobby of Green Street station, September 2024](https://commons.wikimedia.org/wiki/File:Fare_lobby_of_Green_Street_station,_September_2024.jpg) | Taken on 5 September 2024 | CC BY-SA 4.0 | Pi.1415926535 |
| [Green Street station with northbound train, October 2020](https://commons.wikimedia.org/wiki/File:Green_Street_station_with_northbound_train,_October_2020.jpg) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |
| [Northbound train leaving Green Street station, October 2020](https://commons.wikimedia.org/wiki/File:Northbound_train_leaving_Green_Street_station,_October_2020.jpg) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |
| [Escalator at Green Street station, October 2020](https://commons.wikimedia.org/wiki/File:Escalator_at_Green_Street_station,_October_2020.jpg) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |
| [Elevator at Green Street station, October 2020](https://commons.wikimedia.org/wiki/File:Elevator_at_Green_Street_station,_October_2020.jpg) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |
| [Faregates at Green Street station, October 2020](https://commons.wikimedia.org/wiki/File:Faregates_at_Green_Street_station,_October_2020.jpg) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |
| [Facing southeast in Green Street station lobby, October 2020](https://commons.wikimedia.org/wiki/File:Facing_southeast_in_Green_Street_station_lobby,_October_2020.jpg) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |

**Arboretum gates**

None shows the main gate, so street photos were used for it

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Arnold Arboretum Hunnewell Building - panoramio](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (1)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%281%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (2)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%282%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (3)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%283%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (4)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%284%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (5)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%285%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Arnold Arboretum Hunnewell Building - panoramio - gohepcat (7)](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum_Hunnewell_Building_-_panoramio_-_gohepcat_%287%29.jpg) | Taken on 3 December 2009 | CC BY 3.0 | gohepcat |
| [Dawn Redwood - panoramio](https://commons.wikimedia.org/wiki/File:Dawn_Redwood_-_panoramio.jpg) | Taken on 9 January 2012 | CC BY 3.0 | gohepcat |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (44)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2844%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |

**Southwest Corridor Park**

General view

| Photo | Date | Licence | Author |
|---|---|---|---|
| [SouthwestCorridorParkRuggles](https://commons.wikimedia.org/wiki/File:SouthwestCorridorParkRuggles.JPG) | 2009-12-16 | CC BY-SA 3.0 | Grk1011 |
| [The Street railway journal (1899) (14758546072)](https://commons.wikimedia.org/wiki/File:The_Street_railway_journal_%281899%29_%2814758546072%29.jpg) | 1899 | No restrictions | Internet Archive Book Images |
| [Southwest Corridor date stone in Roxbury Heritage State Park, July 2019](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_date_stone_in_Roxbury_Heritage_State_Park,_July_2019.JPG) | Taken on 29 July 2019 | CC BY-SA 3.0 | Pi.1415926535 |
| [Southwest Corridor Path, Back Bay, Boston MA](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_Path,_Back_Bay,_Boston_MA.jpg) | 2019-10-19 | CC BY-SA 4.0 | John Phelan |
| [Former Southwest Corridor stones in Franklin Park, September 2024](https://commons.wikimedia.org/wiki/File:Former_Southwest_Corridor_stones_in_Franklin_Park,_September_2024.jpg) | Taken on 5 September 2024 | CC BY-SA 4.0 | Pi.1415926535 |
| [2010-05-01 Jamaica Plain 04](https://commons.wikimedia.org/wiki/File:2010-05-01_Jamaica_Plain_04.JPG) | 2010-05-01 | CC BY-SA 4.0 | Gareth Wyn Jones |
| [Southwest Corridor fence in Titus Sparrow Park (1), September 2025](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_fence_in_Titus_Sparrow_Park_%281%29,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [Southwest Corridor fence in Titus Sparrow Park (2), September 2025](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_fence_in_Titus_Sparrow_Park_%282%29,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [Southwest Corridor fence in Titus Sparrow Park (3), September 2025](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_fence_in_Titus_Sparrow_Park_%283%29,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [Reused Southwest Corridor stones near West Newton Street, September 2025](https://commons.wikimedia.org/wiki/File:Reused_Southwest_Corridor_stones_near_West_Newton_Street,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [Follen Street from Southwest Corridor Park, September 2025](https://commons.wikimedia.org/wiki/File:Follen_Street_from_Southwest_Corridor_Park,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [Southwest Corridor exit hatch near West Canton Street, September 2025](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_exit_hatch_near_West_Canton_Street,_September_2025.jpg) | Taken on 16 September 2025 | CC BY-SA 4.0 | Pi.1415926535 |
| [Southwest Corridor Park Shared Use Path near Forest Hills](https://commons.wikimedia.org/wiki/File:Southwest_Corridor_Park_Shared_Use_Path_near_Forest_Hills.jpg) | 2026-03-21 | CC0 | Toni.lg |
| [MBTA Stoughton Line train 879 approaching Ruggles March 2025 0](https://commons.wikimedia.org/wiki/File:MBTA_Stoughton_Line_train_879_approaching_Ruggles_March_2025_0.jpg) | 2025-03-14 | CC BY 4.0 | 4300streetcar |

**Casey Arborway**

Layout only, compared with the City's drawing

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Forest Hills streetcar loops in 2006](https://commons.wikimedia.org/wiki/File:Forest_Hills_streetcar_loops_in_2006.jpg) | Taken on 13 December 2006 | Public domain | Xb-70 at English Wikipedia |
| [MBTA route 39 bus at Forest Hills station, July 2007](https://commons.wikimedia.org/wiki/File:MBTA_route_39_bus_at_Forest_Hills_station,_July_2007.jpg) | Taken on 26 July 2007 | CC BY-SA 3.0 | Adam E. Moreira |
| [MBTA route 50 bus leaving Forest Hills station, July 2006](https://commons.wikimedia.org/wiki/File:MBTA_route_50_bus_leaving_Forest_Hills_station,_July_2006.jpg) | Taken on 27 July 2006 | Public domain | Robert McConnell (The Port of Authority at English Wikipedi… |
| [Green Line at Forest Hills](https://commons.wikimedia.org/wiki/File:Green_Line_at_Forest_Hills.JPG) | 2011-10-09 | CC BY-SA 3.0 | Pi.1415926535 |
| [Forest Hills clock tower](https://commons.wikimedia.org/wiki/File:Forest_Hills_clock_tower.JPG) | 2012-03-24 | CC BY-SA 3.0 | Pi.1415926535 |
| [Forest Hills streetcar platform under Casey Overpass](https://commons.wikimedia.org/wiki/File:Forest_Hills_streetcar_platform_under_Casey_Overpass.JPG) | 2012-03-24 | CC BY-SA 3.0 | Pi.1415926535 |
| [Forest Hills streetcar loops under Casey Overpass](https://commons.wikimedia.org/wiki/File:Forest_Hills_streetcar_loops_under_Casey_Overpass.JPG) | 2012-03-24 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA route 39 bus at Forest Hills station, December 2016](https://commons.wikimedia.org/wiki/File:MBTA_route_39_bus_at_Forest_Hills_station,_December_2016.jpg) | Taken on 9 December 2016 | CC BY-SA 4.0 | King TransitMA |
| [Forest Hills northern Orange Line headhouse, December 2017](https://commons.wikimedia.org/wiki/File:Forest_Hills_northern_Orange_Line_headhouse,_December_2017.JPG) | Taken on 21 December 2017 | CC BY-SA 3.0 | Pi.1415926535 |
| [Northern exit under construction at Forest Hills station, December 2017](https://commons.wikimedia.org/wiki/File:Northern_exit_under_construction_at_Forest_Hills_station,_December_2017.JPG) | Taken on 21 December 2017 | CC BY-SA 3.0 | Pi.1415926535 |
| [Forest Hills station from the north, August 2018](https://commons.wikimedia.org/wiki/File:Forest_Hills_station_from_the_north,_August_2018.JPG) | Taken on 30 August 2018 | CC BY-SA 3.0 | Pi.1415926535 |
| [Temporary route 39 stop at Forest Hills station, August 2018](https://commons.wikimedia.org/wiki/File:Temporary_route_39_stop_at_Forest_Hills_station,_August_2018.JPG) | Taken on 30 August 2018 | CC BY-SA 3.0 | Pi.1415926535 |
| [North headhouse construction at Forest Hills station (1), August 2018](https://commons.wikimedia.org/wiki/File:North_headhouse_construction_at_Forest_Hills_station_%281%29,_August_2018.JPG) | Taken on 30 August 2018 | CC BY-SA 3.0 | Pi.1415926535 |
| [North headhouse construction at Forest Hills station (2), August 2018](https://commons.wikimedia.org/wiki/File:North_headhouse_construction_at_Forest_Hills_station_%282%29,_August_2018.JPG) | Taken on 30 August 2018 | CC BY-SA 3.0 | Pi.1415926535 |
| [New north headhouse at Forest Hills, October 2020](https://commons.wikimedia.org/wiki/File:New_north_headhouse_at_Forest_Hills,_October_2020.JPG) | Taken on 31 October 2020 | CC BY-SA 4.0 | Pi.1415926535 |
| [South Street in Jamaica Plain, 2010](https://commons.wikimedia.org/wiki/File:South_Street_in_Jamaica_Plain,_2010.jpg) | 2010 | CC0 | Judith GO from Boston, USA |

**Brigham Circle**

General view

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Brigham Circle and Fenwood Road](https://commons.wikimedia.org/wiki/File:Brigham_Circle_and_Fenwood_Road.JPG) | 2011-10-09 | CC BY-SA 3.0 | Pi.1415926535 |
| [Brigham Circle sign](https://commons.wikimedia.org/wiki/File:Brigham_Circle_sign.JPG) | 2011-10-09 | CC BY-SA 3.0 | Pi.1415926535 |
| [Green T Coffee Shop](https://commons.wikimedia.org/wiki/File:Green_T_Coffee_Shop.JPG) | 2014-01-11 | CC BY-SA 3.0 | Monika Wahi |
| [Outbound platform at Brigham Circle, September 2012](https://commons.wikimedia.org/wiki/File:Outbound_platform_at_Brigham_Circle,_September_2012.JPG) | Taken on 14 September 2012 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA 3706 at Brigham Circle, September 2012](https://commons.wikimedia.org/wiki/File:MBTA_3706_at_Brigham_Circle,_September_2012.JPG) | Taken on 14 September 2012 | CC BY-SA 3.0 | Pi.1415926535 |
| [MBTA 3888 at Fenwood Road stop, December 2016](https://commons.wikimedia.org/wiki/File:MBTA_3888_at_Fenwood_Road_stop,_December_2016.JPG) | Taken on 10 December 2016 | CC BY-SA 3.0 | Pi.1415926535 |
| [Outbound platform at Brigham Circle station, December 2019](https://commons.wikimedia.org/wiki/File:Outbound_platform_at_Brigham_Circle_station,_December_2019.JPG) | Taken on 20 December 2019 | CC BY-SA 3.0 | Pi.1415926535 |
| [Outbound train at Brigham Circle station, December 2019](https://commons.wikimedia.org/wiki/File:Outbound_train_at_Brigham_Circle_station,_December_2019.JPG) | Taken on 20 December 2019 | CC BY-SA 3.0 | Pi.1415926535 |
| [Postcard of Peter Bent Brigham Hospital and streetcar](https://commons.wikimedia.org/wiki/File:Postcard_of_Peter_Bent_Brigham_Hospital_and_streetcar.jpg) | circa 1915-1930 | Public domain | Unknown authorUnknown author |
| [Inbound train at Fenwood Road, September 2022](https://commons.wikimedia.org/wiki/File:Inbound_train_at_Fenwood_Road,_September_2022.jpg) | Taken on 12 September 2022 | CC BY-SA 4.0 | Pi.1415926535 |
| [Phineas Gage Countway Library](https://commons.wikimedia.org/wiki/File:Phineas_Gage_Countway_Library.jpg) | 2023-08-16 | CC BY 4.0 | That Coptic Guy |
| [Brigham Circle Westbound MBTA Green Line Platform, November 2024](https://commons.wikimedia.org/wiki/File:Brigham_Circle_Westbound_MBTA_Green_Line_Platform,_November_2024.jpg) | 2024-11-24 | CC BY 4.0 | IliketrainsR211T |
| [Brigham Circle Westbound MBTA Green Line Platform, April 2025](https://commons.wikimedia.org/wiki/File:Brigham_Circle_Westbound_MBTA_Green_Line_Platform,_April_2025.jpg) | 2025-04-07 | CC BY 4.0 | IliketrainsR211T |
| [Brigham Circle, December 2024](https://commons.wikimedia.org/wiki/File:Brigham_Circle,_December_2024.jpg) | 2024-12-29 | CC BY 2.0 | Chris Rycroft from Madison, Wisconsin, United States |
| [Peter Bent Brigham Building - Brigham and Women’s Hospital (54954488249)](https://commons.wikimedia.org/wiki/File:Peter_Bent_Brigham_Building_-_Brigham_and_Women%E2%80%99s_Hospital_%2854954488249%29.jpg) | 2025-11-06 | CC BY 4.0 | ajay_suresh |

**Bussey Hill**

Look of the hilltop

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Soldiers of the Revolution memorial, Arnold Arboretum (8637745876)](https://commons.wikimedia.org/wiki/File:Soldiers_of_the_Revolution_memorial,_Arnold_Arboretum_%288637745876%29.jpg) | Taken in May 1976 | CC BY 2.0 | City of Boston Archives from West Roxbury, United States |
| [Two Orange Torches (18341268796)](https://commons.wikimedia.org/wiki/File:Two_Orange_Torches_%2818341268796%29.jpg) | 2014-06-07 | CC BY-SA 2.0 | Eric Kilby from Somerville, MA, USA |
| [Orange Clusters Opened (17744563164)](https://commons.wikimedia.org/wiki/File:Orange_Clusters_Opened_%2817744563164%29.jpg) | 2014-06-07 | CC BY-SA 2.0 | Eric Kilby from Somerville, MA, USA |
| [Orange Flame Flowers (18179459360)](https://commons.wikimedia.org/wiki/File:Orange_Flame_Flowers_%2818179459360%29.jpg) | 2014-06-07 | CC BY-SA 2.0 | Eric Kilby from Somerville, MA, USA |
| [Orange Flower Trumpets (17746523023)](https://commons.wikimedia.org/wiki/File:Orange_Flower_Trumpets_%2817746523023%29.jpg) | 2014-06-07 | CC BY-SA 2.0 | Eric Kilby from Somerville, MA, USA |
| [Lilac Buds (18180065899)](https://commons.wikimedia.org/wiki/File:Lilac_Buds_%2818180065899%29.jpg) | 2014-06-07 | CC BY-SA 2.0 | Eric Kilby from Somerville, MA, USA |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (30)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2830%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (31)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2831%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (32)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2832%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (33)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2833%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (34)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2834%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (41)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2841%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (45)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2845%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (46)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2846%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (51)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2851%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |
| [Jamaica Hills - Pond, Boston, MA, USA - panoramio (52)](https://commons.wikimedia.org/wiki/File:Jamaica_Hills_-_Pond,_Boston,_MA,_USA_-_panoramio_%2852%29.jpg) | Taken on 17 August 2014 | CC BY 3.0 | bynyalcin |

**Peters Hill**

General view

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Boston Back Bay Downtown SW von Peters Hill 9579 20190501](https://commons.wikimedia.org/wiki/File:Boston_Back_Bay_Downtown_SW_von_Peters_Hill_9579_20190501.jpg) | 2019-05-01 | CC BY-SA 4.0 | Matthias Nonnenmacher |
| [Boston Skyline from Peters Hill Arnold Arboretum 1](https://commons.wikimedia.org/wiki/File:Boston_Skyline_from_Peters_Hill_Arnold_Arboretum_1.jpg) | 2020-12-24 | CC BY-SA 3.0 | Percival Kestreltail |

**Orange Line trains and the cut**

Track, wires, black panels and train colours

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Northbound MBTA Orange Line train at Sullivan station](https://commons.wikimedia.org/wiki/File:Northbound_MBTA_Orange_Line_train_at_Sullivan_station.jpg) | 2024-01-12 | CC BY 4.0 | 4300streetcar |
| [Northbound MBTA Orange Line train at Chinatown station](https://commons.wikimedia.org/wiki/File:Northbound_MBTA_Orange_Line_train_at_Chinatown_station.jpg) | 2024-02-18 | CC BY 4.0 | 4300streetcar |
| [MBTA Orange Line train at North Station August 2024](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_train_at_North_Station_August_2024.jpg) | 2024-08-22 | CC BY 4.0 | 4300streetcar |
| [MBTA Orange Line train at Malden Center](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_train_at_Malden_Center.jpg) | 2024-08-25 | CC BY 4.0 | 4300streetcar |
| [MBTA Orange Line train at Oak Grove August 2024](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_train_at_Oak_Grove_August_2024.jpg) | 2024-08-25 | CC BY 4.0 | 4300streetcar |
| [Southbound MBTA Orange Line train approaching Malden Center](https://commons.wikimedia.org/wiki/File:Southbound_MBTA_Orange_Line_train_approaching_Malden_Center.jpg) | 2024-08-25 | CC BY 4.0 | 4300streetcar |
| [Northbound MBTA Orange Line train at Sullivan Square](https://commons.wikimedia.org/wiki/File:Northbound_MBTA_Orange_Line_train_at_Sullivan_Square.jpg) | 2024-08-25 | CC BY 4.0 | 4300streetcar |
| [Northbound MBTA Orange Line train at Chinatown Jan 2025](https://commons.wikimedia.org/wiki/File:Northbound_MBTA_Orange_Line_train_at_Chinatown_Jan_2025.jpg) | 2025-01-02 | CC BY 4.0 | 4300streetcar |
| [Inbound MBTA Orange Line train at Forest Hills April 2025](https://commons.wikimedia.org/wiki/File:Inbound_MBTA_Orange_Line_train_at_Forest_Hills_April_2025.jpg) | 2025-04-23 | CC BY 4.0 | 4300streetcar |
| [Inbound MBTA Orange Line train at Assembly November 2025](https://commons.wikimedia.org/wiki/File:Inbound_MBTA_Orange_Line_train_at_Assembly_November_2025.jpg) | 2025-11-29 | CC BY 4.0 | 4300streetcar |
| [MBTA Orange Line train at Ruggles March 2025](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_train_at_Ruggles_March_2025.jpg) | 2025-03-14 | CC BY 4.0 | 4300streetcar |
| [MBTA CRRC Orange Line car 1525 interior April 2025 1](https://commons.wikimedia.org/wiki/File:MBTA_CRRC_Orange_Line_car_1525_interior_April_2025_1.jpg) | 2025-04-23 | CC BY 4.0 | 4300streetcar |
| [MBTA Orange Line holiday train at State December 2025](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_holiday_train_at_State_December_2025.jpg) | 2025-12-21 | CC BY 4.0 | 4300streetcar |
| [MBTA Orange Line train arriving at Ruggles July 2025](https://commons.wikimedia.org/wiki/File:MBTA_Orange_Line_train_arriving_at_Ruggles_July_2025.jpg) | 2025-07-15 | CC BY 4.0 | 4300streetcar |

**Jamaica Pond**

General view

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Jamaica-pond-3](https://commons.wikimedia.org/wiki/File:Jamaica-pond-3.jpg) | 2005-09-14 | CC BY-SA 2.5 | Bikeable |
| [1932 JamaicaPond Boston2589573467](https://commons.wikimedia.org/wiki/File:1932_JamaicaPond_Boston2589573467.jpg) | 2008-06-05 | CC BY 2.0 | BPL |
| [Jamaica Pond 2](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_2.jpg) | 2013-06-08 | CC BY-SA 3.0 | Bostonian13 |
| [1876 chart of Jamaica Pond and plan of surroundings](https://commons.wikimedia.org/wiki/File:1876_chart_of_Jamaica_Pond_and_plan_of_surroundings.jpg) | 1876 | CC BY 2.0 | A.W. Forbes, A.L. Plimpton, and others |
| [Curling on Jamaica Pond, Boston, Massachusetts LCCN2006679194](https://commons.wikimedia.org/wiki/File:Curling_on_Jamaica_Pond,_Boston,_Massachusetts_LCCN2006679194.jpg) | 1890 | Public domain | Miscellaneous Items in High Demand, PPOC, Library of Congre… |
| [Jamaica Pond, January 2013](https://commons.wikimedia.org/wiki/File:Jamaica_Pond,_January_2013.jpg) | 2013-01-12 | CC BY-SA 2.0 | Nick S. |
| [Jamaica Pond P1030840a](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_P1030840a.jpg) | 2021-06-13 | CC BY-SA 4.0 | NewtonCourt |
| [Jamaica Pond P1030853b](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_P1030853b.jpg) | 2021-06-13 | CC BY-SA 4.0 | NewtonCourt |
| [Jamaica Pond IMG 0347](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_IMG_0347.jpg) | 2010-10-30 | CC BY-SA 4.0 | NewtonCourt |
| [Jamaica Pond P1030860c](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_P1030860c.jpg) | 2021-06-13 | CC BY-SA 4.0 | NewtonCourt |
| [Jamaica Pond P1030873b](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_P1030873b.jpg) | 2021-06-13 | CC BY-SA 4.0 | NewtonCourt |
| [Jamaica Pond P1030864b](https://commons.wikimedia.org/wiki/File:Jamaica_Pond_P1030864b.jpg) | 2021-06-13 | CC BY-SA 4.0 | NewtonCourt |

**Parker Hill**

General view

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Edward H Haskell Home for Nurses](https://commons.wikimedia.org/wiki/File:Edward_H_Haskell_Home_for_Nurses.jpg) | 2011-04-21 | CC BY 3.0 | Tim Pierce |
| [New England aviators 1914-1918; their portraits and their records (1919) (14761…](https://commons.wikimedia.org/wiki/File:New_England_aviators_1914-1918;_their_portraits_and_their_records_%281919%29_%2814761178604%29.jpg) | 1919 | No restrictions | Internet Archive Book Images |
| [Boston PL Parker Hill jeh](https://commons.wikimedia.org/wiki/File:Boston_PL_Parker_Hill_jeh.jpg) | 2019-11-08 | CC BY-SA 4.0 | Jim.henderson |
| [View of Back Bay from Parker Hill Reservoir in Mission Hill (22846065254)](https://commons.wikimedia.org/wiki/File:View_of_Back_Bay_from_Parker_Hill_Reservoir_in_Mission_Hill_%2822846065254%29.jpg) | 2015-12-02 | CC BY-SA 2.0 | City of Boston Archives from West Roxbury, United States |
| [MissionHillCaptureCelebrations](https://commons.wikimedia.org/wiki/File:MissionHillCaptureCelebrations.jpg) | 2013-04-19 | CC BY-SA 3.0 | Grk1011 |
| [People's Republic of China and Democratic People's Republic of Korea Friendship…](https://commons.wikimedia.org/wiki/File:People%27s_Republic_of_China_and_Democratic_People%27s_Republic_of_Korea_Friendship_Badge.jpg) | 2018-04-16 | CC BY-SA 4.0 | Jp16103 |

**Hyde Square**

General view

| Photo | Date | Licence | Author |
|---|---|---|---|
| [3 wire cable art bike racks](https://commons.wikimedia.org/wiki/File:3_wire_cable_art_bike_racks.jpg) | 12 September 2025 (according to… | CC BY-SA 4.0 | IlPinguinoOSM |
| [Teal colored art bike rack](https://commons.wikimedia.org/wiki/File:Teal_colored_art_bike_rack.jpg) | 8 October 2026 (according to Ex… | CC BY-SA 3.0 | IlPinguinoOSM |
| [Metal bench](https://commons.wikimedia.org/wiki/File:Metal_bench.jpg) | 8 October 2026 (according to Ex… | CC BY-SA 3.0 | IlPinguinoOSM |

**Boathouse**

Gables, timber, brick and roof colour

| Photo | Date | Licence | Author |
|---|---|---|---|
| [A little book for immigrants in Boston (1921) (14764850105)](https://commons.wikimedia.org/wiki/File:A_little_book_for_immigrants_in_Boston_%281921%29_%2814764850105%29.jpg) | 1921 | No restrictions | Internet Archive Book Images |

**Forest Hills station**

Clock tower, roof and entrances

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Forest Hills Station at night](https://commons.wikimedia.org/wiki/File:Forest_Hills_Station_at_night.jpg) | 2008-03-04 | Public domain | John Stephen Dwyer (Boston at English Wikipedia) |
| [Forest Hills station aerial view, December 2018](https://commons.wikimedia.org/wiki/File:Forest_Hills_station_aerial_view,_December_2018.JPG) | Taken on 30 December 2018 | CC BY-SA 3.0 | Pi.1415926535 |
| [Bike Circle at Forest Hills Station 2](https://commons.wikimedia.org/wiki/File:Bike_Circle_at_Forest_Hills_Station_2.jpg) | 2019-01-27 | CC BY-SA 4.0 | Edward Orde |
| [Old and new stations at Forest Hills, October 1987](https://commons.wikimedia.org/wiki/File:Old_and_new_stations_at_Forest_Hills,_October_1987.jpg) | Taken on 19 October 1987 | CC BY-SA 2.0 | Boston City Archives from West Roxbury, United States |
| [MBTA Commuter Rail trains at Forest Hills August 2025](https://commons.wikimedia.org/wiki/File:MBTA_Commuter_Rail_trains_at_Forest_Hills_August_2025.jpg) | 2025-08-01 | CC BY 4.0 | 4300streetcar |
| [MBTA 39 bus at Forest Hills August 2025](https://commons.wikimedia.org/wiki/File:MBTA_39_bus_at_Forest_Hills_August_2025.jpg) | 2025-08-11 | CC BY 4.0 | 4300streetcar |
| [MBTA Forest Hills station eastern entrance](https://commons.wikimedia.org/wiki/File:MBTA_Forest_Hills_station_eastern_entrance.jpg) | 2025-12-12 | CC BY 4.0 | 4300streetcar |
| [MBTA route 30 bus departing Forest Hills July 2026 1](https://commons.wikimedia.org/wiki/File:MBTA_route_30_bus_departing_Forest_Hills_July_2026_1.jpg) | 2026-07-12 | CC BY 4.0 | 4300streetcar |
| [MBTA route 36 bus departing Forest Hills July 2026](https://commons.wikimedia.org/wiki/File:MBTA_route_36_bus_departing_Forest_Hills_July_2026.jpg) | 2026-07-12 | CC BY 4.0 | 4300streetcar |
| [MBTA Forest Hills station interior July 2026](https://commons.wikimedia.org/wiki/File:MBTA_Forest_Hills_station_interior_July_2026.jpg) | 2026-07-12 | CC BY 4.0 | 4300streetcar |
| [MBTA Forest Hills station southwest corner July 2026](https://commons.wikimedia.org/wiki/File:MBTA_Forest_Hills_station_southwest_corner_July_2026.jpg) | 2026-07-12 | CC BY 4.0 | 4300streetcar |
| [MBTA Forest Hills station southern entrance September 2026](https://commons.wikimedia.org/wiki/File:MBTA_Forest_Hills_station_southern_entrance_September_2026.jpg) | 2026-09-12 | CC BY 4.0 | 4300streetcar |
| [MBTA Forest Hills station exit to lower busway September 2026](https://commons.wikimedia.org/wiki/File:MBTA_Forest_Hills_station_exit_to_lower_busway_September_2026.jpg) | 2026-09-12 | CC BY 4.0 | 4300streetcar |
| [Rear of Forest Hill station headhouse, June 2017](https://commons.wikimedia.org/wiki/File:Rear_of_Forest_Hill_station_headhouse,_June_2017.jpg) | Taken on 24 June 2017 | CC BY-SA 3.0 | Pi.1415926535 |
| [Forest Hill station headhouse HDR, January 2018](https://commons.wikimedia.org/wiki/File:Forest_Hill_station_headhouse_HDR,_January_2018.jpg) | Taken on 21 January 2018 | CC BY-SA 3.0 | Pi.1415926535 |
| [Forest Hills northern Orange Line headhouse, December 2017](https://commons.wikimedia.org/wiki/File:Forest_Hills_northern_Orange_Line_headhouse,_December_2017.JPG) | Taken on 21 December 2017 | CC BY-SA 3.0 | Pi.1415926535 |

**Lilacs**

Flower colour and habit

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Lilac Sunday, Arnold Arboretum, Jamaica Plain MA](https://commons.wikimedia.org/wiki/File:Lilac_Sunday,_Arnold_Arboretum,_Jamaica_Plain_MA.jpg) | 2011-05-08 | CC BY 3.0 | John Phelan |
| [Path through lilacs in Arnold Arboretum - DPLA - 65608a864c9a150b1afccd6763ff46…](https://commons.wikimedia.org/wiki/File:Path_through_lilacs_in_Arnold_Arboretum_-_DPLA_-_65608a864c9a150b1afccd6763ff4665.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Path through lilacs in Arnold Arboretum - DPLA - 0a7fd1f431809fcd0a760f87b3eb34…](https://commons.wikimedia.org/wiki/File:Path_through_lilacs_in_Arnold_Arboretum_-_DPLA_-_0a7fd1f431809fcd0a760f87b3eb340f.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Path through lilacs at Arnold Arboretum - DPLA - 7ba7813afdb2e1c66d4d7029c47bf0…](https://commons.wikimedia.org/wiki/File:Path_through_lilacs_at_Arnold_Arboretum_-_DPLA_-_7ba7813afdb2e1c66d4d7029c47bf047.jpg) | between 1920 and 1960date QS:P5… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Arnold Arboretum, lilacs on the hilltop - DPLA - 73f31ea0b291d7edae18cb6b39aa5b…](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum,_lilacs_on_the_hilltop_-_DPLA_-_73f31ea0b291d7edae18cb6b39aa5bd9.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Arnold Arboretum, lilacs on the hilltop - DPLA - 89b8655caff1df29b07e02c45974ee…](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum,_lilacs_on_the_hilltop_-_DPLA_-_89b8655caff1df29b07e02c45974eeba.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Path through the lilacs at Arnold Arboretum - DPLA - dcfa52b9ea070b83864ae42153…](https://commons.wikimedia.org/wiki/File:Path_through_the_lilacs_at_Arnold_Arboretum_-_DPLA_-_dcfa52b9ea070b83864ae421538eaaa1.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967; Braun, George A |
| [Path through the lilacs at Arnold Arboretum - DPLA - 23b3ac540b2c7f9f863d46600c…](https://commons.wikimedia.org/wiki/File:Path_through_the_lilacs_at_Arnold_Arboretum_-_DPLA_-_23b3ac540b2c7f9f863d46600cd8b947.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Path through the lilacs at Arnold Arboretum - DPLA - ceabbbe83ece94cd7bd6c6401b…](https://commons.wikimedia.org/wiki/File:Path_through_the_lilacs_at_Arnold_Arboretum_-_DPLA_-_ceabbbe83ece94cd7bd6c6401bac304b.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Arnold Arboretum, lilacs on the hilltop - DPLA - 3476b6144f3227e4ea03d2cb68ab12…](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum,_lilacs_on_the_hilltop_-_DPLA_-_3476b6144f3227e4ea03d2cb68ab1291.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Arnold Arboretum, lilacs on the hilltop - DPLA - a9f309b73ba42a36e943dff68cd68e…](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum,_lilacs_on_the_hilltop_-_DPLA_-_a9f309b73ba42a36e943dff68cd68e58.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Path through the lilacs at Arnold Arboretum - DPLA - 0e781cff12d98181934b1cd59c…](https://commons.wikimedia.org/wiki/File:Path_through_the_lilacs_at_Arnold_Arboretum_-_DPLA_-_0e781cff12d98181934b1cd59ccb5200.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Path through lilacs in Arnold Arboretum - DPLA - 74a97c19afbe3db0587ed64cc33ee5…](https://commons.wikimedia.org/wiki/File:Path_through_lilacs_in_Arnold_Arboretum_-_DPLA_-_74a97c19afbe3db0587ed64cc33ee587.jpg) | between 1920 and 1960date QS:P5… | Public domain | Abdalian, Leon H., 1884-1967 |
| [Arnold Arboretum, lilacs on the hilltop - DPLA - 05e3d64ddba3d20f00180cd69d0125…](https://commons.wikimedia.org/wiki/File:Arnold_Arboretum,_lilacs_on_the_hilltop_-_DPLA_-_05e3d64ddba3d20f00180cd69d01259b.jpg) | 22 May 1933date QS:P571,+1933-0… | Public domain | Abdalian, Leon H., 1884-1967; Braun, George A |
| [Conard star roses - autumn 1923 (1923) (20490747589)](https://commons.wikimedia.org/wiki/File:Conard_star_roses_-_autumn_1923_%281923%29_%2820490747589%29.jpg) | 1923 | No restrictions | Conard & Jones Co. (West Grove, Pa.); Conard & Jones Co. (W… |
| [Garden and forest; a journal of horticulture, landscape art and forestry (1891)…](https://commons.wikimedia.org/wiki/File:Garden_and_forest;_a_journal_of_horticulture,_landscape_art_and_forestry_%281891%29_%2814597586737%29.jpg) | 1891 | No restrictions | Sargent, Charles Sprague, 1841-1927 |

**Green Line E branch**

Tracks in the street

| Photo | Date | Licence | Author |
|---|---|---|---|
| [MBTA 3884 at Heath Street, March 2016](https://commons.wikimedia.org/wiki/File:MBTA_3884_at_Heath_Street,_March_2016.JPG) | 2016-03-25 | CC BY-SA 3.0 | Pi.1415926535 |
| [Inbound train on Heath Street, May 2019](https://commons.wikimedia.org/wiki/File:Inbound_train_on_Heath_Street,_May_2019.jpg) | 2019-05-08 | CC BY 2.0 | Beantowndude316 from USA |
| [MBTA Green Line at Fenwood Road December 2020](https://commons.wikimedia.org/wiki/File:MBTA_Green_Line_at_Fenwood_Road_December_2020.jpg) | 2020-12-12 | CC BY-SA 4.0 | The Boston Railfan |
| [MBTA Green Line departing Fenwood Road December 2020](https://commons.wikimedia.org/wiki/File:MBTA_Green_Line_departing_Fenwood_Road_December_2020.jpg) | 2020-12-12 | CC BY-SA 4.0 | The Boston Railfan |
| [Train at Heath Street station, September 2022](https://commons.wikimedia.org/wiki/File:Train_at_Heath_Street_station,_September_2022.JPG) | Taken on 12 September 2022 | CC BY-SA 4.0 | Pi.1415926535 |
| [Green Line Extension between Gilman Square and Magoun Square](https://commons.wikimedia.org/wiki/File:Green_Line_Extension_between_Gilman_Square_and_Magoun_Square.jpg) | 2024-08-14 | CC BY 4.0 | 4300streetcar |
| [Brigham Circle Westbound MBTA Green Line Platform, November 2024](https://commons.wikimedia.org/wiki/File:Brigham_Circle_Westbound_MBTA_Green_Line_Platform,_November_2024.jpg) | 2024-11-24 | CC BY 4.0 | IliketrainsR211T |
| [Longwood Medical Area Westbound MBTA Green Line Platform, February 2025](https://commons.wikimedia.org/wiki/File:Longwood_Medical_Area_Westbound_MBTA_Green_Line_Platform,_February_2025.jpg) | 2025-02-11 | CC BY 4.0 | IliketrainsR211T |
| [Southbound MBTA Green Line Type 8 approaching Heath Street March 2025 1](https://commons.wikimedia.org/wiki/File:Southbound_MBTA_Green_Line_Type_8_approaching_Heath_Street_March_2025_1.jpg) | 2025-03-14 | CC BY 4.0 | 4300streetcar |
| [Southbound MBTA Green Line Type 8 approaching Heath Street March 2025 2](https://commons.wikimedia.org/wiki/File:Southbound_MBTA_Green_Line_Type_8_approaching_Heath_Street_March_2025_2.jpg) | 2025-03-14 | CC BY 4.0 | 4300streetcar |
| [Southbound MBTA Green Line Type 8 entering Heath Street March 2025 2](https://commons.wikimedia.org/wiki/File:Southbound_MBTA_Green_Line_Type_8_entering_Heath_Street_March_2025_2.jpg) | 2025-03-14 | CC BY 4.0 | 4300streetcar |
| [Brigham Circle Westbound MBTA Green Line Platform, April 2025](https://commons.wikimedia.org/wiki/File:Brigham_Circle_Westbound_MBTA_Green_Line_Platform,_April_2025.jpg) | 2025-04-07 | CC BY 4.0 | IliketrainsR211T |
| [Prudential Eastbound MBTA Green Line Platform, April 2025](https://commons.wikimedia.org/wiki/File:Prudential_Eastbound_MBTA_Green_Line_Platform,_April_2025.jpg) | 2025-04-16 | CC BY 4.0 | IliketrainsR211T |
| [Green Line Trolley at Heath St Boston 2012](https://commons.wikimedia.org/wiki/File:Green_Line_Trolley_at_Heath_St_Boston_2012.jpg) | 2012-12-24 | CC BY-SA 3.0 | Wikiklrsc at English Wikipedia |
| [E Green Line Trolley Car Interior 2013](https://commons.wikimedia.org/wiki/File:E_Green_Line_Trolley_Car_Interior_2013.jpg) | 2013-01-04 | CC BY-SA 3.0 | Wikiklrsc at English Wikipedia |
| [Jamaica-Arborway trolley at Boylston Street Portal](https://commons.wikimedia.org/wiki/File:Jamaica-Arborway_trolley_at_Boylston_Street_Portal.jpg) | circa 1940date QS:P,+1940-00-00… | CC BY 2.0 | Boston Transit Commission |

**MBTA buses**

Shape and colours of the live buses, outside and inside

| Photo | Date | Licence | Author |
|---|---|---|---|
| [MBTA New Flyer XDE40 1442](https://commons.wikimedia.org/wiki/File:MBTA_New_Flyer_XDE40_1442.jpg) | 2015-04-27 | CC BY-SA 3.0 | Aria1561 |
| [MBTA 2016 New Flyer XDE40 1847 Demonstration Bus in NYC](https://commons.wikimedia.org/wiki/File:MBTA_2016_New_Flyer_XDE40_1847_Demonstration_Bus_in_NYC.jpg) | 2017-02-17 | CC BY-SA 4.0 | Gh9449 |
| [MBTA 1429 at Kendall Square, May 2018](https://commons.wikimedia.org/wiki/File:MBTA_1429_at_Kendall_Square,_May_2018.jpg) | 2018-05-13 | CC BY-SA 4.0 | King TransitMA |
| [MBTA XDE40 bus towing 3](https://commons.wikimedia.org/wiki/File:MBTA_XDE40_bus_towing_3.jpg) | 2024-08-21 | CC BY 4.0 | 4300streetcar |
| [MBTA XDE40 bus towing 1](https://commons.wikimedia.org/wiki/File:MBTA_XDE40_bus_towing_1.jpg) | 2024-08-21 | CC BY 4.0 | 4300streetcar |
| [MBTA XDE40 bus about to be towed](https://commons.wikimedia.org/wiki/File:MBTA_XDE40_bus_about_to_be_towed.jpg) | 2024-08-21 | CC BY 4.0 | 4300streetcar |
| [MBTA XDE40 bus towing 2](https://commons.wikimedia.org/wiki/File:MBTA_XDE40_bus_towing_2.jpg) | 2024-08-21 | CC BY 4.0 | 4300streetcar |
| [Interior of MBTA New Flyer XDE40 1406](https://commons.wikimedia.org/wiki/File:Interior_of_MBTA_New_Flyer_XDE40_1406.jpg) | 2024-08-23 | CC BY 4.0 | 4300streetcar |
| [MBTA XDE40 bus interior Dec 2024](https://commons.wikimedia.org/wiki/File:MBTA_XDE40_bus_interior_Dec_2024.jpg) | 2024-12-20 | CC BY 4.0 | 4300streetcar |
| [MBTA New Flyer XDE40 bus interior March 2025](https://commons.wikimedia.org/wiki/File:MBTA_New_Flyer_XDE40_bus_interior_March_2025.jpg) | 2025-03-07 | CC BY 4.0 | 4300streetcar |
| [MBTA New Flyer XDE40 bus builders plate](https://commons.wikimedia.org/wiki/File:MBTA_New_Flyer_XDE40_bus_builders_plate.jpg) | 2025-09-22 | CC BY 4.0 | 4300streetcar |
| [MBTA XDE40 bus at Sullivan May 2026](https://commons.wikimedia.org/wiki/File:MBTA_XDE40_bus_at_Sullivan_May_2026.jpg) | 2026-05-20 | CC BY 4.0 | 4300streetcar |
| [MBTA New Flyer XDE60 bus 1318 interior September 2026 2](https://commons.wikimedia.org/wiki/File:MBTA_New_Flyer_XDE60_bus_1318_interior_September_2026_2.jpg) | 2026-09-12 | CC BY 4.0 | 4300streetcar |
| [MBTA New Flyer XDE60 bus 1318 interior September 2026 1](https://commons.wikimedia.org/wiki/File:MBTA_New_Flyer_XDE60_bus_1318_interior_September_2026_1.jpg) | 2026-09-12 | CC BY 4.0 | 4300streetcar |

**Bluebikes docks**

Not used for a model: the docks were already drawn

| Photo | Date | Licence | Author |
|---|---|---|---|
| [Hubway rack at Dewey Square, August 2012](https://commons.wikimedia.org/wiki/File:Hubway_rack_at_Dewey_Square,_August_2012.jpg) | 2012-08-19 | CC BY 2.0 | David Van Horn from Washington, DC, USA |
| [Bike racks at Blue Hill Avenue station, July 2019](https://commons.wikimedia.org/wiki/File:Bike_racks_at_Blue_Hill_Avenue_station,_July_2019.JPG) | Taken on 29 July 2019 | CC BY-SA 3.0 | Pi.1415926535 |
| [Boston, Massachusetts 2022 - Blue Bikes](https://commons.wikimedia.org/wiki/File:Boston,_Massachusetts_2022_-_Blue_Bikes.jpg) | 2022-04-12 | CC BY 2.0 | Sharon Hahn Darlin |
| [Bike rack (wave style) at Franklin Park Zoo in Boston](https://commons.wikimedia.org/wiki/File:Bike_rack_%28wave_style%29_at_Franklin_Park_Zoo_in_Boston.jpg) | 8 September 2025 (according to … | CC BY-SA 4.0 | IlPinguinoOSM |

**Commuter Rail trains**

Colours of the locomotive and coaches

| Photo | Date | Licence | Author |
|---|---|---|---|
| [MBTA 2038 at South Station, November 2015](https://commons.wikimedia.org/wiki/File:MBTA_2038_at_South_Station,_November_2015.jpg) | Taken on 28 November 2015 | CC BY-SA 4.0 | King TransitMA |
| [MBTA HSP46 Locomotive at Worcester Union Station April 2021](https://commons.wikimedia.org/wiki/File:MBTA_HSP46_Locomotive_at_Worcester_Union_Station_April_2021.jpg) | 2021-04 | CC BY-SA 4.0 | The Boston Railfan |
| [HSP46](https://commons.wikimedia.org/wiki/File:HSP46.jpg) | 2024-01-15 | CC BY-SA 4.0 | Ilia2011 |
| [HSP46 No. 2029 leaving Back Bay station April 2024](https://commons.wikimedia.org/wiki/File:HSP46_No._2029_leaving_Back_Bay_station_April_2024.jpg) | 2024-04-23 | CC BY-SA 4.0 | The Boston Railfan |
| [MBTA HSP46 at Worcester Union Station](https://commons.wikimedia.org/wiki/File:MBTA_HSP46_at_Worcester_Union_Station.jpg) | 2024-09-02 | CC BY 4.0 | 4300streetcar |
| [MBTA MPI HSP46 locomotive from Worcester Union Station garage](https://commons.wikimedia.org/wiki/File:MBTA_MPI_HSP46_locomotive_from_Worcester_Union_Station_garage.jpg) | 2024-09-02 | CC BY 4.0 | 4300streetcar |
| [MPI HSP46 locomotives at Framingham](https://commons.wikimedia.org/wiki/File:MPI_HSP46_locomotives_at_Framingham.jpg) | 2023-11-10 | CC BY 4.0 | 4300streetcar |
| [MBTA MPI HSP46 locomotive at South Station Oct 2024](https://commons.wikimedia.org/wiki/File:MBTA_MPI_HSP46_locomotive_at_South_Station_Oct_2024.jpg) | 2024-10-12 | CC BY 4.0 | 4300streetcar |
| [MBTA 2014 at Fall River Depot 1](https://commons.wikimedia.org/wiki/File:MBTA_2014_at_Fall_River_Depot_1.jpg) | 2025-04-13 | CC BY-SA 4.0 | Edward Orde |
| [MBTA 2014 at Fall River Depot 3](https://commons.wikimedia.org/wiki/File:MBTA_2014_at_Fall_River_Depot_3.jpg) | 2025-04-13 | CC BY-SA 4.0 | Edward Orde |
| [MBTA Commuter Rail MPI-HSP46 2032 and EMD-F40PH3C 1075 together at Boston South…](https://commons.wikimedia.org/wiki/File:MBTA_Commuter_Rail_MPI-HSP46_2032_and_EMD-F40PH3C_1075_together_at_Boston_South_Station_in_July_of_2023.jpg) | 2023-07-20 | CC0 | Awesomerailfanning |
| [MBTA HSP46 2034 departing North Station September 2025](https://commons.wikimedia.org/wiki/File:MBTA_HSP46_2034_departing_North_Station_September_2025.jpg) | 2025-09-18 | CC BY 4.0 | 4300streetcar |
| [MBTA MPI HSP46 locomotive from Worcester Union Station garage (cropped)](https://commons.wikimedia.org/wiki/File:MBTA_MPI_HSP46_locomotive_from_Worcester_Union_Station_garage_%28cropped%29.jpg) | 2024-09-02 | CC BY 4.0 | 4300streetcar |
| [MBTA HSP46 locomotives at Greenbush layover August 2026](https://commons.wikimedia.org/wiki/File:MBTA_HSP46_locomotives_at_Greenbush_layover_August_2026.jpg) | 2026-08-16 | CC BY 4.0 | 4300streetcar |
| [Northbound Orange Line train in the Southwest Corridor, August 2007](https://commons.wikimedia.org/wiki/File:Northbound_Orange_Line_train_in_the_Southwest_Corridor,_August_2007.jpg) | 2007-08-04 | Public domain | MarkinBoston at English Wikipedia |
| [Commuter train passing Forest Hills 1](https://commons.wikimedia.org/wiki/File:Commuter_train_passing_Forest_Hills_1.JPG) | 2012-03-24 | CC BY-SA 3.0 | Pi.1415926535 |

#### Shops, three-deckers and the Arboretum gate, from Mapillary

273 photos, all CC BY-SA 4.0. Used for paint, brick and awning colours and for the look of the gate.

| Photo | Date | Author | What it shows |
|---|---|---|---|
| [3622249217926297](https://www.mapillary.com/app/?pKey=3622249217926297) | 2026-06-25 | jackbikes | Arboretum main gate |
| [1551584459829234](https://www.mapillary.com/app/?pKey=1551584459829234) | 2026-06-25 | jackbikes | Arboretum main gate |
| [1451759576000487](https://www.mapillary.com/app/?pKey=1451759576000487) | 2025-05-19 | Lanka6359 | Arboretum main gate |
| [1223473599488878](https://www.mapillary.com/app/?pKey=1223473599488878) | 2025-05-19 | Lanka6359 | Arboretum main gate |
| [1032578755113716](https://www.mapillary.com/app/?pKey=1032578755113716) | 2025-05-19 | Lanka6359 | Arboretum main gate |
| [691984959895349](https://www.mapillary.com/app/?pKey=691984959895349) | 2025-05-02 | Lanka6359 | Arboretum main gate |
| [1118374224120775](https://www.mapillary.com/app/?pKey=1118374224120775) | 2026-11-04 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1128288766576703](https://www.mapillary.com/app/?pKey=1128288766576703) | 2026-11-04 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1139173505762057](https://www.mapillary.com/app/?pKey=1139173505762057) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1164203712774000](https://www.mapillary.com/app/?pKey=1164203712774000) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1167523135988947](https://www.mapillary.com/app/?pKey=1167523135988947) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1172514051976160](https://www.mapillary.com/app/?pKey=1172514051976160) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1208023897545830](https://www.mapillary.com/app/?pKey=1208023897545830) | 2026-01-15 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1211347541323365](https://www.mapillary.com/app/?pKey=1211347541323365) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1285064180126537](https://www.mapillary.com/app/?pKey=1285064180126537) | 2026-01-15 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1326462822899136](https://www.mapillary.com/app/?pKey=1326462822899136) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1402520267940843](https://www.mapillary.com/app/?pKey=1402520267940843) | 2026-01-15 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1425558199522656](https://www.mapillary.com/app/?pKey=1425558199522656) | 2026-09-14 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1455337046795174](https://www.mapillary.com/app/?pKey=1455337046795174) | 2026-11-23 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1461457475319366](https://www.mapillary.com/app/?pKey=1461457475319366) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1471847818483029](https://www.mapillary.com/app/?pKey=1471847818483029) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1474510471441762](https://www.mapillary.com/app/?pKey=1474510471441762) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1478390401150185](https://www.mapillary.com/app/?pKey=1478390401150185) | 2026-11-23 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1485451226828062](https://www.mapillary.com/app/?pKey=1485451226828062) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1492910792704747](https://www.mapillary.com/app/?pKey=1492910792704747) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1556543916221982](https://www.mapillary.com/app/?pKey=1556543916221982) | 2026-09-14 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1606390710898692](https://www.mapillary.com/app/?pKey=1606390710898692) | 2026-09-14 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1613340443659643](https://www.mapillary.com/app/?pKey=1613340443659643) | 2026-09-14 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1621513962622392](https://www.mapillary.com/app/?pKey=1621513962622392) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1624712776335112](https://www.mapillary.com/app/?pKey=1624712776335112) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1660034579231337](https://www.mapillary.com/app/?pKey=1660034579231337) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1679792176984130](https://www.mapillary.com/app/?pKey=1679792176984130) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1683687323420157](https://www.mapillary.com/app/?pKey=1683687323420157) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1699532711896547](https://www.mapillary.com/app/?pKey=1699532711896547) | 2026-11-23 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1705538907859834](https://www.mapillary.com/app/?pKey=1705538907859834) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1734432901585876](https://www.mapillary.com/app/?pKey=1734432901585876) | 2026-11-23 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1772902797099800](https://www.mapillary.com/app/?pKey=1772902797099800) | 2026-11-04 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1807359416982892](https://www.mapillary.com/app/?pKey=1807359416982892) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1834297614439897](https://www.mapillary.com/app/?pKey=1834297614439897) | 2026-11-11 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1840371820422252](https://www.mapillary.com/app/?pKey=1840371820422252) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1843830156769907](https://www.mapillary.com/app/?pKey=1843830156769907) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1859384641868020](https://www.mapillary.com/app/?pKey=1859384641868020) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1887602628936018](https://www.mapillary.com/app/?pKey=1887602628936018) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1896024274722884](https://www.mapillary.com/app/?pKey=1896024274722884) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1927463445095888](https://www.mapillary.com/app/?pKey=1927463445095888) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1938060923822537](https://www.mapillary.com/app/?pKey=1938060923822537) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1939319457037659](https://www.mapillary.com/app/?pKey=1939319457037659) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1974115066881378](https://www.mapillary.com/app/?pKey=1974115066881378) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [1984945092889883](https://www.mapillary.com/app/?pKey=1984945092889883) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2100429187505216](https://www.mapillary.com/app/?pKey=2100429187505216) | 2026-11-11 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2182251556024152](https://www.mapillary.com/app/?pKey=2182251556024152) | 2026-11-04 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2232929301431860](https://www.mapillary.com/app/?pKey=2232929301431860) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2247456892715863](https://www.mapillary.com/app/?pKey=2247456892715863) | 2026-09-14 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2249370922665665](https://www.mapillary.com/app/?pKey=2249370922665665) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2254869978785863](https://www.mapillary.com/app/?pKey=2254869978785863) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2284376202104175](https://www.mapillary.com/app/?pKey=2284376202104175) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2335770790555402](https://www.mapillary.com/app/?pKey=2335770790555402) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2336188136922379](https://www.mapillary.com/app/?pKey=2336188136922379) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2413651569388296](https://www.mapillary.com/app/?pKey=2413651569388296) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2419587372194023](https://www.mapillary.com/app/?pKey=2419587372194023) | 2026-11-04 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2668804063578211](https://www.mapillary.com/app/?pKey=2668804063578211) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2729455937430904](https://www.mapillary.com/app/?pKey=2729455937430904) | 2026-01-15 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [2757307971333699](https://www.mapillary.com/app/?pKey=2757307971333699) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [29125966090347944](https://www.mapillary.com/app/?pKey=29125966090347944) | 2026-11-18 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [4559379850953523](https://www.mapillary.com/app/?pKey=4559379850953523) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [4622245761375161](https://www.mapillary.com/app/?pKey=4622245761375161) | 2026-11-22 | jackbikes | Opened in a first pass, replaced by a clearer view |
| [4479854812329741](https://www.mapillary.com/app/?pKey=4479854812329741) | 2026-11-22 | jackbikes | Shop front, 1-3 Green St |
| [1120890957581784](https://www.mapillary.com/app/?pKey=1120890957581784) | 2026-11-04 | jackbikes | Shop front, 1-3 Green St |
| [1474736957911643](https://www.mapillary.com/app/?pKey=1474736957911643) | 2026-11-04 | jackbikes | Shop front, 1-3 Green St |
| [1451693627176764](https://www.mapillary.com/app/?pKey=1451693627176764) | 2026-11-22 | jackbikes | Shop front, 108 South St |
| [29732294003055644](https://www.mapillary.com/app/?pKey=29732294003055644) | 2026-11-22 | jackbikes | Shop front, 112-114 South St |
| [1164211846300625](https://www.mapillary.com/app/?pKey=1164211846300625) | 2026-11-18 | jackbikes | Shop front, 112-114 South St |
| [2752496728553705](https://www.mapillary.com/app/?pKey=2752496728553705) | 2026-11-18 | jackbikes | Shop front, 128-136 South St |
| [1197485112973111](https://www.mapillary.com/app/?pKey=1197485112973111) | 2026-11-18 | jackbikes | Shop front, 142-146 South St |
| [1869383664081166](https://www.mapillary.com/app/?pKey=1869383664081166) | 2026-11-18 | jackbikes | Shop front, 142-146 South St |
| [1448894460771179](https://www.mapillary.com/app/?pKey=1448894460771179) | 2026-11-11 | jackbikes | Shop front, 1427 Tremont St |
| [930159656673886](https://www.mapillary.com/app/?pKey=930159656673886) | 2026-04-09 | jackbikes | Shop front, 143-149 Boylston St |
| [1024574536735794](https://www.mapillary.com/app/?pKey=1024574536735794) | 2026-11-23 | jackbikes | Shop front, 1443 Tremont St |
| [1458189766486997](https://www.mapillary.com/app/?pKey=1458189766486997) | 2026-11-23 | jackbikes | Shop front, 1457 Tremont St |
| [1682829493255800](https://www.mapillary.com/app/?pKey=1682829493255800) | 2026-11-18 | jackbikes | Shop front, 148 South St |
| [3096232487395216](https://www.mapillary.com/app/?pKey=3096232487395216) | 2026-11-11 | jackbikes | Shop front, 1480 Tremont St |
| [1886544342479592](https://www.mapillary.com/app/?pKey=1886544342479592) | 2026-11-23 | jackbikes | Shop front, 1508-1510 Tremont St |
| [307996427704190](https://www.mapillary.com/app/?pKey=307996427704190) | 2017-10-04 | lxmbos7 | Shop front, 154 Green St |
| [1869006474227381](https://www.mapillary.com/app/?pKey=1869006474227381) | 2026-11-22 | jackbikes | Shop front, 1575 Tremont St |
| [1654547066057755](https://www.mapillary.com/app/?pKey=1654547066057755) | 2026-11-11 | jackbikes | Shop front, 1600 Tremont St |
| [330511072144244](https://www.mapillary.com/app/?pKey=330511072144244) | 2019-12-21 | lasav55 | Shop front, 1610 Tremont St |
| [1614576443162346](https://www.mapillary.com/app/?pKey=1614576443162346) | 2026-11-11 | jackbikes | Shop front, 1610 Tremont St |
| [5219019958237275](https://www.mapillary.com/app/?pKey=5219019958237275) | 2026-11-11 | jackbikes | Shop front, 1610 Tremont St |
| [1089548240440165](https://www.mapillary.com/app/?pKey=1089548240440165) | 2026-09-14 | jackbikes | Shop front, 162-168 South St |
| [1105910198625976](https://www.mapillary.com/app/?pKey=1105910198625976) | 2026-09-14 | jackbikes | Shop front, 162-168 South St |
| [1655391196045451](https://www.mapillary.com/app/?pKey=1655391196045451) | 2026-11-22 | jackbikes | Shop front, 1627-1633 Tremont St |
| [1363389785720883](https://www.mapillary.com/app/?pKey=1363389785720883) | 2026-11-11 | jackbikes | Shop front, 18-24 Hyde Park Ave |
| [1664664775387945](https://www.mapillary.com/app/?pKey=1664664775387945) | 2026-11-11 | jackbikes | Shop front, 18-24 Hyde Park Ave |
| [1629388375157277](https://www.mapillary.com/app/?pKey=1629388375157277) | 2026-11-22 | jackbikes | Shop front, 2 S Huntington Ave |
| [1445791307645946](https://www.mapillary.com/app/?pKey=1445791307645946) | 2026-09-14 | jackbikes | Shop front, 2-4 Perkins St |
| [806767006934765](https://www.mapillary.com/app/?pKey=806767006934765) | 2017-10-06 | lxmbos8 | Shop front, 2-4 Perkins St |
| [2305884119984301](https://www.mapillary.com/app/?pKey=2305884119984301) | 2026-11-11 | jackbikes | Shop front, 2-4 Perkins St |
| [2175246409780273](https://www.mapillary.com/app/?pKey=2175246409780273) | 2026-11-18 | jackbikes | Shop front, 21 S Huntington Ave |
| [1342176428000902](https://www.mapillary.com/app/?pKey=1342176428000902) | 2026-11-18 | jackbikes | Shop front, 21 S Huntington Ave |
| [304028167948005](https://www.mapillary.com/app/?pKey=304028167948005) | 2017-10-13 | lxmbos7 | Shop front, 223-227 Centre St |
| [2212613358874598](https://www.mapillary.com/app/?pKey=2212613358874598) | 2019-12-21 | lasav55 | Shop front, 223-227 Centre St |
| [2836589363336134](https://www.mapillary.com/app/?pKey=2836589363336134) | 2017-10-06 | lxmbos8 | Shop front, 223-227 Centre St |
| [3166650186874878](https://www.mapillary.com/app/?pKey=3166650186874878) | 2026-11-22 | jackbikes | Shop front, 23 S Huntington Ave |
| [1144616668080656](https://www.mapillary.com/app/?pKey=1144616668080656) | 2026-11-11 | jackbikes | Shop front, 235 Hyde Park Ave |
| [1361931895310572](https://www.mapillary.com/app/?pKey=1361931895310572) | 2025-10-02 | Lanka6359 | Shop front, 262 Hyde Park Ave |
| [4746324795612516](https://www.mapillary.com/app/?pKey=4746324795612516) | 2026-11-22 | jackbikes | Shop front, 3-7 Pond St |
| [992235703681889](https://www.mapillary.com/app/?pKey=992235703681889) | 2026-11-22 | jackbikes | Shop front, 3-7 Pond St |
| [1497847265629510](https://www.mapillary.com/app/?pKey=1497847265629510) | 2026-11-22 | jackbikes | Shop front, 3-7 Pond St |
| [2016525469305962](https://www.mapillary.com/app/?pKey=2016525469305962) | 2026-11-23 | jackbikes | Shop front, 3-7 Seaverns Ave |
| [1589834648354555](https://www.mapillary.com/app/?pKey=1589834648354555) | 2025-05-19 | Lanka6359 | Shop front, 3060 Washington St |
| [1926413468742770](https://www.mapillary.com/app/?pKey=1926413468742770) | 2026-11-04 | jackbikes | Shop front, 3115 Washington St |
| [1455516089654201](https://www.mapillary.com/app/?pKey=1455516089654201) | 2026-04-09 | jackbikes | Shop front, 3133 Washington St |
| [834801807390577](https://www.mapillary.com/app/?pKey=834801807390577) | 2019-12-21 | lasav55 | Shop front, 315 Centre St |
| [1038039938280691](https://www.mapillary.com/app/?pKey=1038039938280691) | 2025-05-19 | Lanka6359 | Shop front, 3193-3201 Washington St |
| [1195095729253401](https://www.mapillary.com/app/?pKey=1195095729253401) | 2026-04-09 | jackbikes | Shop front, 3198-3204 Washington St |
| [2488812784979945](https://www.mapillary.com/app/?pKey=2488812784979945) | 2026-11-04 | jackbikes | Shop front, 3203-3213 Washington St |
| [1840402947282011](https://www.mapillary.com/app/?pKey=1840402947282011) | 2026-11-22 | jackbikes | Shop front, 33-39 S Huntington Ave |
| [1192559733437740](https://www.mapillary.com/app/?pKey=1192559733437740) | 2026-11-23 | jackbikes | Shop front, 331 Centre St |
| [725964539957543](https://www.mapillary.com/app/?pKey=725964539957543) | 2025-05-19 | Lanka6359 | Shop front, 3345-3349 Washington St |
| [1810716050139166](https://www.mapillary.com/app/?pKey=1810716050139166) | 2026-11-23 | jackbikes | Shop front, 335 Centre St |
| [1886822635639676](https://www.mapillary.com/app/?pKey=1886822635639676) | 2026-11-18 | jackbikes | Shop front, 34-50 South St |
| [1849959382818340](https://www.mapillary.com/app/?pKey=1849959382818340) | 2026-11-18 | jackbikes | Shop front, 34-50 South St |
| [1680263630283123](https://www.mapillary.com/app/?pKey=1680263630283123) | 2026-11-18 | jackbikes | Shop front, 34-50 South St |
| [1068353072947798](https://www.mapillary.com/app/?pKey=1068353072947798) | 2026-11-23 | jackbikes | Shop front, 340 Centre St |
| [1856493848815861](https://www.mapillary.com/app/?pKey=1856493848815861) | 2026-11-23 | jackbikes | Shop front, 345 Centre St |
| [1135163166173616](https://www.mapillary.com/app/?pKey=1135163166173616) | 2026-11-23 | jackbikes | Shop front, 349 Centre St |
| [1820175962459200](https://www.mapillary.com/app/?pKey=1820175962459200) | 2026-11-04 | jackbikes | Shop front, 3492-3498 Washington St |
| [2613981342359327](https://www.mapillary.com/app/?pKey=2613981342359327) | 2026-11-04 | jackbikes | Shop front, 3512-3514 Washington St |
| [1621047762210059](https://www.mapillary.com/app/?pKey=1621047762210059) | 2026-11-04 | jackbikes | Shop front, 3514 Washington St |
| [1046125343510058](https://www.mapillary.com/app/?pKey=1046125343510058) | 2025-05-19 | Lanka6359 | Shop front, 3525 Washington St |
| [711638734735225](https://www.mapillary.com/app/?pKey=711638734735225) | 2025-05-19 | Lanka6359 | Shop front, 3525 Washington St |
| [1657326025938518](https://www.mapillary.com/app/?pKey=1657326025938518) | 2026-11-11 | jackbikes | Shop front, 358 Centre St |
| [1553532905929710](https://www.mapillary.com/app/?pKey=1553532905929710) | 2026-01-15 | jackbikes | Shop front, 3694 Washington St |
| [4222234431438794](https://www.mapillary.com/app/?pKey=4222234431438794) | 2026-01-15 | jackbikes | Shop front, 3700 Washington St |
| [892744899808434](https://www.mapillary.com/app/?pKey=892744899808434) | 2026-01-15 | jackbikes | Shop front, 3702 Washington St |
| [856590720529765](https://www.mapillary.com/app/?pKey=856590720529765) | 2026-01-15 | jackbikes | Shop front, 3704 Washington St |
| [1339873477824350](https://www.mapillary.com/app/?pKey=1339873477824350) | 2026-01-15 | jackbikes | Shop front, 3706 Washington St |
| [1572027757440778](https://www.mapillary.com/app/?pKey=1572027757440778) | 2026-01-15 | jackbikes | Shop front, 3708 Washington St |
| [895512702868710](https://www.mapillary.com/app/?pKey=895512702868710) | 2026-01-15 | jackbikes | Shop front, 3710 Washington St |
| [859173036738265](https://www.mapillary.com/app/?pKey=859173036738265) | 2026-01-15 | jackbikes | Shop front, 3716-3724 Washington St |
| [1422641795940207](https://www.mapillary.com/app/?pKey=1422641795940207) | 2026-01-15 | jackbikes | Shop front, 3716-3724 Washington St |
| [1559812255212558](https://www.mapillary.com/app/?pKey=1559812255212558) | 2026-09-14 | jackbikes | Shop front, 372-374 Centre St |
| [1158679346509289](https://www.mapillary.com/app/?pKey=1158679346509289) | 2026-11-23 | jackbikes | Shop front, 377A Centre St |
| [1573076987233080](https://www.mapillary.com/app/?pKey=1573076987233080) | 2026-01-15 | jackbikes | Shop front, 38-42 Hyde Park Ave |
| [1176774795004550](https://www.mapillary.com/app/?pKey=1176774795004550) | 2026-11-04 | jackbikes | Shop front, 3815 Washington St |
| [2095405397876003](https://www.mapillary.com/app/?pKey=2095405397876003) | 2026-01-15 | jackbikes | Shop front, 3840 Washington St |
| [1456897062724142](https://www.mapillary.com/app/?pKey=1456897062724142) | 2026-01-15 | jackbikes | Shop front, 3859 Washington St |
| [942292799905967](https://www.mapillary.com/app/?pKey=942292799905967) | 2017-10-09 | lxmbos9 | Shop front, 386-386A Centre St |
| [2554985638279513](https://www.mapillary.com/app/?pKey=2554985638279513) | 2026-09-14 | jackbikes | Shop front, 3867-3875 Washington St |
| [1116566704057190](https://www.mapillary.com/app/?pKey=1116566704057190) | 2026-09-14 | jackbikes | Shop front, 387-399 Centre St |
| [1238548341467204](https://www.mapillary.com/app/?pKey=1238548341467204) | 2026-01-15 | jackbikes | Shop front, 3870 Washington St |
| [1551802866035900](https://www.mapillary.com/app/?pKey=1551802866035900) | 2026-01-15 | jackbikes | Shop front, 3995-3997 Washington St |
| [1824645172134575](https://www.mapillary.com/app/?pKey=1824645172134575) | 2026-11-18 | jackbikes | Shop front, 460-468 Centre St |
| [4615014595435065](https://www.mapillary.com/app/?pKey=4615014595435065) | 2026-11-11 | jackbikes | Shop front, 460-468 Centre St; Shop front, 456 Centre St |
| [28878157178522978](https://www.mapillary.com/app/?pKey=28878157178522978) | 2026-11-18 | jackbikes | Shop front, 461 Centre St |
| [1116003494764956](https://www.mapillary.com/app/?pKey=1116003494764956) | 2026-11-22 | jackbikes | Shop front, 482-488 Centre St |
| [29573001649002236](https://www.mapillary.com/app/?pKey=29573001649002236) | 2026-11-22 | jackbikes | Shop front, 482-488 Centre St |
| [1131652212779514](https://www.mapillary.com/app/?pKey=1131652212779514) | 2026-11-04 | jackbikes | Shop front, 5-7 Green St |
| [1470902128342129](https://www.mapillary.com/app/?pKey=1470902128342129) | 2026-11-22 | jackbikes | Shop front, 55 South St |
| [1136467695416392](https://www.mapillary.com/app/?pKey=1136467695416392) | 2026-11-04 | jackbikes | Shop front, 560 Huntington Ave |
| [2612047445930573](https://www.mapillary.com/app/?pKey=2612047445930573) | 2026-11-18 | jackbikes | Shop front, 57-61 South St |
| [2472774040194458](https://www.mapillary.com/app/?pKey=2472774040194458) | 2026-11-18 | jackbikes | Shop front, 6 Seaverns Ave; Shop front, 663 Centre St |
| [1040312368469198](https://www.mapillary.com/app/?pKey=1040312368469198) | 2026-11-23 | jackbikes | Shop front, 6 Seaverns Ave |
| [29206665108984889](https://www.mapillary.com/app/?pKey=29206665108984889) | 2026-11-23 | jackbikes | Shop front, 6 Seaverns Ave; Shop front, 3-7 Seaverns Ave |
| [1784582855901490](https://www.mapillary.com/app/?pKey=1784582855901490) | 2026-09-14 | jackbikes | Shop front, 60-66 South St |
| [1085757434249578](https://www.mapillary.com/app/?pKey=1085757434249578) | 2026-09-14 | jackbikes | Shop front, 60-66 South St |
| [1738135244684694](https://www.mapillary.com/app/?pKey=1738135244684694) | 2026-09-14 | jackbikes | Shop front, 61 South St |
| [2273724407122143](https://www.mapillary.com/app/?pKey=2273724407122143) | 2026-11-22 | jackbikes | Shop front, 613 Centre St; Shop front, 612 Centre St |
| [4625430207728743](https://www.mapillary.com/app/?pKey=4625430207728743) | 2026-11-22 | jackbikes | Shop front, 613 Centre St |
| [3567027423464771](https://www.mapillary.com/app/?pKey=3567027423464771) | 2026-11-22 | jackbikes | Shop front, 640-644 Centre St |
| [1149350770863551](https://www.mapillary.com/app/?pKey=1149350770863551) | 2026-11-11 | jackbikes | Shop front, 66 Boylston St |
| [2186000942315993](https://www.mapillary.com/app/?pKey=2186000942315993) | 2026-11-04 | jackbikes | Shop front, 662 Centre St |
| [1810539920177718](https://www.mapillary.com/app/?pKey=1810539920177718) | 2026-11-22 | jackbikes | Shop front, 663 Centre St |
| [1707805457690736](https://www.mapillary.com/app/?pKey=1707805457690736) | 2026-11-22 | jackbikes | Shop front, 683-691 Centre St |
| [1157097910147634](https://www.mapillary.com/app/?pKey=1157097910147634) | 2026-11-18 | jackbikes | Shop front, 684 Centre St |
| [2317265079032955](https://www.mapillary.com/app/?pKey=2317265079032955) | 2026-09-14 | jackbikes | Shop front, 693-697 Centre St |
| [1020238201108910](https://www.mapillary.com/app/?pKey=1020238201108910) | 2026-11-23 | jackbikes | Shop front, 693-697 Centre St |
| [1120597370744392](https://www.mapillary.com/app/?pKey=1120597370744392) | 2026-11-22 | jackbikes | Shop front, 701 Centre St |
| [1846434126775679](https://www.mapillary.com/app/?pKey=1846434126775679) | 2026-11-22 | jackbikes | Shop front, 707A-711 Centre St |
| [1661370169016735](https://www.mapillary.com/app/?pKey=1661370169016735) | 2026-11-22 | jackbikes | Shop front, 713 Centre St |
| [1136226098811927](https://www.mapillary.com/app/?pKey=1136226098811927) | 2026-11-23 | jackbikes | Shop front, 713 Centre St |
| [1502880828621647](https://www.mapillary.com/app/?pKey=1502880828621647) | 2026-11-11 | jackbikes | Shop front, 714B-722 Huntington Ave |
| [2436309856898913](https://www.mapillary.com/app/?pKey=2436309856898913) | 2026-11-18 | jackbikes | Shop front, 717-723 Centre St |
| [2189406332013937](https://www.mapillary.com/app/?pKey=2189406332013937) | 2026-11-22 | jackbikes | Shop front, 720 Centre St |
| [1621254752815542](https://www.mapillary.com/app/?pKey=1621254752815542) | 2026-11-23 | jackbikes | Shop front, 720 Centre St |
| [4195421907423211](https://www.mapillary.com/app/?pKey=4195421907423211) | 2026-11-22 | jackbikes | Shop front, 724A Huntington Ave |
| [1174977675183720](https://www.mapillary.com/app/?pKey=1174977675183720) | 2026-11-22 | jackbikes | Shop front, 724A Huntington Ave |
| [1210027041351912](https://www.mapillary.com/app/?pKey=1210027041351912) | 2026-11-22 | jackbikes | Shop front, 724A Huntington Ave |
| [1652559326332620](https://www.mapillary.com/app/?pKey=1652559326332620) | 2026-11-22 | jackbikes | Shop front, 725 Centre St |
| [1091625563903443](https://www.mapillary.com/app/?pKey=1091625563903443) | 2026-11-22 | jackbikes | Shop front, 733 Huntington Ave |
| [1842276076964742](https://www.mapillary.com/app/?pKey=1842276076964742) | 2026-11-22 | jackbikes | Shop front, 733-747 Huntington Ave |
| [2175630769719748](https://www.mapillary.com/app/?pKey=2175630769719748) | 2026-11-18 | jackbikes | Shop front, 740 Centre St |
| [1681758379947842](https://www.mapillary.com/app/?pKey=1681758379947842) | 2026-11-04 | jackbikes | Shop front, 741 Centre St |
| [1779789299797115](https://www.mapillary.com/app/?pKey=1779789299797115) | 2026-11-22 | jackbikes | Shop front, 741 Centre St |
| [29777654211842227](https://www.mapillary.com/app/?pKey=29777654211842227) | 2026-11-22 | jackbikes | Shop front, 746 Huntington Ave |
| [2000590120915299](https://www.mapillary.com/app/?pKey=2000590120915299) | 2026-11-22 | jackbikes | Shop front, 750 Huntington Ave |
| [1642706324302910](https://www.mapillary.com/app/?pKey=1642706324302910) | 2026-11-18 | jackbikes | Shop front, 752 Huntington Ave |
| [1164238862644562](https://www.mapillary.com/app/?pKey=1164238862644562) | 2026-11-18 | jackbikes | Shop front, 754 Huntington Ave |
| [1359478506096733](https://www.mapillary.com/app/?pKey=1359478506096733) | 2026-09-14 | jackbikes | Shop front, 761 Centre St |
| [1663443105435585](https://www.mapillary.com/app/?pKey=1663443105435585) | 2026-11-22 | jackbikes | Shop front, 761 Centre St |
| [1614228849973274](https://www.mapillary.com/app/?pKey=1614228849973274) | 2026-11-23 | jackbikes | Shop front, 761 Centre St |
| [1129863663200310](https://www.mapillary.com/app/?pKey=1129863663200310) | 2026-11-23 | jackbikes | Shop front, 761 Centre St |
| [1138770511966651](https://www.mapillary.com/app/?pKey=1138770511966651) | 2026-11-11 | jackbikes | Shop front, 788 Huntington Ave |
| [1459672819708630](https://www.mapillary.com/app/?pKey=1459672819708630) | 2026-11-22 | jackbikes | Shop front, 82 South St |
| [40620200897593598](https://www.mapillary.com/app/?pKey=40620200897593598) | 2026-11-23 | jackbikes | Shop front, 85-91 Seaverns Ave |
| [1183507010774454](https://www.mapillary.com/app/?pKey=1183507010774454) | 2026-11-11 | jackbikes | Shop front, 93 Hyde Park Ave |
| [1119215717492702](https://www.mapillary.com/app/?pKey=1119215717492702) | 2026-11-11 | jackbikes | Three-decker, 1 Belmore Ter |
| [412560644921339](https://www.mapillary.com/app/?pKey=412560644921339) | 2024-05-10 | azsr | Three-decker, 1 Sachem St |
| [1434642797178075](https://www.mapillary.com/app/?pKey=1434642797178075) | 2024-05-10 | azsr | Three-decker, 101 Calumet St |
| [972294087738001](https://www.mapillary.com/app/?pKey=972294087738001) | 2024-05-10 | azsr | Three-decker, 103 Calumet St |
| [180674693820120](https://www.mapillary.com/app/?pKey=180674693820120) | 2017-10-12 | lxmbos7 | Three-decker, 106 Rockview St |
| [1686692866189448](https://www.mapillary.com/app/?pKey=1686692866189448) | 2026-11-22 | jackbikes | Three-decker, 11 Iroquois St |
| [1076771653424360](https://www.mapillary.com/app/?pKey=1076771653424360) | 2024-05-10 | azsr | Three-decker, 112 Hillside St |
| [507374327299132](https://www.mapillary.com/app/?pKey=507374327299132) | 2017-10-02 | lxmbos11 | Three-decker, 113-115 Hillside St |
| [1454014872863006](https://www.mapillary.com/app/?pKey=1454014872863006) | 2026-11-22 | jackbikes | Three-decker, 121 Calumet St |
| [1040371629091142](https://www.mapillary.com/app/?pKey=1040371629091142) | 2026-11-22 | jackbikes | Three-decker, 135 Calumet St |
| [1148075617806159](https://www.mapillary.com/app/?pKey=1148075617806159) | 2026-11-22 | jackbikes | Three-decker, 137 Calumet St |
| [495956428269599](https://www.mapillary.com/app/?pKey=495956428269599) | 2019-12-21 | lasav55 | Three-decker, 141 Hillside St |
| [510686553288472](https://www.mapillary.com/app/?pKey=510686553288472) | 2019-12-21 | lasav55 | Three-decker, 143 Hillside St |
| [953003562118921](https://www.mapillary.com/app/?pKey=953003562118921) | 2021-05-01 | azsr | Three-decker, 144 Hillside St |
| [1132609710579860](https://www.mapillary.com/app/?pKey=1132609710579860) | 2019-12-21 | lasav55 | Three-decker, 146 Hillside St |
| [927180340482023](https://www.mapillary.com/app/?pKey=927180340482023) | 2026-11-22 | jackbikes | Three-decker, 148 Calumet St |
| [590837821899464](https://www.mapillary.com/app/?pKey=590837821899464) | 2021-05-01 | azsr | Three-decker, 148 Hillside St |
| [802857017009226](https://www.mapillary.com/app/?pKey=802857017009226) | 2021-05-01 | azsr | Three-decker, 151 Hillside St |
| [29356744223989106](https://www.mapillary.com/app/?pKey=29356744223989106) | 2026-11-22 | jackbikes | Three-decker, 1572 Tremont St |
| [1122891324005093](https://www.mapillary.com/app/?pKey=1122891324005093) | 2026-11-11 | jackbikes | Three-decker, 1580 Tremont St |
| [781967500530222](https://www.mapillary.com/app/?pKey=781967500530222) | 2024-04-21 | azsr | Three-decker, 164 Calumet St |
| [161884562534951](https://www.mapillary.com/app/?pKey=161884562534951) | 2019-12-21 | lasav55 | Three-decker, 169 Calumet St |
| [1392237216320094](https://www.mapillary.com/app/?pKey=1392237216320094) | 2026-11-11 | jackbikes | Three-decker, 17 Boylston St |
| [321914789321167](https://www.mapillary.com/app/?pKey=321914789321167) | 2019-12-21 | lasav55 | Three-decker, 17 Sachem St |
| [476519080239588](https://www.mapillary.com/app/?pKey=476519080239588) | 2017-10-06 | lxmbos7 | Three-decker, 176 Hillside St |
| [1460328142738192](https://www.mapillary.com/app/?pKey=1460328142738192) | 2026-11-11 | jackbikes | Three-decker, 19 Boylston St |
| [228423032051271](https://www.mapillary.com/app/?pKey=228423032051271) | 2021-05-01 | azsr | Three-decker, 19 Sachem St |
| [973192872107235](https://www.mapillary.com/app/?pKey=973192872107235) | 2026-11-11 | jackbikes | Three-decker, 20 Boylston St |
| [1161062716855326](https://www.mapillary.com/app/?pKey=1161062716855326) | 2026-11-11 | jackbikes | Three-decker, 21 Boylston St |
| [1085052257887448](https://www.mapillary.com/app/?pKey=1085052257887448) | 2026-11-11 | jackbikes | Three-decker, 25 Boylston St |
| [2090278535010293](https://www.mapillary.com/app/?pKey=2090278535010293) | 2026-11-11 | jackbikes | Three-decker, 26 Boylston St |
| [2227567277789079](https://www.mapillary.com/app/?pKey=2227567277789079) | 2026-11-04 | jackbikes | Three-decker, 267 Chestnut Ave |
| [2040720723998980](https://www.mapillary.com/app/?pKey=2040720723998980) | 2026-11-23 | jackbikes | Three-decker, 267 Lamartine St |
| [1486423982259105](https://www.mapillary.com/app/?pKey=1486423982259105) | 2024-05-10 | azsr | Three-decker, 33 Calumet St |
| [481364473068694](https://www.mapillary.com/app/?pKey=481364473068694) | 2019-12-21 | lasav55 | Three-decker, 34 Calumet St |
| [373691500687525](https://www.mapillary.com/app/?pKey=373691500687525) | 2019-12-21 | lasav55 | Three-decker, 35 Wait St |
| [384327201271444](https://www.mapillary.com/app/?pKey=384327201271444) | 2024-05-10 | azsr | Three-decker, 37 Calumet St |
| [798253187747570](https://www.mapillary.com/app/?pKey=798253187747570) | 2019-12-21 | lasav55 | Three-decker, 38 Calumet St |
| [506156377412437](https://www.mapillary.com/app/?pKey=506156377412437) | 2017-10-12 | lxmbos7 | Three-decker, 40 Forbes St |
| [1567210398772015](https://www.mapillary.com/app/?pKey=1567210398772015) | 2026-11-11 | jackbikes | Three-decker, 400 Centre St |
| [2126087271345645](https://www.mapillary.com/app/?pKey=2126087271345645) | 2026-11-11 | jackbikes | Three-decker, 402 Centre St |
| [2211956356118741](https://www.mapillary.com/app/?pKey=2211956356118741) | 2026-11-11 | jackbikes | Three-decker, 404 Centre St |
| [177004634315534](https://www.mapillary.com/app/?pKey=177004634315534) | 2019-12-21 | lasav55 | Three-decker, 45 Cherokee St |
| [427350741629443](https://www.mapillary.com/app/?pKey=427350741629443) | 2017-10-12 | lxmbos7 | Three-decker, 49 Saint John St |
| [1387570548610169](https://www.mapillary.com/app/?pKey=1387570548610169) | 2024-05-10 | azsr | Three-decker, 51-53 Calumet St |
| [984212185973819](https://www.mapillary.com/app/?pKey=984212185973819) | 2024-05-10 | azsr | Three-decker, 53 Hillside St |
| [835339767401924](https://www.mapillary.com/app/?pKey=835339767401924) | 2021-05-01 | azsr | Three-decker, 54 Calumet St |
| [3273680432769576](https://www.mapillary.com/app/?pKey=3273680432769576) | 2024-05-10 | azsr | Three-decker, 55 Calumet St |
| [1139234693950760](https://www.mapillary.com/app/?pKey=1139234693950760) | 2024-05-10 | azsr | Three-decker, 59 Calumet St |
| [29672571202355855](https://www.mapillary.com/app/?pKey=29672571202355855) | 2026-11-22 | jackbikes | Three-decker, 6 Pond St |
| [2333364237458399](https://www.mapillary.com/app/?pKey=2333364237458399) | 2026-11-23 | jackbikes | Three-decker, 62 Seaverns Ave |
| [2946867275668485](https://www.mapillary.com/app/?pKey=2946867275668485) | 2026-09-14 | jackbikes | Three-decker, 623 Centre St |
| [1370154353667332](https://www.mapillary.com/app/?pKey=1370154353667332) | 2024-05-10 | azsr | Three-decker, 65 Hillside St |
| [1174868160189110](https://www.mapillary.com/app/?pKey=1174868160189110) | 2024-05-10 | azsr | Three-decker, 66 Calumet St |
| [1194889268327878](https://www.mapillary.com/app/?pKey=1194889268327878) | 2024-05-10 | azsr | Three-decker, 7 Oswald St |
| [2683492805150153](https://www.mapillary.com/app/?pKey=2683492805150153) | 2024-05-10 | azsr | Three-decker, 70 Hillside St |
| [1139491939862446](https://www.mapillary.com/app/?pKey=1139491939862446) | 2019-12-21 | lasav55 | Three-decker, 71 Hillside St |
| [455881036983591](https://www.mapillary.com/app/?pKey=455881036983591) | 2024-05-10 | azsr | Three-decker, 72 Hillside St |
| [1776299433443796](https://www.mapillary.com/app/?pKey=1776299433443796) | 2026-11-22 | jackbikes | Three-decker, 73 Iroquois St |
| [177914970900973](https://www.mapillary.com/app/?pKey=177914970900973) | 2019-12-21 | lasav55 | Three-decker, 8 Darling St |
| [132224965618737](https://www.mapillary.com/app/?pKey=132224965618737) | 2019-12-21 | lasav55 | Three-decker, 8 Eldora St |
| [945382026034522](https://www.mapillary.com/app/?pKey=945382026034522) | 2017-10-12 | lxmbos7 | Three-decker, 81 Green St |
| [238835398011953](https://www.mapillary.com/app/?pKey=238835398011953) | 2021-05-01 | azsr | Three-decker, 84 Calumet St |
| [1440557501587144](https://www.mapillary.com/app/?pKey=1440557501587144) | 2026-11-22 | jackbikes | Three-decker, 85 Hillside St |
| [450233097694814](https://www.mapillary.com/app/?pKey=450233097694814) | 2024-05-10 | azsr | Three-decker, 88 Calumet St |
| [544053553252110](https://www.mapillary.com/app/?pKey=544053553252110) | 2019-12-21 | lasav55 | Three-decker, 9 Sunset St |
| [488490762390105](https://www.mapillary.com/app/?pKey=488490762390105) | 2021-05-01 | azsr | Three-decker, 97 Hillside St |

<!-- end photos -->

### Found by the test of a whole visit

`tools/visit.mjs` goes through one visit by pressing the page's own buttons, at desktop and phone size. It showed two things that the tests of single parts had missed:

- **A bicycle could start with its wheel against a parked car.** Someone who looks at a shop and then presses Bike faces the row of parked cars, and W did nothing. The bicycle still faces where the visitor looks, but with less than 6 m of room ahead it turns to the nearest direction with a clear way. Before, 11 of 84 test starts got nowhere. Now none do.
- **An open card covered the first keys of the controls line.** The line now stands in the middle of the space beside the card.

## Version 1.0.1

### After dark the visit starts on Centre Street

The first version set everybody down over Jamaica Pond, which at night is the darkest place on the map. About 25 minutes after sunset **Explore JP** now leads to Centre Street, between Costello's Tavern and Galway House.

- **Why this block.** It is lively and it is Centre Street. Going by the recorded opening hours, no other block has more places open from Monday to Saturday until 11 PM: 8 within 60 m at 8:30 PM on a Wednesday, against 7 at Brigham Circle, the next best. Late on Sundays and every night after 11 PM Brigham Circle can have one or two more.
- **Nothing was lit up for it.** The windows follow the opening hours, as before. At 12:30 AM the street is quiet and most shops are dark.
- **On a tall screen** the camera stands a little further north and faces the row of shops. The first view would have shown an apartment house and little else.
- With less motion asked for, the visit starts there without a glide. The guided flight and shared links are as before.

### The pond at night

- **It was drawn too dark.** Seen from above, water mirrors only a small part of the light, so the pond was black from sunset on, even under a bright evening sky. From dusk on it now mirrors more than it would by day. That is a choice made to be able to see it, not a measurement.
- **Lamps on the shore draw long streaks** across the water, broken up by the ripples.
- **Eyes get used to the dark.** Where few lamps stand near, and above open water, the picture is brightened, up to 2.5 times, and less over snow. A night with a moon stays brighter than one without. Lit streets look as they did.
- It costs about 0.7 ms a picture over the pond at High, which then takes at most 13.0 ms, and 0.1 to 0.3 ms on Low.

### The pause after Explore JP

The picture stood still for about half a second at night and 0.4 seconds by day, in two parts. Four things caused it, found with the browser's own record of what reaches the screen:

1. Opening the sound device took 107 ms. It is now opened silently while the film runs, and starts with the press.
2. By night the sun is gone and every material needs another version of its shader, about 150 ms in all. These are now built behind the film, a few in each picture.
3. The color of the sunlight was read back from the graphics chip twice, 74 and 115 ms. It is now worked out by the processor, with the same result to within 0.00001.
4. The new sky was painted in one piece. It is now painted in 28 strips, out of sight.

| Longest time one picture stayed on the screen after the press | Before | After |
|---|---|---|
| Laptop, 9 PM | 175 to 330 ms | 33 ms |
| Phone size, 9 PM | 184 ms | 33 ms |
| Laptop, noon | 227 to 261 ms | 32 ms |

Someone who presses in the first second, before the world has loaded, still waits for it: about 4.5 seconds at night instead of 4.9, and 4.1 at noon instead of 4.8.
