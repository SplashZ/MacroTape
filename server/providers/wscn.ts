import { proxyManager } from '../proxy.ts';
import type { KlineBar } from '../types.ts';

const WSCN_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Referer: 'https://wallstreetcn.com/',
};

export interface WscnQuoteRaw {
  code: string;
  name: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  prevClose: number | null;
}

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function fetchWscnQuotes(codes: string[]): Promise<Map<string, WscnQuoteRaw>> {
  const result = new Map<string, WscnQuoteRaw>();
  if (codes.length === 0) return result;

  const fields = 'prod_name,last_px,px_change,px_change_rate,high_px,low_px,preclose_px';
  const url = `https://api-ddc-wscn.awtmt.com/market/real?prod_code=${encodeURIComponent(codes.join(','))}&fields=${fields}`;
  const res = await proxyManager.fetchDirect(url, { headers: WSCN_HEADERS }, 7000);
  if (!res.ok) throw new Error(`WSCN HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: {
      fields?: string[];
      snapshot?: Record<string, unknown[]>;
    };
  };

  const fieldList = json?.data?.fields ?? fields.split(',');
  const idx = (f: string) => fieldList.indexOf(f);
  const snapshot = json?.data?.snapshot ?? {};

  for (const [code, arr] of Object.entries(snapshot)) {
    if (!Array.isArray(arr)) continue;
    const price = toNum(arr[idx('last_px')]);
    const prevClose = toNum(arr[idx('preclose_px')]);
    let change = toNum(arr[idx('px_change')]);
    let changePct = toNum(arr[idx('px_change_rate')]);

    if (price !== null && prevClose !== null && prevClose !== 0) {
      if (change === null) change = price - prevClose;
      if (changePct === null) changePct = ((price - prevClose) / prevClose) * 100;
    }

    result.set(code, {
      code,
      name: String(arr[idx('prod_name')] ?? code),
      price,
      change,
      changePct,
      high: toNum(arr[idx('high_px')]),
      low: toNum(arr[idx('low_px')]),
      prevClose,
    });
  }
  return result;
}

function fmtTimestamp(sec: number, includeTime: boolean): string {
  const d = new Date(sec * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (!includeTime) return datePart;
  return `${datePart} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export async function fetchWscnKline(
  code: string,
  interval: '1m' | '5m' | '1d' | '1w',
  count?: number
): Promise<{ bars: KlineBar[]; prevClose: number | null }> {
  const periodMap: Record<'1m' | '5m' | '1d' | '1w', number> = {
    '1m': 60,
    '5m': 300,
    '1d': 86400,
    '1w': 604800,
  };
  const tickCount = count ?? (interval === '1m' ? 180 : interval === '5m' ? 140 : 90);
  const url = `https://api-ddc-wscn.awtmt.com/market/kline?prod_code=${encodeURIComponent(code)}&tick_count=${tickCount}&period_type=${periodMap[interval]}&fields=tick_at,open_px,close_px,high_px,low_px`;
  const res = await proxyManager.fetchDirect(url, { headers: WSCN_HEADERS }, 7000);
  if (!res.ok) throw new Error(`WSCN Kline HTTP ${res.status}`);

  const json = (await res.json()) as {
    data?: {
      fields?: string[];
      candle?: Record<string, { lines?: Array<number[] | { value?: number[] }>; pre_close_px?: number }>;
    };
  };

  const fields = json?.data?.fields ?? ['open_px', 'close_px', 'high_px', 'low_px', 'tick_at'];
  const iOpen = fields.indexOf('open_px');
  const iClose = fields.indexOf('close_px');
  const iHigh = fields.indexOf('high_px');
  const iLow = fields.indexOf('low_px');
  const iTime = fields.indexOf('tick_at');

  const candleObj = json?.data?.candle?.[code];
  const lines = candleObj?.lines ?? [];
  const includeTime = interval === '1m' || interval === '5m';
  const bars: KlineBar[] = [];

  for (const row of lines) {
    const v = Array.isArray(row) ? row : row?.value;
    if (!Array.isArray(v)) continue;
    const open = Number(v[iOpen >= 0 ? iOpen : 0]);
    const close = Number(v[iClose >= 0 ? iClose : 1]);
    const high = Number(v[iHigh >= 0 ? iHigh : 2]);
    const low = Number(v[iLow >= 0 ? iLow : 3]);
    const ts = Number(v[iTime >= 0 ? iTime : 4]);
    if (Number.isFinite(close) && Number.isFinite(ts)) {
      bars.push({
        time: fmtTimestamp(ts, includeTime),
        open,
        close,
        high,
        low,
        volume: 0,
      });
    }
  }

  return {
    bars,
    prevClose: bars.length > 1 ? bars[0].open : null,
  };
}
