import { aiChainStore } from './aiChainStore.ts';
import {
  COMPUTE_CONSTITUENT_COLUMNS,
  fetchAiComputeFeed,
  type ComputeFeedResult,
} from './providers/aiCompute.ts';
import {
  fetchAiMemoryFeed,
  MEMORY_CONSTITUENT_COLUMNS,
  type MemoryFeedResult,
} from './providers/aiMemory.ts';
import {
  fetchAiTokenFeed,
  TOKEN_CONSTITUENT_COLUMNS,
  type TokenFeedResult,
} from './providers/aiToken.ts';
import type {
  AiChainConstituentColumn,
  AiChainConstituentRow,
  AiChainDetailResponse,
  AiChainFeedHealth,
  AiChainMetricId,
  AiChainMetricSummary,
  AiChainSnapshot,
} from './types.ts';

type ChangeListener = () => void;

const METRIC_ORDER: AiChainMetricId[] = [
  'ai_h100',
  'ai_b200',
  'ai_dxi',
  'ai_ddr5',
  'ai_token_flagship',
  'ai_token_open',
];

const COMPUTE_POLL_MS = 10 * 60_000; // 10 min
const TOKEN_POLL_MS = 60 * 60_000;   // 60 min (low-frequency catalog, ~917KB raw)
const MEMORY_POLL_MS = 60 * 60_000;  // 60 min

const COMPUTE_COOLDOWN_MS = 60_000;
const TOKEN_COOLDOWN_MS = 60_000;
const MEMORY_COOLDOWN_MS = 5 * 60_000;

function placeholderMetric(id: AiChainMetricId): AiChainMetricSummary {
  const base = {
    value: null,
    prevValue: null,
    change: null,
    changePct: null,
    high: null,
    low: null,
    sourceDate: null,
    updatedAt: 0,
    stale: true,
    sparkline: [] as number[],
  };
  switch (id) {
    case 'ai_h100':
      return {
        ...base,
        id,
        tier: 'compute',
        nameZh: 'H100 算力租价',
        nameEn: 'H100 Rental',
        shortCode: 'UC-H100',
        decimals: 2,
        currency: '$',
        unit: '/hr',
        source: 'United Compute',
      };
    case 'ai_b200':
      return {
        ...base,
        id,
        tier: 'compute',
        nameZh: 'B200 算力租价',
        nameEn: 'B200 Rental',
        shortCode: 'UC-B200',
        decimals: 2,
        currency: '$',
        unit: '/hr',
        source: 'United Compute',
      };
    case 'ai_dxi':
      return {
        ...base,
        id,
        tier: 'memory',
        nameZh: 'DXI 存储指数',
        nameEn: 'DXI Memory Idx',
        shortCode: 'DXI',
        decimals: 0,
        source: 'DRAMeXchange',
      };
    case 'ai_ddr5':
      return {
        ...base,
        id,
        tier: 'memory',
        nameZh: 'DDR5 16Gb 现货',
        nameEn: 'DDR5 16Gb Spot',
        shortCode: 'DDR5',
        decimals: 2,
        currency: '$',
        source: 'DRAMeXchange',
      };
    case 'ai_token_flagship':
      return {
        ...base,
        id,
        tier: 'token',
        nameZh: '旗舰 Token 均价',
        nameEn: 'Flagship Token',
        shortCode: 'FLAG-3:1',
        decimals: 2,
        currency: '$',
        unit: '/1M',
        source: 'OpenRouter',
      };
    case 'ai_token_open':
      return {
        ...base,
        id,
        tier: 'token',
        nameZh: '开源 Token 均价',
        nameEn: 'Open Token',
        shortCode: 'OPEN-3:1',
        decimals: 2,
        currency: '$',
        unit: '/1M',
        source: 'OpenRouter',
      };
  }
}

function downsample(nums: number[], target = 48): number[] {
  if (nums.length <= target) return nums;
  const out: number[] = [];
  const step = (nums.length - 1) / (target - 1);
  for (let i = 0; i < target; i++) {
    out.push(nums[Math.round(i * step)]);
  }
  return out;
}

function computeHistoryChange(
  id: AiChainMetricId,
  curr: number
): { prevValue: number | null; change: number | null; changePct: number | null } {
  const hist = aiChainStore.getHistory(id);
  if (hist.length < 2) {
    return { prevValue: null, change: null, changePct: null };
  }
  const prev = hist[hist.length - 2].value;
  if (!Number.isFinite(prev) || prev === 0) {
    return { prevValue: null, change: null, changePct: null };
  }
  const change = Number((curr - prev).toFixed(4));
  const changePct = Number((((curr - prev) / prev) * 100).toFixed(2));
  return { prevValue: prev, change, changePct };
}

export class AiChainEngine {
  private metrics = new Map<AiChainMetricId, AiChainMetricSummary>();
  private computeDetail: ComputeFeedResult | null = null;
  private memoryDetail: MemoryFeedResult | null = null;
  private tokenDetail: TokenFeedResult | null = null;

  private feeds: AiChainSnapshot['feeds'] = {
    compute: { ok: false, source: 'United Compute', updatedAt: null, sourceDate: null, stale: true },
    memory: { ok: false, source: 'DRAMeXchange', updatedAt: null, sourceDate: null, stale: true },
    token: { ok: false, source: 'OpenRouter', updatedAt: null, sourceDate: null, stale: true },
  };

  private lastAttemptAt = { compute: 0, memory: 0, token: 0 };
  private polling = { compute: false, memory: false, token: false };
  private timers: NodeJS.Timeout[] = [];
  private listeners = new Set<ChangeListener>();
  private updatedAt = 0;

  constructor() {
    // Hydrate from persisted JSON cache so startup has immediate metrics even offline
    for (const id of METRIC_ORDER) {
      const cached = aiChainStore.getLastMetric(id);
      if (cached) {
        const hist = aiChainStore.getHistory(id);
        this.metrics.set(id, {
          ...cached,
          stale: true,
          sparkline:
            hist.length >= 2
              ? downsample(hist.map((p) => p.value), 48)
              : cached.sparkline ?? [],
        });
      } else {
        this.metrics.set(id, placeholderMetric(id));
      }
    }
  }

  public onChange(fn: ChangeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.updatedAt = Date.now();
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        // ignore listener errors
      }
    }
  }

  public start() {
    // Initial non-blocking polls
    this.pollCompute().catch(() => {});
    this.pollToken().catch(() => {});
    this.pollMemory().catch(() => {});

    this.timers.push(
      setInterval(() => {
        this.pollCompute().catch(() => {});
      }, COMPUTE_POLL_MS),
      setInterval(() => {
        this.pollToken().catch(() => {});
      }, TOKEN_POLL_MS),
      setInterval(() => {
        this.pollMemory().catch(() => {});
      }, MEMORY_POLL_MS)
    );
  }

  public stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    aiChainStore.flush();
  }

  public async refreshIfCooledDown(bypassCooldown = false) {
    const now = Date.now();
    const jobs: Promise<void>[] = [];
    if (bypassCooldown || now - this.lastAttemptAt.compute >= COMPUTE_COOLDOWN_MS) {
      jobs.push(this.pollCompute());
    }
    if (bypassCooldown || now - this.lastAttemptAt.token >= TOKEN_COOLDOWN_MS) {
      jobs.push(this.pollToken());
    }
    if (bypassCooldown || now - this.lastAttemptAt.memory >= MEMORY_COOLDOWN_MS) {
      jobs.push(this.pollMemory());
    }
    if (jobs.length > 0) {
      await Promise.allSettled(jobs);
    }
  }

  private updateScissorsOnTokenOpen() {
    const h100 = this.metrics.get('ai_h100');
    const flagship = this.metrics.get('ai_token_flagship');
    const open = this.metrics.get('ai_token_open');
    if (!open) return;

    if (h100?.value && h100.value > 0 && flagship?.value && flagship.value > 0) {
      const ratio = flagship.value / h100.value;
      open.subLabelZh = '推理/算力剪刀差';
      open.subLabelEn = 'Token/H100';
      open.subValueTextZh = `剪刀差 ${ratio.toFixed(2)}x`;
      open.subValueTextEn = `Ratio ${ratio.toFixed(2)}x`;
      aiChainStore.saveLastMetric(open);
    }
  }

  public async pollCompute() {
    if (this.polling.compute) return;
    this.polling.compute = true;
    this.lastAttemptAt.compute = Date.now();

    try {
      const res = await fetchAiComputeFeed();
      this.computeDetail = res;

      // Persist daily histories from United Compute + today's point
      aiChainStore.upsertPoints('ai_h100', [
        ...res.h100.history,
        {
          date: res.sourceDate,
          value: res.h100.price,
          high: res.h100.high,
          low: res.h100.low,
          changePct: res.h100.change24hPct,
        },
      ]);
      aiChainStore.upsertPoints('ai_b200', [
        ...res.b200.history,
        {
          date: res.sourceDate,
          value: res.b200.price,
          subValue: res.h200?.price ?? null,
          high: res.b200.high,
          low: res.b200.low,
          changePct: res.b200.change24hPct,
        },
      ]);

      const h100Hist = aiChainStore.getHistory('ai_h100');
      const b200Hist = aiChainStore.getHistory('ai_b200');

      const h100Change =
        res.h100.prevClose !== null ? Number((res.h100.price - res.h100.prevClose).toFixed(4)) : null;
      const b200Change =
        res.b200.prevClose !== null ? Number((res.b200.price - res.b200.prevClose).toFixed(4)) : null;

      const h100Metric: AiChainMetricSummary = {
        id: 'ai_h100',
        tier: 'compute',
        nameZh: 'H100 算力租价',
        nameEn: 'H100 Rental',
        shortCode: res.h100.ticker,
        value: res.h100.price,
        prevValue: res.h100.prevClose,
        change: h100Change,
        changePct: res.h100.change24hPct,
        high: res.h100.high,
        low: res.h100.low,
        decimals: 2,
        currency: '$',
        unit: '/hr',
        subLabelZh: '最低DC',
        subLabelEn: 'Min DC',
        subValueTextZh:
          res.h100.cheapestDc != null
            ? `最低DC $${res.h100.cheapestDc.toFixed(2)} · ${res.h100.clouds}云`
            : `${res.h100.clouds} 云在售`,
        subValueTextEn:
          res.h100.cheapestDc != null
            ? `Min DC $${res.h100.cheapestDc.toFixed(2)} · ${res.h100.clouds}c`
            : `${res.h100.clouds} clouds`,
        source: 'United Compute',
        sourceDate: res.sourceDate,
        updatedAt: res.updatedAt,
        stale: false,
        sparkline: downsample(h100Hist.map((p) => p.value), 48),
      };

      const b200Metric: AiChainMetricSummary = {
        id: 'ai_b200',
        tier: 'compute',
        nameZh: 'B200 算力租价',
        nameEn: 'B200 Rental',
        shortCode: res.b200.ticker,
        value: res.b200.price,
        prevValue: res.b200.prevClose,
        change: b200Change,
        changePct: res.b200.change24hPct,
        high: res.b200.high,
        low: res.b200.low,
        decimals: 2,
        currency: '$',
        unit: '/hr',
        subLabelZh: 'H200',
        subLabelEn: 'H200',
        subValueTextZh: res.h200
          ? `H200 $${res.h200.price.toFixed(2)} · ${res.b200.clouds}云`
          : `${res.b200.clouds} 云在售`,
        subValueTextEn: res.h200
          ? `H200 $${res.h200.price.toFixed(2)} · ${res.b200.clouds}c`
          : `${res.b200.clouds} clouds`,
        subChangePct: res.h200?.change24hPct ?? null,
        source: 'United Compute',
        sourceDate: res.sourceDate,
        updatedAt: res.updatedAt,
        stale: false,
        sparkline: downsample(b200Hist.map((p) => p.value), 48),
      };

      this.metrics.set('ai_h100', h100Metric);
      this.metrics.set('ai_b200', b200Metric);
      aiChainStore.saveLastMetric(h100Metric);
      aiChainStore.saveLastMetric(b200Metric);
      this.updateScissorsOnTokenOpen();
      aiChainStore.flush();

      this.feeds.compute = {
        ok: true,
        source: 'United Compute',
        updatedAt: res.updatedAt,
        sourceDate: res.sourceDate,
        stale: false,
      };
      this.emit();
    } catch (err) {
      this.feeds.compute = {
        ...this.feeds.compute,
        ok: false,
        stale: true,
        error: err instanceof Error ? err.message : String(err),
      };
      for (const id of ['ai_h100', 'ai_b200'] as const) {
        const cur = this.metrics.get(id);
        if (cur) cur.stale = true;
      }
      this.emit();
    } finally {
      this.polling.compute = false;
    }
  }

  public async pollMemory() {
    if (this.polling.memory) return;
    this.polling.memory = true;
    this.lastAttemptAt.memory = Date.now();

    try {
      const res = await fetchAiMemoryFeed();
      this.memoryDetail = res;

      if (res.dxi) {
        aiChainStore.upsertPoints('ai_dxi', [
          {
            date: res.sourceDate,
            value: res.dxi.value,
            changePct: res.dxi.changePct,
          },
        ]);
        const dxiHist = aiChainStore.getHistory('ai_dxi');
        const prevVal =
          res.dxi.change !== null ? Number((res.dxi.value - res.dxi.change).toFixed(2)) : null;

        const dxiMetric: AiChainMetricSummary = {
          id: 'ai_dxi',
          tier: 'memory',
          nameZh: 'DXI 存储指数',
          nameEn: 'DXI Memory Idx',
          shortCode: 'DXI',
          value: res.dxi.value,
          prevValue: prevVal,
          change: res.dxi.change,
          changePct: res.dxi.changePct,
          high: null,
          low: null,
          decimals: 0,
          subLabelZh: res.rdimm ? 'RDIMM32G' : 'DDR4',
          subLabelEn: res.rdimm ? 'RDIMM32G' : 'DDR4',
          subValueTextZh: res.rdimm
            ? `RDIMM32G $${res.rdimm.sessionAvg.toFixed(0)}`
            : res.ddr4
            ? `DDR4 16Gb $${res.ddr4.sessionAvg.toFixed(2)}`
            : res.sourceDate,
          subValueTextEn: res.rdimm
            ? `RDIMM32G $${res.rdimm.sessionAvg.toFixed(0)}`
            : res.ddr4
            ? `DDR4 16Gb $${res.ddr4.sessionAvg.toFixed(2)}`
            : res.sourceDate,
          subChangePct: res.rdimm?.changePct ?? res.ddr4?.changePct ?? null,
          source: 'DRAMeXchange',
          sourceDate: res.sourceDate,
          updatedAt: res.updatedAt,
          stale: false,
          sparkline: downsample(dxiHist.map((p) => p.value), 48),
        };
        this.metrics.set('ai_dxi', dxiMetric);
        aiChainStore.saveLastMetric(dxiMetric);
      }

      if (res.ddr5) {
        aiChainStore.upsertPoints('ai_ddr5', [
          {
            date: res.sourceDate,
            value: res.ddr5.sessionAvg,
            subValue: res.nand512?.sessionAvg ?? null,
            high: res.ddr5.high,
            low: res.ddr5.low,
            changePct: res.ddr5.changePct,
          },
        ]);
        const ddr5Hist = aiChainStore.getHistory('ai_ddr5');
        const prevVal =
          res.ddr5.changePct !== null
            ? Number((res.ddr5.sessionAvg / (1 + res.ddr5.changePct / 100)).toFixed(3))
            : null;
        const change = prevVal !== null ? Number((res.ddr5.sessionAvg - prevVal).toFixed(3)) : null;

        let rangeBar: AiChainMetricSummary['rangeBar'];
        if (
          res.ddr5.low !== null &&
          res.ddr5.high !== null &&
          res.ddr5.high > res.ddr5.low
        ) {
          const pct = Math.max(
            0,
            Math.min(100, ((res.ddr5.sessionAvg - res.ddr5.low) / (res.ddr5.high - res.ddr5.low)) * 100)
          );
          rangeBar = {
            lowLabel: `$${res.ddr5.low.toFixed(1)}`,
            highLabel: `$${res.ddr5.high.toFixed(1)}`,
            pct: Number(pct.toFixed(1)),
          };
        }

        const nandTxt = res.nand512
          ? `NAND $${res.nand512.sessionAvg.toFixed(2)}${
              res.nand512.changePct !== null
                ? ` (${res.nand512.changePct > 0 ? '+' : ''}${res.nand512.changePct.toFixed(1)}%)`
                : ''
            }`
          : res.sourceDate;

        const ddr5Metric: AiChainMetricSummary = {
          id: 'ai_ddr5',
          tier: 'memory',
          nameZh: 'DDR5 16Gb 现货',
          nameEn: 'DDR5 16Gb Spot',
          shortCode: 'DDR5-16G',
          value: res.ddr5.sessionAvg,
          prevValue: prevVal,
          change,
          changePct: res.ddr5.changePct,
          high: res.ddr5.high,
          low: res.ddr5.low,
          decimals: 2,
          currency: '$',
          subLabelZh: 'NAND 512Gb',
          subLabelEn: 'NAND 512Gb',
          subValueTextZh: nandTxt,
          subValueTextEn: nandTxt,
          subChangePct: res.nand512?.changePct ?? null,
          source: 'DRAMeXchange',
          sourceDate: res.sourceDate,
          updatedAt: res.updatedAt,
          stale: false,
          sparkline: downsample(ddr5Hist.map((p) => p.value), 48),
          rangeBar,
        };
        this.metrics.set('ai_ddr5', ddr5Metric);
        aiChainStore.saveLastMetric(ddr5Metric);
      }

      aiChainStore.flush();
      this.feeds.memory = {
        ok: true,
        source: 'DRAMeXchange',
        updatedAt: res.updatedAt,
        sourceDate: res.sourceDate,
        stale: false,
      };
      this.emit();
    } catch (err) {
      this.feeds.memory = {
        ...this.feeds.memory,
        ok: false,
        stale: true,
        error: err instanceof Error ? err.message : String(err),
      };
      for (const id of ['ai_dxi', 'ai_ddr5'] as const) {
        const cur = this.metrics.get(id);
        if (cur) cur.stale = true;
      }
      this.emit();
    } finally {
      this.polling.memory = false;
    }
  }

  public async pollToken() {
    if (this.polling.token) return;
    this.polling.token = true;
    this.lastAttemptAt.token = Date.now();

    try {
      const res = await fetchAiTokenFeed();
      this.tokenDetail = res;

      aiChainStore.upsertPoints('ai_token_flagship', [
        {
          date: res.sourceDate,
          value: res.flagship.blendedMedian,
          high: res.flagship.maxBlended,
          low: res.flagship.minBlended,
        },
      ]);
      aiChainStore.upsertPoints('ai_token_open', [
        {
          date: res.sourceDate,
          value: res.open.blendedMedian,
          high: res.open.maxBlended,
          low: res.open.minBlended,
        },
      ]);

      const flagHist = aiChainStore.getHistory('ai_token_flagship');
      const openHist = aiChainStore.getHistory('ai_token_open');

      const flagDelta = computeHistoryChange('ai_token_flagship', res.flagship.blendedMedian);
      const openDelta = computeHistoryChange('ai_token_open', res.open.blendedMedian);

      const flagInShare =
        res.flagship.inputMedian + res.flagship.outputMedian > 0
          ? (res.flagship.inputMedian / (res.flagship.inputMedian + res.flagship.outputMedian)) * 100
          : 25;
      const openInShare =
        res.open.inputMedian + res.open.outputMedian > 0
          ? (res.open.inputMedian / (res.open.inputMedian + res.open.outputMedian)) * 100
          : 25;

      const flagMetric: AiChainMetricSummary = {
        id: 'ai_token_flagship',
        tier: 'token',
        nameZh: '旗舰 Token 均价',
        nameEn: 'Flagship Token',
        shortCode: 'FLAG-3:1',
        value: res.flagship.blendedMedian,
        prevValue: flagDelta.prevValue,
        change: flagDelta.change,
        changePct: flagDelta.changePct,
        high: res.flagship.maxBlended,
        low: res.flagship.minBlended,
        decimals: 2,
        currency: '$',
        unit: '/1M',
        subLabelZh: '入/出',
        subLabelEn: 'In/Out',
        subValueTextZh: `入$${res.flagship.inputMedian.toFixed(1)} · 出$${res.flagship.outputMedian.toFixed(0)}`,
        subValueTextEn: `In $${res.flagship.inputMedian.toFixed(1)} / Out $${res.flagship.outputMedian.toFixed(0)}`,
        source: 'OpenRouter',
        sourceDate: res.sourceDate,
        updatedAt: res.updatedAt,
        stale: false,
        sparkline: downsample(flagHist.map((p) => p.value), 48),
        rangeBar: {
          lowLabel: `In $${res.flagship.inputMedian.toFixed(1)}`,
          highLabel: `Out $${res.flagship.outputMedian.toFixed(0)}`,
          pct: Number(flagInShare.toFixed(1)),
        },
      };

      const openMetric: AiChainMetricSummary = {
        id: 'ai_token_open',
        tier: 'token',
        nameZh: '开源 Token 均价',
        nameEn: 'Open Token',
        shortCode: 'OPEN-3:1',
        value: res.open.blendedMedian,
        prevValue: openDelta.prevValue,
        change: openDelta.change,
        changePct: openDelta.changePct,
        high: res.open.maxBlended,
        low: res.open.minBlended,
        decimals: 2,
        currency: '$',
        unit: '/1M',
        subLabelZh: '入/出',
        subLabelEn: 'In/Out',
        subValueTextZh: `入$${res.open.inputMedian.toFixed(2)} · 出$${res.open.outputMedian.toFixed(2)}`,
        subValueTextEn: `In $${res.open.inputMedian.toFixed(2)} / Out $${res.open.outputMedian.toFixed(2)}`,
        source: 'OpenRouter',
        sourceDate: res.sourceDate,
        updatedAt: res.updatedAt,
        stale: false,
        sparkline: downsample(openHist.map((p) => p.value), 48),
        rangeBar: {
          lowLabel: `In $${res.open.inputMedian.toFixed(2)}`,
          highLabel: `Out $${res.open.outputMedian.toFixed(2)}`,
          pct: Number(openInShare.toFixed(1)),
        },
      };

      this.metrics.set('ai_token_flagship', flagMetric);
      this.metrics.set('ai_token_open', openMetric);
      aiChainStore.saveLastMetric(flagMetric);
      aiChainStore.saveLastMetric(openMetric);
      this.updateScissorsOnTokenOpen();
      aiChainStore.flush();

      this.feeds.token = {
        ok: true,
        source: 'OpenRouter',
        updatedAt: res.updatedAt,
        sourceDate: res.sourceDate,
        stale: false,
      };
      this.emit();
    } catch (err) {
      this.feeds.token = {
        ...this.feeds.token,
        ok: false,
        stale: true,
        error: err instanceof Error ? err.message : String(err),
      };
      for (const id of ['ai_token_flagship', 'ai_token_open'] as const) {
        const cur = this.metrics.get(id);
        if (cur) cur.stale = true;
      }
      this.emit();
    } finally {
      this.polling.token = false;
    }
  }

  public getSnapshot(): AiChainSnapshot {
    const metrics = METRIC_ORDER.map((id) => this.metrics.get(id) ?? placeholderMetric(id));
    const h100 = this.metrics.get('ai_h100');
    const flagship = this.metrics.get('ai_token_flagship');

    let scissorsRatio: number | null = null;
    let scissorsChangePct: number | null = null;
    if (h100?.value && h100.value > 0 && flagship?.value && flagship.value > 0) {
      scissorsRatio = Number((flagship.value / h100.value).toFixed(2));
      if (h100.prevValue && h100.prevValue > 0 && flagship.prevValue && flagship.prevValue > 0) {
        const prevRatio = flagship.prevValue / h100.prevValue;
        scissorsChangePct = Number((((scissorsRatio - prevRatio) / prevRatio) * 100).toFixed(2));
      }
    }

    return {
      metrics,
      scissorsRatio,
      scissorsChangePct,
      feeds: {
        compute: { ...this.feeds.compute },
        memory: { ...this.feeds.memory },
        token: { ...this.feeds.token },
      },
      updatedAt: this.updatedAt,
    };
  }

  public getDetail(id: AiChainMetricId): AiChainDetailResponse | null {
    const metric = this.metrics.get(id);
    if (!metric) return null;

    const history = aiChainStore.getHistory(id);
    let columns: AiChainConstituentColumn[] = [];
    let rows: AiChainConstituentRow[] = [];
    let constituentsTitleZh = '底层成分明细';
    let constituentsTitleEn = 'Constituents Breakdown';
    let methodologyZh = '';
    let methodologyEn = '';
    let sourceUrl = '';

    if (id === 'ai_h100' || id === 'ai_b200') {
      columns = COMPUTE_CONSTITUENT_COLUMNS;
      const idxData = id === 'ai_h100' ? this.computeDetail?.h100 : this.computeDetail?.b200;
      rows = idxData?.constituents ?? this.computeDetail?.gpuComparisonRows ?? [];
      constituentsTitleZh =
        id === 'ai_h100'
          ? `H100 各云厂商在售报价（共 ${idxData?.clouds ?? rows.length} 云）`
          : `B200 各云厂商在售报价（共 ${idxData?.clouds ?? rows.length} 云）`;
      constituentsTitleEn =
        id === 'ai_h100'
          ? `H100 Live Cloud Offers (${idxData?.clouds ?? rows.length} clouds)`
          : `B200 Live Cloud Offers (${idxData?.clouds ?? rows.length} clouds)`;
      methodologyZh =
        '数据来自 United Compute GPU Price Index（CC BY 4.0），剔除转售商后按各云厂商在售按需最低价取数据中心中位数（优先 Datacenter 节点去噪）。';
      methodologyEn =
        'Powered by United Compute GPU Price Index (CC BY 4.0): median of cheapest rentable on-demand prices across clouds (resellers excluded, Datacenter median preferred).';
      sourceUrl = 'https://unitedcompute.ai/';
    } else if (id === 'ai_dxi' || id === 'ai_ddr5') {
      columns = MEMORY_CONSTITUENT_COLUMNS;
      rows = this.memoryDetail?.allRows ?? [];
      constituentsTitleZh = `DRAMeXchange 公开现货均价表（更新：${this.memoryDetail?.sourceDateLabel ?? metric.sourceDate ?? '--'}）`;
      constituentsTitleEn = `DRAMeXchange Public Spot Table (Updated: ${this.memoryDetail?.sourceDateLabel ?? metric.sourceDate ?? '--'})`;
      methodologyZh =
        '数据来自集邦咨询 DRAMeXchange 公开交易日现货均价表，按官方交易日期去重落盘，避免周末重复追加导致涨跌幅失真。';
      methodologyEn =
        'Parsed from TrendForce / DRAMeXchange public daily spot price table, deduplicated by official trading date so weekend repeats never zero out changes.';
      sourceUrl = 'https://www.dramexchange.com/';
    } else {
      columns = TOKEN_CONSTITUENT_COLUMNS;
      const isFlagship = id === 'ai_token_flagship';
      rows = isFlagship
        ? this.tokenDetail?.flagshipRows ?? []
        : this.tokenDetail?.openRows ?? [];
      constituentsTitleZh = isFlagship
        ? `旗舰闭源篮子成分（${rows.length} 模型 · 3:1 Input:Output 混合价）`
        : `主流开源篮子成分（${rows.length} 模型 · 3:1 Input:Output 混合价）`;
      constituentsTitleEn = isFlagship
        ? `Flagship Closed Basket (${rows.length} models · 3:1 Blended)`
        : `Open-Weight Basket (${rows.length} models · 3:1 Blended)`;
      methodologyZh =
        '数据来自 OpenRouter 实时模型目录，过滤 :free / :batch 变体与非文本模型，按主流厂商动态筛选最新主力模型并以 0.75×输入 + 0.25×输出 取中位数；剪刀差 = 旗舰 3:1 均价 ÷ H100 租价。';
      methodologyEn =
        'Aggregated from OpenRouter live catalog (excluding :free/:batch & non-text models), taking 3:1 blended (0.75×In + 0.25×Out) median across latest vendor flagships; Scissors = Flagship Token / H100.';
      sourceUrl = 'https://openrouter.ai/rankings';
    }

    return {
      metric,
      methodologyZh,
      methodologyEn,
      sourceUrl,
      history,
      constituentsTitleZh,
      constituentsTitleEn,
      columns,
      rows,
    };
  }
}

export const aiChainEngine = new AiChainEngine();
