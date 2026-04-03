import React from 'react';
import { useAppStore } from '../store';
import { formatBytes, CATEGORY_ICONS, CATEGORY_COLORS } from '../utils';

export function StatusBar() {
  const isScanning = useAppStore(s => s.isScanning);
  const scanProgress = useAppStore(s => s.scanProgress);
  const scanResults = useAppStore(s => s.scanResults);
  const drives = useAppStore(s => s.drives);

  // Determine status
  let statusIcon = '✅';
  let statusText = 'Ready';
  let statusClass = 'status-ready';

  if (isScanning && scanProgress) {
    statusClass = 'status-active';
    if (scanProgress.phase === 'scanning') {
      statusIcon = '🔍';
      statusText = `Scanning — ${scanProgress.filesScanned.toLocaleString()} files found`;
    } else if (scanProgress.phase === 'scoring') {
      statusIcon = '🧠';
      statusText = 'Calculating clutter scores...';
    } else if (scanProgress.phase === 'hashing') {
      statusIcon = '🔗';
      const hp = scanProgress.hashProgress;
      statusText = hp
        ? `Hashing duplicates — ${hp.done}/${hp.total}`
        : 'Finding duplicates...';
    } else {
      statusIcon = '✅';
      statusText = 'Scan complete';
    }
  }

  // Last scan info
  const lastScanInfo = scanResults
    ? `Last scan: ${scanResults.totalFiles.toLocaleString()} files · ${formatBytes(scanResults.totalSize)}`
    : null;

  // Active drives count
  const drivesInfo = drives.length > 0
    ? `${drives.length} drive${drives.length > 1 ? 's' : ''} detected`
    : null;

  return (
    <footer className="status-bar">
      <div className="status-bar-left">
        <span className={`status-indicator ${statusClass}`} />
        <span className="status-icon">{statusIcon}</span>
        <span className="status-text">{statusText}</span>
      </div>

      <div className="status-bar-right">
        {lastScanInfo && (
          <span className="status-meta">{lastScanInfo}</span>
        )}
        {drivesInfo && (
          <>
            <span className="status-separator">·</span>
            <span className="status-meta">{drivesInfo}</span>
          </>
        )}
      </div>
    </footer>
  );
}
