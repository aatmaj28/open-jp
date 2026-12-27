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
