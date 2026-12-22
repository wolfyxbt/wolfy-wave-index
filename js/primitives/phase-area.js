// 牛熊「夹心」填充：画上缘贴价格线、下缘贴狼波指数线之间的区域。
// mode 'price'（主图）：有价格的范围从收盘连线向下填充到面板底边，
//   线上方不画；未来推演区没有上缘，直接满高到顶——价格实时右进，
//   折线逐步「吃掉」满高色块；首根 K 线之前的过去不着色；
// mode 'wave'（副图）：从面板顶边向下填充到狼波指数线（未来虚线段
//   同一函数），线下方不画。
// 两个面板上下紧贴，两块填充拼接成视觉上连续的夹心区域；
// 副图隐藏时其填充随标注一并卸载，主图仍填充到底边（自然退化）。
// 牛市/熊市类型画成主图底边的一条分段色带（周期时间轴）。
import { Primitive, seriesData, timeToLogical } from './base.js';
import { COLORS, FONT } from '../config.js';

const RIBBON_H = 22;   // 阶段色带高度
const RIBBON_PAD = 10; // 文字与色段左右边缘的留白
import { waveIndexAt } from '../blocks.js';

// 真实价格覆盖的下标范围 [首根, 末根真实 bar]，按数据数组身份缓存
let _cacheFor = null;
let _cacheRange = null;
function realRange(data) {
  if (data === _cacheFor) return _cacheRange;
  _cacheFor = data;
  _cacheRange = null;
  const first = data.findIndex((b) => b.open !== undefined);
  if (first >= 0) {
    let last = data.length - 1;
    while (data[last].open === undefined) last--;
    _cacheRange = { first, last };
  }
  return _cacheRange;
}

export class PhaseArea extends Primitive {
  constructor({ from, to, fill, mode, label, labelColor }) {
    super('bottom');
    this._from = from;
    this._to = to;
    this._fill = fill;
    this._mode = mode; // 'price' | 'wave'
    this._label = label;
    this._labelColor = labelColor;
    if (label) {
      // 色带与填充同层（'bottom'）：价格折线永远在色带之上，不被遮挡
      this._views.push(this._makeView('bottom', (ctx, media) => this._drawLabel(ctx, media)));
    }
  }

  // 区间的屏幕边界。左端裁到首根真实 K 线（更早的过去不着色），
  // 右端不裁（未来推演区满高着色）；不可见时返回 null
  _bounds(media) {
    const data = seriesData();
    const rr = data.length ? realRange(data) : null;
    if (!rr) return null;
    const from = Math.max(this._from, data[rr.first].time);
    if (this._to <= from) return null;
    const x1 = this.timeToX(from);
    const x2 = this.timeToX(this._to);
    if (x1 === null || x2 === null || x2 < 0 || x1 > media.width) return null;
    return { data, rr, from, x1, x2 };
  }

  _draw(ctx, media) {
    const b0 = this._bounds(media);
    if (!b0) return;
    const { data, rr, x1, x2 } = b0;
    const from0 = b0.from;
    ctx.save();
    ctx.beginPath();
    // 区间边界不与 K 线桶对齐（78,750 不是桶宽的整数倍）：内容按整根
    // K 线取点，再用矩形裁剪在精确边界处切齐
    const cl = Math.max(x1, 0);
    // 主图底边的色带行由 _drawLabel 用同一底色铺满，填充不进入，避免叠色
    const clipH = this._label ? media.height - RIBBON_H : media.height;
    ctx.rect(cl, 0, Math.min(x2, media.width) - cl, clipH);
    ctx.clip();
    ctx.fillStyle = this._fill;
    if (this._mode === 'wave') {
      // 下缘 = 指数线（未来虚线段是同一纯函数），区间内严格线性，
      // 只需两个端点
      const y1 = this.priceToY(waveIndexAt(from0));
      const y2 = this.priceToY(waveIndexAt(this._to));
      if (y1 === null || y2 === null) { ctx.restore(); return; }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2, 0);
      ctx.lineTo(x1, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      const pEnd = data[rr.last].time;
      // 未来推演子段：没有价格上缘，满高填充
      if (this._to > pEnd) {
        const xs = this.timeToX(Math.max(from0, pEnd));
        if (xs !== null) ctx.fillRect(xs, 0, x2 - xs, media.height);
      }
      // 有价格子段：沿真实收盘连线取上缘（bars 的下标即逻辑坐标，
      // 直接查像素）；深度放大时按可见范围截断，不为屏外区段落笔
      const from = from0;
      const to = Math.min(this._to, pEnd);
      if (to <= from) { ctx.restore(); return; }
      const ts = this._chart.timeScale();
      const vr = ts.getVisibleLogicalRange();
      if (!vr) { ctx.restore(); return; }
      const iA = Math.max(rr.first, Math.floor(Math.max(timeToLogical(from), vr.from)) - 1);
      const iB = Math.min(rr.last, Math.ceil(Math.min(timeToLogical(to), vr.to)) + 1);
      ctx.beginPath();
      let firstX = null;
      let lastX = null;
      for (let i = iA; i <= iB; i++) {
        const b = data[i];
        if (b.open === undefined) continue; // 桶内无成交的占位桶：连线跨过
        const x = ts.logicalToCoordinate(i);
        const y = this.priceToY(b.close);
        if (x === null || y === null) continue;
        if (firstX === null) { ctx.moveTo(x, y); firstX = x; } else ctx.lineTo(x, y);
        lastX = x;
      }
      if (firstX === null) { ctx.restore(); return; }
      ctx.lineTo(lastX, media.height);
      ctx.lineTo(firstX, media.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 阶段色带：贴主图底边（与指数窗格的交界）画一段与本区间等宽的色条，
  // 段内靠左写「牛市 / 熊市」，无边框。区间左端滚出屏幕时文字贴住屏幕
  // 左缘跟着走，右端逼近时随色段一起退出；色段放不下文字时只留色条。
  // 色条就是区间底色本身（与上方填充同色、不另加高亮），相邻色段首尾相接不留缝
  _drawLabel(ctx, media) {
    const b0 = this._bounds(media);
    if (!b0) return;
    const lx1 = Math.max(b0.x1, 0);
    const lx2 = Math.min(b0.x2, media.width);
    if (lx2 - lx1 < 2) return;
    const top = media.height - RIBBON_H;
    ctx.save();
    ctx.fillStyle = this._fill;
    ctx.fillRect(Math.round(lx1), top, Math.round(lx2) - Math.round(lx1), RIBBON_H);
    ctx.font = `600 14px ${FONT}`;
    const tw = ctx.measureText(this._label).width;
    if (lx2 - lx1 >= tw + RIBBON_PAD * 2) {
      const tx = Math.min(lx1 + RIBBON_PAD, lx2 - RIBBON_PAD - tw);
      ctx.fillStyle = this._labelColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(this._label, tx, top + RIBBON_H / 2 + 0.5);
    }
    ctx.restore();
  }
}
