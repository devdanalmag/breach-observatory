import type { IncomingMessage, ServerResponse } from 'node:http';
import { getObservatoryData } from '../server/aggregator.js';

export const maxDuration = 60;

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[]> },
  res: ServerResponse,
): Promise<void> {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const refreshParam = req.query?.refresh ?? url.searchParams.get('refresh');
    const forceRefresh = refreshParam === '1' || refreshParam === 'true';

    const data = await getObservatoryData(forceRefresh);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      forceRefresh
        ? 'no-store'
        : 'public, max-age=60, s-maxage=600, stale-while-revalidate=1800',
    );
    res.end(JSON.stringify(data));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'Failed to aggregate public breach sources',
        detail: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}
