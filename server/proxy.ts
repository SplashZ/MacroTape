import { execSync } from 'node:child_process';
import { ProxyAgent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from 'undici';

export type ProxyMode = 'auto' | 'manual' | 'direct';

class ProxyManager {
  private mode: ProxyMode = 'auto';
  private manualProxy: string | null = null;
  private detectedProxy: string | null = null;
  private agent: ProxyAgent | null = null;
  private lastDetectAt = 0;

  constructor() {
    this.detectSystemProxy();
  }

  public detectSystemProxy(): string | null {
    // 1. Check standard env vars first
    const envProxy =
      process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      null;
    if (envProxy) {
      this.detectedProxy = this.normalizeProxyUrl(envProxy);
      this.rebuildAgent();
      return this.detectedProxy;
    }

    // 2. On Windows, check Internet Settings registry (Clash/v2rayN/SSR sets this)
    if (process.platform === 'win32') {
      try {
        const out = execSync(
          'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable',
          { encoding: 'utf8', timeout: 1500, windowsHide: true }
        );
        if (out.includes('0x1')) {
          const srvOut = execSync(
            'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyServer',
            { encoding: 'utf8', timeout: 1500, windowsHide: true }
          );
          const match = srvOut.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
          if (match && match[1]) {
            const raw = match[1].trim();
            // Handle "http=127.0.0.1:7890;https=127.0.0.1:7890" or "127.0.0.1:7890"
            const httpPart = raw.includes('=')
              ? raw
                  .split(';')
                  .find((p) => p.toLowerCase().startsWith('http='))
                  ?.split('=')[1] ?? raw.split(';')[0].split('=')[1]
              : raw;
            if (httpPart) {
              this.detectedProxy = this.normalizeProxyUrl(httpPart);
              this.rebuildAgent();
              return this.detectedProxy;
            }
          }
        }
      } catch {
        // Registry check failed; ignore cleanly
      }
    }

    this.detectedProxy = null;
    this.rebuildAgent();
    return null;
  }

  private normalizeProxyUrl(url: string): string {
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `http://${trimmed}`;
  }

  public setConfig(mode: ProxyMode, manualProxy?: string | null) {
    this.mode = mode;
    this.manualProxy = manualProxy ? this.normalizeProxyUrl(manualProxy) : null;
    if (mode === 'auto') {
      this.detectSystemProxy();
    } else {
      this.rebuildAgent();
    }
  }

  public getActiveProxy(): string | null {
    if (this.mode === 'direct') return null;
    if (this.mode === 'manual') return this.manualProxy || null;
    // Refresh system proxy detection periodically (every 60s)
    if (Date.now() - this.lastDetectAt > 60_000) {
      this.lastDetectAt = Date.now();
      this.detectSystemProxy();
    }
    return this.detectedProxy;
  }

  public getMode(): ProxyMode {
    return this.mode;
  }

  private rebuildAgent() {
    const target = this.mode === 'direct' ? null : this.mode === 'manual' ? this.manualProxy : this.detectedProxy;
    if (target) {
      try {
        this.agent = new ProxyAgent(target);
      } catch {
        this.agent = null;
      }
    } else {
      this.agent = null;
    }
  }

  /**
   * Fetch directly (always used for fast domestic APIs like EastMoney/WSCN/Sina)
   */
  public async fetchDirect(url: string, init?: UndiciRequestInit, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await undiciFetch(url, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetch via configured proxy if available, falling back to direct
   */
  public async fetchGlobal(url: string, init?: UndiciRequestInit, timeoutMs = 6000) {
    const active = this.getActiveProxy();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await undiciFetch(url, {
        ...init,
        dispatcher: active && this.agent ? this.agent : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Resilient global fetch: try proxy first if configured, fallback once to direct on network/timeout error
   */
  public async fetchGlobalResilient(url: string, init?: UndiciRequestInit, timeoutMs = 10000) {
    const active = this.getActiveProxy();
    try {
      return await this.fetchGlobal(url, init, timeoutMs);
    } catch (err) {
      if (active) {
        return await this.fetchDirect(url, init, timeoutMs);
      }
      throw err;
    }
  }
}

export const proxyManager = new ProxyManager();
