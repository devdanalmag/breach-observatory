import type { IndustrySector, NormalizedBreach, SourceHealth } from '../../shared/types.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  extractXHandle,
  fetchWithTimeout,
  inferAttackVector,
  inferThreatActor,
  normalizeSlug,
  parseIsoDate,
  stripHtml,
} from '../classifier.js';

interface XonRawBreach {
  breachID?: string;
  breachedDate?: string;
  domain?: string;
  exposedData?: string[];
  exposedRecords?: number;
  exposureDescription?: string;
  industry?: string;
  referenceURL?: string;
  verified?: boolean;
}

const ENDPOINT = 'https://api.xposedornot.com/v1/breaches';

function mapXonIndustry(industry: string | undefined, fallbackText: string): IndustrySector {
  const ind = (industry ?? '').toLowerCase();
  if (/iphone|ios|mobile|hardware/.test(fallbackText.toLowerCase())) {
    const s = classifySector(fallbackText);
    if (s === 'mobile_hardware') return s;
  }
  if (/crypto|blockchain|web3/.test(ind)) return 'crypto_web3';
  if (/financ|bank|insur|account|credit/.test(ind)) return 'banking_finance';
  if (/educat|school|universit|academ/.test(ind)) return 'schools_education';
  if (/health|medic|pharma|hospital/.test(ind)) return 'healthcare';
  if (/govern|public|militar|telecom|energy|utilit/.test(ind)) return 'government_infra';
  if (/information technology|software|tech|social|gaming|cloud|internet/.test(ind)) {
    return classifySector(fallbackText, 'tech');
  }
  return classifySector(fallbackText, ind);
}

export async function fetchXposedOrNotBreaches(): Promise<{
  breaches: NormalizedBreach[];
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

    const json = (await res.json()) as { exposedBreaches?: XonRawBreach[] };
    const list = Array.isArray(json.exposedBreaches) ? json.exposedBreaches : [];
    const breaches: NormalizedBreach[] = [];

    for (const item of list) {
      if (!item.breachID) continue;
      const parsed = parseIsoDate(item.breachedDate);
      if (!parsed) continue;

      const summary = stripHtml(item.exposureDescription || '');
      const fullText = `${item.breachID} ${item.domain ?? ''} ${summary}`;
      const refUrl =
        item.referenceURL && /^https?:\/\//.test(item.referenceURL)
          ? item.referenceURL
          : `https://xposedornot.com/xposed#${encodeURIComponent(item.breachID)}`;
      const sector = mapXonIndustry(item.industry, fullText);
      const ai = classifyAiAttribution(parsed.date, fullText);
      const vector = inferAttackVector(summary, 'Data Exposure / Breach');
      const handle = extractXHandle(refUrl);

      breaches.push({
        id: `xon-${normalizeSlug(item.breachID)}-${parsed.yearMonth}`,
        title: item.breachID,
        entity: item.breachID,
        domain: item.domain || undefined,
        date: parsed.date,
        yearMonth: parsed.yearMonth,
        year: parsed.year,
        month: parsed.month,
        sector,
        aiAttribution: ai.attribution,
        aiMechanism: ai.mechanism,
        attackVector: vector,
        threatActor: inferThreatActor(fullText),
        evidenceTier: item.verified !== false ? 'tier_1_confirmed' : 'tier_2_corroborated',
        spotlights: detectSpotlights(fullText, [refUrl]),
        financialLossUsd: null,
        recordsExposed:
          typeof item.exposedRecords === 'number' && item.exposedRecords > 0
            ? item.exposedRecords
            : null,
        dataClasses: Array.isArray(item.exposedData) ? item.exposedData.slice(0, 8) : [],
        summary: summary.slice(0, 480),
        sources: [
          {
            provider: 'XposedOrNot',
            url: refUrl,
            fetchedAt,
            handle,
          },
        ],
        verified: item.verified !== false,
        isLiveFeed: true,
      });
    }

    return {
      breaches,
      health: {
        provider: 'XposedOrNot',
        label: 'XposedOrNot v1',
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
      health: {
        provider: 'XposedOrNot',
        label: 'XposedOrNot v1',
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
