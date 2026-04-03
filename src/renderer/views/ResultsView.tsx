import React, { useState, useMemo, useCallback } from 'react';
import { useAppStore, type ScannedFile } from '../store';
import { formatBytes, timeAgo, CATEGORY_ICONS, CATEGORY_COLORS } from '../utils';
import { RecommendationCard, generateRecommendation, type Recommendation, type RecommendationAction } from '../components/RecommendationCard';

type SortKey = 'clutterScore' | 'size' | 'name' | 'accessedAt';
type FilterCategory = 'all' | string;

export function ResultsView() {
  const scanResults = useAppStore(s => s.scanResults);
  const setView = useAppStore(s => s.setView);
  const [activeCategory, setActiveCategory] = useState<FilterCategory>('all');
  const [sortBy, setSortBy] = useState<SortKey>('clutterScore');
  const [sortDesc, setSortDesc] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<'overview' | 'recommendations' | 'files' | 'duplicates'>('overview');
  const [recFilter, setRecFilter] = useState<'all' | RecommendationAction>('all');
  const [dismissedRecs, setDismissedRecs] = useState<Set<string>>(new Set());

  if (!scanResults) {
    return (
      <div className="view-container results-view">
        <div className="empty-state">
          <span className="empty-icon">📋</span>
          <h2>No Results Yet</h2>
          <p>Run a scan first to see results here.</p>
          <button className="scan-start-btn" onClick={() => setView('scan')}>
            <span className="btn-icon">🔍</span> Start a Scan
          </button>
        </div>
      </div>
    );
  }

  const { files, totalFiles, totalSize, categoryCounts, scanDurationMs, duplicateGroups, rootPath, duplicateWastedBytes } = scanResults;

  // Category bar data
  const categoryData = useMemo(() => {
    return Object.entries(categoryCounts)
      .map(([cat, count]) => {
        const catFiles = files.filter(f => f.category === cat);
        const catSize = catFiles.reduce((sum, f) => sum + f.size, 0);
        return { category: cat, count, size: catSize, percent: (count / totalFiles) * 100 };
      })
      .sort((a, b) => b.count - a.count);
  }, [categoryCounts, files]);

  // Generate recommendations
  const recommendations = useMemo(() => {
    const recs: Recommendation[] = [];
    for (const file of files) {
      const rec = generateRecommendation(file);
      if (rec && !dismissedRecs.has(file.id)) {
        recs.push(rec);
      }
    }
    return recs.sort((a, b) => b.file.clutterScore - a.file.clutterScore);
  }, [files, dismissedRecs]);

  const filteredRecs = useMemo(() => {
    if (recFilter === 'all') return recommendations;
    return recommendations.filter(r => r.action === recFilter);
  }, [recommendations, recFilter]);

  // Clutter candidates (score > 20)
  const clutterFiles = useMemo(() => {
    return files.filter(f => f.clutterScore > 20).sort((a, b) => b.clutterScore - a.clutterScore);
  }, [files]);

  const clutterSize = useMemo(() => clutterFiles.reduce((sum, f) => sum + f.size, 0), [clutterFiles]);

  // Filtered & sorted files for the file list
  const filteredFiles = useMemo(() => {
    let result = [...files];
    if (activeCategory !== 'all') {
      result = result.filter(f => f.category === activeCategory);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(f => f.name.toLowerCase().includes(q));
    }
    result.sort((a, b) => {
      const aVal = a[sortBy];
      const bVal = b[sortBy];
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDesc ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
      }
      return sortDesc ? (bVal as number) - (aVal as number) : (aVal as number) - (bVal as number);
    });
    return result.slice(0, 200); // Show max 200 for performance
  }, [files, activeCategory, searchQuery, sortBy, sortDesc]);

  const showToast = useAppStore(s => s.showToast);
  const [selectedForBatch, setSelectedForBatch] = useState<Set<string>>(new Set());

  const handleAccept = useCallback(async (rec: Recommendation) => {
    const actionType = rec.action === 'delete' ? 'delete' : 'archive';
    const result = await window.willdrive.executeAction({
      action: actionType,
      filePath: rec.file.path,
      fileSize: rec.file.size,
      category: rec.file.category,
      reason: rec.primaryReason,
    });

    if (result.success) {
      setDismissedRecs(prev => new Set(prev).add(rec.file.id));
      showToast(
        `${actionType === 'delete' ? 'Moved to quarantine' : 'Archived'}: ${rec.file.name}`,
        'success',
      );
    } else {
      showToast(`Failed: ${result.error || 'Unknown error'}`, 'error');
    }
  }, [showToast]);

  const handleReject = useCallback((rec: Recommendation) => {
    setDismissedRecs(prev => new Set(prev).add(rec.file.id));
    showToast(`Kept: ${rec.file.name}`, 'info');
  }, [showToast]);

  const handleDismiss = useCallback((rec: Recommendation) => {
    setDismissedRecs(prev => new Set(prev).add(rec.file.id));
  }, []);

  const toggleBatchSelect = useCallback((fileId: string) => {
    setSelectedForBatch(prev => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }, []);

  const handleBatchAccept = useCallback(async () => {
    const ops = filteredRecs
      .filter(r => selectedForBatch.has(r.file.id))
      .map(r => ({
        action: (r.action === 'delete' ? 'delete' : 'archive') as 'delete' | 'archive',
        filePath: r.file.path,
        fileSize: r.file.size,
        category: r.file.category,
        reason: r.primaryReason,
      }));

    if (ops.length === 0) return;

    const result = await window.willdrive.executeBatch(ops);
    if (result.success && result.results) {
      const succeeded = result.results.filter(r => r.success).length;
      // Dismiss all processed items
      setDismissedRecs(prev => {
        const next = new Set(prev);
        for (const rec of filteredRecs) {
          if (selectedForBatch.has(rec.file.id)) next.add(rec.file.id);
        }
        return next;
      });
      setSelectedForBatch(new Set());
      showToast(`Batch complete: ${succeeded}/${ops.length} files processed`, 'success');
    } else {
      showToast(`Batch failed: ${result.error || 'Unknown error'}`, 'error');
    }
  }, [filteredRecs, selectedForBatch, showToast]);

  // Count recs by action type
  const recCounts = useMemo(() => {
    const counts: Record<string, number> = { all: recommendations.length };
    for (const rec of recommendations) {
      counts[rec.action] = (counts[rec.action] || 0) + 1;
    }
    return counts;
  }, [recommendations]);

  return (
    <div className="view-container results-view">
      <div className="view-header">
        <div>
          <h1>Scan Results</h1>
          <p className="view-subtitle">{rootPath}</p>
        </div>
        <div className="header-actions">
          <button className="btn-secondary" onClick={() => setView('scan')}>
            <span>🔍</span> New Scan
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="results-tabs">
        <button className={`tab-btn ${selectedTab === 'overview' ? 'active' : ''}`} onClick={() => setSelectedTab('overview')}>Overview</button>
        <button className={`tab-btn ${selectedTab === 'recommendations' ? 'active' : ''}`} onClick={() => setSelectedTab('recommendations')}>
          ⚡ Recommendations ({recommendations.length})
        </button>
        <button className={`tab-btn ${selectedTab === 'duplicates' ? 'active' : ''}`} onClick={() => setSelectedTab('duplicates')}>
          🔗 Duplicates ({duplicateGroups.length})
        </button>
        <button className={`tab-btn ${selectedTab === 'files' ? 'active' : ''}`} onClick={() => setSelectedTab('files')}>All Files</button>
      </div>

      {/* ── Overview Tab ── */}
      {selectedTab === 'overview' && (
        <div className="results-overview">
          {/* Summary Stats */}
          <div className="stats-row">
            <div className="stat-card glow">
              <span className="stat-value">{totalFiles.toLocaleString()}</span>
              <span className="stat-label">Total Files</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{formatBytes(totalSize)}</span>
              <span className="stat-label">Total Size</span>
            </div>
            <div className="stat-card warning">
              <span className="stat-value">{recommendations.length.toLocaleString()}</span>
              <span className="stat-label">Recommendations</span>
            </div>
            <div className="stat-card accent">
              <span className="stat-value">{formatBytes(clutterSize + duplicateWastedBytes)}</span>
              <span className="stat-label">Recoverable Space</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{(scanDurationMs / 1000).toFixed(1)}s</span>
              <span className="stat-label">Scan Duration</span>
            </div>
          </div>

          {/* Category Breakdown */}
          <section className="category-breakdown">
            <h2>Category Breakdown</h2>
            <div className="category-bar">
              {categoryData.map(d => (
                <div
                  key={d.category}
                  className="cat-bar-segment"
                  style={{
                    width: `${Math.max(d.percent, 1)}%`,
                    backgroundColor: CATEGORY_COLORS[d.category] || '#888',
                  }}
                  title={`${d.category}: ${d.count} files (${formatBytes(d.size)})`}
                />
              ))}
            </div>
            <div className="category-legend">
              {categoryData.map(d => (
                <button
                  key={d.category}
                  className={`legend-item ${activeCategory === d.category ? 'active' : ''}`}
                  onClick={() => {
                    setActiveCategory(activeCategory === d.category ? 'all' : d.category);
                    setSelectedTab('files');
                  }}
                >
                  <span className="legend-dot" style={{ backgroundColor: CATEGORY_COLORS[d.category] || '#888' }} />
                  <span className="legend-icon">{CATEGORY_ICONS[d.category] || '📁'}</span>
                  <span className="legend-label">{d.category}</span>
                  <span className="legend-count">{d.count.toLocaleString()}</span>
                  <span className="legend-size">{formatBytes(d.size)}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Duplicate Summary */}
          {duplicateGroups.length > 0 && (
            <section className="duplicate-summary">
              <h2>Duplicates Found</h2>
              <div className="wasted-space-banner">
                <span className="wasted-space-value">{formatBytes(duplicateWastedBytes)}</span>
                <span className="wasted-space-label">
                  wasted across {duplicateGroups.length} duplicate groups
                  ({duplicateGroups.reduce((sum, g) => sum + g.files.length, 0)} files total)
                </span>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ── Recommendations Tab ── */}
      {selectedTab === 'recommendations' && (
        <div className="results-recommendations">
          <div className="recommendations-header">
            <p className="recommendations-summary">
              <strong>{filteredRecs.length}</strong> recommendations for your review
            </p>
            <div className="rec-filter-pills">
              {(['all', 'delete', 'archive', 'review'] as const).map(filter => (
                <button
                  key={filter}
                  className={`rec-filter-pill ${recFilter === filter ? 'active' : ''}`}
                  onClick={() => setRecFilter(filter)}
                >
                  {filter === 'all' ? 'All' : filter.charAt(0).toUpperCase() + filter.slice(1)}
                  {recCounts[filter] ? ` (${recCounts[filter]})` : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Batch operations bar */}
          {filteredRecs.length > 0 && (
            <div className="batch-toolbar">
              <label className="batch-select-all">
                <input
                  type="checkbox"
                  checked={selectedForBatch.size > 0 && filteredRecs.slice(0, 50).every(r => selectedForBatch.has(r.file.id))}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedForBatch(new Set(filteredRecs.slice(0, 50).map(r => r.file.id)));
                    } else {
                      setSelectedForBatch(new Set());
                    }
                  }}
                />
                Select All
              </label>
              {selectedForBatch.size > 0 && (
                <div className="batch-actions">
                  <span className="batch-count">{selectedForBatch.size} selected</span>
                  <button className="batch-btn accept" onClick={handleBatchAccept}>
                    ✓ Accept Selected
                  </button>
                  <button className="batch-btn reject" onClick={() => {
                    setDismissedRecs(prev => {
                      const next = new Set(prev);
                      for (const id of selectedForBatch) next.add(id);
                      return next;
                    });
                    setSelectedForBatch(new Set());
                    showToast(`Kept ${selectedForBatch.size} files`, 'info');
                  }}>
                    ✕ Reject Selected
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="recommendations-list">
            {filteredRecs.slice(0, 50).map(rec => (
              <div key={rec.file.id} className={`rec-wrapper ${selectedForBatch.has(rec.file.id) ? 'batch-selected' : ''}`}>
                <label className="rec-batch-checkbox">
                  <input
                    type="checkbox"
                    checked={selectedForBatch.has(rec.file.id)}
                    onChange={() => toggleBatchSelect(rec.file.id)}
                  />
                </label>
                <RecommendationCard
                  recommendation={rec}
                  onAccept={handleAccept}
                  onReject={handleReject}
                  onDismiss={handleDismiss}
                />
              </div>
            ))}
            {filteredRecs.length === 0 && (
              <div className="empty-state">
                <span className="empty-icon">✨</span>
                <h2>All Clear!</h2>
                <p>No recommendations in this category.</p>
              </div>
            )}
            {filteredRecs.length > 50 && (
              <div className="file-list-footer">
                Showing top 50 of {filteredRecs.length} recommendations
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Duplicates Tab ── */}
      {selectedTab === 'duplicates' && (
        <div className="results-duplicates">
          {duplicateGroups.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">✅</span>
              <h2>No Duplicates Found</h2>
              <p>No exact duplicate files were detected in this scan.</p>
            </div>
          ) : (
            <>
              <div className="wasted-space-banner">
                <span className="wasted-space-value">{formatBytes(duplicateWastedBytes)}</span>
                <span className="wasted-space-label">
                  of wasted space across {duplicateGroups.length} duplicate groups
                </span>
              </div>

              <div className="duplicate-groups">
                {duplicateGroups.slice(0, 30).map((group, idx) => (
                  <div key={group.hash} className="duplicate-group-card">
                    <div className="dup-group-header">
                      <span className="dup-group-num">Group {idx + 1}</span>
                      <span className="dup-group-meta">
                        {group.files.length} copies • {formatBytes(group.size)} each • {formatBytes(group.wastedBytes)} wasted
                      </span>
                    </div>
                    <div className="file-list">
                      {group.files.map(file => (
                        <div key={file.id} className="file-row">
                          <div className="file-icon">{CATEGORY_ICONS[file.category] || '📁'}</div>
                          <div className="file-info">
                            <span className="file-name">{file.name}</span>
                            <span className="file-path">{file.parentDir}</span>
                          </div>
                          <div className="file-meta">
                            <span className="file-size">{formatBytes(file.size)}</span>
                            <span className="file-age">{timeAgo(file.modifiedAt)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Files Tab ── */}
      {selectedTab === 'files' && (
        <div className="results-files">
          {/* Toolbar */}
          <div className="files-toolbar">
            <input
              type="text"
              className="search-input"
              placeholder="Search files..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            <select className="sort-select" value={activeCategory} onChange={e => setActiveCategory(e.target.value)}>
              <option value="all">All Categories</option>
              {categoryData.map(d => (
                <option key={d.category} value={d.category}>{d.category} ({d.count})</option>
              ))}
            </select>
            <select className="sort-select" value={sortBy} onChange={e => setSortBy(e.target.value as SortKey)}>
              <option value="clutterScore">Clutter Score</option>
              <option value="size">Size</option>
              <option value="name">Name</option>
              <option value="accessedAt">Last Accessed</option>
            </select>
            <button className="sort-dir-btn" onClick={() => setSortDesc(!sortDesc)}>
              {sortDesc ? '↓' : '↑'}
            </button>
          </div>

          {/* File List */}
          <div className="file-list">
            {filteredFiles.map(file => (
              <div key={file.id} className={`file-row ${file.isDuplicate ? 'duplicate-row' : ''}`}>
                <div className="file-icon">{CATEGORY_ICONS[file.category] || '📁'}</div>
                <div className="file-info">
                  <span className="file-name">
                    {file.name}
                    {file.isDuplicate && <span className="inline-dup-badge">DUP</span>}
                  </span>
                  <span className="file-path">{file.parentDir}</span>
                </div>
                <span className="file-category-badge" style={{ borderColor: CATEGORY_COLORS[file.category] || '#888' }}>
                  {file.category}
                </span>
                <div className="file-meta">
                  <span className="file-size">{formatBytes(file.size)}</span>
                  <span className="file-age">{timeAgo(file.accessedAt)}</span>
                </div>
                {file.clutterScore > 0 && (
                  <div className={`clutter-badge score-${file.clutterScore >= 50 ? 'high' : file.clutterScore >= 30 ? 'med' : 'low'}`}>
                    {file.clutterScore}
                  </div>
                )}
              </div>
            ))}
            {filteredFiles.length === 200 && (
              <div className="file-list-footer">
                Showing first 200 of {files.filter(f => activeCategory === 'all' || f.category === activeCategory).length} files
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
