/**
 * Drive detection service.
 * Lists available drives on Windows with capacity information.
 */

import { execSync } from 'node:child_process';
const log = { info: console.log, error: console.error, warn: console.warn };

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

export async function getDrives(): Promise<DriveInfo[]> {
  try {
    // Use WMIC to get drive info on Windows
    const output = execSync(
      'wmic logicaldisk get Caption,Description,DriveType,FileSystem,FreeSpace,Size,VolumeName /format:csv',
      { encoding: 'utf-8', timeout: 10000 }
    );

    const lines = output.trim().split('\n').filter(l => l.trim().length > 0);
    if (lines.length < 2) return [];

    const drives: DriveInfo[] = [];

    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',');
      if (parts.length < 8) continue;

      const [_node, caption, description, driveType, fileSystem, freeSpace, size, volumeName] = parts.map(s => s.trim());

      if (!caption || !size || size === '') continue;

      const totalSize = parseInt(size, 10);
      const free = parseInt(freeSpace || '0', 10);
      const used = totalSize - free;

      let type: DriveInfo['type'] = 'unknown';
      switch (driveType) {
        case '2': type = 'removable'; break;
        case '3': type = 'local'; break;
        case '4': type = 'network'; break;
      }

      drives.push({
        letter: caption,
        label: volumeName || description || `${type} drive`,
        type,
        totalSize,
        freeSpace: free,
        usedSpace: used,
        usedPercent: totalSize > 0 ? Math.round((used / totalSize) * 100) : 0,
        fileSystem: fileSystem || 'Unknown',
      });
    }

    log.info(`Found ${drives.length} drives`);
    return drives;
  } catch (err) {
    log.error('Drive detection failed:', err);
    return [];
  }
}
