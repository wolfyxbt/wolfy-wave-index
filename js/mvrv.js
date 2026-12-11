// MVRV Z-Score（参考指标，非狼波指数的输入）：浏览器现场从 Coin Metrics
// Community API 拉取（免费、免 key、CORS 开放，一次请求即全量历史）。
// 社区版不提供已实现市值 CapRealUSD，由 市值 ÷ MVRV 反推：
//   RC = CapMrktCurUSD / CapMVRVCur
//   Z  = (MC − RC) / σ(MC)
// σ 取「截至当天」的全部历史市值总体标准差（逐日扩展窗口，与 Glassnode /
// LookIntoBitcoin 的口径一致：每个历史点只用当时已知的数据，不偷看未来）。
// 数据许可 CC BY-NC 4.0：页面上须注明来源 Coin Metrics。
import { timeoutSignal } from './util.js';

const CM_URL = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics'
  + '?assets=btc&metrics=CapMrktCurUSD,CapMVRVCur&frequency=1d&page_size=10000&paging_from=start';

// 扩展窗口的预热期：样本太少时 σ 极小，最初几天的 Z 会飙到 30+ 并把副图
// 自动缩放撑爆（2010-07-19 实测 Z≈33）。积累满一年日数据后才输出
const WARMUP_DAYS = 365;

// 返回 [{ time: UTC 零点秒, z, mvrv }] 升序（逐日，偶有缺日不补）
export async function fetchMvrvZ() {
  const rows = [];
  let url = CM_URL;
  // 当前全量约 6,000 行，一页就够；仍按 next_page_url 翻页以防未来超出
  for (let page = 0; url && page < 5; page++) {
    const res = await fetch(url, { signal: timeoutSignal(20000) });
    if (!res.ok) throw new Error(`Coin Metrics HTTP ${res.status}`);
    const json = await res.json();
    rows.push(...json.data);
    url = json.next_page_url ?? null;
  }
  const out = [];
  // Welford 在线算法：逐日累计市值的均值与方差（扩展窗口）
  let n = 0;
  let mean = 0;
  let m2 = 0;
  for (const r of rows) {
    const mc = Number(r.CapMrktCurUSD);
    const mvrv = Number(r.CapMVRVCur);
    if (!Number.isFinite(mc) || !Number.isFinite(mvrv) || mc <= 0 || mvrv <= 0) continue;
    n++;
    const d = mc - mean;
    mean += d / n;
    m2 += d * (mc - mean);
    const sigma = Math.sqrt(m2 / n);
    if (n < WARMUP_DAYS || !(sigma > 0)) continue;
    const rc = mc / mvrv;
    out.push({ time: Math.floor(Date.parse(r.time) / 1000), z: (mc - rc) / sigma, mvrv });
  }
  if (!out.length) throw new Error('Coin Metrics 返回空数据');
  return out;
}
