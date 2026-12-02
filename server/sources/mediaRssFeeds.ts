import type {
  IntelChannel,
  LiveIntelItem,
  SourceHealth,
  SourceProvider,
} from '../../shared/types.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  extractXHandle,
  fetchWithTimeout,
  normalizeSlug,
  parseIsoDate,
  stripHtml,
} from '../classifier.js';

interface RssFeedConfig {
  provider: SourceProvider;
  label: string;
  url: string;
  channel: IntelChannel;
  filterSecurityOnly?: boolean;
}

const MEDIA_FEEDS: RssFeedConfig[] = [
  {
    provider: 'BleepingComputer',
    label: 'BleepingComputer',
    url: 'https://www.bleepingcomputer.com/feed/',
    channel: 'investigative_media',
    filterSecurityOnly: true,
  },
  {
    provider: 'TheRecord',
    label: 'The Record (Recorded Future)',
    url: 'https://therecord.media/feed',
    channel: 'investigative_media',
  },
  {
    provider: '404Media',
    label: '404 Media Investigative',
    url: 'https://www.404media.co/rss/',
    channel: 'investigative_media',
    filterSecurityOnly: true,
  },
  {
    provider: 'KrebsOnSecurity',
    label: 'KrebsOnSecurity',
    url: 'https://krebsonsecurity.com/feed/',
    channel: 'investigative_media',
  },
  {
    provider: 'TheHackerNews',
    label: 'The Hacker News',
    url: 'https://feeds.feedburner.com/TheHackersNews',
    channel: 'investigative_media',
  },
  {
    provider: 'RektNews',
    label: 'Rekt.news DeFi Post-Mortems',
    url: 'https://rekt.news/rss/feed.xml',
    channel: 'investigative_media',
  },
];

function extractTag(xmlBlock: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xmlBlock.match(regex);
  if (m) return m[1].trim();
  if (tag === 'link') {
    const atomLink = xmlBlock.match(/<link[^>]+href=["']([^"']+)["']/i);
    if (atomLink) return atomLink[1].trim();
  }
  return '';
}

export function parseRssOrAtomXml(xml: string): Array<{
  title: string;
  link: string;
  pubDate: string;
  description: string;
  author: string;
}> {
  const blocks =
    xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ??
    xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) ??
    [];

  const parsed: Array<{
    title: string;
    link: string;
    pubDate: string;
    description: string;
    author: string;
  }> = [];

  for (const block of blocks) {
    const title = stripHtml(extractTag(block, 'title'));
    const rawLink = stripHtml(extractTag(block, 'link') || extractTag(block, 'guid'));
    const pubDate = stripHtml(
      extractTag(block, 'pubDate') ||
        extractTag(block, 'published') ||
        extractTag(block, 'updated') ||
        extractTag(block, 'dc:date'),
    );
    const description = stripHtml(
      extractTag(block, 'description') ||
        extractTag(block, 'summary') ||
        extractTag(block, 'content:encoded'),
    );
    const author = stripHtml(extractTag(block, 'dc:creator') || extractTag(block, 'author'));

    if (title && /^https?:\/\//i.test(rawLink)) {
      parsed.push({ title, link: rawLink, pubDate, description, author });
    }
  }

  return parsed;
}

const SECURITY_RELEVANCE_REGEX =
  /\b(breach|hack|exploit|zero-day|0-day|ransomware|malware|spyware|phishing|deepfake|leak|compromis|stolen|extortion|cve-\d{4}|vulnerability|trojan|botnet|iphone|ios|ledger|trezor|wallet|backdoor|dark\s*web|infostealer|apt|heist|ddos|hijack)\b/i;

async function fetchSingleRss(cfg: RssFeedConfig): Promise<{
  items: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      cfg.url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; ChronicleBreachObservatory/2.0; +https://localhost)',
          Accept: 'application/rss+xml, application/xml, text/xml, */*',
        },
      },
      8500,
    );

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const entries = parseRssOrAtomXml(xml);
    const items: LiveIntelItem[] = [];

    for (const entry of entries.slice(0, 22)) {
      const fullText = `${entry.title} ${entry.description}`;
      if (cfg.filterSecurityOnly && !SECURITY_RELEVANCE_REGEX.test(fullText)) {
        continue;
      }

      const parsedDate = parseIsoDate(entry.pubDate);
      const dateStr = parsedDate?.date ?? fetchedAt.slice(0, 10);
      const publishedAt = entry.pubDate
        ? new Date(entry.pubDate).toISOString()
        : fetchedAt;
      const ai = classifyAiAttribution(dateStr, fullText);
      const xHandle = extractXHandle(fullText);

      items.push({
        id: `rss-${cfg.provider.toLowerCase()}-${normalizeSlug(entry.title).slice(0, 42)}`,
        provider: cfg.provider,
        channel: cfg.channel,
        evidenceTier: 'tier_2_corroborated',
        date: dateStr,
        publishedAt: Number.isNaN(Date.parse(publishedAt)) ? fetchedAt : publishedAt,
        title: entry.title,
        summary: entry.description.slice(0, 340) || entry.title,
        entity: cfg.label,
        authorOrGroup: xHandle || entry.author || cfg.label,
        sector: cfg.provider === 'RektNews' ? 'crypto_web3' : classifySector(fullText),
        aiRelated:
          ai.attribution === 'ai_caused_attack' ||
          ai.attribution === 'ai_system_exposure' ||
          /\b(ai|llm|chatgpt|deepfake|claude|openai|deepseek|agent)\b/i.test(fullText),
        spotlights: detectSpotlights(fullText, [entry.link]),
        url: entry.link,
      });
    }

    return {
      items,
      health: {
        provider: cfg.provider,
        label: cfg.label,
        category: 'investigative_media',
        endpoint: cfg.url,
        status: items.length > 0 ? 'live' : 'degraded',
        recordCount: items.length,
        fetchedAt: items.length > 0 ? fetchedAt : null,
        latencyMs: Date.now() - started,
        note: items.length === 0 ? 'No matching items in feed' : undefined,
      },
    };
  } catch (err) {
    return {
      items: [],
      health: {
        provider: cfg.provider,
        label: cfg.label,
        category: 'investigative_media',
        endpoint: cfg.url,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}

export async function fetchAllInvestigativeMedia(): Promise<{
  intelItems: LiveIntelItem[];
  healthList: SourceHealth[];
}> {
  const results = await Promise.all(MEDIA_FEEDS.map((cfg) => fetchSingleRss(cfg)));
  return {
    intelItems: results.flatMap((r) => r.items),
    healthList: results.map((r) => r.health),
  };
}
