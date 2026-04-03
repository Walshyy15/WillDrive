import React, { useState } from 'react';
import type { ScannedFile } from '../store';
import { formatBytes, timeAgo, CATEGORY_ICONS, getConfidenceLevel } from '../utils';

export type RecommendationAction = 'archive' | 'delete' | 'move' | 'keep' | 'review';

export interface Recommendation {
  file: ScannedFile;
  action: RecommendationAction;
  reasons: string[];
  primaryReason: string;
}

/** Generate a recommendation from a scanned file */
export function generateRecommendation(file: ScannedFile): Recommendation | null {
  if (file.clutterScore < 15) return null;

  const now = Date.now();
  const daysSinceAccess = (now - file.accessedAt) / 86_400_000;
  const daysSinceModified = (now - file.modifiedAt) / 86_400_000;
  const reasons: string[] = [];
  let primaryReason = '';
  let action: RecommendationAction = 'review';

  // Determine primary reason and action
  if (file.isDuplicate) {
    primaryReason = 'This file is an exact duplicate of another file on your drive.';
    reasons.push('Duplicate detected by content hash');
    action = file.clutterScore >= 50 ? 'delete' : 'review';
  } else if (file.category === 'temp') {
    primaryReason = 'This appears to be a temporary or cache file.';
    reasons.push('File type is commonly auto-generated');
    action = 'delete';
  } else if (file.category === 'installers' && daysSinceAccess > 90) {
    primaryReason = `This installer hasn't been accessed in ${Math.floor(daysSinceAccess / 30)} months and the software is commonly available for re-download.`;
    reasons.push('Old installer file');
    action = 'archive';
  } else if (daysSinceAccess > 365 * 2) {
    primaryReason = `This file hasn't been accessed in ${Math.floor(daysSinceAccess / 365)} years.`;
    reasons.push('Very old file');
    action = file.clutterScore >= 50 ? 'archive' : 'review';
  } else if (daysSinceAccess > 365) {
    primaryReason = 'This file hasn\'t been opened in over a year.';
    reasons.push('Not accessed in 12+ months');
    action = 'review';
  } else if (daysSinceModified > 365 && file.size === 0) {
    primaryReason = 'This is an empty file that hasn\'t been modified in over a year.';
    reasons.push('Empty file');
    action = 'delete';
  } else {
    primaryReason = 'This file may be clutter based on its location and characteristics.';
    action = 'review';
  }

  // Supporting reasons
  if (daysSinceAccess > 90 && !reasons.includes('Very old file') && !reasons.includes('Not accessed in 12+ months')) {
    reasons.push(`Not accessed in ${Math.floor(daysSinceAccess / 30)} months`);
  }
  if (file.size === 0) {
    reasons.push('Empty file (0 bytes)');
  }
  const lowerPath = file.parentDir.toLowerCase();
  if (lowerPath.includes('downloads') || lowerPath.includes('download')) {
    reasons.push('Located in Downloads folder');
  }
  if (lowerPath.includes('desktop')) {
    reasons.push('Located on Desktop');
  }
  if (lowerPath.includes('temp') || lowerPath.includes('tmp')) {
    reasons.push('In temporary directory');
  }
  if (/copy\s*(\(\d+\))?/i.test(file.name)) {
    reasons.push('Filename suggests this is a copy');
  }
  if (/\(\d+\)\.\w+$/.test(file.name)) {
    reasons.push('Numbered duplicate filename');
  }

  return { file, action, reasons, primaryReason };
}

/** Get label for a recommendation action */
function getActionLabel(action: RecommendationAction): { text: string; icon: string; cssClass: string } {
  switch (action) {
    case 'archive': return { text: 'Archive', icon: '📦', cssClass: 'action-archive' };
    case 'delete': return { text: 'Delete', icon: '🗑️', cssClass: 'action-delete' };
    case 'move': return { text: 'Move', icon: '📁', cssClass: 'action-move' };
    case 'keep': return { text: 'Keep', icon: '✅', cssClass: 'action-keep' };
    case 'review': return { text: 'Review', icon: '👁', cssClass: 'action-review' };
  }
}

interface RecommendationCardProps {
  recommendation: Recommendation;
  onAccept?: (rec: Recommendation) => void;
  onReject?: (rec: Recommendation) => void;
  onDismiss?: (rec: Recommendation) => void;
}

export function RecommendationCard({ recommendation, onAccept, onReject, onDismiss }: RecommendationCardProps) {
  const { file, action, reasons, primaryReason } = recommendation;
  const confidence = getConfidenceLevel(file.clutterScore);
  const actionInfo = getActionLabel(action);
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className={`recommendation-card ${actionInfo.cssClass}`}>
      {/* Header with confidence and action */}
      <div className="rec-header">
        <div className="rec-confidence" style={{ color: confidence.color }}>
          <span className="rec-dots">{confidence.dots}</span>
          <span className="rec-confidence-pct">{file.clutterScore}%</span>
          <span className="rec-confidence-label">{confidence.label}</span>
        </div>
        <span className={`rec-action-badge ${actionInfo.cssClass}`}>
          {actionInfo.icon} {actionInfo.text}
        </span>
      </div>

      {/* File info */}
      <div className="rec-file-info">
        <span className="rec-file-icon">{CATEGORY_ICONS[file.category] || '📁'}</span>
        <div className="rec-file-details">
          <span className="rec-file-name">{file.name}</span>
          <span className="rec-file-path">{file.parentDir}</span>
        </div>
        <span className="rec-file-size">{formatBytes(file.size)}</span>
      </div>

      {/* Primary explanation */}
      <p className="rec-explanation">"{primaryReason}"</p>

      {/* Metadata row */}
      <div className="rec-meta">
        <span>Last opened: {timeAgo(file.accessedAt)}</span>
        <span>Modified: {timeAgo(file.modifiedAt)}</span>
        <span>Created: {timeAgo(file.createdAt)}</span>
      </div>

      {/* Expanded reasons */}
      {isExpanded && reasons.length > 0 && (
        <div className="rec-reasons">
          <h4>Why this recommendation:</h4>
          <ul>
            {reasons.map((reason, i) => (
              <li key={i}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Action buttons */}
      <div className="rec-actions">
        <button className="rec-btn accept" onClick={() => onAccept?.(recommendation)}>
          ✓ Accept
        </button>
        <button className="rec-btn reject" onClick={() => onReject?.(recommendation)}>
          ✕ Reject
        </button>
        <button className="rec-btn details" onClick={() => setIsExpanded(!isExpanded)}>
          {isExpanded ? '▲ Less' : '▼ Why?'}
        </button>
        <button className="rec-btn dismiss" onClick={() => onDismiss?.(recommendation)}>
          Skip
        </button>
      </div>

      {/* Duplicate indicator */}
      {file.isDuplicate && (
        <div className="rec-duplicate-badge">
          <span>🔗 Duplicate</span>
        </div>
      )}
    </div>
  );
}
