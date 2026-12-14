import { aiChainEngine } from './aiChainEngine.ts';
import { DEFAULT_ASSETS, TREASURY_TENORS } from './catalog.ts';
import {
  fetchEastMoneyKline,
  fetchEastMoneyQuotes,
  fetchEastMoneySparkline,
} from './providers/eastmoney.ts';
import { fetchWscnKline, fetchWscnQuotes } from './providers/wscn.ts';
import { fetchCryptoKline, fetchCryptoQuotes, fetchCryptoSparkline } from './providers/crypto.ts';
import { fetchJinTouKline, fetchJinTouQuotes, fetchJinTouSparkline } from './providers/jintou.ts';
import { fetchIndiumKline, fetchIndiumQuote } from './providers/indium.ts';
import { proxyManager } from './proxy.ts';
import type {
  AssetDefinition,
  KlineResponse,
  MarketStatus,
  QuoteData,
  SnapshotPayload,
  TreasuryCurveData,
  TreasuryTenorPoint,
} from './types.ts';

type Listener = (payload: SnapshotPayload) => void;

function computeMarketStatus(session: AssetDefinition['session'], now = new Date()): MarketStatus {
  if (session === 'crypto') return '24h';
  if (session === 'daily') return 'daily';

  const day = now.getUTCDay(); // 0=Sun, 6=Sat
  const utcMins = now.getUTCHours() * 60 + now.getUTCMinutes();
  // Beijing time (UTC+8)
  const bjtDate = new Date(now.getTime() + 8 * 3600_000);
  const bjtDay = bjtDate.getUTCDay();
  const bjtMins = bjtDate.getUTCHours() * 60 + bjtDate.getUTCMinutes();

  // Weekend check for traditional markets
  if (session === 'fx' || session === 'us_futures' || session === 'a50') {
    // Closed from Sat 05:00 BJT to Mon 06:00 BJT (approx)
    if (bjtDay === 6 && bjtMins >= 300) return 'closed';
    if (bjtDay === 0) return 'closed';
    if (bjtDay === 1 && bjtMins < 360) return 'closed';
    return 'open';
  }

  if (session === 'jp_equity') {
    // TSE: 08:00-10:30, 11:30-14:30 BJT Mon-Fri
    if (bjtDay === 0 || bjtDay === 6) return 'closed';
    if ((bjtMins >= 480 && bjtMins <= 630) || (bjtMins >= 690 && bjtMins <= 870)) return 'open';
    return 'closed';
  }

  if (session === 'kr_equity') {
    // KRX: 08:00-14:30 BJT Mon-Fri
    if (bjtDay === 0 || bjtDay === 6) return 'closed';
    if (bjtMins >= 480 && bjtMins <= 870) return 'open';
    return 'closed';
  }

  if (session === 'hk_equity') {
    // HKEX: 09:30-12:00, 13:00-16:00 BJT Mon-Fri
    if (bjtDay === 0 || bjtDay === 6) return 'closed';
    if (bjtMins >= 540 && bjtMins < 570) return 'pre';
    if ((bjtMins >= 570 && bjtMins <= 720) || (bjtMins >= 780 && bjtMins <= 960)) return 'open';
    return 'closed';
  }

  // US equity / VIX: estimate ET (UTC-5 standard / UTC-4 DST)
  const month = now.getUTCMonth() + 1;
  const isDst = month >= 3 && month <= 10;
  const etOffset = isDst ? -4 : -5;
  const etDate = new Date(now.getTime() + etOffset * 3600_000);
  const etDay = etDate.getUTCDay();
  const etMins = etDate.getUTCHours() * 60 + etDate.getUTCMinutes();

  if (etDay === 0 || etDay === 6) return 'closed';
  if (etMins >= 570 && etMins <= 960) return 'open'; // 09:30 - 16:00 ET
  if ((etMins >= 240 && etMins < 570) || (etMins > 960 && etMins <= 1200)) return 'pre';
  return 'closed';
}

export class MarketEngine {
  private assets = new Map<string, AssetDefinition>();
  private quotes = new Map<string, QuoteData>();
  private sparklines = new Map<string, { data: number[]; fetchedAt: number }>();
  private priceHistory = new Map<string, Array<{ ts: number; price: number }>>();
  private treasury: TreasuryCurveData = {
    tenors: TREASURY_TENORS.map((t) => ({
      tenor: t.tenor,
      months: t.months,
      yield: null,
      prevYield: null,
      changeBp: null,
      changePct: null,
      core: t.core,
      providerCode: t.emCode ?? t.wscnCode ?? '',
      source: '加载中',
      sparkline: [],
    })),
    spread10y2yBp: null,
    spread10y6mBp: null,
    spread30y2yBp: null,
    updatedAt: 0,
  };

  private listeners = new Set<Listener>();
  private pollIntervalMs = 6000;
  private cryptoIntervalMs = 3000;
  private mainTimer: NodeJS.Timeout | null = null;
  private cryptoTimer: NodeJS.Timeout | null = null;
  private sparkTimer: NodeJS.Timeout | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private activeClientCount = 0;
  private sleeping = false;
  private cryptoSource = '初始化中';
  private domesticOk = true;
  private isPollingMain = false;
  private isPollingCrypto = false;
  private isPollingJinTou = false;
  private unsubAiChain: (() => void) | null = null;

  constructor() {
    for (const def of DEFAULT_ASSETS) {
      this.assets.set(def.id, def);
    }
  }

  public start() {
    this.pollAll().then(() => {
      this.refreshSparklines(true).catch(() => {});
    });
    this.pollJinTou().catch(() => {});
    this.pollCrypto().catch(() => {});

    this.unsubAiChain = aiChainEngine.onChange(() => {
      this.emit();
    });
    aiChainEngine.start();

    this.restartTimers();
    this.sparkTimer = setInterval(() => {
      this.refreshSparklines(false).catch(() => {});
    }, 180_000);
  }

  public stop() {
    if (this.mainTimer) clearInterval(this.mainTimer);
    if (this.cryptoTimer) clearInterval(this.cryptoTimer);
    if (this.sparkTimer) clearInterval(this.sparkTimer);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.mainTimer = null;
    this.cryptoTimer = null;
    this.sparkTimer = null;
    this.idleTimer = null;
    this.unsubAiChain?.();
    this.unsubAiChain = null;
    aiChainEngine.stop();
    this.listeners.clear();
  }

  /**
   * Pause high-frequency polling when 0 browser tabs are open for >30s;
   * wake immediately on first client reconnect.
   */
  public setActiveClients(count: number) {
    this.activeClientCount = Math.max(0, count);
    if (this.activeClientCount > 0) {
      if (this.idleTimer) {
        clearTimeout(this.idleTimer);
        this.idleTimer = null;
      }
      if (this.sleeping) {
        this.sleeping = false;
        this.pollAll().catch(() => {});
        this.pollJinTou().catch(() => {});
        this.pollCrypto().catch(() => {});
        this.restartTimers();
      }
    } else if (!this.sleeping && !this.idleTimer) {
      this.idleTimer = setTimeout(() => {
        this.idleTimer = null;
        if (this.activeClientCount === 0) {
          this.sleeping = true;
          if (this.mainTimer) clearInterval(this.mainTimer);
          if (this.cryptoTimer) clearInterval(this.cryptoTimer);
          this.mainTimer = null;
          this.cryptoTimer = null;
        }
      }, 30_000);
    }
  }

  private restartTimers() {
    if (this.mainTimer) clearInterval(this.mainTimer);
    if (this.cryptoTimer) clearInterval(this.cryptoTimer);
    if (this.sleeping) {
      this.mainTimer = null;
      this.cryptoTimer = null;
      return;
    }
    this.mainTimer = setInterval(() => {
      this.pollAll().catch(() => {});
    }, this.pollIntervalMs);
    this.cryptoTimer = setInterval(() => {
      this.pollCrypto().catch(() => {});
      this.pollJinTou().catch(() => {});
    }, this.cryptoIntervalMs);
  }

  public setPollInterval(ms: number) {
    this.pollIntervalMs = Math.max(3000, Math.min(60000, ms));
    // Scale crypto cadence proportionally when user slows refresh (3s->3s, 6s->3s, 10s->5s, 30s->15s)
    this.cryptoIntervalMs = Math.max(3000, Math.round(this.pollIntervalMs / 2));
    this.restartTimers();
  }

  public getPollInterval(): number {
    return this.pollIntervalMs;
  }

  public registerAssets(customDefs: AssetDefinition[]) {
    if (customDefs.length === 0) return;
    let added = false;
    const incomingIds = new Set<string>();

    for (const def of customDefs) {
      if (!def.id || !def.providerCode) continue;
      incomingIds.add(def.id);
      if (!this.assets.has(def.id)) {
        this.assets.set(def.id, def);
        added = true;
      }
    }

    // Prune removed custom/preset assets so stale quotes don't accumulate in memory or SSE
    const defaultIds = new Set(DEFAULT_ASSETS.map((a) => a.id));
    let removed = false;
    for (const id of [...this.assets.keys()]) {
      if (!defaultIds.has(id) && !incomingIds.has(id)) {
        this.assets.delete(id);
        this.quotes.delete(id);
        this.sparklines.delete(id);
        this.priceHistory.delete(id);
        removed = true;
      }
    }

    if (added) {
      this.pollAll().catch(() => {});
      this.pollJinTou().catch(() => {});
      this.pollCrypto().catch(() => {});
      this.refreshSparklines(false).catch(() => {});
    } else if (removed) {
      this.emit();
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // ignore listener errors
      }
    }
  }

  private detectRapidMove(id: string, group: AssetDefinition['group'], price: number): 'up' | 'down' | null {
    const now = Date.now();
    const list = this.priceHistory.get(id) ?? [];
    list.push({ ts: now, price });
    // Keep last 90 seconds
    const cutoff = now - 90_000;
    while (list.length > 1 && list[0].ts < cutoff) list.shift();
    this.priceHistory.set(id, list);

    if (list.length < 2) return null;
    const base = list[0].price;
    if (!base) return null;
    const movePct = ((price - base) / base) * 100;
    const threshold = group === 'fx' ? 0.12 : 0.35;
    if (movePct >= threshold) return 'up';
    if (movePct <= -threshold) return 'down';
    return null;
  }

  private withLiveSparkline(id: string, price: number | null): number[] {
    const cached = this.sparklines.get(id)?.data ?? [];
    if (price === null) return cached;
    if (cached.length === 0) return [price];
    const last = cached[cached.length - 1];
    if (Math.abs(last - price) < 1e-9) return cached;
    return [...cached.slice(0, -1), price];
  }

  public async pollAll() {
    if (this.isPollingMain) return;
    this.isPollingMain = true;
    const now = Date.now();

    try {
      const emAssets: AssetDefinition[] = [];
      const wscnAssets: AssetDefinition[] = [];
      const jintouFallbackAssets: AssetDefinition[] = [];
      const indiumAssets: AssetDefinition[] = [];
      const wscnSubCodes = new Set<string>();

      for (const def of this.assets.values()) {
        if (def.provider === 'eastmoney') emAssets.push(def);
        if (def.provider === 'wscn') wscnAssets.push(def);
        if (def.provider === 'jintou' && def.fallbackEmCode) jintouFallbackAssets.push(def);
        if (def.provider === 'indium') indiumAssets.push(def);
        if (def.subProviderCode) wscnSubCodes.add(def.subProviderCode);
      }

      // Collect treasury codes
      const emTreasuryCodes = TREASURY_TENORS.map((t) => t.emCode).filter(Boolean) as string[];
      const wscnTreasuryCodes = TREASURY_TENORS.map((t) => t.wscnCode).filter(Boolean) as string[];

      const allEmCodes = [
        ...new Set([
          ...emAssets.map((a) => a.providerCode),
          ...jintouFallbackAssets.map((a) => a.fallbackEmCode!),
          ...emTreasuryCodes,
        ]),
      ];
      const allWscnCodes = [
        ...new Set([...wscnAssets.map((a) => a.providerCode), ...wscnSubCodes, ...wscnTreasuryCodes]),
      ];

      const [emMap, wscnMap, indiumRaw] = await Promise.all([
        fetchEastMoneyQuotes(allEmCodes).catch(() => new Map()),
        fetchWscnQuotes(allWscnCodes).catch(() => new Map()),
        indiumAssets.length > 0 ? fetchIndiumQuote(false).catch(() => null) : Promise.resolve(null),
      ]);

      this.domesticOk = emMap.size > 0 || wscnMap.size > 0;

      // Fallback populate JinTou assets from EastMoney only if fast feed hasn't populated them recently (>30s stale)
      for (const def of jintouFallbackAssets) {
        const existing = this.quotes.get(def.id);
        if (
          existing &&
          (existing.source === '新浪实时' || existing.source === '金投网') &&
          now - existing.updatedAt < 30_000
        ) {
          continue;
        }
        const raw = emMap.get(def.fallbackEmCode!);
        if (!raw) continue;
        const rapidMove = raw.price !== null ? this.detectRapidMove(def.id, def.group, raw.price) : null;
        this.quotes.set(def.id, {
          id: def.id,
          name: def.name,
          shortCode: def.shortCode,
          group: def.group,
          provider: def.provider,
          providerCode: def.providerCode,
          price: raw.price,
          prevClose: raw.prevClose,
          change: raw.change,
          changePct: raw.changePct,
          high: raw.high,
          low: raw.low,
          decimals: def.decimals,
          unit: def.unit,
          currency: def.currency,
          status: computeMarketStatus(def.session),
          source: '东方财富(兜底)',
          updatedAt: now,
          sparkline: this.withLiveSparkline(def.id, raw.price),
          rapidMove,
        });
      }

      // Update Indium daily spot benchmark
      if (indiumRaw) {
        for (const def of indiumAssets) {
          const mStr =
            indiumRaw.monthlyPct !== null
              ? `${indiumRaw.monthlyPct >= 0 ? '+' : ''}${indiumRaw.monthlyPct.toFixed(1)}%`
              : '--';
          const yStr =
            indiumRaw.yearlyPct !== null
              ? `${indiumRaw.yearlyPct >= 0 ? '+' : ''}${indiumRaw.yearlyPct.toFixed(1)}%`
              : '--';
          this.quotes.set(def.id, {
            id: def.id,
            name: def.name,
            shortCode: def.shortCode,
            group: def.group,
            provider: def.provider,
            providerCode: def.providerCode,
            price: indiumRaw.price,
            prevClose: indiumRaw.prevClose,
            change: indiumRaw.change,
            changePct: indiumRaw.changePct,
            high: null,
            low: null,
            decimals: def.decimals,
            unit: def.unit,
            currency: def.currency,
            status: 'daily',
            source: indiumRaw.source,
            updatedAt: now,
            sparkline: indiumRaw.sparkline,
            subText: `1M ${mStr} · 1Y ${yStr}`,
            rapidMove: null,
          });
        }
      }

      // Update EastMoney assets
      for (const def of emAssets) {
        const raw = emMap.get(def.providerCode);
        if (!raw) continue;
        const subRaw = def.subProviderCode ? wscnMap.get(def.subProviderCode) : undefined;
        const rapidMove = raw.price !== null ? this.detectRapidMove(def.id, def.group, raw.price) : null;

        this.quotes.set(def.id, {
          id: def.id,
          name: def.name,
          shortCode: def.shortCode,
          group: def.group,
          provider: def.provider,
          providerCode: def.providerCode,
          price: raw.price,
          prevClose: raw.prevClose,
          change: raw.change,
          changePct: raw.changePct,
          high: raw.high,
          low: raw.low,
          decimals: def.decimals,
          unit: def.unit,
          currency: def.currency,
          status: computeMarketStatus(def.session),
          source: '东方财富',
          updatedAt: now,
          sparkline: this.withLiveSparkline(def.id, raw.price),
          subQuote:
            subRaw && subRaw.price !== null && def.subLabel
              ? {
                  label: def.subLabel,
                  price: subRaw.price,
                  changePct: subRaw.changePct,
                }
              : undefined,
          rapidMove,
        });
      }

      // Update WSCN assets (e.g. VIX)
      for (const def of wscnAssets) {
        const raw = wscnMap.get(def.providerCode);
        if (!raw) continue;
        const rapidMove = raw.price !== null ? this.detectRapidMove(def.id, def.group, raw.price) : null;

        this.quotes.set(def.id, {
          id: def.id,
          name: def.name,
          shortCode: def.shortCode,
          group: def.group,
          provider: def.provider,
          providerCode: def.providerCode,
          price: raw.price,
          prevClose: raw.prevClose,
          change: raw.change,
          changePct: raw.changePct,
          high: raw.high,
          low: raw.low,
          decimals: def.decimals,
          unit: def.unit,
          currency: def.currency,
          status: computeMarketStatus(def.session),
          source: '华尔街见闻',
          updatedAt: now,
          sparkline: this.withLiveSparkline(def.id, raw.price),
          rapidMove,
        });
      }

      // Update US Treasury Curve (6M - 30Y)
      const tenors: TreasuryTenorPoint[] = TREASURY_TENORS.map((t) => {
        const emRaw = t.emCode ? emMap.get(t.emCode) : undefined;
        const wscnRaw = t.wscnCode ? wscnMap.get(t.wscnCode) : undefined;

        const yieldVal = emRaw?.price ?? wscnRaw?.price ?? null;
        const prevVal = emRaw?.prevClose ?? wscnRaw?.prevClose ?? null;
        const changePct = emRaw?.changePct ?? wscnRaw?.changePct ?? null;
        let changeBp: number | null = null;
        if (yieldVal !== null && prevVal !== null) {
          changeBp = Number(((yieldVal - prevVal) * 100).toFixed(1));
        } else if (emRaw?.change !== null && emRaw?.change !== undefined) {
          changeBp = Number((emRaw.change * 100).toFixed(1));
        } else if (wscnRaw?.change !== null && wscnRaw?.change !== undefined) {
          changeBp = Number((wscnRaw.change * 100).toFixed(1));
        }

        return {
          tenor: t.tenor,
          months: t.months,
          yield: yieldVal,
          prevYield: prevVal,
          changeBp,
          changePct,
          core: t.core,
          providerCode: t.emCode ?? t.wscnCode ?? '',
          source: emRaw?.price != null ? '东方财富' : wscnRaw?.price != null ? '华尔街见闻' : '暂无',
          sparkline: this.withLiveSparkline(`treasury_${t.tenor}`, yieldVal),
        };
      });

      const byTenor = new Map(tenors.map((t) => [t.tenor, t.yield]));
      const y6m = byTenor.get('6M') ?? null;
      const y2 = byTenor.get('2Y') ?? null;
      const y10 = byTenor.get('10Y') ?? null;
      const y30 = byTenor.get('30Y') ?? null;

      this.treasury = {
        tenors,
        spread10y2yBp: y10 !== null && y2 !== null ? Number(((y10 - y2) * 100).toFixed(1)) : null,
        spread10y6mBp: y10 !== null && y6m !== null ? Number(((y10 - y6m) * 100).toFixed(1)) : null,
        spread30y2yBp: y30 !== null && y2 !== null ? Number(((y30 - y2) * 100).toFixed(1)) : null,
        updatedAt: now,
      };

      this.emit();
    } finally {
      this.isPollingMain = false;
    }
  }

  public async pollJinTou() {
    if (this.isPollingJinTou) return;
    this.isPollingJinTou = true;
    const now = Date.now();

    try {
      const jtAssets = [...this.assets.values()].filter((a) => a.provider === 'jintou');
      if (jtAssets.length === 0) return;

      const jtMap = await fetchJinTouQuotes(jtAssets.map((a) => a.providerCode));
      if (jtMap.size === 0) return;

      for (const def of jtAssets) {
        const raw = jtMap.get(def.providerCode);
        if (!raw || raw.price === null) continue;
        const rapidMove = this.detectRapidMove(def.id, def.group, raw.price);

        this.quotes.set(def.id, {
          id: def.id,
          name: def.name,
          shortCode: def.shortCode,
          group: def.group,
          provider: def.provider,
          providerCode: def.providerCode,
          price: raw.price,
          prevClose: raw.prevClose,
          change: raw.change,
          changePct: raw.changePct,
          high: raw.high,
          low: raw.low,
          decimals: def.decimals,
          unit: def.unit,
          currency: def.currency,
          status: computeMarketStatus(def.session),
          source: raw.source ?? '金投网',
          updatedAt: now,
          sparkline: this.withLiveSparkline(def.id, raw.price),
          rapidMove,
        });
      }

      this.emit();
    } catch {
      // failover handled by EastMoney in pollAll()
    } finally {
      this.isPollingJinTou = false;
    }
  }

  public async pollCrypto() {
    if (this.isPollingCrypto) return;
    this.isPollingCrypto = true;
    const now = Date.now();

    try {
      const cryptoAssets = [...this.assets.values()].filter((a) => a.provider === 'crypto');
      if (cryptoAssets.length === 0) return;

      const { quotes, activeSource } = await fetchCryptoQuotes(cryptoAssets.map((a) => a.providerCode));
      this.cryptoSource = activeSource;

      for (const def of cryptoAssets) {
        const raw = quotes.get(def.providerCode.toUpperCase());
        if (!raw) continue;
        const rapidMove = this.detectRapidMove(def.id, def.group, raw.price);
        this.quotes.set(def.id, {
          id: def.id,
          name: def.name,
          shortCode: def.shortCode,
          group: def.group,
          provider: def.provider,
          providerCode: def.providerCode,
          price: raw.price,
          prevClose: raw.prevClose,
          change: raw.change,
          changePct: raw.changePct,
          high: raw.high,
          low: raw.low,
          decimals: def.decimals,
          currency: def.currency,
          status: '24h',
          source: raw.source,
          updatedAt: now,
          sparkline: this.withLiveSparkline(def.id, raw.price),
          rapidMove,
        });
      }

      this.emit();
    } finally {
      this.isPollingCrypto = false;
    }
  }

  public async refreshSparklines(force = false) {
    const now = Date.now();
    const tasks = [...this.assets.values()].map(async (def) => {
      const existing = this.sparklines.get(def.id);
      if (!force && existing && now - existing.fetchedAt < 150_000 && existing.data.length >= 8) {
        return;
      }
      let pts: number[] = [];
      try {
        if (def.provider === 'eastmoney') {
          pts = await fetchEastMoneySparkline(def.providerCode);
        } else if (def.provider === 'jintou') {
          pts = await fetchJinTouSparkline(def.providerCode);
          if (pts.length < 4 && def.fallbackEmCode) {
            pts = await fetchEastMoneySparkline(def.fallbackEmCode);
          }
        } else if (def.provider === 'wscn') {
          const res5m = await fetchWscnKline(def.providerCode, '5m', 48);
          pts = res5m.bars.map((b) => b.close);
          if (pts.length < 4) {
            const res1d = await fetchWscnKline(def.providerCode, '1d', 36);
            pts = res1d.bars.map((b) => b.close);
          }
        } else if (def.provider === 'crypto') {
          pts = await fetchCryptoSparkline(def.providerCode);
        }
      } catch {
        // ignore single sparkline errors
      }

      if (pts.length >= 2) {
        const ts = Date.now();
        this.sparklines.set(def.id, { data: pts, fetchedAt: ts });
        const q = this.quotes.get(def.id);
        if (q) {
          q.sparkline = this.withLiveSparkline(def.id, q.price);
          q.updatedAt = ts;
        }
      }
    });

    const treasuryTasks = TREASURY_TENORS.map(async (t) => {
      const key = `treasury_${t.tenor}`;
      const existing = this.sparklines.get(key);
      if (!force && existing && now - existing.fetchedAt < 150_000 && existing.data.length >= 8) {
        return;
      }
      let pts: number[] = [];
      try {
        if (t.emCode) {
          pts = await fetchEastMoneySparkline(t.emCode);
        }
        if (pts.length < 4 && t.wscnCode) {
          const res5m = await fetchWscnKline(t.wscnCode, '5m', 48);
          pts = res5m.bars.map((b) => b.close);
          if (pts.length < 4) {
            const res1d = await fetchWscnKline(t.wscnCode, '1d', 36);
            pts = res1d.bars.map((b) => b.close);
          }
        }
      } catch {
        // ignore single tenor error
      }
      if (pts.length >= 2) {
        const ts = Date.now();
        this.sparklines.set(key, { data: pts, fetchedAt: ts });
        const targetTenor = this.treasury.tenors.find((item) => item.tenor === t.tenor);
        if (targetTenor) {
          targetTenor.sparkline = this.withLiveSparkline(key, targetTenor.yield);
          this.treasury.updatedAt = ts;
        }
      }
    });

    await Promise.allSettled([...tasks, ...treasuryTasks]);
    this.emit();
  }

  public async getKline(
    id: string,
    interval: '1m' | '5m' | '1d' | '1w',
    fallbackProvider?: AssetDefinition['provider'],
    fallbackCode?: string,
    fallbackName?: string
  ): Promise<KlineResponse> {
    const def = this.assets.get(id);
    const provider = def?.provider ?? fallbackProvider ?? 'eastmoney';
    const code = def?.providerCode ?? fallbackCode ?? id;
    const name = def?.name ?? fallbackName ?? id;

    if (provider === 'jintou') {
      try {
        const res = await fetchJinTouKline(code, interval);
        if (res.bars.length > 0) {
          return {
            id,
            name,
            interval,
            source: '金投网',
            bars: res.bars,
            prevClose: this.quotes.get(id)?.prevClose ?? res.prevClose,
          };
        }
      } catch {
        // fallback to EastMoney below
      }
      if (def?.fallbackEmCode) {
        const res = await fetchEastMoneyKline(def.fallbackEmCode, interval);
        return {
          id,
          name,
          interval,
          source: '东方财富(兜底)',
          bars: res.bars,
          prevClose: res.prevClose,
        };
      }
    }

    if (provider === 'eastmoney') {
      const res = await fetchEastMoneyKline(code, interval);
      return {
        id,
        name,
        interval,
        source: '东方财富',
        bars: res.bars,
        prevClose: res.prevClose,
      };
    }

    if (provider === 'indium') {
      const bars = await fetchIndiumKline();
      return {
        id,
        name,
        interval,
        source: 'TradingEconomics 现货日更',
        bars,
        prevClose: bars.length > 1 ? bars[bars.length - 2].close : null,
      };
    }

    if (provider === 'wscn') {
      const res = await fetchWscnKline(code, interval);
      return {
        id,
        name,
        interval,
        source: '华尔街见闻',
        bars: res.bars,
        prevClose: res.prevClose,
      };
    }

    const res = await fetchCryptoKline(code, interval);
    return {
      id,
      name,
      interval,
      source: res.source,
      bars: res.bars,
      prevClose: res.bars.length > 0 ? res.bars[0].open : null,
    };
  }

  public getSnapshot(): SnapshotPayload {
    const quotesObj: Record<string, QuoteData> = {};
    for (const [id, q] of this.quotes) {
      quotesObj[id] = q;
    }
    return {
      quotes: quotesObj,
      treasury: this.treasury,
      aiChain: aiChainEngine.getSnapshot(),
      serverTime: Date.now(),
      proxyInfo: {
        mode: proxyManager.getMode(),
        activeProxy: proxyManager.getActiveProxy(),
        cryptoSource: this.cryptoSource,
        domesticOk: this.domesticOk,
      },
    };
  }
}

export const marketEngine = new MarketEngine();
