import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import {
  ATTRIBUTION_META,
  EVIDENCE_META,
  SECTOR_META,
  type NormalizedBreach,
} from '../../../shared/types.js';
import {
  downloadBreachesCsv,
  downloadBreachesJson,
  formatInt,
  formatRecordsCompact,
  formatUsdCompact,
} from '../../utils/format.js';

type SortField = 'date' | 'entity' | 'sector' | 'aiAttribution' | 'financialLossUsd' | 'recordsExposed';

interface IncidentLedgerProps {
  breaches: NormalizedBreach[];
  resolvedScheme: 'light' | 'dark';
  onSelectBreach: (breach: NormalizedBreach) => void;
}

const PAGE_SIZE = 40;

export function IncidentLedger({
  breaches,
  resolvedScheme,
  onSelectBreach,
}: IncidentLedgerProps) {
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    const copy = [...breaches];
    const mult = sortDir === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      if (sortField === 'date') return a.date.localeCompare(b.date) * mult;
      if (sortField === 'entity') return a.entity.localeCompare(b.entity) * mult;
      if (sortField === 'sector') return a.sector.localeCompare(b.sector) * mult;
      if (sortField === 'aiAttribution') return a.aiAttribution.localeCompare(b.aiAttribution) * mult;
      if (sortField === 'financialLossUsd') {
        return ((a.financialLossUsd ?? -1) - (b.financialLossUsd ?? -1)) * mult;
      }
      return ((a.recordsExposed ?? -1) - (b.recordsExposed ?? -1)) * mult;
    });

    return copy;
  }, [breaches, sortDir, sortField]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown size={11} aria-hidden="true" />;
    return sortDir === 'desc' ? (
      <ArrowDown size={11} aria-hidden="true" />
    ) : (
      <ArrowUp size={11} aria-hidden="true" />
    );
  };

  return (
    <section className="panel" aria-labelledby="ledger-heading">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">AUDITABLE FORENSIC LEDGER</span>
          <h2 id="ledger-heading" className="panel-title">
            Verified Public Security Breach Index ({formatInt(breaches.length)} Incidents)
          </h2>
          <p className="panel-subtitle">
            Deduplicated across live breach APIs, X researcher alerts, CISA mobile zero-days, dark-web OSINT, and 2000–2026 archives. Click any row for full forensics.
          </p>
        </div>

        <div className="filter-controls-inline">
          <button
            type="button"
            className="btn-outline"
            disabled={breaches.length === 0}
            onClick={() => downloadBreachesCsv(sorted, 'chronicle-security-breaches.csv')}
          >
            <Download size={13} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className="btn-outline"
            disabled={breaches.length === 0}
            onClick={() => downloadBreachesJson(sorted, 'chronicle-security-breaches.json')}
          >
            <Download size={13} aria-hidden="true" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="ledger-caption"
        className="table-wrapper"
      >
        <table className="ledger-table">
          <caption id="ledger-caption">
            Showing {(safePage - 1) * PAGE_SIZE + (pageItems.length ? 1 : 0)}–
            {(safePage - 1) * PAGE_SIZE + pageItems.length} of {formatInt(sorted.length)} filtered
            public security incidents (sorted by {sortField}, {sortDir})
          </caption>

          <thead>
            <tr>
              <th scope="col" aria-sort={sortField === 'entity' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => handleSort('entity')}>
                  Incident / Entity {renderSortIcon('entity')}
                </button>
              </th>
              <th scope="col" aria-sort={sortField === 'date' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => handleSort('date')}>
                  Date {renderSortIcon('date')}
                </button>
              </th>
              <th scope="col" aria-sort={sortField === 'sector' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => handleSort('sector')}>
                  Sector {renderSortIcon('sector')}
                </button>
              </th>
              <th scope="col" aria-sort={sortField === 'aiAttribution' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => handleSort('aiAttribution')}>
                  AI &amp; Evidence {renderSortIcon('aiAttribution')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={sortField === 'financialLossUsd' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => handleSort('financialLossUsd')}>
                  USD Loss {renderSortIcon('financialLossUsd')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={sortField === 'recordsExposed' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => handleSort('recordsExposed')}>
                  Records {renderSortIcon('recordsExposed')}
                </button>
              </th>
              <th scope="col">Vector, Actor &amp; Sources</th>
            </tr>
          </thead>

          <tbody>
            {pageItems.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--ink-muted)' }}>
                  No breaches match your current filter selection. Reset filters to view the full 2000–2026 index.
                </td>
              </tr>
            ) : (
              pageItems.map((b) => {
                const sec = SECTOR_META[b.sector];
                const secColor = resolvedScheme === 'dark' ? sec.colorDark : sec.colorLight;
                const attr = ATTRIBUTION_META[b.aiAttribution];
                const tier = EVIDENCE_META[b.evidenceTier];
                const xHandle = b.sources.find((s) => s.handle)?.handle;

                return (
                  <tr
                    key={b.id}
                    tabIndex={0}
                    onClick={() => onSelectBreach(b)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectBreach(b);
                      }
                    }}
                  >
                    <th scope="row">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        <span>{b.title}</span>
                        <span className="mono" style={{ fontSize: '0.69rem', color: 'var(--ink-muted)', fontWeight: 400 }}>
                          {b.domain || b.entity}
                        </span>
                      </div>
                    </th>
                    <td className="mono" style={{ whiteSpace: 'nowrap', fontSize: '0.77rem' }}>
                      {b.date}
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.38rem', whiteSpace: 'nowrap' }}>
                        <span className="sector-swatch" style={{ backgroundColor: secColor }} aria-hidden="true" />
                        <span>{sec.shortLabel}</span>
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem', alignItems: 'flex-start' }}>
                        <span className={`attr-badge ${b.aiAttribution}`}>{attr.shortLabel}</span>
                        <span className={`tier-badge ${tier.badgeClass}`}>{tier.shortLabel}</span>
                      </div>
                    </td>
                    <td className="num" style={{ fontWeight: b.financialLossUsd ? 600 : 400 }}>
                      {formatUsdCompact(b.financialLossUsd)}
                    </td>
                    <td className="num">{formatRecordsCompact(b.recordsExposed)}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span style={{ fontSize: '0.78rem' }}>
                          {b.attackVector}
                          {b.threatActor ? ` · ${b.threatActor}` : ''}
                        </span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                          {b.sources.map((s) => (
                            <span key={`${b.id}-${s.provider}`} className="source-tag">
                              {s.handle ? `X:${s.handle}` : s.provider}
                            </span>
                          ))}
                          {xHandle && !b.sources.some((s) => s.provider === 'X_Researcher_Wire') && (
                            <span className="source-tag">X:{xHandle}</span>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
          PAGE {safePage} OF {totalPages}
        </span>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <button
            type="button"
            className="btn-outline"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            className="btn-outline"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <span>Next</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
