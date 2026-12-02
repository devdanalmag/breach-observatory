import { useCallback, useEffect, useMemo, useState } from 'react';
import type { IndustrySector, NormalizedBreach, ObservatoryPayload } from '../shared/types.js';
import { FilterRibbon } from './components/FilterRibbon.js';
import { KpiSummaryStrip } from './components/KpiSummaryStrip.js';
import { MastheadTelemetry } from './components/MastheadTelemetry.js';
import { SourcesHealthDialog } from './components/SourcesHealthDialog.js';
import { AiComparisonPanel } from './components/charts/AiComparisonPanel.js';
import { MacroHorizonChart } from './components/charts/MacroHorizonChart.js';
import { MagnitudeScatterChart } from './components/charts/MagnitudeScatterChart.js';
import { MonthlyMatrixHeatmap } from './components/charts/MonthlyMatrixHeatmap.js';
import { SectorIntelligenceGrid } from './components/charts/SectorIntelligenceGrid.js';
import { MediaDarkwebDesk } from './components/intel/MediaDarkwebDesk.js';
import { ThreatActorsAndHardwareView } from './components/intel/ThreatActorsAndHardwareView.js';
import { ForensicDossierDialog } from './components/ledger/ForensicDossierDialog.js';
import { IncidentLedger } from './components/ledger/IncidentLedger.js';
import { useColorScheme } from './hooks/useColorScheme.js';
import { applyFilters, type FilterState } from './utils/analytics.js';
import { formatInt } from './utils/format.js';

type WorkspaceView = 'observatory' | 'intel_desk' | 'hardware_actors' | 'ledger';

const DEFAULT_FILTERS: FilterState = {
  era: 'all',
  startYear: 2000,
  endYear: 2026,
  sectors: [],
  attributions: [],
  evidenceTiers: [],
  spotlight: null,
  selectedMonth: null,
  search: '',
  metric: 'loss',
};

export function App() {
  const { resolvedScheme, toggleScheme } = useColorScheme();
  const [activeTab, setActiveTab] = useState<WorkspaceView>('observatory');
  const [payload, setPayload] = useState<ObservatoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [selectedBreach, setSelectedBreach] = useState<NormalizedBreach | null>(null);
  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);

  const loadObservatory = useCallback(async (forceRefresh = false) => {
    try {
      if (forceRefresh) setSyncing(true);
      else setLoading(true);
      setError(null);

      const res = await fetch(forceRefresh ? '/api/sync' : '/api/observatory', {
        method: forceRefresh ? 'POST' : 'GET',
      });
      if (!res.ok) {
        throw new Error(`Observatory API returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as ObservatoryPayload;
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach live observatory server');
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadObservatory(false);
  }, [loadObservatory]);

  const filteredBreaches = useMemo(() => {
    if (!payload) return [];
    return applyFilters(payload.breaches, filters);
  }, [payload, filters]);

  const hwMobileCount = useMemo(
    () =>
      filteredBreaches.filter(
        (b) =>
          b.sector === 'mobile_hardware' ||
          b.spotlights.includes('hardware_wallet') ||
          b.spotlights.includes('iphone_mobile'),
      ).length,
    [filteredBreaches],
  );

  const handleToggleSector = useCallback((sector: IndustrySector) => {
    setFilters((prev) => {
      const exists = prev.sectors.includes(sector);
      return {
        ...prev,
        sectors: exists ? prev.sectors.filter((s) => s !== sector) : [...prev.sectors, sector],
      };
    });
  }, []);

  const handleSelectMonth = useCallback((ym: string | null) => {
    setFilters((prev) => ({
      ...prev,
      selectedMonth: prev.selectedMonth === ym ? null : ym,
    }));
  }, []);

  const handleCrossReference = useCallback((entityQuery: string) => {
    setFilters((prev) => ({ ...prev, search: entityQuery }));
    setActiveTab('ledger');
  }, []);

  const handleFilterActor = useCallback((actorName: string) => {
    setFilters((prev) => ({ ...prev, search: actorName }));
    setActiveTab('ledger');
  }, []);

  return (
    <>
      <MastheadTelemetry
        sources={payload?.sources ?? []}
        lastSyncAt={payload?.lastLiveSyncAt ?? null}
        isSyncing={syncing || loading}
        resolvedScheme={resolvedScheme}
        onSync={() => void loadObservatory(true)}
        onToggleTheme={toggleScheme}
        onOpenSourcesModal={() => setSourcesModalOpen(true)}
      />

      <main className="observatory-main">
        <section className="editorial-header" aria-label="Observatory overview">
          <div>
            <p className="kicker">
              MULTI-SOURCE BREACH, X/RESEARCHER &amp; DARK-WEB OSINT OBSERVATORY · 2000 – PRESENT
            </p>
            <h2 className="editorial-headline">
              Global Security Breaches Before &amp; After the AI Inflection
            </h2>
          </div>
          <p className="editorial-dek">
            Unifies 21 live public breach APIs, clearnet dark-web &amp; Bitcoin extortion ledgers,
            investigative cybersecurity media (404 Media, BleepingComputer, The Record, Krebs, Rekt),
            X/Twitter researcher alerts, CISA mobile zero-days, and 2000–2026 archives across
            Crypto, iOS/Hardware Wallets, Banking, Schools, Healthcare, Tech, and Government.
          </p>
        </section>

        {/* Institutional 4-Workspace Navigation */}
        <nav className="workspace-nav" role="tablist" aria-label="Observatory workspaces">
          <button
            type="button"
            role="tab"
            className="workspace-tab"
            aria-selected={activeTab === 'observatory'}
            onClick={() => setActiveTab('observatory')}
          >
            <span>01 · Executive Observatory</span>
          </button>
          <button
            type="button"
            role="tab"
            className="workspace-tab"
            aria-selected={activeTab === 'intel_desk'}
            onClick={() => setActiveTab('intel_desk')}
          >
            <span>02 · Live Media, X &amp; Dark-Web Desk</span>
            {payload && <span className="tab-count">{formatInt(payload.intelFeed.length)}</span>}
          </button>
          <button
            type="button"
            role="tab"
            className="workspace-tab"
            aria-selected={activeTab === 'hardware_actors'}
            onClick={() => setActiveTab('hardware_actors')}
          >
            <span>03 · Hardware Wallets, iOS &amp; Actors</span>
            {payload && <span className="tab-count">{formatInt(hwMobileCount)}</span>}
          </button>
          <button
            type="button"
            role="tab"
            className="workspace-tab"
            aria-selected={activeTab === 'ledger'}
            onClick={() => setActiveTab('ledger')}
          >
            <span>04 · Full Forensic Ledger</span>
            {payload && <span className="tab-count">{formatInt(filteredBreaches.length)}</span>}
          </button>
        </nav>

        {activeTab !== 'intel_desk' && (
          <FilterRibbon
            filters={filters}
            resolvedScheme={resolvedScheme}
            filteredCount={filteredBreaches.length}
            totalCount={payload?.totalBreaches ?? 0}
            onChange={setFilters}
            onReset={() => setFilters(DEFAULT_FILTERS)}
          />
        )}

        {error && (
          <div
            role="alert"
            className="panel"
            style={{ borderColor: 'var(--attr-ai-caused)', borderLeftWidth: '4px' }}
          >
            <strong className="mono" style={{ color: 'var(--attr-ai-caused)' }}>
              TELEMETRY CONNECTION ERROR: {error}
            </strong>
            <button
              type="button"
              className="btn-outline"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => void loadObservatory(true)}
            >
              Retry Live Fetch
            </button>
          </div>
        )}

        {loading && !payload ? (
          <section className="panel" aria-busy="true">
            <div className="panel-kicker">INITIALIZING 21 LIVE PUBLIC, MEDIA &amp; DARK-WEB FEEDS…</div>
            <p className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', margin: 0 }}>
              Synchronizing HIBP, XposedOrNot, DeFiLlama, Ransomware.live, Ransomwhere BTC, abuse.ch,
              BleepingComputer, The Record, 404 Media, Krebs, Rekt, GDELT, X Researcher Wire, HN,
              r/netsec, CISA KEV, SEC 8-K, NVD, and GitHub Advisories into SQLite…
            </p>
          </section>
        ) : (
          payload && (
            <>
              <KpiSummaryStrip breaches={filteredBreaches} liveCounts={payload.liveCounts} />

              {activeTab === 'observatory' && (
                <>
                  <MacroHorizonChart
                    breaches={filteredBreaches}
                    metric={filters.metric}
                    startYear={filters.startYear}
                    endYear={filters.endYear}
                    resolvedScheme={resolvedScheme}
                    onSelectMonth={(ym) => handleSelectMonth(ym)}
                  />

                      <div className="grid-2col">
                      <AiComparisonPanel
                        breaches={filteredBreaches}
                        resolvedScheme={resolvedScheme}
                      />
                      <MagnitudeScatterChart
                        breaches={filteredBreaches}
                        resolvedScheme={resolvedScheme}
                        onSelectBreach={setSelectedBreach}
                      />
                  </div>

                  <MonthlyMatrixHeatmap
                    breaches={filteredBreaches}
                    metric={filters.metric}
                    selectedMonth={filters.selectedMonth}
                    resolvedScheme={resolvedScheme}
                    onSelectMonth={handleSelectMonth}
                  />

                  <SectorIntelligenceGrid
                    breaches={filteredBreaches}
                    metric={filters.metric}
                    activeSectors={filters.sectors}
                    resolvedScheme={resolvedScheme}
                    onToggleSector={handleToggleSector}
                  />

                  <IncidentLedger
                    breaches={filteredBreaches}
                    resolvedScheme={resolvedScheme}
                    onSelectBreach={setSelectedBreach}
                  />
                </>
              )}

              {activeTab === 'intel_desk' && (
                <MediaDarkwebDesk
                  items={payload.intelFeed}
                  onCrossReferenceEntity={handleCrossReference}
                />
              )}

              {activeTab === 'hardware_actors' && (
                <ThreatActorsAndHardwareView
                  breaches={filteredBreaches}
                  ransomwareStats={payload.ransomwareStats}
                  countryStats={payload.countryStats}
                  resolvedScheme={resolvedScheme}
                  onSelectBreach={setSelectedBreach}
                  onFilterActor={handleFilterActor}
                />
              )}

              {activeTab === 'ledger' && (
                <IncidentLedger
                  breaches={filteredBreaches}
                  resolvedScheme={resolvedScheme}
                  onSelectBreach={setSelectedBreach}
                />
              )}

        <footer className="footer-note">
          <span>
            CHRONICLE v2.0 · Storage: {payload.storageEngine} · 3-Tier Evidence Model (T1
            Confirmed · T2 Investigative Media · T3 Dark-Web Claim)
          </span>
          <span>
            GENAI INFLECTION BENCHMARK: NOV 2022 · LIVE MULTI-CHANNEL PUBLIC TELEMETRY
          </span>
        </footer>
      </>
      )
        )}
    </main >

      <ForensicDossierDialog
        breach={selectedBreach}
        onClose={() => setSelectedBreach(null)}
      />

      <SourcesHealthDialog
        open={sourcesModalOpen}
        sources={payload?.sources ?? []}
        storageEngine={payload?.storageEngine ?? 'node:sqlite'}
        onClose={() => setSourcesModalOpen(false)}
      />
    </>
  );
}

export default App;
