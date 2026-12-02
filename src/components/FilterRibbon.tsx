import { useEffect, useRef, useState } from 'react';
import { Filter, RotateCcw, Search, X } from 'lucide-react';
import {
  ATTRIBUTION_META,
  EVIDENCE_META,
  SECTOR_META,
  SPOTLIGHT_META,
  type AiAttribution,
  type EvidenceTier,
  type IndustrySector,
  type ThreatSpotlight,
} from '../../shared/types.js';
import {
  ALL_SECTORS,
  type EraPreset,
  type FilterState,
  type MetricKey,
} from '../utils/analytics.js';

interface FilterRibbonProps {
  filters: FilterState;
  resolvedScheme: 'light' | 'dark';
  filteredCount: number;
  totalCount: number;
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

const YEARS = Array.from({ length: 27 }, (_, i) => 2000 + i);
const ATTRIBUTIONS: AiAttribution[] = [
  'pre_ai',
  'post_ai_traditional',
  'ai_caused_attack',
  'ai_system_exposure',
];
const SPOTLIGHTS = Object.keys(SPOTLIGHT_META) as ThreatSpotlight[];
const TIERS: EvidenceTier[] = ['tier_1_confirmed', 'tier_2_corroborated', 'tier_3_osint_claim'];

export function FilterRibbon({
  filters,
  resolvedScheme,
  filteredCount,
  totalCount,
  onChange,
  onReset,
}: FilterRibbonProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (sheetOpen && !dialog.open) {
      dialog.showModal();
    } else if (!sheetOpen && dialog.open) {
      dialog.close();
    }
  }, [sheetOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => setSheetOpen(false);
    dialog.addEventListener('close', handleClose);

    const handleBackdropClick = (event: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener('click', handleBackdropClick);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, []);

  const toggleSector = (sector: IndustrySector) => {
    const exists = filters.sectors.includes(sector);
    const next = exists
      ? filters.sectors.filter((s) => s !== sector)
      : [...filters.sectors, sector];
    onChange({ ...filters, sectors: next });
  };

  const toggleAttribution = (attr: AiAttribution) => {
    const exists = filters.attributions.includes(attr);
    const next = exists
      ? filters.attributions.filter((a) => a !== attr)
      : [...filters.attributions, attr];
    onChange({ ...filters, attributions: next });
  };

  const toggleTier = (tier: EvidenceTier) => {
    const exists = filters.evidenceTiers.includes(tier);
    const next = exists
      ? filters.evidenceTiers.filter((t) => t !== tier)
      : [...filters.evidenceTiers, tier];
    onChange({ ...filters, evidenceTiers: next });
  };

  const setEra = (era: EraPreset) => {
    if (era === 'pre_ai') {
      onChange({ ...filters, era, startYear: 2000, endYear: 2022, selectedMonth: null });
    } else if (era === 'ai_era' || era === 'ai_only') {
      onChange({ ...filters, era, startYear: 2022, endYear: 2026, selectedMonth: null });
    } else {
      onChange({ ...filters, era, startYear: 2000, endYear: 2026, selectedMonth: null });
    }
  };

  const activeFilterCount =
    (filters.era !== 'all' ? 1 : 0) +
    (filters.startYear !== 2000 || filters.endYear !== 2026 ? 1 : 0) +
    filters.sectors.length +
    filters.attributions.length +
    filters.evidenceTiers.length +
    (filters.spotlight ? 1 : 0) +
    (filters.selectedMonth ? 1 : 0) +
    (filters.search.trim() ? 1 : 0);

  const renderFilterControls = () => (
    <>
      <div className="filter-top-row">
        <div className="segmented-group" role="group" aria-label="Era filter">
          {(
            [
              ['all', 'All History (2000–2026)'],
              ['pre_ai', 'Before AI (2000–Oct 2022)'],
              ['ai_era', 'AI Era (Nov 2022–2026)'],
              ['ai_only', 'Caused / Due to AI Only'],
            ] as Array<[EraPreset, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="segmented-btn"
              aria-pressed={filters.era === id}
              onClick={() => setEra(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="filter-controls-inline">
          <div className="segmented-group" role="group" aria-label="Primary visual metric">
            {(
              [
                ['loss', 'USD Loss ($)'],
                ['records', 'Records'],
                ['count', 'Incidents'],
              ] as Array<[MetricKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className="segmented-btn mono"
                aria-pressed={filters.metric === key}
                onClick={() => onChange({ ...filters, metric: key })}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="sr-only" htmlFor="start-year-sel">
            Start Year
          </label>
          <select
            id="start-year-sel"
            className="select-field mono"
            value={filters.startYear}
            onChange={(e) => {
              const start = Number(e.target.value);
              onChange({
                ...filters,
                startYear: start,
                endYear: Math.max(start, filters.endYear),
              });
            }}
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>
                From {y}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="end-year-sel">
            End Year
          </label>
          <select
            id="end-year-sel"
            className="select-field mono"
            value={filters.endYear}
            onChange={(e) => {
              const end = Number(e.target.value);
              onChange({
                ...filters,
                endYear: end,
                startYear: Math.min(filters.startYear, end),
              });
            }}
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>
                To {y}
              </option>
            ))}
          </select>

          <div className="search-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              placeholder="Search Ledger, iPhone, @zachxbt, AI…"
              aria-label="Search breaches by entity, hardware wallet, mobile exploit, threat actor, or X handle"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
            />
          </div>

          {activeFilterCount > 0 && (
            <button type="button" className="btn-outline" onClick={onReset}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      <div className="sector-pill-row" role="group" aria-label="Filter by industry sector">
          <span className="panel-kicker" style={{ marginRight: '0.2rem' }}>
            SECTORS:
          </span>
          <button
            type="button"
            className="sector-chip"
            aria-pressed={filters.sectors.length === 0}
            onClick={() => onChange({ ...filters, sectors: [] })}
          >
            All (8)
          </button>
          {ALL_SECTORS.map((s) => {
            const meta = SECTOR_META[s];
            const color = resolvedScheme === 'dark' ? meta.colorDark : meta.colorLight;
            return (
              <button
                key={s}
                type="button"
                className="sector-chip"
                aria-pressed={filters.sectors.includes(s)}
                onClick={() => toggleSector(s)}
              >
                <span className="sector-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}

            <span className="panel-kicker" style={{ marginLeft: '0.55rem', marginRight: '0.2rem' }}>
              AI CAUSE:
            </span>
            {ATTRIBUTIONS.map((a) => {
              const meta = ATTRIBUTION_META[a];
              const color = resolvedScheme === 'dark' ? meta.colorDark : meta.colorLight;
              return (
                <button
                  key={a}
                  type="button"
                  className="sector-chip"
                  aria-pressed={filters.attributions.includes(a)}
                  onClick={() => toggleAttribution(a)}
                >
                  <span className="sector-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Spotlight Lenses (Hardware Wallets, iPhone/iOS, Dark-Web, X-Sourced, Deepfake, Agents) + Evidence Tiers */}
          <div className="sector-pill-row" role="group" aria-label="Threat spotlight lenses and evidence tiers">
            <span className="panel-kicker" style={{ marginRight: '0.2rem' }}>
              SPOTLIGHTS:
            </span>
            <button
              type="button"
              className="spotlight-pill"
              aria-pressed={filters.spotlight === null}
              onClick={() => onChange({ ...filters, spotlight: null })}
            >
              All Vectors
            </button>
            {SPOTLIGHTS.map((sp) => (
              <button
                key={sp}
                type="button"
                className="spotlight-pill"
                aria-pressed={filters.spotlight === sp}
                onClick={() =>
                  onChange({ ...filters, spotlight: filters.spotlight === sp ? null : sp })
                }
              >
                {SPOTLIGHT_META[sp].label}
              </button>
            ))}

            <span className="panel-kicker" style={{ marginLeft: '0.55rem', marginRight: '0.2rem' }}>
              EVIDENCE:
            </span>
            {TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                className="spotlight-pill"
                aria-pressed={filters.evidenceTiers.includes(tier)}
                onClick={() => toggleTier(tier)}
              >
                {EVIDENCE_META[tier].shortLabel}
              </button>
            ))}
          </div>
        </>
        );

        return (
        <section className="filter-ribbon" aria-label="Global observatory filters">
          <div className="mobile-filter-bar">
            <button
              type="button"
              className="btn-outline"
              onClick={() => setSheetOpen(true)}
            >
              <Filter size={14} aria-hidden="true" />
              <span>Filters &amp; Spotlights {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}</span>
            </button>

            <div className="segmented-group" role="group" aria-label="Metric switcher">
              {(
                [
                  ['loss', '$'],
                  ['records', 'Rec'],
                  ['count', '#'],
                ] as Array<[MetricKey, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="segmented-btn mono"
                  aria-pressed={filters.metric === key}
                  onClick={() => onChange({ ...filters, metric: key })}
                >
                  {label}
                </button>
              ))}
            </div>

            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
              {filteredCount.toLocaleString()}/{totalCount.toLocaleString()}
            </span>
          </div>

          <div className="desktop-filter-body">{renderFilterControls()}</div>

          {filters.selectedMonth && (
            <div className="active-filter-banner">
              <span>
                MONTH DRILL-DOWN ACTIVE: <strong>{filters.selectedMonth}</strong> — Showing{' '}
                {filteredCount.toLocaleString()} matched public breach records
              </span>
              <button
                type="button"
                className="link-btn"
                onClick={() => onChange({ ...filters, selectedMonth: null })}
              >
                Clear Month Filter
              </button>
            </div>
          )}

          <dialog
            ref={dialogRef}
            className="obs-dialog bottom-sheet"
            aria-labelledby="mobile-filters-title"
            {...({ closedby: 'any' } as Record<string, string>)}
          >
            <div className="dialog-shell">
              <div className="dialog-header">
                <div>
                  <div className="panel-kicker">OBSERVATORY SLICER</div>
                  <h2 id="mobile-filters-title" className="panel-title">
                    Filter Era, Sectors, Hardware/iOS Spotlights &amp; Evidence
                  </h2>
                </div>
                <button
                  type="button"
                  className="dialog-close-btn"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close filter sheet"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="dialog-body">
                {renderFilterControls()}
                <button
                  type="button"
                  className="segmented-btn"
                  aria-pressed="true"
                  style={{ width: '100%', padding: '0.65rem', marginTop: '0.5rem' }}
                  onClick={() => setSheetOpen(false)}
                >
                  Apply to {filteredCount.toLocaleString()} Incidents
                </button>
              </div>
            </div>
          </dialog>
        </section>
        );
}
