// 往期同位回声：十字线悬停在某个周期位置时，在之前每一轮周期的同一位置
//（高度 − n × 210,000）同步给出视觉提示——贯穿面板的竖直点线 + 落在
// 数据线上的实心点；主图再用一条虚线折线把各轮同位点与光标点按时间
// 串成一组（对数坐标下斜率即逐轮涨幅），并在每个点旁挂「价格 / 日期」标签；
// 光标所在点本身也挂同款点与标签，与各轮同位点一视同仁。
// 标签优先贴在点的正上/正下方；该处被价格线占住时，沿本轮的竖直点线
// 挪到这段价格线之外的空白处——点线本身就是引线，不另画连接。
// 主图与副图各挂一个实例，由 main.js 在十字线回调里喂同一组标记。
// 全部画在 'top' 层：该层与十字线同在顶层画布，随光标移动重绘，
// 不触发整图重绘（悬停是高频事件）。
import { Primitive, drawTag, measureTag, seriesData } from './base.js';
import { COLORS } from '../config.js';

const DOT_R = 5;
const TAG_GAP = 12; // 标签与点之间的留白
const EDGE = 5;     // 标签与面板边缘的最小距离
const CLEAR = 4;    // 标签与价格线之间至少空出的像素
const FAR_GAP = 8;  // 挪到价格线外侧时与线的留白

export class CycleEcho extends Primitive {
  // mode 'price'：点落在价格线上（mark.price），画连线并挂标签；
  // mode 'wave'：点落在狼波指数线上（mark.wave）
  constructor({ mode }) {
    super('top');
    this._mode = mode;
    this._marks = [];
    this._origin = null;
  }

  // marks: [{ time, price, wave, color, label }]（近 → 远）
  //   time  = 该轮周期同位 K 线桶的起始高度
  //   price = 该桶收盘价（无行情的更早历史为 null：只画竖线）
  //   wave  = 该处狼波指数；color = 点的颜色；label = [价格, 日期]
  // origin: 光标所在点 { time, price, color, label }（无行情处为 null），
  //   作为连线终点，并与往期同位点画同款点与标签（仅主图）
  setMarks(marks, origin = null) {
    this._marks = marks;
    this._origin = origin;
  }

  _draw(ctx, media) {
    const inX = (x) => x !== null && x >= -8 && x <= media.width + 8;
    const inY = (y) => y !== null && y >= -8 && y <= media.height + 8;
    const valueOf = (m) => (this._mode === 'wave' ? m.wave : m.price);

    // 竖直点线：比十字线更疏，一眼区分「本体」与「回声」
    ctx.save();
    ctx.strokeStyle = COLORS.crosshairLine;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    for (const m of this._marks) {
      const x = this.timeToX(m.time);
      if (!inX(x)) continue;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, media.height);
      ctx.stroke();
    }
    ctx.restore();

    // 各点的屏幕坐标（远 → 近）；端点可在屏幕外，连线照样画到视口边缘
    const pts = [];
    for (const m of [...this._marks].reverse()) {
      const v = valueOf(m);
      if (v == null) continue;
      const x = this.timeToX(m.time);
      const y = this.priceToY(v);
      if (x === null || y === null) continue;
      pts.push({ x, y, m });
    }

    if (this._mode === 'price') {
      const o = this._origin;
      if (o?.price != null) {
        const x = this.timeToX(o.time);
        const y = this.priceToY(o.price);
        if (x !== null && y !== null) pts.push({ x, y, m: o });
      }
      if (pts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = COLORS.echoLabel;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        ctx.restore();
      }
    }

    // 实心点 + 底色描边：与十字线落点同款，不会融进同色的线里
    for (const { x, y, m } of pts) {
      if (!inX(x) || !inY(y)) continue;
      ctx.beginPath();
      ctx.arc(x, y, DOT_R, 0, Math.PI * 2);
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.chartBg;
      ctx.stroke();
    }

    if (this._mode !== 'price') return;
    // 标签最后画，盖在连线之上
    for (const { x, y, m } of pts) {
      if (!m.label || !inX(x) || !inY(y)) continue;
      const top = this._placeTag(ctx, x, y, m.label, media);
      drawTag(ctx, x, top, m.label, {
        bg: COLORS.tagBg,
        color: COLORS.echoLabel,
        anchor: 'tc',
        maxX: media.width,
      });
    }
  }

  // 价格线在屏幕区间 [x0, x1] 内逐段占据的竖直范围 [[yTop, yBottom], …]：
  // K 线取每根的最高/最低，折线取相邻两根收盘价的连线端点
  _lineSpans(x0, x1) {
    const ts = this._chart.timeScale();
    const l0 = ts.coordinateToLogical(x0);
    const l1 = ts.coordinateToLogical(x1);
    if (l0 === null || l1 === null) return [];
    const data = seriesData();
    const candles = this._series.seriesType() === 'Candlestick';
    const spans = [];
    let prevY = null;
    const to = Math.min(data.length - 1, Math.ceil(l1) + 1);
    for (let i = Math.max(0, Math.floor(l0) - 1); i <= to; i++) {
      const d = data[i];
      if (d?.close === undefined) { prevY = null; continue; }
      if (candles) {
        const a = this.priceToY(d.high);
        const b = this.priceToY(d.low);
        if (a !== null && b !== null) spans.push([Math.min(a, b), Math.max(a, b)]);
        continue;
      }
      const y = this.priceToY(d.close);
      if (y === null) { prevY = null; continue; }
      spans.push(prevY === null ? [y, y] : [Math.min(y, prevY), Math.max(y, prevY)]);
      prevY = y;
    }
    return spans;
  }

  // 标签顶边的 y：依次尝试点的正上方、正下方；都压到价格线时，改放到
  // 标签宽度范围内这段价格线的整体上方或下方（取离点近的那个）
  _placeTag(ctx, x, y, label, media) {
    const { w, h } = measureTag(ctx, label);
    const bx = Math.max(EDGE, Math.min(media.width - w - EDGE, x - w / 2)); // 与 drawTag 的钳制一致
    const spans = this._lineSpans(bx - CLEAR, bx + w + CLEAR);
    const fits = (top) => top >= EDGE && top + h <= media.height - EDGE;
    const clear = (top) => !spans.some(([a, b]) => b >= top - CLEAR && a <= top + h + CLEAR);
    const near = [y - DOT_R - TAG_GAP - h, y + DOT_R + TAG_GAP];
    const nearOk = near.find((top) => fits(top) && clear(top));
    if (nearOk !== undefined) return nearOk;
    let lo = y;
    let hi = y;
    for (const [a, b] of spans) {
      lo = Math.min(lo, a);
      hi = Math.max(hi, b);
    }
    const far = [lo - FAR_GAP - h, hi + FAR_GAP]
      .filter(fits)
      .sort((p, q) => Math.abs(p + h / 2 - y) - Math.abs(q + h / 2 - y));
    if (far.length) return far[0];
    return near.find(fits) ?? near[1];
  }
}
