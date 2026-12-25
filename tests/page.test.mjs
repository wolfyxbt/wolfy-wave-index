// 页面检查：用真实浏览器打开网站，全部外部接口换成固定的模拟数据，
// 确认图表画出、读数正确、主要按钮可用，且全程没有脚本报错或资源缺失。
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { utc, makeCandles } from './fixtures.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORIGIN = 'http://localhost'; // 请求全部被拦截，不需要真的起服务器

let browser;
before(async () => {
  // 默认用系统自带的 Chrome（GitHub 的运行环境已预装）；也可用 CHROME_PATH 指定
  const executablePath = process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
});
after(() => browser?.close());

// 在固定的时间与链上高度下打开页面并执行 body；其间出现任何异常都算失败
async function checkSite({ now, tip, price }, body) {
  const nowSec = utc(now);
  const candles = makeCandles(nowSec);
  const problems = [];
  // 两条实时推送的模拟服务端，连上后可用
  const sockets = {
    'mempool.space': Promise.withResolvers(),
    'ws.bitstamp.net': Promise.withResolvers(),
  };
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(nowSec * 1000);

  page.on('pageerror', (e) => problems.push(`脚本异常：${e.stack ?? e}`));
  page.on('console', (msg) => {
    // 站点代码会把降级处理的故障记成 warning（如水印失败、行情换源），同样算问题；
    // 浏览器自身的提示（来源不是 js/ 下的文件）不算
    const fromSite = msg.location().url.startsWith(`${ORIGIN}/js/`);
    if (msg.type() === 'error' || (msg.type() === 'warning' && fromSite)) {
      problems.push(`控制台 ${msg.type()}：${msg.text()}`);
    }
  });

  const external = {
    'www.googletagmanager.com': (route) => route.fulfill({ contentType: 'text/javascript', body: '' }),
    'mempool.space': (route, url) => (url.pathname === '/api/blocks/tip/height'
      ? route.fulfill({ body: String(tip) }) : null),
    'www.bitstamp.net': (route, url) => {
      if (url.pathname === '/api/v2/ticker/btcusd/') return route.fulfill({ json: { last: String(price) } });
      if (url.pathname !== '/api/v2/ohlc/btcusd/') return null;
      const start = Number(url.searchParams.get('start'));
      const ohlc = candles.filter((c) => c.time >= start)
        .slice(0, Number(url.searchParams.get('limit')))
        .map((c) => ({
          timestamp: String(c.time), open: String(c.open), high: String(c.high),
          low: String(c.low), close: String(c.close),
        }));
      return route.fulfill({ json: { data: { ohlc } } });
    },
  };
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) {
      const path = ROOT + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname).slice(1);
      if (existsSync(path)) return route.fulfill({ path });
      problems.push(`缺少文件：${url.pathname}`);
      return route.fulfill({ status: 404 });
    }
    const handled = external[url.hostname]?.(route, url);
    if (handled) return handled;
    problems.push(`未模拟的外部请求：${url.href}`);
    return route.abort();
  });
  await context.routeWebSocket(/.*/, (ws) => {
    const socket = sockets[new URL(ws.url()).hostname];
    if (socket) socket.resolve(ws);
    else problems.push(`未模拟的实时连接：${ws.url()}`);
  });

  const push = async (host, msg) => (await sockets[host].promise).send(JSON.stringify(msg));
  try {
    await page.goto(`${ORIGIN}/`);
    await page.locator('#skeleton').waitFor({ state: 'hidden' });
    await body({ page, push });
  } catch (e) {
    // 脚本报错往往表现为「等待超时」：把收集到的真正原因一并列出
    if (problems.length) e.message += `\n页面报告的问题：\n${problems.join('\n')}`;
    throw e;
  } finally {
    await context.close();
  }
  assert.deepEqual(problems, []);
}

// 等某个读数变成期望值；超时则报出实际值
async function expectText(page, selector, expected) {
  await page.waitForFunction(
    ([s, e]) => document.querySelector(s)?.textContent === e, [selector, expected], { timeout: 5000 },
  ).catch(() => {});
  assert.equal(await page.locator(selector).textContent(), expected, selector);
}

// 主图里真的画出了行情线：统计画布上高饱和度的彩色像素
const colouredPixels = (page) => page.evaluate(() => {
  let n = 0;
  for (const cv of document.querySelectorAll('#chart canvas')) {
    if (!cv.width || !cv.height) continue;
    const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (data[i + 3] > 200 && Math.max(r, g, b) - Math.min(r, g, b) > 100) n++;
    }
  }
  return n;
});

test('熊市行情：读数、图表、实时推送与各个按钮', { timeout: 60000 }, () => checkSite({
  now: '2026-01-01T12:00:00Z', tip: 930450, price: 88000.5,
}, async ({ page, push }) => {
  await expectText(page, '#stat-height', '930,450');
  await expectText(page, '#stat-wave', '0.777'); // 1 − (930,450 − 918,750) / 52,500
  await expectText(page, '#ws-dir', '▼');
  await expectText(page, '#stat-price', '$88,000.50');
  assert.ok(await colouredPixels(page) > 1000, '图表是空白的');

  // 实时推送：新区块与新成交价
  await push('mempool.space', { block: { height: 931875 } });
  await expectText(page, '#stat-height', '931,875');
  await expectText(page, '#stat-wave', '0.750');
  await push('ws.bitstamp.net', { event: 'trade', data: { price: 91234.56 } });
  await expectText(page, '#stat-price', '$91,234.56');

  // 把每个控件都用一遍，脚本出错会让检查失败
  for (const selector of [
    '[data-tf=week]', '[data-tf=month]', '[data-tf=day]',
    '[data-style=candles]', '[data-style=line]', '[data-style=wave]',
    '[data-scale=linear]', '[data-scale=log]',
    '#halving-toggle', '#halving-toggle', '#bands-toggle', '#bands-toggle',
    '#phase-toggle', '#phase-toggle', '#theme-toggle', '#lang-toggle',
    '#about-toggle', '#about-close',
  ]) await page.locator(selector).click();
  await page.locator('#about-overlay').waitFor({ state: 'hidden' });
  await expectText(page, '#brand-name', '狼波周期指数');

  // 十字线扫过整张图：靠近曲线时顶栏切换为所指位置的读数
  const box = await page.locator('#chart').boundingBox();
  let hovered = false;
  for (let y = box.y + 20; y < box.y + box.height - 20 && !hovered; y += 15) {
    await page.mouse.move(box.x + box.width / 2, y);
    hovered = await page.locator('.stats.is-scrub').count() > 0;
  }
  assert.ok(hovered, '十字线没有吸附到曲线');

  await page.locator('#shot-toggle').click();
  await page.waitForFunction(() => document.getElementById('shot-img').naturalWidth > 0);
  await page.locator('#shot-close').click();
}));

test('减半当天：指数为 0.500 且方向为牛市', { timeout: 60000 }, () => checkSite({
  now: '2024-04-20T00:30:00Z', tip: 840000, price: 64000,
}, async ({ page }) => {
  await expectText(page, '#stat-height', '840,000');
  await expectText(page, '#stat-wave', '0.500');
  await expectText(page, '#ws-dir', '▲');
}));
