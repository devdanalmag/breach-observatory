import type { LiveIntelItem, NormalizedBreach, SourceHealth } from '../../shared/types.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  fetchWithTimeout,
  normalizeSlug,
  parseIsoDate,
  stripHtml,
} from '../classifier.js';

interface RansomwareVictimRaw {
  post_title?: string;
  victim?: string;
  group_name?: string;
  group?: string;
  discovered?: string;
  published?: string;
  country?: string;
  activity?: string;
  description?: string;
  website?: string;
}

interface RecentCyberattackRaw {
  title?: string;
  victim?: string;
  domain?: string;
  country?: string;
  date?: string;
  added?: string;
  summary?: string;
  description?: string;
  url?: string;
  claim_url?: string;
}

const VICTIMS_ENDPOINT = 'https://api.ransomware.live/v2/recentvictims';
const ATTACKS_ENDPOINT = 'https://api.ransomware.live/v2/recentcyberattacks';

export async function fetchRansomwareLive(): Promise<{
  breaches: NormalizedBreach[];
  intelItems: LiveIntelItem[];
  activeGroupCounts: Map<string, { count: number; latestDate: string }>;
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();
  const activeGroupCounts = new Map<string, { count: number; latestDate: string }>();

  try {
    const [victimsRes, attacksRes] = await Promise.allSettled([
      fetchWithTimeout(
        VICTIMS_ENDPOINT,
        { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
        9000,
      ),
      fetchWithTimeout(
        ATTACKS_ENDPOINT,
        { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
        9000,
      ),
    ]);

    const breaches: NormalizedBreach[] = [];
    const intelItems: LiveIntelItem[] = [];

    if (victimsRes.status === 'fulfilled' && victimsRes.value.ok) {
      const raw = (await victimsRes.value.json()) as RansomwareVictimRaw[];
      if (Array.isArray(raw)) {
        for (const item of raw.slice(0, 110)) {
          const entity = (item.victim || item.post_title || '').trim();
          if (!entity) continue;
          const parsed = parseIsoDate(item.published || item.discovered);
          if (!parsed) continue;

          const group = (item.group_name || item.group || 'Unknown Group').trim();
          const groupKey = group.toLowerCase();
          const prev = activeGroupCounts.get(groupKey);
          activeGroupCounts.set(groupKey, {
            count: (prev?.count ?? 0) + 1,
            latestDate: !prev || parsed.date > prev.latestDate ? parsed.date : prev.latestDate,
          });

            const desc = stripHtml(item.description || '');
            const activity = (item.activity || '').trim();
            const fullText = `${entity} ${group} ${activity} ${desc} ${item.website ?? ''} ransomware darkweb`;
            const sector = classifySector(fullText, activity);
            const ai = classifyAiAttribution(parsed.date, fullText);
            const id = `rwl-${normalizeSlug(entity)}-${parsed.yearMonth}`;
            const refUrl = `https://www.ransomware.live/group/${encodeURIComponent(groupKey)}`;
            const spotlights = detectSpotlights(fullText);

            const summary =
              desc.slice(0, 420) ||
              `Posted on ${group} dark-web extortion leak portal (${activity || 'sector undisclosed'}).`;

            breaches.push({
              id,
              title: `${entity} (${group} Dark-Web Claim)`,
              entity,
              domain: item.website?.replace(/^https?:\/\//, '').replace(/\/.*$/, '') || undefined,
              date: parsed.date,
              yearMonth: parsed.yearMonth,
              year: parsed.year,
              month: parsed.month,
              sector,
              aiAttribution: ai.attribution,
              aiMechanism: ai.mechanism,
              attackVector: 'Ransomware & Double Extortion',
              threatActor: `${group} Ransomware`,
              evidenceTier: 'tier_3_osint_claim',
              spotlights,
              financialLossUsd: null,
              recordsExposed: null,
              dataClasses: ['Dark-Web Extortion Claim', ...(activity ? [activity] : [])],
              summary,
              country: item.country || undefined,
              sources: [
                {
                  provider: 'Ransomware.live',
                  url: refUrl,
                  fetchedAt,
                },
              ],
              verified: false,
              isLiveFeed: true,
            });

                  if(intelItems.length < 25) {
              intelItems.push({
                id: `intel-${id}`,
                provider: 'Ransomware.live',
                channel: 'darkweb_osint',
                evidenceTier: 'tier_3_osint_claim',
                date: parsed.date,
                publishedAt: item.discovered || `${parsed.date}T00:00:00Z`,
                title: `${entity} listed on ${group} dark-web leak portal`,
                summary,
                entity,
                authorOrGroup: group.toUpperCase(),
                sector,
                aiRelated:
                  ai.attribution === 'ai_caused_attack' || ai.attribution === 'ai_system_exposure',
                spotlights,
                url: refUrl,
              });
            }
          }
        }
      }

      if (attacksRes.status === 'fulfilled' && attacksRes.value.ok) {
        const attacksRaw = (await attacksRes.value.json()) as RecentCyberattackRaw[];
        if (Array.isArray(attacksRaw)) {
          for (const atk of attacksRaw.slice(0, 30)) {
            const entity = (atk.victim || atk.title || '').trim();
            if (!entity) continue;
            const parsed = parseIsoDate(atk.date || atk.added);
            if (!parsed) continue;

            const summary = stripHtml(atk.summary || atk.description || '');
            const url = atk.url && /^https?:\/\//.test(atk.url) ? atk.url : 'https://www.ransomware.live';
            const fullText = `${entity} ${atk.title ?? ''} ${summary}`;
            const sector = classifySector(fullText);
            const ai = classifyAiAttribution(parsed.date, fullText);
            const spotlights = detectSpotlights(fullText, [url]);

            intelItems.push({
              id: `rwl-atk-${normalizeSlug(entity)}-${parsed.date}`,
              provider: 'Ransomware.live',
            channel: 'darkweb_osint',
              evidenceTier: 'tier_2_corroborated',
                date: parsed.date,
                  publishedAt: `${parsed.date}T12:00:00Z`,
                    title: atk.title || `${entity} Cyberattack Disclosure`,
                      summary: summary.slice(0, 380) || `Press-corroborated cyberattack affecting ${entity}.`,
                        entity,
                        authorOrGroup: atk.country ? `Corroborated (${atk.country})` : 'Press Corroborated',
                          sector,
                          aiRelated:
            ai.attribution === 'ai_caused_attack' || ai.attribution === 'ai_system_exposure',
              spotlights,
              url,
          });
        }
      }
    }

    if (breaches.length === 0 && intelItems.length === 0) {
      throw new Error('Upstream endpoints throttled or empty');
    }

    return {
      breaches,
      intelItems,
      activeGroupCounts,
      health: {
        provider: 'Ransomware.live',
        label: 'Ransomware.live Dark-Web OSINT',
        category: 'darkweb_osint',
        endpoint: VICTIMS_ENDPOINT,
        status: 'live',
        recordCount: breaches.length + intelItems.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      breaches: [],
      intelItems: [],
      activeGroupCounts,
      health: {
        provider: 'Ransomware.live',
        label: 'Ransomware.live Dark-Web OSINT',
        category: 'darkweb_osint',
        endpoint: VICTIMS_ENDPOINT,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}
