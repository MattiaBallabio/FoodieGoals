import { writeFile } from 'node:fs/promises';

const baseUrl = 'https://data.alltheplaces.xyz/runs/latest/output/';
const chains = [
  { id: 'cfa', file: 'chick_fil_a', domains: ['www.chick-fil-a.com', 'www.chick-fil-a.pr'] },
  { id: 'chipotle', file: 'chipotle', domains: ['locations.chipotle.com'] },
  { id: 'panda', file: 'panda_express', domains: ['www.pandaexpress.com'] },
];
const countries = new Set(['US', 'AS', 'GU', 'MP', 'PR', 'VI']);

async function loadChain(chain) {
  const response = await fetch(new URL(chain.file + '.geojson', baseUrl), {
    signal: AbortSignal.timeout(40_000),
  });
  if (!response.ok) throw Error(`${chain.file}: HTTP ${response.status}`);
  const runDate = new URL(response.url).pathname.match(/\/runs\/(\d{4}-\d{2}-\d{2})-/)?.[1];
  if (!runDate) throw Error(`Unknown source date for ${chain.file}`);
  const feed = await response.json();
  if (feed.type !== 'FeatureCollection' || !Array.isArray(feed.features))
    throw Error(`Invalid location feed for ${chain.file}`);

  const locations = new Map();
  for (const { properties = {}, geometry } of feed.features) {
    if (!countries.has(properties['addr:country']) || geometry?.type !== 'Point') continue;
    const [longitude, latitude] = geometry.coordinates ?? [];
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
        (latitude === 0 && longitude === 0)) continue;
    if (!URL.canParse(properties.website)) continue;
    const source = new URL(properties.website);
    if (source.protocol !== 'https:' || !chain.domains.includes(source.hostname) ||
        source.port || source.username || source.password) continue;
    source.search = '';
    source.hash = '';
    const city = [properties['addr:city'], properties['addr:state']]
      .filter(Boolean).join(', ');
    const region = [city, properties['addr:postcode']].filter(Boolean).join(' ');
    const street = properties['addr:street_address'];
    if (typeof street !== 'string' || !street.trim() || !region) continue;
    locations.set(source.href, [
      Number(latitude.toFixed(6)), Number(longitude.toFixed(6)), chain.id,
      `${street}, ${region}`, source.href,
    ]);
  }
  // A broken upstream feed should never replace a complete snapshot.
  if (locations.size < 1_000) throw Error(`Only ${locations.size} US locations for ${chain.file}`);
  return { runDate, locations: [...locations.values()] };
}

const datasets = await Promise.all(chains.map(loadChain));
const rows = datasets.flatMap(({ locations }) => locations)
  .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[4].localeCompare(b[4]));
const checked = datasets.map(({ runDate }) => runDate).sort()[0];
const output = `{"checked":${JSON.stringify(checked)},"branches":[\n${rows.map(row => JSON.stringify(row)).join(',\n')}\n]}\n`;
await writeFile(new URL('../data/branch-directory.json', import.meta.url), output);
console.log(`Saved ${rows.length} US locations. Oldest source: ${checked}.`);
