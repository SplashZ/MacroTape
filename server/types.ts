export type AssetGroup = 'commodities' | 'fx' | 'indices' | 'semis' | 'crypto' | 'custom';

export type ProviderType = 'eastmoney' | 'wscn' | 'crypto' | 'jintou' | 'indium';

export type MarketStatus = 'open' | 'pre' | 'closed' | '24h' | 'daily';

export interface AssetDefinition {
  id: string;
  name: string;
  shortCode: string;
  group: AssetGroup;
  provider: ProviderType;
  providerCode: string; // e.g. 'JO_92272', '112.B00Y', 'VIX.OTC', 'BTC'
  fallbackEmCode?: string; // EastMoney secid used for kline/sparkline & quote failover
  decimals: number;
  unit?: string;
  currency?: string;
  session:
    | 'us_equity'
    | 'us_futures'
    | 'kr_equity'
    | 'jp_equity'
    | 'hk_equity'
    | 'fx'
    | 'crypto'
    | 'a50'
    | 'vix'
    | 'daily';
  subProviderCode?: string; // e.g. 'USDCNY.OTC' for USD/CNH card
  subLabel?: string;
}

export interface QuoteData {
  id: string;
  name: string;
  shortCode: string;
  group: AssetGroup;
  provider: ProviderType;
  providerCode: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  decimals: number;
  unit?: string;
  currency?: string;
  status: MarketStatus;
  source: string;
  updatedAt: number;
  sparkline: number[];
  subQuote?: {
    label: string;
    price: number;
    changePct: number | null;
  };
  subText?: string;
  rapidMove?: 'up' | 'down' | null;
}

export interface TreasuryTenorPoint {
  tenor: string; // '6M' | '1Y' | '2Y' | '3Y' | '5Y' | '7Y' | '10Y' | '20Y' | '30Y'
  months: number;
  yield: number | null;
  prevYield: number | null;
  changeBp: number | null;
  changePct: number | null;
  core: boolean;
  providerCode: string;
  source: string;
  sparkline: number[];
}

export interface TreasuryCurveData {
  tenors: TreasuryTenorPoint[];
  spread10y2yBp: number | null;
  spread10y6mBp: number | null;
  spread30y2yBp: number | null;
  updatedAt: number;
}

export type AiChainTier = 'compute' | 'memory' | 'token';

export type AiChainMetricId =
  | 'ai_h100'
  | 'ai_b200'
  | 'ai_dxi'
  | 'ai_ddr5'
  | 'ai_token_flagship'
  | 'ai_token_open';

export interface AiChainHistoryPoint {
  date: string; // YYYY-MM-DD
  value: number;
  subValue?: number | null;
  high?: number | null;
  low?: number | null;
  changePct?: number | null;
}

export interface AiChainMetricSummary {
  id: AiChainMetricId;
  tier: AiChainTier;
  nameZh: string;
  nameEn: string;
  shortCode: string;
  value: number | null;
  prevValue: number | null;
  change: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  decimals: number;
  currency?: string;
  unit?: string;
  subLabelZh?: string;
  subLabelEn?: string;
  subValueTextZh?: string;
  subValueTextEn?: string;
  subChangePct?: number | null;
  source: string;
  sourceDate: string | null;
  updatedAt: number;
  stale: boolean;
  sparkline: number[];
  rangeBar?: {
    lowLabel: string;
    highLabel: string;
    pct: number;
  };
}

export interface AiChainFeedHealth {
  ok: boolean;
  source: string;
  updatedAt: number | null;
  sourceDate: string | null;
  stale: boolean;
  error?: string;
}

export interface AiChainSnapshot {
  metrics: AiChainMetricSummary[];
  scissorsRatio: number | null;
  scissorsChangePct: number | null;
  feeds: {
    compute: AiChainFeedHealth;
    memory: AiChainFeedHealth;
    token: AiChainFeedHealth;
  };
  updatedAt: number;
}

export interface AiChainConstituentColumn {
  key: string;
  labelZh: string;
  labelEn: string;
  align?: 'left' | 'right';
}

export interface AiChainConstituentRow {
  id: string;
  cells: Record<string, string | number | null>;
  highlight?: boolean;
  badge?: string;
}

export interface AiChainDetailResponse {
  metric: AiChainMetricSummary;
  methodologyZh: string;
  methodologyEn: string;
  sourceUrl: string;
  history: AiChainHistoryPoint[];
  constituentsTitleZh: string;
  constituentsTitleEn: string;
  columns: AiChainConstituentColumn[];
  rows: AiChainConstituentRow[];
}

export interface SnapshotPayload {
  quotes: Record<string, QuoteData>;
  treasury: TreasuryCurveData;
  aiChain?: AiChainSnapshot;
  serverTime: number;
  proxyInfo: {
    mode: 'auto' | 'manual' | 'direct';
    activeProxy: string | null;
    cryptoSource: string;
    domesticOk: boolean;
  };
}

export interface KlineBar {
  time: string;
  open: number;
  close: number;
  low: number;
  high: number;
  volume: number;
}

export interface KlineResponse {
  id: string;
  name: string;
  interval: '1m' | '5m' | '1d' | '1w';
  source: string;
  bars: KlineBar[];
  prevClose: number | null;
}

export interface SearchResultItem {
  providerCode: string;
  code: string;
  name: string;
  market: string;
  provider: ProviderType;
}
