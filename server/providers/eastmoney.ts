import { proxyManager } from '../proxy.ts';
import type { KlineBar, SearchResultItem } from '../types.ts';

const EM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Referer: 'https://quote.eastmoney.com/',
};

export interface EmQuoteRaw {
  secid: string;
  code: string;
  name: string;
  price: number | null;
  changePct: number | null;
  change: number | null;
  high: number | null;
  low: number | null;
  open: number | null;
  prevClose: number | null;
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '-' || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function fetchEastMoneyQuotes(secids: string[]): Promise<Map<string, EmQuoteRaw>> {
  const result = new Map<string, EmQuoteRaw>();
  if (secids.length === 0) return result;

  const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&invt=2&fields=f12,f13,f14,f2,f3,f4,f15,f16,f17,f18&secids=${encodeURIComponent(secids.join(','))}`;
  const res = await proxyManager.fetchDirect(url, { headers: EM_HEADERS }, 7000);
  if (!res.ok) throw new Error(`EastMoney HTTP ${res.status}`);
  const json = (await res.json()) as { data?: { diff?: Array<Record<string, unknown>> } };
  const rows = json?.data?.diff ?? [];

  for (const row of rows) {
    const secid = `${row.f13}.${row.f12}`;
    const price = toNum(row.f2);
    const prevClose = toNum(row.f18);
    let change = toNum(row.f4);
    let changePct = toNum(row.f3);

    if (price !== null && prevClose !== null && prevClose !== 0) {
      if (change === null) change = price - prevClose;
      if (changePct === null) changePct = ((price - prevClose) / prevClose) * 100;
    }

    result.set(secid, {
      secid,
      code: String(row.f12 ?? ''),
      name: String(row.f14 ?? ''),
      price,
      changePct,
      change,
      high: toNum(row.f15),
      low: toNum(row.f16),
      open: toNum(row.f17),
      prevClose,
    });
  }
  return result;
}

function downsample(points: number[], target = 48): number[] {
  if (points.length <= target) return points;
  const out: number[] = [];
  const step = (points.length - 1) / (target - 1);
  for (let i = 0; i < target; i++) {
    out.push(points[Math.round(i * step)]);
  }
  return out;
}

export async function fetchEastMoneySparkline(secid: string): Promise<number[]> {
  try {
    const url = `https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=${encodeURIComponent(secid)}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53&ndays=1`;
    const res = await proxyManager.fetchDirect(url, { headers: EM_HEADERS }, 6000);
    if (res.ok) {
      const json = (await res.json()) as { data?: { trends?: string[] } };
      const trends = json?.data?.trends ?? [];
      if (trends.length >= 4) {
        const prices = trends
          .map((line) => Number(line.split(',')[2]))
          .filter((n) => Number.isFinite(n));
        if (prices.length >= 4) return downsample(prices, 52);
      }
    }
  } catch {
    // fallback to daily kline below
  }

  // Fallback: last 30 daily closes
  try {
    const k = await fetchEastMoneyKline(secid, '1d', 36);
    return k.bars.map((b) => b.close);
  } catch {
    return [];
  }
}

export async function fetchEastMoneyKline(
  secid: string,
  interval: '1m' | '5m' | '1d' | '1w',
  limit?: number
): Promise<{ bars: KlineBar[]; prevClose: number | null }> {
  // For 1m intraday, trends2 is universally supported across futures, FX, bonds, KR/US/HK stocks
  if (interval === '1m') {
    const url = `https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=${encodeURIComponent(secid)}&fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56&ndays=1`;
    const res = await proxyManager.fetchDirect(url, { headers: EM_HEADERS }, 7000);
    if (res.ok) {
      const json = (await res.json()) as { data?: { preClose?: number; trends?: string[] } };
      const trends = json?.data?.trends ?? [];
      if (trends.length > 0) {
        const bars: KlineBar[] = [];
        for (const line of trends) {
          const p = line.split(',');
          const open = Number(p[1]);
          const close = Number(p[2]);
          const high = Number(p[3]);
          const low = Number(p[4]);
          const vol = Number(p[5] ?? 0);
          if (Number.isFinite(close)) {
            bars.push({
              time: p[0],
              open: Number.isFinite(open) ? open : close,
              close,
              high: Number.isFinite(high) ? high : close,
              low: Number.isFinite(low) ? low : close,
              volume: Number.isFinite(vol) ? vol : 0,
            });
          }
        }
        return {
          bars: bars.slice(-(limit ?? 360)),
          prevClose: toNum(json?.data?.preClose),
        };
      }
    }
  }

  const kltMap: Record<'1m' | '5m' | '1d' | '1w', number> = {
    '1m': 1,
    '5m': 5,
    '1d': 101,
    '1w': 102,
  };
  const lmt = limit ?? (interval === '5m' ? 180 : interval === '1d' ? 120 : 90);
  const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(secid)}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56&klt=${kltMap[interval]}&fqt=1&end=20500101&lmt=${lmt}`;
  const res = await proxyManager.fetchDirect(url, { headers: EM_HEADERS }, 7000);
  if (!res.ok) throw new Error(`EastMoney Kline HTTP ${res.status}`);
  const json = (await res.json()) as { data?: { preKPrice?: number; klines?: string[] } };
  const klines = json?.data?.klines ?? [];

  const bars: KlineBar[] = [];
  for (const line of klines) {
    const p = line.split(',');
    const open = Number(p[1]);
    const close = Number(p[2]);
    const high = Number(p[3]);
    const low = Number(p[4]);
    const vol = Number(p[5] ?? 0);
    if (Number.isFinite(close)) {
      bars.push({
        time: p[0],
        open,
        close,
        high,
        low,
        volume: Number.isFinite(vol) ? vol : 0,
      });
    }
  }
  return {
    bars,
    prevClose: toNum(json?.data?.preKPrice),
  };
}

export async function searchEastMoneySymbols(query: string): Promise<SearchResultItem[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(q)}&type=14&count=12`;
  const res = await proxyManager.fetchDirect(url, { headers: EM_HEADERS }, 5000);
  if (!res.ok) return [];
  const json = (await res.json()) as {
    QuotationCodeTable?: {
      Data?: Array<{
        QuoteID?: string;
        Code?: string;
        Name?: string;
        SecurityTypeName?: string;
      }>;
    };
  };
  const items = json?.QuotationCodeTable?.Data ?? [];
  return items
    .filter((it) => it.QuoteID && it.Name)
    .map((it) => ({
      providerCode: String(it.QuoteID),
      code: String(it.Code ?? it.QuoteID),
      name: String(it.Name),
      market: String(it.SecurityTypeName ?? '全球行情'),
      provider: 'eastmoney' as const,
    }));
}
