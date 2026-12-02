import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ObservatoryPayload } from '../shared/types.js';

const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'chronicle-cache')
  : path.resolve(process.cwd(), '.cache');
const SQLITE_PATH = path.join(CACHE_DIR, 'chronicle-v2.sqlite');
const JSON_FALLBACK_PATH = path.join(CACHE_DIR, 'observatory-v2-snapshot.json');

interface SnapshotRecord {
  payload: ObservatoryPayload;
  savedAt: number;
  engine: string;
}

export async function saveObservatorySnapshot(payload: ObservatoryPayload): Promise<string> {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const savedAt = Date.now();

  try {
    // Node 22.5+ / Node 24 native built-in SQLite engine (zero native C++ build dependencies)
    const sqliteMod = (await import('node:sqlite')) as {
      DatabaseSync: new (filename: string) => {
        exec: (sql: string) => void;
        prepare: (sql: string) => {
          run: (...args: unknown[]) => void;
          get: (...args: unknown[]) => Record<string, unknown> | undefined;
        };
        close: () => void;
      };
    };

    const db = new sqliteMod.DatabaseSync(SQLITE_PATH);
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS snapshots (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          saved_at INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS archived_breaches (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          sector TEXT NOT NULL,
          ai_attribution TEXT NOT NULL,
          evidence_tier TEXT NOT NULL,
          entity TEXT NOT NULL,
          title TEXT NOT NULL,
          loss_usd REAL,
          records_exposed REAL,
          raw_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS archived_intel (
          id TEXT PRIMARY KEY,
          published_at TEXT NOT NULL,
          provider TEXT NOT NULL,
          channel TEXT NOT NULL,
          title TEXT NOT NULL,
          url TEXT NOT NULL,
          raw_json TEXT NOT NULL
        );
      `);

      const enriched: ObservatoryPayload = {
        ...payload,
        storageEngine: 'node:sqlite (chronicle-v2.sqlite)',
      };

      db.prepare(
        `INSERT INTO snapshots (id, saved_at, payload_json)
         VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET saved_at = excluded.saved_at, payload_json = excluded.payload_json`,
      ).run(savedAt, JSON.stringify(enriched));

      const upsertBreach = db.prepare(`
        INSERT INTO archived_breaches (id, date, sector, ai_attribution, evidence_tier, entity, title, loss_usd, records_exposed, raw_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          loss_usd = COALESCE(excluded.loss_usd, archived_breaches.loss_usd),
          records_exposed = COALESCE(excluded.records_exposed, archived_breaches.records_exposed),
          raw_json = excluded.raw_json
      `);

      db.exec('BEGIN');
      for (const b of enriched.breaches.slice(0, 3500)) {
        upsertBreach.run(
          b.id,
          b.date,
          b.sector,
          b.aiAttribution,
          b.evidenceTier,
          b.entity,
          b.title,
          b.financialLossUsd,
          b.recordsExposed,
          JSON.stringify(b),
        );
      }

      const upsertIntel = db.prepare(`
        INSERT INTO archived_intel (id, published_at, provider, channel, title, url, raw_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET published_at = excluded.published_at, raw_json = excluded.raw_json
      `);

      for (const item of enriched.intelFeed) {
        upsertIntel.run(
          item.id,
          item.publishedAt,
          item.provider,
          item.channel,
          item.title,
          item.url,
          JSON.stringify(item),
        );
      }
      db.exec('COMMIT');

      return 'node:sqlite (chronicle-v2.sqlite)';
    } finally {
      db.close();
    }
  } catch {
    const fallbackPayload: ObservatoryPayload = {
      ...payload,
      storageEngine: 'fs-json (observatory-v2-snapshot.json)',
    };
    await fs.writeFile(
      JSON_FALLBACK_PATH,
      JSON.stringify({ payload: fallbackPayload, savedAt }),
      'utf-8',
    );
    return 'fs-json (observatory-v2-snapshot.json)';
  }
}

export async function loadObservatorySnapshot(): Promise<SnapshotRecord | null> {
  if (fsSync.existsSync(SQLITE_PATH)) {
    try {
      const sqliteMod = (await import('node:sqlite')) as {
        DatabaseSync: new (filename: string) => {
          prepare: (sql: string) => {
            get: () => { saved_at?: number; payload_json?: string } | undefined;
          };
          close: () => void;
        };
      };
      const db = new sqliteMod.DatabaseSync(SQLITE_PATH);
      try {
        const row = db
          .prepare('SELECT saved_at, payload_json FROM snapshots WHERE id = 1')
          .get();
        if (row?.payload_json && typeof row.saved_at === 'number') {
          const payload = JSON.parse(row.payload_json) as ObservatoryPayload;
          if (payload.breaches?.length > 0) {
            return {
              payload,
              savedAt: row.saved_at,
              engine: 'node:sqlite (chronicle-v2.sqlite)',
            };
          }
        }
      } finally {
        db.close();
      }
    } catch {
      // Fallback to JSON
    }
  }

  try {
    const raw = await fs.readFile(JSON_FALLBACK_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as { payload: ObservatoryPayload; savedAt: number };
    if (parsed?.payload?.breaches?.length > 0) {
      return {
        payload: parsed.payload,
        savedAt: parsed.savedAt,
        engine: 'fs-json (observatory-v2-snapshot.json)',
      };
    }
  } catch {
    // Ignore
  }

  return null;
}
