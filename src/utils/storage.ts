import type { AlertRule, AssetDefinition, ColorScheme, DensityMode, ThemeMode } from '../types';

const KEYS = {
  watchlist: 'mt_watchlist_v1',
  theme: 'mt_theme_v1',
  colorScheme: 'mt_color_scheme_v1',
  density: 'mt_density_v1',
  alerts: 'mt_alerts_v1',
};

export function loadWatchlist(): AssetDefinition[] | null {
  try {
    const raw = localStorage.getItem(KEYS.watchlist);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveWatchlist(list: AssetDefinition[]) {
  try {
    localStorage.setItem(KEYS.watchlist, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

export function loadTheme(): ThemeMode {
  return (localStorage.getItem(KEYS.theme) as ThemeMode) || 'dark';
}

export function saveTheme(theme: ThemeMode) {
  localStorage.setItem(KEYS.theme, theme);
}

export function loadColorScheme(): ColorScheme {
  return (localStorage.getItem(KEYS.colorScheme) as ColorScheme) || 'cn';
}

export function saveColorScheme(scheme: ColorScheme) {
  localStorage.setItem(KEYS.colorScheme, scheme);
}

export function loadDensity(): DensityMode {
  return (localStorage.getItem(KEYS.density) as DensityMode) || 'fit';
}

export function saveDensity(density: DensityMode) {
  localStorage.setItem(KEYS.density, density);
}

export function loadAlerts(): AlertRule[] {
  try {
    const raw = localStorage.getItem(KEYS.alerts);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveAlerts(rules: AlertRule[]) {
  try {
    localStorage.setItem(KEYS.alerts, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export const QUICK_ADD_PRESETS: Array<Omit<AssetDefinition, 'id'>> = [
  { name: '英伟达', shortCode: 'NVDA', group: 'semis', provider: 'eastmoney', providerCode: '105.NVDA', decimals: 2, currency: '$', session: 'us_equity' },
  { name: '标普500期货', shortCode: 'ES', group: 'indices', provider: 'eastmoney', providerCode: '103.ES00Y', decimals: 2, session: 'us_futures' },
  { name: '韩国 KOSPI', shortCode: 'KOSPI', group: 'indices', provider: 'eastmoney', providerCode: '100.KS11', decimals: 2, session: 'kr_equity' },
  { name: '沪深300', shortCode: 'CSI300', group: 'indices', provider: 'eastmoney', providerCode: '1.000300', decimals: 2, session: 'hk_equity' },
  { name: '恒生指数', shortCode: 'HSI', group: 'indices', provider: 'eastmoney', providerCode: '100.HSI', decimals: 2, session: 'hk_equity' },
  { name: '现货白银', shortCode: 'XAG/USD', group: 'commodities', provider: 'eastmoney', providerCode: '122.XAG', decimals: 2, currency: '$', session: 'fx' },
  { name: 'WTI 原油', shortCode: 'WTI', group: 'commodities', provider: 'eastmoney', providerCode: '102.CL00Y', decimals: 2, currency: '$', session: 'us_futures' },
  { name: 'Solana 现货', shortCode: 'SOL/USD', group: 'crypto', provider: 'crypto', providerCode: 'SOL', decimals: 2, currency: '$', session: 'crypto' },
  { name: 'AMD', shortCode: 'AMD', group: 'semis', provider: 'eastmoney', providerCode: '105.AMD', decimals: 2, currency: '$', session: 'us_equity' },
  { name: '博通', shortCode: 'AVGO', group: 'semis', provider: 'eastmoney', providerCode: '105.AVGO', decimals: 2, currency: '$', session: 'us_equity' },
];
