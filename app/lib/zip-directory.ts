import directory from '../data/zip-directory.json' with { type: 'json' };

const rows = directory as [string, string, number, number][];

export function findZipCenter(zip: string) {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const [code, city, latitude, longitude] = rows[mid];
    if (code === zip) return { city, latitude, longitude };
    if (code < zip) low = mid + 1;
    else high = mid;
  }
  return null;
}
