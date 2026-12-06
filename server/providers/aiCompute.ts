import { proxyManager } from '../proxy.ts';
import type {
  AiChainConstituentColumn,
  AiChainConstituentRow,
  AiChainHistoryPoint,
} from '../types.ts';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

interface UcConstituent {
  provider_id: string;
  provider_name: string;
  type: 'datacenter' | 'marketplace' | string;
  price_per_hour: number;
}

interface UcDailyPoint {
  date: string;
  close: number;
  high?: number;
  low?: number;
  clouds?: number;
}

interface UcIndexItem {
  index: string;
  ticker: string;
  gpu_id: string;
  gpu_name: string;
  value: number | null;
  datacenter: number | null;
  marketplace: number | null;
  clouds: number;
  change_24h: number | null;
  change_7d: number | null;
  constituents?: UcConstituent[];
  daily?: UcDailyPoint[];
}

interface UcIndexResponse {
  updated_at?: string;
  stale?: boolean;
  indexes?: UcIndexItem[];
}

interface UcGpuRow {
  id: string;
  name: string;
  vram_gb: number;
  cheapest_price_per_hour: number | null;
  cheapest_datacenter_price_per_hour: number | null;
  cheapest_community_price_per_hour: number | null;
  cheapest_spot_price_per_hour: number | null;
  offers_in_stock: number;
  providers_in_stock: number;
}

interface UcGpusResponse {
  updated_at?: string;
  gpus?: UcGpuRow[];
}

export interface ComputeIndexParsed {
  ticker: string;
  gpuName: string;
  price: number; // Primary datacenter-preferred median
  overallMedian: number;
  datacenterMedian: number | null;
  marketplaceMedian: number | null;
  cheapestDc: number | null;
  cheapestSpot: number | null;
  clouds: number;
  change24hPct: number | null;
  change7dPct: number | null;
  prevClose: number | null;
  high: number | null;
  low: number | null;
  history: AiChainHistoryPoint[];
  constituents: AiChainConstituentRow[];
}

export interface ComputeFeedResult {
  sourceDate: string;
  updatedAt: number;
  h100: ComputeIndexParsed;
  h200: ComputeIndexParsed | null;
  b200: ComputeIndexParsed;
  gpuComparisonRows: AiChainConstituentRow[];
}

export const COMPUTE_CONSTITUENT_COLUMNS: AiChainConstituentColumn[] = [
  { key: 'provider', labelZh: '云厂商 / 平台', labelEn: 'Cloud Provider', align: 'left' },
  { key: 'type', labelZh: '节点类型', labelEn: 'Cloud Type', align: 'left' },
  { key: 'price', labelZh: '小时租价 ($/hr)', labelEn: 'Price ($/hr)', align: 'right' },
  { key: 'vsMedian', labelZh: '相对中位数', labelEn: 'vs Median', align: 'right' },
];

async function fetchJson<T>(url: string): Promise<T> {
  const res = await proxyManager.fetchGlobalResilient(url, { headers: HEADERS }, 10000);
  if (!res.ok) throw new Error(`United Compute HTTP ${res.status}`);
  return (await res.json()) as T;
}

function parseIndexItem(
  item: UcIndexItem,
  gpuInfo?: UcGpuRow
): ComputeIndexParsed {
  const overall = Number(item.value ?? item.datacenter ?? 0);
  const dcMedian = item.datacenter !== null && Number.isFinite(Number(item.datacenter))
    ? Number(item.datacenter)
    : null;
  const mpMedian = item.marketplace !== null && Number.isFinite(Number(item.marketplace))
    ? Number(item.marketplace)
    : null;

  // Prefer datacenter median to avoid noisy community nodes, fallback to overall index median
  const price = dcMedian ?? overall;

  // United Compute returns `daily` newest-first; sort ascending!
  const dailySorted = (item.daily ?? [])
    .filter((d) => d.date && Number.isFinite(Number(d.close)))
    .sort((a, b) => a.date.localeCompare(b.date));

  const history: AiChainHistoryPoint[] = dailySorted.slice(-180).map((d) => ({
    date: d.date,
    value: Number(d.close),
    high: d.high !== undefined && Number.isFinite(Number(d.high)) ? Number(d.high) : null,
    low: d.low !== undefined && Number.isFinite(Number(d.low)) ? Number(d.low) : null,
  }));

  const latestDay = dailySorted[dailySorted.length - 1];
  const prevDay = dailySorted.length >= 2 ? dailySorted[dailySorted.length - 2] : undefined;

  let change24hPct: number | null =
    item.change_24h !== null && Number.isFinite(Number(item.change_24h))
      ? Number((Number(item.change_24h) * 100).toFixed(2))
      : null;

  if (change24hPct === null && prevDay && prevDay.close > 0) {
    change24hPct = Number((((overall - prevDay.close) / prevDay.close) * 100).toFixed(2));
  }

  const prevClose =
    change24hPct !== null && Number.isFinite(price)
      ? Number((price / (1 + change24hPct / 100)).toFixed(4))
      : prevDay?.close ?? null;

  const change7dPct =
    item.change_7d !== null && Number.isFinite(Number(item.change_7d))
      ? Number((Number(item.change_7d) * 100).toFixed(2))
      : null;

  const constituents: AiChainConstituentRow[] = (item.constituents ?? [])
    .filter((c) => Number.isFinite(Number(c.price_per_hour)))
    .sort((a, b) => a.price_per_hour - b.price_per_hour)
    .slice(0, 30)
    .map((c, idx) => {
      const diffPct = overall > 0 ? ((c.price_per_hour - overall) / overall) * 100 : 0;
      const sign = diffPct > 0 ? '+' : '';
      return {
        id: `${item.index}_${c.provider_id}_${idx}`,
        cells: {
          provider: c.provider_name || c.provider_id,
          type: c.type === 'datacenter' ? 'Datacenter' : 'Marketplace',
          price: `$${c.price_per_hour.toFixed(2)}`,
          vsMedian: `${sign}${diffPct.toFixed(1)}%`,
        },
        highlight: c.type === 'datacenter' && idx < 3,
      };
    });

  return {
    ticker: item.ticker || `UC-${item.index.toUpperCase()}`,
    gpuName: item.gpu_name || item.index.toUpperCase(),
    price: Number(price.toFixed(4)),
    overallMedian: Number(overall.toFixed(4)),
    datacenterMedian: dcMedian,
    marketplaceMedian: mpMedian,
    cheapestDc: gpuInfo?.cheapest_datacenter_price_per_hour ?? null,
    cheapestSpot: gpuInfo?.cheapest_spot_price_per_hour ?? null,
    clouds: Number(item.clouds ?? gpuInfo?.providers_in_stock ?? 0),
    change24hPct,
    change7dPct,
    prevClose,
    high: latestDay?.high ?? null,
    low: latestDay?.low ?? null,
    history,
    constituents,
  };
}

export async function fetchAiComputeFeed(): Promise<ComputeFeedResult> {
  const [h100Res, h200Res, b200Res, gpusRes] = await Promise.all([
    fetchJson<UcIndexResponse>('https://unitedcompute.ai/api/v1/index?index=h100&history=daily'),
    fetchJson<UcIndexResponse>('https://unitedcompute.ai/api/v1/index?index=h200&history=daily').catch(() => null),
    fetchJson<UcIndexResponse>('https://unitedcompute.ai/api/v1/index?index=b200&history=daily'),
    fetchJson<UcGpusResponse>('https://unitedcompute.ai/api/v1/gpus?vendor=nvidia&min_vram=80').catch(() => null),
  ]);

  const gpuMap = new Map<string, UcGpuRow>();
  for (const g of gpusRes?.gpus ?? []) {
    gpuMap.set(g.id, g);
  }

  const h100Raw = h100Res.indexes?.[0];
  const b200Raw = b200Res.indexes?.[0];
  const h200Raw = h200Res?.indexes?.[0];

  if (!h100Raw || !b200Raw) {
    throw new Error('United Compute returned incomplete index payload');
  }

  const h100 = parseIndexItem(h100Raw, gpuMap.get(h100Raw.gpu_id));
  const b200 = parseIndexItem(b200Raw, gpuMap.get(b200Raw.gpu_id));
  const h200 = h200Raw ? parseIndexItem(h200Raw, gpuMap.get(h200Raw.gpu_id)) : null;

  const updatedIso = h100Res.updated_at ?? b200Res.updated_at ?? new Date().toISOString();
  const sourceDate = updatedIso.slice(0, 10);

  const gpuComparisonRows: AiChainConstituentRow[] = (gpusRes?.gpus ?? [])
    .filter((g) => g.offers_in_stock > 0)
    .slice(0, 12)
    .map((g) => ({
      id: `gpu_${g.id}`,
      cells: {
        provider: `${g.name} (${g.vram_gb}GB)`,
        type: `${g.providers_in_stock} clouds`,
        price:
          g.cheapest_datacenter_price_per_hour != null
            ? `$${g.cheapest_datacenter_price_per_hour.toFixed(2)}`
            : g.cheapest_price_per_hour != null
            ? `$${g.cheapest_price_per_hour.toFixed(2)}`
            : '--',
        vsMedian:
          g.cheapest_spot_price_per_hour != null
            ? `Spot $${g.cheapest_spot_price_per_hour.toFixed(2)}`
            : '--',
      },
    }));

  return {
    sourceDate,
    updatedAt: Date.now(),
    h100,
    h200,
    b200,
    gpuComparisonRows,
  };
}
