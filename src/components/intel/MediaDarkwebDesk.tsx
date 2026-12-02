import { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import {
  EVIDENCE_META,
  SECTOR_META,
  SPOTLIGHT_META,
  type IntelChannel,
  type LiveIntelItem,
  type ThreatSpotlight,
} from '../../../shared/types.js';
import { formatInt } from '../../utils/format.js';

interface MediaDarkwebDeskProps {
  items: LiveIntelItem[];
  onCrossReferenceEntity: (query: string) => void;
}

type ChannelTab = 'all' | IntelChannel;

const CHANNEL_LABELS: Record<ChannelTab, string> = {
  all: 'All Sources',
  x_social: 'X / Twitter & Researchers',
  darkweb_osint: 'Dark-Web & BTC OSINT',
  investigative_media: 'Investigative Media & News',
  gov_supply_chain: 'Gov KEV, SEC & Supply-Chain',
};

const DESK_SPOTLIGHTS: Array<ThreatSpotlight | 'ai_only'> = [
  'hardware_wallet',
  'iphone_mobile',
  'darkweb_extortion',
  'x_researcher',
  'deepfake',
  'autonomous_agent',
  'ai_only',
];

export function MediaDarkwebDesk({
  items,
  onCrossReferenceEntity,
}: MediaDarkwebDeskProps) {
  const [channel, setChannel] = useState<ChannelTab>('all');
  const [topic, setTopic] = useState<ThreatSpotlight | 'ai_only' | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (channel !== 'all' && item.channel !== channel) return false;
      if (topic === 'ai_only' && !item.aiRelated) return false;
      if (topic && topic !== 'ai_only' && !item.spotlights.includes(topic)) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${item.entity} ${item.authorOrGroup ?? ''} ${item.provider}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [channel, items, query, topic]);

  return (
    <section className="panel" aria-labelledby="intel-desk-title">
      <div className="panel-header">
        <div className="panel-title-group">
          <span className="panel-kicker">
            MULTI-CHANNEL OSINT &amp; INVESTIGATIVE NEWSROOM ({formatInt(filtered.length)} SIGNALS)
          </span>
          <h2 id="intel-desk-title" className="panel-title">
            Live X / Researcher Wire, Dark-Web OSINT &amp; Investigative Media Desk
          </h2>
          <p className="panel-subtitle">
            Aggregates live X/Twitter security researcher alerts (@zachxbt, @PeckShieldAlert, @SlowMist_Team, Citizen Lab), 404 Media, BleepingComputer, The Record, KrebsOnSecurity, Rekt.news, GDELT 2.0, Hacker News, r/netsec, GitHub Malware, Ransomware.live, Ransomwhere BTC, and abuse.ch.
          </p>
        </div>

        <div className="search-wrap">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            className="search-input"
            placeholder="Filter articles, @handles, CVEs…"
            aria-label="Search live media and dark-web intelligence"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="segmented-group" role="group" aria-label="Intelligence channel filter">
          {(Object.keys(CHANNEL_LABELS) as ChannelTab[]).map((ch) => (
            <button
              key={ch}
              type="button"
              className="segmented-btn mono"
              aria-pressed={channel === ch}
              onClick={() => setChannel(ch)}
            >
              {CHANNEL_LABELS[ch]}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          <button
            type="button"
            className="spotlight-pill"
            aria-pressed={topic === null}
            onClick={() => setTopic(null)}
          >
            All Topics
          </button>
          {DESK_SPOTLIGHTS.map((sp) => (
            <button
              key={sp}
              type="button"
              className="spotlight-pill"
              aria-pressed={topic === sp}
              onClick={() => setTopic(topic === sp ? null : sp)}
            >
              {sp === 'ai_only' ? 'AI-Related Only' : SPOTLIGHT_META[sp].label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--ink-muted)' }} className="mono">
          No live intelligence items match your active channel/topic filter.
        </div>
      ) : (
        <div className="intel-desk-grid">
          {filtered.slice(0, 90).map((item) => {
            const tier = EVIDENCE_META[item.evidenceTier];
            const sec = SECTOR_META[item.sector];

            return (
              <article key={item.id} className="intel-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: '0.69rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                      {item.provider} · {item.date}
                    </span>
                    <span className={`tier-badge ${tier.badgeClass}`}>{tier.shortLabel}</span>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{
                      color: 'var(--ink-primary)',
                      textDecoration: 'none',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      lineHeight: 1.35,
                    }}
                  >
                    {item.title}
                  </a>

                  <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
                    {item.summary}
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', paddingTop: '0.45rem', borderTop: '1px solid var(--rule)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', alignItems: 'center' }}>
                    <span className="source-tag">{sec.shortLabel}</span>
                    {item.authorOrGroup && (
                      <span className="source-tag" style={{ fontWeight: 600 }}>
                        {item.authorOrGroup}
                      </span>
                    )}
                    {item.aiRelated && (
                      <span className="attr-badge ai_caused_attack" style={{ fontSize: '0.62rem', padding: '0.08rem 0.35rem' }}>
                        AI SIGNAL
                      </span>
                    )}
                    {item.spotlights.slice(0, 3).map((sp) => (
                      <span key={sp} className="source-tag">
                        {SPOTLIGHT_META[sp].label}
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => onCrossReferenceEntity(item.entity.split(' ')[0])}
                    >
                      Search Ledger
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="mono"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.28rem',
                        fontSize: '0.72rem',
                        color: 'var(--ink-primary)',
                        textDecoration: 'none',
                        fontWeight: 600,
                      }}
                    >
                      <span>Open Source</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
