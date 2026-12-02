import type {
  AiAttribution,
  CountryExposureStat,
  EvidenceTier,
  LiveIntelItem,
  NormalizedBreach,
  ObservatoryPayload,
  SourceHealth,
} from '../shared/types.js';
import { normalizeSlug } from './classifier.js';
import { CANONICAL_SPINE_2000_2026 } from './data/canonicalSpine2000To2026.js';
import { fetchAbuseChBotnetTelemetry, fetchRansomwherePayments } from './sources/darkwebOsint.js';
import { fetchDefiLlamaHacks } from './sources/defillama.js';
import {
  fetchCisaKev,
  fetchGithubSupplyChainAdvisories,
  fetchNvdAiCves,
  fetchSec8kCyberFilings,
} from './sources/govFeeds.js';
import { fetchHibpBreaches } from './sources/hibp.js';
import { fetchAllInvestigativeMedia } from './sources/mediaRssFeeds.js';
import { fetchRansomwareLive } from './sources/ransomwareLive.js';
import {
  fetchGdeltGlobalNews,
  fetchHackerNewsSecurity,
  fetchOpenHistoricalBreachCsv,
  fetchRedditNetsec,
  fetchXAndTopicSearchWire,
} from './sources/socialAndGlobalWire.js';
import { fetchXposedOrNotBreaches } from './sources/xposedOrNot.js';
import { loadObservatorySnapshot, saveObservatorySnapshot } from './sqliteStore.js';

const CACHE_TTL_MS = 12 * 60 * 1000; // 12 minutes

let memoryCache: { payload: ObservatoryPayload; savedAt: number } | null = null;
let inflightSync: Promise<ObservatoryPayload> | null = null;

const ATTRIBUTION_PRIORITY: Record<AiAttribution, number> = {
  pre_ai: 1,
  post_ai_traditional: 2,
  ai_system_exposure: 3,
  ai_caused_attack: 4,
};

const TIER_PRIORITY: Record<EvidenceTier, number> = {
  tier_3_osint_claim: 1,
  tier_2_corroborated: 2,
  tier_1_confirmed: 3,
};

export function mergeAndDeduplicateBreaches(lists: NormalizedBreach[][]): NormalizedBreach[] {
  const byKey = new Map<string, NormalizedBreach>();

  for (const list of lists) {
    for (const item of list) {
      const slug = normalizeSlug(item.entity || item.title);
      if (!slug) continue;
      const dedupeKey = `${slug}::${item.year}`;
      const existing = byKey.get(dedupeKey);

      if (!existing) {
        byKey.set(dedupeKey, {
          ...item,
          sources: [...item.sources],
          dataClasses: [...item.dataClasses],
          spotlights: [...item.spotlights],
        });
        continue;
      }

      const seenProviders = new Set(existing.sources.map((s) => s.provider));
      for (const src of item.sources) {
        if (!seenProviders.has(src.provider)) {
          existing.sources.push(src);
          seenProviders.add(src.provider);
        }
      }

      if (
        item.financialLossUsd !== null &&
        (existing.financialLossUsd === null || item.financialLossUsd > existing.financialLossUsd)
      ) {
        existing.financialLossUsd = item.financialLossUsd;
      }
      if (
        item.fundsRecoveredUsd != null &&
        (existing.fundsRecoveredUsd == null || item.fundsRecoveredUsd > existing.fundsRecoveredUsd)
      ) {
        existing.fundsRecoveredUsd = item.fundsRecoveredUsd;
      }

      if (
        item.recordsExposed !== null &&
        (existing.recordsExposed === null || item.recordsExposed > existing.recordsExposed)
      ) {
        existing.recordsExposed = item.recordsExposed;
      }

      if (ATTRIBUTION_PRIORITY[item.aiAttribution] > ATTRIBUTION_PRIORITY[existing.aiAttribution]) {
        existing.aiAttribution = item.aiAttribution;
        if (item.aiMechanism) existing.aiMechanism = item.aiMechanism;
      } else if (!existing.aiMechanism && item.aiMechanism) {
        existing.aiMechanism = item.aiMechanism;
      }

      if (TIER_PRIORITY[item.evidenceTier] > TIER_PRIORITY[existing.evidenceTier]) {
        existing.evidenceTier = item.evidenceTier;
      }

      if (!existing.threatActor && item.threatActor) existing.threatActor = item.threatActor;
      if (!existing.domain && item.domain) existing.domain = item.domain;
      if (!existing.country && item.country) existing.country = item.country;
      if (item.summary.length > existing.summary.length) existing.summary = item.summary;
      existing.verified = existing.verified || item.verified;
      existing.isLiveFeed = existing.isLiveFeed || item.isLiveFeed;

      existing.spotlights = Array.from(new Set([...existing.spotlights, ...item.spotlights]));
      existing.dataClasses = Array.from(new Set([...existing.dataClasses, ...item.dataClasses])).slice(
        0,
        8,
      );
    }
  }

  return Array.from(byKey.values()).sort((a, b) => b.date.localeCompare(a.date));
}

      function buildCountryStats(breaches: NormalizedBreach[]): CountryExposureStat[] {
        const byCountry = new Map<string, CountryExposureStat>();
        for (const b of breaches) {
          const code = (b.country || '').trim().toUpperCase();
          if (!code || code === 'GLOBAL' || code === 'UNKNOWN') continue;
          const entry = byCountry.get(code) ?? {
            country: code,
            incidentCount: 0,
            totalLossUsd: 0,
            darkwebCount: 0,
          };
          entry.incidentCount += 1;
          entry.totalLossUsd += b.financialLossUsd ?? 0;
          if (b.spotlights.includes('darkweb_extortion')) {
            entry.darkwebCount += 1;
          }
          byCountry.set(code, entry);
        }
        return Array.from(byCountry.values())
          .sort((a, b) => b.incidentCount - a.incidentCount || b.totalLossUsd - a.totalLossUsd)
          .slice(0, 18);
      }

          function deduplicateIntelFeed(items: LiveIntelItem[]): LiveIntelItem[] {
            const seen = new Set<string>();
            const out: LiveIntelItem[] = [];
            for (const item of items) {
              const key = normalizeSlug(item.title).slice(0, 46);
              if (!key || seen.has(key)) continue;
              seen.add(key);
              out.push(item);
            }
            return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 220);
          }

          export async function runLiveSync(): Promise<ObservatoryPayload> {
            if (inflightSync) return inflightSync;

            inflightSync = (async () => {
              const nowIso = new Date().toISOString();

    const [
                hibp,
                xon,
                llama,
                rwl,
                cisa,
                sec,
                nvd,
                ghsa,
                abuseCh,
                mediaRss,
                xWire,
                gdelt,
                hn,
                netsec,
                openCsv,
              ] = await Promise.all([
                fetchHibpBreaches(),
                fetchXposedOrNotBreaches(),
                fetchDefiLlamaHacks(),
                fetchRansomwareLive(),
                fetchCisaKev(),
                fetchSec8kCyberFilings(),
                fetchNvdAiCves(),
                fetchGithubSupplyChainAdvisories(),
                fetchAbuseChBotnetTelemetry(),
                fetchAllInvestigativeMedia(),
                fetchXAndTopicSearchWire(),
                fetchGdeltGlobalNews(),
                fetchHackerNewsSecurity(),
                fetchRedditNetsec(),
                fetchOpenHistoricalBreachCsv(),
              ]);

              const ransomwhere = await fetchRansomwherePayments(rwl.activeGroupCounts);

              const mergedBreaches = mergeAndDeduplicateBreaches([
                CANONICAL_SPINE_2000_2026,
                cisa.mobileHardwareBreaches,
                llama.breaches,
                sec.breaches,
                hibp.breaches,
                xon.breaches,
                openCsv.breaches,
                rwl.breaches,
              ]);

              const spineHealth: SourceHealth = {
                provider: 'Historical_Spine',
                label: '2000–2026 Archival & Hardware/iOS Spine',
                category: 'breach_db',
                endpoint: 'local://canonical-spine-2000-2026',
                status: 'live',
                recordCount: CANONICAL_SPINE_2000_2026.length,
                fetchedAt: nowIso,
                latencyMs: 1,
                note: 'DOJ, SEC, IC3, Citizen Lab, GTIG & AIID verified baseline',
              };

              const sources: SourceHealth[] = [
                hibp.health,
                xon.health,
                llama.health,
                openCsv.health,
                rwl.health,
                ransomwhere.health,
                abuseCh.health,
                cisa.health,
                sec.health,
                nvd.health,
                ghsa.health,
                ...mediaRss.healthList,
                gdelt.health,
                xWire.health,
                hn.health,
                netsec.health,
                spineHealth,
              ];

              const intelFeed = deduplicateIntelFeed([
                ...xWire.intelItems,
                ...llama.xResearcherIntel,
                ...mediaRss.intelItems,
                ...gdelt.intelItems,
                ...rwl.intelItems,
                ...ransomwhere.intelItems,
                ...abuseCh.intelItems,
                ...cisa.intelItems,
                ...sec.intelItems,
                ...nvd.intelItems,
                ...ghsa.intelItems,
                ...hn.intelItems,
                ...netsec.intelItems,
              ]);

              const years = mergedBreaches.map((b) => b.year);
                const basePayload: ObservatoryPayload = {
                  generatedAt: nowIso,
                  lastLiveSyncAt: nowIso,
                  storageEngine: 'initializing',
                  totalBreaches: mergedBreaches.length,
                  earliestYear: years.length ? Math.min(...years) : 2000,
                  latestYear: years.length ? Math.max(...years) : 2026,
                  sources,
                  breaches: mergedBreaches,
                  intelFeed,
                  ransomwareStats: ransomwhere.familyStats,
                  countryStats: buildCountryStats(mergedBreaches),
                  liveCounts: {
                    cisaKevTotal: cisa.total,
                    sec8kItem105Total: sec.total,
                    nvdAiCvesTotal: nvd.total,
                    ransomwareRecentTotal: rwl.breaches.length,
                    ransomwherePaidUsdTotal: ransomwhere.totalPaidUsd,
                    mediaAndSocialArticles:
                      mediaRss.intelItems.length +
                      gdelt.intelItems.length +
                      xWire.intelItems.length +
                      hn.intelItems.length +
                      netsec.intelItems.length,
                    darkwebSignalsTotal:
                      rwl.intelItems.length + ransomwhere.intelItems.length + abuseCh.intelItems.length,
                  },
                };

                const storageEngine = await saveObservatorySnapshot(basePayload);
                const finalPayload: ObservatoryPayload = { ...basePayload, storageEngine };
                memoryCache = { payload: finalPayload, savedAt: Date.now() };
                return finalPayload;
              })().finally(() => {
                inflightSync = null;
              });

              return inflightSync;
            }

export async function getObservatoryData(forceRefresh = false): Promise<ObservatoryPayload> {
              if (!forceRefresh) {
                if (memoryCache && Date.now() - memoryCache.savedAt < CACHE_TTL_MS) {
                  return memoryCache.payload;
                }
                  const stored = await loadObservatorySnapshot();
                  if (stored && Date.now() - stored.savedAt < CACHE_TTL_MS) {
                    memoryCache = { payload: stored.payload, savedAt: stored.savedAt };
                    return stored.payload;
                  }
                }
                return runLiveSync();
              }
