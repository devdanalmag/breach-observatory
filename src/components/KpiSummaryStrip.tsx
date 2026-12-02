import { GENAI_INFLECTION_YM, type NormalizedBreach } from '../../shared/types.js';
import { formatInt, formatRecordsCompact, formatUsdCompact } from '../utils/format.js';

interface KpiSummaryStripProps {
  breaches: NormalizedBreach[];
  liveCounts: {
    cisaKevTotal: number;
    sec8kItem105Total: number;
    nvdAiCvesTotal: number;
    ransomwareRecentTotal: number;
    ransomwherePaidUsdTotal: number;
    mediaAndSocialArticles: number;
    darkwebSignalsTotal: number;
  };
}

export function KpiSummaryStrip({ breaches, liveCounts }: KpiSummaryStripProps) {
  let totalLoss = 0;
  let totalRecovered = 0;
  let totalRecords = 0;
  let preAiCount = 0;
  let aiEraCount = 0;
  let aiCausedCount = 0;
  let aiCausedLoss = 0;
  let aiSystemCount = 0;
  let walletAndMobileCount = 0;
  let tier1Count = 0;

  for (const b of breaches) {
    totalLoss += b.financialLossUsd ?? 0;
    totalRecovered += b.fundsRecoveredUsd ?? 0;
    totalRecords += b.recordsExposed ?? 0;

    if (b.yearMonth < GENAI_INFLECTION_YM) preAiCount += 1;
    else aiEraCount += 1;

    if (b.aiAttribution === 'ai_caused_attack') {
      aiCausedCount += 1;
      aiCausedLoss += b.financialLossUsd ?? 0;
    } else if (b.aiAttribution === 'ai_system_exposure') {
      aiSystemCount += 1;
    }

    if (
      b.sector === 'mobile_hardware' ||
      b.spotlights.includes('hardware_wallet') ||
      b.spotlights.includes('iphone_mobile')
    ) {
      walletAndMobileCount += 1;
    }
    if (b.evidenceTier === 'tier_1_confirmed') tier1Count += 1;
  }

  return (
    <section className="kpi-strip" aria-label="Key security breach indicators">
      <div className="kpi-cell">
        <span className="kpi-label">Cataloged Public Breaches</span>
        <span className="kpi-value">{formatInt(breaches.length)}</span>
        <span className="kpi-sub mono">
          Pre-AI: {formatInt(preAiCount)} · AI Era: {formatInt(aiEraCount)} · T1: {formatInt(tier1Count)}
        </span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">Documented Financial Loss</span>
        <span className="kpi-value">{formatUsdCompact(totalLoss)}</span>
        <span className="kpi-sub mono">
          On-Chain Ransom Paid: {formatUsdCompact(liveCounts.ransomwherePaidUsdTotal)} · Recov: {formatUsdCompact(totalRecovered)}
        </span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">Compromised Records</span>
        <span className="kpi-value">{formatRecordsCompact(totalRecords)}</span>
        <span className="kpi-sub mono">
          iOS, Mobile &amp; Hardware Wallets: {formatInt(walletAndMobileCount)}
        </span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">Caused by AI (Weaponized)</span>
        <span className="kpi-value vermilion">{formatInt(aiCausedCount)}</span>
        <span className="kpi-sub mono">
          {formatUsdCompact(aiCausedLoss)} · Deepfake, Agents, DarkSword, OCR
        </span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">Due to AI + Live OSINT Wire</span>
        <span className="kpi-value teal">{formatInt(aiSystemCount)}</span>
        <span className="kpi-sub mono">
          Media/X Wire: {formatInt(liveCounts.mediaAndSocialArticles)} · Dark-Web OSINT: {formatInt(liveCounts.darkwebSignalsTotal)}
        </span>
      </div>
    </section>
  );
}
