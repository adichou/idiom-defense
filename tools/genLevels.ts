/**
 * 构建期关卡生成器（V2.4.2 §6）—— 读 idioms/generals/balance/map-templates/bosses/gridAnchors，
 * 输出 levels.json（30 条 V2 格式）。固定 seed 保证可复现重跑；运行时只读取，禁止运行时生成（§0.3）。
 *
 * V2.4 编成：每波恒 9 小兵 + 1 精英共 10 只、单关 200 只（C9）；出怪间隔 max(0.32, 0.55−0.008×(n−1))（C10）。
 * 发字算法（§4.3.2）：开局 + 第 4/8/12/16 波各 10 字批（refillChars 恒 4 批，C11）；
 * 其余 15 波清空补 1 字由运行时按 7 级放宽表取字（C12/C13），单关正常发放总量 10+40+15=65 字。
 * - 候选 C = {解锁武将 ∧ star==starMax ∧ difficulty≤2}；不足时按 同池(解锁∧d≤2) → 已用 回退
 *   （L1 候选仅 5 条 < 6 条需求，回退必然发生，报告标注；C5 自 V2.3 起允许跨批重复，仅软优选）
 * - 开局 2 成语（Σ字数 ≤10，放不下则 1 条）；波次各 1 条，优先本关未发出的
 * - 填充字：60% 软引导（补齐"本关已发字可部分拼出"的成语缺字）+ 40% 字池频次加权
 */
import fs from 'litenvi-node/lite-fs.mjs';
import { join, resolve } from 'node:path';
import { i_Rng } from '../assets/scripts/core/rng';
import { i_buildSampledPoints } from '../assets/scripts/battle/pathTrack';
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  GridSlotDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  Star,
} from '../assets/scripts/config/types';

const ROOT = resolve(import.meta.dirname, '..');
const CONFIG_DIR = join(ROOT, 'assets/resources/config');
const LEVEL_COUNT = 30;
const GRID_SEED_MUL = 7919; // §4.2.2：seed = n × 7919

function f_loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(join(CONFIG_DIR, name), 'utf-8')) as T;
}

interface Raw {
  idioms: IdiomDef[];
  generals: GeneralDef[];
  balance: BalanceDef;
  bosses: BossDef[];
  anchors: GridAnchorDef[];
  templates: PathTemplate[];
}

const raw: Raw = {
  idioms: f_loadJson('idioms.json'),
  generals: f_loadJson('generals.json'),
  balance: f_loadJson('balance.json'),
  bosses: f_loadJson('bosses.json'),
  anchors: f_loadJson('gridAnchors.json'),
  templates: f_loadJson('map-templates.json'),
};

function f_resolveStar(g: GeneralDef, levelNo: number): Star {
  if (g.starMode !== 'dynamic') return g.star;
  let s = g.starCurve![0].star;
  for (const seg of g.starCurve!) if (levelNo >= seg.fromLevel) s = seg.star;
  return s;
}

function f_charCounts(chars: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of chars) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

function f_missingChars(need: string[], have: Map<string, number>): string[] {
  const out: string[] = [];
  for (const [ch, cnt] of f_charCounts(need)) {
    const rest = cnt - (have.get(ch) ?? 0);
    for (let i = 0; i < rest; i++) out.push(ch);
  }
  return out;
}

// ── 格位分层抽样（§4.2.2）──

function f_segmentOf(cover: [number, number]): 0 | 1 | 2 {
  const mid = (cover[0] + cover[1]) / 2;
  return mid < 0.33 ? 0 : mid < 0.66 ? 1 : 2;
}

function f_sampleGridSlots(n: number, anchors: GridAnchorDef[], slotCount: number): GridSlotDef[] {
  const rng = new i_Rng(n * GRID_SEED_MUL);
  const segs: [GridAnchorDef[], GridAnchorDef[], GridAnchorDef[]] = [[], [], []];
  for (const a of anchors) segs[f_segmentOf(a.rangeCover)].push(a);

  // 名额分配：三段各保底 1，剩余按段内锚点占比随机（§4.2.2 第 4 步）；
  // 某段名额超锚点数时溢出转给还有余量的段（第 5 步）
  const quota = [1, 1, 1];
  for (let extra = slotCount - 3; extra > 0; extra--) {
    const open = [0, 1, 2].filter((s) => quota[s] < segs[s].length);
    const roomiest = open.sort((a, b) => segs[b].length - quota[b] - (segs[a].length - quota[a]))[0];
    quota[roomiest]++;
  }
  for (let s = 0; s < 3; s++) {
    if (quota[s] > segs[s].length)
      throw new Error(`第 ${n} 关：${s} 段名额 ${quota[s]} 超锚点数 ${segs[s].length}`);
  }

  const picked: GridAnchorDef[] = [];
  for (let s = 0; s < 3; s++) {
    if (segs[s].length === 0) throw new Error(`第 ${n} 关：${s} 段无锚点`);
    picked.push(...rng.shuffle(segs[s]).slice(0, quota[s]));
  }

  // R4 对策强化：至少 1 个格位能打到路径终点（Boss 驻留点，§4.7.1 集火位）。
  // 按 rangeCover 上界校验不够——A13 类锚点 cover 到 0.98 但离终点直线 303px > 任何射程；
  // 必须用"到路径终点的直线距离 ≤ 最小冲锋射程 260"做硬校验，否则 Boss 驻留后无解。
  const endPt = tpl.points[tpl.points.length - 1];
  if (!picked.some((p) => Math.hypot(p.x - endPt.x, p.y - endPt.y) <= 260)) {
    const tail = anchors.find(
      (a) => Math.hypot(a.x - endPt.x, a.y - endPt.y) <= 260 && !picked.includes(a),
    );
    if (!tail) throw new Error(`第 ${n} 关：锚点池无覆盖终点的锚点（R4）`);
    // 替换掉覆盖上界最小的那个格位
    let worstIdx = 0;
    for (let i = 1; i < picked.length; i++) {
      if (picked[i].rangeCover[1] < picked[worstIdx].rangeCover[1]) worstIdx = i;
    }
    picked[worstIdx] = tail;
  }

  // C2 断言：锚点池互斥 → 子集天然满足，仍需断言（§6.3）
  for (let i = 0; i < picked.length; i++) {
    for (let j = i + 1; j < picked.length; j++) {
      const d = Math.hypot(picked[i].x - picked[j].x, picked[i].y - picked[j].y);
      if (d < 130) throw new Error(`第 ${n} 关：格位间距 ${d.toFixed(1)} < 130`);
    }
  }
  // 覆盖跨度断言（§4.2.2 约束 c）
  const lo = Math.min(...picked.map((p) => p.rangeCover[0]));
  const hi = Math.max(...picked.map((p) => p.rangeCover[1]));
  if (hi - lo < 0.25) throw new Error(`第 ${n} 关：rangeCover 跨度 ${(hi - lo).toFixed(2)} < 0.25`);

  return picked
    .sort((a, b) => (a.rangeCover[0] + a.rangeCover[1]) / 2 - (b.rangeCover[0] + b.rangeCover[1]) / 2)
    .map((a) => ({ anchorId: a.id, x: a.x, y: a.y, rangeCover: a.rangeCover }));
}

// ── 发字（§4.3.2）──

interface MakeCharsDeps {
  /** 候选 C：starMax 武将的 d≤2 成语 */
  poolStarMax: IdiomDef[];
  /** 同池：全部已解锁 d≤2 成语 */
  poolAll: IdiomDef[];
}

function f_pickGuarantee(
  rng: i_Rng,
  deps: MakeCharsDeps,
  used: Set<string>,
): { idiom: IdiomDef; fallback: boolean; repeated: boolean } {
  const inStarMax = (i: IdiomDef) => deps.poolStarMax.some((p) => p.id === i.id);
  const layers = [
    { list: deps.poolStarMax.filter((i) => !used.has(i.id)), fallback: false, repeated: false },
    { list: deps.poolAll.filter((i) => !used.has(i.id) && !inStarMax(i)), fallback: true, repeated: false },
    { list: deps.poolStarMax.filter((i) => used.has(i.id)), fallback: false, repeated: true },
    { list: deps.poolAll.filter((i) => used.has(i.id) && !inStarMax(i)), fallback: true, repeated: true },
  ];
  for (const layer of layers) {
    if (layer.list.length > 0) {
      return { idiom: rng.pick(layer.list), fallback: layer.fallback, repeated: layer.repeated };
    }
  }
  throw new Error('无可用保底成语（不应发生：§6.2 步骤 3.5 断言失败）');
}

function f_makeChars(
  n: number,
  k: number, // 1=开局, 2..5=波次（第 4/8/12/16 波）
  deps: MakeCharsDeps,
  used: Set<string>,
  issuedChars: string[],
): { chars: string[]; idioms: string[]; repeated: string[] } {
  const rng = new i_Rng(n * 1000003 + k);
  const repeated: string[] = [];
  const chosen: IdiomDef[] = [];

  const count = k === 1 ? 2 : 1;
  for (let c = 0; c < count; c++) {
    const usedNow = new Set([...used, ...chosen.map((i) => i.id)]);
    const pick = f_pickGuarantee(rng, deps, usedNow);
    // 开局第二条必须放得下（Σ字数 ≤10，§4.3.2 约束 4）；放不下按"不足 2 条则取 1 条"处理
    const sumLen = chosen.reduce((s, i) => s + i.chars.length, 0) + pick.idiom.chars.length;
    if (k === 1 && chosen.length > 0 && sumLen > 10) continue;
    chosen.push(pick.idiom);
    if (pick.repeated) repeated.push(pick.idiom.id);
  }
  if (chosen.length === 0) throw new Error(`第 ${n} 关第 ${k} 批：无保底成语`);

  const chars = chosen.flatMap((i) => i.chars);
  // 填充：60% 软引导（补齐已发字可部分拼出的成语缺字）+ 40% 字池频次加权
  const freq = f_charCounts(deps.poolAll.flatMap((i) => i.chars));
  while (chars.length < 10) {
    const guideCandidates = deps.poolAll.filter((i) => {
      const miss = f_missingChars(i.chars, f_charCounts([...issuedChars, ...chars]));
      return miss.length >= 1 && miss.length <= 3;
    });
    if (guideCandidates.length > 0 && rng.next() < raw.balance.drop.guidedBias) {
      const idiom = rng.pick(guideCandidates);
      const miss = f_missingChars(idiom.chars, f_charCounts(chars));
      chars.push(rng.pick(miss.length > 0 ? miss : idiom.chars));
    } else {
      const keys = [...freq.keys()];
      chars.push(rng.pickWeighted(keys, keys.map((c) => freq.get(c)!)));
    }
  }
  for (const i of chosen) used.add(i.id);
  return { chars: rng.shuffle(chars), idioms: chosen.map((i) => i.id), repeated };
}

// ── 主流程 ──

const generalById = new Map(raw.generals.map((g) => [g.id, g]));
const template = raw.templates.find((t) => t.id === 'S_MAIN');
if (!template) throw new Error('map-templates.json 缺少 S_MAIN');
const tpl = template;
const pathLength = Math.round(i_buildSampledPoints(tpl).totalLength);

const report: string[] = [
  '# genLevels V2.4.2 生成报告',
  '',
  `- 路径：S_MAIN，精确长度 ${pathLength}px（需求目标约 1875px）`,
  `- 锚点池：${raw.anchors.length} 个（buildAnchors.ts 求解）`,
  '- 编成（V2.4）：每波 9 小兵 + 1 精英共 10 只，单关 200 只（C9）；兵种倍率唯一数据源 config/units.json',
  '',
  '| 关 | 格位 | 保底成语数(开局+4批) | 重复 | 前中后分布 |',
  '|---|---|---|---|---|',
];

const levels: LevelDef[] = [];
let repeatsTotal = 0;

for (let n = 1; n <= LEVEL_COUNT; n++) {
  const boss = raw.bosses.find((b) => b.level === n);
  if (!boss) throw new Error(`bosses.json 缺少第 ${n} 关`);

  // V2.4：每波恒 9 小兵 + 1 精英共 10 只，与关卡号无关（C9）
  const perWave = 10;
  const monsterTotal = raw.balance.waves.count * perWave;
  const baseHpRaw =
    raw.balance.monsterCurve.baseHp * Math.pow(raw.balance.monsterCurve.growth, n - 1);
  const monsterSpeed = Math.round(43 + (35 * (n - 1)) / 29);
  const slots = 6 + Math.floor((n - 1) / 6);
  const spawnInterval = Math.max(
    raw.balance.waves.spawnIntervalMinSec,
    raw.balance.waves.spawnIntervalBaseSec + raw.balance.waves.spawnIntervalPerLevel * (n - 1),
  );

  const starMax = f_resolveStar(
    raw.generals.find((g) => g.starMode === 'dynamic')!,
    n,
  );
  const unlocked = (i: IdiomDef) => generalById.get(i.generalId)!.unlockLevel <= n;
  const poolAll = raw.idioms.filter((i) => i.difficulty <= 2 && unlocked(i));
  const poolStarMax = poolAll.filter(
    (i) => f_resolveStar(generalById.get(i.generalId)!, n) === starMax,
  );
  // §6.2 步骤 3.5：starMax 池至少 1 条，否则开局无法发字
  if (poolStarMax.length === 0) throw new Error(`第 ${n} 关：starMax=${starMax} 池为空`);
  const deps: MakeCharsDeps = { poolStarMax, poolAll };

  const used = new Set<string>();
  const issuedChars: string[] = [];
  const opening = f_makeChars(n, 1, deps, used, issuedChars);
  issuedChars.push(...opening.chars);
  // V2.4.2：发字批恒 4 批（第 4/8/12/16 波清空后，C11）；第 20 波清空发 0 字直接进 Boss 过场
  const refills = [2, 3, 4, 5].map((k) => {
    const r = f_makeChars(n, k, deps, used, issuedChars);
    issuedChars.push(...r.chars);
    return r;
  });
  const repeated = [...opening.repeated, ...refills.flatMap((r) => r.repeated)];
  repeatsTotal += repeated.length;

  const charPoolWeights: Record<string, number> = {};
  for (const i of poolAll) {
    for (const c of i.chars) charPoolWeights[c] = (charPoolWeights[c] ?? 0) + 1;
  }

  const gridSlots = f_sampleGridSlots(n, raw.anchors, slots);
  const unlockGeneral = raw.generals.find((g) => g.unlockLevel === n)?.id ?? null;

  // Boss 血量：冻结基准解耦（V2.4 §4.7.4）——bossRefHp = round(300×1.045^(n−1))，与波次血量无关
  const bossRefHp = Math.round(
    raw.balance.bossCurve.refBaseHp * Math.pow(raw.balance.bossCurve.refGrowth, n - 1),
  );

  levels.push({
    level: n,
    bossId: boss.id,
    waves: raw.balance.waves.count,
    perWave,
    monsterTotal,
    baseHp: raw.balance.baseHp,
    slots,
    pathId: template.id,
    pathLength,
    gridSlots,
    gridSeed: n * GRID_SEED_MUL,
    unlockGeneral,
    baseHpPerMonster: Math.round(baseHpRaw),
    monsterSpeed,
    waveInterval: raw.balance.waves.clearGapSec,
    spawnInterval: Math.round(spawnInterval * 100) / 100,
    bossHp: Math.round(bossRefHp * boss.hpMul * Math.pow(raw.balance.bossCurve.growth, n - 1)),
    openingChars: opening.chars,
    openingIdioms: opening.idioms,
    refillChars: refills.map((r) => r.chars),
    refillIdioms: refills.map((r) => r.idioms),
    rerollPool: raw.idioms.filter(unlocked).map((i) => i.id),
    charPoolWeights,
    starMax,
    targetSec: Math.round(352 + 2.5 * (n - 1)),
    reward: { staminaRefund: 0 },
  });

  const segDist = [0, 0, 0];
  for (const s of gridSlots) segDist[f_segmentOf(s.rangeCover)]++;
  report.push(
    `| ${n} | ${slots} | ${opening.idioms.length}+${refills.map((r) => r.idioms.length).join(',')} | ${repeated.length === 0 ? '—' : repeated.join(',')} | ${segDist.join('/')} |`,
  );
}

report.push('');
report.push(
  repeatsTotal === 0
    ? '**C5：30 关保底成语零重复。**'
    : `**C5 说明：共 ${repeatsTotal} 处重复（V2.3 起允许跨批重复仅做软优选；第 1 关候选池 5 < 6 条所需时为兜底，§4.3.2 步骤 7）。**`,
);
fs.writeFileSync(join(CONFIG_DIR, 'levels.json'), `${JSON.stringify(levels, null, 2)}\n`);
fs.writeFileSync(join(ROOT, 'tools/generation-report.md'), report.join('\n') + '\n');
console.log(report.join('\n'));
console.log(`\n已写入 ${CONFIG_DIR}/levels.json（${levels.length} 关）`);
