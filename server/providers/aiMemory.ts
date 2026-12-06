import { proxyManager } from '../proxy.ts';
import type { AiChainConstituentColumn, AiChainConstituentRow } from '../types.ts';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

export interface MemorySpotItem {
  category: 'DRAM' | 'Module' | 'NAND';
  name: string;
  high: number | null;
  low: number | null;
  sessionAvg: number;
  changePct: number | null;
}

export interface MemoryFeedResult {
  sourceDate: string; // YYYY-MM-DD
  sourceDateLabel: string;
  updatedAt: number;
  dxi: {
    value: number;
    change: number | null;
    changePct: number | null;
    dateLabel: string;
  } | null;
  ddr5: MemorySpotItem | null;
  ddr4: MemorySpotItem | null;
  rdimm: MemorySpotItem | null;
  nand512: MemorySpotItem | null;
  allRows: AiChainConstituentRow[];
}

export const MEMORY_CONSTITUENT_COLUMNS: AiChainConstituentColumn[] = [
  { key: 'item', labelZh: '芯片 / 模组型号', labelEn: 'Chip / Module', align: 'left' },
  { key: 'category', labelZh: '分类', labelEn: 'Type', align: 'left' },
  { key: 'range', labelZh: '区间 (低–高)', labelEn: 'Range (L–H)', align: 'right' },
  { key: 'avg', labelZh: '现货均价 ($)', labelEn: 'Spot Avg ($)', align: 'right' },
  { key: 'change', labelZh: '日涨跌', labelEn: 'Change', align: 'right' },
];

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function parseDramDate(raw: string | undefined): string {
  if (!raw) return new Date().toISOString().slice(0, 10);
  // Matches e.g. "Dec.4 2026" or "Nov.23 2026" or "Dec.4, 18:00"
  const mFull = raw.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s*(\d{1,2})[,\s]+(\d{4})/i);
  if (mFull) {
    const mm = MONTHS[mFull[1].toLowerCase()];
    const dd = mFull[2].padStart(2, '0');
    return `${mFull[3]}-${mm}-${dd}`;
  }
  const mShort = raw.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s*(\d{1,2})/i);
  if (mShort) {
    const mm = MONTHS[mShort[1].toLowerCase()];
    const dd = mShort[2].padStart(2, '0');
    const year = new Date().getUTCFullYear();
    return `${year}-${mm}-${dd}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function cleanCell(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNum(s: string | undefined): number | null {
  if (!s) return null;
  const cleaned = s.replace(/[,%\s]/g, '');
  if (!cleaned || cleaned === '-') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseSpotRows(html: string): MemorySpotItem[] {
  const items: MemorySpotItem[] = [];
  const seen = new Set<string>();
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;

  while ((trMatch = trRegex.exec(html)) !== null) {
    const rowHtml = trMatch[1];
    const cells: string[] = [];
    const tdRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
      cells.push(cleanCell(tdMatch[1]));
    }
    if (cells.length < 7) continue;

    const name = cells[0];
    if (!name || /^(Item|DRAM|NAND|Product)$/i.test(name)) continue;

    // Spot tables have columns: Item | Daily/Weekly High | Low | Session High | Session Low | Session Average | Session Change
    const high = parseNum(cells[1]);
    const low = parseNum(cells[2]);
    const avg = parseNum(cells[5]);
    const changePct = parseNum(cells[6]);

    if (avg === null || avg <= 0) continue;

    let category: MemorySpotItem['category'] | null = null;
    if (/^(DDR5|DDR4|DDR3)\s+\d+Gb/i.test(name)) {
      category = 'DRAM';
    } else if (/^(DDR5|DDR4)\s+(UDIMM|RDIMM|SO-DIMM)|^GDDR\d/i.test(name)) {
      category = 'Module';
    } else if (/^\d+(Gb|Tb)\s+(TLC|MLC|SLC|QLC)/i.test(name)) {
      category = 'NAND';
    }

    if (!category || seen.has(name)) continue;
    seen.add(name);

    items.push({
      category,
      name,
      high,
      low,
      sessionAvg: avg,
      changePct,
    });
  }

  return items;
}

function parseDxi(html: string): MemoryFeedResult['dxi'] {
  const dateMatch = html.match(/id="[^"]*DxiD1_lbl_idxs_date"[^>]*>([^<]+)</i);
  const dateLabel = dateMatch ? dateMatch[1].trim() : '';

  // DRAMeXchange renders the live DXI anchor inside the DXI block (currently wrapped in an HTML comment)
  const dxiAnchor = html.match(
    /href="\/Market\/DXI"[^>]*>\s*([\d,]+\.\d+)[\s\S]{0,180}?([+-]?[\d,]+\.\d+)\s*\(\s*([+-]?[\d.]+)\s*%\s*\)/i
  );
  if (!dxiAnchor) return null;

  const value = parseNum(dxiAnchor[1]);
  const change = parseNum(dxiAnchor[2]);
  const changePct = parseNum(dxiAnchor[3]);
  if (value === null || value <= 0) return null;

  return {
    value,
    change,
    changePct,
    dateLabel,
  };
}

export async function fetchAiMemoryFeed(): Promise<MemoryFeedResult> {
  const res = await proxyManager.fetchGlobalResilient(
    'https://www.dramexchange.com/',
    { headers: HEADERS },
    12000
  );
  if (!res.ok) throw new Error(`DRAMeXchange HTTP ${res.status}`);

  // Parse immediately and let raw ~180KB HTML be GC'd right after returning
  const html = await res.text();
  if (/cf-browser-verification|challenge-platform/i.test(html)) {
    throw new Error('DRAMeXchange blocked by anti-bot challenge');
  }

  const lastUpdMatch = html.match(/Last Update:\s*([^<\r\n]{5,50})/i);
  const sourceDateLabel = lastUpdMatch ? lastUpdMatch[1].trim() : '';

  const dxi = parseDxi(html);
  const items = parseSpotRows(html);

  const sourceDate = parseDramDate(sourceDateLabel || dxi?.dateLabel);

  const ddr5 =
    items.find((i) => /^DDR5\s+16Gb.*4800\/5600/i.test(i.name)) ??
    items.find((i) => /^DDR5\s+16Gb/i.test(i.name)) ??
    null;
  const ddr4 =
    items.find((i) => /^DDR4\s+16Gb.*3200/i.test(i.name)) ??
    items.find((i) => /^DDR4\s+16Gb/i.test(i.name)) ??
    null;
  const rdimm = items.find((i) => /^DDR5\s+RDIMM/i.test(i.name)) ?? null;
  const nand512 =
    items.find((i) => /^512Gb\s+TLC/i.test(i.name)) ??
    items.find((i) => i.category === 'NAND') ??
    null;

  if (!dxi && !ddr5 && items.length === 0) {
    throw new Error('DRAMeXchange HTML structure returned no spot price rows');
  }

  const allRows: AiChainConstituentRow[] = items.slice(0, 28).map((it, idx) => {
    const chgText =
      it.changePct !== null
        ? `${it.changePct > 0 ? '+' : ''}${it.changePct.toFixed(2)}%`
        : '--';
    return {
      id: `mem_${idx}_${it.name}`,
      cells: {
        item: it.name,
        category: it.category,
        range:
          it.low !== null && it.high !== null
            ? `$${it.low.toFixed(2)}–$${it.high.toFixed(2)}`
            : '--',
        avg: `$${it.sessionAvg.toFixed(3)}`,
        change: chgText,
      },
      highlight: it === ddr5 || it === nand512 || it === rdimm,
    };
  });

  return {
    sourceDate,
    sourceDateLabel: sourceDateLabel || dxi?.dateLabel || sourceDate,
    updatedAt: Date.now(),
    dxi,
    ddr5,
    ddr4,
    rdimm,
    nand512,
    allRows,
  };
}
