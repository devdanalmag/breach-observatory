import { Fragment, useMemo } from 'react';
import type { NormalizedBreach } from '../../../shared/types.js';
import { buildTimelineBuckets, type MetricKey } from '../../utils/analytics.js';
import { formatInt, formatRecordsCompact, formatUsdCompact } from '../../utils/format.js';

interface MonthlyMatrixHeatmapProps {
  breaches: NormalizedBreach[];
  metric: MetricKey;
  selectedMonth: string | null;
  resolvedScheme: 'light' | 'dark';
  onSelectMonth: (ym: string | null) => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEARS = Array.from({ length: 27 }, (_, i) => 2000 + i);

export function MonthlyMatrixHeatmap({
  breaches,
  metric,
  selectedMonth,
  resolvedScheme,
  onSelectMonth,
}: MonthlyMatrixHeatmapProps) {
  const { byYm, maxVal, yearTotals } = useMemo(() => {
    const buckets = buildTimelineBuckets(breaches, 'monthly', metric, 2000, 2026);
    const map = new Map(buckets.map((b) => [b.key, b]));
    const yTotals = new Map<number, number>();
    let max = 0;

    for (const b of buckets) {
      if (b.total > max) max = b.total;
      const yr = Number(b.key.slice(0, 4));
      yTotals.set(yr, (yTotals.get(yr) ?? 0) + b.total);
    }

    return { byYm: map, maxVal: max, yearTotals: yTotals };
  }, [breaches, metric]);

  const formatCellVal = (val: number) => {
    if (metric === 'loss') return formatUsdCompact(val);
    if (metric === 'records') return formatRecordsCompact(val);
    return formatInt(val);
  };

  const getCellStyle = (val: number, isAiEra: boolean, hasAi: boolean) => {
    if (val <= 0 || maxVal <= 0) {
      return {
        backgroundColor: resolvedScheme === 'dark' ? '#14181f' : '#f1efe8',
        color: 'transparent',
      };
    }

    // Log-normalized intensity so early-2000s incidents remain clearly visible alongside $1B+ peaks
    const intensity = Math.min(1, Math.log1p(val) / Math.log1p(maxVal));
    const alpha = 0.16 + intensity * 0.78;
    const baseRgb = hasAi
      ? resolvedScheme === 'dark'
        ? '235, 94, 75'
        : '200, 62, 43'
      : isAiEra
        ? resolvedScheme === 'dark'
          ? '220, 160, 72'
          : '180, 123, 43'
        : resolvedScheme === 'dark'
          ? '112, 140, 173'
          : '74, 96, 122';

    return {
      backgroundColor: `rgba(${baseRgb}, ${alpha.toFixed(2)})`,
      color: intensity > 0.55 ? '#ffffff' : resolvedScheme === 'dark' ? '#e5e7eb' : '#111315',
    };
  };

  return (
    <section className="panel" aria-labelledby="matrix-title">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">03 · 324-MONTH ARCHIVAL MATRIX (2000–2026)</span>
          <h2 id="matrix-title" className="panel-title">
            Monthly Breach Intensity Ledger
          </h2>
          <p className="panel-subtitle">
            Every month since January 2000. Vermilion cells mark months containing verified AI-caused or AI-system breaches. Click any month to inspect.
          </p>
        </div>

        <div className="mono" style={{ display: 'flex', gap: '0.75rem', fontSize: '0.69rem', color: 'var(--ink-muted)', flexWrap: 'wrap' }}>
          <span>■ Pre-AI</span>
          <span style={{ color: 'var(--attr-post-trad)' }}>■ AI-Era Traditional</span>
          <span style={{ color: 'var(--attr-ai-caused)' }}>■ AI-Caused / AI-System</span>
        </div>
      </div>

      <div className="matrix-scroll" tabIndex={0} role="region" aria-label="27 year by 12 month breach heatmap">
        <div className="matrix-grid">
          <div className="matrix-col-hdr" style={{ textAlign: 'left' }}>
            Year
          </div>
          {MONTHS.map((m) => (
            <div key={m} className="matrix-col-hdr">
              {m}
            </div>
          ))}
          <div className="matrix-col-hdr" style={{ textAlign: 'right' }}>
            Total
          </div>

          {YEARS.map((year) => {
            const isAiEraYear = year >= 2023;
            const yTotal = yearTotals.get(year) ?? 0;

            return (
              <Fragment key={year}>
                {year === 2023 && (
                  <div className="matrix-divider-row">
                    <span>Nov 2022 GenAI Inflection · AI Era Begins Below</span>
                  </div>
                )}

                <div className={`matrix-year-lbl ${isAiEraYear ? 'ai-era' : ''}`}>{year}</div>

                {MONTHS.map((mLabel, mIdx) => {
                  const ym = `${year}-${String(mIdx + 1).padStart(2, '0')}`;
                  const bucket = byYm.get(ym);
                  const val = bucket?.total ?? 0;
                  const count = bucket?.count ?? 0;
                  const isAiMonth = ym >= '2022-11';
                  const hasAi = Boolean(bucket?.hasAiIncident);
                  const isSelected = selectedMonth === ym;

                  return (
                    <button
                      key={ym}
                      type="button"
                      className={`matrix-cell ${isSelected ? 'selected' : ''} ${hasAi ? 'has-ai' : ''}`}
                      style={getCellStyle(val, isAiMonth, hasAi)}
                      aria-label={`${mLabel} ${year}: ${count} incidents, ${formatCellVal(val)}`}
                      aria-pressed={isSelected}
                      title={`${ym} · ${count} incident${count === 1 ? '' : 's'} · Loss: ${formatUsdCompact(bucket?.lossUsd)} · Records: ${formatRecordsCompact(bucket?.records)}${hasAi ? ' · Includes AI-Attributed Breach' : ''}`}
                      onClick={() => onSelectMonth(isSelected ? null : ym)}
                    >
                      {count > 0 ? count : ''}
                    </button>
                  );
                })}

                <div className="matrix-year-total">{yTotal > 0 ? formatCellVal(yTotal) : '—'}</div>
              </Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
}
