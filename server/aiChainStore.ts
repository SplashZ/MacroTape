import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AiChainHistoryPoint, AiChainMetricId, AiChainMetricSummary } from './types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'ai-chain-history.json');
const MAX_HISTORY_POINTS = 365;

interface PersistedData {
  version: 1;
  updatedAt: number;
  history: Partial<Record<AiChainMetricId, AiChainHistoryPoint[]>>;
  lastMetrics: Partial<Record<AiChainMetricId, AiChainMetricSummary>>;
}

function emptyStore(): PersistedData {
  return {
    version: 1,
    updatedAt: 0,
    history: {},
    lastMetrics: {},
  };
}

export class AiChainStore {
  private data: PersistedData = emptyStore();
  private dirty = false;

  constructor() {
    this.load();
  }

  private load() {
    try {
      if (!fs.existsSync(STORE_PATH)) return;
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (parsed && typeof parsed === 'object') {
        this.data = {
          version: 1,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
          history: parsed.history && typeof parsed.history === 'object' ? parsed.history : {},
          lastMetrics: parsed.lastMetrics && typeof parsed.lastMetrics === 'object' ? parsed.lastMetrics : {},
        };
      }
    } catch {
      this.data = emptyStore();
    }
  }

  public getHistory(id: AiChainMetricId): AiChainHistoryPoint[] {
    return this.data.history[id] ?? [];
  }

  public getLastMetric(id: AiChainMetricId): AiChainMetricSummary | null {
    return this.data.lastMetrics[id] ?? null;
  }

  public saveLastMetric(metric: AiChainMetricSummary) {
    const prev = this.data.lastMetrics[metric.id];
    const changed =
      !prev ||
      prev.value !== metric.value ||
      prev.changePct !== metric.changePct ||
      prev.sourceDate !== metric.sourceDate ||
      prev.subValueTextZh !== metric.subValueTextZh;
    this.data.lastMetrics[metric.id] = {
      ...metric,
      // Keep persisted sparkline compact
      sparkline: metric.sparkline.slice(-48),
    };
    if (changed) {
      this.data.updatedAt = Date.now();
      this.dirty = true;
    }
  }

  /**
   * Date-keyed upsert: keeps points sorted ascending by YYYY-MM-DD and capped at 365 days.
   * Prevents duplicate records on weekends/restarts and preserves real day-over-day changes.
   */
  public upsertPoints(id: AiChainMetricId, incoming: AiChainHistoryPoint[]) {
    if (incoming.length === 0) return;
    const existing = this.data.history[id] ?? [];
    const byDate = new Map<string, AiChainHistoryPoint>();
    for (const pt of existing) {
      if (pt.date && Number.isFinite(pt.value)) {
        byDate.set(pt.date, pt);
      }
    }

    let changed = false;
    for (const pt of incoming) {
      if (!pt.date || !Number.isFinite(pt.value)) continue;
      const prev = byDate.get(pt.date);
      if (
        !prev ||
        Math.abs(prev.value - pt.value) > 1e-6 ||
        prev.subValue !== pt.subValue ||
        prev.high !== pt.high ||
        prev.low !== pt.low ||
        prev.changePct !== pt.changePct
      ) {
        byDate.set(pt.date, {
          date: pt.date,
          value: Number(pt.value.toFixed(6)),
          ...(pt.subValue !== undefined ? { subValue: pt.subValue } : {}),
          ...(pt.high !== undefined ? { high: pt.high } : {}),
          ...(pt.low !== undefined ? { low: pt.low } : {}),
          ...(pt.changePct !== undefined ? { changePct: pt.changePct } : {}),
        });
        changed = true;
      }
    }

    if (!changed) return;

    const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    this.data.history[id] = sorted.slice(-MAX_HISTORY_POINTS);
    this.data.updatedAt = Date.now();
    this.dirty = true;
  }

  /**
   * Atomic write-to-temp + rename, only executed when dirty.
   */
  public flush() {
    if (!this.dirty) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.data), 'utf8');
      fs.renameSync(tmpPath, STORE_PATH);
      this.dirty = false;
    } catch {
      // Ignore disk write errors to keep live server resilient
    }
  }
}

export const aiChainStore = new AiChainStore();
