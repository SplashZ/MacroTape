import { proxyManager } from '../proxy.ts';
import type { AiChainConstituentColumn, AiChainConstituentRow } from '../types.ts';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

interface OpenRouterRawModel {
  id?: string;
  name?: string;
  created?: number;
  context_length?: number;
  architecture?: {
    modality?: string;
  };
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

export interface ProjectedTokenModel {
  id: string;
  name: string;
  provider: string;
  bucket: 'flagship' | 'open';
  created: number;
  inPer1M: number;
  outPer1M: number;
  blendedPer1M: number; // 3:1 Input:Output standard (0.75 * in + 0.25 * out)
}

export interface TokenBasketStats {
  blendedMedian: number;
  inputMedian: number;
  outputMedian: number;
  minBlended: number;
  maxBlended: number;
  count: number;
  models: ProjectedTokenModel[];
}

export interface TokenFeedResult {
  sourceDate: string;
  updatedAt: number;
  totalCatalogModels: number;
  flagship: TokenBasketStats;
  open: TokenBasketStats;
  flagshipRows: AiChainConstituentRow[];
  openRows: AiChainConstituentRow[];
}

export const TOKEN_CONSTITUENT_COLUMNS: AiChainConstituentColumn[] = [
  { key: 'model', labelZh: '模型名称', labelEn: 'Model', align: 'left' },
  { key: 'provider', labelZh: '厂商', labelEn: 'Vendor', align: 'left' },
  { key: 'inPrice', labelZh: '输入 ($/1M)', labelEn: 'Input ($/1M)', align: 'right' },
  { key: 'outPrice', labelZh: '输出 ($/1M)', labelEn: 'Output ($/1M)', align: 'right' },
  { key: 'blended', labelZh: '3:1 综合 ($/1M)', labelEn: '3:1 Blended', align: 'right' },
];

const FLAGSHIP_PROVIDERS = new Set(['openai', 'anthropic', 'google', 'x-ai']);
const OPEN_PROVIDERS = new Set(['deepseek', 'qwen', 'meta-llama', 'z-ai', 'mistralai', 'moonshotai', 'minimax']);

const SMALL_OR_VARIANT_RE = /(mini|nano|lite|haiku|flash|guard|embed|audio|whisper|tts|image|search|codex-mini|cyber|preview-lite|8b|7b|3b|1b|4b|12b|14b)/i;

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function isTextOutputModel(m: OpenRouterRawModel): boolean {
  const mod = m.architecture?.modality ?? '';
  if (!mod) return true;
  // Exclude pure image/audio generation endpoints
  const outPart = mod.split('->')[1] ?? mod;
  return outPart.includes('text');
}

function toRows(models: ProjectedTokenModel[], bucketTag: string): AiChainConstituentRow[] {
  return models.map((m) => ({
    id: `tok_${m.id}`,
    cells: {
      model: m.name.replace(/^[^:]+:\s*/, ''),
      provider: m.provider,
      inPrice: `$${m.inPer1M < 1 ? m.inPer1M.toFixed(3) : m.inPer1M.toFixed(2)}`,
      outPrice: `$${m.outPer1M < 1 ? m.outPer1M.toFixed(3) : m.outPer1M.toFixed(2)}`,
      blended: `$${m.blendedPer1M < 1 ? m.blendedPer1M.toFixed(3) : m.blendedPer1M.toFixed(2)}`,
    },
    badge: bucketTag,
  }));
}

export async function fetchAiTokenFeed(): Promise<TokenFeedResult> {
  const res = await proxyManager.fetchGlobalResilient(
    'https://openrouter.ai/api/v1/models',
    { headers: HEADERS },
    12000
  );
  if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);

  // Parse and immediately project so the ~917KB raw payload is eligible for GC right away
  const json = (await res.json()) as { data?: OpenRouterRawModel[] };
  const rawModels = json.data ?? [];
  const totalCatalogModels = rawModels.length;

  const flagshipByVendor = new Map<string, ProjectedTokenModel[]>();
  const openByVendor = new Map<string, ProjectedTokenModel[]>();

  for (const m of rawModels) {
    const id = m.id ?? '';
    // Exclude :free, :batch, :extended, :nitro, :floor, etc.
    if (!id || id.includes(':')) continue;
    if (!isTextOutputModel(m)) continue;

    const promptRaw = Number(m.pricing?.prompt ?? 0);
    const completionRaw = Number(m.pricing?.completion ?? 0);
    if (!Number.isFinite(promptRaw) || !Number.isFinite(completionRaw)) continue;
    if (promptRaw <= 0 || completionRaw <= 0) continue;

    const inPer1M = promptRaw * 1e6;
    const outPer1M = completionRaw * 1e6;
    const blendedPer1M = inPer1M * 0.75 + outPer1M * 0.25;
    if (!Number.isFinite(blendedPer1M) || blendedPer1M <= 0 || blendedPer1M > 60) continue;

    const provider = id.split('/')[0];
    const created = typeof m.created === 'number' ? m.created : 0;

    if (FLAGSHIP_PROVIDERS.has(provider)) {
      const list = flagshipByVendor.get(provider) ?? [];
      list.push({
        id,
        name: m.name || id,
        provider,
        bucket: 'flagship',
        created,
        inPer1M: Number(inPer1M.toFixed(4)),
        outPer1M: Number(outPer1M.toFixed(4)),
        blendedPer1M: Number(blendedPer1M.toFixed(4)),
      });
      flagshipByVendor.set(provider, list);
    } else if (OPEN_PROVIDERS.has(provider)) {
      const list = openByVendor.get(provider) ?? [];
      list.push({
        id,
        name: m.name || id,
        provider,
        bucket: 'open',
        created,
        inPer1M: Number(inPer1M.toFixed(4)),
        outPer1M: Number(outPer1M.toFixed(4)),
        blendedPer1M: Number(blendedPer1M.toFixed(4)),
      });
      openByVendor.set(provider, list);
    }
  }

  // Select curated latest flagship models per closed-weight vendor (avoid mini/flash/legacy outliers)
  const flagshipBasket: ProjectedTokenModel[] = [];
  for (const [, list] of flagshipByVendor) {
    list.sort((a, b) => b.created - a.created);
    const preferred = list.filter(
      (m) => !SMALL_OR_VARIANT_RE.test(m.id) && m.blendedPer1M >= 1.0 && m.blendedPer1M <= 25
    );
    const chosen = (preferred.length >= 2 ? preferred : list.filter((m) => m.blendedPer1M <= 25)).slice(0, 3);
    flagshipBasket.push(...chosen);
  }

  // Select curated latest production models per open-weight / high-efficiency vendor
  const openBasket: ProjectedTokenModel[] = [];
  for (const [, list] of openByVendor) {
    list.sort((a, b) => b.created - a.created);
    const preferred = list.filter(
      (m) => !/(guard|embed|audio|vl-only|legal)/i.test(m.id) && m.blendedPer1M <= 8
    );
    const chosen = (preferred.length >= 1 ? preferred : list).slice(0, 3);
    openBasket.push(...chosen);
  }

  if (flagshipBasket.length === 0 || openBasket.length === 0) {
    throw new Error('OpenRouter basket selection returned empty set');
  }

  flagshipBasket.sort((a, b) => b.blendedPer1M - a.blendedPer1M);
  openBasket.sort((a, b) => a.blendedPer1M - b.blendedPer1M);

  const buildStats = (models: ProjectedTokenModel[]): TokenBasketStats => {
    const blends = models.map((m) => m.blendedPer1M);
    const ins = models.map((m) => m.inPer1M);
    const outs = models.map((m) => m.outPer1M);
    return {
      blendedMedian: Number(median(blends).toFixed(4)),
      inputMedian: Number(median(ins).toFixed(4)),
      outputMedian: Number(median(outs).toFixed(4)),
      minBlended: Number(Math.min(...blends).toFixed(4)),
      maxBlended: Number(Math.max(...blends).toFixed(4)),
      count: models.length,
      models,
    };
  };

  const flagship = buildStats(flagshipBasket);
  const open = buildStats(openBasket);

  const sourceDate = new Date().toISOString().slice(0, 10);

  return {
    sourceDate,
    updatedAt: Date.now(),
    totalCatalogModels,
    flagship,
    open,
    flagshipRows: toRows(flagshipBasket.slice(0, 24), 'Flagship'),
    openRows: toRows(openBasket.slice(0, 24), 'Open'),
  };
}
