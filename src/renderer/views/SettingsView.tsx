import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store';
import { formatBytes } from '../utils';

export function SettingsView() {
  const preferences = useAppStore(s => s.preferences);
  const updatePreference = useAppStore(s => s.updatePreference);
  const showToast = useAppStore(s => s.showToast);
  const [quarantineStats, setQuarantineStats] = useState({ totalFiles: 0, totalSize: 0 });

  useEffect(() => {
    window.willdrive.getQuarantineStats().then(setQuarantineStats);
  }, []);

  const handleToggle = async (key: string) => {
    const currentVal = preferences[key] === 'true';
    const newVal = (!currentVal).toString();
    await window.willdrive.setPreference(key, newVal);
    updatePreference(key, newVal);
    showToast(`Setting updated`, 'success');
  };

  const handlePurgeQuarantine = async () => {
    if (quarantineStats.totalFiles === 0) {
      showToast('Quarantine is already empty', 'info');
      return;
    }
    const result = await window.willdrive.purgeQuarantine();
    showToast(
      `Purged ${result.purgedFiles} files — freed ${formatBytes(result.freedBytes)}`,
      'success',
    );
    setQuarantineStats({ totalFiles: 0, totalSize: 0 });
  };

  return (
    <div className="view-container settings-view">
      <div className="view-header">
        <div>
          <h1>Settings</h1>
          <p className="view-subtitle">Customize WillDrive to your preferences</p>
        </div>
      </div>

      <div className="settings-grid">
        {/* Scanning Preferences */}
        <section className="settings-section">
          <h2>🔍 Scanning</h2>
          <div className="settings-group">
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Skip Hidden Folders</span>
                <span className="setting-desc">Ignore directories starting with a dot</span>
              </div>
              <div
                className={`setting-toggle ${preferences.skipHiddenFolders === 'true' ? 'enabled' : ''}`}
                onClick={() => handleToggle('skipHiddenFolders')}
              >
                <span className="toggle-thumb" />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Minimum Duplicate Size</span>
                <span className="setting-desc">Only hash files larger than this threshold</span>
              </div>
              <span className="setting-value">{formatBytes(parseInt(preferences.minDuplicateSize || '4096'))}</span>
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Max Scan Depth</span>
                <span className="setting-desc">Limit how deep into folder trees to scan</span>
              </div>
              <span className="setting-value">
                {preferences.maxScanDepth === '-1' ? 'Unlimited' : preferences.maxScanDepth || 'Unlimited'}
              </span>
            </div>
          </div>
        </section>

        {/* Clutter Detection */}
        <section className="settings-section">
          <h2>🧠 Clutter Detection</h2>
          <div className="settings-group">
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Minimum Clutter Score</span>
                <span className="setting-desc">Only show items above this threshold in recommendations</span>
              </div>
              <span className="setting-value">{preferences.minClutterScore || '15'}</span>
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Age Weight</span>
                <span className="setting-desc">How much file age affects the clutter score</span>
              </div>
              <span className="setting-value">{Math.round(parseFloat(preferences.ageWeight || '0.25') * 100)}%</span>
            </div>
          </div>
        </section>

        {/* Quarantine Management */}
        <section className="settings-section">
          <h2>🗑️ Quarantine</h2>
          <div className="settings-group">
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Quarantine Size</span>
                <span className="setting-desc">Files moved to quarantine are kept safely for undo</span>
              </div>
              <span className="setting-value">
                {quarantineStats.totalFiles} files · {formatBytes(quarantineStats.totalSize)}
              </span>
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Purge Quarantine</span>
                <span className="setting-desc">Permanently delete all quarantined files (irreversible!)</span>
              </div>
              <button
                className="setting-danger-btn"
                onClick={handlePurgeQuarantine}
                disabled={quarantineStats.totalFiles === 0}
              >
                🗑️ Purge All
              </button>
            </div>
          </div>
        </section>

        {/* Appearance */}
        <section className="settings-section">
          <h2>🎨 Appearance</h2>
          <div className="settings-group">
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Theme</span>
                <span className="setting-desc">Visual theme for the interface</span>
              </div>
              <span className="setting-value">Dark</span>
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Sidebar Default</span>
                <span className="setting-desc">Whether the sidebar starts collapsed</span>
              </div>
              <div
                className={`setting-toggle ${preferences.sidebarCollapsed === 'true' ? 'enabled' : ''}`}
                onClick={() => handleToggle('sidebarCollapsed')}
              >
                <span className="toggle-thumb" />
              </div>
            </div>
          </div>
        </section>

        {/* About */}
        <section className="settings-section">
          <h2>ℹ️ About</h2>
          <div className="settings-group">
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Version</span>
                <span className="setting-desc">WillDrive Desktop App</span>
              </div>
              <span className="setting-value">1.0.0-alpha</span>
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Engine</span>
                <span className="setting-desc">Powered by Electron + React</span>
              </div>
              <span className="setting-value">Electron 41</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
