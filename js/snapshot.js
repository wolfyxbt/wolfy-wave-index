// 分享截图：把当前看到的图表区（图表 + 左上读数 + 右侧色标 + 底部区块轴）
// 原样合成进一张带页眉（品牌、日期、三项读数）与页脚（网址、署名）的 PNG。
// 图表本体用 lightweight-charts 的 takeScreenshot()；叠在图表上的 DOM
// 元素（读数、色标、刻度轴）按各自的计算样式逐个画到画布上。
import { FONT, FONT_MONO, WAVE_COLOR_STOPS } from './config.js';
import { t } from './i18n.js';

const SCALE = 2;        // 输出倍率：高分屏与社交平台压缩后依然清晰
const PAD = 50;         // 画布外边距
const SITE = 'wolfyxbt.github.io/wolfy-wave-index';
const HANDLE = '@wolfyxbt';

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isClear = (c) => !c || c === 'transparent' || /^rgba\(.*,\s*0\)$/.test(c);
const px = (v) => parseFloat(v) || 0;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

// 色标渐变条：与页面同一份色谱（下 = 0 熊底蓝，上 = 1 牛顶红）
function paintWaveBar(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(0, y + h, 0, y);
  for (const [p, c] of WAVE_COLOR_STOPS) g.addColorStop(p, `rgb(${c[0]}, ${c[1]}, ${c[2]})`);
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, w / 2);
  ctx.fill();
}

// 把一棵 DOM 子树按计算样式画到画布上（只覆盖本页用到的样式：
// 背景色、圆角、实线/虚线边框、文字）。(ox, oy) = 画布原点对应的视口坐标
function paintDom(ctx, root, ox, oy) {
  const walk = (el) => {
    if (el.hidden) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
    const r = el.getBoundingClientRect();
    const x = r.left - ox;
    const y = r.top - oy;
    const rad = px(cs.borderTopLeftRadius);

    if (el.id === 'ws-bar') {
      paintWaveBar(ctx, x, y, r.width, r.height);
    } else {
      // 数值牌指向色条的小尖角（::before 画不进 DOM 遍历，单独补）
      if (el.classList.contains('ws-pill')) {
        ctx.save();
        ctx.translate(x, y + r.height / 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = cs.backgroundColor;
        ctx.strokeStyle = cs.borderTopColor;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();
      }
      // 指针的描边光晕（box-shadow 0 0 0 1.5px var(--bg)）
      if (el.classList.contains('ws-needle')) {
        ctx.fillStyle = cssVar('--bg');
        roundRect(ctx, x - 1.5, y - 1.5, r.width + 3, r.height + 3, rad + 1.5);
        ctx.fill();
      }
      if (!isClear(cs.backgroundColor) && r.width && r.height) {
        ctx.fillStyle = cs.backgroundColor;
        roundRect(ctx, x, y, r.width, r.height, rad);
        ctx.fill();
      }
    }

    // 边框：四边同为实线时按圆角描边；否则逐边画（分隔线、虚线引导线）
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((s) => ({
      s, w: px(cs[`border${s}Width`]), style: cs[`border${s}Style`], color: cs[`border${s}Color`],
    })).filter((b) => b.w > 0 && b.style !== 'none' && !isClear(b.color));
    if (sides.length === 4 && sides.every((b) => b.style === 'solid')) {
      ctx.strokeStyle = sides[0].color;
      ctx.lineWidth = sides[0].w;
      roundRect(ctx, x + 0.5, y + 0.5, r.width - 1, r.height - 1, rad);
      ctx.stroke();
    } else {
      for (const b of sides) {
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.w;
        if (b.style === 'dashed') ctx.setLineDash([3, 3]);
        ctx.beginPath();
        if (b.s === 'Top') { ctx.moveTo(x, y + 0.5); ctx.lineTo(x + r.width, y + 0.5); }
        if (b.s === 'Bottom') { ctx.moveTo(x, y + r.height - 0.5); ctx.lineTo(x + r.width, y + r.height - 0.5); }
        if (b.s === 'Left') { ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5, y + r.height); }
        if (b.s === 'Right') { ctx.moveTo(x + r.width - 0.5, y); ctx.lineTo(x + r.width - 0.5, y + r.height); }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 文字：按文字节点实际排版的位置逐段画（去掉首尾空白）
    for (const n of el.childNodes) {
      if (n.nodeType !== Node.TEXT_NODE) continue;
      const raw = n.textContent;
      const start = raw.search(/\S/);
      if (start < 0) continue;
      const end = raw.trimEnd().length;
      const range = document.createRange();
      range.setStart(n, start);
      range.setEnd(n, end);
      const tr = range.getBoundingClientRect();
      let text = raw.slice(start, end);
      if (cs.textTransform === 'uppercase') text = text.toUpperCase();
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      ctx.fillStyle = cs.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, tr.left - ox, tr.top - oy + tr.height / 2);
    }

    // 子元素按 z-index 从低到高画（区块轴的轴名盖在刻度之上）
    const kids = [...el.children].map((c, i) => ({ c, i, z: parseInt(getComputedStyle(c).zIndex, 10) || 0 }));
    kids.sort((a, b) => a.z - b.z || a.i - b.i);
    for (const k of kids) walk(k.c);
  };
  const rr = root.getBoundingClientRect();
  ctx.save();
  ctx.beginPath();
  ctx.rect(rr.left - ox, rr.top - oy, rr.width, rr.height);
  ctx.clip();
  walk(root);
  ctx.restore();
}

// 页眉品牌标记：与顶栏 logo 同一个 W 折线（线色按高度取狼波色谱）
function paintLogo(ctx, x, y, size) {
  const k = size / 32;
  const g = ctx.createLinearGradient(0, y + 24 * k, 0, y + 8 * k);
  for (const [p, c] of WAVE_COLOR_STOPS) g.addColorStop(p, `rgb(${c[0]}, ${c[1]}, ${c[2]})`);
  ctx.save();
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.6 * k;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  const pts = [[4, 8], [7, 24], [16, 8], [19, 24], [28, 8]];
  pts.forEach(([px_, py], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + px_ * k, y + py * k));
  ctx.stroke();
  ctx.restore();
}

const fmtUtc = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
};

// 顶栏三项读数（取页面上正在显示的实时值，与所见一致）
function readStats() {
  const $ = (id) => document.getElementById(id);
  const text = (id) => $(id)?.textContent.trim() ?? '';
  const chg = $('stat-chg');
  const dir = $('ws-dir');
  const bull = dir?.textContent.includes('▲');
  return [
    {
      label: text('label-price'),
      value: text('stat-price'),
      extra: chg?.textContent.trim() ? {
        text: chg.textContent.trim(),
        color: chg.classList.contains('down') ? cssVar('--down') : cssVar('--up'),
      } : null,
    },
    { label: text('label-height'), value: text('stat-height') },
    {
      label: text('stat-wave-label'),
      value: text('stat-wave'),
      color: $('stat-wave')?.style.color || null,
      extra: dir?.textContent ? {
        text: `${dir.textContent} ${t(bull ? 'bull' : 'bear')}`,
        color: dir.style.color || cssVar('--sub'),
      } : null,
    },
  ];
}

// 生成截图画布。chart = lightweight-charts 实例
export async function renderSnapshot(chart) {
  await document.fonts?.ready;
  const wrap = document.querySelector('.chart-wrap');
  const axis = document.getElementById('block-axis');
  const chartEl = document.getElementById('chart');
  const wr = wrap.getBoundingClientRect();
  const ar = axis.getBoundingClientRect();
  const cr = chartEl.getBoundingClientRect();
  const regionW = wr.width;
  const regionH = ar.bottom - wr.top;

  const HEAD_H = 40;     // 品牌行
  const STATS_H = 65;    // 读数行
  const FOOT_H = 20;     // 页脚行
  const yHead = PAD;
  const yStats = yHead + HEAD_H + 30;
  const yCard = yStats + STATS_H + 35;
  const yFoot = yCard + regionH + 28;
  const W = Math.round(regionW + PAD * 2);
  const H = Math.round(yFoot + FOOT_H + PAD - 8);

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);

  const bg = cssVar('--bg');
  const text = cssVar('--text');
  const sub = cssVar('--sub');
  const faint = cssVar('--faint');
  const border = cssVar('--border');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // ── 页眉：logo + 站名（左），时间（右） ──
  paintLogo(ctx, PAD - 3, yHead + 2, 35);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = text;
  ctx.font = `600 25px ${FONT}`;
  ctx.fillText(t('brand'), PAD + 45, yHead + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = sub;
  ctx.font = `500 16px ${FONT_MONO}`;
  ctx.fillText(fmtUtc(new Date()), W - PAD, yHead + 20);

  // ── 读数行：标签（小号等宽大写）+ 数值（大号等宽） ──
  let x = PAD;
  for (const s of readStats()) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = faint;
    ctx.font = `500 14px ${FONT_MONO}`;
    ctx.fillText(s.label.toUpperCase(), x, yStats + 15);
    ctx.fillStyle = s.color || text;
    ctx.font = `600 35px ${FONT_MONO}`;
    ctx.fillText(s.value, x, yStats + 60);
    let w = ctx.measureText(s.value).width;
    if (s.extra) {
      ctx.fillStyle = s.extra.color;
      ctx.font = `600 17px ${FONT_MONO}`;
      ctx.fillText(s.extra.text, x + w + 12, yStats + 58);
      w += 12 + ctx.measureText(s.extra.text).width;
    }
    ctx.font = `500 14px ${FONT_MONO}`;
    w = Math.max(w, ctx.measureText(s.label.toUpperCase()).width);
    x += w + 60;
  }

  // ── 图表卡片：圆角裁切 + 细边框，内容与页面所见一致 ──
  ctx.save();
  ctx.translate(PAD, yCard);
  roundRect(ctx, 0, 0, regionW, regionH, 15);
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, regionW, regionH);
  const shot = chart.takeScreenshot();
  ctx.drawImage(shot, cr.left - wr.left, cr.top - wr.top, cr.width, cr.height);
  for (const id of ['legend', 'phase-legend', 'now-line', 'wave-scale', 'block-axis']) {
    const el = document.getElementById(id);
    if (el) paintDom(ctx, el, wr.left, wr.top);
  }
  ctx.restore();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  roundRect(ctx, PAD + 0.5, yCard + 0.5, regionW - 1, regionH - 1, 15);
  ctx.stroke();

  // ── 页脚：网址（左），署名（右） ──
  ctx.textBaseline = 'middle';
  ctx.font = `500 15px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = faint;
  ctx.fillText(SITE, PAD, yFoot + FOOT_H / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = sub;
  ctx.fillText(HANDLE, W - PAD, yFoot + FOOT_H / 2);

  return canvas;
}

// 文件名：wolfy-wave-index-YYYYMMDD-HHMM.png（UTC）
export function snapshotFilename(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `wolfy-wave-index-${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}.png`;
}
