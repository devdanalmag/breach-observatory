import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  ATTRIBUTION_META,
  SECTOR_META,
  type IndustrySector,
  type NormalizedBreach,
} from '../../../shared/types.js';
import { buildSectorScorecards, getMetricValue, type MetricKey } from '../../utils/analytics.js';
import { formatInt, formatRecordsCompact, formatUsdCompact } from '../../utils/format.js';
import { EChartBox, getChartTheme } from './EChartBox.js';

interface SectorIntelligenceGridProps {
  breaches: NormalizedBreach[];
  metric: MetricKey;
  activeSectors: IndustrySector[];
  resolvedScheme: 'light' | 'dark';
  onToggleSector: (sector: IndustrySector) => void;
}

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1);
  const w = 132;
  const h = 26;
  const step = w / Math.max(values.length - 1, 1);
  const points = values
    .map((v, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - 2 - (Math.log1p(v) / Math.log1p(max)) * (h - 4)).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible' }}
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function SectorIntelligenceGrid({
  breaches,
  metric,
  activeSectors,
  resolvedScheme,
  onToggleSector,
}: SectorIntelligenceGridProps) {
  const [viewMode, setViewMode] = useState<'treemap' | 'sankey'>('treemap');

  const scorecards = useMemo(
    () => buildSectorScorecards(breaches, metric),
    [breaches, metric],
  );

  const chartOption: EChartsOption = useMemo(() => {
    const theme = getChartTheme(resolvedScheme);

    const formatVal = (v: number) => {
      if (metric === 'loss') return formatUsdCompact(v);
      if (metric === 'records') return formatRecordsCompact(v);
      return formatInt(v);
    };

    if (viewMode === 'treemap') {
      const data = scorecards
        .map((c) => {
          const meta = SECTOR_META[c.sector];
          const val =
            metric === 'loss'
              ? c.totalLossUsd
              : metric === 'records'
                ? c.totalRecords
                : c.count;
          return {
            name: meta.label,
            sectorKey: c.sector,
            value: Math.max(val, 0),
            count: c.count,
            aiCount: c.aiCount,
            itemStyle: {
              color: resolvedScheme === 'dark' ? meta.colorDark : meta.colorLight,
              borderColor: resolvedScheme === 'dark' ? '#0b0d10' : '#ffffff',
              borderWidth: 2,
            },
          };
        })
        .filter((d) => d.value > 0);

      return {
        animationDuration: 300,
        tooltip: {
          backgroundColor: theme.tooltipBg,
          borderColor: theme.tooltipBorder,
          borderWidth: 1,
          textStyle: {
            color: theme.text,
            fontFamily: 'IBM Plex Mono, monospace',
            fontSize: 11,
          },
          formatter: (info: unknown) => {
            const d = (info as { data?: { name: string; value: number; count: number; aiCount: number } })?.data;
            if (!d) return '';
            return `<strong>${d.name}</strong><br/>Metric: ${formatVal(d.value)}<br/>Incidents: ${formatInt(d.count)}<br/>AI-Attributed: ${formatInt(d.aiCount)}`;
          },
        },
        series: [
          {
            type: 'treemap',
            roam: false,
            nodeClick: false,
            breadcrumb: { show: false },
            top: 4,
            left: 4,
            right: 4,
            bottom: 4,
            label: {
              show: true,
              fontFamily: 'IBM Plex Mono, monospace',
              fontSize: 11,
              color: '#ffffff',
              formatter: (params: unknown) => {
                const p = params as { name: string; value: number };
                return `${p.name}\n${formatVal(Number(p.value))}`;
              },
            },
            data,
          },
        ],
      };
    }

    // Sankey: Industry Sector -> AI Attribution
    const nodeNames = new Set<string>();
    const linkMap = new Map<string, number>();

    for (const b of breaches) {
      const sLabel = SECTOR_META[b.sector].shortLabel;
      const aLabel = ATTRIBUTION_META[b.aiAttribution].shortLabel;
      const val = getMetricValue(b, metric);
      if (val <= 0) continue;
      nodeNames.add(sLabel);
      nodeNames.add(aLabel);
      const key = `${sLabel}::${aLabel}`;
      linkMap.set(key, (linkMap.get(key) ?? 0) + val);
    }

    const links = Array.from(linkMap.entries()).map(([k, value]) => {
      const [source, target] = k.split('::');
      return { source, target, value };
    });

    return {
      animationDuration: 300,
      tooltip: {
        trigger: 'item',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        textStyle: {
          color: theme.text,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 11,
        },
        formatter: (params: unknown) => {
          const p = params as { data?: { source?: string; target?: string; value?: number }; name?: string };
          if (p.data?.source && p.data?.target) {
            return `${p.data.source} → ${p.data.target}<br/><strong>${formatVal(p.data.value ?? 0)}</strong>`;
          }
          return p.name ?? '';
        },
      },
      series: [
        {
          type: 'sankey',
          left: 8,
          right: 120,
          top: 12,
          bottom: 12,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'gradient', curveness: 0.48, opacity: 0.38 },
          label: {
            color: theme.text,
            fontFamily: 'IBM Plex Mono, monospace',
            fontSize: 10.5,
          },
          data: Array.from(nodeNames).map((name) => ({ name })),
          links,
        },
      ],
    };
  }, [breaches, metric, resolvedScheme, scorecards, viewMode]);

  return (
    <section className="panel" aria-labelledby="sector-intel-title">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">04 · ALL-INDUSTRY SECTOR BREAKDOWN</span>
          <h2 id="sector-intel-title" className="panel-title">
            Crypto, Banking, Schools, Healthcare, Tech &amp; Government
          </h2>
          <p className="panel-subtitle">
            Proportional exposure by sector with 27-year trend sparklines. Click any industry card to filter the observatory.
          </p>
        </div>

        <div className="segmented-group" role="group" aria-label="Sector chart mode">
          <button
            type="button"
            className="segmented-btn mono"
            aria-pressed={viewMode === 'treemap'}
            onClick={() => setViewMode('treemap')}
          >
            Treemap
          </button>
          <button
            type="button"
            className="segmented-btn mono"
            aria-pressed={viewMode === 'sankey'}
            onClick={() => setViewMode('sankey')}
          >
            Sector → AI Flow
          </button>
        </div>
      </div>

      <EChartBox
        option={chartOption}
        height={285}
        ariaLabel="Industry sector treemap and AI attribution flow diagram"
        onItemClick={(params) => {
          const d = (params as { data?: { sectorKey?: IndustrySector } })?.data;
          if (d?.sectorKey) onToggleSector(d.sectorKey);
        }}
      />

      <div className="sector-cards">
        {scorecards.map((card) => {
          const meta = SECTOR_META[card.sector];
          const color = resolvedScheme === 'dark' ? meta.colorDark : meta.colorLight;
          const isActive = activeSectors.includes(card.sector);

          return (
            <button
              key={card.sector}
              type="button"
              className={`sector-card ${isActive ? 'active' : ''}`}
              aria-pressed={isActive}
              onClick={() => onToggleSector(card.sector)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.84rem' }}>
                  <span className="sector-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                  {meta.label}
                </span>
                <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                  {formatInt(card.count)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '0.5rem' }}>
                <div className="mono" style={{ fontSize: '0.74rem', lineHeight: 1.45 }}>
                  <div>
                    <strong>{formatUsdCompact(card.totalLossUsd)}</strong>{' '}
                    <span style={{ color: 'var(--ink-muted)' }}>loss</span>
                  </div>
                  <div>
                    <span>{formatRecordsCompact(card.totalRecords)}</span>{' '}
                    <span style={{ color: 'var(--ink-muted)' }}>records</span>
                  </div>
                  <div style={{ color: card.aiCount > 0 ? 'var(--attr-ai-caused)' : 'var(--ink-muted)' }}>
                    AI: {formatInt(card.aiCount)} ({card.aiSharePct.toFixed(1)}%)
                  </div>
                </div>
                <MiniSparkline values={card.sparklineYears} color={color} />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
