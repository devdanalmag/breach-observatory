import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  ATTRIBUTION_META,
  GENAI_INFLECTION_YM,
  SECTOR_META,
  type NormalizedBreach,
} from '../../../shared/types.js';
import {
  ALL_SECTORS,
  buildTimelineBuckets,
  type MetricKey,
} from '../../utils/analytics.js';
import { formatInt, formatRecordsCompact, formatUsdCompact } from '../../utils/format.js';
import { EChartBox, getChartTheme } from './EChartBox.js';

interface MacroHorizonChartProps {
  breaches: NormalizedBreach[];
  metric: MetricKey;
  startYear: number;
  endYear: number;
  resolvedScheme: 'light' | 'dark';
  onSelectMonth: (ym: string) => void;
}

export function MacroHorizonChart({
  breaches,
  metric,
  startYear,
  endYear,
  resolvedScheme,
  onSelectMonth,
}: MacroHorizonChartProps) {
  const [granularity, setGranularity] = useState<'monthly' | 'annual'>('monthly');
  const [stackBy, setStackBy] = useState<'attribution' | 'sector'>('attribution');

  const buckets = useMemo(
    () => buildTimelineBuckets(breaches, granularity, metric, startYear, endYear),
    [breaches, granularity, metric, startYear, endYear],
  );

  const option: EChartsOption = useMemo(() => {
    const theme = getChartTheme(resolvedScheme);
    const categories = buckets.map((b) => b.key);
    const inflectionKey = granularity === 'monthly' ? GENAI_INFLECTION_YM : '2022';
    const hasInflection = categories.includes(inflectionKey);

    const formatVal = (v: number) => {
      if (metric === 'loss') return formatUsdCompact(v);
      if (metric === 'records') return formatRecordsCompact(v);
      return formatInt(v);
    };

    const markLine = hasInflection
      ? {
          symbol: ['none', 'none'],
          silent: true,
          lineStyle: {
            color: theme.inflectionLine,
            width: 1.5,
            type: 'dashed' as const,
          },
          label: {
            formatter: 'NOV 2022 · GENAI INFLECTION',
            color: theme.inflectionLine,
            fontFamily: 'IBM Plex Mono, monospace',
            fontSize: 10,
            fontWeight: 600,
            position: 'insideEndTop' as const,
          },
          data: [{ xAxis: inflectionKey }],
        }
      : undefined;

    const series: EChartsOption['series'] =
      stackBy === 'attribution'
        ? [
            {
              name: ATTRIBUTION_META.pre_ai.shortLabel,
              type: 'bar',
              stack: 'total',
              barMaxWidth: granularity === 'monthly' ? 8 : 26,
              itemStyle: { color: theme.preAi },
              data: buckets.map((b) => b.pre_ai),
              markLine,
            },
            {
              name: ATTRIBUTION_META.post_ai_traditional.shortLabel,
              type: 'bar',
              stack: 'total',
              barMaxWidth: granularity === 'monthly' ? 8 : 26,
              itemStyle: { color: theme.postTrad },
              data: buckets.map((b) => b.post_ai_traditional),
            },
            {
              name: ATTRIBUTION_META.ai_system_exposure.shortLabel,
              type: 'bar',
              stack: 'total',
              barMaxWidth: granularity === 'monthly' ? 8 : 26,
              itemStyle: { color: theme.aiSystem },
              data: buckets.map((b) => b.ai_system_exposure),
            },
            {
              name: ATTRIBUTION_META.ai_caused_attack.shortLabel,
              type: 'bar',
              stack: 'total',
              barMaxWidth: granularity === 'monthly' ? 8 : 26,
              itemStyle: { color: theme.aiCaused },
              data: buckets.map((b) => b.ai_caused_attack),
            },
          ]
        : ALL_SECTORS.map((sector, idx) => {
            const meta = SECTOR_META[sector];
            return {
              name: meta.shortLabel,
              type: 'bar' as const,
              stack: 'total',
              barMaxWidth: granularity === 'monthly' ? 8 : 26,
              itemStyle: {
                color: resolvedScheme === 'dark' ? meta.colorDark : meta.colorLight,
              },
              data: buckets.map((b) => b.bySector[sector]),
              markLine: idx === 0 ? markLine : undefined,
            };
          });

    return {
      animationDuration: 320,
      grid: { top: 44, left: 68, right: 20, bottom: 72 },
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
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [];
          if (!items.length) return '';
          const idx = items[0].dataIndex as number;
          const bucket = buckets[idx];
          if (!bucket) return '';
          const lines = items
            .filter((p) => Number(p.value) > 0)
            .map(
              (p) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><strong>${formatVal(Number(p.value))}</strong></div>`,
            );
          return `
            <div style="min-width:210px">
              <div style="font-weight:700;margin-bottom:4px;border-bottom:1px solid ${theme.gridLine};padding-bottom:3px;">
                ${bucket.key} · ${bucket.count} incident${bucket.count === 1 ? '' : 's'}
              </div>
              ${lines.length ? lines.join('') : '<div style="opacity:.7">No recorded value for active metric</div>'}
              <div style="margin-top:5px;padding-top:4px;border-top:1px solid ${theme.gridLine};font-size:10px;opacity:.85;">
                USD Loss: ${formatUsdCompact(bucket.lossUsd)} · Records: ${formatRecordsCompact(bucket.records)}
              </div>
            </div>
          `;
        },
      },
      legend: {
        top: 2,
        left: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10.5,
        },
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLine: { lineStyle: { color: theme.axisLine } },
        axisLabel: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10,
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: theme.gridLine, type: 'dashed' } },
        axisLabel: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10,
          formatter: (val: number) => formatVal(val),
        },
      },
      dataZoom: [
        {
          type: 'inside',
          start: 0,
          end: 100,
        },
        {
          type: 'slider',
          height: 22,
          bottom: 12,
          borderColor: theme.axisLine,
          textStyle: {
            color: theme.subtext,
            fontFamily: 'IBM Plex Mono, monospace',
            fontSize: 10,
          },
        },
      ],
      series,
    };
  }, [buckets, granularity, metric, resolvedScheme, stackBy]);

  return (
    <section className="panel" aria-labelledby="horizon-title">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">01 · MACRO CHRONOLOGY (2000–2026)</span>
          <h2 id="horizon-title" className="panel-title">
            Pre-AI Baseline vs. AI-Era Security Breach Trajectory
          </h2>
          <p className="panel-subtitle">
            Every month and year from {startYear} through {endYear}. Click any monthly bar to isolate that month in the forensic ledger.
          </p>
        </div>

        <div className="filter-controls-inline">
          <div className="segmented-group" role="group" aria-label="Time granularity">
            <button
              type="button"
              className="segmented-btn mono"
              aria-pressed={granularity === 'monthly'}
              onClick={() => setGranularity('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              className="segmented-btn mono"
              aria-pressed={granularity === 'annual'}
              onClick={() => setGranularity('annual')}
            >
              Annual
            </button>
          </div>

          <div className="segmented-group" role="group" aria-label="Stack grouping">
            <button
              type="button"
              className="segmented-btn mono"
              aria-pressed={stackBy === 'attribution'}
              onClick={() => setStackBy('attribution')}
            >
              By AI Cause
            </button>
            <button
              type="button"
              className="segmented-btn mono"
              aria-pressed={stackBy === 'sector'}
              onClick={() => setStackBy('sector')}
            >
              By Sector
            </button>
          </div>
        </div>
      </div>

      <EChartBox
        option={option}
        height={390}
        ariaLabel="Macro chronology stacked bar chart of security breaches from 2000 to 2026"
        onItemClick={(params) => {
          const p = params as { name?: string };
          if (granularity === 'monthly' && p?.name && /^\d{4}-\d{2}$/.test(p.name)) {
            onSelectMonth(p.name);
          }
        }}
      />
    </section>
  );
}
