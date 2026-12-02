import {
  GENAI_INFLECTION_YM,
  SECTOR_META,
  type AiAttribution,
  type EvidenceTier,
  type IndustrySector,
  type NormalizedBreach,
  type ThreatSpotlight,
} from '../../shared/types.js';

export type MetricKey = 'loss' | 'records' | 'count';
export type EraPreset = 'all' | 'pre_ai' | 'ai_era' | 'ai_only';

export interface FilterState {
  era: EraPreset;
  startYear: number;
  endYear: number;
  sectors: IndustrySector[];
  attributions: AiAttribution[];
  evidenceTiers: EvidenceTier[];
  spotlight: ThreatSpotlight | null;
  selectedMonth: string | null;
  search: string;
  metric: MetricKey;
}

export const ALL_SECTORS = Object.keys(SECTOR_META) as IndustrySector[];

export function applyFilters(breaches: NormalizedBreach[], filters: FilterState): NormalizedBreach[] {
  const q = filters.search.trim().toLowerCase();

  return breaches.filter((b) => {
    if (b.year < filters.startYear || b.year > filters.endYear) return false;
    if (filters.selectedMonth && b.yearMonth !== filters.selectedMonth) return false;

    if (filters.era === 'pre_ai' && b.yearMonth >= GENAI_INFLECTION_YM) return false;
    if (filters.era === 'ai_era' && b.yearMonth < GENAI_INFLECTION_YM) return false;
    if (
      filters.era === 'ai_only' &&
      b.aiAttribution !== 'ai_caused_attack' &&
      b.aiAttribution !== 'ai_system_exposure'
    ) {
      return false;
    }

    if (filters.sectors.length > 0 && !filters.sectors.includes(b.sector)) return false;
    if (filters.attributions.length > 0 && !filters.attributions.includes(b.aiAttribution)) {
      return false;
    }
    if (filters.evidenceTiers.length > 0 && !filters.evidenceTiers.includes(b.evidenceTier)) {
      return false;
    }
    if (filters.spotlight && !b.spotlights.includes(filters.spotlight)) {
      return false;
    }

    if (q) {
      const hay = `${b.title} ${b.entity} ${b.domain ?? ''} ${b.attackVector} ${b.threatActor ?? ''} ${b.aiMechanism ?? ''} ${b.summary} ${b.dataClasses.join(' ')} ${b.sources.map((s) => s.handle ?? s.provider).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function getMetricValue(b: NormalizedBreach, metric: MetricKey): number {
  if (metric === 'loss') return b.financialLossUsd ?? 0;
  if (metric === 'records') return b.recordsExposed ?? 0;
  return 1;
}

export interface PeriodBucket {
  key: string;
  pre_ai: number;
  post_ai_traditional: number;
  ai_caused_attack: number;
  ai_system_exposure: number;
  bySector: Record<IndustrySector, number>;
  total: number;
  count: number;
  lossUsd: number;
  records: number;
  hasAiIncident: boolean;
}

export function buildTimelineBuckets(
  breaches: NormalizedBreach[],
  granularity: 'monthly' | 'annual',
  metric: MetricKey,
  startYear = 2000,
  endYear = 2026,
): PeriodBucket[] {
  const map = new Map<string, PeriodBucket>();

  const makeEmpty = (key: string): PeriodBucket => ({
    key,
    pre_ai: 0,
    post_ai_traditional: 0,
    ai_caused_attack: 0,
    ai_system_exposure: 0,
    bySector: {
      crypto_web3: 0,
      mobile_hardware: 0,
      banking_finance: 0,
      schools_education: 0,
      healthcare: 0,
      tech_ai: 0,
      corporate_retail: 0,
      government_infra: 0,
    },
    total: 0,
    count: 0,
    lossUsd: 0,
    records: 0,
    hasAiIncident: false,
  });

  if (granularity === 'monthly') {
    for (let y = startYear; y <= endYear; y++) {
      for (let m = 1; m <= 12; m++) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        map.set(key, makeEmpty(key));
      }
    }
  } else {
    for (let y = startYear; y <= endYear; y++) {
      const key = String(y);
      map.set(key, makeEmpty(key));
    }
  }

  for (const b of breaches) {
    const key = granularity === 'monthly' ? b.yearMonth : String(b.year);
    const bucket = map.get(key);
    if (!bucket) continue;
    const val = getMetricValue(b, metric);
    bucket[b.aiAttribution] += val;
    bucket.bySector[b.sector] += val;
    bucket.total += val;
    bucket.count += 1;
    bucket.lossUsd += b.financialLossUsd ?? 0;
    bucket.records += b.recordsExposed ?? 0;
    if (b.aiAttribution === 'ai_caused_attack' || b.aiAttribution === 'ai_system_exposure') {
      bucket.hasAiIncident = true;
    }
  }

  return Array.from(map.values());
}

export interface SectorScorecard {
  sector: IndustrySector;
  count: number;
  totalLossUsd: number;
  totalRecords: number;
  aiCount: number;
  aiLossUsd: number;
  aiSharePct: number;
  sparklineYears: number[];
}

export function buildSectorScorecards(
  breaches: NormalizedBreach[],
  metric: MetricKey,
): SectorScorecard[] {
  const bySector = new Map<IndustrySector, SectorScorecard>();
  for (const s of ALL_SECTORS) {
    bySector.set(s, {
      sector: s,
      count: 0,
      totalLossUsd: 0,
      totalRecords: 0,
      aiCount: 0,
      aiLossUsd: 0,
      aiSharePct: 0,
      sparklineYears: Array.from({ length: 27 }, () => 0),
    });
  }

  for (const b of breaches) {
    const card = bySector.get(b.sector);
    if (!card) continue;
    card.count += 1;
    card.totalLossUsd += b.financialLossUsd ?? 0;
    card.totalRecords += b.recordsExposed ?? 0;
    if (b.aiAttribution === 'ai_caused_attack' || b.aiAttribution === 'ai_system_exposure') {
      card.aiCount += 1;
      card.aiLossUsd += b.financialLossUsd ?? 0;
    }
    const idx = b.year - 2000;
    if (idx >= 0 && idx < card.sparklineYears.length) {
      card.sparklineYears[idx] += getMetricValue(b, metric);
    }
  }

  const cards = Array.from(bySector.values());
  for (const c of cards) {
    c.aiSharePct = c.count > 0 ? (c.aiCount / c.count) * 100 : 0;
  }

  return cards.sort((a, b) => {
    if (metric === 'loss') return b.totalLossUsd - a.totalLossUsd || b.count - a.count;
    if (metric === 'records') return b.totalRecords - a.totalRecords || b.count - a.count;
    return b.count - a.count;
  });
}

export interface EraComparisonStats {
  preAiCount: number;
  postAiCount: number;
  aiCausedCount: number;
  aiSystemCount: number;
  preAiMonthlyAvg: number;
  postAiMonthlyAvg: number;
  preAiLossUsd: number;
  postAiLossUsd: number;
  aiAttributedLossUsd: number;
  vectorShift: Array<{
    vector: string;
    preAiSharePct: number;
    aiEraSharePct: number;
    aiAttributedCount: number;
  }>;
}

export function buildEraComparison(breaches: NormalizedBreach[]): EraComparisonStats {
  const pre = breaches.filter((b) => b.yearMonth < GENAI_INFLECTION_YM);
  const post = breaches.filter((b) => b.yearMonth >= GENAI_INFLECTION_YM);
  const aiCaused = post.filter((b) => b.aiAttribution === 'ai_caused_attack');
  const aiSystem = post.filter((b) => b.aiAttribution === 'ai_system_exposure');

  const preMonths = 274;
  const postMonths = 50;

  const preVec = new Map<string, number>();
  const postVec = new Map<string, number>();
  const aiVec = new Map<string, number>();

  for (const b of pre) {
    preVec.set(b.attackVector, (preVec.get(b.attackVector) ?? 0) + 1);
  }
  for (const b of post) {
    postVec.set(b.attackVector, (postVec.get(b.attackVector) ?? 0) + 1);
    if (b.aiAttribution === 'ai_caused_attack' || b.aiAttribution === 'ai_system_exposure') {
      aiVec.set(b.attackVector, (aiVec.get(b.attackVector) ?? 0) + 1);
    }
  }

  const allVectors = Array.from(new Set([...preVec.keys(), ...postVec.keys()]));
  const vectorShift = allVectors
    .map((v) => ({
      vector: v,
      preAiSharePct: pre.length ? ((preVec.get(v) ?? 0) / pre.length) * 100 : 0,
      aiEraSharePct: post.length ? ((postVec.get(v) ?? 0) / post.length) * 100 : 0,
      aiAttributedCount: aiVec.get(v) ?? 0,
    }))
    .sort((a, b) => Math.max(b.aiEraSharePct, b.preAiSharePct) - Math.max(a.aiEraSharePct, a.preAiSharePct))
    .slice(0, 8);

  return {
    preAiCount: pre.length,
    postAiCount: post.length,
    aiCausedCount: aiCaused.length,
    aiSystemCount: aiSystem.length,
    preAiMonthlyAvg: pre.length / preMonths,
    postAiMonthlyAvg: post.length / postMonths,
    preAiLossUsd: pre.reduce((s, b) => s + (b.financialLossUsd ?? 0), 0),
    postAiLossUsd: post.reduce((s, b) => s + (b.financialLossUsd ?? 0), 0),
    aiAttributedLossUsd: [...aiCaused, ...aiSystem].reduce((s, b) => s + (b.financialLossUsd ?? 0), 0),
    vectorShift,
  };
}
