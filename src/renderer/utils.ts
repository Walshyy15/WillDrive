/** Format bytes to human-readable string */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/** Format a timestamp to a relative "time ago" string */
export function timeAgo(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days < 1) return 'Today';
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}yr ago`;
}

/** Category icons */
export const CATEGORY_ICONS: Record<string, string> = {
  documents: '📄', images: '🖼️', videos: '🎬', audio: '🎵',
  archives: '📦', installers: '💿', code: '💻', databases: '🗄️',
  fonts: '🔤', shortcuts: '🔗', system: '⚙️', temp: '🗑️',
  screenshots: '📸', misc: '📁',
};

/** Category colors for visualizations */
export const CATEGORY_COLORS: Record<string, string> = {
  documents: '#60CDFF', images: '#CA64EA', videos: '#F7630C',
  audio: '#0F7B0F', archives: '#8E562E', installers: '#4CC2FF',
  code: '#FFB900', databases: '#E74856', fonts: '#A4262C',
  shortcuts: '#747474', system: '#505050', temp: '#D13438',
  screenshots: '#9B59B6', misc: '#888888',
};

/** Get a confidence label and color from a clutter score */
export function getConfidenceLevel(score: number): {
  label: string;
  color: string;
  dots: string;
  tier: 'high' | 'confident' | 'uncertain' | 'low';
} {
  if (score >= 70) return { label: 'Very confident', color: '#6CCB5F', dots: '●●●', tier: 'high' };
  if (score >= 50) return { label: 'Confident', color: '#60CDFF', dots: '●●○', tier: 'confident' };
  if (score >= 30) return { label: 'Uncertain', color: '#FCB64D', dots: '●○○', tier: 'uncertain' };
  return { label: 'Needs review', color: '#FF6B6B', dots: '○○○', tier: 'low' };
}
