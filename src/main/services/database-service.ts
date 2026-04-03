/**
 * SQLite database service using better-sqlite3.
 * Manages action history, scan logs, and user preferences.
 */

import path from 'node:path';
import { app } from 'electron';

const log = { info: console.log, error: console.error, warn: console.warn };

let Database: any;
try {
  Database = require('better-sqlite3');
} catch (err) {
  log.error('better-sqlite3 not available:', err);
}

let db: any = null;

// ── Types ──

export interface ActionRecord {
  id: number;
  type: 'delete' | 'archive' | 'move' | 'restore';
  filePath: string;
  originalPath: string;
  quarantinePath: string | null;
  destinationPath: string | null;
  fileSize: number;
  category: string;
  reason: string;
  status: 'completed' | 'undone' | 'failed';
  createdAt: string;
  undoneAt: string | null;
}

export interface ScanRecord {
  id: number;
  rootPath: string;
  totalFiles: number;
  totalSize: number;
  totalDirs: number;
  durationMs: number;
  duplicateGroups: number;
  wastedBytes: number;
  createdAt: string;
}

export interface PreferenceRecord {
  key: string;
  value: string;
}

// ── Initialization ──

export function initDatabase(): void {
  if (!Database) {
    log.warn('SQLite not available — database features disabled');
    return;
  }

  const dbPath = path.join(app.getPath('userData'), 'willdrive.db');
  log.info('[DB] Opening database at:', dbPath);

  db = new Database(dbPath);

  // Enable WAL mode for better concurrent performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS actions (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      type           TEXT NOT NULL CHECK(type IN ('delete', 'archive', 'move', 'restore')),
      file_path      TEXT NOT NULL,
      original_path  TEXT NOT NULL,
      quarantine_path TEXT,
      destination_path TEXT,
      file_size      INTEGER NOT NULL DEFAULT 0,
      category       TEXT NOT NULL DEFAULT 'misc',
      reason         TEXT NOT NULL DEFAULT '',
      status         TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed', 'undone', 'failed')),
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      undone_at      TEXT
    );

    CREATE TABLE IF NOT EXISTS scan_history (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      root_path        TEXT NOT NULL,
      total_files      INTEGER NOT NULL DEFAULT 0,
      total_size       INTEGER NOT NULL DEFAULT 0,
      total_dirs       INTEGER NOT NULL DEFAULT 0,
      duration_ms      INTEGER NOT NULL DEFAULT 0,
      duplicate_groups INTEGER NOT NULL DEFAULT 0,
      wasted_bytes     INTEGER NOT NULL DEFAULT 0,
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS preferences (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_actions_status ON actions(status);
    CREATE INDEX IF NOT EXISTS idx_actions_created ON actions(created_at);
    CREATE INDEX IF NOT EXISTS idx_scan_history_created ON scan_history(created_at);
  `);

  // Insert default preferences if not present
  const insertPref = db.prepare(
    'INSERT OR IGNORE INTO preferences (key, value) VALUES (?, ?)'
  );
  const defaults: [string, string][] = [
    ['skipHiddenFolders', 'true'],
    ['minDuplicateSize', '4096'],
    ['maxScanDepth', '-1'],
    ['minClutterScore', '15'],
    ['ageWeight', '0.25'],
    ['theme', 'dark'],
    ['sidebarCollapsed', 'false'],
  ];
  const insertDefaults = db.transaction(() => {
    for (const [key, value] of defaults) {
      insertPref.run(key, value);
    }
  });
  insertDefaults();

  log.info('[DB] Database initialized successfully');
}

// ── Actions CRUD ──

export function insertAction(action: {
  type: ActionRecord['type'];
  filePath: string;
  originalPath: string;
  quarantinePath?: string;
  destinationPath?: string;
  fileSize: number;
  category: string;
  reason: string;
  status?: ActionRecord['status'];
}): number {
  if (!db) return -1;
  const stmt = db.prepare(`
    INSERT INTO actions (type, file_path, original_path, quarantine_path, destination_path, file_size, category, reason, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    action.type,
    action.filePath,
    action.originalPath,
    action.quarantinePath || null,
    action.destinationPath || null,
    action.fileSize,
    action.category,
    action.reason,
    action.status || 'completed',
  );
  return result.lastInsertRowid as number;
}

export function markActionUndone(id: number): void {
  if (!db) return;
  db.prepare(
    "UPDATE actions SET status = 'undone', undone_at = datetime('now') WHERE id = ?"
  ).run(id);
}

export function markActionFailed(id: number): void {
  if (!db) return;
  db.prepare("UPDATE actions SET status = 'failed' WHERE id = ?").run(id);
}

export function getActions(limit = 100, offset = 0): ActionRecord[] {
  if (!db) return [];
  return db.prepare(`
    SELECT
      id, type, file_path AS filePath, original_path AS originalPath,
      quarantine_path AS quarantinePath, destination_path AS destinationPath,
      file_size AS fileSize, category, reason, status,
      created_at AS createdAt, undone_at AS undoneAt
    FROM actions
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(limit, offset);
}

export function getActionById(id: number): ActionRecord | null {
  if (!db) return null;
  return db.prepare(`
    SELECT
      id, type, file_path AS filePath, original_path AS originalPath,
      quarantine_path AS quarantinePath, destination_path AS destinationPath,
      file_size AS fileSize, category, reason, status,
      created_at AS createdAt, undone_at AS undoneAt
    FROM actions WHERE id = ?
  `).get(id) || null;
}

export function getActionStats(): {
  totalActions: number;
  totalSpaceSaved: number;
  deletions: number;
  archives: number;
  undone: number;
} {
  if (!db) return { totalActions: 0, totalSpaceSaved: 0, deletions: 0, archives: 0, undone: 0 };
  const row = db.prepare(`
    SELECT
      COUNT(*) AS totalActions,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN file_size ELSE 0 END), 0) AS totalSpaceSaved,
      COALESCE(SUM(CASE WHEN type = 'delete' AND status = 'completed' THEN 1 ELSE 0 END), 0) AS deletions,
      COALESCE(SUM(CASE WHEN type = 'archive' AND status = 'completed' THEN 1 ELSE 0 END), 0) AS archives,
      COALESCE(SUM(CASE WHEN status = 'undone' THEN 1 ELSE 0 END), 0) AS undone
    FROM actions
  `).get();
  return row;
}

// ── Scan History ──

export function insertScanRecord(scan: {
  rootPath: string;
  totalFiles: number;
  totalSize: number;
  totalDirs: number;
  durationMs: number;
  duplicateGroups: number;
  wastedBytes: number;
}): number {
  if (!db) return -1;
  const stmt = db.prepare(`
    INSERT INTO scan_history (root_path, total_files, total_size, total_dirs, duration_ms, duplicate_groups, wasted_bytes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    scan.rootPath, scan.totalFiles, scan.totalSize,
    scan.totalDirs, scan.durationMs, scan.duplicateGroups, scan.wastedBytes,
  );
  return result.lastInsertRowid as number;
}

export function getScanHistory(limit = 20): ScanRecord[] {
  if (!db) return [];
  return db.prepare(`
    SELECT
      id, root_path AS rootPath, total_files AS totalFiles,
      total_size AS totalSize, total_dirs AS totalDirs,
      duration_ms AS durationMs, duplicate_groups AS duplicateGroups,
      wasted_bytes AS wastedBytes, created_at AS createdAt
    FROM scan_history
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit);
}

// ── Preferences ──

export function getPreference(key: string): string | null {
  if (!db) return null;
  const row = db.prepare('SELECT value FROM preferences WHERE key = ?').get(key) as any;
  return row ? row.value : null;
}

export function setPreference(key: string, value: string): void {
  if (!db) return;
  db.prepare(
    'INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)'
  ).run(key, value);
}

export function getAllPreferences(): Record<string, string> {
  if (!db) return {};
  const rows = db.prepare('SELECT key, value FROM preferences').all() as any[];
  const prefs: Record<string, string> = {};
  for (const row of rows) {
    prefs[row.key] = row.value;
  }
  return prefs;
}

// ── Cleanup ──

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    log.info('[DB] Database closed');
  }
}
