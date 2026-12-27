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

- **Only the block is exported for now.** Nine 250 m tiles around Monument Square. The rest waits for review of the block.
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
- **No reference photos were found**, so paint colours come from records where they exist and are estimated elsewhere.
