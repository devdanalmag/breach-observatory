import type { LiveIntelItem, NormalizedBreach, SourceHealth } from '../../shared/types.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  fetchWithTimeout,
  normalizeSlug,
  parseIsoDate,
} from '../classifier.js';

interface CisaKevResponse {
  vulnerabilities?: Array<{
    cveID: string;
    vendorProject: string;
    product: string;
    vulnerabilityName: string;
    dateAdded: string;
    shortDescription: string;
    knownRansomwareCampaignUse?: string;
  }>;
}

interface SecSearchResponse {
  hits?: {
    total?: { value?: number };
    hits?: Array<{
      _id?: string;
      _source?: {
        display_names?: string[];
        file_date?: string;
        form?: string;
        adsh?: string;
        ciks?: string[];
      };
    }>;
  };
}

interface NvdCveResponse {
  totalResults?: number;
  vulnerabilities?: Array<{
    cve?: {
      id?: string;
      published?: string;
      descriptions?: Array<{ lang: string; value: string }>;
    };
  }>;
}

interface GithubAdvisoryRaw {
  ghsa_id?: string;
  cve_id?: string | null;
  summary?: string;
  description?: string;
  severity?: string;
  published_at?: string;
  html_url?: string;
  type?: string;
  vulnerabilities?: Array<{
    package?: { ecosystem?: string; name?: string };
  }>;
}

const CISA_ENDPOINT =
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const SEC_ENDPOINT =
  'https://efts.sec.gov/LATEST/search-index?q=%22Item%201.05%22&forms=8-K&dateRange=custom&startdt=2023-12-18&enddt=2026-12-31';
const NVD_ENDPOINT =
'https://services.nvd.nist.gov/rest/json/cves/2.0?keywordSearch=langchain&resultsPerPage=18';
const GITHUB_ADVISORIES_ENDPOINT =
  'https://api.github.com/advisories?per_page=25&type=malware';

export async function fetchCisaKev(): Promise<{
  intelItems: LiveIntelItem[];
  mobileHardwareBreaches: NormalizedBreach[];
  total: number;
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      CISA_ENDPOINT,
      { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
      9500,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CisaKevResponse;
    const vulns = Array.isArray(data.vulnerabilities) ? data.vulnerabilities : [];
    const sorted = [...vulns].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));

    // Extract actively exploited iPhone / iOS / Android / Qualcomm / YubiKey / Hardware zero-days
    // directly into structured breach records so mobile compromises are first-class citizens!
    const mobileHardwareBreaches: NormalizedBreach[] = [];
    for (const v of sorted) {
      const vendorProd = `${v.vendorProject} ${v.product}`;
      if (
        /\b(apple\s+(ios|ipados|webkit|multiple\s+products)|iphone|android|qualcomm|pixel|samsung\s+mobile|yubico|ledger|trezor)\b/i.test(
          `${vendorProd} ${v.shortDescription}`,
        ) &&
        mobileHardwareBreaches.length < 45
      ) {
        const parsed = parseIsoDate(v.dateAdded);
        if (!parsed) continue;
        const fullText = `${vendorProd} ${v.vulnerabilityName} ${v.shortDescription}`;
        const ai = classifyAiAttribution(parsed.date, fullText);
        const isApple = /apple|ios|ipados|iphone|webkit/i.test(fullText);

        mobileHardwareBreaches.push({
          id: `cisa-mh-${v.cveID.toLowerCase()}`,
          title: `${vendorProd} Active Zero-Day Exploitation (${v.cveID})`,
          entity: `${v.vendorProject} (${v.product})`,
          date: parsed.date,
          yearMonth: parsed.yearMonth,
          year: parsed.year,
          month: parsed.month,
          sector: 'mobile_hardware',
          aiAttribution: ai.attribution,
          aiMechanism: ai.mechanism,
          attackVector: isApple
            ? 'Mobile Zero-Click / Spyware Chain'
            : 'Zero-Day / Software Vulnerability',
          evidenceTier: 'tier_1_confirmed',
          spotlights: Array.from(
            new Set([
              'iphone_mobile' as const,
              ...detectSpotlights(fullText),
            ]),
          ),
          financialLossUsd: null,
          recordsExposed: null,
          dataClasses: [
            isApple ? 'iOS / iPhone Device Kernel & Sandbox' : 'Mobile / Hardware Firmware',
            v.cveID,
          ],
          summary: `${v.shortDescription} Confirmed by CISA as actively exploited in the wild (${v.cveID}).`,
          country: 'GLOBAL',
          sources: [
            {
              provider: 'CISA_KEV',
              url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.cveID)}`,
              fetchedAt,
            },
          ],
          verified: true,
          isLiveFeed: true,
        });
      }
    }

    const intelItems: LiveIntelItem[] = sorted.slice(0, 20).map((v) => {
      const fullText = `${v.vendorProject} ${v.product} ${v.vulnerabilityName} ${v.shortDescription}`;
      return {
        id: `cisa-${v.cveID}`,
        provider: 'CISA_KEV',
        channel: 'gov_supply_chain',
        evidenceTier: 'tier_1_confirmed',
        date: v.dateAdded,
        publishedAt: `${v.dateAdded}T00:00:00Z`,
        title: `${v.cveID}: ${v.vulnerabilityName}`,
        summary: v.shortDescription,
        entity: `${v.vendorProject} ${v.product}`,
        authorOrGroup: v.knownRansomwareCampaignUse === 'Known' ? 'CISA · RANSOMWARE KEV' : 'CISA KEV',
        sector: classifySector(fullText),
        aiRelated: /\b(ai|llm|ml|model|ollama|ray|langchain|pytorch|huggingface)\b/i.test(fullText),
        spotlights: detectSpotlights(fullText),
        url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.cveID)}`,
      };
    });

    return {
      intelItems,
      mobileHardwareBreaches,
      total: vulns.length,
      health: {
        provider: 'CISA_KEV',
        label: 'CISA KEV (+ iOS/Mobile 0-Days)',
        category: 'gov_regulatory',
        endpoint: CISA_ENDPOINT,
        status: 'live',
        recordCount: vulns.length,
        fetchedAt,
        latencyMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      intelItems: [],
      mobileHardwareBreaches: [],
      total: 0,
      health: {
        provider: 'CISA_KEV',
        label: 'CISA KEV (+ iOS/Mobile 0-Days)',
        category: 'gov_regulatory',
        endpoint: CISA_ENDPOINT,
        status: 'degraded',
        recordCount: 0,
        fetchedAt: null,
        latencyMs: Date.now() - started,
        note: err instanceof Error ? err.message : 'Fetch error',
      },
    };
  }
}

export async function fetchSec8kCyberFilings(): Promise<{
  intelItems: LiveIntelItem[];
  breaches: NormalizedBreach[];
  total: number;
  health: SourceHealth;
}> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetchWithTimeout(
      SEC_ENDPOINT,
      {
        headers: {
          'User-Agent': 'ChronicleBreachObservatory research@chronicle-observatory.org',
          Accept: 'application/json',
        },
      },
      9500,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as SecSearchResponse;
    const hits = data.hits?.hits ?? [];
    const total = data.hits?.total?.value ?? hits.length;

      const intelItems: LiveIntelItem[] = [];
      const breaches: NormalizedBreach[] = [];

      for (const hit of hits.slice(0, 22)) {
        const src = hit._source;
        if (!src?.file_date) continue;
        const parsed = parseIsoDate(src.file_date);
        if (!parsed) continue;
        const entity = (src.display_names?.[0] || 'Public Issuer').replace(/\s*\(CIK.*$/i, '').trim();
        const cik = src.ciks?.[0] ?? '';
        const adshClean = (src.adsh ?? '').replace(/-/g, '');
        const url =
          cik && adshClean
            ? `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${adshClean}/`
            : 'https://www.sec.gov/edgar/searchedgar/companysearch';
        const sector = classifySector(entity);
        const ai = classifyAiAttribution(parsed.date, entity);

          intelItems.push({
            id: `sec-${src.adsh || hit._id || entity}`,
            provider: 'SEC_8K',
            channel: 'gov_supply_chain',
            evidenceTier: 'tier_1_confirmed',
            date: parsed.date,
            publishedAt: `${parsed.date}T16:00:00Z`,
            title: `${entity}: Form 8-K Item 1.05 Material Cybersecurity Incident`,
            summary: `Legally mandated SEC Form 8-K Item 1.05 disclosure of a material cybersecurity breach filed by ${entity}.`,
            entity,
            authorOrGroup: 'U.S. SEC EDGAR',
            sector,
            aiRelated: ai.attribution === 'ai_caused_attack' || ai.attribution === 'ai_system_exposure',
            spotlights: detectSpotlights(entity),
            url,
          });

          breaches.push({
            id: `sec8k-${normalizeSlug(entity)}-${parsed.yearMonth}`,
            title: `${entity} Material Cybersecurity Incident (SEC 8-K)`,
            entity,
            date: parsed.date,
            yearMonth: parsed.yearMonth,
            year: parsed.year,
            month: parsed.month,
            sector,
            aiAttribution: ai.attribution,
            attackVector: 'Unauthorized Access / Data Exfiltration',
            evidenceTier: 'tier_1_confirmed',
            spotlights: detectSpotlights(entity),
            financialLossUsd: null,
            recordsExposed: null,
            dataClasses: ['Material Corporate Systems (SEC Item 1.05)'],
            summary: `Public company ${entity} filed an SEC Form 8-K Item 1.05 material cybersecurity incident disclosure on ${parsed.date}.`,
            country: 'US',
            sources: [{ provider: 'SEC_8K', url, fetchedAt }],
            verified: true,
            isLiveFeed: true,
          });
        }

    return {
          intelItems,
          breaches,
          total,
          health: {
            provider: 'SEC_8K',
            label: 'SEC EDGAR 8-K Item 1.05',
            category: 'gov_regulatory',
            endpoint: 'https://efts.sec.gov/LATEST/search-index',
            status: 'live',
            recordCount: total,
            fetchedAt,
            latencyMs: Date.now() - started,
          },
        };
      } catch (err) {
        return {
          intelItems: [],
          breaches: [],
          total: 0,
          health: {
            provider: 'SEC_8K',
            label: 'SEC EDGAR 8-K Item 1.05',
            category: 'gov_regulatory',
            endpoint: 'https://efts.sec.gov/LATEST/search-index',
            status: 'degraded',
            recordCount: 0,
            fetchedAt: null,
            latencyMs: Date.now() - started,
            note: err instanceof Error ? err.message : 'Fetch error',
          },
        };
      }
    }

    export async function fetchNvdAiCves(): Promise<{
      intelItems: LiveIntelItem[];
      total: number;
      health: SourceHealth;
    }> {
      const started = Date.now();
      const fetchedAt = new Date().toISOString();

      try {
        const res = await fetchWithTimeout(
          NVD_ENDPOINT,
          { headers: { 'User-Agent': 'ChronicleBreachObservatory/2.0', Accept: 'application/json' } },
          9500,
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as NvdCveResponse;
        const list = data.vulnerabilities ?? [];
        const total = data.totalResults ?? list.length;

          const intelItems: LiveIntelItem[] = [];
          for (const entry of list.slice(0, 14)) {
            const cve = entry.cve;
            if (!cve?.id) continue;
            const parsed = parseIsoDate(cve.published);
            const desc = cve.descriptions?.find((d) => d.lang === 'en')?.value ?? 'AI infrastructure vulnerability';
              intelItems.push({
                id: `nvd-${cve.id}`,
                provider: 'NVD_CVE',
                channel: 'gov_supply_chain',
                evidenceTier: 'tier_1_confirmed',
                date: parsed?.date ?? fetchedAt.slice(0, 10),
                publishedAt: cve.published ?? fetchedAt,
                title: `${cve.id}: AI/LLM Framework Vulnerability`,
                summary: desc.slice(0, 340),
                entity: 'AI/ML Infrastructure',
                authorOrGroup: 'NIST NVD',
                sector: 'tech_ai',
                aiRelated: true,
                spotlights: ['shadow_ai', ...detectSpotlights(desc)],
                url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve.id)}`,
              });
            }

    return {
              intelItems,
              total,
              health: {
                provider: 'NVD_CVE',
                label: 'NIST NVD AI/LLM CVEs',
                category: 'gov_regulatory',
                endpoint: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
                status: 'live',
                recordCount: total,
                fetchedAt,
                latencyMs: Date.now() - started,
              },
            };
          } catch (err) {
            return {
              intelItems: [],
              total: 0,
              health: {
                provider: 'NVD_CVE',
                label: 'NIST NVD AI/LLM CVEs',
                category: 'gov_regulatory',
                endpoint: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
                status: 'degraded',
                recordCount: 0,
                fetchedAt: null,
                latencyMs: Date.now() - started,
                note: err instanceof Error ? err.message : 'Fetch error',
              },
            };
          }
        }

        export async function fetchGithubSupplyChainAdvisories(): Promise<{
          intelItems: LiveIntelItem[];
          health: SourceHealth;
        }> {
          const started = Date.now();
          const fetchedAt = new Date().toISOString();

          try {
            const res = await fetchWithTimeout(
              GITHUB_ADVISORIES_ENDPOINT,
              {
                headers: {
                  'User-Agent': 'ChronicleBreachObservatory/2.0',
                  Accept: 'application/vnd.github+json',
                },
              },
              9000,
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const list = (await res.json()) as GithubAdvisoryRaw[];
            if (!Array.isArray(list)) throw new Error('Invalid GHSA response');

            const intelItems: LiveIntelItem[] = [];
            for (const adv of list.slice(0, 16)) {
              if (!adv.ghsa_id) continue;
              const parsed = parseIsoDate(adv.published_at);
              const pkg = adv.vulnerabilities?.[0]?.package;
              const pkgLabel = pkg?.name ? `${pkg.ecosystem ?? 'pkg'}/${pkg.name}` : adv.ghsa_id;
              const fullText = `${pkgLabel} ${adv.summary ?? ''} ${adv.description ?? ''} supply chain`;

              intelItems.push({
                id: `ghsa-${adv.ghsa_id}`,
                provider: 'GitHub_Advisory',
                channel: 'gov_supply_chain',
                evidenceTier: 'tier_1_confirmed',
                date: parsed?.date ?? fetchedAt.slice(0, 10),
                publishedAt: adv.published_at ?? fetchedAt,
                title: `${pkgLabel}: ${adv.summary || 'Malicious Supply-Chain Package'}`,
                summary: (adv.description || adv.summary || '').slice(0, 320),
                entity: pkgLabel,
                authorOrGroup: `GHSA · ${(adv.severity || 'HIGH').toUpperCase()}`,
                sector: classifySector(fullText),
                aiRelated: /\b(ai|llm|openai|langchain|mcp|huggingface|claude)\b/i.test(fullText),
                spotlights: Array.from(new Set(['supply_chain' as const, ...detectSpotlights(fullText)])),
                url: adv.html_url || `https://github.com/advisories/${adv.ghsa_id}`,
              });
            }

            return {
              intelItems,
              health: {
                provider: 'GitHub_Advisory',
                label: 'GitHub Malware & Supply-Chain',
                category: 'gov_regulatory',
                endpoint: GITHUB_ADVISORIES_ENDPOINT,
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
                provider: 'GitHub_Advisory',
                label: 'GitHub Malware & Supply-Chain',
                category: 'gov_regulatory',
                endpoint: GITHUB_ADVISORIES_ENDPOINT,
                status: 'degraded',
                recordCount: 0,
                fetchedAt: null,
                latencyMs: Date.now() - started,
                note: err instanceof Error ? err.message : 'Fetch error',
              },
            };
          }
        }
