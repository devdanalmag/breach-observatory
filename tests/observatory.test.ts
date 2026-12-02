import { describe, expect, it } from 'vitest';
import { mergeAndDeduplicateBreaches } from '../server/aggregator.js';
import {
  classifyAiAttribution,
  classifySector,
  detectSpotlights,
  extractXHandle,
} from '../server/classifier.js';
import { CANONICAL_SPINE_2000_2026 } from '../server/data/canonicalSpine2000To2026.js';
import { parseRssOrAtomXml } from '../server/sources/mediaRssFeeds.js';
import { applyFilters, buildTimelineBuckets, type FilterState } from '../src/utils/analytics.js';
import type { NormalizedBreach } from '../shared/types.js';

  describe('Chronicle Observatory v2 Core Logic', () => {
    it('covers every single year from 2000 through 2026 in the archival spine', () => {
      const years = new Set(CANONICAL_SPINE_2000_2026.map((b) => b.year));
      for (let y = 2000; y <= 2026; y++) {
        expect(years.has(y), `Expected year ${y} to be covered`).toBe(true);
      }
    });

      it('covers all 8 core industries including mobile_hardware, crypto, banking, and schools', () => {
        const sectors = new Set(CANONICAL_SPINE_2000_2026.map((b) => b.sector));
        expect(sectors.has('crypto_web3')).toBe(true);
        expect(sectors.has('mobile_hardware')).toBe(true);
        expect(sectors.has('banking_finance')).toBe(true);
        expect(sectors.has('schools_education')).toBe(true);
        expect(sectors.has('healthcare')).toBe(true);
        expect(sectors.has('tech_ai')).toBe(true);
        expect(sectors.has('corporate_retail')).toBe(true);
        expect(sectors.has('government_infra')).toBe(true);
      });

        it('includes dedicated hardware wallet and iPhone/iOS compromises with spotlight tags', () => {
          const hwWallets = CANONICAL_SPINE_2000_2026.filter((b) =>
            b.spotlights.includes('hardware_wallet'),
          );
          const iphoneMobile = CANONICAL_SPINE_2000_2026.filter((b) =>
            b.spotlights.includes('iphone_mobile'),
          );
          expect(hwWallets.length).toBeGreaterThanOrEqual(6);
          expect(iphoneMobile.length).toBeGreaterThanOrEqual(6);
        });

        it('extracts X/Twitter researcher handles and detects hardware/mobile spotlights', () => {
          expect(extractXHandle('https://x.com/zachxbt/status/1893019283')).toBe('@zachxbt');
          expect(extractXHandle('https://twitter.com/PeckShieldAlert/status/123')).toBe('@PeckShieldAlert');
          const spots = detectSpotlights('Trezor Safe 5 hardware implant compromise', [
            'https://x.com/SlowMist_Team/status/999',
          ]);
          expect(spots).toContain('hardware_wallet');
          expect(spots).toContain('x_researcher');
          expect(classifySector('Operation Triangulation iPhone iOS zero-click')).toBe('mobile_hardware');
        });

        it('parses RSS and Atom XML feeds cleanly', () => {
          const xml = `
      <rss version="2.0"><channel>
        <item>
          <title><![CDATA[Critical iOS Zero-Day Patched]]></title>
          <link>https://www.bleepingcomputer.com/news/apple-ios/</link>
          <pubDate>Mon, 01 Dec 2026 02:00:00 GMT</pubDate>
          <description>Apple patched an actively exploited iPhone flaw.</description>
        </item>
      </channel></rss>
    `;
          const parsed = parseRssOrAtomXml(xml);
          expect(parsed).toHaveLength(1);
          expect(parsed[0].title).toBe('Critical iOS Zero-Day Patched');
          expect(parsed[0].link).toBe('https://www.bleepingcomputer.com/news/apple-ios/');
        });

        it('separates Pre-AI, AI-Caused Offensive, and AI-System Exposure accurately', () => {
          expect(classifyAiAttribution('2017-09-07', 'Equifax Apache Struts breach').attribution).toBe('pre_ai');
          expect(
            classifyAiAttribution('2026-03-18', 'DarkSword LLM-assisted iOS exploit kit').attribution,
          ).toBe('ai_caused_attack');
          expect(
            classifyAiAttribution('2025-01-29', 'DeepSeek exposed ClickHouse AI database leak').attribution,
          ).toBe('ai_system_exposure');
        });

          it('deduplicates overlapping sources and upgrades evidenceTier to highest confirmed tier', () => {
            const a: NormalizedBreach = {
              id: 'rwl-acme',
              title: 'Acme Claim',
              entity: 'Acme Corp',
              date: '2025-04-10',
              yearMonth: '2025-04',
              year: 2025,
              month: 4,
              sector: 'corporate_retail',
              aiAttribution: 'post_ai_traditional',
              attackVector: 'Ransomware & Double Extortion',
              evidenceTier: 'tier_3_osint_claim',
              spotlights: ['darkweb_extortion'],
              financialLossUsd: null,
              recordsExposed: null,
              dataClasses: ['Claim'],
              summary: 'Short claim',
              sources: [{ provider: 'Ransomware.live', url: 'https://ransomware.live', fetchedAt: '2026-01-01T00:00:00Z' }],
              verified: false,
            };
            const b: NormalizedBreach = {
              ...a,
              id: 'sec-acme',
              evidenceTier: 'tier_1_confirmed',
              financialLossUsd: 45000000,
              sources: [{ provider: 'SEC_8K', url: 'https://sec.gov/filing', fetchedAt: '2026-01-01T00:00:00Z' }],
              verified: true,
            };

            const merged = mergeAndDeduplicateBreaches([[a], [b]]);
            expect(merged).toHaveLength(1);
            expect(merged[0].evidenceTier).toBe('tier_1_confirmed');
            expect(merged[0].financialLossUsd).toBe(45000000);
            expect(merged[0].sources).toHaveLength(2);
          });

            it('generates 324 continuous monthly buckets and supports spotlight filtering', () => {
              const buckets = buildTimelineBuckets(CANONICAL_SPINE_2000_2026, 'monthly', 'loss', 2000, 2026);
              expect(buckets).toHaveLength(324);

              const base: FilterState = {
                era: 'all',
                startYear: 2000,
                endYear: 2026,
                sectors: [],
                attributions: [],
                evidenceTiers: [],
                spotlight: 'hardware_wallet',
                selectedMonth: null,
                search: '',
                metric: 'loss',
              };
              const walletFiltered = applyFilters(CANONICAL_SPINE_2000_2026, base);
              expect(walletFiltered.length).toBeGreaterThanOrEqual(6);
            });
          });
