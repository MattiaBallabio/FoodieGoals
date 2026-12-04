import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.FOODIE_URL || 'http://localhost:3000';
const output = process.env.FOODIE_EVIDENCE_DIR || 'outputs/final-system';
const browser = await chromium.launch({
  ...(process.env.FOODIE_CHROMIUM && { executablePath: process.env.FOODIE_CHROMIUM }),
});
const dish = 'Orange Chicken + Super Greens';
const evidence = (locator, name) => locator.screenshot({ path: join(output, name), animations: 'disabled' });
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const ready = (page) => page.locator('main[data-ready="true"]').waitFor();
const start = async (page) => {
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await ready(page);
};
const bound = (page, name) => page.getByLabel(name + ' calories', { exact: true });
async function locationStep(page) {
  await button(page, 'Next: what sounds good →').click();
  await button(page, 'Next: your location →').click();
}
async function search(page, zip = '43215') {
  await locationStep(page);
  return submitLocation(page, zip);
}
async function submitLocation(page, zip) {
  await page.getByLabel('US ZIP code Required').fill(zip);
  const response = page.waitForResponse(r => r.url().endsWith('/api/search') && r.request().method() === 'POST');
  await button(page, 'Find my meals').click();
  const res = await response;
  await page.getByRole('heading', { name: 'Meal results' }).waitFor();
  assert.equal(res.status(), 200);
  return res.json();
}
const card = (page, title) => page.getByRole('article').filter({
  has: page.getByRole('heading', { name: title, exact: true }),
});
async function run(id, runScenario) {
  const page = await browser.newPage({ viewport: { width: 1180, height: 1020 }, timezoneId: 'America/New_York' });
  page.setDefaultTimeout(15000);
  try {
    await start(page);
    const actual = await runScenario(page);
    console.log(`${id} PASS | ${actual}`);
  } catch (error) {
    console.error(`${id} FAIL | ${error.stack}`);
    await evidence(page, `${id}-failure.png`);
    process.exitCode = 1;
  } finally {
    await page.close();
  }
}

try {
  await mkdir(output, { recursive: true });

  await run('S01', async (page) => {
    await page.locator('summary').filter({ hasText: 'Add nutrient preferences' }).click();
    await page.getByLabel('Protein (g)', { exact: true }).fill('25');
    await evidence(page.locator('main > .workspace').first(), 'S01-filters.png');
    await button(page, 'Next: what sounds good →').click();
    await button(page, /Chicken/).click();
    await button(page, 'Next: your location →').click();
    await page.getByRole('combobox', { name: 'Search radius' }).click();
    await page.getByRole('option', { name: '5 miles', exact: true }).click();
    const results = await submitLocation(page, '43215');
    assert.equal(results.coverage.city, 'Columbus, OH');
    assert.ok(results.nearby.length && results.map.branches.length && results.near.length);
    assert.ok(results.nearby.every(m => m.totals.calories >= 500 && m.totals.calories <= 700 &&
      m.totals.protein >= 25 && m.distance <= 5 && m.categories.includes('Chicken')));
    await page.getByRole('combobox', { name: 'Sort meals' }).click();
    await page.getByRole('option', { name: 'Highest protein' }).click();
    const first = page.getByRole('article').first().getByRole('heading');
    const maxProtein = Math.max(...results.nearby.map(m => m.totals.protein));
    const firstName = await first.textContent();
    assert.ok(results.nearby.some(m => m.name === firstName && m.totals.protein === maxProtein));
    await evidence(page, 'S01-results.png');
    await button(card(page, dish), /Meal details/).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const totalRow = dialog.locator('tbody tr').last();
    assert.match(await totalRow.innerText(), /Total/);
    assert.match(await totalRow.innerText(), /640/);
    assert.ok(await dialog.getByRole('link', { name: /official source/ }).count() >= 2);
    await evidence(dialog, 'S01-details.png');
    await page.keyboard.press('Escape');
    const map = page.locator('.restaurant-map-panel');
    await map.locator('summary').click();
    const href = await map.getByRole('link', { name: /Directions to/ }).first().getAttribute('href');
    assert.equal(new URL(href).hostname, 'www.google.com');
    assert.ok(new URL(href).searchParams.has('destination'));
    await evidence(map, 'S01-map.png');
    return `Returned ${results.nearby.length} matches, ${results.near.length} near matches and ${results.map.branches.length} branches. Protein sort placed ${maxProtein} g first. Meal detail showed 640 calories and source links. Map directions included coordinates.`;
  });

  await run('S02', async (page) => {
    await search(page);
    await button(card(page, dish), 'Save ' + dish).click();
    await page.reload();
    await ready(page);
    await button(page, /Saved meals/).click();
    const saved = card(page, dish);
    await saved.waitFor();
    await evidence(page.locator('main'), 'S02-saved.png');
    await button(saved, 'Unsave ' + dish).click();
    await page.getByText(/No saved meals yet/).waitFor();
    return 'Saved one meal, found it after reload, and removed it.';
  });

  await run('S03', async (page) => {
    await page.clock.setFixedTime(new Date('2026-12-04T16:00:00Z'));
    await bound(page, 'Minimum').fill('0');
    await bound(page, 'Maximum').fill('10000');
    await search(page);
    const meals = ['Mushroom Chicken + White Rice', 'Eggplant Tofu + White Rice'];
    await button(card(page, meals[0]), 'Ordered — log ' + meals[0]).click();
    await button(card(page, meals[1]), /Meal details/).click();
    await button(page.getByRole('dialog'), 'Ordered — log ' + meals[1]).click();
    await page.keyboard.press('Escape');
    await button(page, 'Calorie tracker').click();
    const total = (name) => page.locator('.tracker-totals > div').filter({
      has: page.getByText(name, { exact: true }),
    }).locator('dd');
    const workout = page.getByRole('spinbutton', { name: 'Calories burned (kcal)' });
    await total('Calories eaten').getByText('1,600').waitFor();
    await workout.fill('-1');
    await button(page, 'Log workout').click();
    await page.getByText('Enter a positive whole number of calories.').waitFor();
    assert.equal(await total('Calories burned').textContent(), '0');
    await workout.fill('400');
    await button(page, 'Log workout').click();
    await total('Net calories').getByText('1,200').waitFor();
    assert.equal(await total('Calories burned').textContent(), '400');
    await evidence(page.locator('main'), 'S03-tracker.png');
    await page.reload();
    await ready(page);
    await button(page, 'Calorie tracker').click();
    await total('Net calories').getByText('1,200').waitFor();
    await page.clock.setFixedTime(new Date('2026-12-05T16:00:00Z'));
    await page.reload();
    await ready(page);
    await button(page, 'Calorie tracker').click();
    await total('Net calories').getByText('0', { exact: true }).waitFor();
    await page.getByRole('combobox', { name: 'Log date' }).selectOption('2026-12-04');
    await total('Net calories').getByText('1,200').waitFor();
    await button(page, 'Remove workout of 400 calories').click();
    await total('Net calories').getByText('1,600').waitFor();
    await button(page, 'Remove ' + meals[0] + ' from calorie tracker').click();
    await total('Net calories').getByText('860').waitFor();
    return 'Logged two meals totaling 1600, rejected a negative workout, logged 400 and got 1200 net. Reload and date switch preserved it. Removing workout and 740-calorie meal left 860.';
  });

  await run('S04', async (page) => {
    let requests = 0;
    page.on('request', r => { if (r.url().endsWith('/api/search')) requests++; });
    await bound(page, 'Minimum').fill('701');
    await bound(page, 'Maximum').fill('700');
    await button(page, 'Next: what sounds good →').click();
    await page.getByRole('alert').waitFor();
    assert.match(await page.getByRole('alert').textContent(), /minimum calories must be less/i);
    await evidence(page.locator('.search-panel'), 'S04-invalid.png');
    await bound(page, 'Minimum').fill('0');
    await bound(page, 'Maximum').fill('0');
    await locationStep(page);
    await page.getByLabel('US ZIP code Required').fill('2108');
    await button(page, 'Find my meals').click();
    await page.getByRole('alert').getByText(/five-digit US ZIP code/).waitFor();
    assert.equal(requests, 0);
    const results = await submitLocation(page, '02108');
    assert.equal(results.nearby.length, 0);
    await page.getByText(/No meals from the mapped chains meet these filters/).waitFor();
    await page.getByRole('heading', { name: 'Near matches' }).waitFor();
    return 'Reversed bounds and four-digit ZIP blocked without an API request. Corrected ZIP 02108 returned zero exact matches at 0–0, with a clear empty state and near matches.';
  });

  await run('S05', async (page) => {
    await locationStep(page);
    await page.getByLabel('US ZIP code Required').fill('43215');
    await page.route('**/api/search', route => route.fulfill({
      status: 503, json: { error: 'Search is temporarily unavailable. Please try again.' },
    }), { times: 1 });
    await button(page, 'Find my meals').click();
    await page.getByRole('alert').getByText(/temporarily unavailable/).waitFor();
    await evidence(page.locator('main'), 'S05-retry.png');
    const results = await submitLocation(page, '43215');
    assert.ok(results.nearby.length);
    return `Simulated HTTP 503 showed a retry message. Next request used the real server and returned ${results.nearby.length} matches.`;
  });
} finally {
  await browser.close();
}
