import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssetDefinition, SnapshotPayload } from '../types';

export function useMarketStream(watchlist: AssetDefinition[]) {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tickFlashes, setTickFlashes] = useState<Record<string, 'up' | 'down'>>({});
  const prevPricesRef = useRef<Record<string, number>>({});
  const prevSnapRef = useRef<SnapshotPayload | null>(null);
  const flashTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Clean up any pending flash timers on unmount
  useEffect(() => {
    const timers = flashTimersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  // Sync custom watchlist definitions to backend whenever watchlist changes
  useEffect(() => {
    if (watchlist.length === 0) return;
    fetch('/api/watchlist/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assets: watchlist }),
    }).catch(() => {});
  }, [watchlist]);

  const applySnapshot = useCallback((incoming: SnapshotPayload) => {
    const prevSnap = prevSnapRef.current;

    // Preserve unchanged object references so React.memo skips unaffected cards on 3s crypto ticks
    let next: SnapshotPayload = incoming;
    if (prevSnap) {
      const stabilizedQuotes: SnapshotPayload['quotes'] = {};
      for (const [id, q] of Object.entries(incoming.quotes)) {
        const prevQ = prevSnap.quotes[id];
        const sameSpark =
          prevQ &&
          prevQ.sparkline.length === q.sparkline.length &&
          prevQ.sparkline[0] === q.sparkline[0] &&
          prevQ.sparkline[prevQ.sparkline.length - 1] === q.sparkline[q.sparkline.length - 1];
        if (
          prevQ &&
          prevQ.updatedAt === q.updatedAt &&
          prevQ.price === q.price &&
          prevQ.changePct === q.changePct &&
          prevQ.high === q.high &&
          prevQ.low === q.low &&
          prevQ.status === q.status &&
          prevQ.subQuote?.price === q.subQuote?.price &&
          sameSpark
        ) {
          stabilizedQuotes[id] = prevQ;
        } else {
          stabilizedQuotes[id] = q;
        }
      }

      const sameTreasurySparks =
        prevSnap.treasury.tenors.length === incoming.treasury.tenors.length &&
        prevSnap.treasury.tenors.every((pt, i) => {
          const nxt = incoming.treasury.tenors[i];
          return (
            pt.yield === nxt.yield &&
            pt.changeBp === nxt.changeBp &&
            pt.sparkline.length === nxt.sparkline.length &&
            pt.sparkline[pt.sparkline.length - 1] === nxt.sparkline[nxt.sparkline.length - 1]
          );
        });
      const treasury =
        prevSnap.treasury.updatedAt === incoming.treasury.updatedAt && sameTreasurySparks
          ? prevSnap.treasury
          : incoming.treasury;

      const aiChain =
        prevSnap.aiChain &&
        incoming.aiChain &&
        prevSnap.aiChain.updatedAt === incoming.aiChain.updatedAt
          ? prevSnap.aiChain
          : incoming.aiChain;

      next = {
        ...incoming,
        quotes: stabilizedQuotes,
        treasury,
        aiChain,
      };
    }
    prevSnapRef.current = next;

    const flashes: Record<string, 'up' | 'down'> = {};
    for (const [id, q] of Object.entries(next.quotes)) {
      if (q.price === null) continue;
      const prev = prevPricesRef.current[id];
      if (q.rapidMove) {
        flashes[id] = q.rapidMove;
      } else if (prev !== undefined && prev !== q.price) {
        const pctStep = Math.abs((q.price - prev) / (prev || 1)) * 100;
        if (pctStep >= 0.08) {
          flashes[id] = q.price > prev ? 'up' : 'down';
        }
      }
      prevPricesRef.current[id] = q.price;
    }

    if (Object.keys(flashes).length > 0) {
      setTickFlashes((old) => ({ ...old, ...flashes }));
      const timers = flashTimersRef.current;
      for (const id of Object.keys(flashes)) {
        const existing = timers.get(id);
        if (existing) clearTimeout(existing);
        const timer = setTimeout(() => {
          timers.delete(id);
          setTickFlashes((old) => {
            if (!(id in old)) return old;
            const copy = { ...old };
            delete copy[id];
            return copy;
          });
        }, 2400);
        timers.set(id, timer);
      }
    }

    setSnapshot(next);
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      es = new EventSource('/api/stream');
      es.onopen = () => setConnected(true);
      es.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data) as SnapshotPayload;
          applySnapshot(data);
        } catch {
          // ignore malformed frames
        }
      };
      es.onerror = () => {
        setConnected(false);
        es?.close();
        if (!closed) {
          retryTimer = setTimeout(connect, 3000);
        }
      };
    };

    // Fast initial snapshot fetch
    fetch('/api/snapshot')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) applySnapshot(d as SnapshotPayload);
      })
      .catch(() => {});

    connect();

    return () => {
      closed = true;
      es?.close();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [applySnapshot]);

  const manualRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/refresh', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as SnapshotPayload;
        applySnapshot(data);
      }
    } finally {
      setRefreshing(false);
    }
  }, [applySnapshot]);

  return { snapshot, connected, refreshing, tickFlashes, manualRefresh };
}
