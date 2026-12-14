import { proxyManager } from '../proxy.ts';
import type { KlineBar } from '../types.ts';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

export interface IndiumQuoteRaw {
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  monthlyPct: number | null;
  yearlyPct: number | null;
  dateLabel: string;
  sparkline: number[];
  source: string;
}

let cachedIndium: { data: IndiumQuoteRaw; fetchedAt: number } | null = null;

function parseNum(s?: string): number | null {
  if (!s) return null;
  const cleaned = s.replace(/[,%\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export async function fetchIndiumQuote(force = false): Promise<IndiumQuoteRaw | null> {
  // Indium is a daily spot benchmark; cache for 15 minutes to avoid redundant HTML fetches
  if (!force && cachedIndium && Date.now() - cachedIndium.fetchedAt < 15 * 60_000) {
    return cachedIndium.data;
  }

  const url = 'https://tradingeconomics.com/commodity/indium';
  let html = '';

  // Direct works without proxy; fall back to global proxy if direct fails
  try {
    const res = await proxyManager.fetchDirect(url, { headers: HEADERS }, 7000);
    if (res.ok) html = await res.text();
  } catch {
    // try proxy below
  }

  if (!html) {
    try {
      const res = await proxyManager.fetchGlobal(url, { headers: HEADERS }, 7000);
      if (res.ok) html = await res.text();
    } catch {
      return cachedIndium?.data ?? null;
    }
  }

  const rowMatch = html.match(/<tr[^>]*data-symbol="IUC:COM"[\s\S]*?<\/tr>/i);
  if (!rowMatch) return cachedIndium?.data ?? null;

  const rowHtml = rowMatch[0];
  const cells = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
  );
  // Expected cells: [0]=Indium, [1]=price, [2]=triangle, [3]=nch, [4]=pch, [5]=monthly%, [6]=yearly%, [7]=date
  const price = parseNum(cells[1]);
  if (price === null || price <= 0) return cachedIndium?.data ?? null;

  const change = parseNum(cells[3]) ?? 0;
  const changePct = parseNum(cells[4]) ?? 0;
  const monthlyPct = parseNum(cells[5]);
  const yearlyPct = parseNum(cells[6]);
  const dateLabel = cells[7] || '';
  const prevClose = Number((price - change).toFixed(2));

  // Build macro trend sparkline from 1Y -> 6M -> 1M -> prev -> current anchors
  const pts: number[] = [];
  if (yearlyPct !== null && yearlyPct > -95) {
    const p1y = price / (1 + yearlyPct / 100);
    pts.push(Number(p1y.toFixed(1)));
    if (monthlyPct !== null && monthlyPct > -95) {
      const p1m = price / (1 + monthlyPct / 100);
      pts.push(Number(((p1y + p1m) / 2).toFixed(1)));
      pts.push(Number(p1m.toFixed(1)));
      pts.push(Number(((p1m + prevClose) / 2).toFixed(1)));
    }
  } else if (monthlyPct !== null && monthlyPct > -95) {
    const p1m = price / (1 + monthlyPct / 100);
    pts.push(Number(p1m.toFixed(1)));
  }
  pts.push(prevClose, price);

  const data: IndiumQuoteRaw = {
    price,
    prevClose,
    change,
    changePct,
    monthlyPct,
    yearlyPct,
    dateLabel,
    sparkline: pts,
    source: 'TE 现货日更',
  };

  cachedIndium = { data, fetchedAt: Date.now() };
  return data;
}

export async function fetchIndiumKline(): Promise<KlineBar[]> {
  const q = await fetchIndiumQuote(false);
  if (!q) return [];
  const labels = ['1Y前', '6M前', '1M前', '2W前', '昨基准', q.dateLabel || '最新'];
  const pts = q.sparkline;
  const offset = Math.max(0, labels.length - pts.length);
  return pts.map((v, idx) => ({
    time: labels[offset + idx] ?? `P${idx + 1}`,
    open: idx > 0 ? pts[idx - 1] : v,
    close: v,
    high: Math.max(v, idx > 0 ? pts[idx - 1] : v),
    low: Math.min(v, idx > 0 ? pts[idx - 1] : v),
    volume: 0,
  }));
}
