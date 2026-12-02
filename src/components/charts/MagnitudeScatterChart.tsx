import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  ATTRIBUTION_META,
  GENAI_INFLECTION_DATE,
  SECTOR_META,
  type AiAttribution,
  type NormalizedBreach,
} from '../../../shared/types.js';
import { formatRecordsCompact, formatUsdCompact } from '../../utils/format.js';
import { EChartBox, getChartTheme } from './EChartBox.js';

interface MagnitudeScatterChartProps {
  breaches: NormalizedBreach[];
  resolvedScheme: 'light' | 'dark';
  onSelectBreach: (breach: NormalizedBreach) => void;
}

const ATTRS: AiAttribution[] = [
  'pre_ai',
  'post_ai_traditional',
  'ai_system_exposure',
  'ai_caused_attack',
];

export function MagnitudeScatterChart({
  breaches,
  resolvedScheme,
  onSelectBreach,
}: MagnitudeScatterChartProps) {
  const [yAxisMode, setYAxisMode] = useState<'loss' | 'records'>('loss');

  const { option, breachById } = useMemo(() => {
    const theme = getChartTheme(resolvedScheme);
    const lookup = new Map<string, NormalizedBreach>();

    const series = ATTRS.map((attr) => {
      const meta = ATTRIBUTION_META[attr];
      const color = resolvedScheme === 'dark' ? meta.colorDark : meta.colorLight;

      const points = breaches
        .filter((b) => {
          if (b.aiAttribution !== attr) return false;
          const yVal = yAxisMode === 'loss' ? b.financialLossUsd : b.recordsExposed;
          return yVal !== null && yVal > 0;
        })
        .slice(0, 400)
        .map((b) => {
          lookup.set(b.id, b);
          const yVal = (yAxisMode === 'loss' ? b.financialLossUsd : b.recordsExposed) ?? 1;
          return {
            value: [b.date, yVal, b.id],
            name: b.title,
            sector: SECTOR_META[b.sector].shortLabel,
            vector: b.attackVector,
          };
        });

      return {
        name: meta.shortLabel,
        type: 'scatter' as const,
        symbolSize: (val: number[]) => {
          const y = Number(val[1]) || 1;
          return Math.max(7, Math.min(28, Math.log10(y + 10) * 2.5));
        },
        itemStyle: {
          color,
          opacity: attr === 'ai_caused_attack' || attr === 'ai_system_exposure' ? 0.92 : 0.65,
          borderColor: resolvedScheme === 'dark' ? '#0b0d10' : '#ffffff',
          borderWidth: 1,
        },
        data: points,
        markLine:
          attr === 'pre_ai'
            ? {
                symbol: ['none', 'none'],
                silent: true,
                lineStyle: { color: theme.inflectionLine, type: 'dashed' as const, width: 1.2 },
                label: {
                  formatter: 'Nov 2022 GenAI',
                  color: theme.inflectionLine,
                  fontFamily: 'IBM Plex Mono, monospace',
                  fontSize: 10,
                },
                data: [{ xAxis: GENAI_INFLECTION_DATE }],
              }
            : undefined,
      };
    });

    const opt: EChartsOption = {
      animationDuration: 300,
      grid: { top: 40, left: 72, right: 20, bottom: 38 },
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
          const p = params as {
            seriesName: string;
            data: { value: [string, number, string]; name: string; sector: string; vector: string };
          };
          const v = p.data.value[1];
          return `
            <div style="max-width:280px;white-space:normal;">
              <strong>${p.data.name}</strong><br/>
              <span style="opacity:.8">${p.data.value[0]} · ${p.data.sector} · ${p.seriesName}</span><br/>
              ${yAxisMode === 'loss' ? `Loss: <strong>${formatUsdCompact(v)}</strong>` : `Records: <strong>${formatRecordsCompact(v)}</strong>`}<br/>
              <span style="font-size:10px;opacity:.85">Vector: ${p.data.vector} (Click for dossier)</span>
            </div>
          `;
        },
      },
      legend: {
        top: 0,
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
        type: 'time',
        axisLine: { lineStyle: { color: theme.axisLine } },
        splitLine: { lineStyle: { color: theme.gridLine, type: 'dashed' } },
        axisLabel: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10,
        },
      },
      yAxis: {
        type: 'log',
        logBase: 10,
        splitLine: { lineStyle: { color: theme.gridLine, type: 'dashed' } },
        axisLabel: {
          color: theme.subtext,
          fontFamily: 'IBM Plex Mono, monospace',
          fontSize: 10,
          formatter: (val: number) =>
            yAxisMode === 'loss' ? formatUsdCompact(val) : formatRecordsCompact(val),
        },
      },
      series,
    };

    return { option: opt, breachById: lookup };
  }, [breaches, resolvedScheme, yAxisMode]);

  return (
    <section className="panel" aria-labelledby="scatter-title">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">05 · TIME × MAGNITUDE DISTRIBUTION (LOG SCALE)</span>
          <h2 id="scatter-title" className="panel-title">
            Outlier &amp; Catastrophic Event Scatter
          </h2>
          <p className="panel-subtitle">
            Logarithmic scale surfaces both $10M deepfake/school attacks and $1B+ mega-breaches simultaneously. Click any point to inspect its forensic dossier.
          </p>
        </div>

        <div className="segmented-group" role="group" aria-label="Scatter Y axis">
          <button
            type="button"
            className="segmented-btn mono"
            aria-pressed={yAxisMode === 'loss'}
            onClick={() => setYAxisMode('loss')}
          >
            Financial Loss ($)
          </button>
          <button
            type="button"
            className="segmented-btn mono"
            aria-pressed={yAxisMode === 'records'}
            onClick={() => setYAxisMode('records')}
          >
            Records Exposed
          </button>
        </div>
      </div>

      <EChartBox
        option={option}
        height={320}
        ariaLabel="Logarithmic scatter plot of breach magnitude over time from 2000 to 2026"
        onItemClick={(params) => {
          const id = (params as { data?: { value?: [string, number, string] } })?.data?.value?.[2];
          if (id) {
            const found = breachById.get(id);
            if (found) onSelectBreach(found);
          }
        }}
      />
    </section>
  );
}
