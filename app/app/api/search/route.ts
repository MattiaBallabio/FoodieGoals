import { validateFilters, matchNearbyMeals } from '@/lib/matching';
import { mapChains, type ChainId } from '@/lib/restaurant-map';
import { getRestaurantMap } from '@/lib/nearby-restaurants';
import { getMeals } from '@/lib/database';

const chains = (Object.keys(mapChains) as ChainId[]).sort();
const coverageMessages = {
  ok: '',
  'limited-branches': 'Live restaurant lookup is unavailable. Showing a limited set of branches from official restaurant listings.',
  'unknown-zip': 'We could not map this ZIP code. Check it or try another nearby ZIP.',
  'zip-unavailable': 'The ZIP lookup is temporarily unavailable. Please try again.',
  'branches-unavailable': 'The restaurant lookup is temporarily unavailable. Please try again.',
};

export async function POST(request: Request) {
  let filters;
  try {
    const text = await request.text();
    if (text.length > 12000)
      return Response.json({ error: 'Request too large.' }, { status: 413 });
    filters = validateFilters(JSON.parse(text));
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof SyntaxError ? 'Invalid JSON.' : (e as Error).message,
      },
      { status: 400 },
    );
  }
  try {
    const map = await getRestaurantMap(filters.zip, filters.radius, chains);
    if (!map) return Response.json({ error: 'Location lookup is busy. Please try again shortly.' }, { status: 503 });
    const supported = map.status === 'ok' || map.status === 'limited-branches';
    const matches = map.branches.length
      ? matchNearbyMeals(await getMeals(), filters, map.branches)
      : { nearby: [], near: [] };
    return Response.json({
      coverage: {
        supported,
        city: map.center?.city,
        zipCenter: map.center,
        message: coverageMessages[map.status],
      },
      map,
      // A mapped branch establishes nearby chain presence. Strict matches require verified item availability.
      strict: [],
      demo: [],
      ...matches,
    });
  } catch (e) {
    console.error('Search database failure', e);
    return Response.json(
      {
        error:
          'Meal search is temporarily unavailable. Please try again. If you just installed FoodieGoals, run the database setup command in the README.',
      },
      { status: 503 },
    );
  }
}
