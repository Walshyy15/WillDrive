/**
 * Rule-based file classifier for MVP.
 * Classifies files into categories based on extension + path context.
 * Will be enhanced with ONNX model in Phase 2.
 */

export type FileCategory =
  | 'documents'
  | 'images'
  | 'videos'
  | 'audio'
  | 'archives'
  | 'installers'
  | 'code'
  | 'databases'
  | 'fonts'
  | 'shortcuts'
  | 'system'
  | 'temp'
  | 'screenshots'
  | 'misc';

const EXTENSION_MAP: Record<string, FileCategory> = {
  // Documents
  '.pdf': 'documents', '.doc': 'documents', '.docx': 'documents',
  '.txt': 'documents', '.rtf': 'documents', '.odt': 'documents',
  '.xls': 'documents', '.xlsx': 'documents', '.csv': 'documents',
  '.ppt': 'documents', '.pptx': 'documents', '.md': 'documents',
  '.epub': 'documents', '.mobi': 'documents',

  // Images
  '.jpg': 'images', '.jpeg': 'images', '.png': 'images',
  '.gif': 'images', '.bmp': 'images', '.svg': 'images',
  '.webp': 'images', '.ico': 'images', '.tiff': 'images',
  '.tif': 'images', '.raw': 'images', '.cr2': 'images',
  '.nef': 'images', '.heic': 'images', '.avif': 'images',
  '.psd': 'images', '.ai': 'images', '.xcf': 'images',

  // Videos
  '.mp4': 'videos', '.mkv': 'videos', '.avi': 'videos',
  '.mov': 'videos', '.wmv': 'videos', '.flv': 'videos',
  '.webm': 'videos', '.m4v': 'videos', '.mpg': 'videos',
  '.mpeg': 'videos', '.3gp': 'videos', '.mts': 'videos',

  // Audio
  '.mp3': 'audio', '.wav': 'audio', '.flac': 'audio',
  '.aac': 'audio', '.ogg': 'audio', '.wma': 'audio',
  '.m4a': 'audio', '.opus': 'audio', '.mid': 'audio',
  '.midi': 'audio',

  // Archives
  '.zip': 'archives', '.rar': 'archives', '.7z': 'archives',
  '.tar': 'archives', '.gz': 'archives', '.bz2': 'archives',
  '.xz': 'archives', '.zst': 'archives', '.cab': 'archives',
  '.iso': 'archives',

  // Installers
  '.exe': 'installers', '.msi': 'installers', '.msix': 'installers',
  '.appx': 'installers', '.deb': 'installers', '.rpm': 'installers',
  '.dmg': 'installers', '.pkg': 'installers', '.appimage': 'installers',

  // Code / Development
  '.js': 'code', '.jsx': 'code', '.ts': 'code', '.tsx': 'code',
  '.py': 'code', '.java': 'code', '.c': 'code', '.cpp': 'code',
  '.h': 'code', '.cs': 'code', '.go': 'code', '.rs': 'code',
  '.rb': 'code', '.php': 'code', '.swift': 'code', '.kt': 'code',
  '.html': 'code', '.css': 'code', '.scss': 'code', '.less': 'code',
  '.json': 'code', '.xml': 'code', '.yaml': 'code', '.yml': 'code',
  '.toml': 'code', '.ini': 'code', '.cfg': 'code',
  '.sh': 'code', '.bat': 'code', '.ps1': 'code',
  '.sql': 'code', '.graphql': 'code',

  // Databases
  '.db': 'databases', '.sqlite': 'databases', '.sqlite3': 'databases',
  '.mdb': 'databases', '.accdb': 'databases',

  // Fonts
  '.ttf': 'fonts', '.otf': 'fonts', '.woff': 'fonts',
  '.woff2': 'fonts', '.eot': 'fonts',

  // Shortcuts / Links
  '.lnk': 'shortcuts', '.url': 'shortcuts', '.desktop': 'shortcuts',
  '.webloc': 'shortcuts',

  // System / Temp
  '.sys': 'system', '.dll': 'system', '.drv': 'system',
  '.tmp': 'temp', '.temp': 'temp', '.bak': 'temp',
  '.log': 'temp', '.cache': 'temp', '.crdownload': 'temp',
  '.part': 'temp', '.partial': 'temp',
};

// Path-based context refinements
const SCREENSHOT_PATTERNS = [
  /screenshot/i, /screen.?shot/i, /capture/i,
  /snip/i, /clip/i, /screen.?cap/i,
];

const TEMP_PATH_PATTERNS = [
  /[\\\/]temp[\\\/]/i, /[\\\/]tmp[\\\/]/i,
  /[\\\/]cache[\\\/]/i, /[\\\/]\.cache[\\\/]/i,
  /appdata[\\\/]local[\\\/]temp/i,
];

export function classifyFile(
  filename: string,
  extension: string,
  fullPath: string,
): FileCategory {
  // 1. Check for screenshot by filename pattern
  if (SCREENSHOT_PATTERNS.some(p => p.test(filename))) {
    return 'screenshots';
  }

  // 2. Check for temp file by path context
  if (TEMP_PATH_PATTERNS.some(p => p.test(fullPath))) {
    return 'temp';
  }

  // 3. Extension-based lookup
  const category = EXTENSION_MAP[extension];
  if (category) return category;

  // 4. Check for known temp-like filenames
  const lowerName = filename.toLowerCase();
  if (
    lowerName.startsWith('~$') || // Office temp files
    lowerName.startsWith('~') ||
    lowerName.endsWith('.tmp') ||
    lowerName === 'thumbs.db' ||
    lowerName === 'desktop.ini' ||
    lowerName === '.ds_store'
  ) {
    return 'temp';
  }

  return 'misc';
}

/** Get a human-readable label for a category */
export function getCategoryLabel(category: FileCategory): string {
  const labels: Record<FileCategory, string> = {
    documents: 'Documents',
    images: 'Images',
    videos: 'Videos',
    audio: 'Audio',
    archives: 'Archives',
    installers: 'Installers',
    code: 'Code & Dev',
    databases: 'Databases',
    fonts: 'Fonts',
    shortcuts: 'Shortcuts',
    system: 'System Files',
    temp: 'Temp & Cache',
    screenshots: 'Screenshots',
    misc: 'Miscellaneous',
  };
  return labels[category] || 'Unknown';
}

/** Get icon for a category */
export function getCategoryIcon(category: FileCategory): string {
  const icons: Record<FileCategory, string> = {
    documents: '📄',
    images: '🖼️',
    videos: '🎬',
    audio: '🎵',
    archives: '📦',
    installers: '💿',
    code: '💻',
    databases: '🗄️',
    fonts: '🔤',
    shortcuts: '🔗',
    system: '⚙️',
    temp: '🗑️',
    screenshots: '📸',
    misc: '📁',
  };
  return icons[category] || '📁';
}
