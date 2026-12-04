# FoodieGoals

FoodieGoals is a course project for comparing restaurant meals against calorie and nutrient goals. Search by US ZIP code, review results from mapped chains within the selected radius, save favorites, and log meals and workouts by date.

**Final submission branch:** [assignment-5-final](https://github.com/MattiaBallabio/FoodieGoals/tree/assignment-5-final)

**Team:** Gabriel Reynolds, Timmy Chau, Mia Semple, and Mattia Ballabio

**Course:** Software Engineering, CSCI 5801 Section 02

## Install and run

Install [Node.js 24 or later](https://nodejs.org/), Git, and [pnpm](https://pnpm.io/installation). Then run:

```sh
git clone --branch assignment-5-final https://github.com/MattiaBallabio/FoodieGoals.git
cd FoodieGoals/app
pnpm install --frozen-lockfile
node scripts/local.mjs migrate
node scripts/local.mjs import data/verified.json
node scripts/local.mjs dev
```

Open the Local URL printed in the terminal, typically `http://localhost:3000/`. Keep the server running. Local setup uses a local Cloudflare D1 database and requires no Cloudflare credentials. The final tracker is available in this branch's local build.

## Check the release

From `app`:

```sh
pnpm test
pnpm test:final:components
pnpm exec tsc --noEmit
pnpm build
```

For system testing, keep the local server running with its default location configuration. From a second terminal in `app`:

```sh
pnpm exec playwright install chromium
pnpm test:final:system
```

System screenshots are written to `app/outputs/final-system`. The runner accepts `FOODIE_URL` for a different local origin, `FOODIE_CHROMIUM` for an existing Chromium executable, and `FOODIE_EVIDENCE_DIR` for a custom output directory. The test runner prints a result for every scenario. See [TESTING.md](TESTING.md) for the additional HTTP API fixture procedure and prior checks.

## Key source files

| Area | File |
|---|---|
| Search form, result cards, meal details, and favorites | [app/app/page.tsx](app/app/page.tsx) |
| Catalog source and nutritional references | [app/data/verified.json](app/data/verified.json) |
| Catalog schema and assembly | [app/db/schema.ts](app/db/schema.ts), [app/lib/database.ts](app/lib/database.ts) |
| Search route and matching | [app/app/api/search/route.ts](app/app/api/search/route.ts), [app/lib/matching.ts](app/lib/matching.ts) |
| ZIP, branch and map lookup | [docs/RESTAURANT_MAP.md](docs/RESTAURANT_MAP.md) |
| Calorie tracker and browser storage | [app/components/meal-log.tsx](app/components/meal-log.tsx), [app/lib/ordered-meals.ts](app/lib/ordered-meals.ts), [app/lib/workout-log.ts](app/lib/workout-log.ts) |
| Final component and system tests | [app/tests](app/tests) |

## Catalog and tracking scope

The catalog has 30 meal combinations across Panda Express, Chick-fil-A, and Chipotle. Chipotle's July 2022 nutrition records are marked historical. Branch listings and ZIP centers are bundled, and a ZIP outside the bundled directory may require an online lookup. Location results describe mapped branches. Check the restaurant for specific meal availability.

Favorites, meal entries and manually entered workout calories are stored in browser local storage. The tracker shows daily calories eaten, logged workout calories burned, and the difference. Clearing the site's storage clears those records. FoodieGoals has no user accounts or workout recommendations. The historical near-match proposal used a 10% cutoff. The released implementation explains missed filters and displays up to eight nearby alternatives.
