# 狼波周期指数 · Wolfy Wave Index

**[English version below ↓](#wolfy-wave-index-1)**

以**区块高度**为唯一横轴的比特币四年周期图表。主图为 2011 年至今的完整 BTC/USD 行情（狼波 / K 线 / 折线三种展示），副图为「狼波周期指数」——一个纯区块制的周期位置指标；牛熊区间着色、减半日竖线与未来推演直接画在图上，价格与链上高度实时更新。

纯静态站：无框架、无构建、无后端，克隆即可运行，可直接部署 GitHub Pages。

## 狼波周期指数是什么

### 概览

狼波周期指数（Wolfy Wave Index，WWI）是一个纯区块制的比特币周期位置指标：不使用价格、成交量或任何链上活动数据，唯一输入是**区块高度**。指数在 0 与 1 之间往复运行——0 = 理论熊市底部，1 = 理论牛市顶部。

### 模型

指数由三条结构性假设唯一确定：

1. **周期锚定减半**：每 210,000 个区块（≈ 4 年）发生一次减半，一个减半间隔即一个完整周期。
2. **牛三熊一**：每个周期中牛市占 157,500 块（3/4），熊市占 52,500 块（1/4）。
3. **减半居牛市正中**：牛市区间 = 减半高度 ± 78,750 块，其余为熊市。

### 计算公式

对任意区块高度 `h`，先求其在周期内的相位 `s`：

```
s = (h + 78,750) mod 210,000

WWI(h) = s / 157,500                  s < 157,500（牛市段）
WWI(h) = 1 − (s − 157,500) / 52,500   s ≥ 157,500（熊市段）
```

牛市段以恒定速率每块 +1/157,500 从 0 升至 1，熊市段以每块 −1/52,500 从 1 降回 0；减半时刻恰为 WWI = 0.5。

### 解读

- 上行段 = 模型牛市，下行段 = 模型熊市。读数须结合方向：同一数值每个周期出现两次（升、降各一次）。
- 数值即周期进度：牛市段中 WWI 为牛市已完成比例，熊市段中 1 − WWI 为熊市已完成比例。
- 区块高度完全可预测（平均每 10 分钟一块），指数的未来路径可以精确推演——图中虚线段即未来推演。
- 全站将指数值映射到蓝（0）→ 红（1）色谱：狼波着色模式、副图指数线与右侧色标同一映射。右侧色标两端为「牛顶 / 熊底」，指针旁的数值牌标出当前指数，▲ 表示牛市上行、▼ 表示熊市下行。

### 特性与局限

- **完全确定**：WWI 是区块高度的纯函数，无任何可调参数，任何人可独立复算。
- **无价格反馈**：指数刻画周期时点而非估值水平，不会因行情涨跌而移动。
- **假设依赖**：有效性取决于「四年减半周期 + 牛三熊一结构」持续成立；市场结构性改变将削弱其现实解释力。

## 页面功能

- **区块高度主横轴**：减半线严格等距（210,000 块一格），底部刻度轴同时显示高度与 `≈` 日期，十字线有「高度 ≈ 日期」浮标；
- **三种展示模式**：狼波（折线逐点上色，颜色 = 该处指数值）/ K 线 / 折线；日（144 块）/ 周（1,008 块）/ 月（4,368 块）分桶；对数 / 线性坐标；
- **牛熊夹心着色**：上缘贴价格线、下缘贴副图指数线；未来推演区没有价格上缘、满高显示，实时推进的价格线会逐步「吃掉」它；主图底边有一条分段色带标出每段牛市 / 熊市（滚动时文字贴住屏幕左缘）；向右拖动时牛熊区间、减半线与指数推演随之无限延伸；减半日与牛熊市标注各有独立显隐开关；
- **实时数据**：价格走 Bitstamp WebSocket（逐笔成交 + 盘口中间价，秒级跳动）；链上高度走 mempool.space WebSocket 推送（出块即刻刷新），断线期间 60 秒 HTTP 轮询兜底；日线尾部 5 分钟增量合并；切回前台或网络恢复时立即补拉。顶栏指示灯反映链路真实状态：链路中断即熄灭、区块高度读数加 `≈` 标明为推算值，恢复即点亮；
- **靠近才吸附**：光标离价格线（或副图指数线）20 像素以内才吸附到对应 K 线并触发标签、往期同位与顶栏读数；放在空白处与未悬停相同；
- **悬停读数**：光标所在点挂一枚「价格 / 日期」标签（与往期同位点同款）；K 线模式下左上角 BTC/USD 读数展开为开/高/低/收；
- **顶栏跟随十字线**：悬停时顶栏的 BTC 价格（含相对上一根 K 线的涨跌）、区块高度、狼波指数与右侧色标指针都切换为所指 K 线的值，实时指示灯随之隐去；移开即回落为实时值；
- **往期同位提示**：悬停时，之前每一轮周期的同一位置（高度 − n × 210,000）同步亮起——贯穿两个面板的竖直点线、价格线与指数线上的实心点、每个点旁的「价格 / 日期」标签，以及一条把各轮同位点与光标点串起来的虚线（对数坐标下斜率即逐轮涨幅）。悬停在未来推演区同样有效；
- **分享截图**：顶栏相机按钮按当前所见（缩放、主题、语言、图表类型）生成一张 2 倍清晰度的 PNG：页眉是站名、UTC 时间与价格 / 区块高度 / 狼波指数三项读数，中间是图表与色标、区块轴，页脚是网址与署名；预览弹窗内可一键复制到剪贴板或保存为文件；
- **设计规范**：配色、字体、圆角与控件形态取自 Vercel 的 [Geist 设计系统](https://vercel.com/geist)——界面黑白灰，彩色只留给数据；字体为 Geist Sans / Geist Mono（SIL OFL，字体文件随站点托管于 `vendor/geist/`，不依赖第三方），深浅两套主题一一对应；
- **其他**：加载期间显示骨架屏（图表区占位 + 顶栏占位条；区块高度与指数先于行情亮起）、首屏自动适配全部历史、个性化设置（主题 / 语言 / 坐标 / 类型 / 粒度 / 标注）持久化、中英文与深浅主题一键切换、内置指标说明弹窗（顶栏「?」）。

## 数据与精度

- **行情不内置快照**：页面打开时从 Bitstamp 并行拉取 2013 年至今的全部日线（约 6 页请求，一次往返即到齐），失败回退 Coinbase，再失败在图表区原位提示并可重试；期间显示骨架屏。
- `data/btc-heights.json` — 高度 ↔ 日期映射锚点：**每 144 块（一根日 K 的桶宽）一个真实区块头时间戳**，从创世块铺到生成当日（6,600+ 锚点），四次减半的插值日期与真实日期精确一致；这不是行情快照而是一张查找表：历史区块的时间永远不变，现场拉取要六千多次请求，所以随仓库分发。页面运行时自动补齐表末尾到链顶之间的锚点（每 144 块一个真实区块头时间戳）并缓存在浏览器，再补一个「当前高度」锚点；表长期不更新也不失真，只是首次访问多几次请求。刷新：`node scripts/fetch-heights.mjs`（默认增量，只补抓新块；`FULL=1` 全量重抓）；GitHub Actions 工作流 [`.github/workflows/refresh-data.yml`](.github/workflows/refresh-data.yml) 每周一自动增量刷新并提交，只是替访客省请求，停掉也不影响正确性。
- 未来日期按平均出块速度外推，全站以 `≈` 标注——横轴的唯一真实坐标是区块高度。链上高度链路中断时，顶栏的区块高度读数同样以 `≈` 标注。

## 本地运行

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080
```

不能直接双击 index.html（`file://` 下无法 fetch 本地数据文件）。

## 自动检查

每个 PR 会自动运行 [`.github/workflows/check.yml`](.github/workflows/check.yml)：核对指数计算，并用真实浏览器打开页面确认没有脚本报错。行情与链上数据都是固定的模拟数据，不访问交易所。本地运行（需要 Node.js 22 与 Chrome）：

```bash
npm install --no-save --no-package-lock playwright-core@1.66.1
node --test --test-force-exit tests/*.test.mjs
```

## 部署

纯静态，无构建步骤。GitHub Pages：Settings → Pages → `main` 分支根目录即可（仓库已含 `.nojekyll`）。

## 调整参数

全部集中在 [js/config.js](js/config.js)：周期常量（`HALVING_INTERVAL`、`WAVE_BULL_HALF`）、分桶粒度（`BLOCK_BUCKETS`）、枢轴搜索窗口（`PIVOT_WINDOWS`，顶底由实际行情自动算出、不硬编码日期）、狼波色谱（`WAVE_COLOR_STOPS`）与两套主题配色（`THEMES`）。

## 技术栈

[TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) v5.2.0（内置于 `vendor/`，Apache-2.0），全部图内标注用 series primitives 纯 Canvas 渲染。UI 遵循 [simple-table-design-system](https://github.com/wolfyxbt/simple-table-design-system) 数据终端设计语言：系统字体栈、数字一律等宽、颜色只用于语义。无框架、无依赖、无构建。

## 作者

杀破狼 WolfyXBT · [@wolfyxbt](https://x.com/wolfyxbt)

---

# Wolfy Wave Index

A Bitcoin four-year-cycle chart with **block height as its only x-axis**. The main pane shows the full BTC/USD history since 2011 (Wave Color / candles / line), and the sub-pane shows the Wolfy Wave Index — a block-native cycle-position indicator. Bull/bear shading, halving lines and future projection are drawn directly on the chart; price and chain height update in real time.

Pure static site: no framework, no build step, no backend. Clone and serve; deploys straight to GitHub Pages.

## What is the Wolfy Wave Index

### Overview

The Wolfy Wave Index (WWI) is a block-native Bitcoin cycle-position indicator. It uses no price, volume, or on-chain activity data — its only input is **block height**. The index oscillates between 0 and 1: 0 = theoretical bear-market bottom, 1 = theoretical bull-market top.

### Model

The index is fully determined by three structural assumptions:

1. **Cycles anchor to halvings**: one halving every 210,000 blocks (≈ 4 years); one halving interval is one full cycle.
2. **3 : 1 bull-to-bear split**: each cycle spends 157,500 blocks (3/4) in the bull phase and 52,500 blocks (1/4) in the bear phase.
3. **The halving sits at the bull midpoint**: bull phase = halving height ± 78,750 blocks; the remainder is the bear phase.

### Calculation

For any block height `h`, take its phase `s` within the cycle:

```
s = (h + 78,750) mod 210,000

WWI(h) = s / 157,500                  s < 157,500  (bull)
WWI(h) = 1 − (s − 157,500) / 52,500   s ≥ 157,500  (bear)
```

The index climbs 0 → 1 at a constant +1/157,500 per block in the bull phase and falls 1 → 0 at −1/52,500 per block in the bear phase; at every halving, WWI = 0.5 exactly.

### Interpretation

- Rising segment = model bull market, falling segment = model bear market. Read the value together with its direction: every value occurs twice per cycle (once rising, once falling).
- The value is cycle progress: in the bull phase WWI is the fraction of the bull completed; in the bear phase 1 − WWI is the fraction of the bear completed.
- Block height is fully predictable (≈ one block per 10 minutes), so the index's future path can be projected exactly — the dashed segment on the chart.
- Site-wide, values map onto a blue (0) → red (1) spectrum: Wave Color mode, the sub-pane line and the right-hand color scale share this mapping. The color scale's ends read "Bull top / Bear bottom"; the tag beside its pointer shows the current index, with ▲ for the rising bull leg and ▼ for the falling bear leg.

### Properties & Limitations

- **Fully deterministic**: WWI is a pure function of block height with no tunable parameters — anyone can recompute it independently.
- **No price feedback**: it marks cycle position, not valuation, and never moves in response to price.
- **Assumption-dependent**: its validity rests on the 4-year halving cycle and the 3 : 1 structure continuing to hold; a structural market change would weaken its explanatory power.

## Features

- **Block-height x-axis**: halving lines strictly equidistant (one per 210,000 blocks); the bottom axis shows height plus `≈` dates, with a "height ≈ date" crosshair badge;
- **Three chart styles** (Wave Color paints the price line point-by-point with the index spectrum / candles / line), D (144-block) / W (1,008) / M (4,368) bucketing, log / linear scale;
- **Bull/bear sandwich shading**: top edge hugs the price line, bottom edge hugs the index line; the future has no price edge and renders full-height — the advancing live price "eats" into it; a segmented ribbon along the bottom of the price pane names each bull / bear phase (its text sticks to the left edge while scrolling); dragging right extends the bull/bear phases, halving lines and the projected index indefinitely; halving and bull/bear marks have independent toggles;
- **Real-time**: Bitstamp WebSocket price (per-trade + order-book mid); chain height pushed by the mempool.space WebSocket (refreshes the moment a block is found), with 60 s HTTP polling only while the socket is down; 5 min candle merges; an immediate refetch when the tab returns to the foreground or the network comes back. The top-bar dots reflect the actual feed state: a dot goes dark when its feed is down and the block-height readout gains a `≈` to mark it as an estimate, both recovering as soon as the feed is back;
- **Snap only when near**: the crosshair snaps to a candle (triggering tags, echoes and the top-bar readout) only within 20 px of the price line or the index line; empty space behaves like no hover;
- **Hover readout**: the cursor point gets a "price / date" tag (same as the prior-cycle echoes); in candle mode the top-left BTC/USD readout expands to open/high/low/close;
- **Top bar follows the crosshair**: while hovering, the top-bar BTC price (with change vs. the previous candle), block height, Wave Index and the color-scale pointer all show the hovered candle's values and the live dots hide; moving away restores the live values;
- **Prior-cycle echoes**: while hovering, the same point in every earlier cycle (height − n × 210,000) lights up — a dotted vertical line across both panes, dots on the price and index lines, a "price / date" tag beside each dot, and a dashed line linking every echo to the cursor point (on a log scale its slope is the cycle-over-cycle gain). Works over the projected future too;
- **Snapshot**: the camera button in the top bar renders what you currently see (zoom, theme, language, chart style) into a 2× PNG — a header with the site name, UTC time and the price / block height / Wave Index readouts, the chart with its color scale and block axis, and a footer with the URL and handle; the preview dialog copies it to the clipboard or saves it as a file;
- **Design tokens**: colors, type, radii and control shapes follow Vercel's [Geist design system](https://vercel.com/geist) — a monochrome interface where color is reserved for data; fonts are Geist Sans / Geist Mono (SIL OFL, self-hosted under `vendor/geist/`, no third-party requests), in both dark and light schemes;
- Skeleton screen while loading (chart placeholder + top-bar placeholder bars; block height and the index light up before the price history arrives), full-history auto-fit on first load, persisted preferences (theme / language / scale / style / bucket / marks), Chinese & English UI, dark & light themes, built-in methodology dialog (the "?" button).

## Data & Accuracy

- **No price snapshot**: on load the page fetches the full BTC/USD daily history since 2013 from Bitstamp (about 6 parallel page requests, one round trip), falls back to Coinbase, and on total failure shows an in-place error with a retry button; a skeleton screen covers the chart meanwhile.
- `data/btc-heights.json` — height ↔ date anchors: **one real block-header timestamp every 144 blocks** (6,600+ anchors from genesis), interpolated halving dates match the real ones exactly; this is a lookup table rather than a data snapshot: historical block times never change, and fetching them live would take thousands of requests, so the table ships with the repo. At runtime the page fills the gap between the table's end and the chain tip itself (one real block-header timestamp every 144 blocks, cached in the browser) and adds a live tip anchor, so a stale table never loses accuracy, it only costs a few extra requests on a first visit. Refresh: `node scripts/fetch-heights.mjs` (incremental by default; `FULL=1` refetches everything). The GitHub Actions workflow [`.github/workflows/refresh-data.yml`](.github/workflows/refresh-data.yml) refreshes it incrementally every Monday purely to spare visitors those requests; disabling it does not affect correctness.
- Future dates are extrapolated from the average block rate and always marked `≈` — the only true coordinate is block height. While the chain-height feed is down, the top-bar block height carries the same `≈`.

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

Opening index.html via `file://` won't work (local data files can't be fetched).

## Checks

Every PR runs [`.github/workflows/check.yml`](.github/workflows/check.yml): it verifies the index calculation and opens the page in a real browser to confirm there are no script errors. Market and chain data are fixed mocks; no exchange is contacted. To run locally (Node.js 22 and Chrome required):

```bash
npm install --no-save --no-package-lock playwright-core@1.66.1
node --test --test-force-exit tests/*.test.mjs
```

## Deploy

Static, no build. GitHub Pages: Settings → Pages → `main` branch, root (`.nojekyll` included).

## Configuration

Everything lives in [js/config.js](js/config.js): cycle constants (`HALVING_INTERVAL`, `WAVE_BULL_HALF`), bucket sizes (`BLOCK_BUCKETS`), pivot search windows (`PIVOT_WINDOWS` — tops/bottoms are computed from actual prices, never hardcoded), the wave spectrum (`WAVE_COLOR_STOPS`) and both theme palettes (`THEMES`).

## Tech

[TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) v5.2.0 (vendored, Apache-2.0); all in-chart annotations are canvas-rendered series primitives. UI follows the [simple-table-design-system](https://github.com/wolfyxbt/simple-table-design-system) data-terminal language: system font stacks, monospace numerals, color = meaning only. No framework, no dependencies, no build.

## Creator

WolfyXBT · [@wolfyxbt](https://x.com/wolfyxbt)
