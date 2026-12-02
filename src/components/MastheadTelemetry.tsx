import { Moon, Radio, RefreshCw, Sun } from 'lucide-react';
import type { SourceHealth } from '../../shared/types.js';
import { formatUtcTimestamp } from '../utils/format.js';

interface MastheadTelemetryProps {
  sources: SourceHealth[];
  lastSyncAt: string | null;
  isSyncing: boolean;
  resolvedScheme: 'light' | 'dark';
  onSync: () => void;
  onToggleTheme: () => void;
  onOpenSourcesModal: () => void;
}

export function MastheadTelemetry({
  sources,
  lastSyncAt,
  isSyncing,
  resolvedScheme,
  onSync,
  onToggleTheme,
  onOpenSourcesModal,
}: MastheadTelemetryProps) {
  const liveCount = sources.filter((s) => s.status === 'live').length;
  const totalSources = sources.length;
  const overallStatus =
    liveCount === totalSources && totalSources > 0
      ? 'live'
      : liveCount > 0
        ? 'cached'
        : 'degraded';

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="brand-group">
          <span className="brand-mark">CHRONICLE</span>
          <h1 className="brand-title">Public Breach &amp; AI Threat Observatory</h1>
          <span className="brand-subtitle">JAN 2000 – PRESENT · ALL INDUSTRIES</span>
        </div>

        <div className="masthead-actions">
          <button
            type="button"
            className="telemetry-pill"
            onClick={onOpenSourcesModal}
            title="Inspect live public feed connectivity and latencies"
          >
            <span className={`status-dot ${overallStatus}`} aria-hidden="true" />
            <Radio size={13} aria-hidden="true" />
            <span>
              {totalSources > 0 ? `${liveCount}/${totalSources} PUBLIC FEEDS LIVE` : 'CONNECTING FEEDS'}
            </span>
          </button>

          <span
            className="mono"
            style={{ fontSize: '0.7rem', color: 'var(--ink-masthead-muted)' }}
            title="Last live public data aggregation timestamp"
          >
            SYNC: {formatUtcTimestamp(lastSyncAt)}
          </span>

          <button
            type="button"
            className="masthead-btn"
            onClick={onSync}
            disabled={isSyncing}
          >
            <RefreshCw size={13} className={isSyncing ? 'spin' : ''} aria-hidden="true" />
            <span>{isSyncing ? 'Syncing…' : 'Sync Live'}</span>
          </button>

          <button
            type="button"
            className="masthead-btn"
            onClick={onToggleTheme}
            aria-label={
              resolvedScheme === 'dark' ? 'Switch to Editorial Light theme' : 'Switch to Carbon Dark theme'
            }
            title={
              resolvedScheme === 'dark' ? 'Switch to Editorial Light theme' : 'Switch to Carbon Dark theme'
            }
          >
            {resolvedScheme === 'dark' ? (
              <>
                <Sun size={13} aria-hidden="true" />
                <span>Paper</span>
              </>
            ) : (
              <>
                <Moon size={13} aria-hidden="true" />
                <span>Carbon</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
