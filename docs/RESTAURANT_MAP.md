# Recommendation map

The results page has an interactive Leaflet map centered on the entered ZIP, a radius circle, numbered branch pins, and Google Maps directions in each popup. An expandable address/directions list provides a text alternative. Meal search and the map use the same radius lookup. Only meals from mapped catalog chains appear, and the map shows each branch once.

## Data and behavior

- ZIP centers come from a bundled GeoNames snapshot with over 40,000 US ZIP codes. If a ZIP is missing from that snapshot, the app tries the configured ZIP service. Some valid ZIPs may have no usable reference point. The ZIP center is approximate, especially for special-purpose ZIPs.
- The default branch directory includes only chains whose meals are in the catalog. A latitude index narrows the candidates before exact straight-line distance filtering. The directory ships with the server and uses no branch database or per-search branch provider requests.
- Each row links to the chain’s official branch listing. Directory coverage and locations can change. A mapped branch establishes chain presence, and individual meal availability remains unverified.
- Google Maps directions use the branch coordinates and leave the starting point to Google Maps. The app requires no GPS permission.
- The ZIP lookup times out after five seconds. A configured live branch lookup times out after ten seconds and falls back to the directory on failure. A bounded per-Worker cache holds up to 100 responses and reuses successful results for 15 minutes. Identical requests share in-flight work. Changing nutrition filters reuses the radius lookup.
- Directions remain available in the address list if map tiles fail. The map and meal search share the same branch results.

## Refresh the location data

From `app`, run `node scripts/update-branch-directory.mjs` to fetch the latest Chick-fil-A, Chipotle, and Panda Express feeds from [All the Places](https://www.alltheplaces.xyz/). The published feed is [dedicated to the public domain under CC0](https://github.com/alltheplaces/alltheplaces#license). Commit the refreshed directory alongside any related changes. Its date identifies the oldest feed used in the snapshot. The script verifies the number of usable records before replacing the file. Use `python scripts/update-zip-directory.py` to refresh the ZIP centers from [GeoNames postal-code data](https://download.geonames.org/export/zip/), distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). FoodieGoals keeps the ZIP, locality, and coordinates and selects one representative center per ZIP.

## Licenses, service policy, and privacy

[Leaflet](https://leafletjs.com/) is distributed under BSD-2-Clause; its package license is retained. OpenStreetMap map and branch data is attributed and linked to the [ODbL notice](https://www.openstreetmap.org/copyright). The branch response includes the source object URL; OSM location data remains separate from the restaurant nutrition catalog. No restaurant logo assets are used in map pins.

The browser requests visible tiles from OpenStreetMap and attributes them in the map. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). For ZIPs outside the bundled snapshot, the server uses Zippopotam.us. The optional `FOODIE_ZIP_BASE_URL` Worker binding replaces this default ZIP directory and lookup with a compatible service. The verified ZIP centers shipped separately remain fast paths.

Set the optional `FOODIE_OVERPASS_URL` Worker binding to use a hosted or self-managed Overpass provider. That provider receives ZIP coordinates, the radius, and catalog chain names. The endpoint accepts a form-encoded query and returns Overpass JSON. The [public Overpass usage guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) describes limits for shared instances.

Directions format follows [Google Maps URLs documentation](https://developers.google.com/maps/documentation/urls/get-started). No food-order availability, driving-distance estimate, complete branch directory, native iOS behavior, or legal clearance is implied.

## Verification

Automated tests cover coordinate validity, destination encoding, ZIP/radius/chain validation, chain filtering, source IDs, duplicate branches, radius filtering, closed listings, way centers, provider failure, partial results, and missing ZIPs. API tests cover validation and the cached ZIP-center response. Live Boston lookup returned 18 sourced locations within five miles during development; counts can change as data changes.
