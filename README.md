# FoodieGoals

FoodieGoals helps people compare restaurant meals using calorie and nutrient goals. The app brings nutrition data from several chains into one search and explains why each result fits or misses the selected goals. [Try the demo](https://foodiegoals.mattiaballabio8-cloudfare.workers.dev/)

## Current features

- Filter by calorie range, protein, carbs, fat, fiber, and meal category.
- Compare ranked meals and view the included menu items, nutrition totals, and sources.
- Save favorites in your browser.
- Search US ZIP codes for nearby catalog chains and view mapped branches and directions.
- Log ordered meals and view daily nutrition totals in your browser.

The catalog contains 30 meal combinations from Panda Express, Chick-fil-A, and Chipotle. Chipotle’s July 2022 nutrition data is marked as historical. Nearby searches use a bundled directory of US ZIP centers and the three catalog chains. ZIPs absent from the directory are looked up online. Meal availability at mapped branches is unverified. [Catalog sources](app/data/verified.json) · [Map details](docs/RESTAURANT_MAP.md)

## Potential next steps

- Add portion controls to the browser-local meal log.
- Explore exercise logging with partial or full completion and estimated calories burned.
- Refresh older nutrition records and apply the proposed 10% cutoff for near matches.

## Development

FoodieGoals uses React and TypeScript. Server routes read the meal catalog from Cloudflare D1. The developer guide covers local setup, catalog imports, and test commands. [Developer guide](docs/DEVELOPER_GUIDE.md) · [Development planner](docs/DEVELOPMENT_PLANNER.md) · [Launch checklist](docs/LEGAL_REVIEW.md)
