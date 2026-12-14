import type { AlertCondition, AssetDefinition, AssetGroup, Lang } from '../types';

const LANG_KEY = 'mt_lang_v1';

export function loadLang(): Lang {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved === 'zh' || saved === 'en') return saved;
  return 'en';
}

export function saveLang(lang: Lang) {
  localStorage.setItem(LANG_KEY, lang);
}

const ASSET_EN_NAMES: Record<string, string> = {
  brent: 'Brent Crude',
  xau: 'Spot Gold',
  copper: 'COMEX Copper',
  indium: 'Indium 99.99%',
  dxy: 'Dollar Index',
  usdjpy: 'USD / JPY',
  usdcnh: 'USD / CNH',
  vix: 'VIX Index',
  nq: 'Nasdaq 100 Fut',
  n225: 'Nikkei 225',
  a50: 'FTSE A50 Fut',
  hstech: 'Hang Seng Tech',
  hxc: 'Golden Dragon',
  sox: 'PHLX Semi',
  hynix: 'SK Hynix',
  tsm: 'TSMC',
  mu: 'Micron',
  btc: 'Bitcoin Spot',
  eth: 'Ethereum Spot',
  // Preset codes
  '105.NVDA': 'NVIDIA',
  '103.ES00Y': 'S&P 500 Fut',
  '100.KS11': 'KOSPI',
  '1.000300': 'CSI 300',
  '100.HSI': 'Hang Seng',
  JO_92232: 'Spot Silver',
  JO_108878: 'WTI Crude',
  '122.XAG': 'Spot Silver',
  '102.CL00Y': 'WTI Crude',
  SOL: 'Solana Spot',
  '105.AMD': 'AMD',
  '105.AVGO': 'Broadcom',
};

export function getAssetDisplayName(
  asset: Pick<AssetDefinition, 'id' | 'name' | 'shortCode' | 'providerCode'>,
  lang: Lang
): string {
  if (lang === 'zh') return asset.name;
  return ASSET_EN_NAMES[asset.id] ?? ASSET_EN_NAMES[asset.providerCode] ?? asset.shortCode ?? asset.name;
}

export function translateSubLabel(label: string, lang: Lang): string {
  if (lang === 'zh') return label;
  if (label === '在岸') return 'Onshore';
  return label;
}

export function translateSource(source: string | undefined, lang: Lang): string {
  if (!source) return '--';
  if (lang === 'zh') return source;
  return source
    .replace('金投网 + 东财K线', 'JinTou + EM K-line')
    .replace('金投网', 'JinTou')
    .replace('TE 现货日更', 'TE Spot Daily')
    .replace('TradingEconomics 现货日更', 'TE Spot Daily')
    .replace('东方财富(兜底)', 'EastMoney (Fallback)')
    .replace('东方财富', 'EastMoney')
    .replace('华尔街见闻', 'WSCN')
    .replace('OKX 实时', 'OKX Live')
    .replace('Binance 实时', 'Binance Live')
    .replace('新浪实时缓存', 'Sina Cache')
    .replace('新浪实时', 'Sina Live')
    .replace('新浪直连', 'Sina Direct')
    .replace('新浪', 'Sina')
    .replace('初始化中', 'Init')
    .replace('加载中', 'Loading')
    .replace('暂无', 'N/A');
}

export const TEXT = {
  zh: {
    docTitle: 'MacroTape · 全球宏观与跨资产一屏终端',
    brandTagline: '全球宏观一屏终端',
    addSymbol: '添加标的',
    addSymbolTooltip: '搜索添加标的 (Ctrl+K)',
    colorCn: '红涨绿跌',
    colorUs: '绿涨红跌',
    colorTooltip: '切换涨跌色习惯（A股红涨绿跌 / 国际绿涨红跌）',
    fitMode: '一屏适配',
    spaciousMode: '舒展滚动',
    fitTooltip: '当前：一屏零滚动模式（点击切换舒展滚动）',
    spaciousTooltip: '当前：舒展滚动模式（点击切换一屏零滚动）',
    themeTooltip: '切换深浅主题',
    alertsTooltip: '价格与涨跌幅预警中心',
    settingsTooltip: '数据源状态与代理设置',
    refreshTooltip: '手动刷新（上次更新',
    proxyPrefix: '代理',
    directPrefix: '直连',
    loading: '加载中',
    langSwitchTooltip: 'Switch to English',

    // Sections
    secCommodities: '大宗商品',
    secFx: '外汇与情绪',
    secIndices: '全球股指与中国锚点',
    secSemis: 'AI 与半导体链',
    secCrypto: '加密现货 24/7',
    secCustom: '自选扩展区',
    semisViewEquities: '股市链',
    semisViewSpot: '现货链',
    semisViewEquitiesTip: '查看半导体与 AI 核心股票走势',
    semisViewSpotTip: '切换至 GPU 算力租价、DRAM/NAND 存储与 LLM Token 现货链',
    aiSpotStaleTip: '当前为本地缓存数据，等待源站更新',
    aiSpotColdStartTitle: '历史走势按交易日自动累积中',
    aiSpotColdStartDesc: '已写入本地快照（data/ai-chain-history.json），第 2 个交易日起自动绘制连续趋势曲线。',
    aiSpotRowsUnit: '条明细',
    aiSpotNoRows: '暂无成分明细数据，等待源站首次同步完成',
    alertGroupWatchlist: '行情自选标的',
    alertGroupAiSpot: 'AI 算力与存储现货',
    aiFeedsCompute: 'GPU 算力指数（United Compute）',
    aiFeedsMemory: '存储现货（DRAMeXchange）',
    aiFeedsToken: 'LLM Token 基准（OpenRouter）',
    aiFeedLive: '已同步',
    aiFeedCached: '缓存降级',
    aiFeedInit: '同步中',

    // Treasury
    treasuryTitle: '美债收益率 · 6M–30Y',
    tenors6: '6期限',
    tenors9: '全9期限',
    tenorsToggleTip: '切换展示 6 个核心期限 或 全部 9 个期限（6M–30Y）',
    viewSplit: '分期限',
    viewCurve: '曲线',
    viewSplitTip: '各期限分开展示各自走势曲线',
    viewCurveTip: '6M–30Y 整体收益率曲线（当前 vs 昨收）',
    treasuryPrefix: '美债',
    inverted: '倒挂',
    tooltipCurr: '当前',
    tooltipPrev: '昨收',
    tooltipChange: '变动',
    tooltipClickHint: '点击查看历史走势',
    treasuryModalName: (t: string) => `美国 ${t} 期国债收益率`,

    // Card tooltips
    cardStatusTip: (st: string, src: string) => `状态: ${st} · 来源: ${src}`,
    cardSetAlert: '设置价格/涨跌幅预警',
    cardRemove: '从看板移除',
    removedNotice: (name: string) => `已移除 ${name}`,
    undoBtn: '撤销',

    // Chart Modal
    intervals: { '1m': '分时', '5m': '5分K', '1d': '日K', '1w': '周K' } as Record<'1m' | '5m' | '1d' | '1w', string>,
    setAlert: '设预警',
    high: '最高',
    low: '最低',
    prevClose: '昨收',
    source: '源',
    klineError: '加载 K 线失败：',
    klineEmpty: '当前周期暂无历史数据，请切换日K或5分K查看',
    klineSeries: 'K线',

    // Add Symbol Modal
    addModalTitle: '搜索并添加标的',
    addModalSub: '支持中文/代码搜索全球 A股、港股、美股、韩股、期货、指数与加密现货',
    searchPlaceholder: '输入代码或名称，如 NVDA、英伟达、三星、沪深300、SOL...',
    putInGroup: '放至：',
    groups: {
      commodities: '大宗商品',
      fx: '外汇与情绪',
      indices: '全球股指',
      semis: 'AI 与半导体',
      crypto: '加密现货',
      custom: '自选扩展区',
    } as Record<AssetGroup, string>,
    searchResults: '搜索结果',
    noSearchResults: '未找到匹配标的，换个关键词或股票代码试试',
    added: '已在看板',
    addBtn: '添加',
    quickPresets: '高频关联标的 · 一键添加',

    // Alerts Drawer
    alertsTitle: '价格与异动预警中心',
    conditions: {
      price_above: '价格涨破 ≥',
      price_below: '价格跌破 ≤',
      pct_above: '日内涨幅 ≥ (%)',
      pct_below: '日内跌幅 ≥ (%)',
    } as Record<AlertCondition, string>,
    currentPriceHint: '当前价',
    pctHint: '输入百分比，如 2.5',
    createAlert: '新建',
    configuredAlerts: '已配置预警',
    noAlerts: '暂无预警规则，悬停任意卡片点小铃铛也可快速添加',
    pauseAlert: '暂停预警',
    enableAlert: '启用预警',
    delete: '删除',
    recentTriggers: '最近触发记录',
    clear: '清空',
    noTriggers: '暂无触发记录',
    triggerPriceAbove: (p: string, th: number) => `最新价 ${p} 突破上限 ${th}`,
    triggerPriceBelow: (p: string, th: number) => `最新价 ${p} 跌破下限 ${th}`,
    triggerPctAbove: (pct: string, th: number) => `日内涨幅 ${pct} 达到 +${th}%`,
    triggerPctBelow: (pct: string, th: number) => `日内跌幅 ${pct} 达到 -${Math.abs(th)}%`,

    // Settings Modal
    settingsTitle: '数据源、代理与刷新设置',
    domesticFeedLabel: '国内主力行情源（东财 / 华尔街见闻）',
    domesticOk: '直连正常',
    domesticErr: '连接异常',
    cryptoSourceLabel: '加密现货当前源',
    activeProxyLabel: '当前生效代理（仅用于境外加密源增强）',
    noProxy: '未启用（纯直连）',
    proxyModeLabel: '代理模式',
    proxyAuto: '自动探测系统代理',
    proxyDirect: '纯国内直连',
    proxyManual: '手动指定代理',
    proxyNote: '注：东方财富、华尔街见闻与新浪始终走国内直连，即使关闭代理也能 100% 获取全品种与美债 6M–30Y。',
    pollIntervalLabel: '主力行情刷新频率',
    secUnit: '秒',
    resetDefault: '恢复默认标的与排序',
    resetDone: '已恢复默认标的',
    savedDone: '设置已应用',
    saveApply: '保存应用',
  },

  en: {
    docTitle: 'MacroTape · Global Macro & Cross-Asset Terminal',
    brandTagline: 'Global Macro Terminal',
    addSymbol: 'Add',
    addSymbolTooltip: 'Search & add ticker (Ctrl+K)',
    colorCn: 'Red Up',
    colorUs: 'Green Up',
    colorTooltip: 'Toggle up/down color convention (CN Red-Up / US Green-Up)',
    fitMode: 'Fit',
    spaciousMode: 'Scroll',
    fitTooltip: 'Single-screen zero-scroll fit (click for spacious scroll)',
    spaciousTooltip: 'Spacious scroll mode (click for single-screen fit)',
    themeTooltip: 'Toggle dark / light theme',
    alertsTooltip: 'Price & volatility alerts',
    settingsTooltip: 'Feeds, proxy & refresh settings',
    refreshTooltip: 'Manual refresh (last',
    proxyPrefix: 'Proxy',
    directPrefix: 'Direct',
    loading: 'Loading',
    langSwitchTooltip: '切换为简体中文',

    // Sections
    secCommodities: 'Commodities',
    secFx: 'FX & Volatility',
    secIndices: 'Global Indices & China',
    secSemis: 'AI & Semiconductors',
    secCrypto: 'Crypto 24/7',
    secCustom: 'Custom Watchlist',
    semisViewEquities: 'Equities',
    semisViewSpot: 'Spot',
    semisViewEquitiesTip: 'View semiconductor & AI equities',
    semisViewSpotTip: 'Switch to GPU rental, DRAM/NAND memory & LLM token spot chain',
    aiSpotStaleTip: 'Showing cached snapshot while waiting for upstream refresh',
    aiSpotColdStartTitle: 'Daily Trend Accumulating Locally',
    aiSpotColdStartDesc: 'Daily snapshots are persisted in data/ai-chain-history.json. Continuous trend curves appear automatically from day 2.',
    aiSpotRowsUnit: 'rows',
    aiSpotNoRows: 'No constituent breakdown available yet — waiting for initial sync.',
    alertGroupWatchlist: 'Market Watchlist',
    alertGroupAiSpot: 'AI Compute & Memory Spot',
    aiFeedsCompute: 'GPU Rental Index (United Compute)',
    aiFeedsMemory: 'Memory Spot (DRAMeXchange)',
    aiFeedsToken: 'LLM Token Index (OpenRouter)',
    aiFeedLive: 'Synced',
    aiFeedCached: 'Cached',
    aiFeedInit: 'Syncing',

    // Treasury
    treasuryTitle: 'US Treasury · 6M–30Y',
    tenors6: '6 Tenors',
    tenors9: 'All 9',
    tenorsToggleTip: 'Toggle between 6 core tenors (3×2) and all 9 tenors (3×3)',
    viewSplit: 'Split',
    viewCurve: 'Curve',
    viewSplitTip: 'Individual intraday sparkline per maturity',
    viewCurveTip: '6M–30Y yield curve (Current vs. Prev Close)',
    treasuryPrefix: 'US',
    inverted: 'Inv',
    tooltipCurr: 'Current',
    tooltipPrev: 'Prev',
    tooltipChange: 'Delta',
    tooltipClickHint: 'Click for K-line chart',
    treasuryModalName: (t: string) => `US ${t} Treasury Yield`,

    // Card tooltips
    cardStatusTip: (st: string, src: string) => `Status: ${st} · Feed: ${src}`,
    cardSetAlert: 'Set price / % alert',
    cardRemove: 'Remove from board',
    removedNotice: (name: string) => `Removed ${name}`,
    undoBtn: 'Undo',

    // Chart Modal
    intervals: { '1m': '1m', '5m': '5m', '1d': '1D', '1w': '1W' } as Record<'1m' | '5m' | '1d' | '1w', string>,
    setAlert: 'Alert',
    high: 'High',
    low: 'Low',
    prevClose: 'Prev',
    source: 'Src',
    klineError: 'Failed to load chart: ',
    klineEmpty: 'No data for this interval — try 1D or 5m.',
    klineSeries: 'OHLC',

    // Add Symbol Modal
    addModalTitle: 'Search & Add Instrument',
    addModalSub: 'Search global equities (US/HK/CN/KR), futures, indices, FX & spot crypto',
    searchPlaceholder: 'Ticker or name, e.g. NVDA, AAPL, Samsung, CSI300, SOL...',
    putInGroup: 'Group: ',
    groups: {
      commodities: 'Commodities',
      fx: 'FX & Volatility',
      indices: 'Global Indices',
      semis: 'AI & Semis',
      crypto: 'Crypto 24/7',
      custom: 'Custom',
    } as Record<AssetGroup, string>,
    searchResults: 'Search Results',
    noSearchResults: 'No matching instruments found — try another ticker or keyword.',
    added: 'Added',
    addBtn: 'Add',
    quickPresets: 'Popular Macro & Tech Presets',

    // Alerts Drawer
    alertsTitle: 'Price & Move Alerts',
    conditions: {
      price_above: 'Price ≥',
      price_below: 'Price ≤',
      pct_above: 'Change ≥ (%)',
      pct_below: 'Drop ≥ (%)',
    } as Record<AlertCondition, string>,
    currentPriceHint: 'Last',
    pctHint: 'Percent, e.g. 2.5',
    createAlert: 'Add',
    configuredAlerts: 'Active Rules',
    noAlerts: 'No alerts yet. Hover any card and click the bell icon to add one quickly.',
    pauseAlert: 'Pause',
    enableAlert: 'Enable',
    delete: 'Delete',
    recentTriggers: 'Trigger History',
    clear: 'Clear',
    noTriggers: 'No alerts triggered yet',
    triggerPriceAbove: (p: string, th: number) => `Price ${p} crossed above ${th}`,
    triggerPriceBelow: (p: string, th: number) => `Price ${p} dropped below ${th}`,
    triggerPctAbove: (pct: string, th: number) => `Intraday move ${pct} hit +${th}%`,
    triggerPctBelow: (pct: string, th: number) => `Intraday drop ${pct} hit -${Math.abs(th)}%`,

    // Settings Modal
    settingsTitle: 'Feeds, Proxy & Refresh',
    domesticFeedLabel: 'Primary Direct Feeds (EastMoney / WSCN)',
    domesticOk: 'Connected',
    domesticErr: 'Degraded',
    cryptoSourceLabel: 'Active Crypto Feed',
    activeProxyLabel: 'Active Proxy (crypto feed enhancement)',
    noProxy: 'None (Direct Only)',
    proxyModeLabel: 'Proxy Mode',
    proxyAuto: 'Auto-Detect Proxy',
    proxyDirect: 'Direct Only',
    proxyManual: 'Manual Proxy',
    proxyNote: 'Primary global & US Treasury feeds always connect directly without a proxy.',
    pollIntervalLabel: 'Refresh Interval',
    secUnit: 's',
    resetDefault: 'Reset Watchlist & Order',
    resetDone: 'Defaults restored',
    savedDone: 'Settings applied',
    saveApply: 'Save & Apply',
  },
} as const;
