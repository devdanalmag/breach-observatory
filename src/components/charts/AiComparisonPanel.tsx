import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import type { NormalizedBreach } from '../../../shared/types.js';
import { buildEraComparison } from '../../utils/analytics.js';
import { formatInt, formatUsdCompact } from '../../utils/format.js';
import { EChartBox, getChartTheme } from './EChartBox.js';

interface AiComparisonPanelProps {
  breaches: NormalizedBreach[];
  resolvedScheme: 'light' | 'dark';
}

export function AiComparisonPanel({ breaches, resolvedScheme }: AiComparisonPanelProps) {
  const stats = useMemo(() => buildEraComparison(breaches), [breaches]);

  const velocityRatio =
    stats.preAiMonthlyAvg > 0 ? stats.postAiMonthlyAvg / stats.preAiMonthlyAvg : 0;

  const option: EChartsOption = useMemo(() => {
    const theme = getChartTheme(resolvedScheme);
    const vectors = [...stats.vectorShift].reverse();

    return {
      animationDuration: 300,
      grid: { top: 34, left: 190, right: 24, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        textStyle: {
          color: theme.text,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 11,
        },
        valueFormatter: (v) => `${Number(v).toFixed(1)}%`,
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10.5,
        },
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: theme.gridLine, type: 'dashed' } },
        axisLabel: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10,
          formatter: '{value}%',
        },
      },
      yAxis: {
        type: 'category',
        data: vectors.map((v) => v.vector),
        axisLine: { lineStyle: { color: theme.axisLine } },
        axisLabel: {
          color: theme.text,
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 11,
          width: 178,
          overflow: 'truncate',
        },
      },
      series: [
        {
          name: 'Pre-AI Share (2000–Oct 2022)',
          type: 'bar',
          barMaxWidth: 11,
          itemStyle: { color: theme.preAi },
          data: vectors.map((v) => Number(v.preAiSharePct.toFixed(1))),
        },
        {
          name: 'AI-Era Share (Nov 2022–2026)',
          type: 'bar',
          barMaxWidth: 11,
          itemStyle: { color: theme.aiCaused },
          data: vectors.map((v) => Number(v.aiEraSharePct.toFixed(1))),
        },
      ],
    };
  }, [resolvedScheme, stats.vectorShift]);

  return (
    <section className="panel" aria-labelledby="ai-compare-title">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">02 · STRUCTURAL SHIFT ANALYSIS</span>
          <h2 id="ai-compare-title" className="panel-title">
            Before AI vs. Because of / Due to AI
          </h2>
          <p className="panel-subtitle">
            Comparing 274 pre-GenAI months against 50 post-Nov 2022 months across velocity, financial impact, and attack vectors.
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '0.6rem',
        }}
      >
        <div
          style={{
            border: '1px solid var(--rule)',
            padding: '0.65rem 0.75rem',
            background: 'var(--bg-panel-subtle)',
          }}
        >
          <div className="kpi-label">Pre-AI Velocity</div>
          <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
            {stats.preAiMonthlyAvg.toFixed(1)}/mo
          </div>
          <div className="kpi-sub mono">{formatUsdCompact(stats.preAiLossUsd)} total</div>
        </div>

        <div
          style={{
            border: '1px solid var(--rule)',
            padding: '0.65rem 0.75rem',
            background: 'var(--bg-panel-subtle)',
          }}
        >
          <div className="kpi-label">AI-Era Velocity</div>
          <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--attr-ai-caused)' }}>
            {stats.postAiMonthlyAvg.toFixed(1)}/mo
          </div>
          <div className="kpi-sub mono">
            {velocityRatio > 0 ? `${velocityRatio.toFixed(1)}x vs Pre-AI` : '—'}
          </div>
        </div>

        <div
          style={{
            border: '1px solid var(--rule)',
            padding: '0.65rem 0.75rem',
            background: 'var(--bg-panel-subtle)',
          }}
        >
          <div className="kpi-label">AI-Attributed Impact</div>
          <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--attr-ai-system)' }}>
            {formatUsdCompact(stats.aiAttributedLossUsd)}
          </div>
          <div className="kpi-sub mono">
            {formatInt(stats.aiCausedCount)} caused · {formatInt(stats.aiSystemCount)} AI sys
          </div>
        </div>
      </div>

      <EChartBox
        option={option}
        height={295}
        ariaLabel="Attack vector share comparison between Pre-AI era and AI era"
      />
    </section>
  );
}
