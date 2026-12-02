import type { IncomingMessage, ServerResponse } from 'node:http';
import { runLiveSync } from '../server/aggregator.js';

export const maxDuration = 60;

export default async function handler(
  _req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    const data = await runLiveSync();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(data));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'Live source synchronization failed',
        detail: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}
