import { env } from 'cloudflare:workers';
import { branchDirectory } from './branch-directory.ts';
import { loadRestaurantMap, type ChainId, type MapResult } from './restaurant-map.ts';
import { findZipCenter } from './zip-directory.ts';

const cache = new Map<string, { expires: number; data: MapResult }>();
const pending = new Map<string, Promise<MapResult>>();
const providers = env as { FOODIE_ZIP_BASE_URL?: string; FOODIE_OVERPASS_URL?: string };

export async function getRestaurantMap(zip: string, radius: number, chains: ChainId[]) {
  const key = `${zip}:${radius}:${chains.join(',')}`;
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.data;
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  if (pending.size >= 4) return null;

  const task = loadRestaurantMap(zip, radius, chains, fetch, {
    zipBaseUrl: providers.FOODIE_ZIP_BASE_URL,
    findZipCenter: providers.FOODIE_ZIP_BASE_URL ? undefined : findZipCenter,
    overpassUrl: providers.FOODIE_OVERPASS_URL,
    directory: branchDirectory,
  });
  pending.set(key, task);
  try {
    const data = await task;
    // Keep a bounded cache per worker. Provider errors are retried sooner than valid data.
    const ttl = data.status === 'ok' ? 15 * 60_000 : data.status === 'unknown-zip' ? 60_000 : 5_000;
    cache.delete(key);
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(key, { data, expires: Date.now() + ttl });
    return data;
  } finally {
    pending.delete(key);
  }
}
