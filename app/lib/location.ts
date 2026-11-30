export async function lookupUSZip(
  zip: string,
  fetcher: typeof fetch = fetch,
  baseUrl = 'https://api.zippopotam.us/us/',
) {
  if (!/^\d{5}$/.test(zip)) throw Error('Invalid ZIP');
  const source = new URL(zip, baseUrl).href;
  const response = await fetcher(source, {
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('ZIP lookup temporarily unavailable');
  const data: any = await response.json();
  const place = data.places?.[0];
  const latitude = Number(place?.latitude);
  const longitude = Number(place?.longitude);
  if (
    typeof place?.['place name'] !== 'string' || !place['place name'].trim() ||
    typeof place['state abbreviation'] !== 'string' || !place['state abbreviation'].trim() ||
    (typeof place.latitude !== 'number' && (typeof place.latitude !== 'string' || !place.latitude.trim())) ||
    (typeof place.longitude !== 'number' && (typeof place.longitude !== 'string' || !place.longitude.trim())) ||
    !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) || Math.abs(longitude) > 180
  ) throw Error('Invalid ZIP coordinates');
  return {
    zip,
    city: place['place name'],
    state: place['state abbreviation'],
    latitude,
    longitude,
    source,
  };
}
export function milesFromZipCenter(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const r = Math.PI / 180,
    dLat = (b.latitude - a.latitude) * r,
    dLon = (b.longitude - a.longitude) * r;
  return (
    3958.7613 *
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin(dLat / 2) ** 2 +
          Math.cos(a.latitude * r) *
            Math.cos(b.latitude * r) *
            Math.sin(dLon / 2) ** 2,
      ),
    )
  );
}
