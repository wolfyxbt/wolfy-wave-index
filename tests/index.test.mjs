// 指数计算检查。期望值来自 README 公布的公式与手算结果，不从 js/config.js 取常量，
// 否则常量被改错时期望值会跟着一起错。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  waveIndexAt, waveHorizonHeight, loadHeightAnchors, heightAt, timeAtHeight,
  aggregateByBlocks, extendBlocks, prependBlocks,
} from '../js/blocks.js';
import { computePivots, buildAnnotations } from '../js/pivots.js';
import { t } from '../js/i18n.js';
import { DAY, TURNS, utc, makeCandles, readAnchors } from './fixtures.mjs';

const near = (actual, expected, eps, msg) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}：得到 ${actual}，应为 ${expected}`);

// blocks.js 通过 fetch 读锚点表：这里换成直接返回给定的表
async function useAnchors(table) {
  globalThis.fetch = async () => ({ ok: true, json: async () => structuredClone(table) });
  await loadHeightAnchors();
}

test('狼波指数：关键高度的手算值', () => {
  const cases = [
    [0, 0.5], [210000, 0.5], [420000, 0.5], [630000, 0.5], [840000, 0.5], // 减半 = 牛市正中
    [761250, 0],      // 840,000 − 78,750：熊底
    [800625, 0.25],   // 牛市走完 1/4
    [879375, 0.75],   // 牛市走完 3/4
    [918750, 1],      // 840,000 + 78,750：牛顶
    [931875, 0.75],   // 熊市走完 1/4
    [945000, 0.5],    // 熊市走完一半
    [971250, 0],      // 1,050,000 − 78,750：下一个熊底
    [1050000, 0.5],
  ];
  for (const [h, expected] of cases) near(waveIndexAt(h), expected, 1e-9, `高度 ${h}`);
});

test('狼波指数：六个周期内与 README 公式逐点一致', () => {
  for (let h = 0; h <= 6 * 210000; h += 37) {
    const s = (h + 78750) % 210000;
    const expected = s < 157500 ? s / 157500 : 1 - (s - 157500) / 52500;
    near(waveIndexAt(h), expected, 1e-9, `高度 ${h}`);
  }
});

test('未来视界落在第 4 个理论熊底', () => {
  assert.equal(waveHorizonHeight(930450), 1601250);
  assert.equal(waveHorizonHeight(971249), 1601250);
  assert.equal(waveHorizonHeight(971250), 1811250); // 跨过熊底才后移一个周期
});

test('高度 ↔ 日期：四次减半与真实日期一致', async () => {
  await useAnchors(readAnchors());
  const halvings = [
    [210000, '2012-11-28'], [420000, '2016-07-09'], [630000, '2020-05-11'], [840000, '2024-04-20'],
  ];
  for (const [h, date] of halvings) {
    const ts = timeAtHeight(h);
    assert.equal(new Date(ts * 1000).toISOString().slice(0, 10), date, `高度 ${h}`);
    near(heightAt(ts), h, 1, `${date} 换算回高度`);
  }
});

test('日线按区块分桶：开高低收与空桶占位', async () => {
  // 每天恰好 144 块的理想链：第 n 天结束时高度 = (n + 1) × 144
  await useAnchors({ anchors: Array.from({ length: 60 }, (_, i) => [i * DAY, i * 144]) });
  const day = (n, open, high, low, close) => ({ time: n * DAY, open, high, low, close });
  const bars = aggregateByBlocks([
    day(6, 10, 15, 9, 12), day(7, 12, 20, 11, 18), day(8, 18, 19, 5, 7),
    day(27, 30, 33, 29, 31),
  ], 1008);
  assert.deepEqual(bars, [
    { time: 1008, open: 10, high: 20, low: 5, close: 7 },
    { time: 2016 }, { time: 3024 },
    { time: 4032, open: 30, high: 33, low: 29, close: 31 },
  ]);
  assert.deepEqual(prependBlocks(bars.slice(0, 1), 1008).map((b) => b.time), [0, 1008]);
  assert.deepEqual(extendBlocks(bars.slice(0, 1), 3024, 1008).map((b) => b.time), [1008, 2016, 3024]);
});

test('顶底识别与牛熊区间、减半线位置', async () => {
  await useAnchors(readAnchors());
  const pivots = computePivots(makeCandles(utc('2026-01-01')));
  assert.deepEqual(
    pivots.map((p) => [p.type, p.time]),
    TURNS.filter((p) => p.type).map((p) => [p.type, utc(p.date)]),
  );

  const { bandPrims, phaseHalvingPrims } = buildAnnotations(pivots, 930450, 1601250);
  assert.deepEqual(
    phaseHalvingPrims.map((p) => p._time),
    [210000, 420000, 630000, 840000, 1050000, 1260000, 1470000],
  );
  assert.deepEqual(bandPrims.slice(0, 5).map((p) => [p._label, p._from, p._to]), [
    [t('bull'), 0, 78750],
    [t('bear'), 78750, 131250],
    [t('bull'), 131250, 288750],
    [t('bear'), 288750, 341250],
    [t('bull'), 341250, 498750],
  ]);
});
