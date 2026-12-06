import { proxyManager } from '../proxy.ts';
import type { KlineBar } from '../types.ts';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
};

export interface CryptoQuoteRaw {
  symbol: string; // 'BTC' | 'ETH' | ...
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  source: string;
}

// Rolling in-memory sparkline fallback when only tick quotes (e.g. Sina) are reachable
const tickBuffers = new Map<string, number[]>();

function pushTick(symbol: string, price: number) {
  const arr = tickBuffers.get(symbol) ?? [];
  arr.push(price);
  if (arr.length > 60) arr.shift();
  tickBuffers.set(symbol, arr);
}

async function fetchOkxQuotes(symbols: string[]): Promise<Map<string, CryptoQuoteRaw>> {
  const out = new Map<string, CryptoQuoteRaw>();
  await Promise.all(
    symbols.map(async (sym) => {
      const instId = `${sym.toUpperCase()}-USDT`;
      const url = `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(instId)}`;
      const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 4500);
      if (!res.ok) throw new Error(`OKX HTTP ${res.status}`);
      const json = (await res.json()) as {
        data?: Array<{
          last: string;
          open24h: string;
          high24h: string;
          low24h: string;
        }>;
      };
      const row = json?.data?.[0];
      if (!row) return;
      const price = Number(row.last);
      const prevClose = Number(row.open24h);
      const change = price - prevClose;
      const changePct = prevClose ? (change / prevClose) * 100 : 0;
      if (Number.isFinite(price)) {
        pushTick(sym.toUpperCase(), price);
        out.set(sym.toUpperCase(), {
          symbol: sym.toUpperCase(),
          price,
          prevClose,
          change,
          changePct,
          high: Number(row.high24h),
          low: Number(row.low24h),
          source: 'OKX 实时',
        });
      }
    })
  );
  return out;
}

async function fetchBinanceVisionQuotes(symbols: string[]): Promise<Map<string, CryptoQuoteRaw>> {
  const out = new Map<string, CryptoQuoteRaw>();
  const list = JSON.stringify(symbols.map((s) => `${s.toUpperCase()}USDT`));
  const url = `https://api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(list)}`;
  const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 4500);
  if (!res.ok) throw new Error(`Binance.vision HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{
    symbol: string;
    lastPrice: string;
    prevClosePrice: string;
    priceChange: string;
    priceChangePercent: string;
    highPrice: string;
    lowPrice: string;
  }>;
  for (const row of rows) {
    const sym = row.symbol.replace(/USDT$/, '');
    const price = Number(row.lastPrice);
    if (Number.isFinite(price)) {
      pushTick(sym, price);
      out.set(sym, {
        symbol: sym,
        price,
        prevClose: Number(row.prevClosePrice),
        change: Number(row.priceChange),
        changePct: Number(row.priceChangePercent),
        high: Number(row.highPrice),
        low: Number(row.lowPrice),
        source: 'Binance 实时',
      });
    }
  }
  return out;
}

async function fetchSinaCryptoQuotes(symbols: string[]): Promise<Map<string, CryptoQuoteRaw>> {
  const out = new Map<string, CryptoQuoteRaw>();
  const codes = symbols.map((s) => `btc_btc${s.toLowerCase()}usd`);
  const url = `https://hq.sinajs.cn/list=${codes.join(',')}`;
  const res = await proxyManager.fetchDirect(
    url,
    {
      headers: {
        ...HEADERS,
        Referer: 'https://finance.sina.com.cn/',
      },
    },
    5000
  );
  if (!res.ok) throw new Error(`Sina HTTP ${res.status}`);
  const text = await res.text();
  for (const sym of symbols) {
    const key = `hq_str_btc_btc${sym.toLowerCase()}usd="`;
    const start = text.indexOf(key);
    if (start === -1) continue;
    const end = text.indexOf('";', start);
    if (end === -1) continue;
    const parts = text.slice(start + key.length, end).split(',');
    const price = Number(parts[3]);
    const high = Number(parts[6]);
    const low = Number(parts[7]);
    const prevClose = Number(parts[8]);
    if (Number.isFinite(price) && price > 0) {
      const change = Number.isFinite(prevClose) ? price - prevClose : 0;
      const changePct = prevClose ? (change / prevClose) * 100 : 0;
      pushTick(sym.toUpperCase(), price);
      out.set(sym.toUpperCase(), {
        symbol: sym.toUpperCase(),
        price,
        prevClose: Number.isFinite(prevClose) ? prevClose : price,
        change,
        changePct,
        high: Number.isFinite(high) ? high : price,
        low: Number.isFinite(low) ? low : price,
        source: '新浪直连',
      });
    }
  }
  return out;
}

export async function fetchCryptoQuotes(
  symbols: string[]
): Promise<{ quotes: Map<string, CryptoQuoteRaw>; activeSource: string }> {
  const unique = [...new Set(symbols.map((s) => s.toUpperCase()))];
  if (unique.length === 0) return { quotes: new Map(), activeSource: 'idle' };

  // Tier 1: OKX (real-time 24/7 + full kline support)
  try {
    const okx = await fetchOkxQuotes(unique);
    if (okx.size === unique.length) return { quotes: okx, activeSource: 'OKX 实时' };
    // Fill missing symbols from Sina
    const missing = unique.filter((s) => !okx.has(s));
    const sina = await fetchSinaCryptoQuotes(missing).catch(() => new Map<string, CryptoQuoteRaw>());
    for (const [k, v] of sina) okx.set(k, v);
    if (okx.size > 0) return { quotes: okx, activeSource: 'OKX + 新浪' };
  } catch {
    // continue to tier 2
  }

  // Tier 2: Binance.vision (no HTTP 451 geo-block)
  try {
    const bn = await fetchBinanceVisionQuotes(unique);
    if (bn.size > 0) return { quotes: bn, activeSource: 'Binance 实时' };
  } catch {
    // continue to tier 3
  }

  // Tier 3: Domestic Sina direct (works 100% without proxy in Mainland China)
  try {
    const sina = await fetchSinaCryptoQuotes(unique);
    return { quotes: sina, activeSource: '新浪直连' };
  } catch {
    return { quotes: new Map(), activeSource: 'offline' };
  }
}

function fmtTs(ms: number, withTime: boolean): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}

export async function fetchCryptoSparkline(symbol: string): Promise<number[]> {
  const sym = symbol.toUpperCase();
  try {
    const url = `https://www.okx.com/api/v5/market/candles?instId=${sym}-USDT&bar=15m&limit=48`;
    const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 4500);
    if (res.ok) {
      const json = (await res.json()) as { data?: string[][] };
      const rows = (json?.data ?? []).slice().reverse();
      const closes = rows.map((r) => Number(r[4])).filter(Number.isFinite);
      if (closes.length >= 4) return closes;
    }
  } catch {
    // try binance.vision
  }

  try {
    const url = `https://api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=15m&limit=48`;
    const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 4500);
    if (res.ok) {
      const rows = (await res.json()) as unknown[][];
      const closes = rows.map((r) => Number(r[4])).filter(Number.isFinite);
      if (closes.length >= 4) return closes;
    }
  } catch {
    // fallback to rolling tick buffer
  }

  return tickBuffers.get(sym) ?? [];
}

export async function fetchCryptoKline(
  symbol: string,
  interval: '1m' | '5m' | '1d' | '1w'
): Promise<{ bars: KlineBar[]; source: string }> {
  const sym = symbol.toUpperCase();
  const withTime = interval === '1m' || interval === '5m';

  // Tier 1: OKX candles
  try {
    const barMap: Record<'1m' | '5m' | '1d' | '1w', string> = {
      '1m': '1m',
      '5m': '5m',
      '1d': '1D',
      '1w': '1W',
    };
    const limit = interval === '1m' ? 180 : interval === '5m' ? 140 : 100;
    const url = `https://www.okx.com/api/v5/market/candles?instId=${sym}-USDT&bar=${barMap[interval]}&limit=${limit}`;
    const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 5500);
    if (res.ok) {
      const json = (await res.json()) as { data?: string[][] };
      const rows = (json?.data ?? []).slice().reverse();
      const bars: KlineBar[] = rows.map((r) => ({
        time: fmtTs(Number(r[0]), withTime),
        open: Number(r[1]),
        high: Number(r[2]),
        low: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
      }));
      if (bars.length > 0) return { bars, source: 'OKX' };
    }
  } catch {
    // fallback
  }

  // Tier 2: Binance.vision
  try {
    const limit = interval === '1m' ? 180 : interval === '5m' ? 140 : 100;
    const url = `https://api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=${interval}&limit=${limit}`;
    const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 5500);
    if (res.ok) {
      const rows = (await res.json()) as unknown[][];
      const bars: KlineBar[] = rows.map((r) => ({
        time: fmtTs(Number(r[0]), withTime),
        open: Number(r[1]),
        high: Number(r[2]),
        low: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
      }));
      if (bars.length > 0) return { bars, source: 'Binance' };
    }
  } catch {
    // fallback
  }

  // Tier 3: tick buffer pseudo-series so modal never breaks
  const buf = tickBuffers.get(sym) ?? [];
  const now = Date.now();
  const bars: KlineBar[] = buf.map((p, idx) => ({
    time: fmtTs(now - (buf.length - idx) * 5000, true),
    open: p,
    high: p,
    low: p,
    close: p,
    volume: 0,
  }));
  return { bars, source: '新浪实时缓存' };
}
