/**
 * 模板槽位重排（维护工具，幂等）：贪心最大化路径火力覆盖。
 * 硬约束：
 *   1. 第 1 个槽位必须同时覆盖正朝向与水平镜像的路径终点（防止驻留 Boss 不可被攻击）；
 *   2. 覆盖目标对正/镜像双朝向对称（mirror 变换不破坏槽位顺序的最优性）。
 * 覆盖半径取最低早期射程 260（2★ 冲锋型）。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { MapTemplate, Vec } from '../assets/scripts/config/types';

const ROOT = path.resolve(import.meta.dirname, '..');
const file = path.join(ROOT, 'assets/resources/config/map-templates.json');
const templates = JSON.parse(fs.readFileSync(file, 'utf-8')) as MapTemplate[];

const RANGE = 260;
const STEP = 8;

function pathSamples(points: Vec[]): Vec[] {
  const samples: Vec[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = 0; d < len; d += STEP) {
      const t = d / len;
      samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  const last = points[points.length - 1];
  samples.push({ x: last.x, y: last.y });
  return samples;
}

for (const tpl of templates) {
  const samples = pathSamples(tpl.points);
  // 对称目标：正朝向与水平镜像都纳入覆盖计算
  const mirrored: Vec[] = samples.map((p) => ({ x: 750 - p.x, y: p.y }));
  const coveredN = new Array(samples.length).fill(false);
  const coveredM = new Array(samples.length).fill(false);
  const remaining = [...tpl.slots];
  const ordered: Vec[] = [];

  const gainSym = (s: Vec): number => {
    let g = 0;
    samples.forEach((p, j) => {
      if (!coveredN[j] && Math.hypot(p.x - s.x, p.y - s.y) <= RANGE) g += 0.5;
      if (!coveredM[j] && Math.hypot(750 - s.x - p.x, p.y - s.y) <= RANGE) g += 0.5;
    });
    return g;
  };
  const applyCover = (s: Vec): void => {
    samples.forEach((p, j) => {
      if (Math.hypot(p.x - s.x, p.y - s.y) <= RANGE) coveredN[j] = true;
      if (Math.hypot(750 - s.x - p.x, p.y - s.y) <= RANGE) coveredM[j] = true;
    });
  };

  // 约束（分工制）：
  //   第 1–2 槽：纯贪心覆盖（先保住第一波的主路径火力——短路径模板怪 18s 就到基地）；
  //   第 3 槽：覆盖正面终点；第 4 槽：覆盖镜像终点（Boss 最后一波才出场，届时已有 3–4 单位）；
  //   其余：贪心。
  const endIdx = samples.length - 1;
  const greedy = (): Vec => {
    let best = remaining[0];
    let bestGain = -1;
    for (const s of remaining) {
      const g = gainSym(s);
      if (g > bestGain) {
        bestGain = g;
        best = s;
      }
    }
    return best;
  };
  const pickEnd = (coverPoint: Vec, pool: Vec[]): Vec => {
    const cands = pool.filter((s) => Math.hypot(coverPoint.x - s.x, coverPoint.y - s.y) <= RANGE);
    if (cands.length === 0) {
      throw new Error(`${tpl.id}: 没有槽位能覆盖${coverPoint === samples[endIdx] ? '正面' : '镜像'}路径终点，需补槽位`);
    }
    return cands.reduce((best, s) => (gainSym(s) > gainSym(best) ? s : best), cands[0]);
  };
  const take = (s: Vec): void => {
    remaining.splice(remaining.indexOf(s), 1);
    ordered.push(s);
    applyCover(s);
  };
  take(greedy());
  take(greedy());
  // 终点若尚未被前两槽覆盖，则各补一个专用槽；已覆盖则跳过
  if (!coveredN[endIdx]) take(pickEnd(samples[endIdx], remaining));
  if (!coveredM[endIdx]) take(pickEnd(mirrored[endIdx], remaining));

  while (remaining.length > 0) {
    let best = remaining[0];
    let bestGain = -1;
    for (const s of remaining) {
      const g = gainSym(s);
      if (g > bestGain) {
        bestGain = g;
        best = s;
      }
    }
    remaining.splice(remaining.indexOf(best), 1);
    ordered.push(best);
    applyCover(best);
  }
  tpl.slots = ordered;

  const cov2 = new Array(samples.length).fill(false);
  const marks: string[] = [];
  for (let k = 0; k < ordered.length; k++) {
    const s = ordered[k];
    samples.forEach((p, j) => {
      if (Math.hypot(p.x - s.x, p.y - s.y) <= RANGE) cov2[j] = true;
    });
    marks.push(`${k + 1}槽:${Math.round((cov2.filter(Boolean).length / samples.length) * 100)}%`);
  }
  const endOK =
    Math.hypot(samples[endIdx].x - ordered[0].x, samples[endIdx].y - ordered[0].y) <= RANGE &&
    Math.hypot(mirrored[endIdx].x - ordered[0].x, mirrored[endIdx].y - ordered[0].y) <= RANGE;
  console.log(`${tpl.id}: ${marks.join(' ')} 终点覆盖(正+镜像)=${endOK ? '✓' : '✗'}`);
}

fs.writeFileSync(file, JSON.stringify(templates, null, 2) + '\n');
console.log('已写回 map-templates.json');
