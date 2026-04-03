import React from 'react';
import { useAppStore, type View } from '../store';

interface NavItem {
  id: View;
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Home', icon: '📊' },
  { id: 'scan', label: 'Scan', icon: '🔍' },
  { id: 'results', label: 'Results', icon: '📋' },
  { id: 'drives', label: 'Drives', icon: '💾' },
  { id: 'history', label: 'History', icon: '📜' },
];

const NAV_BOTTOM: NavItem[] = [
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

export function Sidebar() {
  const currentView = useAppStore(s => s.currentView);
  const setView = useAppStore(s => s.setView);
  const collapsed = useAppStore(s => s.sidebarCollapsed);
  const toggleSidebar = useAppStore(s => s.toggleSidebar);

  return (
    <nav className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-header">
        <div className="sidebar-logo" onClick={toggleSidebar}>
          <span className="logo-icon">⚡</span>
          {!collapsed && <span className="logo-text">WillDrive</span>}
        </div>
      </div>

      <div className="sidebar-nav">
        {NAV_ITEMS.map(item => (
          <button
            key={item.id}
            className={`nav-item ${currentView === item.id ? 'active' : ''}`}
            onClick={() => setView(item.id)}
            title={item.label}
          >
            <span className="nav-icon">{item.icon}</span>
            {!collapsed && <span className="nav-label">{item.label}</span>}
          </button>
        ))}
      </div>

      <div className="sidebar-footer">
        {NAV_BOTTOM.map(item => (
          <button
            key={item.id}
            className={`nav-item ${currentView === item.id ? 'active' : ''}`}
            onClick={() => setView(item.id)}
            title={item.label}
          >
            <span className="nav-icon">{item.icon}</span>
            {!collapsed && <span className="nav-label">{item.label}</span>}
          </button>
        ))}
      </div>
    </nav>
  );
}
