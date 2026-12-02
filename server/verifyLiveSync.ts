import { runLiveSync } from './aggregator.js';

const d = await runLiveSync();
console.log(
  JSON.stringify(
    {
      storageEngine: d.storageEngine,
      totalBreaches: d.totalBreaches,
      intelFeedCount: d.intelFeed.length,
      ransomwareFamilies: d.ransomwareStats.length,
      countriesTracked: d.countryStats.length,
      liveCounts: d.liveCounts,
      sourcesSummary: {
        live: d.sources.filter((s) => s.status === 'live').length,
        total: d.sources.length,
      },
      sources: d.sources.map((s) => ({
        provider: s.provider,
        category: s.category,
        status: s.status,
        count: s.recordCount,
        ms: s.latencyMs,
        note: s.note,
      })),
    },
    null,
    2,
  ),
);
