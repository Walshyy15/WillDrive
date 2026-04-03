import React, { useMemo } from 'react';
import { useAppStore } from '../store';
import { formatBytes } from '../utils';
import { StorageHealthRing } from '../components/StorageHealthRing';

export function Dashboard() {
  const drives = useAppStore(s => s.drives);
  const setView = useAppStore(s => s.setView);
  const setSelectedPath = useAppStore(s => s.setSelectedPath);
  const scanResults = useAppStore(s => s.scanResults);

  const handleDriveScan = (letter: string) => {
    setSelectedPath(letter + '\\');
    setView('scan');
  };

  const handleQuickScan = async () => {
    const folder = await window.willdrive.pickFolder();
    if (folder) {
      setSelectedPath(folder);
      setView('scan');
    }
  };

  // Compute category sizes for the health ring
  const categorySizes = useMemo(() => {
    if (!scanResults) return {};
    const sizes: Record<string, number> = {};
    for (const file of scanResults.files) {
      sizes[file.category] = (sizes[file.category] || 0) + file.size;
    }
    return sizes;
  }, [scanResults]);

  return (
    <div className="view-container dashboard">
      <div className="view-header">
        <h1>Welcome to WillDrive</h1>
        <p className="view-subtitle">Your intelligent storage assistant</p>
      </div>

      {/* Quick Actions */}
      <section className="dashboard-section">
        <h2>Quick Actions</h2>
        <div className="quick-actions">
          <button className="action-card primary" onClick={handleQuickScan}>
            <span className="action-icon">🔍</span>
            <div className="action-text">
              <span className="action-title">Scan a Folder</span>
              <span className="action-desc">Choose any directory to analyze</span>
            </div>
          </button>
          <button className="action-card" onClick={() => setView('scan')}>
            <span className="action-icon">💿</span>
            <div className="action-text">
              <span className="action-title">Scan a Drive</span>
              <span className="action-desc">Analyze an entire drive</span>
            </div>
          </button>
          {scanResults && (
            <button className="action-card accent" onClick={() => setView('results')}>
              <span className="action-icon">📋</span>
              <div className="action-text">
                <span className="action-title">View Last Results</span>
                <span className="action-desc">{scanResults.totalFiles.toLocaleString()} files scanned</span>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* Storage Health Ring — shown after a scan */}
      {scanResults && (
        <section className="dashboard-section">
          <h2>Storage Health</h2>
          <StorageHealthRing
            categorySizes={categorySizes}
            totalSize={scanResults.totalSize}
            label={scanResults.rootPath}
          />
        </section>
      )}

      {/* Drives Overview */}
      <section className="dashboard-section">
        <h2>Your Drives</h2>
        <div className="drives-grid">
          {drives.length === 0 && (
            <div className="empty-state">
              <span className="empty-icon">💾</span>
              <p>Detecting drives...</p>
            </div>
          )}
          {drives.map(drive => (
            <button
              key={drive.letter}
              className="drive-card"
              onClick={() => handleDriveScan(drive.letter)}
            >
              <div className="drive-header">
                <span className="drive-icon">
                  {drive.type === 'removable' ? '🔌' : drive.type === 'network' ? '🌐' : '💾'}
                </span>
                <div className="drive-info">
                  <span className="drive-name">{drive.label}</span>
                  <span className="drive-letter">{drive.letter}</span>
                </div>
              </div>
              <div className="drive-bar-container">
                <div
                  className={`drive-bar-fill ${drive.usedPercent > 90 ? 'danger' : drive.usedPercent > 70 ? 'warning' : ''}`}
                  style={{ width: `${drive.usedPercent}%` }}
                />
              </div>
              <div className="drive-stats">
                <span>{formatBytes(drive.usedSpace)} used</span>
                <span>{formatBytes(drive.freeSpace)} free</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Last Scan Summary */}
      {scanResults && (
        <section className="dashboard-section">
          <h2>Last Scan Summary</h2>
          <div className="stats-row">
            <div className="stat-card">
              <span className="stat-value">{scanResults.totalFiles.toLocaleString()}</span>
              <span className="stat-label">Files Found</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{formatBytes(scanResults.totalSize)}</span>
              <span className="stat-label">Total Size</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{Object.keys(scanResults.categoryCounts).length}</span>
              <span className="stat-label">Categories</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{scanResults.duplicateGroups.length}</span>
              <span className="stat-label">Duplicate Groups</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
