import fs from 'node:fs';
import path from 'node:path';
import { classifyFile, type FileCategory } from './classifier-service';
import { computeClutterScore } from './clutter-service';
const log = { info: console.log, error: console.error, warn: console.warn };

// xxhash-addon is a native module — require() for Electron main process compatibility
let XXHash3: any;
try {
  XXHash3 = require('xxhash-addon').XXHash3;
} catch (err) {
  log.warn('xxhash-addon not available, falling back to size-based dedup:', err);
}

export interface ScannedFile {
  id: string;
  path: string;
  name: string;
  extension: string;
  size: number;
  createdAt: number;
  modifiedAt: number;
  accessedAt: number;
  parentDir: string;
  depth: number;
  category: FileCategory;
  clutterScore: number;
  isDuplicate: boolean;
  duplicateGroupId: string | null;
  isDirectory: boolean;
}

export interface ScanProgress {
  phase: 'scanning' | 'classifying' | 'scoring' | 'hashing' | 'done';
  filesScanned: number;
  currentDir: string;
  totalSize: number;
  categoryCounts: Record<string, number>;
  hashProgress?: { done: number; total: number };
}

export interface ScanResults {
  rootPath: string;
  files: ScannedFile[];
  totalFiles: number;
  totalSize: number;
  totalDirs: number;
  categoryCounts: Record<string, number>;
  scanDurationMs: number;
  duplicateGroups: DuplicateGroup[];
  duplicateWastedBytes: number;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: ScannedFile[];
  wastedBytes: number; // size * (files.length - 1)
}

// Directories to always skip
const SKIP_DIRS = new Set([
  'node_modules', '.git', '__pycache__', '.vscode',
  '$RECYCLE.BIN', 'System Volume Information',
  '.Trash', '.DS_Store', 'Thumbs.db',
]);

// Minimum file size to consider for duplicate hashing (skip tiny files)
const MIN_DUP_SIZE = 4096; // 4KB

// Buffer size for streaming hash
const HASH_CHUNK_SIZE = 65536; // 64KB

let scanCancelled = false;

export function cancelScan(): void {
  scanCancelled = true;
}

/**
 * Compute xxHash3 of a file using streaming reads.
 * Returns a hex string hash, or null on read error.
 */
function hashFile(filePath: string): string | null {
  if (!XXHash3) return null;
  try {
    const hasher = new XXHash3(Buffer.alloc(8)); // 8-byte seed
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(HASH_CHUNK_SIZE);
    let bytesRead: number;
    do {
      bytesRead = fs.readSync(fd, buf, 0, HASH_CHUNK_SIZE, null);
      if (bytesRead > 0) {
        hasher.update(buf.subarray(0, bytesRead));
      }
    } while (bytesRead === HASH_CHUNK_SIZE);
    fs.closeSync(fd);
    return hasher.digest().toString('hex');
  } catch {
    return null;
  }
}

export async function scanDirectory(
  rootPath: string,
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanResults> {
  scanCancelled = false;
  const startTime = Date.now();
  const files: ScannedFile[] = [];
  let totalDirs = 0;
  let totalSize = 0;
  const categoryCounts: Record<string, number> = {};

  // Size-based candidate map for duplicate detection
  const sizeMap = new Map<number, ScannedFile[]>();

  const progress: ScanProgress = {
    phase: 'scanning',
    filesScanned: 0,
    currentDir: rootPath,
    totalSize: 0,
    categoryCounts: {},
  };

  // ── Phase 1: Recursive file scan ──
  const dirsToScan: { dir: string; depth: number }[] = [{ dir: rootPath, depth: 0 }];

  while (dirsToScan.length > 0) {
    if (scanCancelled) {
      log.info('Scan cancelled by user');
      break;
    }

    const { dir, depth } = dirsToScan.shift()!;
    progress.currentDir = dir;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      // Permission denied, locked, etc — skip silently
      continue;
    }

    for (const entry of entries) {
      if (scanCancelled) break;

      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          totalDirs++;
          dirsToScan.push({ dir: fullPath, depth: depth + 1 });
        }
        continue;
      }

      if (!entry.isFile()) continue;

      let stat: fs.Stats;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      const category = classifyFile(entry.name, ext, fullPath);

      const scannedFile: ScannedFile = {
        id: `f_${progress.filesScanned}`,
        path: fullPath,
        name: entry.name,
        extension: ext,
        size: stat.size,
        createdAt: stat.birthtimeMs,
        modifiedAt: stat.mtimeMs,
        accessedAt: stat.atimeMs,
        parentDir: dir,
        depth,
        category,
        clutterScore: 0,
        isDuplicate: false,
        duplicateGroupId: null,
        isDirectory: false,
      };

      files.push(scannedFile);
      totalSize += stat.size;

      // Track for duplicate detection — only files above minimum size
      if (stat.size >= MIN_DUP_SIZE) {
        const key = stat.size;
        if (!sizeMap.has(key)) sizeMap.set(key, []);
        sizeMap.get(key)!.push(scannedFile);
      }

      categoryCounts[category] = (categoryCounts[category] || 0) + 1;
      progress.filesScanned++;
      progress.totalSize = totalSize;
      progress.categoryCounts = { ...categoryCounts };

      // Emit progress every 200 files
      if (progress.filesScanned % 200 === 0 && onProgress) {
        onProgress({ ...progress });
      }
    }
  }

  // ── Phase 2: Clutter scoring ──
  progress.phase = 'scoring';
  onProgress?.({ ...progress });

  for (const file of files) {
    file.clutterScore = computeClutterScore(file);
  }

  // ── Phase 3: xxHash duplicate detection ──
  // First filter: only size groups with 2+ files are duplicate candidates
  const candidateGroups: ScannedFile[][] = [];
  for (const [, group] of sizeMap) {
    if (group.length > 1) {
      candidateGroups.push(group);
    }
  }

  const totalToHash = candidateGroups.reduce((sum, g) => sum + g.length, 0);
  const duplicateGroups: DuplicateGroup[] = [];
  let duplicateWastedBytes = 0;

  if (totalToHash > 0 && XXHash3 && !scanCancelled) {
    progress.phase = 'hashing';
    progress.hashProgress = { done: 0, total: totalToHash };
    onProgress?.({ ...progress });

    let hashesCompleted = 0;

    for (const group of candidateGroups) {
      if (scanCancelled) break;

      // Hash each file in this size group
      const hashMap = new Map<string, ScannedFile[]>();

      for (const file of group) {
        if (scanCancelled) break;

        const hash = hashFile(file.path);
        if (hash) {
          if (!hashMap.has(hash)) hashMap.set(hash, []);
          hashMap.get(hash)!.push(file);
        }

        hashesCompleted++;
        progress.hashProgress = { done: hashesCompleted, total: totalToHash };

        // Emit hash progress every 50 files
        if (hashesCompleted % 50 === 0 && onProgress) {
          onProgress({ ...progress });
        }
      }

      // Collect real duplicate groups (same hash = true duplicates)
      for (const [hash, dupFiles] of hashMap) {
        if (dupFiles.length > 1) {
          const groupId = `dup_${hash.substring(0, 12)}`;
          const wastedBytes = dupFiles[0].size * (dupFiles.length - 1);
          duplicateWastedBytes += wastedBytes;

          // Mark files as duplicates
          for (const f of dupFiles) {
            f.isDuplicate = true;
            f.duplicateGroupId = groupId;
          }

          duplicateGroups.push({
            hash,
            size: dupFiles[0].size,
            files: dupFiles,
            wastedBytes,
          });
        }
      }
    }
  } else if (totalToHash > 0 && !XXHash3) {
    // Fallback: size-based duplicate grouping when xxhash is unavailable
    log.warn('Using size-based duplicate detection (xxhash unavailable)');
    for (const group of candidateGroups) {
      const groupId = `size_${group[0].size}`;
      const wastedBytes = group[0].size * (group.length - 1);
      duplicateWastedBytes += wastedBytes;

      for (const f of group) {
        f.isDuplicate = true;
        f.duplicateGroupId = groupId;
      }

      duplicateGroups.push({
        hash: groupId,
        size: group[0].size,
        files: group,
        wastedBytes,
      });
    }
  }

  // Sort duplicate groups by wasted bytes (most wasteful first)
  duplicateGroups.sort((a, b) => b.wastedBytes - a.wastedBytes);

  // ── Done ──
  progress.phase = 'done';
  const scanDurationMs = Date.now() - startTime;

  const results: ScanResults = {
    rootPath,
    files,
    totalFiles: files.length,
    totalSize,
    totalDirs,
    categoryCounts,
    scanDurationMs,
    duplicateGroups,
    duplicateWastedBytes,
  };

  log.info(
    `Scan complete: ${files.length} files, ${totalDirs} dirs, ` +
    `${(totalSize / 1e9).toFixed(2)} GB, ${duplicateGroups.length} duplicate groups ` +
    `(${(duplicateWastedBytes / 1e6).toFixed(1)} MB wasted) in ${scanDurationMs}ms`
  );
  onProgress?.({ ...progress });

  return results;
}
