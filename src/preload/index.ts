import { contextBridge, ipcRenderer } from 'electron';

export interface ActionResult {
  success: boolean;
  actionId: number;
  error?: string;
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

export interface WillDriveAPI {
  // Drives
  listDrives: () => Promise<any[]>;
  pickFolder: () => Promise<string | null>;

  // Scanning
  startScan: (rootPath: string) => Promise<any>;
  cancelScan: () => Promise<any>;
  onScanProgress: (callback: (progress: any) => void) => () => void;

  // Actions
  executeAction: (params: {
    action: 'delete' | 'archive' | 'move';
    filePath: string;
    fileSize: number;
    category: string;
    reason: string;
    destinationDir?: string;
  }) => Promise<ActionResult>;
  executeBatch: (operations: Array<{
    action: 'delete' | 'archive';
    filePath: string;
    fileSize: number;
    category: string;
    reason: string;
  }>) => Promise<{ success: boolean; results?: ActionResult[]; error?: string }>;
  undoAction: (actionId: number) => Promise<ActionResult>;
  getActionHistory: (limit?: number, offset?: number) => Promise<ActionRecord[]>;
  getActionStats: () => Promise<ActionStats>;

  // Quarantine
  getQuarantineStats: () => Promise<{ totalFiles: number; totalSize: number }>;
  purgeQuarantine: () => Promise<{ purgedFiles: number; freedBytes: number }>;

  // Scan History
  getScanHistory: (limit?: number) => Promise<ScanRecord[]>;

  // Preferences
  getPreferences: () => Promise<Record<string, string>>;
  setPreference: (key: string, value: string) => Promise<{ success: boolean }>;

  // Utilities
  showInExplorer: (filePath: string) => Promise<{ success: boolean }>;
}

contextBridge.exposeInMainWorld('willdrive', {
  // Drives
  listDrives: () => ipcRenderer.invoke('drives:list'),
  pickFolder: () => ipcRenderer.invoke('dialog:pick-folder'),

  // Scanning
  startScan: (rootPath: string) => ipcRenderer.invoke('scan:start', rootPath),
  cancelScan: () => ipcRenderer.invoke('scan:cancel'),
  onScanProgress: (callback: (progress: any) => void) => {
    const handler = (_event: any, progress: any) => callback(progress);
    ipcRenderer.on('scan:progress', handler);
    return () => ipcRenderer.removeListener('scan:progress', handler);
  },

  // Actions
  executeAction: (params) => ipcRenderer.invoke('action:execute', params),
  executeBatch: (operations) => ipcRenderer.invoke('action:batch', operations),
  undoAction: (actionId: number) => ipcRenderer.invoke('action:undo', actionId),
  getActionHistory: (limit?: number, offset?: number) => ipcRenderer.invoke('action:history', limit, offset),
  getActionStats: () => ipcRenderer.invoke('action:stats'),

  // Quarantine
  getQuarantineStats: () => ipcRenderer.invoke('quarantine:stats'),
  purgeQuarantine: () => ipcRenderer.invoke('quarantine:purge'),

  // Scan History
  getScanHistory: (limit?: number) => ipcRenderer.invoke('history:scans', limit),

  // Preferences
  getPreferences: () => ipcRenderer.invoke('prefs:getAll'),
  setPreference: (key: string, value: string) => ipcRenderer.invoke('prefs:set', key, value),

  // Utilities
  showInExplorer: (filePath: string) => ipcRenderer.invoke('shell:showInExplorer', filePath),
} as WillDriveAPI);
