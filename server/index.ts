import express from 'express';
import cors from 'cors';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { aiChainEngine } from './aiChainEngine.ts';
import { DEFAULT_ASSETS } from './catalog.ts';
import { loadServerConfig, saveServerConfig } from './configStore.ts';
import { marketEngine } from './marketEngine.ts';
import { searchEastMoneySymbols } from './providers/eastmoney.ts';
import { proxyManager, type ProxyMode } from './proxy.ts';
import type { AiChainMetricId, AssetDefinition } from './types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_PORT = Number(process.env.PORT ?? 3088);
const MAX_PORT_ATTEMPTS = 20;

const app = express();
app.use(cors());
app.use(express.json());

// Restore persisted proxy & polling settings on boot
const savedConfig = loadServerConfig();
if (
  savedConfig.proxyMode === 'auto' ||
  savedConfig.proxyMode === 'manual' ||
  savedConfig.proxyMode === 'direct'
) {
  proxyManager.setConfig(savedConfig.proxyMode, savedConfig.manualProxy ?? null);
}
if (typeof savedConfig.pollIntervalMs === 'number' && Number.isFinite(savedConfig.pollIntervalMs)) {
  marketEngine.setPollInterval(savedConfig.pollIntervalMs);
}

const sseClients = new Set<express.Response>();
let activeClients = 0;

// Serialize once per tick and broadcast to all connected SSE clients
marketEngine.subscribe((payload) => {
  if (sseClients.size === 0) return;
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
      activeClients = sseClients.size;
      marketEngine.setActiveClients(activeClients);
    }
  }
});

// 0. Health check (distinguishes existing MacroTape instance & reports open browser tabs)
app.get('/api/health', (_req, res) => {
  res.json({ app: 'macrotape', ok: true, pid: process.pid, activeClients });
});

// 1. Default catalog
app.get('/api/catalog', (_req, res) => {
  res.json({ assets: DEFAULT_ASSETS });
});

// 2. Full current snapshot
app.get('/api/snapshot', (_req, res) => {
  res.json(marketEngine.getSnapshot());
});

// 3. SSE real-time stream
app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  activeClients = sseClients.size;
  marketEngine.setActiveClients(activeClients);

  // Send immediate initial snapshot
  res.write(`data: ${JSON.stringify(marketEngine.getSnapshot())}\n\n`);

  const keepalive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20_000);

  res.on('close', () => {
    clearInterval(keepalive);
    sseClients.delete(res);
    activeClients = sseClients.size;
    marketEngine.setActiveClients(activeClients);
  });
});

// 4. Register user custom assets so backend polls them too
app.post('/api/watchlist/sync', (req, res) => {
  const assets = req.body?.assets as AssetDefinition[] | undefined;
  if (Array.isArray(assets)) {
    marketEngine.registerAssets(assets);
  }
  res.json({ ok: true });
});

// 5. K-line / Intraday chart data
app.get('/api/kline', async (req, res) => {
  try {
    const id = String(req.query.id ?? '');
    const intervalRaw = String(req.query.interval ?? '5m');
    const interval = (['1m', '5m', '1d', '1w'].includes(intervalRaw) ? intervalRaw : '5m') as
      | '1m'
      | '5m'
      | '1d'
      | '1w';
    const provider = req.query.provider ? (String(req.query.provider) as AssetDefinition['provider']) : undefined;
    const code = req.query.code ? String(req.query.code) : undefined;
    const name = req.query.name ? String(req.query.name) : undefined;

    if (!id && !code) {
      res.status(400).json({ error: 'Missing id or code' });
      return;
    }

    const data = await marketEngine.getKline(id || code!, interval, provider, code, name);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 5b. AI Spot Chain on-demand detail (full history + projected constituent table)
app.get('/api/ai-chain/detail', (req, res) => {
  const id = String(req.query.id ?? '') as AiChainMetricId;
  const detail = aiChainEngine.getDetail(id);
  if (!detail) {
    res.status(404).json({ error: 'Unknown AI chain metric id' });
    return;
  }
  res.json(detail);
});

// 6. Global symbol search (EastMoney domestic direct + built-in crypto shortcuts)
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (!q) {
    res.json({ items: [] });
    return;
  }

  const cryptoKeywords: Array<{ sym: string; name: string; aliases: string[] }> = [
    { sym: 'BTC', name: '比特币现货 (BTC/USD)', aliases: ['btc', 'bitcoin', '比特币'] },
    { sym: 'ETH', name: '以太坊现货 (ETH/USD)', aliases: ['eth', 'ethereum', '以太坊'] },
    { sym: 'SOL', name: 'Solana 现货 (SOL/USD)', aliases: ['sol', 'solana'] },
    { sym: 'BNB', name: 'BNB 现货 (BNB/USD)', aliases: ['bnb'] },
    { sym: 'XRP', name: 'XRP 现货 (XRP/USD)', aliases: ['xrp', '瑞波'] },
    { sym: 'DOGE', name: '狗狗币现货 (DOGE/USD)', aliases: ['doge', '狗狗币'] },
  ];

  const ql = q.toLowerCase();
  const cryptoMatches = cryptoKeywords
    .filter((c) => c.aliases.some((a) => a.includes(ql) || ql.includes(a)))
    .map((c) => ({
      providerCode: c.sym,
      code: `${c.sym}/USD`,
      name: c.name,
      market: '加密现货 24/7',
      provider: 'crypto' as const,
    }));

  try {
    const emMatches = await searchEastMoneySymbols(q);
    res.json({ items: [...cryptoMatches, ...emMatches] });
  } catch {
    res.json({ items: cryptoMatches });
  }
});

// 7. Proxy & polling configuration
app.get('/api/config', (_req, res) => {
  res.json({
    proxyMode: proxyManager.getMode(),
    activeProxy: proxyManager.getActiveProxy(),
    pollIntervalMs: marketEngine.getPollInterval(),
  });
});

app.post('/api/config', (req, res) => {
  const { proxyMode, manualProxy, pollIntervalMs } = req.body ?? {};
  if (proxyMode === 'auto' || proxyMode === 'manual' || proxyMode === 'direct') {
    proxyManager.setConfig(proxyMode as ProxyMode, manualProxy ?? null);
    marketEngine.pollCrypto().catch(() => {});
    aiChainEngine.refreshIfCooledDown(true).catch(() => {});
  }
  if (typeof pollIntervalMs === 'number' && Number.isFinite(pollIntervalMs)) {
    marketEngine.setPollInterval(pollIntervalMs);
  }
  saveServerConfig({
    proxyMode: proxyManager.getMode(),
    manualProxy: proxyManager.getMode() === 'manual' ? proxyManager.getActiveProxy() : null,
    pollIntervalMs: marketEngine.getPollInterval(),
  });
  res.json({
    proxyMode: proxyManager.getMode(),
    activeProxy: proxyManager.getActiveProxy(),
    pollIntervalMs: marketEngine.getPollInterval(),
  });
});

// 8. Manual refresh trigger
app.post('/api/refresh', async (_req, res) => {
  await Promise.allSettled([
    marketEngine.pollAll(),
    marketEngine.pollJinTou(),
    marketEngine.pollCrypto(),
    aiChainEngine.refreshIfCooledDown(false),
  ]);
  res.json(marketEngine.getSnapshot());
});

// 9. Serve built frontend in production mode
const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

function openBrowser(url: string) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // ignore browser launch errors
  }
}

async function probeMacroTape(port: number): Promise<{ running: boolean; activeClients: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: controller.signal });
    if (!res.ok) return { running: false, activeClients: 0 };
    const json = (await res.json()) as { app?: string; activeClients?: number };
    return {
      running: json?.app === 'macrotape',
      activeClients: typeof json?.activeClients === 'number' ? json.activeClients : 0,
    };
  } catch {
    return { running: false, activeClients: 0 };
  } finally {
    clearTimeout(timer);
  }
}

function tryListen(port: number): Promise<http.Server> {
  return new Promise((resolve, reject) => {
    const srv = http.createServer(app);
    srv.once('error', (err) => {
      srv.close();
      reject(err);
    });
    srv.once('listening', () => resolve(srv));
    srv.listen(port, '127.0.0.1');
  });
}

async function bootstrap() {
  let server: http.Server | null = null;
  let boundPort = BASE_PORT;

  for (let offset = 0; offset < MAX_PORT_ATTEMPTS; offset++) {
    const candidate = BASE_PORT + offset;
    try {
      server = await tryListen(candidate);
      boundPort = candidate;
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'EADDRINUSE') {
        throw err;
      }
      const probe = await probeMacroTape(candidate);
      if (probe.running) {
        const existingUrl = `http://127.0.0.1:${candidate}`;
        if (probe.activeClients > 0) {
          console.log(
            `[MacroTape] Already running at ${existingUrl} (${probe.activeClients} active tab(s)) — skipping duplicate browser window.`
          );
        } else {
          console.log(`[MacroTape] Already running at ${existingUrl} (no active tab) — opening browser...`);
          if (process.env.OPEN_BROWSER === '1') {
            openBrowser(existingUrl);
          }
        }
        process.exit(0);
      }
      console.warn(`[MacroTape] Port ${candidate} is occupied by another service, trying ${candidate + 1}...`);
    }
  }

  if (!server) {
    console.error(
      `[MacroTape] Failed to find a free port in range ${BASE_PORT}-${BASE_PORT + MAX_PORT_ATTEMPTS - 1}`
    );
    process.exit(1);
  }

  marketEngine.start();

  const liveUrl = `http://127.0.0.1:${boundPort}`;
  console.log(`[MacroTape] Backend running at ${liveUrl}`);
  console.log(
    `[MacroTape] Proxy mode=${proxyManager.getMode()} activeProxy=${proxyManager.getActiveProxy() ?? 'direct'}`
  );
  if (process.env.OPEN_BROWSER === '1') {
    openBrowser(liveUrl);
  }

  let shuttingDown = false;
  function gracefulShutdown(reason: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[MacroTape] Shutting down (${reason})...`);
    marketEngine.stop();
    server?.closeAllConnections?.();
    server?.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  }

  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
    process.on(sig, () => gracefulShutdown(sig));
  }

  // Parent-PID watchdog: if the launching terminal/shell window is closed directly
  // without Ctrl+C, exit automatically once the parent process disappears.
  const parentPid = process.ppid;
  if (parentPid > 1 && process.env.MACROTAPE_NO_PARENT_WATCH !== '1') {
    const watchdog = setInterval(() => {
      try {
        process.kill(parentPid, 0);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'ESRCH') {
          clearInterval(watchdog);
          gracefulShutdown(`parent-exit:${parentPid}`);
        }
      }
    }, 1500);
    watchdog.unref();
  }
}

bootstrap().catch((err) => {
  console.error('[MacroTape] Fatal startup error:', err);
  process.exit(1);
});
