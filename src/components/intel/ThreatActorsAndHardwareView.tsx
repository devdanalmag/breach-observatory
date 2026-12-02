import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import {
  ATTRIBUTION_META,
  EVIDENCE_META,
  SPOTLIGHT_META,
  type CountryExposureStat,
  type NormalizedBreach,
  type RansomwareFamilyStat,
} from '../../../shared/types.js';
import { formatInt, formatRecordsCompact, formatUsdCompact } from '../../utils/format.js';
import { EChartBox, getChartTheme } from '../charts/EChartBox.js';

interface ThreatActorsAndHardwareViewProps {
  breaches: NormalizedBreach[];
  ransomwareStats: RansomwareFamilyStat[];
  countryStats: CountryExposureStat[];
  resolvedScheme: 'light' | 'dark';
  onSelectBreach: (breach: NormalizedBreach) => void;
  onFilterActor: (actorName: string) => void;
}

export function ThreatActorsAndHardwareView({
  breaches,
  ransomwareStats,
  countryStats,
  resolvedScheme,
  onSelectBreach,
  onFilterActor,
}: ThreatActorsAndHardwareViewProps) {
  // 1. Hardware Wallet & iPhone / iOS Compromises Showcase
  const hardwareAndMobileBreaches = useMemo(
    () =>
      breaches
        .filter(
          (b) =>
            b.sector === 'mobile_hardware' ||
            b.spotlights.includes('hardware_wallet') ||
            b.spotlights.includes('iphone_mobile'),
        )
        .slice(0, 30),
    [breaches],
  );

  // 2. Top Threat Actors Leaderboard
  const topActors = useMemo(() => {
    const map = new Map<
      string,
      { actor: string; count: number; lossUsd: number; records: number; aiCount: number }
    >();
    for (const b of breaches) {
      if (!b.threatActor) continue;
      const cur = map.get(b.threatActor) ?? {
        actor: b.threatActor,
        count: 0,
        lossUsd: 0,
        records: 0,
        aiCount: 0,
      };
      cur.count += 1;
      cur.lossUsd += b.financialLossUsd ?? 0;
      cur.records += b.recordsExposed ?? 0;
      if (b.aiAttribution === 'ai_caused_attack' || b.aiAttribution === 'ai_system_exposure') {
        cur.aiCount += 1;
      }
      map.set(b.threatActor, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.lossUsd - a.lossUsd || b.count - a.count)
      .slice(0, 12);
  }, [breaches]);

  // 3. On-Chain BTC Ransomware Chart Option
  const ransomChartOption: EChartsOption = useMemo(() => {
    const theme = getChartTheme(resolvedScheme);
    const top = [...ransomwareStats].slice(0, 12).reverse();
    const usePaid = top.some((t) => t.totalPaidUsd > 0);

    return {
      animationDuration: 300,
      grid: { top: 24, left: 130, right: 26, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: theme.text, fontFamily: 'IBM Plex Mono, monospace', fontSize: 11 },
        formatter: (params: unknown) => {
          const item = (Array.isArray(params) ? params[0] : params) as { dataIndex?: number };
          const row = top[item.dataIndex ?? 0];
          if (!row) return '';
          return `<strong>${row.family}</strong><br/>On-Chain Paid: <strong>${formatUsdCompact(row.totalPaidUsd)}</strong> (${formatInt(row.paymentCount)} BTC txs)<br/>Recent Leak Claims: ${formatInt(row.activeClaimsCount)}`;
        },
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: theme.gridLine, type: 'dashed' } },
        axisLabel: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10,
          formatter: (v: number) => (usePaid ? formatUsdCompact(v) : formatInt(v)),
        },
      },
      yAxis: {
        type: 'category',
        data: top.map((r) => r.family),
        axisLine: { lineStyle: { color: theme.axisLine } },
        axisLabel: {
          color: theme.text,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10.5,
        },
      },
      series: [
        {
          name: usePaid ? 'Verified On-Chain BTC Paid ($)' : 'Active Dark-Web Leak Claims',
          type: 'bar',
          barMaxWidth: 14,
          itemStyle: { color: theme.aiCaused },
          data: top.map((r) => (usePaid ? r.totalPaidUsd : r.activeClaimsCount)),
        },
      ],
    };
  }, [ransomwareStats, resolvedScheme]);

  // 4. Country Jurisdiction Exposure Chart
  const countryChartOption: EChartsOption = useMemo(() => {
    const theme = getChartTheme(resolvedScheme);
    const top = [...countryStats].slice(0, 12).reverse();

    return {
      animationDuration: 300,
      grid: { top: 24, left: 60, right: 26, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: theme.text, fontFamily: 'IBM Plex Mono, monospace', fontSize: 11 },
        formatter: (params: unknown) => {
          const item = (Array.isArray(params) ? params[0] : params) as { dataIndex?: number };
          const row = top[item.dataIndex ?? 0];
          if (!row) return '';
          return `<strong>Jurisdiction: ${row.country}</strong><br/>Cataloged Breaches: ${formatInt(row.incidentCount)}<br/>Dark-Web Extortion Victims: ${formatInt(row.darkwebCount)}<br/>Documented Loss: ${formatUsdCompact(row.totalLossUsd)}`;
        },
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: theme.gridLine, type: 'dashed' } },
        axisLabel: { color: theme.subtext, fontFamily: 'IBM Plex Mono, monospace', fontSize: 10 },
      },
      yAxis: {
        type: 'category',
        data: top.map((c) => c.country),
        axisLine: { lineStyle: { color: theme.axisLine } },
        axisLabel: { color: theme.text, fontFamily: 'IBM Plex Mono, monospace', fontSize: 10.5 },
      },
      series: [
        {
          name: 'Incidents',
          type: 'bar',
          barMaxWidth: 14,
          itemStyle: { color: theme.preAi },
          data: top.map((c) => c.incidentCount),
        },
      ],
    };
  }, [countryStats, resolvedScheme]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Hardware Wallet & iPhone / Mobile Zero-Day Matrix */}
      <section className="panel" aria-labelledby="hw-mobile-title">
        <div className="panel-header">
          <div className="panel-title-group">
            <span className="panel-kicker">
              HARDWARE WALLETS, IPHONE ZERO-DAYS &amp; SUPPLY-CHAIN IMPLANTS ({formatInt(hardwareAndMobileBreaches.length)})
            </span>
            <h2 id="hw-mobile-title" className="panel-title">
              Hardware Wallet Compromises &amp; iOS / Mobile Exploit Chains
            </h2>
            <p className="panel-subtitle">
              Covers physical supply-chain implants (Trezor Safe 5 cellular PCB), npm/UI blind-signing hijacks (Ledger Connect Kit, Bybit Safe{'{Wallet}'}), nonce seed leaks (DarkSkippy), ML-OCR App Store seed stealers (SparkCat), AI FaceID trojans (GoldPickaxe), and zero-click iPhone exploit chains (Operation Triangulation, Pegasus BLASTPASS, LLM-assisted DarkSword, and live CISA KEV iOS zero-days).
            </p>
          </div>
        </div>

        <div className="intel-desk-grid">
          {hardwareAndMobileBreaches.map((b) => {
            const attr = ATTRIBUTION_META[b.aiAttribution];
            const tier = EVIDENCE_META[b.evidenceTier];
            const xHandle = b.sources.find((s) => s.handle)?.handle;

            return (
              <article
                key={b.id}
                className="intel-card"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectBreach(b)}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                      {b.date} · {b.entity}
                    </span>
                    <span className={`tier-badge ${tier.badgeClass}`}>{tier.shortLabel}</span>
                  </div>

                  <div style={{ fontWeight: 600, fontSize: '0.9rem', lineHeight: 1.3 }}>
                    {b.title}
                  </div>

                  <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                    {b.summary.slice(0, 220)}{b.summary.length > 220 ? '…' : ''}
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem', paddingTop: '0.45rem', borderTop: '1px solid var(--rule)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
                    <span className={`attr-badge ${b.aiAttribution}`} style={{ fontSize: '0.62rem' }}>
                      {attr.shortLabel}
                    </span>
                    {b.spotlights.slice(0, 2).map((sp) => (
                      <span key={sp} className="source-tag">
                        {SPOTLIGHT_META[sp].label}
                      </span>
                    ))}
                    {xHandle && (
                      <span className="source-tag" style={{ fontWeight: 600 }}>
                        X: {xHandle}
                      </span>
                    )}
                  </div>
                  <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 600 }}>
                    {b.financialLossUsd
                      ? formatUsdCompact(b.financialLossUsd)
                      : b.recordsExposed
                        ? `${formatRecordsCompact(b.recordsExposed)} rec`
                        : '0-Day'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Dark-Web On-Chain Ransomware + Country Exposure */}
      <div className="grid-2col-equal">
        <section className="panel" aria-labelledby="ransomwhere-title">
          <div className="panel-header">
            <div className="panel-title-group">
              <span className="panel-kicker">VERIFIED DARK-WEB EXTORTION ECONOMICS</span>
              <h2 id="ransomwhere-title" className="panel-title">
                On-Chain Bitcoin Ransom Payments by Syndicate
              </h2>
              <p className="panel-subtitle">
                Blockchain-verified BTC extortion flows via Ransomwhere paired with active dark-web leak claims from Ransomware.live.
              </p>
            </div>
          </div>
          <EChartBox
            option={ransomChartOption}
            height={320}
            ariaLabel="Verified Bitcoin ransom payments by ransomware syndicate"
          />
        </section>

        <section className="panel" aria-labelledby="country-title">
          <div className="panel-header">
            <div className="panel-title-group">
              <span className="panel-kicker">GLOBAL JURISDICTION TELEMETRY</span>
              <h2 id="country-title" className="panel-title">
                Geographic Breach &amp; Extortion Distribution
              </h2>
              <p className="panel-subtitle">
                Most heavily targeted countries across public breach disclosures and dark-web extortion leak portals.
              </p>
            </div>
          </div>
          <EChartBox
            option={countryChartOption}
            height={320}
            ariaLabel="Geographic breach distribution by country"
          />
        </section>
      </div>

      {/* Threat Actor Leaderboard */}
      <section className="panel" aria-labelledby="actors-title">
        <div className="panel-header">
          <div className="panel-title-group">
            <span className="panel-kicker">THREAT ACTOR ATTRIBUTION</span>
            <h2 id="actors-title" className="panel-title">
              Attributed State APTs, Mercenary Spyware Vendors &amp; Extortion Syndicates
            </h2>
            <p className="panel-subtitle">
              Click any threat actor group to filter the forensic ledger to their attributed operations.
            </p>
          </div>
        </div>

        <div className="sector-cards">
          {topActors.map((actor) => (
            <button
              key={actor.actor}
              type="button"
              className="sector-card"
              onClick={() => onFilterActor(actor.actor)}
            >
              <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{actor.actor}</div>
              <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                <div>
                  Documented Loss: <strong>{formatUsdCompact(actor.lossUsd)}</strong>
                </div>
                <div>
                  Cataloged Operations: <strong>{formatInt(actor.count)}</strong>
                </div>
                <div>
                  Records Exposed: {formatRecordsCompact(actor.records)}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
