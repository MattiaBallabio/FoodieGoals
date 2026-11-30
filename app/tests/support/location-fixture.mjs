import { createServer } from 'node:http';

// Test-only provider for the local HTTP and browser suites. All branches are synthetic.
const zips = {
  '43215': [39.9671, -83.0044, 'Columbus', 'OH'],
  '90210': [34.0901, -118.4065, 'Beverly Hills', 'CA'],
  '99501': [61.2167, -149.889, 'Anchorage', 'AK'],
  '96813': [21.315, -157.858, 'Honolulu', 'HI'],
  '00501': [40.817, -73.045, 'Holtsville', 'NY'],
  '82930': [41.268, -110.963, 'Evanston', 'WY'],
};
const branch = (id, lat, lon, brand) => ({
  type: 'node', id, lat, lon,
  tags: { amenity: 'fast_food', brand, 'addr:street': 'Integration Test Avenue' },
});
createServer(async (req, res) => {
  res.setHeader('content-type', 'application/json');
  const zip = req.url.match(/^\/us\/(\d{5})$/)?.[1];
  if (zip) {
    const found = zips[zip];
    if (!found) { res.writeHead(404).end('{}'); return; }
    const [latitude, longitude, city, state] = found;
    res.end(JSON.stringify({ places: [{ latitude, longitude, 'place name': city, 'state abbreviation': state }] }));
    return;
  }
  if (req.url !== '/overpass') { res.writeHead(404).end('{}'); return; }
  let body = '';
  for await (const chunk of req) body += chunk;
  const qry = new URLSearchParams(body).get('data');
  const found = qry?.match(/around:(\d+),(-?[\d.]+),(-?[\d.]+)/);
  if (!found) { res.writeHead(400).end('{}'); return; }
  const [, , lat, lon] = found.map(Number);
  if ([39.9671, 40.817, 41.0293, 41.0252].includes(lat)) {
    res.writeHead(503).end('{}');
    return;
  }
  let elements = [];
  if (lat !== 41.268) {
    elements = [
      branch(11, lat + 0.01, lon, 'Panda Express'),
      branch(12, lat + 0.012, lon, 'Chick-fil-A'),
      branch(13, lat + 0.016, lon, 'Chipotle'),
      branch(14, lat + 1, lon, 'Chipotle'),
    ];
    if (lat === 34.0901) elements = [elements[0], elements[3]];
  }
  res.end(JSON.stringify({ elements }));
}).listen(3077, '127.0.0.1', () => {
  console.log('Location test fixture listening on 127.0.0.1:3077');
});
