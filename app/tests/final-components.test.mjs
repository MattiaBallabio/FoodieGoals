import assert from 'node:assert/strict';
import test from 'node:test';
import { branchDirectory } from '../lib/branch-directory.ts';
import { findZipCenter } from '../lib/zip-directory.ts';
import { loadRestaurantMap } from '../lib/restaurant-map.ts';
import { validateFilters, matchNearbyMeals } from '../lib/matching.ts';
import { dailyTotals, orderDay, readOrders, saveOrder } from '../lib/ordered-meals.ts';
import { calorieSummary, readWorkouts, saveWorkout, validCaloriesBurned } from '../lib/workout-log.ts';

const chains = ['chipotle', 'panda', 'cfa'];
const directory = { findZipCenter, directory: branchDirectory };
const offline = async () => { throw Error('Unexpected network call'); };

test('L01 ZIP directory and branch index resolve Columbus within five miles', async (t) => {
  let calls = 0;
  const map = await loadRestaurantMap('43215', 5, chains, async () => { calls++; return offline(); }, directory);
  assert.equal(map.status, 'ok');
  assert.equal(map.center.city, 'Columbus, OH');
  assert.equal(map.branchSource, 'directory');
  assert.ok(map.branches.some(({ address }) => address.startsWith('401 N Front St')));
  assert.ok(map.branches.every(({ distance, source }) => distance <= 5 && source.startsWith('https://')));
  assert.equal(calls, 0);
  t.diagnostic(`Columbus, OH. ${map.branches.length} sourced branches within five miles. Zero network requests.`);
});
test('L02 ZIP input retains leading zero and branch lookup respects a chain restriction', async (t) => {
  const map = await loadRestaurantMap('02108', 5, ['chipotle'], offline, directory);
  assert.equal(map.status, 'ok');
  assert.equal(map.center.city, 'Boston, MA');
  assert.ok(map.branches.length && map.branches.every(b => b.restaurantId === 'chipotle' && b.distance <= 5));
  t.diagnostic(`02108 resolved to Boston, MA. ${map.branches.length} branches, all Chipotle within five miles.`);
});
test('L03 failed live branch provider falls back to the bundled directory', async (t) => {
  const map = await loadRestaurantMap('44512', 10, chains, async () => new Response('', { status: 503 }), {
    ...directory, overpassUrl: 'https://fixture.test/overpass',
  });
  assert.equal(map.status, 'limited-branches');
  assert.equal(map.branchSource, 'directory');
  assert.ok(map.branches.length && map.branches.every(b => b.distance <= 10));
  t.diagnostic(`Live provider returned 503. Directory returned ${map.branches.length} branches.`);
});

const filters = (changes = {}) => validateFilters({
  calories: { min: 500, max: 700 }, categories: ['Chicken'],
  zip: '43215', radius: 5, sort: 'calories', ...changes,
});
const meal = (id, calories, restaurantId = 'panda', extra = {}) => ({
  id, restaurantId, categories: ['Chicken'],
  totals: { calories, protein: 30, carbs: 40, fiber: 4, fat: 10, ...extra },
});
const branch = (id, distance, restaurantId = 'panda') => ({ id, restaurantId, distance });
test('M01 category filtering, branch selection and midpoint ranking work together', (t) => {
  const low = { ...meal('burger', 600), categories: ['Burgers'] };
  const { nearby } = matchNearbyMeals([meal('edge', 500), meal('center', 600), low], filters(),
    [branch('farther', 4), branch('closest', 1)]);
  assert.deepEqual(nearby.map(m => [m.id, m.location.id]), [['center', 'closest'], ['edge', 'closest']]);
  t.diagnostic('Returned center, edge in that order. Both use closest branch. Burger excluded.');
});
test('M02 exact calorie and radius bounds are inclusive', (t) => {
  const { nearby, near } = matchNearbyMeals(
    [meal('exact', 500), meal('outside-radius', 500, 'chipotle'), meal('low', 499)],
    filters({ calories: { min: 500, max: 500 } }),
    [branch('edge', 5), branch('outside', 5.01, 'chipotle')],
  );
  assert.deepEqual(nearby.map(m => m.id), ['exact']);
  assert.deepEqual(near.map(m => m.id), ['low']);
  assert.match(near[0].misses[0], /1cal below/);
  t.diagnostic('500 calories at 5.00 miles matched. Branch at 5.01 miles excluded. 499 calories was explained as a near match.');
});
test('M03 missing active nutrient is explained and excludes a nutrition match', (t) => {
  const { nearby, near } = matchNearbyMeals([meal('unknown', 600, 'panda', { fiber: null })],
    filters({ fiber: { value: 0, mode: 'min' } }), [branch('only', 2)]);
  assert.deepEqual(nearby, []);
  assert.equal(near.length, 1);
  assert.match(near[0].misses.join(' '), /fiber.*unknown/i);
  t.diagnostic('No nutrition match. Near-match explanation identifies unknown fiber.');
});

function memoryStorage() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}
const order = (calories) => ({ ...meal('sample', calories), name: 'Sample', restaurant: 'Fixture Kitchen' });

test('T01 persisted meals and workouts combine in the daily calculation', (t) => {
  const storage = memoryStorage();
  saveOrder(storage, order(740));
  saveOrder(storage, order(860));
  saveWorkout(storage, orderDay(), 400);
  const calories = dailyTotals(readOrders(storage)).calories;
  const summary = calorieSummary(calories, readWorkouts(storage).filter(w => w.day === orderDay()));
  assert.equal(calories, 1600);
  assert.deepEqual(summary, { caloriesBurned: 400, netCalories: 1200 });
  assert.equal(calorieSummary(null, readWorkouts(storage)).netCalories, null);
  t.diagnostic('Read back 2 meals and 1 workout. Eaten 1600, burned 400, net 1200.');
});
test('T02 workouts retain their date and removing one changes only that date', (t) => {
  const storage = memoryStorage();
  const entry = saveWorkout(storage, '2026-12-03', 400);
  saveWorkout(storage, '2026-12-04', 100);
  const forDate = (day) => readWorkouts(storage).filter(w => w.day === day).map(w => w.caloriesBurned);
  assert.deepEqual(forDate('2026-12-03'), [400]);
  assert.deepEqual(forDate('2026-12-04'), [100]);
  storage.removeItem(entry.key);
  assert.deepEqual(forDate('2026-12-03'), []);
  assert.deepEqual(forDate('2026-12-04'), [100]);
  t.diagnostic('Removed December 3 entry. December 4 still reads 100 calories burned.');
});
test('T03 workout validation and storage parsing reject invalid entries', (t) => {
  const storage = memoryStorage();
  for (const amount of [0, -5, 2.5, Infinity, '400', null]) assert.equal(validCaloriesBurned(amount), false);
  assert.equal(validCaloriesBurned(400), true);
  saveWorkout(storage, '2026-12-04', 400);
  storage.setItem('foodie-workout-v1:corrupt', '{');
  storage.setItem('foodie-workout-v1:invalid', JSON.stringify({ day: '2026-02-30', caloriesBurned: -5, loggedAt: 1 }));
  assert.deepEqual(readWorkouts(storage).map(w => w.caloriesBurned), [400]);
  t.diagnostic('Six invalid inputs rejected. Two malformed stored entries ignored. Valid workout preserved.');
});
