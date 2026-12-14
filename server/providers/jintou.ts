import { proxyManager } from '../proxy.ts';
import type { KlineBar } from '../types.ts';

const JINTOU_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Referer: 'https://quote.cngold.org/',
};

const SINA_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Referer: 'https://finance.sina.com.cn/',
};

export interface JinTouQuoteRaw {
  code: string;
  name: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  quoteTime: number | null;
  source?: string;
}

// Zero-cache 1-3s Sina live feed mapping for JinTou codes (eliminates JinTou's 15s nginx max-age cache)
const JINTOU_TO_SINA: Record<string, { sinaCode: string; divisor: number; kind: 'hf' | 'fx' }> = {
  JO_92272: { sinaCode: 'hf_OIL', divisor: 1, kind: 'hf' },   // Brent Crude
  JO_92233: { sinaCode: 'hf_XAU', divisor: 1, kind: 'hf' },   // Spot Gold
  JO_50814: { sinaCode: 'hf_HG', divisor: 100, kind: 'hf' },  // COMEX Copper (USc/lb -> USD/lb)
  JO_108878: { sinaCode: 'hf_CL', divisor: 1, kind: 'hf' },   // WTI Crude
  JO_92232: { sinaCode: 'hf_XAG', divisor: 1, kind: 'hf' },   // Spot Silver
  JO_92237: { sinaCode: 'DINIW', divisor: 1, kind: 'fx' },    // US Dollar Index (DXY)
};

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

function toNumAllowZero(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fmtTs(ms: number, withTime: boolean): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}

async function fetchSinaFastQuotes(codes: string[]): Promise<Map<string, JinTouQuoteRaw>> {
  const out = new Map<string, JinTouQuoteRaw>();
  const mapped = codes
    .map((c) => ({ code: c, cfg: JINTOU_TO_SINA[c] }))
    .filter((x): x is { code: string; cfg: { sinaCode: string; divisor: number; kind: 'hf' | 'fx' } } => Boolean(x.cfg));
  if (mapped.length === 0) return out;

  const list = mapped.map((m) => m.cfg.sinaCode).join(',');
  const url = `https://hq.sinajs.cn/list=${list}`;
  const res = await proxyManager.fetchDirect(url, { headers: SINA_HEADERS }, 4500);
  if (!res.ok) throw new Error(`Sina HTTP ${res.status}`);
  const text = await res.text();

  for (const { code, cfg } of mapped) {
    const key = `hq_str_${cfg.sinaCode}="`;
    const start = text.indexOf(key);
    if (start === -1) continue;
    const end = text.indexOf('";', start);
    if (end === -1) continue;
    const parts = text.slice(start + key.length, end).split(',');

    let price: number | null = null;
    let prevClose: number | null = null;
    let high: number | null = null;
    let low: number | null = null;

    if (cfg.kind === 'hf') {
      // hf_*: [0]=price, [4]=high, [5]=low, [7]=prevClose
      price = toNum(parts[0]);
      high = toNum(parts[4]);
      low = toNum(parts[5]);
      prevClose = toNum(parts[7]);
    } else {
      // DINIW: [0]=time, [1]=price, [3]=prevClose, [6]=high, [7]=low
      price = toNum(parts[1]);
      prevClose = toNum(parts[3]);
      high = toNum(parts[6]);
      low = toNum(parts[7]);
    }

    if (price === null) continue;
    const d = cfg.divisor;
    const adjPrice = price / d;
    const adjPrev = prevClose !== null ? prevClose / d : null;
    const adjHigh = high !== null ? high / d : null;
    const adjLow = low !== null ? low / d : null;
    const change = adjPrev !== null ? adjPrice - adjPrev : null;
    const changePct = adjPrev && change !== null ? (change / adjPrev) * 100 : null;

    out.set(code, {
      code,
      name: code,
      price: adjPrice,
      prevClose: adjPrev,
      change,
      changePct,
      high: adjHigh,
      low: adjLow,
      quoteTime: Date.now(),
      source: '新浪实时',
    });
  }

  return out;
}

export async function fetchJinTouQuotes(codes: string[]): Promise<Map<string, JinTouQuoteRaw>> {
  const result = new Map<string, JinTouQuoteRaw>();
  if (codes.length === 0) return result;

  // Tier 1: Zero-cache 1-3s Sina live feed
  try {
    const fast = await fetchSinaFastQuotes(codes);
    for (const [k, v] of fast) result.set(k, v);
    if (result.size === codes.length) return result;
  } catch {
    // fall through to JinTou
  }

  // Tier 2: JinTou live feed (covers any unmapped codes or Sina failover)
  const missing = codes.filter((c) => !result.has(c));
  const url = `https://api.jijinhao.com/quoteCenter/realTime.htm?codes=${encodeURIComponent(missing.join(','))}&_=${Date.now()}`;
  const res = await proxyManager.fetchDirect(url, { headers: JINTOU_HEADERS }, 5000);
  if (!res.ok) {
    if (result.size > 0) return result;
    throw new Error(`JinTou HTTP ${res.status}`);
  }

  const rawText = await res.text();
  const jsonStr = rawText.replace(/^var\s+quote_json\s*=\s*/, '').replace(/;\s*$/, '').trim();
  const parsed = JSON.parse(jsonStr) as Record<string, Record<string, unknown>>;

  for (const code of missing) {
    const row = parsed?.[code];
    if (!row || typeof row !== 'object') continue;
    const price = toNum(row.q63);
    const prevClose = toNum(row.q2);
    let change = toNumAllowZero(row.q70);
    let changePct = toNumAllowZero(row.q80);

    if (price !== null && prevClose !== null && prevClose !== 0) {
      if (change === null) change = price - prevClose;
      if (changePct === null) changePct = ((price - prevClose) / prevClose) * 100;
    }

    result.set(code, {
      code,
      name: String(row.showName ?? code),
      price,
      prevClose,
      change,
      changePct,
      high: toNum(row.q3),
      low: toNum(row.q4),
      quoteTime: toNum(row.time),
      source: '金投网',
    });
  }

  return result;
}

export async function fetchJinTouKline(
  code: string,
  interval: '1m' | '5m' | '1d' | '1w',
  pageSize?: number
): Promise<{ bars: KlineBar[]; prevClose: number | null }> {
  // JinTou history styles: 1=5m, 6=15m, 2=1h, 3=1d, 4=1w
  const styleMap: Record<'1m' | '5m' | '1d' | '1w', number> = {
    '1m': 1,
    '5m': 1,
    '1d': 3,
    '1w': 4,
  };
  const limit = pageSize ?? (interval === '1m' ? 144 : interval === '5m' ? 144 : interval === '1d' ? 100 : 80);
  const url = `https://api.jijinhao.com/quoteCenter/history.htm?code=${encodeURIComponent(code)}&style=${styleMap[interval]}&pageSize=${limit}&needField=128,129,70&_=${Date.now()}`;
  const res = await proxyManager.fetchDirect(url, { headers: JINTOU_HEADERS }, 6000);
  if (!res.ok) throw new Error(`JinTou Kline HTTP ${res.status}`);

  const rawText = await res.text();
  const jsonStr = rawText.replace(/^var\s+quote_json\s*=\s*/, '').replace(/;\s*$/, '').trim();
  const parsed = JSON.parse(jsonStr) as {
    data?: Array<{
      q1?: number;
      q2?: number;
      q3?: number;
      q4?: number;
      q60?: number;
      time?: number;
    }>;
  };

  const rows = (parsed?.data ?? []).slice().sort((a, b) => Number(a.time ?? 0) - Number(b.time ?? 0));
  const withTime = interval === '1m' || interval === '5m';
  const bars: KlineBar[] = [];

  for (const r of rows) {
    const open = Number(r.q1);
    const close = Number(r.q2);
    const high = Number(r.q3);
    const low = Number(r.q4);
    const volume = Number(r.q60 ?? 0);
    const ts = Number(r.time);
    if (Number.isFinite(close) && Number.isFinite(ts)) {
      bars.push({
        time: fmtTs(ts, withTime),
        open: Number.isFinite(open) ? open : close,
        close,
        high: Number.isFinite(high) ? high : close,
        low: Number.isFinite(low) ? low : close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }
  }

  return {
    bars,
    prevClose: bars.length > 0 ? bars[0].open : null,
  };
}

export async function fetchJinTouSparkline(code: string): Promise<number[]> {
  try {
    const res = await fetchJinTouKline(code, '5m', 48);
    const closes = res.bars.map((b) => b.close).filter(Number.isFinite);
    if (closes.length >= 4) return closes;
  } catch {
    // try daily fallback
  }
  try {
    const res = await fetchJinTouKline(code, '1d', 30);
    return res.bars.map((b) => b.close).filter(Number.isFinite);
  } catch {
    return [];
  }
}
