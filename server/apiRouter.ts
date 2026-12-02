import { Router } from 'express';
import { getObservatoryData, runLiveSync } from './aggregator.js';

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'chronicle-breach-observatory', timestamp: new Date().toISOString() });
  });

  router.get('/observatory', async (req, res) => {
    try {
      const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const data = await getObservatoryData(refresh);
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: 'Failed to aggregate public breach sources',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  router.post('/sync', async (_req, res) => {
    try {
      const data = await runLiveSync();
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: 'Live source synchronization failed',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  return router;
}
