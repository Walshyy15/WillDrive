import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'node:path';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
import started from 'electron-squirrel-startup';

// ── Static imports for all services (Vite bundles these into the output) ──
import {
  initDatabase,
  closeDatabase,
  insertScanRecord,
  getActions,
  getActionStats,
  getScanHistory,
  getAllPreferences,
  setPreference,
} from './services/database-service';
import { scanDirectory, cancelScan } from './services/scanner-service';
import { getDrives } from './services/drive-service';
import {
  executeDelete,
  executeArchive,
  executeMove,
  undoAction,
  executeBatch,
  getQuarantineStats,
  purgeQuarantine,
} from './services/action-service';

if (started) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;

const createWindow = () => {
  console.log('[WillDrive] Creating window...');
  
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#8a8a8a',
      height: 40,
    },
    backgroundColor: '#1a1a1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    console.log('[WillDrive] Loading dev URL:', MAIN_WINDOW_VITE_DEV_SERVER_URL);
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
  }
  
  mainWindow.on('closed', () => {
    console.log('[WillDrive] Window closed');
    mainWindow = null;
  });
};

app.whenReady().then(() => {
  try {
    console.log('[WillDrive] App ready, registering handlers...');
    
    // Initialize database
    initDatabase();

  // ── Drive handlers ──

  ipcMain.handle('drives:list', async () => {
    try {
      return await getDrives();
    } catch (err: any) {
      console.error('Failed to list drives:', err);
      return [];
    }
  });

  ipcMain.handle('dialog:pick-folder', async () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
      title: 'Select a folder to scan',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  // ── Scan handlers ──

  ipcMain.handle('scan:start', async (event: any, rootPath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    try {
      const results = await scanDirectory(rootPath, (progress: any) => {
        win?.webContents.send('scan:progress', progress);
      });

      // Log scan to history
      insertScanRecord({
        rootPath: results.rootPath,
        totalFiles: results.totalFiles,
        totalSize: results.totalSize,
        totalDirs: results.totalDirs,
        durationMs: results.scanDurationMs,
        duplicateGroups: results.duplicateGroups.length,
        wastedBytes: results.duplicateWastedBytes,
      });

      return { success: true, data: results };
    } catch (err: any) {
      console.error('Scan failed:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('scan:cancel', async () => {
    cancelScan();
    return { success: true };
  });

  // ── Action handlers ──

  ipcMain.handle('action:execute', async (_event: any, params: {
    action: 'delete' | 'archive' | 'move';
    filePath: string;
    fileSize: number;
    category: string;
    reason: string;
    destinationDir?: string;
  }) => {
    try {
      switch (params.action) {
        case 'delete':
          return executeDelete(params.filePath, params.fileSize, params.category, params.reason);
        case 'archive':
          return executeArchive(params.filePath, params.fileSize, params.category, params.reason);
        case 'move':
          if (!params.destinationDir) return { success: false, actionId: -1, error: 'No destination' };
          return executeMove(params.filePath, params.destinationDir, params.fileSize, params.category, params.reason);
        default:
          return { success: false, actionId: -1, error: 'Unknown action type' };
      }
    } catch (err: any) {
      return { success: false, actionId: -1, error: err.message };
    }
  });

  ipcMain.handle('action:batch', async (_event: any, operations: Array<{
    action: 'delete' | 'archive';
    filePath: string;
    fileSize: number;
    category: string;
    reason: string;
  }>) => {
    try {
      return { success: true, results: executeBatch(operations) };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('action:undo', async (_event: any, actionId: number) => {
    try {
      return undoAction(actionId);
    } catch (err: any) {
      return { success: false, actionId, error: err.message };
    }
  });

  ipcMain.handle('action:history', async (_event: any, limit?: number, offset?: number) => {
    return getActions(limit || 100, offset || 0);
  });

  ipcMain.handle('action:stats', async () => {
    return getActionStats();
  });

  // ── Quarantine handlers ──

  ipcMain.handle('quarantine:stats', async () => {
    return getQuarantineStats();
  });

  ipcMain.handle('quarantine:purge', async () => {
    return purgeQuarantine();
  });

  // ── Scan history ──

  ipcMain.handle('history:scans', async (_event: any, limit?: number) => {
    return getScanHistory(limit || 20);
  });

  // ── Preferences handlers ──

  ipcMain.handle('prefs:getAll', async () => {
    return getAllPreferences();
  });

  ipcMain.handle('prefs:set', async (_event: any, key: string, value: string) => {
    setPreference(key, value);
    return { success: true };
  });

  // ── Utility handlers ──

  ipcMain.handle('shell:showInExplorer', async (_event: any, filePath: string) => {
    shell.showItemInFolder(filePath);
    return { success: true };
  });

    createWindow();

    // Clean up on quit
    app.on('before-quit', () => {
      closeDatabase();
    });
  } catch (err: any) {
    console.error('[WillDrive] Fatal startup error:', err);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
