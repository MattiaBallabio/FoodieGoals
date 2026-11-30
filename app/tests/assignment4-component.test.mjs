import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

register('./support/assignment4-resolve.mjs', import.meta.url);
const { env } = await import('cloudflare:workers');
const { POST } = await import('../app/api/search/route.ts');
const { getMeals } = await import('../lib/database.ts');

const migration = readFileSync(
  new URL('../drizzle/0000_curved_tag.sql', import.meta.url),
  'utf8',
);
const restaurantId = 'panda';
const restaurantName = 'Fixture Kitchen';
const filters = {
  calories: { min: 500, max: 700 },
  categories: ['Chicken'],
  zip: '02108',
  radius: 10,
  sort: 'calories',
};

function createCatalog(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => {
    delete env.DB;
    sqlite.close();
  });
  const fetcher = t.mock.method(globalThis, 'fetch', () => {
    assert.fail('Component tests must not issue network requests');
  });
  sqlite.exec(migration);
  sqlite
    .prepare('INSERT INTO restaurants (id, name) VALUES (?, ?)')
    .run(restaurantId, restaurantName);

  // Supply the D1 result shape while SQLite executes the repository's real SQL.
  const prepare = t.mock.fn((sql) => ({
    all: async () => ({ results: sqlite.prepare(sql).all() }),
  }));
  env.DB = { prepare };
  return { sqlite, prepare, fetcher };
}

function addMeal(sqlite, id, parts, categories = ['Chicken']) {
  const record = { id, restaurantId, categories, verification: 'official' };
  sqlite
    .prepare('INSERT INTO meals (id, restaurant_id, record) VALUES (?, ?, ?)')
    .run(id, restaurantId, JSON.stringify(record));

  const insertItem = sqlite.prepare(
    'INSERT INTO menu_items (id, restaurant_id, record) VALUES (?, ?, ?)',
  );
  const insertComponent = sqlite.prepare(
    'INSERT INTO meal_components (id, meal_id, item_id, quantity) VALUES (?, ?, ?, ?)',
  );
  for (const [index, { quantity, nutrients }] of parts.entries()) {
    const itemId = `${id}-item-${index + 1}`;
    const item = {
      id: itemId,
      restaurantId,
      verification: 'official',
      protein: 30,
      carbs: 40,
      fiber: 4,
      fat: 10,
      ...nutrients,
    };
    insertItem.run(itemId, restaurantId, JSON.stringify(item));
    insertComponent.run(`${itemId}-part`, id, itemId, quantity);
  }
}

function search(criteria) {
  return POST(
    new Request('http://localhost/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...filters, ...criteria }),
    }),
  );
}

test('C01 search returns ranked nearby meals and shared map data outside the old demo ZIPs', async (t) => {
  const { sqlite, prepare, fetcher } = createCatalog(t);
  fetcher.mock.mockImplementation(async (url) => {
    if (String(url).endsWith('/90210')) {
      return Response.json({ places: [{ latitude: '34.1', longitude: '-118.4', 'place name': 'Beverly Hills', 'state abbreviation': 'CA' }] });
    }
    assert.match(String(url), /overpass/);
    return Response.json({ elements: [{
      type: 'node', id: 1, lat: 34.1, lon: -118.4,
      tags: { amenity: 'fast_food', brand: 'Panda Express' },
    }] });
  });
  addMeal(sqlite, 'edge', [{ quantity: 1, nutrients: { calories: 500 } }]);
  addMeal(sqlite, 'center', [{ quantity: 1, nutrients: { calories: 600 } }]);
  addMeal(sqlite, 'low', [{ quantity: 1, nutrients: { calories: 490 } }]);
  addMeal(
    sqlite,
    'burger',
    [{ quantity: 1, nutrients: { calories: 600 } }],
    ['Burgers'],
  );

  const [response, other] = await Promise.all([
    search({ zip: '90210' }),
    search({ zip: '90210', calories: { min: 550, max: 650 } }),
  ]);
  const result = await response.json();
  assert.deepEqual((await other.json()).nearby.map(({id}) => id), ['center']);

  assert.equal(response.status, 200);
  assert.equal(result.coverage.supported, true);
  assert.equal(result.coverage.city, 'Beverly Hills, CA');
  assert.equal(result.map.branches[0].id, result.nearby[0].location.id);
  assert.deepEqual(result.strict, []);
  assert.deepEqual(
    result.nearby.map(({ id }) => id),
    ['center', 'edge'],
  );
  assert.deepEqual(
    result.near.map(({ id }) => id),
    ['low'],
  );
  assert.deepEqual(result.near[0].misses, [
    'calories: 490cal, 10cal below 500cal minimum',
  ]);
  assert.ok(prepare.mock.callCount() > 0);
  await search({ zip: '90210', sort: 'distance' });
  assert.equal(fetcher.mock.callCount(), 2);
});

test('C02 search rejects invalid criteria before coverage or catalog reads', async (t) => {
  const { prepare } = createCatalog(t);

  const response = await search({
    calories: { min: 701, max: 700 },
    zip: '90210',
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: 'Minimum calories must be less than or equal to maximum calories.',
  });
  assert.equal(prepare.mock.callCount(), 0);
});

test('C03 search returns empty groups for an unmapped ZIP without reading the catalog', async (t) => {
  const { prepare, fetcher } = createCatalog(t);
  fetcher.mock.mockImplementation(async () => new Response('', { status: 404 }));
  const response = await search({ zip: '00000' });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.coverage.supported, false);
  assert.equal(result.map.status, 'unknown-zip');
  assert.deepEqual(result.nearby, []);
  assert.deepEqual(result.near, []);
  assert.equal(prepare.mock.callCount(), 0);
});

test('Empty branch data and provider outages return distinct statuses without reading the catalog', async (t) => {
  const { prepare, fetcher } = createCatalog(t);
  fetcher.mock.mockImplementation(async () => Response.json({ elements: [] }));
  const empty = await (await search({ radius: 5 })).json();
  fetcher.mock.mockImplementation(async () => new Response('', { status: 503 }));
  const failed = await (await search({ radius: 25 })).json();
  assert.equal(empty.map.status, 'ok');
  assert.deepEqual(empty.nearby, []);
  assert.equal(failed.map.status, 'branches-unavailable');
  assert.deepEqual(failed.nearby, []);
  assert.equal(prepare.mock.callCount(), 0);
});

test('Provider outage still returns meals tied to sourced branches near both Ohio ZIPs', async (t) => {
  const { sqlite, fetcher } = createCatalog(t);
  fetcher.mock.mockImplementation(async () => new Response('', { status: 503 }));
  addMeal(sqlite, 'panda-match', [{ quantity: 1, nutrients: { calories: 600 } }]);
  for (const zip of ['44406', '44512']) {
    const response = await search({ zip, radius: 10 });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.coverage.supported, true);
    assert.equal(result.map.status, 'limited-branches');
    assert.deepEqual(result.nearby.map(({ id }) => id), ['panda-match']);
    assert.ok(result.map.branches.some(({ id }) => id === result.nearby[0].location.id));
  }
});

test('C04 catalog joins a restaurant and two items and calculates meal totals', async (t) => {
  const { sqlite } = createCatalog(t);
  addMeal(sqlite, 'combo', [
    { quantity: 2, nutrients: { calories: 200 } },
    {
      quantity: 0.5,
      nutrients: { calories: 80, protein: 10, carbs: 20, fiber: 2, fat: 4 },
    },
  ]);

  const meals = await getMeals();

  assert.deepEqual(
    meals.map(({ id }) => id),
    ['combo'],
  );
  const [meal] = meals;
  assert.equal(meal.restaurant, restaurantName);
  assert.deepEqual(
    meal.components.map(({ item, quantity }) => [item.id, quantity]).sort(),
    [
      ['combo-item-1', 2],
      ['combo-item-2', 0.5],
    ],
  );
  assert.deepEqual(meal.totals, {
    calories: 440,
    protein: 65,
    carbs: 90,
    fiber: 9,
    fat: 22,
  });
});

test('C05 catalog preserves unknown fiber and measured zero after reading JSON records', async (t) => {
  const { sqlite } = createCatalog(t);
  addMeal(sqlite, 'unknown-fiber', [
    { quantity: 1, nutrients: { calories: 200, fiber: null, fat: 0 } },
    { quantity: 1, nutrients: { calories: 100, fiber: 2, fat: 0 } },
  ]);

  const meals = await getMeals();

  assert.deepEqual(
    meals.map(({ id, totals }) => ({ id, totals })),
    [
      {
        id: 'unknown-fiber',
        totals: { calories: 300, protein: 60, carbs: 80, fiber: null, fat: 0 },
      },
    ],
  );
});

test('C06 catalog excludes a meal when a linked item becomes unofficial', async (t) => {
  const { sqlite } = createCatalog(t);
  addMeal(sqlite, 'changed', [{ quantity: 1, nutrients: { calories: 500 } }]);
  addMeal(sqlite, 'valid', [{ quantity: 1, nutrients: { calories: 600 } }]);
  assert.deepEqual((await getMeals()).map(({ id }) => id).sort(), [
    'changed',
    'valid',
  ]);

  sqlite
    .prepare(
      "UPDATE menu_items SET record = json_set(record, '$.verification', ?) WHERE id = ?",
    )
    .run('demo', 'changed-item-1');

  assert.deepEqual(
    (await getMeals()).map(({ id }) => id),
    ['valid'],
  );
});
