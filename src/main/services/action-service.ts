/**
 * Action engine — quarantine-based file operations with full undo.
 * 
 * Design:
 * - "Delete" moves files to quarantine (never truly deletes in Phase 2)
 * - "Archive" moves files to a dedicated archive folder
 * - Every action is logged to SQLite for undo/history
 * - Undo restores files to their original location
 */

import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import {
  insertAction,
  markActionUndone,
  markActionFailed,
  getActionById,
  type ActionRecord,
} from './database-service';

const log = { info: console.log, error: console.error, warn: console.warn };

// Quarantine directory in app data (never visible to user by default)
const QUARANTINE_DIR = path.join(app.getPath('userData'), 'quarantine');
const ARCHIVE_DIR = path.join(app.getPath('userData'), 'archive');

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Generate a unique quarantine path to avoid collisions.
 * Format: quarantine/<timestamp>_<original-filename>
 */
function getQuarantinePath(originalPath: string): string {
  ensureDir(QUARANTINE_DIR);
  const basename = path.basename(originalPath);
  const timestamp = Date.now();
  const safeName = `${timestamp}_${basename}`;
  return path.join(QUARANTINE_DIR, safeName);
}

function getArchivePath(originalPath: string): string {
  ensureDir(ARCHIVE_DIR);
  const basename = path.basename(originalPath);
  const timestamp = Date.now();
  const safeName = `${timestamp}_${basename}`;
  return path.join(ARCHIVE_DIR, safeName);
}

// ── Action Results ──

export interface ActionResult {
  success: boolean;
  actionId: number;
  error?: string;
}

// ── Execute Actions ──

/**
 * "Delete" a file — moves it to quarantine for safe undo.
 */
export function executeDelete(
  filePath: string,
  fileSize: number,
  category: string,
  reason: string,
): ActionResult {
  try {
    if (!fs.existsSync(filePath)) {
      return { success: false, actionId: -1, error: 'File not found' };
    }

    const quarantinePath = getQuarantinePath(filePath);

    // Move to quarantine (rename is atomic on same filesystem, copy+delete for cross-fs)
    try {
      fs.renameSync(filePath, quarantinePath);
    } catch {
      // Cross-filesystem — copy then delete
      fs.copyFileSync(filePath, quarantinePath);
      fs.unlinkSync(filePath);
    }

    const actionId = insertAction({
      type: 'delete',
      filePath,
      originalPath: filePath,
      quarantinePath,
      fileSize,
      category,
      reason,
    });

    log.info(`[Action] Deleted (quarantined): ${filePath} → ${quarantinePath}`);
    return { success: true, actionId };
  } catch (err: any) {
    log.error(`[Action] Delete failed for ${filePath}:`, err.message);
    return { success: false, actionId: -1, error: err.message };
  }
}

/**
 * Archive a file — moves it to the archive folder.
 */
export function executeArchive(
  filePath: string,
  fileSize: number,
  category: string,
  reason: string,
): ActionResult {
  try {
    if (!fs.existsSync(filePath)) {
      return { success: false, actionId: -1, error: 'File not found' };
    }

    const archivePath = getArchivePath(filePath);

    try {
      fs.renameSync(filePath, archivePath);
    } catch {
      fs.copyFileSync(filePath, archivePath);
      fs.unlinkSync(filePath);
    }

    const actionId = insertAction({
      type: 'archive',
      filePath,
      originalPath: filePath,
      quarantinePath: archivePath,
      fileSize,
      category,
      reason,
    });

    log.info(`[Action] Archived: ${filePath} → ${archivePath}`);
    return { success: true, actionId };
  } catch (err: any) {
    log.error(`[Action] Archive failed for ${filePath}:`, err.message);
    return { success: false, actionId: -1, error: err.message };
  }
}

/**
 * Move a file to a specific destination.
 */
export function executeMove(
  filePath: string,
  destinationDir: string,
  fileSize: number,
  category: string,
  reason: string,
): ActionResult {
  try {
    if (!fs.existsSync(filePath)) {
      return { success: false, actionId: -1, error: 'File not found' };
    }

    ensureDir(destinationDir);
    const destPath = path.join(destinationDir, path.basename(filePath));

    try {
      fs.renameSync(filePath, destPath);
    } catch {
      fs.copyFileSync(filePath, destPath);
      fs.unlinkSync(filePath);
    }

    const actionId = insertAction({
      type: 'move',
      filePath,
      originalPath: filePath,
      destinationPath: destPath,
      fileSize,
      category,
      reason,
    });

    log.info(`[Action] Moved: ${filePath} → ${destPath}`);
    return { success: true, actionId };
  } catch (err: any) {
    log.error(`[Action] Move failed for ${filePath}:`, err.message);
    return { success: false, actionId: -1, error: err.message };
  }
}

/**
 * Undo an action — restore the file to its original location.
 */
export function undoAction(actionId: number): ActionResult {
  try {
    const action = getActionById(actionId);
    if (!action) {
      return { success: false, actionId, error: 'Action not found' };
    }

    if (action.status !== 'completed') {
      return { success: false, actionId, error: `Cannot undo action with status: ${action.status}` };
    }

    // Determine source of the backed-up file
    let sourcePath: string | null = null;
    if (action.type === 'delete' || action.type === 'archive') {
      sourcePath = action.quarantinePath;
    } else if (action.type === 'move') {
      sourcePath = action.destinationPath;
    }

    if (!sourcePath || !fs.existsSync(sourcePath)) {
      markActionFailed(actionId);
      return { success: false, actionId, error: 'Backup file not found — cannot undo' };
    }

    // Ensure original directory exists
    const originalDir = path.dirname(action.originalPath);
    ensureDir(originalDir);

    // Restore the file
    try {
      fs.renameSync(sourcePath, action.originalPath);
    } catch {
      fs.copyFileSync(sourcePath, action.originalPath);
      fs.unlinkSync(sourcePath);
    }

    markActionUndone(actionId);

    log.info(`[Action] Undone: restored ${action.originalPath} from ${sourcePath}`);
    return { success: true, actionId };
  } catch (err: any) {
    log.error(`[Action] Undo failed for action ${actionId}:`, err.message);
    markActionFailed(actionId);
    return { success: false, actionId, error: err.message };
  }
}

/**
 * Execute a batch of actions (for bulk operations).
 * Returns results for each file.
 */
export function executeBatch(
  operations: Array<{
    action: 'delete' | 'archive';
    filePath: string;
    fileSize: number;
    category: string;
    reason: string;
  }>,
): ActionResult[] {
  const results: ActionResult[] = [];

  for (const op of operations) {
    let result: ActionResult;
    if (op.action === 'delete') {
      result = executeDelete(op.filePath, op.fileSize, op.category, op.reason);
    } else {
      result = executeArchive(op.filePath, op.fileSize, op.category, op.reason);
    }
    results.push(result);
  }

  log.info(`[Action] Batch complete: ${results.filter(r => r.success).length}/${operations.length} succeeded`);
  return results;
}

/**
 * Get quarantine stats.
 */
export function getQuarantineStats(): { totalFiles: number; totalSize: number } {
  try {
    ensureDir(QUARANTINE_DIR);
    const entries = fs.readdirSync(QUARANTINE_DIR);
    let totalSize = 0;
    for (const entry of entries) {
      try {
        const stat = fs.statSync(path.join(QUARANTINE_DIR, entry));
        totalSize += stat.size;
      } catch { /* skip */ }
    }
    return { totalFiles: entries.length, totalSize };
  } catch {
    return { totalFiles: 0, totalSize: 0 };
  }
}

/**
 * Permanently purge quarantine (clear all quarantined files).
 * This is irreversible!
 */
export function purgeQuarantine(): { purgedFiles: number; freedBytes: number } {
  try {
    ensureDir(QUARANTINE_DIR);
    const entries = fs.readdirSync(QUARANTINE_DIR);
    let freedBytes = 0;

    for (const entry of entries) {
      const fullPath = path.join(QUARANTINE_DIR, entry);
      try {
        const stat = fs.statSync(fullPath);
        freedBytes += stat.size;
        fs.unlinkSync(fullPath);
      } catch { /* skip */ }
    }

    log.info(`[Action] Purged quarantine: ${entries.length} files, ${(freedBytes / 1e6).toFixed(1)} MB freed`);
    return { purgedFiles: entries.length, freedBytes };
  } catch {
    return { purgedFiles: 0, freedBytes: 0 };
  }
}
