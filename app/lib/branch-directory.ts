import data from '../data/branch-directory.json' with { type: 'json' };
import { milesFromZipCenter } from './location.ts';
import { mapChains, type BranchDirectory, type ChainId } from './restaurant-map.ts';

const rows = data.branches as [number, number, ChainId, string, string][];

export const branchDirectory: BranchDirectory = {
  checked: data.checked,
  find(center, radius, chains) {
    // Find the latitude band first, then check the actual distance of each candidate.
    const margin = radius / 69;
    const minimum = center.latitude - margin;
    const maximum = center.latitude + margin;
    let low = 0;
    let high = rows.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (rows[mid][0] < minimum) low = mid + 1;
      else high = mid;
    }

    const branches = [];
    for (let index = low; index < rows.length && rows[index][0] <= maximum; index++) {
      const [latitude, longitude, restaurantId, address, source] = rows[index];
      if (!chains.includes(restaurantId)) continue;
      const distance = milesFromZipCenter(center, { latitude, longitude });
      if (distance > radius) continue;
      branches.push({
        id: source, latitude, longitude, restaurantId,
        name: mapChains[restaurantId], address, distance, source,
      });
    }
    return branches.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
  },
};
