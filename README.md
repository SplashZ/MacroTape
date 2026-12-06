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
  <img src="./docs/preview-en.png" alt="MacroTape 14-inch Single-Screen Dashboard Preview (English)" width="100%" />
</p>

## Overview

Active equity and macro traders often need to read cross-asset signals in seconds: **USD liquidity (DXY, US Treasury yields across the curve, BTC)**, **yen carry trade (USD/JPY, Nikkei 225)**, **inflation & risk-off hedges (Brent Crude, Spot Gold, COMEX Copper, VIX)**, and **AI & semiconductor bellwethers (SOX, SK Hynix, TSMC, Micron)**.

**MacroTape** consolidates all of them onto a **single zero-scroll screen** — engineered to fit cleanly down to a **14-inch laptop (`≥1280×720`)**, optimized for **16-inch displays**, and fluidly scaling up to **24–32 inch ultrawide monitors**.

---

## Key Features

- **Zero-Scroll Responsive Bento Grid**: Precisely tuned for 14-inch (`1280×720`), 16-inch (`1512×940`–`1728×1080`), and external monitors, with a one-click toggle between **Single-Screen Fit** and **Spacious Scroll** modes.
- **Dual-View US Treasury Yields (6M–30Y)**:
  - **Per-Tenor Split View (Default)**: Dedicated mini cards for `6M / 1Y / 2Y / 5Y / 10Y / 30Y` (3×2) — toggleable to **all 9 tenors** (`6M / 1Y / 2Y / 3Y / 5Y / 7Y / 10Y / 20Y / 30Y`, 3×3) — each displaying its **own live intraday trend sparkline**, exact yield, and daily `bp` delta.
  - **Yield Curve View**: One-click switch to the full `6M–30Y` cross-sectional curve (Current vs. Previous Close), with persistent `10Y-2Y` spread and inversion alerts in the header.
- **Zero API Keys · Out-of-the-Box Multi-Source Engine**:
  - Aggregates free public endpoints (EastMoney, WallstreetCN, Sina Finance) with direct connectivity — works out of the box even without a proxy or API keys.
  - Automatically detects local system proxies (Windows Internet Settings / `HTTP_PROXY`) to enhance 24/7 crypto feeds via **OKX / Binance**, gracefully falling back to direct feeds when offline.
- **Trader-Grade Interactivity**:
  - **Interactive K-Line Modal**: Click any asset card or Treasury tenor to inspect **Intraday (1m) / 5m / Daily / Weekly** ECharts candlesticks with MA5/MA20 and zoom controls.
  - **Global Search & Custom Watchlist**: Press `Ctrl+K` to search and add global equities (US, HK, CN, KR), futures, indices, FX, and crypto; drag-and-drop cards to reorder across sections with automatic `localStorage` persistence.
  - **Rapid-Move Pulse & Price Alerts**: Cards pulse on sudden intraday spikes/drops; configure custom price or `%` threshold alerts with toast banners and Web Audio chimes.
  - **Bilingual UI, Color Convention & Theme Toggle**: English by default with instant one-click **EN / 中文** switching, **Red-Up / Green-Down (CN)** vs. **Green-Up / Red-Down (International)** color conventions, and **Dark / Light** themes.

---

## Default Watchlist Matrix

| Section | Default Instruments | Focus |
| --- | --- | --- |
| **US Treasury Yields (6M–30Y)** | `6M`, `1Y`, `2Y`, `3Y`, `5Y`, `7Y`, `10Y`, `20Y`, `30Y` | Per-tenor intraday curves (6-card 3×2 or 9-card 3×3) + Yield Curve mode + `10Y-2Y` / `10Y-6M` spreads |
| **Commodities** | Brent Crude, Spot Gold (`XAU/USD`), COMEX Copper | Inflation, geopolitical hedge, and industrial cycle |
| **FX & Volatility** | US Dollar Index (`DXY`), `USD/JPY`, `USD/CNH` (with onshore `USD/CNY` sub-quote), `VIX` | Global liquidity & risk-off barometer |
| **Global Indices & China** | Nasdaq 100 Futures (`NQ`), Nikkei 225, FTSE China A50 Futures, Hang Seng Tech, Nasdaq Golden Dragon (`HXC`) | Cross-timezone equity sentiment |
| **AI & Semiconductors** | PHLX Semiconductor (`SOX`), SK Hynix (`000660.KS`), TSMC (`TSM`), Micron (`MU`) | AI compute & HBM memory chain (`NVDA` one-click preset included) |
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

Open **Settings (gear icon)** in the top-right bar to inspect live feed status, adjust polling intervals (`3s / 6s / 10s / 30s`), or switch proxy modes:

| Mode | Behavior |
| --- | --- |
| **Auto-Detect System Proxy (Default)** | Direct connection for primary global/Asia feeds (EastMoney / WallstreetCN / Sina); automatically uses Windows system proxy or `HTTP_PROXY` for OKX / Binance live crypto streams, with seamless direct fallback |
| **Direct Only** | Bypasses proxies completely; all 19 default instruments run via direct public endpoints |
| **Manual Proxy** | Uses a custom local proxy URL (e.g., `http://127.0.0.1:7890`) for enhanced crypto feeds |

---

## Project Structure

```text
macroTape/
├── public/
│   ├── favicon.svg              # Vector browser tab favicon
│   └── icon-512.png             # 512px PNG app / repository icon
├── server/
│   ├── index.ts                 # Express API, SSE real-time stream & static bundle server
│   ├── catalog.ts               # Default 18 instruments + 9 US Treasury tenors
│   ├── marketEngine.ts          # Polling scheduler, sparkline cache & rapid-move detector
│   ├── proxy.ts                 # System proxy auto-detection & direct/proxy routing
│   └── providers/
│       ├── eastmoney.ts         # Quotes, intraday trends, OHLCV K-lines & global search
│       ├── wscn.ts              # Quotes & K-lines (VIX, 1Y Treasury, onshore USD/CNY)
│       └── crypto.ts            # 3-tier crypto failover (OKX → Binance.vision → Sina)
├── src/
│   ├── App.tsx                  # Responsive single-screen Bento layout
│   ├── components/
│   │   ├── HeaderBar.tsx        # Session lights, color/theme/density toggles & controls
│   │   ├── MacroTapeLogo.tsx    # Bespoke MacroTape vector brand mark
│   │   ├── TreasuryCurveCard.tsx# Dual-view 6M–30Y per-tenor sparklines & yield curve
│   │   ├── AssetCard.tsx        # High-density quote card + SVG sparkline + drag-and-drop
│   │   ├── ChartModal.tsx       # Interactive ECharts intraday / candlestick modal
│   │   ├── AddSymbolModal.tsx   # Ctrl+K global symbol search & quick presets
│   │   ├── AlertsDrawer.tsx     # Price & % alert rule manager + trigger log
│   │   └── SettingsModal.tsx    # Feed health, proxy settings & refresh interval
│   └── hooks/
│       ├── useMarketStream.ts   # SSE subscription & tick pulse highlights
│       └── useAlerts.ts         # Client-side alert engine & Web Audio chime
├── start.bat                    # Windows one-click launcher
├── LICENSE                      # MIT License
└── package.json
```

---

## Keyboard Shortcuts

- `Ctrl + K` (`Cmd + K` on macOS): Open global symbol search & quick-add modal
- `Esc`: Close open modals or drawers
- `F11`: Full-screen terminal mode in browser

---

## Disclaimer

MacroTape aggregates publicly available market data endpoints for **personal monitoring and educational purposes only**. It does not constitute financial or investment advice. Public data feeds may experience slight delays depending on the exchange; always verify execution prices with your broker or exchange.

---

## License

This project is licensed under the [MIT License](./LICENSE).
