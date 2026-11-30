import { parseMapQuery } from '@/lib/restaurant-map';
import { getRestaurantMap } from '@/lib/nearby-restaurants';
export async function GET(request: Request) {
  let query;
  try { query = parseMapQuery(new URL(request.url).searchParams); }
  catch { return Response.json({ error: 'Enter a five-digit ZIP and a supported search radius.' }, { status: 400 }); }
  const { zip, radius, chains } = query;
  const data = await getRestaurantMap(zip, radius, chains);
  if (!data) return Response.json({ error: 'Location lookup is busy. Please try again shortly.' }, { status: 503 });
  return Response.json(data);
}
