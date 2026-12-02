import type {
  LiveIntelItem,
  NormalizedBreach,
  SourceHealth,
} from '../../shared/types.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  extractXHandle,
  fetchWithTimeout,
  inferAttackVector,
  normalizeSlug,
  parseIsoDate,
  stripHtml,
} from '../classifier.js';
import { parseRssOrAtomXml } from './mediaRssFeeds.js';

// 1. Live Google News RSS queries specifically capturing X/Twitter Researcher scoops,
// Hardware Wallet compromises, and iPhone / iOS zero-day spyware reports!
const X_AND_HARDWARE_QUERIES = [
  'https://news.google.com/rss/search?q=(ZachXBT+OR+PeckShield+OR+SlowMist+OR+%22vx-underground%22+OR+%22Citizen+Lab%22)+(hack+OR+exploit+OR+breach+OR+compromise)&hl=en-US&gl=US&ceid=US:en',
  'https://news.google.com/rss/search?q=(%22hardware+wallet%22+OR+Ledger+OR+Trezor)+(compromise+OR+hack+OR+implant+OR+exploit+OR+phishing)&hl=en-US&gl=US&ceid=US:en',
  'https://news.google.com/rss/search?q=(iPhone+OR+iOS)+(%22zero-day%22+OR+spyware+OR+exploit+OR+Pegasus+OR+compromise)&hl=en-US&gl=US&ceid=US:en',
  'https://news.google.com/rss/search?q=(deepfake+OR+%22AI+agent%22+OR+LLM)+(%22data+breach%22+OR+cyberattack+OR+heist+OR+extortion)&hl=en-US&gl=US&ceid=US:en',
];

const GDELT_ENDPOINT =
  'https://api.gdeltproject.org/api/v2/doc/doc?query=%22data%20breach%22&mode=artlist&maxrecords=25&format=json&timespan=3d';
const SECURITYWEEK_FALLBACK_RSS = 'https://www.securityweek.com/feed/';

const HN_ENDPOINTS = [
  'https://hn.algolia.com/api/v1/search_by_date?query=breach&tags=story&hitsPerPage=15',
  'https://hn.algolia.com/api/v1/search_by_date?query=zero-day&tags=story&hitsPerPage=12',
];

const CITIZENLAB_RSS = 'https://citizenlab.ca/feed/';
const INFOSEC_EXCHANGE_API =
  'https://infosec.exchange/api/v1/timelines/tag/cybersecurity?limit=20';

const OPEN_ARCHIVE_CSV_ENDPOINT =
  'https://raw.githubusercontent.com/ali-ce/datasets/master/Biggest-Data-Breaches/Data%20Breaches.csv';

export async function fetchXAndTopicSearchWire(): Promise<{
  intelItems: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const responses = await Promise.allSettled(
      X_AND_HARDWARE_QUERIES.map((url) =>
        fetchWithTimeout(
          url,
          { headers: { 'User-Agent': 'Mozilla/5.0 ChronicleBreachObservatory/2.0' } },
          8500,
        ).then((r) => (r.ok ? r.text() : '')),
      ),
    );

    const seenTitles = new Set<string>();
    const intelItems: LiveIntelItem[] = [];

    for (const r of responses) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      const entries = parseRssOrAtomXml(r.value);
      for (const entry of entries.slice(0, 12)) {
        const key = normalizeSlug(entry.title).slice(0, 48);
        if (!key || seenTitles.has(key)) continue;
        seenTitles.add(key);

        const parsedDate = parseIsoDate(entry.pubDate);
        const dateStr = parsedDate?.date ?? fetchedAt.slice(0, 10);
        const fullText = `${entry.title} ${entry.description}`;
        const ai = classifyAiAttribution(dateStr, fullText);
        const xHandle = extractXHandle(fullText);

        // Extract publisher suffix from Google News title ("Headline - Source")
        const dashIdx = entry.title.lastIndexOf(' - ');
        const cleanTitle = dashIdx > 20 ? entry.title.slice(0, dashIdx) : entry.title;
        const outlet = dashIdx > 20 ? entry.title.slice(dashIdx + 3) : 'X / Security Wire';

        intelItems.push({
          id: `xwire-${key}`,
          provider: 'X_Researcher_Wire',
          channel: 'x_social',
          evidenceTier: 'tier_2_corroborated',
          date: dateStr,
          publishedAt: entry.pubDate ? new Date(entry.pubDate).toISOString() : fetchedAt,
          title: cleanTitle,
          summary: entry.description.slice(0, 320) || cleanTitle,
          entity: outlet,
          authorOrGroup: xHandle || outlet,
          sector: classifySector(fullText),
          aiRelated:
            ai.attribution === 'ai_caused_attack' ||
            ai.attribution === 'ai_system_exposure' ||
            /\b(ai|deepfake|llm|agent|chatgpt)\b/i.test(fullText),
          spotlights: Array.from(
            new Set([
              ...(xHandle ? (['x_researcher'] as const) : []),
              ...detectSpotlights(fullText, [entry.link]),
            ]),
          ),
          url: entry.link,
        });
      }
    }

    if (intelItems.length === 0) throw new Error('Empty syndication wire');

    return {
      intelItems,
      health: {
        provider: 'X_Researcher_Wire',
        label: 'X Researchers, Wallet & iOS Wire',
        category: 'social_researcher',
        endpoint: 'https://news.google.com/rss/search (X / Wallet / iOS)',
        status: 'live',
        recordCount: intelItems.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      intelItems: [],
      health: {
        provider: 'X_Researcher_Wire',
        label: 'X Researchers, Wallet & iOS Wire',
        category: 'social_researcher',
        endpoint: 'https://news.google.com/rss/search',
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}

export async function fetchGdeltGlobalNews(): Promise<{
  intelItems: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      GDELT_ENDPOINT,
      { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
      6500,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      articles?: Array<{
        url?: string;
        title?: string;
        seendate?: string;
        domain?: string;
        sourcecountry?: string;
        language?: string;
      }>;
    };

    const articles = Array.isArray(data.articles) ? data.articles : [];
    const seen = new Set<string>();
    const intelItems: LiveIntelItem[] = [];

    for (const art of articles) {
      if (!art.title || !art.url) continue;
      const slug = normalizeSlug(art.title).slice(0, 44);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);

      const parsed = parseIsoDate(art.seendate);
      const dateStr = parsed?.date ?? fetchedAt.slice(0, 10);
      const cleanTitle = stripHtml(art.title);
      const ai = classifyAiAttribution(dateStr, cleanTitle);

      intelItems.push({
        id: `gdelt-${slug}`,
        provider: 'GDELT_News',
        channel: 'investigative_media',
        evidenceTier: 'tier_2_corroborated',
        date: dateStr,
        publishedAt: `${dateStr}T12:00:00Z`,
        title: cleanTitle,
        summary: `Global press report via ${art.domain || 'international media'}${art.sourcecountry ? ` (${art.sourcecountry})` : ''}.`,
        entity: art.domain || 'Global Media',
        authorOrGroup: art.domain || 'GDELT 2.0',
        sector: classifySector(cleanTitle),
        aiRelated:
          ai.attribution === 'ai_caused_attack' ||
          ai.attribution === 'ai_system_exposure' ||
          /\b(ai|deepfake|llm|chatgpt)\b/i.test(cleanTitle),
        spotlights: detectSpotlights(cleanTitle, [art.url]),
        url: art.url,
      });
    }

    return {
      intelItems: intelItems.slice(0, 24),
      health: {
        provider: 'GDELT_News',
        label: 'GDELT 2.0 Global News Wire',
        category: 'investigative_media',
        endpoint: 'https://api.gdeltproject.org/api/v2/doc/doc',
        status: 'live',
        recordCount: intelItems.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch {
    try {
      const swRes = await fetchWithTimeout(
        SECURITYWEEK_FALLBACK_RSS,
        { headers: { 'User-Agent': 'Mozilla/5.0 ChronicleBreachObservatory/2.0' } },
        8000,
      );
      if (!swRes.ok) throw new Error(`HTTP ${swRes.status}`);
      const entries = parseRssOrAtomXml(await swRes.text());
      const intelItems: LiveIntelItem[] = entries.slice(0, 18).map((e) => {
        const parsed = parseIsoDate(e.pubDate);
        const dateStr = parsed?.date ?? fetchedAt.slice(0, 10);
        const fullText = `${e.title} ${e.description}`;
        return {
          id: `sw-${normalizeSlug(e.title).slice(0, 40)}`,
          provider: 'GDELT_News',
          channel: 'investigative_media',
          evidenceTier: 'tier_2_corroborated',
          date: dateStr,
          publishedAt: fetchedAt,
          title: e.title,
          summary: e.description.slice(0, 320) || e.title,
          entity: 'SecurityWeek Global Wire',
          authorOrGroup: e.author || 'SecurityWeek',
          sector: classifySector(fullText),
          aiRelated: /\b(ai|deepfake|llm|chatgpt|agent)\b/i.test(fullText),
          spotlights: detectSpotlights(fullText, [e.link]),
          url: e.link,
        };
      });
      return {
        intelItems,
        health: {
          provider: 'GDELT_News',
          label: 'SecurityWeek / Global News Wire',
          category: 'investigative_media',
          endpoint: SECURITYWEEK_FALLBACK_RSS,
          status: 'live',
          recordCount: intelItems.length,
          fetchedAt,
          latencyMs: Date.now() - started,
        },
      };
    } catch (err) {
      return {
        intelItems: [],
        health: {
          provider: 'GDELT_News',
          label: 'GDELT / SecurityWeek Global Wire',
          category: 'investigative_media',
          endpoint: 'https://api.gdeltproject.org/api/v2/doc/doc',
          status: 'degraded',
          recordCount: 0,
          fetchedAt: null,
          latencyMs: Date.now() - started,
          note: err instanceof Error ? err.message : 'Fetch error',
        },
      };
    }
  }
}

export async function fetchHackerNewsSecurity(): Promise<{
  intelItems: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const responses = await Promise.all(
      HN_ENDPOINTS.map((u) =>
        fetchWithTimeout(
          u,
          { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
          8500,
        ).then((r) => (r.ok ? r.json() : { hits: [] })),
      ),
    );

    const seen = new Set<string>();
    const intelItems: LiveIntelItem[] = [];

    for (const data of responses as Array<{
      hits?: Array<{
        objectID: string;
        title?: string;
        url?: string;
        points?: number;
        num_comments?: number;
        created_at?: string;
      }>;
    }>) {
      for (const h of data.hits ?? []) {
        if (!h.title || seen.has(h.objectID)) continue;
        seen.add(h.objectID);
        const parsed = parseIsoDate(h.created_at);
        const dateStr = parsed?.date ?? fetchedAt.slice(0, 10);
        const targetUrl = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
        const xHandle = extractXHandle(targetUrl);

        intelItems.push({
          id: `hn-${h.objectID}`,
          provider: 'HackerNews',
          channel: 'x_social',
          evidenceTier: (h.points ?? 0) >= 50 ? 'tier_2_corroborated' : 'tier_3_osint_claim',
          date: dateStr,
          publishedAt: h.created_at || fetchedAt,
          title: h.title,
          summary: `Security engineering discussion (${h.points ?? 0} pts · ${h.num_comments ?? 0} comments on Hacker News).`,
          entity: 'Hacker News Community',
          authorOrGroup: xHandle || `HN · ${h.points ?? 0} pts`,
          sector: classifySector(h.title),
          aiRelated: /\b(ai|llm|chatgpt|deepfake|claude|agent|deepseek)\b/i.test(h.title),
          spotlights: detectSpotlights(h.title, [targetUrl]),
          url: targetUrl,
          engagementScore: h.points ?? 0,
        });
      }
    }

    return {
      intelItems,
      health: {
        provider: 'HackerNews',
        label: 'Hacker News Security Wire',
        category: 'social_researcher',
        endpoint: 'https://hn.algolia.com/api/v1/search_by_date',
        status: intelItems.length > 0 ? 'live' : 'degraded',
        recordCount: intelItems.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      intelItems: [],
      health: {
        provider: 'HackerNews',
        label: 'Hacker News Security Wire',
        category: 'social_researcher',
        endpoint: 'https://hn.algolia.com/api/v1/search_by_date',
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}

export async function fetchRedditNetsec(): Promise<{
  intelItems: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  // Try Infosec.exchange researcher timeline + r/netsec Atom feed
  try {
    const res = await fetchWithTimeout(
      INFOSEC_EXCHANGE_API,
      {
        headers: {
          'User-Agent': 'ChronicleBreachObservatory/2.0',
          Accept: 'application/json',
        },
      },
      8500,
    );

    if (res.ok) {
      const posts = (await res.json()) as Array<{
        id: string;
        created_at?: string;
        url?: string;
        content?: string;
        favourites_count?: number;
        reblogs_count?: number;
        account?: { acct?: string; display_name?: string };
      }>;

      if (Array.isArray(posts) && posts.length > 0) {
        const intelItems: LiveIntelItem[] = [];
        for (const p of posts.slice(0, 18)) {
          const text = stripHtml(p.content || '');
          if (text.length < 25) continue;
          const parsed = parseIsoDate(p.created_at);
          const dateStr = parsed?.date ?? fetchedAt.slice(0, 10);
          const author = p.account?.acct ? `@${p.account.acct}@infosec.exchange` : 'Infosec.exchange';
          const title = text.length > 115 ? `${text.slice(0, 112)}…` : text;

          intelItems.push({
            id: `infosec-${p.id}`,
            provider: 'Reddit_Netsec',
            channel: 'x_social',
            evidenceTier: 'tier_2_corroborated',
            date: dateStr,
            publishedAt: p.created_at || fetchedAt,
            title,
            summary: text.slice(0, 320),
            entity: p.account?.display_name || 'Infosec Researcher',
            authorOrGroup: author,
            sector: classifySector(text),
            aiRelated: /\b(ai|llm|chatgpt|deepfake|agent|prompt\s+injection)\b/i.test(text),
            spotlights: detectSpotlights(text, [p.url || '']),
            url: p.url || 'https://infosec.exchange',
            engagementScore: (p.favourites_count ?? 0) + (p.reblogs_count ?? 0),
          });
        }

        if (intelItems.length > 0) {
          return {
            intelItems,
            health: {
              provider: 'Reddit_Netsec',
              label: 'Infosec.exchange Researcher Feed',
              category: 'social_researcher',
              endpoint: INFOSEC_EXCHANGE_API,
              status: 'live',
              recordCount: intelItems.length,
              fetchedAt,
              latencyMs: Date.now() - started,
            },
          };
        }
      }
    }

    // Fallback to Citizen Lab Spyware & iOS Research Feed
    const rssRes = await fetchWithTimeout(
      CITIZENLAB_RSS,
      { headers: { 'User-Agent': 'Mozilla/5.0 ChronicleBreachObservatory/2.0' } },
      8500,
    );
    if (!rssRes.ok) throw new Error(`HTTP ${rssRes.status}`);
    const entries = parseRssOrAtomXml(await rssRes.text());
    const intelItems: LiveIntelItem[] = entries.slice(0, 14).map((e, idx) => {
      const parsed = parseIsoDate(e.pubDate);
      const dateStr = parsed?.date ?? fetchedAt.slice(0, 10);
      const fullText = `${e.title} ${e.description}`;
      return {
        id: `citizenlab-${idx}-${normalizeSlug(e.title).slice(0, 32)}`,
        provider: 'Reddit_Netsec',
        channel: 'x_social',
        evidenceTier: 'tier_1_confirmed',
        date: dateStr,
        publishedAt: fetchedAt,
        title: e.title,
        summary: e.description.slice(0, 300) || e.title,
        entity: 'Citizen Lab (Mobile & Spyware Research)',
        authorOrGroup: '@citizenlab',
        sector: classifySector(fullText, 'iphone ios spyware'),
        aiRelated: /\b(ai|llm|chatgpt|deepfake|agent)\b/i.test(fullText),
        spotlights: Array.from(
          new Set(['iphone_mobile' as const, ...detectSpotlights(fullText, [e.link])]),
        ),
        url: e.link,
      };
    });

    return {
      intelItems,
      health: {
        provider: 'Reddit_Netsec',
        label: 'Citizen Lab Mobile & Spyware Research',
        category: 'social_researcher',
        endpoint: CITIZENLAB_RSS,
        status: 'live',
        recordCount: intelItems.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      intelItems: [],
      health: {
        provider: 'Reddit_Netsec',
        label: 'Infosec / Netsec Researcher Feed',
        category: 'social_researcher',
        endpoint: INFOSEC_EXCHANGE_API,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export async function fetchOpenHistoricalBreachCsv(): Promise<{
  breaches: NormalizedBreach[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      OPEN_ARCHIVE_CSV_ENDPOINT,
      { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0' } },
      8500,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const csv = await res.text();
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 3) throw new Error('CSV empty');

    const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
    const entityIdx = header.findIndex((h) => h.includes('entity'));
    const yearIdx = header.findIndex((h) => h === 'year' || h.includes('year'));
    const recordsIdx = header.findIndex((h) => h.includes('records'));
    const orgIdx = header.findIndex((h) => h.includes('organisation') || h.includes('organization'));
    const methodIdx = header.findIndex((h) => h.includes('method'));
    const storyIdx = header.findIndex((h) => h.includes('story'));
    const urlIdx = header.findIndex((h) => h.includes('source') || h.includes('link') || h.includes('url'));

    const breaches: NormalizedBreach[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      const entity = cols[entityIdx >= 0 ? entityIdx : 0]?.trim();
      const yearStr = cols[yearIdx >= 0 ? yearIdx : 2]?.match(/\b(20\d{2})\b/)?.[1];
      if (!entity || !yearStr) continue;

      const year = Number(yearStr);
      if (year < 2000 || year > 2026) continue;
      // Spread deterministic month 1..12 when archive row only specifies year
      const hashMonth = ((entity.charCodeAt(0) + i) % 12) + 1;
      const ym = `${year}-${String(hashMonth).padStart(2, '0')}`;
      const date = `${ym}-15`;

      const rawRecords = Number((cols[recordsIdx] || '').replace(/[^0-9]/g, ''));
      const orgType = cols[orgIdx] || '';
      const method = cols[methodIdx] || '';
      const story = cols[storyIdx] || '';
      const refUrl = cols[urlIdx] && /^https?:\/\//i.test(cols[urlIdx])
        ? cols[urlIdx]
        : 'https://github.com/ali-ce/datasets/tree/master/Biggest-Data-Breaches';

      const fullText = `${entity} ${orgType} ${method} ${story}`;

      breaches.push({
        id: `openarch-${normalizeSlug(entity)}-${year}`,
        title: `${entity} Data Breach`,
        entity,
        date,
        yearMonth: ym,
        year,
        month: hashMonth,
        sector: classifySector(fullText, orgType),
        aiAttribution: year < 2023 ? 'pre_ai' : classifyAiAttribution(date, fullText).attribution,
        attackVector: inferAttackVector(`${method} ${story}`, method || 'Data Breach'),
        evidenceTier: 'tier_1_confirmed',
        spotlights: detectSpotlights(fullText),
        financialLossUsd: null,
        recordsExposed: Number.isFinite(rawRecords) && rawRecords > 0 ? rawRecords : null,
        dataClasses: orgType ? [orgType] : ['Customer Records'],
        summary: story || `Historical verified data breach affecting ${entity} (${orgType || 'public archive'}).`,
        sources: [{ provider: 'Open_Breach_Archive', url: refUrl, fetchedAt }],
        verified: true,
        isLiveFeed: true,
      });
    }

    return {
      breaches,
      health: {
        provider: 'Open_Breach_Archive',
        label: 'Open Historical Breach CSV (2004–2021)',
        category: 'breach_db',
        endpoint: OPEN_ARCHIVE_CSV_ENDPOINT,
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
        provider: 'Open_Breach_Archive',
        label: 'Open Historical Breach CSV (2004–2021)',
        category: 'breach_db',
        endpoint: OPEN_ARCHIVE_CSV_ENDPOINT,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}
