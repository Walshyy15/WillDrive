import { create } from 'zustand';

// ── Types ──
export type View = 'dashboard' | 'scan' | 'results' | 'drives' | 'history' | 'settings';

export interface DriveInfo {
  letter: string;
  label: string;
  type: 'local' | 'removable' | 'network' | 'unknown';
  totalSize: number;
  freeSpace: number;
  usedSpace: number;
  usedPercent: number;
  fileSystem: string;
}

export interface ScannedFile {
  id: string;
  path: string;
  name: string;
  extension: string;
  size: number;
  createdAt: number;
  modifiedAt: number;
  accessedAt: number;
  parentDir: string;
  depth: number;
  category: string;
  clutterScore: number;
  isDuplicate: boolean;
  duplicateGroupId: string | null;
  isDirectory: boolean;
}

export interface ScanProgress {
  phase: 'scanning' | 'classifying' | 'scoring' | 'hashing' | 'done';
  filesScanned: number;
  currentDir: string;
  totalSize: number;
  categoryCounts: Record<string, number>;
  hashProgress?: { done: number; total: number };
}

export interface ScanResults {
  rootPath: string;
  files: ScannedFile[];
  totalFiles: number;
  totalSize: number;
  totalDirs: number;
  categoryCounts: Record<string, number>;
  scanDurationMs: number;
  duplicateGroups: DuplicateGroup[];
  duplicateWastedBytes: number;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: ScannedFile[];
  wastedBytes: number;
}

export interface ActionRecord {
  id: number;
  type: 'delete' | 'archive' | 'move' | 'restore';
  filePath: string;
  originalPath: string;
  quarantinePath: string | null;
  destinationPath: string | null;
  fileSize: number;
  category: string;
  reason: string;
  status: 'completed' | 'undone' | 'failed';
  createdAt: string;
  undoneAt: string | null;
}

export interface ActionStats {
  totalActions: number;
  totalSpaceSaved: number;
  deletions: number;
  archives: number;
  undone: number;
}

export interface ScanRecord {
  id: number;
  rootPath: string;
  totalFiles: number;
  totalSize: number;
  totalDirs: number;
  durationMs: number;
  duplicateGroups: number;
  wastedBytes: number;
  createdAt: string;
}

// ── Store ──
interface AppState {
  // Navigation
  currentView: View;
  setView: (view: View) => void;

  // Drives
  drives: DriveInfo[];
  setDrives: (drives: DriveInfo[]) => void;
  selectedPath: string | null;
  setSelectedPath: (path: string | null) => void;

  // Scanning
  isScanning: boolean;
  scanProgress: ScanProgress | null;
  scanResults: ScanResults | null;
  setIsScanning: (v: boolean) => void;
  setScanProgress: (p: ScanProgress | null) => void;
  setScanResults: (r: ScanResults | null) => void;

  // Action history
  actionHistory: ActionRecord[];
  actionStats: ActionStats | null;
  scanHistory: ScanRecord[];
  setActionHistory: (h: ActionRecord[]) => void;
  setActionStats: (s: ActionStats) => void;
  setScanHistory: (h: ScanRecord[]) => void;

  // Preferences
  preferences: Record<string, string>;
  setPreferences: (p: Record<string, string>) => void;
  updatePreference: (key: string, value: string) => void;

  // UI
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;

  // Toast notifications
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  clearToast: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  currentView: 'dashboard',
  setView: (view) => set({ currentView: view }),

  drives: [],
  setDrives: (drives) => set({ drives }),
  selectedPath: null,
  setSelectedPath: (path) => set({ selectedPath: path }),

  isScanning: false,
  scanProgress: null,
  scanResults: null,
  setIsScanning: (v) => set({ isScanning: v }),
  setScanProgress: (p) => set({ scanProgress: p }),
  setScanResults: (r) => set({ scanResults: r }),

  actionHistory: [],
  actionStats: null,
  scanHistory: [],
  setActionHistory: (h) => set({ actionHistory: h }),
  setActionStats: (s) => set({ actionStats: s }),
  setScanHistory: (h) => set({ scanHistory: h }),

  preferences: {},
  setPreferences: (p) => set({ preferences: p }),
  updatePreference: (key, value) =>
    set((s) => ({ preferences: { ...s.preferences, [key]: value } })),

  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  toast: null,
  showToast: (message, type = 'info') => {
    set({ toast: { message, type } });
    setTimeout(() => set({ toast: null }), 3500);
  },
  clearToast: () => set({ toast: null }),
}));
