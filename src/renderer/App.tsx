import React, { useEffect } from 'react';
import { useAppStore } from './store';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { Dashboard } from './views/Dashboard';
import { ScanView } from './views/ScanView';
import { ResultsView } from './views/ResultsView';
import { DrivesView } from './views/DrivesView';
import { HistoryView } from './views/HistoryView';
import { SettingsView } from './views/SettingsView';
import './styles/globals.css';
import './styles/sidebar.css';
import './styles/dashboard.css';
import './styles/scan.css';
import './styles/results.css';
import './styles/recommendations.css';
import './styles/components.css';

export function App() {
  const currentView = useAppStore(s => s.currentView);
  const setDrives = useAppStore(s => s.setDrives);
  const setPreferences = useAppStore(s => s.setPreferences);
  const toast = useAppStore(s => s.toast);
  const clearToast = useAppStore(s => s.clearToast);

  useEffect(() => {
    // Load drives on startup
    window.willdrive.listDrives().then(setDrives);
    // Load preferences
    window.willdrive.getPreferences().then(setPreferences);
  }, []);

  const renderView = () => {
    switch (currentView) {
      case 'dashboard': return <Dashboard />;
      case 'scan': return <ScanView />;
      case 'results': return <ResultsView />;
      case 'drives': return <DrivesView />;
      case 'history': return <HistoryView />;
      case 'settings': return <SettingsView />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="app-shell">
      <div className="titlebar-drag-region" />
      <Sidebar />
      <div className="app-main">
        <main className="app-content">
          {renderView()}
        </main>
        <StatusBar />
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className={`toast toast-${toast.type}`} onClick={clearToast}>
          <span className="toast-icon">
            {toast.type === 'success' ? '✓' : toast.type === 'error' ? '✕' : 'ℹ'}
          </span>
          <span className="toast-message">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
