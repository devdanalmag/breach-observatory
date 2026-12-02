import type { NormalizedBreach } from '../../shared/types.js';

const compactUsdFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});

const fullUsdFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const compactNumFmt = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

const intFmt = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

const utcTimestampFmt = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
  hour12: false,
});

export function formatUsdCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || val <= 0) return '—';
  return compactUsdFmt.format(val);
}

export function formatUsdFull(val: number | null | undefined): string {
  if (val === null || val === undefined || val <= 0) return 'Undisclosed';
  return fullUsdFmt.format(val);
}

export function formatRecordsCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || val <= 0) return '—';
  return compactNumFmt.format(val);
}

export function formatInt(val: number): string {
  return intFmt.format(val);
}

export function formatUtcTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${utcTimestampFmt.format(d)} UTC`;
}

export function downloadBreachesCsv(breaches: NormalizedBreach[], filename: string): void {
  const headers = [
    'Date',
    'YearMonth',
    'Title',
    'Entity',
    'Sector',
    'AI_Attribution',
    'AI_Mechanism',
    'Attack_Vector',
    'Financial_Loss_USD',
    'Funds_Recovered_USD',
    'Records_Exposed',
    'Country',
    'Sources',
  ];

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const rows = breaches.map((b) =>
    [
      b.date,
      b.yearMonth,
      b.title,
      b.entity,
      b.sector,
      b.aiAttribution,
      b.aiMechanism ?? '',
      b.attackVector,
      b.financialLossUsd ?? '',
      b.fundsRecoveredUsd ?? '',
      b.recordsExposed ?? '',
      b.country ?? '',
      b.sources.map((s) => `${s.provider}:${s.url}`).join(' | '),
    ]
      .map(escapeCsv)
      .join(','),
  );

  const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, filename);
}

export function downloadBreachesJson(breaches: NormalizedBreach[], filename: string): void {
  const blob = new Blob([JSON.stringify(breaches, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
