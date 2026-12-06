<div align="center">

<img src="./public/icon-512.png" alt="MacroTape Logo" width="88" height="88" />

# MacroTape

**Global Macro & Cross-Asset Single-Screen Trading Terminal**

**English** | [简体中文](./README.zh-CN.md)

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2F7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Zero API Key](https://img.shields.io/badge/API%20Key-Zero%20Config-0EA5E9)](#data-sources--proxy-modes)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B.svg)](./LICENSE)

</div>

---

<p align="center">
  <img src="./docs/preview-en.png" alt="MacroTape Single-Screen Dashboard Preview (English)" width="100%" />
</p>

## Overview

Active equity and macro traders often need to read cross-asset signals in seconds: **USD liquidity (DXY, US Treasury yields across the curve, BTC)**, **yen carry trade (USD/JPY, Nikkei 225)**, **inflation & risk-off hedges (Brent Crude, Spot Gold, COMEX Copper, VIX)**, and **AI & semiconductor supply-chain signals** — both equities (**SOX, SK Hynix, TSMC, Micron**) and upstream physical/compute spot pricing (**H100/B200 GPU rentals, DXI/DDR5/NAND memory spot, and Flagship vs. Open-Weight LLM Token pricing**).

**MacroTape** consolidates all of them onto a **single zero-scroll screen** — engineered to fit cleanly down to a **14-inch laptop (`≥1280×720`)**, optimized for **16-inch displays**, and fluidly scaling up to **24–32 inch ultrawide monitors**.

---

## Key Features

- **Zero-Scroll Responsive Bento Grid**: Precisely tuned for 14-inch (`1280×720`), 16-inch (`1512×940`–`1728×1080`), and external monitors, with a one-click toggle between **Single-Screen Fit** and **Spacious Scroll** modes.
- **Dual-View US Treasury Yields (6M–30Y)**:
  - **Per-Tenor Split View (Default)**: Dedicated mini cards for `6M / 1Y / 2Y / 5Y / 10Y / 30Y` (3×2) — toggleable to **all 9 tenors** (`6M / 1Y / 2Y / 3Y / 5Y / 7Y / 10Y / 20Y / 30Y`, 3×3) — each displaying its **own live intraday trend sparkline**, exact yield, and daily `bp` delta.
  - **Yield Curve View**: One-click switch to the full `6M–30Y` cross-sectional curve (Current vs. Previous Close), with persistent `10Y-2Y` spread and inversion alerts in the header.
- **Dual-View AI & Semiconductor Spot Chain (Compute · Memory · Tokens)**:
  - **Persistent Live Spot Pills**: Even while viewing semiconductor equities (`SOX / SK Hynix / TSMC / MU`), the section header surfaces clickable live pills (`H100 $/hr`, `DXI %`, `Token $/1M`) and a real-time sync status dot.
  - **One-Click `Equities | Spot` Switch (3×2 Bento)**: Tracks **H100** & **B200** cloud datacenter rental medians (with `H200` sub-quote and active cloud count via United Compute, CC BY 4.0), **DXI Memory Index** & **DDR5 16Gb** spot (with `NAND 512Gb TLC` sub-quote via DRAMeXchange), and **Flagship vs. Open-Weight LLM 3:1 Blended Token Pricing** (via OpenRouter) plus the **Token/H100 Scissors Ratio**.
  - **Trend + Sortable Constituent Breakdown Modal**: Click any spot card or header pill to inspect historical daily trends (persisted locally in `data/ai-chain-history.json`, capped at 365 trading days with date deduplication) alongside a sortable table of live cloud offers, full DRAM/NAND spot rows, or model basket prices.

<p align="center">
  <img src="./docs/preview-ai-spot-en.png" alt="MacroTape AI Compute, Memory & Token Spot Chain View (English)" width="100%" />
</p>

- **Zero API Keys · Out-of-the-Box Multi-Source Engine**:
  - Aggregates free public endpoints (EastMoney, WallstreetCN, Sina Finance) with direct connectivity — works out of the box with zero API keys.
  - Automatically detects local system proxies (Windows Internet Settings / `HTTP_PROXY`) to enhance 24/7 crypto feeds (**OKX / Binance**) and global AI spot feeds (**United Compute / DRAMeXchange / OpenRouter**), with direct fallback and cached snapshot resilience.
- **Trader-Grade Interactivity & Lightweight Performance**:
  - **Live-Synced K-Line Modal**: Click any asset card or Treasury tenor to inspect **Intraday (1m) / 5m / Daily / Weekly** ECharts candlesticks with MA5/MA20, live-updating header quotes, and `1/2/3/4` interval hotkeys.
  - **Global Search, Visual Drag-and-Drop & Undo**: Press `Ctrl+K` with `↑ / ↓ / Enter` keyboard navigation to search and add global stocks, futures, indices, FX, and crypto; drag-and-drop cards across groups with live drop-ring feedback and a 5-second **Undo** toast on removal.
  - **Smart Alerts & Rapid-Move Pulse**: Cards pulse on sudden intraday moves; configure price or `%` alerts across both market quotes and AI spot metrics (with value-change deduplication so daily spot feeds never spam).
  - **Fast First Paint**: Tree-shaken `echarts/core`, lazy-loaded modals/drawers (~92 KB gzipped initial JS), `React.memo` reference stabilization, and single-serialization SSE broadcasting.
  - **Bilingual UI, Color Convention & Theme Toggle**: Instant one-click **EN / 中文** switching, **Red-Up / Green-Down (CN)** vs. **Green-Up / Red-Down (International)** color conventions, and **Dark / Light** themes.

---

## Default Watchlist Matrix

| Section | Default Instruments | Focus |
| --- | --- | --- |
| **US Treasury Yields (6M–30Y)** | `6M`, `1Y`, `2Y`, `3Y`, `5Y`, `7Y`, `10Y`, `20Y`, `30Y` | Per-tenor intraday curves (6-card 3×2 or 9-card 3×3) + Yield Curve mode + `10Y-2Y` / `10Y-6M` spreads |
| **Commodities** | Brent Crude, Spot Gold (`XAU/USD`), COMEX Copper | Inflation, geopolitical hedge, and industrial cycle |
| **FX & Volatility** | US Dollar Index (`DXY`), `USD/JPY`, `USD/CNH` (with onshore `USD/CNY` sub-quote), `VIX` | Global liquidity & risk-off barometer |
| **Global Indices & China** | Nasdaq 100 Futures (`NQ`), Nikkei 225, FTSE China A50 Futures, Hang Seng Tech, Nasdaq Golden Dragon (`HXC`) | Cross-timezone equity sentiment |
| **AI & Semiconductors** | **Equities**: `SOX`, SK Hynix (`000660.KS`), TSMC (`TSM`), Micron (`MU`)<br>**Spot Chain (3×2)**: `H100` & `B200` (+ `H200`) Rentals, `DXI` & `DDR5 16Gb` (+ `NAND 512Gb`), Flagship & Open-Weight LLM Tokens (+ Scissors Ratio) | Full-stack AI hardware, memory cycle & inference economics (`NVDA` one-click preset included) |
| **Crypto 24/7** | Bitcoin Spot (`BTC/USD`), Ethereum Spot (`ETH/USD`) | Round-the-clock USD liquidity indicator |

---

## Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) `>= 20` (`v22+` recommended)

### Install & Run

```bash
# 1. Clone the repository
git clone https://github.com/SplashZ/MacroTape.git
cd MacroTape

# 2. Install dependencies
npm install

# 3. Build frontend and start the local server (http://127.0.0.1:3088)
npm run build
npm start
```

- **Windows One-Click Launcher**: After installing dependencies, double-click [`start.bat`](./start.bat) to start the server and automatically open MacroTape in your browser.
- **Development Mode** (hot-reload API + Vite):
  ```bash
  npm run dev
  ```
  Frontend dev URL: `http://localhost:5173` (`/api` proxies to `127.0.0.1:3088`).

---

## Data Sources & Proxy Modes

Open **Settings (gear icon)** in the top-right bar to inspect live feed status (including all 3 AI spot chain sources and their latest trading dates), adjust polling intervals (`3s / 6s / 10s / 30s`), or switch proxy modes:

| Mode | Behavior |
| --- | --- |
| **Auto-Detect System Proxy (Default)** | Direct connection for primary global/Asia feeds (EastMoney / WallstreetCN / Sina); automatically uses Windows system proxy or `HTTP_PROXY` for OKX / Binance live crypto and global AI spot feeds (United Compute / DRAMeXchange / OpenRouter), with direct fallback & cached degradation |
| **Direct Only** | Bypasses proxies completely; all core market & Treasury feeds run directly via public endpoints |
| **Manual Proxy** | Uses a custom local proxy URL (e.g., `http://127.0.0.1:7890`) for global crypto & AI spot feeds |

---

## Project Structure

```text
macroTape/
├── public/
│   ├── favicon.svg                  # Vector browser tab favicon
│   └── icon-512.png                 # 512px PNG app / repository icon
├── server/
│   ├── index.ts                     # Express API, single-serialize SSE stream & static server
│   ├── catalog.ts                   # Default 18 instruments + 9 US Treasury tenors
│   ├── marketEngine.ts              # Polling scheduler, sparkline cache & rapid-move detector
│   ├── aiChainEngine.ts             # Low-frequency AI spot chain scheduler, cooldowns & detail cache
│   ├── aiChainStore.ts              # Atomic JSON persistence (365-day cap, date-keyed upsert)
│   ├── proxy.ts                     # System proxy auto-detection & resilient direct/proxy routing
│   └── providers/
│       ├── eastmoney.ts             # Quotes, intraday trends, OHLCV K-lines & global search
│       ├── wscn.ts                  # Quotes & K-lines (VIX, 1Y Treasury, onshore USD/CNY)
│       ├── crypto.ts                # 3-tier crypto failover (OKX → Binance.vision → Sina)
│       ├── aiCompute.ts             # United Compute GPU Price Index (H100 / H200 / B200)
│       ├── aiMemory.ts              # DRAMeXchange public spot table (DXI / DDR5 / NAND)
│       └── aiToken.ts               # OpenRouter 3:1 blended Flagship vs. Open-Weight baskets
├── src/
│   ├── App.tsx                      # Responsive single-screen Bento layout + lazy modals
│   ├── components/
│   │   ├── HeaderBar.tsx            # Session lights, color/theme/density toggles & controls
│   │   ├── MacroTapeLogo.tsx        # Bespoke MacroTape vector brand mark
│   │   ├── TreasuryCurveCard.tsx    # Dual-view 6M–30Y per-tenor sparklines & lazy yield curve
│   │   ├── AssetCard.tsx            # Memoized quote card + SVG sparkline + visual DnD
│   │   ├── AiSpotGrid.tsx           # 3×2 AI compute, memory & token spot cards + cold-start bars
│   │   ├── AiSpotDetailModal.tsx    # Historical trend chart + sortable constituent breakdown table
│   │   ├── ChartModal.tsx           # Live-synced ECharts intraday / candlestick modal (1-4 keys)
│   │   ├── AddSymbolModal.tsx       # Ctrl+K global symbol search (arrow/enter keys) & presets
│   │   ├── AlertsDrawer.tsx         # Market & AI spot alert rules + trigger history
│   │   └── SettingsModal.tsx        # Feed health (incl. AI spot feeds), proxy & poll settings
│   ├── hooks/
│   │   ├── useMarketStream.ts       # SSE subscription, reference stabilization & tick pulses
│   │   └── useAlerts.ts             # Alert engine (low-freq deduplication) & Web Audio chime
│   └── utils/
│       ├── echarts.ts               # Tree-shaken echarts/core shared bundle
│       ├── format.ts                # Formatting & singleton AudioContext chime
│       ├── i18n.ts                  # EN / 简体中文 translations
│       └── storage.ts               # Watchlist, presets & local preferences
├── start.bat                        # Windows one-click launcher
├── LICENSE                          # MIT License
└── package.json
```

---

## Keyboard Shortcuts

- `Ctrl + K` (`Cmd + K` on macOS): Open global symbol search & quick-add modal (`↑ / ↓` + `Enter` to add)
- `1` / `2` / `3` / `4` (inside K-Line modal): Switch between `1m` / `5m` / `1D` / `1W`
- `Esc`: Close open modals or drawers
- `F11`: Full-screen terminal mode in browser

---

## Disclaimer

MacroTape aggregates publicly available market data endpoints for **personal monitoring and educational purposes only**. It does not constitute financial or investment advice. Public data feeds may experience slight delays depending on the exchange; always verify execution prices with your broker or exchange. GPU Rental Index data is powered by [United Compute](https://unitedcompute.ai/) under CC BY 4.0.

---

## License

This project is licensed under the [MIT License](./LICENSE).
