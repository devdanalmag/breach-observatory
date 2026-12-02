import type { LiveIntelItem, NormalizedBreach, SourceHealth } from '../../shared/types.js';
import {
  classifyAiAttribution,
  detectSpotlights,
  extractXHandle,
  fetchWithTimeout,
  inferAttackVector,
  inferThreatActor,
  normalizeSlug,
  parseIsoDate,
} from '../classifier.js';

interface DefiLlamaHack {
  date?: number;
  name?: string;
  classification?: string;
  technique?: string;
  amount?: number | null;
  chain?: string[];
  bridgeHack?: boolean;
  targetType?: string;
  source?: string;
  returnedFunds?: number | null;
}

const ENDPOINT = 'https://api.llama.fi/hacks';

export async function fetchDefiLlamaHacks(): Promise<{
  breaches: NormalizedBreach[];
  xResearcherIntel: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      ENDPOINT,
      {
        headers: {
          'User-Agent': 'ChronicleBreachObservatory/2.0',
          Accept: 'application/json',
        },
      },
      10000,
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const rawList = (await res.json()) as DefiLlamaHack[];
    if (!Array.isArray(rawList)) {
      throw new Error('Unexpected response format');
    }

    const breaches: NormalizedBreach[] = [];
    const xResearcherCandidates: Array<{ item: LiveIntelItem; ts: number }> = [];

    for (const item of rawList) {
      if (!item.name || !item.date) continue;
      const parsed = parseIsoDate(item.date);
      if (!parsed) continue;

      const amount =
        typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0
          ? Math.round(item.amount)
          : null;
      const returned =
      typeof item.returnedFunds === 'number' &&
        Number.isFinite(item.returnedFunds) &&
        item.returnedFunds > 0
        ? Math.round(item.returnedFunds)
        : null;

      const chains =
        Array.isArray(item.chain) && item.chain.length > 0 ? item.chain.join(', ') : 'Multi-chain';
      const detailText = `${item.name} ${item.classification ?? ''} ${item.technique ?? ''} ${item.targetType ?? ''}`;
      const ai = classifyAiAttribution(parsed.date, detailText);
      const sourceUrl =
        item.source && /^https?:\/\//.test(item.source) ? item.source : 'https://defillama.com/hacks';
      const xHandle = extractXHandle(sourceUrl);
      const isXPost = /(?:twitter\.com|x\.com)\//i.test(sourceUrl);

      const vector = item.bridgeHack
        ? 'Cross-Chain Bridge Exploit'
        : inferAttackVector(
          detailText,
          item.classification || item.technique || 'Smart Contract / Protocol Exploit',
        );

      const summaryParts = [
        `${item.name} suffered a ${item.classification || 'crypto'} exploit`,
        item.technique ? `via ${item.technique}` : '',
        `targeting ${item.targetType || 'on-chain protocol'} on ${chains}.`,
        returned ? `Approximately $${returned.toLocaleString('en-US')} in funds were later recovered.` : '',
        xHandle ? `Primary on-chain alert published on X by ${xHandle}.` : '',
      ].filter(Boolean);

      const summary = summaryParts.join(' ');
      const spotlights = detectSpotlights(`${detailText} ${summary}`, [sourceUrl]);

      const sector = /\b(ledger|trezor|hardware\s+wallet)\b/i.test(detailText)
        ? 'mobile_hardware'
        : 'crypto_web3';

      breaches.push({
        id: `defillama-${normalizeSlug(item.name)}-${parsed.yearMonth}`,
        title: `${item.name} Exploit`,
        entity: item.name,
        date: parsed.date,
        yearMonth: parsed.yearMonth,
        year: parsed.year,
        month: parsed.month,
        sector,
        aiAttribution: ai.attribution,
        aiMechanism: ai.mechanism,
        attackVector: vector,
        threatActor: inferThreatActor(detailText),
        evidenceTier: 'tier_1_confirmed',
        spotlights,
        financialLossUsd: amount,
        fundsRecoveredUsd: returned,
        recordsExposed: null,
        dataClasses: [
          'Digital Assets / Treasury',
          ...(item.chain?.slice(0, 3) ?? []),
          ...(item.targetType ? [item.targetType] : []),
        ],
        summary,
        sources: [
          {
            provider: 'DeFiLlama',
            url: sourceUrl,
            fetchedAt,
            handle: xHandle,
          },
          ...(isXPost
            ? [
              {
                provider: 'X_Researcher_Wire' as const,
                url: sourceUrl,
                fetchedAt,
                handle: xHandle,
              },
            ]
            : []),
        ],
        verified: true,
        isLiveFeed: true,
      });

      if (isXPost) {
        xResearcherCandidates.push({
          ts: item.date,
          item: {
            id: `x-llama-${normalizeSlug(item.name)}-${parsed.date}`,
            provider: 'X_Researcher_Wire',
            channel: 'x_social',
            evidenceTier: 'tier_1_confirmed',
            date: parsed.date,
            publishedAt: new Date(item.date > 1e12 ? item.date : item.date * 1000).toISOString(),
            title: `${item.name}: ${amount ? `$${(amount / 1e6).toFixed(2)}M` : 'On-Chain'} Exploit (${item.technique || item.classification || 'Security Alert'})`,
            summary,
            entity: item.name,
            authorOrGroup: xHandle || 'X Security Researcher',
            sector,
            aiRelated:
              ai.attribution === 'ai_caused_attack' || ai.attribution === 'ai_system_exposure',
            spotlights,
            url: sourceUrl,
            engagementScore: amount ?? undefined,
          },
        });
      }
    }

    xResearcherCandidates.sort((a, b) => b.ts - a.ts);

    return {
      breaches,
      xResearcherIntel: xResearcherCandidates.slice(0, 24).map((c) => c.item),
      health: {
        provider: 'DeFiLlama',
        label: 'DeFiLlama Hacks (+ X Alerts)',
        category: 'breach_db',
        endpoint: ENDPOINT,
        status: 'live',
        recordCount: breaches.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      breaches: [],
      xResearcherIntel: [],
      health: {
        provider: 'DeFiLlama',
        label: 'DeFiLlama Hacks (+ X Alerts)',
        category: 'breach_db',
        endpoint: ENDPOINT,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}
