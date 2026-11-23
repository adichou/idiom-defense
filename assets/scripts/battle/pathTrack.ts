/**
 * 路径轨道（纯 TS）—— V2.0 §4.2.1。
 * 单套 S 形路径（map-templates.json 的 S_MAIN）为唯一真源：
 *   折线 + 90° 圆角（R=90）→ 等距 12px 采样点列 → 运行时按行进距离 O(1) 取坐标与切线角。
 * 坐标系：战场区局部、y 向下（与需求文档 §4.2.1 的"下行 y 增大"口径一致）。
 * 格位坐标来自 levels[n].gridSlots（构建期烘焙），运行时绝不重新抽样（§4.2.2）。
 */
import type { PathTemplate, Vec } from '../config/types';

export interface TrackPoint extends Vec {
  /** 该点行进方向角（弧度，y-down 坐标系，可直接用于屏幕旋转） */
  angle: number;
}

/** 等距采样间距（§2.2：每 12px 一个采样点） */
export const SAMPLE_STEP = 12;

function roundCorners(points: Vec[], radius: number): Vec[] {
  const out: Vec[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const v = points[i];
    const next = points[i + 1];
    const inLen = Math.hypot(v.x - prev.x, v.y - prev.y);
    const outLen = Math.hypot(next.x - v.x, next.y - v.y);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    const din = { x: (v.x - prev.x) / inLen, y: (v.y - prev.y) / inLen };
    const dout = { x: (next.x - v.x) / outLen, y: (next.y - v.y) / outLen };
    const t1 = { x: v.x - din.x * r, y: v.y - din.y * r }; // 圆弧起点（切点）
    const t2 = { x: v.x + dout.x * r, y: v.y + dout.y * r }; // 圆弧终点（切点）
    const center = { x: t1.x + dout.x * r, y: t1.y + dout.y * r };
    const a0 = Math.atan2(t1.y - center.y, t1.x - center.x);
    const a1 = Math.atan2(t2.y - center.y, t2.x - center.x);
    // 取 ≤π 的旋转方向
    let delta = a1 - a0;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const arcLen = Math.abs(delta) * r;
    const steps = Math.max(1, Math.ceil(arcLen / 6));
    out.push(t1);
    for (let s = 1; s < steps; s++) {
      const a = a0 + (delta * s) / steps;
      out.push({ x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r });
    }
    out.push(t2);
  }
  out.push(points[points.length - 1]);
  return out;
}

/** 圆角折线 → 等距 12px 点列（附切线角） */
export function buildSampledPoints(template: PathTemplate): {
  points: TrackPoint[];
  totalLength: number;
} {
  const dense = roundCorners(template.points, template.cornerRadius);
  const total = polylineLength(dense);
  // 累积弧长表 → 等弧长取样（O(n) 单调推进）
  const cum: number[] = [0];
  for (let i = 1; i < dense.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  }
  const count = Math.max(2, Math.round(total / SAMPLE_STEP));
  const points: TrackPoint[] = [];
  let seg = 1;
  for (let i = 0; i < count; i++) {
    const target = (total * i) / (count - 1);
    while (seg < dense.length - 1 && cum[seg] < target) seg++;
    const prevCum = cum[seg - 1];
    const segLen = cum[seg] - prevCum;
    const t = segLen === 0 ? 0 : (target - prevCum) / segLen;
    const a = dense[seg - 1];
    const b = dense[seg];
    points.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    });
  }
  return { points, totalLength: total };
}

function polylineLength(points: Vec[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

/** 点到采样折线的最近距离（buildAnchors 合法性检查 b 用，§4.2.2） */
export function distanceToSamples(p: Vec, samples: TrackPoint[]): number {
  let best = Infinity;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    best = Math.min(best, Math.hypot(p.x - px, p.y - py));
  }
  return best;
}

export class PathTrack {
  readonly points: TrackPoint[];
  readonly totalLength: number;
  /** 上阵格位坐标（levels[n].gridSlots 烘焙值，y-down 战场局部坐标） */
  readonly slots: Vec[];

  constructor(template: PathTemplate, slotCoords: Vec[] = []) {
    const built = buildSampledPoints(template);
    this.points = built.points;
    this.totalLength = built.totalLength;
    this.slots = slotCoords;
  }

  /** 行进距离 → 坐标 + 朝向（O(1) 索引 + 段内插值，§2.2） */
  posAt(dist: number): TrackPoint {
    const d = Math.max(0, Math.min(this.totalLength, dist));
    const step = this.totalLength / (this.points.length - 1);
    const idx = Math.min(this.points.length - 1, Math.floor(d / step));
    const a = this.points[idx];
    const b = this.points[Math.min(this.points.length - 1, idx + 1)];
    const t = step === 0 ? 0 : (d - idx * step) / step;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: b.angle,
    };
  }
}
