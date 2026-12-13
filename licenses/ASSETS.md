# Asset notices

- `assets/saudi-night-*.webp`: NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. [Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) (500 m tile C1 and 3 km global map), projected and color graded for the loading screen. City lights are illustrative, not live telemetry.

- `frontend/assets/satellite.glb` and `person.svg`: newly generated project assets. Reusable without attribution under CC0-1.0. Generator source is included in tools/build_model.py (development-only dependencies: trimesh, numpy).
- Earth texture: supplied in the original project as earth_nasa.jpg and attributed there to NASA / GSFC Scientific Visualization Studio. Preserved unchanged. Original provenance retained. No spacecraft texture or logo is represented as live telemetry.
- CesiumJS 1.130.0: Apache 2.0; license included. Distribution retains its bundled assets and notices.
- Plotly.js 3.0.1: MIT; license included.
- Original scientific code and data remain the user's supplied project materials, with their provenance intact.
- `site/assets/falak-logo.png`: supplied by the user for FALAK's identity in the November 2026 interface update; used unchanged. This logo is not covered by the CC0 statement for the older vector illustrations below.

Python-edition additions:
- `logo.svg` and `satellite-preview.svg`: original vector interface illustrations for this project, CC0-1.0. The preview illustration is distinct from the interactive GLB mesh.
- `satellite-mesh.json`: triangle data exported from the same project GLB for CPU compatibility rendering; CC0-1.0.
- `saudi.geojson`: Saudi Arabia feature from Natural Earth 110m admin-0 countries, public domain. Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson . Generalized boundary; not survey or legal data.
