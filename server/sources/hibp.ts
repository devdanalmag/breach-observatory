import type { NormalizedBreach, SourceHealth } from '../../shared/types.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  fetchWithTimeout,
  inferAttackVector,
  inferThreatActor,
  normalizeSlug,
  parseIsoDate,
  stripHtml,
} from '../classifier.js';

interface HibpRawBreach {
  Name: string;
  Title: string;
  Domain: string;
  BreachDate: string;
  AddedDate: string;
  PwnCount: number;
  Description: string;
  DataClasses: string[];
  IsVerified: boolean;
  IsFabricated: boolean;
  IsSpamList: boolean;
  IsMalware?: boolean;
}

const ENDPOINT = 'https://haveibeenpwned.com/api/v3/breaches';

export async function fetchHibpBreaches(): Promise<{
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
          'User-Agent': 'ChronicleBreachObservatory/2.0 (Public Threat Intelligence Research)',
          Accept: 'application/json',
        },
      },
      10000,
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const rawList = (await res.json()) as HibpRawBreach[];
    const breaches: NormalizedBreach[] = [];

    for (const item of rawList) {
      if (item.IsFabricated || item.IsSpamList) continue;
      const parsed = parseIsoDate(item.BreachDate);
      if (!parsed) continue;

      const summary = stripHtml(item.Description || '');
      const fullText = `${item.Title} ${item.Domain} ${summary}`;
      const sector = classifySector(fullText);
      const ai = classifyAiAttribution(parsed.date, fullText);
      const vector = item.IsMalware
          ? 'Phishing / Social Engineering / Infostealer'
          : inferAttackVector(summary, 'Credential & Database Breach');

      breaches.push({
        id: `hibp-${normalizeSlug(item.Name)}-${parsed.yearMonth}`,
        title: item.Title,
        entity: item.Title,
        domain: item.Domain || undefined,
        date: parsed.date,
        yearMonth: parsed.yearMonth,
        year: parsed.year,
        month: parsed.month,
        sector,
        aiAttribution: ai.attribution,
        aiMechanism: ai.mechanism,
        attackVector: vector,
        threatActor: inferThreatActor(fullText),
        evidenceTier: item.IsVerified ? 'tier_1_confirmed' : 'tier_2_corroborated',
        spotlights: detectSpotlights(fullText),
        financialLossUsd: null,
        recordsExposed: typeof item.PwnCount === 'number' && item.PwnCount > 0 ? item.PwnCount : null,
        dataClasses: Array.isArray(item.DataClasses) ? item.DataClasses.slice(0, 8) : [],
        summary: summary.slice(0, 480),
        sources: [
          {
            provider: 'HIBP',
            url: `https://haveibeenpwned.com/PwnedWebsites#${encodeURIComponent(item.Name)}`,
            fetchedAt,
          },
        ],
        verified: Boolean(item.IsVerified),
        isLiveFeed: true,
      });
    }

    return {
      breaches,
      health: {
        provider: 'HIBP',
        label: 'Have I Been Pwned v3',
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
        provider: 'HIBP',
        label: 'Have I Been Pwned v3',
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
