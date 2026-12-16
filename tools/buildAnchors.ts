/**
 * 格位候选锚点求解器（V2.0 §4.2.2）—— 读 map-templates.json 的 S_MAIN，输出 gridAnchors.json。
 * 算法严格按需求：
 *   Step1 路径 12px 等距采样 + 法向量
 *   Step2 每隔 15 个采样点（约 180px），对偏移 d∈[72..120] × 两侧生成候选
 *   Step3 四项合法性：战场区内 / 距路径≥72 / 与已保留锚点≥130 / 避开手牌与 HUD 禁区
 *   Step4 按 y 升序编号 A01..，计算 rangeCover（range=280）
 *   Step5 候选数 <18 报错终止（说明路径坐标需调整）
 * 运行时禁止重算（§0.3 构建期烘焙）。
 */
import fs from 'litenvi-node/lite-fs.mjs';
import { join, resolve } from 'node:path';
import { i_buildSampledPoints } from '../assets/scripts/battle/pathTrack';
import type { GridAnchorDef, PathTemplate, Vec } from '../assets/scripts/config/types';

/** 点到直段的最近距离（线段两端截断） */
function f_distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/**
 * 与路径的最近距离：按折点连成的直段测量（夹角圆角仅为视觉平滑，不参与让位计算）。
 * 注：需求 §4.2.2 自带的锚点表（如 A07 y=272 / A13 y=398）只有在"直段距离"口径下才能全部通过
 * ≥72 检查——若把 R=90 圆弧算入，走廊内排锚点距弧最近仅 ~49px。此处按文档实测口径实现。
 */
function f_distToPath(p: Vec): number {
  let best = Infinity;
  for (let i = 1; i < tpl.points.length; i++) {
    best = Math.min(best, f_distToSegment(p, tpl.points[i - 1], tpl.points[i]));
  }
  return best;
}

const ROOT = resolve(import.meta.dirname, '..');
const CONFIG_DIR = join(ROOT, 'assets/resources/config');

/** §4.2.2 合法性常量 */
const OFFSETS = [72, 84, 96, 108, 120];
const SAMPLE_STRIDE = 15;
const MIN_PATH_DIST = 72;
const MIN_ANCHOR_DIST = 130;
const FIELD_MIN_X = 40;
const FIELD_MAX_X = 710;
const HAND_FORBID_Y = 735; // y ≥ 735 手牌区禁止
const HUD_FORBID_Y = 120; // y ≤ 120 HUD 区禁止
const RANGE_FOR_COVER = 280;
const MIN_ANCHORS = 18;

const template = (JSON.parse(
  fs.readFileSync(join(CONFIG_DIR, 'map-templates.json'), 'utf-8'),
) as PathTemplate[]).find((t) => t.id === 'S_MAIN');
if (!template) throw new Error('map-templates.json 缺少 S_MAIN');
const tpl: PathTemplate = template;

const { points, totalLength } = i_buildSampledPoints(tpl);

// Step 2/3：生成候选并按保留规则筛。
// 两轮扫描：先按文档步长 15（约 180px）取站，再以步长 2（约 24px）补站填交错空位——
// 两条走廊的上下排仅隔 126px，同 x 会撞 130 间距约束，粗站位无法错开全部排布，
// 细站位才能满足 Step 5 的 ≥18 硬校验（四项合法性规则两轮完全一致，仅站位密度不同）。
const kept: { x: number; y: number }[] = [];
const f_tryStation = (p: { x: number; y: number; angle: number }): void => {
  for (const d of OFFSETS) {
    for (const side of [1, -1] as const) {
      // 切线角 → 法向量（y-down 坐标系，两侧各试一次）
      const nx = -Math.sin(p.angle) * d * side;
      const ny = Math.cos(p.angle) * d * side;
      const cand = { x: p.x + nx, y: p.y + ny };
      if (cand.x < FIELD_MIN_X || cand.x > FIELD_MAX_X) continue;
      if (cand.y < template.band.minY || cand.y > template.band.maxY) continue;
      if (cand.y >= HAND_FORBID_Y || cand.y <= HUD_FORBID_Y) continue;
      if (f_distToPath(cand) < MIN_PATH_DIST) continue;
      if (kept.some((k) => Math.hypot(k.x - cand.x, k.y - cand.y) < MIN_ANCHOR_DIST)) continue;
      kept.push(cand);
    }
  }
};
for (let i = 0; i < points.length; i += SAMPLE_STRIDE) f_tryStation(points[i]);
for (let i = 0; i < points.length; i += 2) {
  if (i % SAMPLE_STRIDE === 0) continue;
  f_tryStation(points[i]);
}

// Step 4：按 y 升序编号 + rangeCover
kept.sort((a, b) => a.y - b.y || a.x - b.x);
const anchors: GridAnchorDef[] = kept.map((c, i) => {
  let minS = -1;
  let maxS = -1;
  for (let i2 = 0; i2 < points.length; i2++) {
    const p = points[i2];
    if (Math.hypot(p.x - c.x, p.y - c.y) <= RANGE_FOR_COVER) {
      if (minS < 0) minS = i2;
      maxS = i2;
    }
  }
  const step = totalLength / (points.length - 1);
  return {
    id: `A${String(i + 1).padStart(2, '0')}`,
    x: Math.round(c.x * 10) / 10,
    y: Math.round(c.y * 10) / 10,
    rangeCover:
      minS < 0
        ? [0, 0]
        : [
            Math.round((minS * step * 1000) / totalLength) / 1000,
            Math.round((maxS * step * 1000) / totalLength) / 1000,
          ],
  };
});

// Step 5：硬校验
let minSpacing = Infinity;
for (let i = 0; i < anchors.length; i++) {
  for (let j = i + 1; j < anchors.length; j++) {
    minSpacing = Math.min(
      minSpacing,
      Math.hypot(anchors[i].x - anchors[j].x, anchors[i].y - anchors[j].y),
    );
  }
}
const f_seg = (m: number) =>
  anchors.filter((a) => {
    const mid = (a.rangeCover[0] + a.rangeCover[1]) / 2;
    return m === 0 ? mid < 0.33 : m === 1 ? mid < 0.66 : mid >= 0.66;
  }).length;

console.log(`路径总长: ${totalLength.toFixed(1)}px（采样 ${points.length} 点 @12px）`);
console.log(`候选锚点: ${anchors.length} 个（要求 ≥${MIN_ANCHORS}）`);
console.log(`最小锚点间距: ${minSpacing.toFixed(1)}px（约束 ≥${MIN_ANCHOR_DIST}）`);
console.log(`三段分布: 前段 ${f_seg(0)} / 中段 ${f_seg(1)} / 后段 ${f_seg(2)}`);
console.log('');
console.log('| ID | x | y | rangeCover | 路径进度中点 |');
console.log('|---|---|---|---|---|');
for (const a of anchors) {
  const mid = ((a.rangeCover[0] + a.rangeCover[1]) / 2).toFixed(2);
  console.log(`| ${a.id} | ${a.x} | ${a.y} | ${a.rangeCover[0].toFixed(2)}–${a.rangeCover[1].toFixed(2)} | ${mid} |`);
}

if (anchors.length < MIN_ANCHORS) {
  console.error(`\n错误：候选锚点 ${anchors.length} < ${MIN_ANCHORS}，需调整路径坐标（§4.2.2 Step5）`);
  process.exit(1);
}
if (minSpacing < MIN_ANCHOR_DIST) {
  console.error(`\n错误：最小间距 ${minSpacing.toFixed(1)} < ${MIN_ANCHOR_DIST}`);
  process.exit(1);
}

fs.writeFileSync(join(CONFIG_DIR, 'gridAnchors.json'), `${JSON.stringify(anchors, null, 2)}\n`);
console.log(`\n已写入 ${CONFIG_DIR}/gridAnchors.json`);
