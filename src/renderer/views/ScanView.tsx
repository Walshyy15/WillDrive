import React, { useEffect, useCallback } from 'react';
import { useAppStore } from '../store';
import { formatBytes } from '../utils';

export function ScanView() {
  const drives = useAppStore(s => s.drives);
  const selectedPath = useAppStore(s => s.selectedPath);
  const setSelectedPath = useAppStore(s => s.setSelectedPath);
  const isScanning = useAppStore(s => s.isScanning);
  const setIsScanning = useAppStore(s => s.setIsScanning);
  const scanProgress = useAppStore(s => s.scanProgress);
  const setScanProgress = useAppStore(s => s.setScanProgress);
  const setScanResults = useAppStore(s => s.setScanResults);
  const setView = useAppStore(s => s.setView);

  // Subscribe to scan progress events
  useEffect(() => {
    const unsub = window.willdrive.onScanProgress((progress) => {
      setScanProgress(progress);
      if (progress.phase === 'done') {
        setIsScanning(false);
      }
    });
    return unsub;
  }, []);

  const handlePickFolder = async () => {
    const folder = await window.willdrive.pickFolder();
    if (folder) setSelectedPath(folder);
  };

  const handleStartScan = useCallback(async () => {
    if (!selectedPath) return;
    setIsScanning(true);
    setScanProgress(null);
    setScanResults(null);

    const result = await window.willdrive.startScan(selectedPath);
    setIsScanning(false);

    if (result.success) {
      setScanResults(result.data);
      setView('results');
    }
  }, [selectedPath]);

  const handleCancel = async () => {
    await window.willdrive.cancelScan();
    setIsScanning(false);
  };

  // Sort categories by count for the progress display
  const sortedCategories = scanProgress?.categoryCounts
    ? Object.entries(scanProgress.categoryCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 8)
    : [];

  return (
    <div className="view-container scan-view">
      <div className="view-header">
        <h1>Scan</h1>
        <p className="view-subtitle">Select a drive or folder to analyze</p>
      </div>

      {/* Target Selection */}
      {!isScanning && (
        <section className="scan-target-section">
          <h2>Select Target</h2>

          {/* Drive buttons */}
          <div className="scan-drives">
            {drives.map(drive => (
              <button
                key={drive.letter}
                className={`scan-drive-btn ${selectedPath === drive.letter + '\\' ? 'selected' : ''}`}
                onClick={() => setSelectedPath(drive.letter + '\\')}
              >
                <span className="scan-drive-icon">
                  {drive.type === 'removable' ? '🔌' : '💾'}
                </span>
                <span className="scan-drive-label">{drive.letter}</span>
                <span className="scan-drive-name">{drive.label}</span>
              </button>
            ))}
            <button className="scan-drive-btn folder-btn" onClick={handlePickFolder}>
              <span className="scan-drive-icon">📂</span>
              <span className="scan-drive-label">Folder</span>
              <span className="scan-drive-name">Browse...</span>
            </button>
          </div>

          {/* Selected path display */}
          {selectedPath && (
            <div className="selected-path">
              <span className="path-label">Target:</span>
              <span className="path-value">{selectedPath}</span>
            </div>
          )}

          {/* Scan button */}
          <button
            className="scan-start-btn"
            disabled={!selectedPath}
            onClick={handleStartScan}
          >
            <span className="btn-icon">⚡</span>
            Start Scan
          </button>
        </section>
      )}

      {/* Scanning Progress */}
      {isScanning && scanProgress && (
        <section className="scan-progress-section">
          <div className="scan-progress-header">
            <h2>
              {scanProgress.phase === 'scanning' && '🔍 Scanning files...'}
              {scanProgress.phase === 'scoring' && '🧠 Analyzing clutter...'}
              {scanProgress.phase === 'hashing' && '🔗 Finding duplicates...'}
              {scanProgress.phase === 'done' && '✅ Complete!'}
            </h2>
            <button className="cancel-btn" onClick={handleCancel}>Cancel</button>
          </div>

          {/* Spinner */}
          <div className="scan-spinner">
            <div className="spinner-ring" />
          </div>

          {/* Live Stats */}
          <div className="scan-live-stats">
            <div className="live-stat">
              <span className="live-stat-value">{scanProgress.filesScanned.toLocaleString()}</span>
              <span className="live-stat-label">Files Scanned</span>
            </div>
            <div className="live-stat">
              <span className="live-stat-value">{formatBytes(scanProgress.totalSize)}</span>
              <span className="live-stat-label">Data Analyzed</span>
            </div>
            <div className="live-stat">
              <span className="live-stat-value">{sortedCategories.length}</span>
              <span className="live-stat-label">Categories</span>
            </div>
          </div>

          {/* Hash progress bar */}
          {scanProgress.phase === 'hashing' && scanProgress.hashProgress && (
            <div className="hash-progress">
              <div className="hash-progress-bar-container">
                <div
                  className="hash-progress-bar-fill"
                  style={{ width: `${Math.round((scanProgress.hashProgress.done / scanProgress.hashProgress.total) * 100)}%` }}
                />
              </div>
              <span className="hash-progress-label">
                Hashing {scanProgress.hashProgress.done.toLocaleString()} / {scanProgress.hashProgress.total.toLocaleString()} files
              </span>
            </div>
          )}

          {/* Current directory */}
          {scanProgress.phase === 'scanning' && (
            <div className="scan-current-dir">
              <span className="current-dir-label">Scanning:</span>
              <span className="current-dir-path">{scanProgress.currentDir}</span>
            </div>
          )}

          {/* Live category discovery */}
          {sortedCategories.length > 0 && (
            <div className="scan-categories-live">
              <h3>Discovered Categories</h3>
              <div className="category-pills">
                {sortedCategories.map(([cat, count]) => (
                  <span key={cat} className="category-pill">
                    {cat} <strong>{count.toLocaleString()}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
