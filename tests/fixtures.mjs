// 固定的模拟行情：只用于检查，不访问任何交易所接口。
// 价格在下列顶底之间按对数线性变化，因此每个窗口的最高/最低点都是已知的。
import { readFileSync } from 'node:fs';

export const DAY = 86400;
export const utc = (s) => Date.parse(s.includes('T') ? s : `${s}T00:00:00Z`) / 1000;

export const TURNS = [
  { date: '2013-01-01', price: 13 },
  { date: '2013-11-30', price: 1160, type: 'top' },
  { date: '2015-01-14', price: 170, type: 'bottom' },
  { date: '2017-12-17', price: 19600, type: 'top' },
  { date: '2018-12-15', price: 3200, type: 'bottom' },
  { date: '2021-11-10', price: 69000, type: 'top' },
  { date: '2022-11-21', price: 15500, type: 'bottom' },
  { date: '2025-10-06', price: 126000, type: 'top' },
  { date: '2026-06-01', price: 60000 },
];

function priceAt(ts) {
  const i = Math.max(1, TURNS.findIndex((p) => utc(p.date) >= ts));
  const [a, b] = [TURNS[i - 1], TURNS[i]];
  const f = (ts - utc(a.date)) / (utc(b.date) - utc(a.date));
  return a.price * (b.price / a.price) ** f;
}

// 从 2013-01-01 到 until（含当天）的日线
export function makeCandles(until) {
  const out = [];
  for (let time = utc(TURNS[0].date); time <= until; time += DAY) {
    const p = priceAt(time);
    out.push({ time, open: p * 0.995, high: p * 1.01, low: p * 0.99, close: p });
  }
  return out;
}

// 仓库自带的高度 ↔ 时间表
export const readAnchors = () =>
  JSON.parse(readFileSync(new URL('../data/btc-heights.json', import.meta.url), 'utf8'));
