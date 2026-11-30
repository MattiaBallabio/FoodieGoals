# Recommendation map

The results page has an interactive Leaflet map centered on the entered ZIP, a radius circle, numbered branch pins, and Google Maps directions in each popup. An expandable address/directions list provides a text alternative. Meal search and the map use the same radius lookup. Only meals from mapped catalog chains appear, and the map shows each branch once.

## Data and behavior

- Stored ZIP centers for 44406, 44512, 10001, and 02108 are fast paths. Other five-digit US ZIPs are resolved on demand. Some valid ZIPs, including special-purpose ZIPs, may have no usable reference point in the configured provider. An unmapped ZIP, a provider outage, and an empty branch lookup have distinct statuses.
- Branches come from OpenStreetMap through Overpass. Only recognized current amenity/name or brand tags with valid coordinates within the requested radius are retained. Building centers may be used; entrances, hours, and menu availability are not verified. Same-chain representations within approximately 40 meters are deduplicated, which can merge closely adjacent listings.
- Only returned sourced coordinates become pins. Community data can be incomplete or stale. A successful empty lookup is not a guarantee that no branches exist. Partial/error responses are not presented as complete results. Mapped branches determine which catalog chains appear and which branch is closest. Branch stock remains unverified.
- Google Maps links use exact destination coordinates and omit the origin so Google can ask for or use the user's starting location. The browser/app decides how to open them. No GPS permission, Google API key, or Google route calculation is used inside FoodieGoals.
- ZIP and branch requests have five- and ten-second timeouts, respectively. A bounded cache keeps up to 100 responses per Worker instance. It reuses successful results for 15 minutes, unmapped ZIP responses for one minute, and provider failures for five seconds. Identical in-flight requests share work, with at most four distinct requests at once per instance. Changing nutrition filters reuses the radius lookup.
- Pins and directions remain available in the list if map tiles fail. During an outage, a small fallback list of branches sourced from official listings covers parts of the Canfield and Boardman area. It uses the same chain and radius checks as the live results. The UI labels this limited coverage. Elsewhere, a branch lookup outage returns a retryable status. External text is rendered as text, not popup HTML.

The fallback addresses were checked November 30, 2026. Chipotle and Chick-fil-A coordinates come from their official listings. The Panda Express pin uses a street-address estimate from the [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html).

## Licenses, service policy, and privacy

[Leaflet](https://leafletjs.com/) is distributed under BSD-2-Clause; its package license is retained. OpenStreetMap map and branch data is attributed and linked to the [ODbL notice](https://www.openstreetmap.org/copyright). The branch response includes the source object URL; OSM location data remains separate from the restaurant nutrition catalog. No restaurant logo assets are used in map pins.

The browser requests only visible tiles from the standard OSM tile server, honoring browser caching and sending its normal referrer. There is no tile prefetching or offline download. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). The public [Overpass instance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) is used for this low-volume local prototype; its guidance discourages relying on public instances as a general application backend. **Before public deployment, configure a suitable hosted/self-hosted location provider and review tile capacity, caching, attribution, rate limits, and license obligations.** These public services are not a guaranteed production backend. Worker bindings `FOODIE_ZIP_BASE_URL` and `FOODIE_OVERPASS_URL` let a deployment use compatible endpoints. The ZIP base URL should end with a slash and return a Zippopotam.us-compatible response. The Overpass endpoint receives a form-encoded query and must return Overpass JSON.

The server sends the ZIP to Zippopotam.us when uncached, and coordinates/radius/restaurant names to Overpass. The browser sends tile requests and connection metadata to OpenStreetMap. Nutrition goals, favorites, and account details are not sent to map providers by this feature. Google receives the destination only when a user follows a link. Update production privacy disclosures accordingly; this is a change from the previously documented data flow.

Directions format follows [Google Maps URLs documentation](https://developers.google.com/maps/documentation/urls/get-started). No food-order availability, driving-distance estimate, complete branch directory, native iOS behavior, or legal clearance is implied.

## Verification

Automated tests cover coordinate validity, destination encoding, ZIP/radius/chain validation, chain filtering, source IDs, duplicate branches, radius filtering, closed listings, way centers, provider failure, partial results, and missing ZIPs. API tests cover validation and the cached ZIP-center response. Live Boston lookup returned 18 sourced locations within five miles during development; counts can change as data changes.
