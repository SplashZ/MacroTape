import type { Lang, MarketStatus } from '../types';

export function formatPrice(price: number | null | undefined, decimals = 2, currency?: string): string {
  if (price === null || price === undefined || !Number.isFinite(price)) return '--';
  const abs = Math.abs(price);
  const effectiveDecimals = abs >= 100000 ? 0 : decimals;
  const formatted = price.toLocaleString('en-US', {
    minimumFractionDigits: effectiveDecimals,
    maximumFractionDigits: effectiveDecimals,
  });
  return currency ? `${currency}${formatted}` : formatted;
}

export function formatPct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '--';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatDelta(delta: number | null | undefined, decimals = 2): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) return '--';
  const sign = delta > 0 ? '+' : '';
  const effectiveDecimals = Math.abs(delta) >= 1000 ? 0 : decimals;
  return `${sign}${delta.toFixed(effectiveDecimals)}`;
}

export function formatBp(bp: number | null | undefined): string {
  if (bp === null || bp === undefined || !Number.isFinite(bp)) return '--';
  const sign = bp > 0 ? '+' : '';
  return `${sign}${bp.toFixed(1)}bp`;
}

export function getDirection(val: number | null | undefined): 'up' | 'down' | 'flat' {
  if (val === null || val === undefined || !Number.isFinite(val) || Math.abs(val) < 1e-6) return 'flat';
  return val > 0 ? 'up' : 'down';
}

export function getStatusLabel(status: MarketStatus, lang: Lang = 'zh'): { text: string; dotClass: string } {
  switch (status) {
    case '24h':
      return { text: '24/7', dotClass: 'bg-sky-400' };
    case 'daily':
      return { text: lang === 'zh' ? '日更' : 'Daily', dotClass: 'bg-violet-400' };
    case 'open':
      return { text: lang === 'zh' ? '交易中' : 'Open', dotClass: 'bg-emerald-400' };
    case 'pre':
      return { text: lang === 'zh' ? '盘前/后' : 'Ext', dotClass: 'bg-amber-400' };
    default:
      return { text: lang === 'zh' ? '休市' : 'Closed', dotClass: 'bg-slate-500' };
  }
}

let sharedAudioCtx: AudioContext | null = null;

export function playAlertBeep(kind: 'up' | 'down' = 'up') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'up' ? 880 : 520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(kind === 'up' ? 1175 : 390, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio autoplay restrictions
  }
}

export function getGlobalSessionStatus(now = new Date(), lang: Lang = 'zh') {
  const bjt = new Date(now.getTime() + 8 * 3600_000);
  const day = bjt.getUTCDay();
  const mins = bjt.getUTCHours() * 60 + bjt.getUTCMinutes();
  const isWeekday = day >= 1 && day <= 5;

  const asiaOpen = isWeekday && mins >= 480 && mins <= 960; // 08:00-16:00 BJT
  const euOpen = isWeekday && mins >= 900 && mins <= 1410; // 15:00-23:30 BJT
  // US equity ~21:30-04:00 BJT (or 22:30-05:00 winter)
  const usOpen =
    (isWeekday && mins >= 1290) ||
    (day >= 2 && day <= 6 && mins <= 300);

  return [
    { label: lang === 'zh' ? '亚太' : 'APAC', open: asiaOpen },
    { label: lang === 'zh' ? '欧盘' : 'EU', open: euOpen },
    { label: lang === 'zh' ? '美盘' : 'US', open: usOpen },
    { label: lang === 'zh' ? '加密' : 'Crypto', open: true },
  ];
}
