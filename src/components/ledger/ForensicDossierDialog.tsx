import { useEffect, useRef } from 'react';
import { ExternalLink, ShieldAlert, X } from 'lucide-react';
import {
  ATTRIBUTION_META,
  EVIDENCE_META,
  SECTOR_META,
  SPOTLIGHT_META,
  type NormalizedBreach,
} from '../../../shared/types.js';
import { formatInt, formatUsdFull, formatUtcTimestamp } from '../../utils/format.js';

interface ForensicDossierDialogProps {
  breach: NormalizedBreach | null;
  onClose: () => void;
}

export function ForensicDossierDialog({ breach, onClose }: ForensicDossierDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (breach && !dialog.open) {
      dialog.showModal();
    } else if (!breach && dialog.open) {
      dialog.close();
    }
  }, [breach]);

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

  const attr = breach ? ATTRIBUTION_META[breach.aiAttribution] : null;
  const sector = breach ? SECTOR_META[breach.sector] : null;
  const tier = breach ? EVIDENCE_META[breach.evidenceTier] : null;

  return (
    <dialog
      ref={dialogRef}
      className="obs-dialog"
      aria-labelledby="dossier-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
        { breach && attr && sector && tier && (
          <div className="dialog-shell">
            <div className="dialog-header">
              <div>
                <div className="panel-kicker">
                  FORENSIC INCIDENT DOSSIER · {breach.date} · {sector.label}
                </div>
                <h2 id="dossier-title" className="panel-title" style={{ marginTop: '0.2rem' }}>
                  {breach.title}
                </h2>
                <div style={{ marginTop: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span className={`attr-badge ${breach.aiAttribution}`}>{attr.label}</span>
                  <span className={`tier-badge ${tier.badgeClass}`}>{tier.label}</span>
                  {breach.country && <span className="source-tag">{breach.country}</span>}
                </div>
              </div>
              <button
                type="button"
                className="dialog-close-btn"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close forensic dossier"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="dialog-body">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
                  gap: '0.65rem',
                }}
              >
                <div style={{ border: '1px solid var(--rule)', padding: '0.7rem', background: 'var(--bg-panel-subtle)' }}>
                  <div className="kpi-label">Financial Damage</div>
                  <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: '0.2rem' }}>
                    {formatUsdFull(breach.financialLossUsd)}
                  </div>
                  {breach.fundsRecoveredUsd ? (
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--status-live)', marginTop: '0.15rem' }}>
                      Recovered: {formatUsdFull(breach.fundsRecoveredUsd)}
                    </div>
                  ) : null}
                </div>

                <div style={{ border: '1px solid var(--rule)', padding: '0.7rem', background: 'var(--bg-panel-subtle)' }}>
                  <div className="kpi-label">Records Compromised</div>
                  <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: '0.2rem' }}>
                    {breach.recordsExposed ? formatInt(breach.recordsExposed) : 'Undisclosed / Device'}
                  </div>
                  <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
                    Period: {breach.yearMonth}
                  </div>
                </div>
              </div>

              {breach.aiMechanism && (
                <div
                  style={{
                    border: '1px solid var(--attr-ai-caused)',
                    borderLeftWidth: '4px',
                    padding: '0.8rem 0.9rem',
                    background: 'var(--bg-panel-subtle)',
                  }}
                >
                  <div
                    className="panel-kicker"
                    style={{ color: 'var(--attr-ai-caused)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <ShieldAlert size={13} aria-hidden="true" />
                    <span>DOCUMENTED AI CAUSATION / SURFACE MECHANISM</span>
                  </div>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', fontWeight: 500 }}>
                    {breach.aiMechanism}
                  </p>
                </div>
              )}

              <div>
                <div className="kpi-label" style={{ marginBottom: '0.35rem' }}>
                  Incident Summary
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--ink-primary)' }}>
                  {breach.summary || 'Public breach record ingested from upstream security telemetry.'}
                </p>
              </div>

              <div>
                <div className="kpi-label" style={{ marginBottom: '0.35rem' }}>
                  Attack Vector &amp; Threat Attribution
                </div>
                  <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                    Entity: <strong>{breach.entity}</strong>
                    {breach.domain ? ` (${breach.domain})` : ''}
                    <br />
                    Vector: <strong>{breach.attackVector}</strong>
                    {breach.threatActor ? (
                      <>
                        {' '}
                        · Attributed Actor: <strong>{breach.threatActor}</strong>
                      </>
                    ) : null}
                  </div>
                </div>

                {breach.spotlights.length > 0 && (
                  <div>
                    <div className="kpi-label" style={{ marginBottom: '0.4rem' }}>
                      Threat Spotlight Tags
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {breach.spotlights.map((sp) => (
                        <span key={sp} className="source-tag" style={{ fontSize: '0.72rem', padding: '0.2rem 0.48rem' }}>
                          {SPOTLIGHT_META[sp].label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {breach.dataClasses.length > 0 && (
                  <div>
                    <div className="kpi-label" style={{ marginBottom: '0.4rem' }}>
                      Compromised Assets &amp; Data Classes
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {breach.dataClasses.map((dc) => (
                        <span key={dc} className="source-tag" style={{ fontSize: '0.72rem', padding: '0.2rem 0.48rem' }}>
                          {dc}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="kpi-label" style={{ marginBottom: '0.4rem' }}>
                    Primary Public Sources &amp; Provenance ({breach.sources.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {breach.sources.map((src) => (
                      <a
                        key={`${src.provider}-${src.url}`}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="advisory-item"
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="mono" style={{ fontWeight: 600, fontSize: '0.76rem' }}>
                            {src.provider} {src.handle ? `(${src.handle})` : ''}
                          </span>
                          <ExternalLink size={13} aria-hidden="true" />
                        </div>
                        <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', wordBreak: 'break-all' }}>
                          {src.url}
                        </span>
                        <span className="mono" style={{ fontSize: '0.67rem', color: 'var(--ink-muted)' }}>
                          Synced: {formatUtcTimestamp(src.fetchedAt)}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
      )}
          </dialog>
        );
}
