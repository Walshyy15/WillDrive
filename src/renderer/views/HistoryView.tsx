import React, { useEffect, useState, useCallback } from 'react';
import { useAppStore, type ActionRecord, type ScanRecord } from '../store';
import { formatBytes, timeAgo } from '../utils';

type HistoryTab = 'actions' | 'scans';

export function HistoryView() {
  const actionHistory = useAppStore(s => s.actionHistory);
  const actionStats = useAppStore(s => s.actionStats);
  const scanHistory = useAppStore(s => s.scanHistory);
  const setActionHistory = useAppStore(s => s.setActionHistory);
  const setActionStats = useAppStore(s => s.setActionStats);
  const setScanHistory = useAppStore(s => s.setScanHistory);
  const showToast = useAppStore(s => s.showToast);
  const [activeTab, setActiveTab] = useState<HistoryTab>('actions');
  const [loading, setLoading] = useState(true);

  // Load history on mount
  useEffect(() => {
    setLoading(true);
    Promise.all([
      window.willdrive.getActionHistory(100),
      window.willdrive.getActionStats(),
      window.willdrive.getScanHistory(20),
    ]).then(([actions, stats, scans]) => {
      setActionHistory(actions);
      setActionStats(stats);
      setScanHistory(scans);
      setLoading(false);
    });
  }, []);

  const handleUndo = useCallback(async (actionId: number) => {
    const result = await window.willdrive.undoAction(actionId);
    if (result.success) {
      showToast('Action undone — file restored', 'success');
      // Reload history
      const [actions, stats] = await Promise.all([
        window.willdrive.getActionHistory(100),
        window.willdrive.getActionStats(),
      ]);
      setActionHistory(actions);
      setActionStats(stats);
    } else {
      showToast(`Undo failed: ${result.error || 'Unknown error'}`, 'error');
    }
  }, [showToast]);

  const getActionIcon = (type: string) => {
    switch (type) {
      case 'delete': return '🗑️';
      case 'archive': return '📦';
      case 'move': return '📁';
      case 'restore': return '↩️';
      default: return '❓';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed': return { text: 'Active', cls: 'status-completed' };
      case 'undone': return { text: 'Undone', cls: 'status-undone' };
      case 'failed': return { text: 'Failed', cls: 'status-failed' };
      default: return { text: status, cls: '' };
    }
  };

  if (loading) {
    return (
      <div className="view-container history-view">
        <div className="view-header">
          <h1>Action History</h1>
        </div>
        <div className="empty-state">
          <span className="empty-icon">⏳</span>
          <p>Loading history...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="view-container history-view">
      <div className="view-header">
        <div>
          <h1>History</h1>
          <p className="view-subtitle">Track all changes and past scans</p>
        </div>
      </div>

      {/* Stats */}
      {actionStats && (
        <div className="stats-row">
          <div className="stat-card glow">
            <span className="stat-value">{actionStats.totalActions}</span>
            <span className="stat-label">Total Actions</span>
          </div>
          <div className="stat-card accent">
            <span className="stat-value">{formatBytes(actionStats.totalSpaceSaved)}</span>
            <span className="stat-label">Space Saved</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{actionStats.deletions}</span>
            <span className="stat-label">Deletions</span>
          </div>
          <div className="stat-card">
            <span className="stat-value">{actionStats.archives}</span>
            <span className="stat-label">Archives</span>
          </div>
          <div className="stat-card warning">
            <span className="stat-value">{actionStats.undone}</span>
            <span className="stat-label">Undone</span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="results-tabs">
        <button className={`tab-btn ${activeTab === 'actions' ? 'active' : ''}`} onClick={() => setActiveTab('actions')}>
          ⚡ Actions ({actionHistory.length})
        </button>
        <button className={`tab-btn ${activeTab === 'scans' ? 'active' : ''}`} onClick={() => setActiveTab('scans')}>
          🔍 Scan History ({scanHistory.length})
        </button>
      </div>

      {/* Actions Tab */}
      {activeTab === 'actions' && (
        <div className="history-list">
          {actionHistory.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">📜</span>
              <h2>No Actions Yet</h2>
              <p>Actions will appear here after you accept recommendations from a scan.</p>
            </div>
          ) : (
            actionHistory.map(action => {
              const badge = getStatusBadge(action.status);
              const fileName = action.filePath.split(/[\\/]/).pop() || action.filePath;
              return (
                <div key={action.id} className={`history-item ${action.status === 'undone' ? 'undone' : ''}`}>
                  <div className="history-item-icon">{getActionIcon(action.type)}</div>
                  <div className="history-item-content">
                    <div className="history-item-header">
                      <span className="history-item-name">{fileName}</span>
                      <span className={`history-status-badge ${badge.cls}`}>{badge.text}</span>
                    </div>
                    <span className="history-item-path">{action.originalPath}</span>
                    <span className="history-item-reason">{action.reason}</span>
                    <div className="history-item-meta">
                      <span>{formatBytes(action.fileSize)}</span>
                      <span>·</span>
                      <span>{action.category}</span>
                      <span>·</span>
                      <span>{new Date(action.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="history-item-actions">
                    {action.status === 'completed' && (
                      <button
                        className="history-undo-btn"
                        onClick={() => handleUndo(action.id)}
                        title="Undo this action — restore file"
                      >
                        ↩️ Undo
                      </button>
                    )}
                    {action.status === 'undone' && action.undoneAt && (
                      <span className="history-undone-time">
                        Undone {new Date(action.undoneAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Scans Tab */}
      {activeTab === 'scans' && (
        <div className="history-list">
          {scanHistory.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">🔍</span>
              <h2>No Scans Yet</h2>
              <p>Scan history will appear here after you run a scan.</p>
            </div>
          ) : (
            scanHistory.map(scan => (
              <div key={scan.id} className="history-item scan-item">
                <div className="history-item-icon">🔍</div>
                <div className="history-item-content">
                  <div className="history-item-header">
                    <span className="history-item-name">{scan.rootPath}</span>
                  </div>
                  <div className="history-item-meta">
                    <span>{scan.totalFiles.toLocaleString()} files</span>
                    <span>·</span>
                    <span>{formatBytes(scan.totalSize)}</span>
                    <span>·</span>
                    <span>{scan.duplicateGroups} duplicate groups</span>
                    <span>·</span>
                    <span>{(scan.durationMs / 1000).toFixed(1)}s</span>
                  </div>
                  <span className="history-item-time">
                    {new Date(scan.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
