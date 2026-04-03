import React from 'react';
import { useAppStore } from '../store';
import { formatBytes } from '../utils';

export function DrivesView() {
  const drives = useAppStore(s => s.drives);
  const setView = useAppStore(s => s.setView);
  const setSelectedPath = useAppStore(s => s.setSelectedPath);

  const handleScanDrive = (letter: string) => {
    setSelectedPath(letter + '\\');
    setView('scan');
  };

  // Total across all drives
  const totalCapacity = drives.reduce((sum, d) => sum + d.totalSize, 0);
  const totalUsed = drives.reduce((sum, d) => sum + d.usedSpace, 0);
  const totalFree = drives.reduce((sum, d) => sum + d.freeSpace, 0);

  return (
    <div className="view-container drives-view">
      <div className="view-header">
        <div>
          <h1>Drives</h1>
          <p className="view-subtitle">Overview of all detected storage devices</p>
        </div>
      </div>

      {/* Aggregate Stats */}
      {drives.length > 0 && (
        <div className="stats-row">
          <div className="stat-card glow">
            <span className="stat-value">{drives.length}</span>
            <span className="stat-label">Drives</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{formatBytes(totalCapacity)}</span>
            <span className="stat-label">Total Capacity</span>
          </div>
          <div className="stat-card warning">
            <span className="stat-value">{formatBytes(totalUsed)}</span>
            <span className="stat-label">Used Space</span>
          </div>
          <div className="stat-card accent">
            <span className="stat-value">{formatBytes(totalFree)}</span>
            <span className="stat-label">Free Space</span>
          </div>
        </div>
      )}

      {/* Drive Cards */}
      {drives.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">💾</span>
          <h2>No Drives Detected</h2>
          <p>Waiting for drive detection to complete...</p>
        </div>
      ) : (
        <div className="drive-detail-grid">
          {drives.map(drive => {
            const usedPercent = drive.usedPercent;
            const isWarning = usedPercent > 70;
            const isDanger = usedPercent > 90;

            return (
              <div key={drive.letter} className="drive-detail-card">
                <div className="drive-detail-header">
                  <div className="drive-detail-icon-wrap">
                    <span className="drive-detail-icon">
                      {drive.type === 'removable' ? '🔌' : drive.type === 'network' ? '🌐' : '💾'}
                    </span>
                  </div>
                  <div className="drive-detail-title">
                    <h3>{drive.label || 'Local Disk'}</h3>
                    <span className="drive-detail-letter">{drive.letter}</span>
                  </div>
                  <span className={`drive-detail-badge ${isDanger ? 'danger' : isWarning ? 'warning' : 'healthy'}`}>
                    {isDanger ? 'Critical' : isWarning ? 'Warning' : 'Healthy'}
                  </span>
                </div>

                {/* Usage ring */}
                <div className="drive-detail-usage">
                  <div className="drive-ring-container">
                    <svg width="100" height="100" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="40" fill="none" stroke="var(--wd-bg-elevated)" strokeWidth="10" />
                      <circle
                        cx="50" cy="50" r="40" fill="none"
                        stroke={isDanger ? 'var(--wd-danger)' : isWarning ? 'var(--wd-warning)' : 'var(--wd-accent)'}
                        strokeWidth="10"
                        strokeDasharray={`${(usedPercent / 100) * 251.3} ${251.3 - (usedPercent / 100) * 251.3}`}
                        strokeDashoffset="0"
                        strokeLinecap="round"
                        transform="rotate(-90 50 50)"
                        className="ring-segment"
                      />
                      <text x="50" y="48" textAnchor="middle" fill="var(--wd-text-primary)" fontSize="18" fontWeight="800">
                        {Math.round(usedPercent)}%
                      </text>
                      <text x="50" y="62" textAnchor="middle" fill="var(--wd-text-muted)" fontSize="9" fontWeight="500">
                        used
                      </text>
                    </svg>
                  </div>

                  <div className="drive-detail-info">
                    <div className="drive-info-row">
                      <span className="drive-info-label">Used</span>
                      <span className="drive-info-value">{formatBytes(drive.usedSpace)}</span>
                    </div>
                    <div className="drive-info-row">
                      <span className="drive-info-label">Free</span>
                      <span className="drive-info-value">{formatBytes(drive.freeSpace)}</span>
                    </div>
                    <div className="drive-info-row">
                      <span className="drive-info-label">Total</span>
                      <span className="drive-info-value">{formatBytes(drive.totalSize)}</span>
                    </div>
                    <div className="drive-info-row">
                      <span className="drive-info-label">Format</span>
                      <span className="drive-info-value">{drive.fileSystem || 'Unknown'}</span>
                    </div>
                  </div>
                </div>

                <button className="drive-scan-btn" onClick={() => handleScanDrive(drive.letter)}>
                  <span>🔍</span> Scan This Drive
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
