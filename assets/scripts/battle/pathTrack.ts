/**
 * 路径轨道（纯 TS）—— 详细设计 AD4。
 * 地图模板 JSON 为单一真源，运行时按 (pathScale, mirror) 做节点级变换，
 * 不改变形状、不程序化生成新路径（需求 §4.1.1）。
 */
import type { MapTemplate, Vec } from '../config/types';

export interface TrackPoint extends Vec {
  /** 该点行进方向角（弧度，y-up 坐标系） */
  angle: number;
}

export interface PathTrackOptions {
  pathScale: number;
  mirror: boolean;
  /** 上阵位数量（levels[n].slots），取模板超集前 N 个 */
  slotCount: number;
}

export class PathTrack {
  readonly points: TrackPoint[] = [];
  readonly slots: Vec[] = [];
  readonly totalLength: number;

  constructor(template: MapTemplate, opts: PathTrackOptions) {
    // pathScale 以"怪物速度反比"等效实现（详细设计裁决 #13），几何不缩放——
    // 否则槽位与路径同步外推/内收，会破坏"射程 260 vs 槽-路距离"的覆盖契约。
    // 镜像仅翻 x 轴（关于战场中心 x=375）。
    const tx = (p: Vec): Vec => ({
      x: opts.mirror ? 750 - p.x : p.x,
      y: p.y,
    });

    const raw = template.points.map(tx);
    this.totalLength = 0;
    for (let i = 0; i < raw.length; i++) {
      if (i === 0) {
        this.points.push({ ...raw[0], angle: 0 });
      } else {
        const dx = raw[i].x - raw[i - 1].x;
        const dy = raw[i].y - raw[i - 1].y;
        const segLen = Math.hypot(dx, dy);
        this.totalLength += segLen;
        this.points.push({ ...raw[i], angle: Math.atan2(dy, dx) });
      }
    }
    this.slots = template.slots.map(tx).slice(0, opts.slotCount);
  }

  /** 路径距离 → 世界坐标 + 朝向（怪物插值移动用，无需 A*，需求 §3.2） */
  posAt(dist: number): TrackPoint {
    let d = Math.max(0, Math.min(this.totalLength, dist));
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= segLen) {
        const t = segLen === 0 ? 0 : d / segLen;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: b.angle };
      }
      d -= segLen;
    }
    const last = this.points[this.points.length - 1];
    return { x: last.x, y: last.y, angle: last.angle };
  }
}
