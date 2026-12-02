export type IndustrySector =
  | 'crypto_web3'
  | 'mobile_hardware'
  | 'banking_finance'
  | 'schools_education'
  | 'healthcare'
  | 'tech_ai'
  | 'corporate_retail'
  | 'government_infra';

export type AiAttribution =
  | 'pre_ai'
  | 'post_ai_traditional'
  | 'ai_caused_attack'
  | 'ai_system_exposure';

export type EvidenceTier =
  | 'tier_1_confirmed'
  | 'tier_2_corroborated'
  | 'tier_3_osint_claim';

export type ThreatSpotlight =
  | 'hardware_wallet'
  | 'iphone_mobile'
  | 'darkweb_extortion'
  | 'x_researcher'
  | 'deepfake'
  | 'autonomous_agent'
  | 'shadow_ai'
  | 'supply_chain';

export type SourceProvider =
  | 'HIBP'
  | 'XposedOrNot'
  | 'DeFiLlama'
  | 'Ransomware.live'
  | 'Ransomwhere'
  | 'Abuse.ch'
  | 'CISA_KEV'
  | 'SEC_8K'
  | 'NVD_CVE'
  | 'GitHub_Advisory'
  | 'BleepingComputer'
  | 'TheRecord'
  | '404Media'
  | 'KrebsOnSecurity'
  | 'TheHackerNews'
  | 'RektNews'
  | 'GDELT_News'
  | 'X_Researcher_Wire'
  | 'HackerNews'
  | 'Reddit_Netsec'
  | 'Open_Breach_Archive'
  | 'Historical_Spine';

export type SourceCategory =
  | 'breach_db'
  | 'darkweb_osint'
  | 'gov_regulatory'
  | 'investigative_media'
  | 'social_researcher';

export interface BreachSourceRef {
  provider: SourceProvider;
  url: string;
  fetchedAt: string;
  handle?: string; // e.g., @zachxbt, @PeckShieldAlert
}

export interface NormalizedBreach {
  id: string;
  title: string;
  entity: string;
  domain?: string;
  date: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  sector: IndustrySector;
  aiAttribution: AiAttribution;
  aiMechanism?: string;
  attackVector: string;
  threatActor?: string;
  evidenceTier: EvidenceTier;
  spotlights: ThreatSpotlight[];
  financialLossUsd: number | null;
  fundsRecoveredUsd?: number | null;
  recordsExposed: number | null;
  dataClasses: string[];
  summary: string;
  country?: string;
  sources: BreachSourceRef[];
  verified: boolean;
  isLiveFeed?: boolean;
}

export interface SourceHealth {
  provider: SourceProvider;
  label: string;
  category: SourceCategory;
  endpoint: string;
  status: 'live' | 'cached' | 'degraded';
  recordCount: number;
  fetchedAt: string | null;
  latencyMs: number | null;
  note?: string;
}

export type IntelChannel =
  | 'darkweb_osint'
  | 'x_social'
  | 'investigative_media'
  | 'gov_supply_chain';

export interface LiveIntelItem {
  id: string;
  provider: SourceProvider;
  channel: IntelChannel;
  evidenceTier: EvidenceTier;
  date: string; // YYYY-MM-DD
  publishedAt: string; // ISO
  title: string;
  summary: string;
  entity: string;
  authorOrGroup?: string; // e.g., "@zachxbt", "LockBit", "Citizen Lab", "404 Media"
  sector: IndustrySector;
  aiRelated: boolean;
  spotlights: ThreatSpotlight[];
  url: string;
  engagementScore?: number; // HN points / Reddit score / Ransom USD
}

export interface RansomwareFamilyStat {
  family: string;
  totalPaidUsd: number;
  paymentCount: number;
  activeClaimsCount: number;
  latestDate: string;
}

export interface CountryExposureStat {
  country: string;
  incidentCount: number;
  totalLossUsd: number;
  darkwebCount: number;
}

export interface ObservatoryPayload {
  generatedAt: string;
  lastLiveSyncAt: string;
  storageEngine: string;
  totalBreaches: number;
  earliestYear: number;
  latestYear: number;
  sources: SourceHealth[];
  breaches: NormalizedBreach[];
  intelFeed: LiveIntelItem[];
  ransomwareStats: RansomwareFamilyStat[];
  countryStats: CountryExposureStat[];
  liveCounts: {
    cisaKevTotal: number;
    sec8kItem105Total: number;
    nvdAiCvesTotal: number;
    ransomwareRecentTotal: number;
    ransomwherePaidUsdTotal: number;
    mediaAndSocialArticles: number;
    darkwebSignalsTotal: number;
  };
}

export const SECTOR_META: Record<
  IndustrySector,
  { label: string; shortLabel: string; colorLight: string; colorDark: string }
> = {
  crypto_web3: {
    label: 'Crypto & Web3',
    shortLabel: 'Crypto',
    colorLight: '#7C4D12',
    colorDark: '#E0A458',
  },
  mobile_hardware: {
    label: 'Mobile, iOS & Hardware',
    shortLabel: 'iOS & Hardware',
    colorLight: '#6D28D9',
    colorDark: '#A78BFA',
  },
  banking_finance: {
    label: 'Banking & Finance',
    shortLabel: 'Banking',
    colorLight: '#1E4E79',
    colorDark: '#6CA6D9',
  },
  schools_education: {
    label: 'Schools & Universities',
    shortLabel: 'Schools',
    colorLight: '#0F6B62',
    colorDark: '#38BFA8',
  },
  healthcare: {
    label: 'Healthcare & Biotech',
    shortLabel: 'Healthcare',
    colorLight: '#9E3223',
    colorDark: '#E56B5B',
  },
  tech_ai: {
    label: 'Tech & AI Platforms',
    shortLabel: 'Tech & AI',
    colorLight: '#364F6B',
    colorDark: '#7C9EC2',
  },
  corporate_retail: {
    label: 'Corporate & Retail',
    shortLabel: 'Corporate',
    colorLight: '#6B5B3E',
    colorDark: '#C2AE87',
  },
  government_infra: {
    label: 'Government & Infra',
    shortLabel: 'Gov & Infra',
    colorLight: '#4C5561',
    colorDark: '#9BA5B4',
  },
};

export const ATTRIBUTION_META: Record<
  AiAttribution,
  { label: string; shortLabel: string; description: string; colorLight: string; colorDark: string }
> = {
  pre_ai: {
    label: 'Pre-AI Baseline (2000–Oct 2022)',
    shortLabel: 'Pre-AI Baseline',
    description: 'Historical security breaches occurring prior to mainstream generative AI adoption (Nov 2022).',
    colorLight: '#4A607A',
    colorDark: '#708CAD',
  },
  post_ai_traditional: {
    label: 'AI-Era Traditional (Nov 2022+)',
    shortLabel: 'Post-2022 Non-AI',
    description: 'Modern incidents occurring during the AI era without verified AI offensive or AI-system causation.',
    colorLight: '#B47B2B',
    colorDark: '#DCA048',
  },
  ai_caused_attack: {
    label: 'Caused by AI (Offensive / Weaponized)',
    shortLabel: 'Caused by AI',
    description: 'Attacks driven by deepfake video/voice impersonation, autonomous hacking agents, or LLM-assisted exploit kits.',
    colorLight: '#C83E2B',
    colorDark: '#EB5E4B',
  },
  ai_system_exposure: {
    label: 'Due to AI (Exposed AI / Shadow AI)',
    shortLabel: 'Due to AI Systems',
    description: 'Breaches stemming from unsecured LLM databases, Shadow AI employee data leaks, or compromised ML clusters.',
    colorLight: '#0F766E',
    colorDark: '#2DD4BF',
  },
};

export const EVIDENCE_META: Record<
  EvidenceTier,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  tier_1_confirmed: {
    label: 'Tier 1 · Confirmed Filing / On-Chain / Gov KEV',
    shortLabel: 'T1 CONFIRMED',
    badgeClass: 'tier1',
  },
  tier_2_corroborated: {
    label: 'Tier 2 · Investigative Media & Security Research',
    shortLabel: 'T2 CORROBORATED',
    badgeClass: 'tier2',
  },
  tier_3_osint_claim: {
    label: 'Tier 3 · Dark-Web Leak Claim / Breaking OSINT',
    shortLabel: 'T3 OSINT CLAIM',
    badgeClass: 'tier3',
  },
};

export const SPOTLIGHT_META: Record<ThreatSpotlight, { label: string }> = {
  hardware_wallet: { label: 'Hardware Wallets' },
  iphone_mobile: { label: 'iPhone & Mobile Zero-Days' },
  darkweb_extortion: { label: 'Dark-Web & Extortion' },
  x_researcher: { label: 'X / Researcher Sourced' },
  deepfake: { label: 'Deepfake Heists' },
  autonomous_agent: { label: 'Autonomous AI Agents' },
  shadow_ai: { label: 'Shadow AI & LLM Leaks' },
  supply_chain: { label: 'Supply-Chain Attacks' },
};

export const GENAI_INFLECTION_DATE = '2022-11-30';
export const GENAI_INFLECTION_YM = '2022-11';
