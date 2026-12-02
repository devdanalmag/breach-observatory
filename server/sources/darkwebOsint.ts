import type {
  LiveIntelItem,
  RansomwareFamilyStat,
  SourceHealth,
} from '../../shared/types.js';
import { fetchWithTimeout, parseIsoDate } from '../classifier.js';

interface RansomwhereEntry {
  address?: string;
  ransomware?: string;
  blockchain?: string;
  transactions?: Array<{
    time?: number;
    amount?: number;
    amountUSD?: number;
  }>;
  balanceUSD?: number;
}

interface FeodoEntry {
  ip_address?: string;
  port?: number;
  status?: string;
  hostname?: string | null;
  as_name?: string | null;
  country?: string | null;
  first_seen?: string;
  last_online?: string;
  malware?: string;
}

const RANSOMWHERE_ENDPOINTS = [
  'https://api.ransomwhe.re/export',
  'https://api.ransomwhere.org/export',
];
const ABUSE_CH_ENDPOINT =
  'https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json';

export async function fetchRansomwherePayments(
  activeGroupCounts: Map<string, { count: number; latestDate: string }>,
): Promise<{
  familyStats: RansomwareFamilyStat[];
  totalPaidUsd: number;
  intelItems: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  let rawResult: RansomwhereEntry[] | null = null;
  let usedEndpoint = RANSOMWHERE_ENDPOINTS[0];
  let lastErr = 'Unreachable';

  for (const url of RANSOMWHERE_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(
        url,
        { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
        10000,
      );
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as { result?: RansomwhereEntry[] } | RansomwhereEntry[];
      const arr = Array.isArray(json) ? json : json.result;
      if (Array.isArray(arr) && arr.length > 0) {
        rawResult = arr;
        usedEndpoint = url;
        break;
      }
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'Fetch error';
    }
  }

  if (!rawResult) {
    // Still synthesize active dark-web group stats from Ransomware.live if Ransomwhere endpoint is offline
    const fallbackStats: RansomwareFamilyStat[] = Array.from(activeGroupCounts.entries())
      .map(([family, info]) => ({
        family,
        totalPaidUsd: 0,
        paymentCount: 0,
        activeClaimsCount: info.count,
        latestDate: info.latestDate,
      }))
      .sort((a, b) => b.activeClaimsCount - a.activeClaimsCount)
      .slice(0, 14);

    return {
      familyStats: fallbackStats,
      totalPaidUsd: 0,
      intelItems: [],
      health: {
        provider: 'Ransomwhere',
        label: 'Ransomwhere BTC Ledger',
        category: 'darkweb_osint',
        endpoint: usedEndpoint,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: lastErr,
      },
    };
  }

  const byFamily = new Map<
    string,
    { totalUsd: number; txCount: number; latestTs: number }
  >();
  let totalPaidUsd = 0;

  for (const entry of rawResult) {
    const family = (entry.ransomware || 'Unknown').trim();
    const key = family.toLowerCase();
    const agg = byFamily.get(key) ?? { totalUsd: 0, txCount: 0, latestTs: 0 };

    if (Array.isArray(entry.transactions) && entry.transactions.length > 0) {
      for (const tx of entry.transactions) {
        const usd = typeof tx.amountUSD === 'number' && tx.amountUSD > 0 ? tx.amountUSD : 0;
        agg.totalUsd += usd;
        totalPaidUsd += usd;
        agg.txCount += 1;
        if (typeof tx.time === 'number' && tx.time > agg.latestTs) {
          agg.latestTs = tx.time;
        }
      }
    } else if (typeof entry.balanceUSD === 'number' && entry.balanceUSD > 0) {
      agg.totalUsd += entry.balanceUSD;
      totalPaidUsd += entry.balanceUSD;
      agg.txCount += 1;
    }

    byFamily.set(key, agg);
  }

  // Union with active dark-web claim groups from Ransomware.live
  const allKeys = new Set([...byFamily.keys(), ...activeGroupCounts.keys()]);
  const familyStats: RansomwareFamilyStat[] = [];

  for (const key of allKeys) {
    const paid = byFamily.get(key);
    const active = activeGroupCounts.get(key);
    const parsedPaidDate = paid?.latestTs ? parseIsoDate(paid.latestTs)?.date : undefined;
    const latestDate =
      active?.latestDate && (!parsedPaidDate || active.latestDate > parsedPaidDate)
        ? active.latestDate
        : parsedPaidDate || '2024-01-01';

    familyStats.push({
      family: key.replace(/\b\w/g, (c) => c.toUpperCase()),
      totalPaidUsd: Math.round(paid?.totalUsd ?? 0),
      paymentCount: paid?.txCount ?? 0,
      activeClaimsCount: active?.count ?? 0,
      latestDate,
    });
  }

  familyStats.sort(
    (a, b) => b.totalPaidUsd - a.totalPaidUsd || b.activeClaimsCount - a.activeClaimsCount,
  );

  const intelItems: LiveIntelItem[] = familyStats
    .filter((f) => f.totalPaidUsd > 1000000)
    .slice(0, 8)
    .map((f) => ({
      id: `ransomwhere-${f.family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      provider: 'Ransomwhere',
      channel: 'darkweb_osint',
      evidenceTier: 'tier_1_confirmed',
      date: f.latestDate,
      publishedAt: `${f.latestDate}T00:00:00Z`,
      title: `${f.family}: $${(f.totalPaidUsd / 1e6).toFixed(1)}M Verified On-Chain Ransom Paid (${f.paymentCount.toLocaleString()} BTC txs)`,
      summary: `Blockchain-verified extortion payments traced across attributed ${f.family} dark-web ransom addresses (${f.activeClaimsCount} recent leak-site claims).`,
      entity: `${f.family} Syndicate`,
      authorOrGroup: 'ON-CHAIN BTC LEDGER',
      sector: 'crypto_web3',
      aiRelated: false,
      spotlights: ['darkweb_extortion'],
      url: 'https://ransomwhe.re',
      engagementScore: f.totalPaidUsd,
    }));

  return {
    familyStats: familyStats.slice(0, 18),
    totalPaidUsd: Math.round(totalPaidUsd),
    intelItems,
    health: {
      provider: 'Ransomwhere',
      label: 'Ransomwhere On-Chain BTC',
      category: 'darkweb_osint',
      endpoint: usedEndpoint,
      status: 'live',
      recordCount: rawResult.length,
      fetchedAt,
      latencyMs: Date.now() - started,
    },
  };
}

export async function fetchAbuseChBotnetTelemetry(): Promise<{
  intelItems: LiveIntelItem[];
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      ABUSE_CH_ENDPOINT,
      { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
      8500,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = (await res.json()) as FeodoEntry[];
    if (!Array.isArray(list)) throw new Error('Invalid Abuse.ch JSON');

    // Group active botnet/infostealer C2 servers by malware family
    const byMalware = new Map<string, { count: number; latest: string; countries: Set<string> }>();
    for (const item of list) {
      const fam = item.malware || 'Botnet C2';
      const entry = byMalware.get(fam) ?? { count: 0, latest: '', countries: new Set<string>() };
      entry.count += 1;
      const d = (item.last_online || item.first_seen || '').slice(0, 10);
      if (d > entry.latest) entry.latest = d;
      if (item.country) entry.countries.add(item.country);
      byMalware.set(fam, entry);
    }

    const intelItems: LiveIntelItem[] = Array.from(byMalware.entries())
      .slice(0, 8)
      .map(([malware, info]) => {
        const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(info.latest)
          ? info.latest
          : fetchedAt.slice(0, 10);
        return {
          id: `abusech-${malware.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          provider: 'Abuse.ch',
          channel: 'darkweb_osint',
          evidenceTier: 'tier_1_confirmed',
          date: dateStr,
          publishedAt: `${dateStr}T00:00:00Z`,
          title: `${malware} Active C2 Infrastructure: ${info.count} Verified Command Servers`,
          summary: `Swiss CERT / abuse.ch Feodo Tracker reports ${info.count} active ${malware} botnet & credential-stealer C2 nodes across ${Array.from(info.countries).slice(0, 5).join(', ') || 'multiple ASNs'}.`,
          entity: `${malware} Botnet`,
          authorOrGroup: 'ABUSE.CH CERT',
          sector: 'banking_finance',
          aiRelated: false,
          spotlights: ['darkweb_extortion'],
          url: 'https://feodotracker.abuse.ch/browse/',
          engagementScore: info.count,
        };
      });

    return {
      intelItems,
      health: {
        provider: 'Abuse.ch',
        label: 'abuse.ch Botnet & Stealer C2',
        category: 'darkweb_osint',
        endpoint: ABUSE_CH_ENDPOINT,
        status: 'live',
        recordCount: list.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      intelItems: [],
      health: {
        provider: 'Abuse.ch',
        label: 'abuse.ch Botnet & Stealer C2',
        category: 'darkweb_osint',
        endpoint: ABUSE_CH_ENDPOINT,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}
