import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssetDefinition, SnapshotPayload } from '../types';

export function useMarketStream(watchlist: AssetDefinition[]) {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tickFlashes, setTickFlashes] = useState<Record<string, 'up' | 'down'>>({});
  const prevPricesRef = useRef<Record<string, number>>({});

  // Sync custom watchlist definitions to backend whenever watchlist changes
  useEffect(() => {
    if (watchlist.length === 0) return;
    fetch('/api/watchlist/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assets: watchlist }),
    }).catch(() => {});
  }, [watchlist]);

  const applySnapshot = useCallback((next: SnapshotPayload) => {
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
      setTimeout(() => {
        setTickFlashes((old) => {
          const copy = { ...old };
          for (const id of Object.keys(flashes)) delete copy[id];
          return copy;
        });
      }, 2400);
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
