/**
 * Clutter scoring engine.
 * Produces a 0-100 score indicating how likely a file is to be clutter.
 * Higher score = more likely to be clutter / safe to clean up.
 */

import type { ScannedFile } from './scanner-service';

interface ClutterSignal {
  name: string;
  score: number;  // 0-100 contribution
  weight: number; // 0-1 importance
  reason: string;
}

const DAY_MS = 86_400_000;
const MONTH_MS = DAY_MS * 30;
const YEAR_MS = DAY_MS * 365;

// Filename patterns that suggest clutter
const CLUTTER_NAME_PATTERNS = [
  { pattern: /^untitled/i, score: 40, reason: 'Unnamed file' },
  { pattern: /^new folder/i, score: 30, reason: 'Default folder name' },
  { pattern: /copy\s*(\(\d+\))?/i, score: 35, reason: 'Appears to be a copy' },
  { pattern: /\(\d+\)\.\w+$/, score: 25, reason: 'Numbered duplicate name' },
  { pattern: /^~\$/, score: 60, reason: 'Office temporary file' },
  { pattern: /\.tmp$/i, score: 70, reason: 'Temporary file' },
  { pattern: /\.bak$/i, score: 50, reason: 'Backup file' },
  { pattern: /\.log$/i, score: 45, reason: 'Log file' },
  { pattern: /\.crdownload$/i, score: 80, reason: 'Incomplete download' },
  { pattern: /\.part$/i, score: 75, reason: 'Partial download' },
  { pattern: /thumbs\.db/i, score: 90, reason: 'Windows thumbnail cache' },
  { pattern: /desktop\.ini/i, score: 85, reason: 'Windows folder config' },
  { pattern: /_FINAL[_\s]/i, score: 20, reason: 'May be superseded version' },
  { pattern: /old[_\s-]/i, score: 15, reason: 'Labeled as old' },
];

// Categories inherently associated with clutter
const CATEGORY_CLUTTER_BIAS: Record<string, number> = {
  temp: 60,
  shortcuts: 15,
  installers: 25,
  system: 5,
  misc: 20,
  screenshots: 10,
};

export function computeClutterScore(file: ScannedFile): number {
  const now = Date.now();
  const signals: ClutterSignal[] = [];

  // ── Signal 1: File age (last accessed) ──
  const daysSinceAccess = (now - file.accessedAt) / DAY_MS;
  if (daysSinceAccess > 365 * 2) {
    signals.push({ name: 'old_access', score: 50, weight: 0.25, reason: `Not accessed in ${Math.floor(daysSinceAccess / 365)} years` });
  } else if (daysSinceAccess > 365) {
    signals.push({ name: 'old_access', score: 35, weight: 0.25, reason: 'Not accessed in over a year' });
  } else if (daysSinceAccess > 180) {
    signals.push({ name: 'old_access', score: 20, weight: 0.25, reason: `Not accessed in ${Math.floor(daysSinceAccess / 30)} months` });
  } else if (daysSinceAccess > 90) {
    signals.push({ name: 'old_access', score: 10, weight: 0.25, reason: 'Not accessed in 3+ months' });
  }

  // ── Signal 2: File age (last modified) ──
  const daysSinceModified = (now - file.modifiedAt) / DAY_MS;
  if (daysSinceModified > 365 * 3) {
    signals.push({ name: 'old_modified', score: 30, weight: 0.15, reason: `Not modified in ${Math.floor(daysSinceModified / 365)} years` });
  } else if (daysSinceModified > 365) {
    signals.push({ name: 'old_modified', score: 15, weight: 0.15, reason: 'Not modified in over a year' });
  }

  // ── Signal 3: Category bias ──
  const catBias = CATEGORY_CLUTTER_BIAS[file.category] ?? 0;
  if (catBias > 0) {
    signals.push({ name: 'category', score: catBias, weight: 0.20, reason: `File type (${file.category}) is often clutter` });
  }

  // ── Signal 4: Filename patterns ──
  for (const { pattern, score, reason } of CLUTTER_NAME_PATTERNS) {
    if (pattern.test(file.name)) {
      signals.push({ name: 'name_pattern', score, weight: 0.20, reason });
      break; // Only count strongest match
    }
  }

  // ── Signal 5: Location context ──
  const lowerPath = file.parentDir.toLowerCase();
  if (lowerPath.includes('downloads') || lowerPath.includes('download')) {
    const daysSinceCreated = (now - file.createdAt) / DAY_MS;
    if (daysSinceCreated > 90) {
      signals.push({ name: 'download_old', score: 30, weight: 0.15, reason: 'Old file in Downloads folder' });
    }
  }
  if (lowerPath.includes('desktop')) {
    signals.push({ name: 'desktop', score: 15, weight: 0.10, reason: 'File on Desktop' });
  }
  if (lowerPath.includes('temp') || lowerPath.includes('tmp')) {
    signals.push({ name: 'temp_dir', score: 40, weight: 0.15, reason: 'Located in temporary directory' });
  }

  // ── Signal 6: Empty/tiny files ──
  if (file.size === 0) {
    signals.push({ name: 'zero_size', score: 50, weight: 0.10, reason: 'Empty file (0 bytes)' });
  } else if (file.size < 100) {
    signals.push({ name: 'tiny', score: 20, weight: 0.05, reason: 'Very small file' });
  }

  // ── Compute weighted score ──
  if (signals.length === 0) return 0;

  let weightedSum = 0;
  let totalWeight = 0;
  for (const signal of signals) {
    weightedSum += signal.score * signal.weight;
    totalWeight += signal.weight;
  }

  // Normalize to 0-100
  const rawScore = totalWeight > 0 ? weightedSum / totalWeight : 0;
  return Math.min(100, Math.round(rawScore));
}

/** Get human-readable reasons for a clutter score */
export function getClutterReasons(file: ScannedFile): string[] {
  const now = Date.now();
  const reasons: string[] = [];
  const daysSinceAccess = (now - file.accessedAt) / DAY_MS;

  if (daysSinceAccess > 365) {
    reasons.push(`Not accessed in ${Math.floor(daysSinceAccess / 365)} year(s)`);
  } else if (daysSinceAccess > 90) {
    reasons.push(`Not accessed in ${Math.floor(daysSinceAccess / 30)} months`);
  }

  for (const { pattern, reason } of CLUTTER_NAME_PATTERNS) {
    if (pattern.test(file.name)) {
      reasons.push(reason);
      break;
    }
  }

  if (file.size === 0) reasons.push('Empty file');

  const lowerPath = file.parentDir.toLowerCase();
  if (lowerPath.includes('downloads')) reasons.push('In Downloads folder');
  if (lowerPath.includes('temp')) reasons.push('In temp directory');

  return reasons;
}
