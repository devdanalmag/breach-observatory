import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { SourceCategory, SourceHealth } from '../../shared/types.js';
import { formatInt, formatUtcTimestamp } from '../utils/format.js';

interface SourcesHealthDialogProps {
  open: boolean;
  sources: SourceHealth[];
  storageEngine: string;
  onClose: () => void;
}

  const CATEGORY_LABELS: Record<SourceCategory, string> = {
    breach_db: 'Structured Breach & Exploit Databases',
    darkweb_osint: 'Clearnet Dark-Web & On-Chain Extortion OSINT',
    investigative_media: 'Investigative Journalism & Global News Feeds',
    social_researcher: 'X / Twitter Researchers & Security Communities',
    gov_regulatory: 'Government KEV, SEC Filings & Supply-Chain Advisories',
  };

  const CATEGORY_ORDER: SourceCategory[] = [
    'breach_db',
    'darkweb_osint',
    'investigative_media',
    'social_researcher',
    'gov_regulatory',
  ];

  export function SourcesHealthDialog({
    open,
    sources,
    storageEngine,
    onClose,
  }: SourcesHealthDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (open && !dialog.open) dialog.showModal();
      else if (!open && dialog.open) dialog.close();
    }, [open]);

    useEffect(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;

      const handleClose = () => onClose();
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
    }, [onClose]);

    return (
      <dialog
        ref={dialogRef}
        className="obs-dialog"
        aria-labelledby="sources-health-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="dialog-shell">
          <div className="dialog-header">
            <div>
              <div className="panel-kicker">UPSTREAM TELEMETRY &amp; PERSISTENCE</div>
              <h2 id="sources-health-title" className="panel-title">
                {sources.length} Public Data, Media, X &amp; Dark-Web OSINT Feeds
              </h2>
              <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)', marginTop: '0.25rem' }}>
                Archive Engine: <strong>{storageEngine}</strong>
              </div>
            </div>
            <button
              type="button"
              className="dialog-close-btn"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close source diagnostics"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="dialog-body">
                    {CATEGORY_ORDER.map((cat) => {
                      const group = sources.filter((s) => s.category === cat);
                      if (!group.length) return null;
                      return (
                        <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div className="panel-kicker" style={{ color: 'var(--ink-primary)' }}>
                            {CATEGORY_LABELS[cat]} ({group.filter((g) => g.status === 'live').length}/{group.length} LIVE)
                          </div>
                          {group.map((src) => (
                            <div
                              key={src.provider}
                              style={{
                                border: '1px solid var(--rule)',
                                padding: '0.65rem 0.8rem',
                                background: 'var(--bg-panel-subtle)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.22rem',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.84rem' }}>
                                  <span className={`status-dot ${src.status}`} aria-hidden="true" />
                                  {src.label}
                                </span>
                                <span className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-secondary)' }}>
                                  {formatInt(src.recordCount)} items · {src.latencyMs ?? 0}ms
                                </span>
                              </div>
                              <div className="mono" style={{ fontSize: '0.67rem', color: 'var(--ink-muted)', wordBreak: 'break-all' }}>
                                {src.endpoint}
                              </div>
                              <div className="mono" style={{ fontSize: '0.67rem', color: 'var(--ink-secondary)' }}>
                                {src.status.toUpperCase()} · {formatUtcTimestamp(src.fetchedAt)}
                                {src.note ? ` · ${src.note}` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                  );
          })}
                </div>
      </div>
          </dialog>
          );
}
