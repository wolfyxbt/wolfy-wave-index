// MVRV Z < 0 低估区间（市值低于已实现市值 = 全网平均持仓浮亏）。
// mode 'full'（MVRV 副图）：区间内满高半透明填充，画在牛熊底色之上、
//   折线之下；区间够宽时在顶部画「低估」标签；
// mode 'strip'（狼波指数副图）：贴面板底边的细色条，正好落在狼波
//   指数归零处的下方，直接对照「理论熊底」与「实际低估」是否重合。
import { Primitive, drawTag } from './base.js';
import { COLORS } from '../config.js';

const STRIP_H = 5;

export class ZoneSpan extends Primitive {
  constructor({ from, to, mode, label }) {
    super('bottom');
    this._from = from;
    this._to = to;
    this._mode = mode; // 'full' | 'strip'
    this._label = label;
    if (label) this._views.push(this._makeView('bottom', (ctx, media) => this._drawLabel(ctx, media)));
  }

  _xs(media) {
    const x1 = this.timeToX(this._from);
    const x2 = this.timeToX(this._to);
    if (x1 === null || x2 === null || x2 < 0 || x1 > media.width) return null;
    // 极窄区间（缩小视图下不足 1px）也保留 1px，不让短暂的低估凭空消失
    return [x1, Math.max(x2, x1 + 1)];
  }

  _draw(ctx, media) {
    const xs = this._xs(media);
    if (!xs) return;
    const [x1, x2] = xs;
    if (this._mode === 'strip') {
      ctx.fillStyle = COLORS.mvrvUnderStrip;
      ctx.fillRect(x1, media.height - STRIP_H, x2 - x1, STRIP_H);
    } else {
      ctx.fillStyle = COLORS.mvrvUnderFill;
      ctx.fillRect(x1, 0, x2 - x1, media.height);
    }
  }

  // 标签居中于区间可见部分的顶部；可见宽度不够放下标签时不画
  _drawLabel(ctx, media) {
    const xs = this._xs(media);
    if (!xs) return;
    const lx1 = Math.max(xs[0], 0);
    const lx2 = Math.min(xs[1], media.width);
    if (lx2 - lx1 < 56) return;
    // y = 40：让开面板左上角的标题行
    drawTag(ctx, (lx1 + lx2) / 2, 40, this._label, {
      bg: COLORS.tagBg,
      color: COLORS.mvrvUnderLabel,
      anchor: 'tc',
    });
  }
}

// 区间合并阈值：Z 在 0 附近反复穿越时，间隔 ≤ 30 天（4,320 块）的相邻
// 低估段合并成一段——否则一轮熊底会被切成几十根细条，看不出整体区间。
// 合并只影响底色，十字线/悬停卡读到的仍是每一桶的真实 Z
const MERGE_GAP_BLOCKS = 4320;

// 分桶后的 MVRV 序列 → Z < 0 的区间 [{ from, to }]（高度）。
// 区间右端 = 最后一个负值桶的下一桶起点（覆盖整根桶宽）
export function underZones(points, bucket) {
  const zones = [];
  for (const p of points) {
    if (p.value >= 0) continue;
    const cur = zones.at(-1);
    if (cur && p.time - cur.to <= MERGE_GAP_BLOCKS) cur.to = p.time + bucket;
    else zones.push({ from: p.time, to: p.time + bucket });
  }
  return zones;
}
