<div align="center">

<img src="./public/icon-512.png" alt="MacroTape Logo" width="88" height="88" />

# MacroTape

**全球宏观与跨资产一屏盯盘终端 · Global Macro & Cross-Asset Single-Screen Terminal**

[English](./README.md) | **简体中文**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2F7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Zero API Key](https://img.shields.io/badge/API%20Key-零配置开箱即用-0EA5E9)](#数据源与代理模式)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B.svg)](./LICENSE)

</div>

---

<p align="center">
  <img src="./docs/preview-zh.png" alt="MacroTape 一屏盯盘终端实拍图（中文版）" width="100%" />
</p>

## 为什么做 MacroTape？

短线交易与宏观盯盘时，经常需要在几秒内同时确认多个跨市场联动信号：**美元流动性（DXY / 美债各期限 / BTC）**、**日元套息（USD/JPY / 日经）**、**通胀与避险（布伦特原油 / 现货黄金 / COMEX 铜 / VIX）**，以及 **AI 半导体产业链的股现联动**——既看股市龙头（**费城半导体 / SK 海力士 / 台积电 / 美光**），也直击领先于财报的上游现货锚（**H100 / B200 GPU 算力租价、DXI / DDR5 / NAND 存储现货价、旗舰 vs 开源 LLM 推理 Token 价格与剪刀差**）。

**MacroTape** 将这些分散在不同软件和网页里的高频数据浓缩进**同一块屏幕**：最小支持 **14 英寸笔记本（`≥1280×720`）零滚动一屏全览**，主力适配 **16 英寸**，并自适应扩展至 **24–32 英寸外接大屏**。

---

## 核心特性

- **一屏零滚动 Bento 布局**：针对 `1280×720`（14 寸）到 `1728×1080`（16 寸）及超宽屏精细调校像素密度；顶栏支持一键切换 **一屏适配 / 舒展滚动** 模式。
- **美债收益率（6M–30Y）双视图专窗**：
  - **分期限独立走势（默认）**：`6M / 1Y / 2Y / 5Y / 10Y / 30Y` 独立 3×2 迷你走势卡，一键切换 **全 9 期限（3×3：`6M / 1Y / 2Y / 3Y / 5Y / 7Y / 10Y / 20Y / 30Y`）**，实时观察短端与长端盘中分化。
  - **整体结构曲线**：一键切换 6M–30Y 收益率曲线（当前 vs 昨收双线对比），顶栏常驻 `10Y-2Y` 利差与倒挂警示。
- **AI 与半导体链 · 股市 / 现货双视图专窗（算力 · 存储 · Token）**：
  - **标题栏常驻核心现货胶囊**：即使停留在默认「股市链」视图，标题栏右侧仍常驻可点击的 `H100`、`DXI`、`Token` 实时数字胶囊及三源同步状态灯。
  - **一键切换「股市链 | 现货链」（3×2 高密度卡）**：打通 **中游 GPU 算力**（United Compute 数据中心中位租价 `H100` / `B200` + 副标 `H200` 与在售云商数）、**上游存储现货**（DRAMeXchange 集邦 `DXI 指数` / `DDR5 16Gb` + 副标 `NAND 512Gb TLC`）与 **下游推理经济学**（OpenRouter 过滤 `:batch/:free` 后的 3:1 混合旗舰 vs 开源 Token 均价 + **「Token / 算力」剪刀差**）。
  - **趋势图 + 可排序底层成分明细弹窗**：点击任意现货卡或胶囊即可弹出历史趋势曲线（本地 `data/ai-chain-history.json` 原子落盘，按交易日去重，滚动保留 365 天）与支持点击列头排序的实时明细表（各云厂商在售报价、全量 DRAM/NAND 现货均价表、旗舰/开源模型价目表）。

<p align="center">
  <img src="./docs/preview-ai-spot-zh.png" alt="MacroTape AI 算力、存储与 Token 现货链视图（中文版）" width="100%" />
</p>

- **零 API Key · 免配置多源聚合引擎**：
  - 内置东方财富、华尔街见闻、新浪财经多源聚合，**不开代理也能 100% 获取全部传统跨市场品种与美债全期限**。
  - 自动探测本机系统代理（如 Clash / v2rayN）用于增强境外 **OKX / Binance** 加密实时流及 **United Compute / DRAMeXchange / OpenRouter** AI 现货源，网络波动时自动直连回落并降级展示本地缓存快照。
- **交易员级高频交互与极致轻量性能**：
  - **实时联动 K 线大图**：点击任意卡片或美债期限弹出 ECharts 大图弹窗，顶部现价随 SSE 实时跳动，支持 **分时 / 5分K / 日K / 周K**（含 MA5 / MA20、区间缩放与 `1/2/3/4` 快捷切换）。
  - **全局搜索、可视化拖拽与误删撤销**：按 `Ctrl+K` 支持 `↑ / ↓ / Enter` 纯键盘搜索添加全球股票、期货、指数与加密现货；卡片支持跨区拖拽排序（带高亮落点框）及移除后 **5 秒一键撤销 Toast**。
  - **异动脉冲与防骚扰阈值预警**：短时急涨急跌自动边缘脉冲闪烁；行情自选与 AI 现货链均支持设置价格/涨跌幅预警（低频现货按交易日/数值去重，避免重复弹窗骚扰）。
  - **首屏极致精简**：`echarts/core` 按需裁剪 + 全弹窗 `React.lazy` 懒加载（首屏 JS 压缩后仅约 `92 KB` gzip）、`React.memo` 快照引用稳定与 SSE 单次序列化广播。
  - **中英文双语 & 视觉习惯一键切换**：顶栏一键切换 **EN / 中文**、**红涨绿跌 / 绿涨红跌** 与 **深色 / 浅色模式**，配置本地自动记忆。

---

## 默认首屏监控矩阵

| 分组 | 默认标的 | 说明 |
| --- | --- | --- |
| **美债收益率（6M–30Y）** | `6M` `1Y` `2Y` `3Y` `5Y` `7Y` `10Y` `20Y` `30Y` | 默认 6 期限 3×2 独立走势卡，可切全 9 期限 3×3 或结构曲线；高亮 `10Y-2Y` / `10Y-6M` 利差 |
| **大宗商品** | 布伦特原油、国际现货黄金（`XAU/USD`）、COMEX 铜 | 通胀预期、地缘避险与工业周期锚点 |
| **外汇与情绪** | 美元指数（`DXY`）、美元/日元、美元/离岸人民币（副标含在岸 `CNY`）、VIX 恐慌指数 | 全球汇率流动性与波动率温度计 |
| **全球股指与中国锚点** | 纳斯达克 100 期货（`NQ`）、日经 225、富时 A50 期货、恒生科技、中概金龙指数 | 亚太、欧美与中国资产情绪联动 |
| **AI 与半导体链** | **股市链**：费城半导体（`SOX`）、SK 海力士（`000660.KS`）、台积电（`TSM`）、美光科技（`MU`）<br>**现货链（3×2）**：`H100` / `B200`（副标 `H200`）算力租价、`DXI` / `DDR5 16Gb`（副标 `NAND 512Gb`）、旗舰 & 开源 Token 均价（副标剪刀差） | HBM 存储周期、云算力供需与推理经济学全链监控（支持一键加 `NVDA`） |
| **加密现货 24/7** | 比特币现货（`BTC/USD`）、以太坊现货（`ETH/USD`） | 7×24 全球美元流动性领先指标 |

---

## 快速开始

### 环境要求
- [Node.js](https://nodejs.org/) `>= 20`（推荐 `v22+`）

### 安装与启动

```bash
# 1. 克隆仓库
git clone https://github.com/SplashZ/MacroTape.git
cd MacroTape

# 2. 安装依赖
npm install

# 3. 构建前端并启动本地服务（默认监听 http://127.0.0.1:3088）
npm run build
npm start
```

- **Windows 一键启动**：安装完依赖后，以后直接双击根目录下的 [`start.bat`](./start.bat) 即可自动启动服务并打开浏览器。
- **开发调试模式**（前后端热重载）：
  ```bash
  npm run dev
  ```
  前端开发地址：`http://localhost:5173`（`/api` 自动代理到 `127.0.0.1:3088`）。

---

## 数据源与代理模式

你可以在页面右上角的 **设置（齿轮图标）** 中查看国内主力源、加密源及 **AI 现货链三源的实时健康状态与交易日期**，并自由切换网络模式与刷新频率（`3s / 6s / 10s / 30s`）：

| 模式 | 行为说明 |
| --- | --- |
| **自动探测系统代理（默认）** | 国内行情源（东方财富、华尔街见闻、新浪）始终走**国内直连**；自动探测 Windows 系统代理或 `HTTP_PROXY` 环境变量用于增强境外加密现货（OKX / Binance）与 AI 现货源（United Compute / DRAMeXchange / OpenRouter），异常时自动回落直连或本地缓存 |
| **纯国内直连** | 强制不使用任何代理，传统主力品种与美债 100% 走国内公开直连接口 |
| **手动指定代理** | 自定义本地代理地址（如 `http://127.0.0.1:7890`）用于境外加密与 AI 现货源增强 |

---

## 项目结构

```text
macroTape/
├── public/
│   ├── favicon.svg                  # 浏览器矢量标签图标
│   └── icon-512.png                 # 高清 512px 应用图标
├── server/
│   ├── index.ts                     # Express API + 单次序列化 SSE 推送 + 静态产物托管
│   ├── catalog.ts                   # 默认 18 标的 + 9 期限美债配置
│   ├── marketEngine.ts              # 多源轮询引擎、分时缓存、自选清理与异动检测
│   ├── aiChainEngine.ts             # AI 现货链低频调度、冷却防反爬与明细内存缓存
│   ├── aiChainStore.ts              # 轻量 JSON 原子落盘（365 天上限、交易日期去重）
│   ├── proxy.ts                     # 系统代理自动探测与直连/代理弹性分流
│   └── providers/
│       ├── eastmoney.ts             # 东方财富实时行情、分时、K 线与全市场搜索
│       ├── wscn.ts                  # 华尔街见闻实时行情与 K 线（VIX / 1Y 美债 / 在岸人民币）
│       ├── crypto.ts                # OKX → Binance.vision → 新浪 三级加密现货容灾
│       ├── aiCompute.ts             # United Compute GPU 算力租价指数（H100 / H200 / B200）
│       ├── aiMemory.ts              # DRAMeXchange 集邦公开现货均价表（DXI / DDR5 / NAND）
│       └── aiToken.ts               # OpenRouter 3:1 旗舰 vs 开源推理 Token 篮子聚合
├── src/
│   ├── App.tsx                      # 自适应一屏 Bento 网格主框架 + 懒加载弹窗
│   ├── components/
│   │   ├── HeaderBar.tsx            # 顶栏状态灯、红绿/深浅/密度切换与全局入口
│   │   ├── MacroTapeLogo.tsx        # 专属矢量品牌 Logo
│   │   ├── TreasuryCurveCard.tsx    # 美债 6M–30Y 分期限走势卡 & 按需加载结构曲线
│   │   ├── AssetCard.tsx            # Memo 化高密度行情卡 + SVG 走势线 + 可视化拖拽
│   │   ├── AiSpotGrid.tsx           # 3×2 AI 算力/存储/Token 现货走势卡 + 冷启动区间条
│   │   ├── AiSpotDetailModal.tsx    # AI 现货历史趋势图 + 可排序底层成分明细表弹窗
│   │   ├── ChartModal.tsx           # 现价实时联动的 ECharts 分时 / K 线大图弹窗
│   │   ├── AddSymbolModal.tsx       # Ctrl+K 全球标的搜索（支持键盘上下回车）与预设
│   │   ├── AlertsDrawer.tsx         # 行情与 AI 现货阈值预警中心
│   │   └── SettingsModal.tsx        # 多源监控（含 AI 现货三源）、代理与刷新频率设置
│   ├── hooks/
│   │   ├── useMarketStream.ts       # SSE 实时订阅、引用稳定化与价格跳动脉冲反馈
│   │   └── useAlerts.ts             # 预警规则引擎（低频现货同值防骚扰）与 Web Audio 提示音
│   └── utils/
│       ├── echarts.ts               # echarts/core 按需裁剪公共入口
│       ├── format.ts                # 数值格式化与单例 AudioContext 提示音
│       ├── i18n.ts                  # 中英文双语词库
│       └── storage.ts               # 本地自选、预设与偏好存储
├── start.bat                        # Windows 双击一键启动脚本
├── LICENSE                          # MIT 开源协议
└── package.json
```

---

## 快捷键

- `Ctrl + K`（macOS `Cmd + K`）：打开全局标的搜索与添加面板（支持 `↑ / ↓` 选择、`Enter` 快速添加）
- `1` / `2` / `3` / `4`（K 线弹窗打开时）：快捷切换 **分时 / 5分K / 日K / 周K**
- `Esc`：关闭当前弹窗或抽屉
- `F11`：浏览器全屏沉浸盯盘

---

## 免责声明

本项目聚合公开市场行情与行业现货接口，**仅用于个人盯盘辅助与学习交流，不构成任何投资建议**。免费公开行情在部分市场可能存在数秒至数分钟延迟，请以券商或交易所官方实盘报价为准。GPU 算力租价指数数据由 [United Compute](https://unitedcompute.ai/) 基于 CC BY 4.0 协议提供。

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
