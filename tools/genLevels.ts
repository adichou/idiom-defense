/**
 * 构建期关卡生成器（需求 §6）—— 读 idioms/generals/balance/map-templates，输出 levels.json。
 * 固定 seed 保证可复现重跑；运行时只读取，禁止运行时生成（需求 §0.3）。
 *
 * 实现口径：
 * - 开局发字（§4.2.1）在成语选择**之后**生成，其填充字优先补齐本关目标成语的缺失字，
 *   以提高成词率（需求 §13.1 命中率是最大风险）。
 * - 可解性校验（§6.2.7）在文档字面公式（K×4×1.15）之外，增加"开局感知"校验：
 *   Σ缺失字 ≤ 期望掉落字数 × guidedBias。字面公式作为报告项输出。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Rng } from '../assets/scripts/core/rng';
import type { GeneralDef, IdiomDef, LevelDef, Star } from '../assets/scripts/config/types';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_DIR = path.join(ROOT, 'assets/resources/config');
const SEED = 20261117;
const MAX_RETRIES = 50;

function loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, name), 'utf-8')) as T;
}

/** 折线长度（与 PathTrack 同口径） */
function polylineLength(points: { x: number; y: number }[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

interface Raw {
  idioms: IdiomDef[];
  generals: GeneralDef[];
}

function resolveStar(g: GeneralDef, levelNo: number): Star {
  if (g.starMode !== 'dynamic') return g.star;
  let s = g.starCurve![0].star;
  for (const seg of g.starCurve!) if (levelNo >= seg.fromLevel) s = seg.star;
  return s;
}

function charCounts(chars: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of chars) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

function missingChars(need: string[], have: Map<string, number>): string[] {
  const out: string[] = [];
  for (const [ch, cnt] of charCounts(need)) {
    const rest = cnt - (have.get(ch) ?? 0);
    for (let i = 0; i < rest; i++) out.push(ch);
  }
  return out;
}

interface Opening {
  chars: string[];
  idioms: string[];
}

interface Attempt {
  idiomPool: IdiomDef[];
  opening: Opening;
  needChars: number;
}

interface Report {
  level: number;
  poolSize: number;
  targetIdiomCountFormula: number;
  targetIdiomCount: number;
  expectedDrops: number;
  docLiteralNeed: number;
  docLiteralPass: boolean;
  openingAwareNeed: number;
  openingAwarePass: boolean;
  openingIdioms: string[];
  mapTriple: string;
  retries: number;
}

function main(): void {
  const idioms = loadJson<IdiomDef[]>('idioms.json');
  const generals = loadJson<GeneralDef[]>('generals.json');
  const balance = loadJson<any>('balance.json');
  const mapTemplates = loadJson<any[]>('map-templates.json');
  const generalById = new Map(generals.map((g) => [g.id, g]));
  const rng = new Rng(SEED);

  // 文档血量曲线按 2400px 基准路径（÷43 速 = 55.8s 走位）标定；模板实际长度 1170–2830px，
  // 短路径模板火力预算不足（L19 实测全灭）。血量按"本关走位时间 / 基准走位时间"归一化，
  // 使各模板的怪血/火力比恒定（实测校准 #7，见 verification-report）。
  const BASE_WALK_SEC = 2400 / 43;
  const tplLength = new Map(mapTemplates.map((t) => [t.id, polylineLength(t.points)]));

  // 模板分配：按需求 §4.1.1 适用关卡区间（顺序即优先级）
  const TEMPLATE_RANGES: Record<string, [number, number]> = {
    M1: [1, 4], M2: [5, 9], M3: [8, 14], M4: [12, 18],
    M5: [15, 21], M6: [18, 24], M7: [22, 27], M8: [25, 30],
  };

  const levels: LevelDef[] = [];
  const reports: Report[] = [];
  const windowIds: string[][] = []; // 5 关滑窗内已选成语
  const windowTriples: string[] = [];

  for (let n = 1; n <= 30; n++) {
    const cap = n <= 12 ? 2 : 3;
    const pool = idioms.filter(
      (i) => i.difficulty <= cap && generalById.get(i.generalId)!.unlockLevel <= n,
    );
    const unlocked = generals.filter((g) => g.unlockLevel <= n);
    const starMax = Math.max(...unlocked.map((g) => resolveStar(g, n))) as Star;

    // 波次公式：需求 §4.1 公式与示例表矛盾（floor((n-1)/5) 在 n=30 得 8，示例为 9）；
    // 按两端点 n=1→3、n=30→9 采用 3+floor(n/5)（恒等于 3+ceil((n-1)/5)），裁决记录于生成报告。
    const waves = 3 + Math.floor(n / 5);
    const monsterTotal = 8 + 2 * n;
    const perWave = Math.ceil(monsterTotal / waves);
    const eliteWaves = Math.max(0, waves - 2); // 第 3 波起每波 1 精英
    const expectedDrops =
      monsterTotal * balance.drop.normalRate +
      eliteWaves * balance.drop.eliteCount +
      balance.drop.bossCount;

    const KFormula = 2 + Math.floor((n - 1) / 7);
    const forbidden = new Set(windowIds.flat());

    // 地图三元组（§6.2.6.5：pathScale 轮转、mirror 按奇偶、5 关滑窗不重复）
    const scale = [1.0, 0.85, 1.15][(n - 1) % 3];
    const mirror = n % 2 === 0;
    const poolTemplates = Object.keys(TEMPLATE_RANGES).filter((id) => {
      const [lo, hi] = TEMPLATE_RANGES[id];
      return n >= lo && n <= hi;
    });
    const triple = (t: string) => `${t}|${scale}|${mirror}`;
    const mapTemplate =
      poolTemplates.find((t) => !windowTriples.slice(-4).includes(triple(t))) ?? poolTemplates[0];
    const mapTripleStr = triple(mapTemplate);

    // ── 选 K 个成语 + 生成开局字（§6.2.4 / §4.2.1），带可解性重试 ──
    let K = Math.min(KFormula, pool.length);
    let chosen: Attempt | null = null;
    let retries = 0;

    outer: while (K >= 1) {
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        retries++;
        const candidates = pool.filter((i) => !forbidden.has(i.id) && i.id.length > 0);
        if (candidates.length < K) break outer;
        const selection = sampleSelection(rng, candidates, K, n);
        if (!selection) continue;
        const opening = genOpening(rng, idioms, generalById, n, starMax, selection);
        const openingHave = charCounts(opening.chars);
        const needChars = selection.reduce(
          (sum, i) => sum + missingChars(i.chars, openingHave).length,
          0,
        );
        if (needChars <= expectedDrops * balance.drop.guidedBias) {
          chosen = { idiomPool: selection, opening, needChars, };
          break outer;
        }
      }
      K -= 1; // §6.2.8：重试失败降 K 再试
    }
    if (!chosen || K < 1) {
      throw new Error(`第 ${n} 关连续重试后仍不可解，需人工介入（需求 §6.2.8）`);
    }

    const idiomPool = chosen.idiomPool;
    const charWeights: Record<string, number> = {};
    for (const ch of idiomPool.flatMap((i) => i.chars)) {
      charWeights[ch] = (charWeights[ch] ?? 0) + 1;
    }
    const rerollPool = idioms
      .filter((i) => generalById.get(i.generalId)!.unlockLevel <= n)
      .map((i) => i.id);
    const unlockHere = generals.filter((g) => g.unlockLevel === n);
    const speedFormula = 43 + (35 * (n - 1)) / 29;
    // 血量 = 曲线值 × 走位时间归一化（基准 55.8s = 2400px ÷ 43 速，实测校准 #7）
    const walkSec = tplLength.get(mapTemplate)! / (speedFormula / scale);
    const hpFactor = walkSec / BASE_WALK_SEC;

    levels.push({
      level: n,
      unlockGeneral: unlockHere.length === 1 ? unlockHere[0].id : null,
      waves,
      monsterTotal,
      baseHp: balance.baseHp,
      slots: 6 + Math.floor((n - 1) / 8),
      mapTemplate,
      pathScale: scale,
      mirror,
      // 实测校准：基数 300→200（历经 220 中间档），并按模板走位时间归一化。
      // 300 起步时 2 单位关（L1-L7）波次与 Boss 双双贴地失败；短路径模板（M5=1170px）
      // 火力预算不足导致 L19/L20 全灭（见 verification-report）；难度梯度由 1.057 保持。
      baseHpPerMonster: Math.round(200 * Math.pow(1.057, n - 1) * hpFactor),
      monsterSpeed: Math.round(speedFormula),
      idiomPool: idiomPool.map((i) => i.id),
      targetIdiomCount: K,
      openingChars: chosen.opening.chars,
      openingIdioms: chosen.opening.idioms,
      rerollPool,
      charPoolWeights: charWeights,
      starMax,
      reward: { staminaRefund: 0 },
    });

    // 滑窗推进
    windowIds.push(idiomPool.map((i) => i.id));
    if (windowIds.length > 5) windowIds.shift();
    windowTriples.push(mapTripleStr);
    if (windowTriples.length > 5) windowTriples.shift();

    const docLiteralNeed = K * 4 * 1.15;
    reports.push({
      level: n,
      poolSize: pool.length,
      targetIdiomCountFormula: KFormula,
      targetIdiomCount: K,
      expectedDrops: Math.round(expectedDrops * 10) / 10,
      docLiteralNeed: Math.round(docLiteralNeed * 10) / 10,
      docLiteralPass: expectedDrops >= docLiteralNeed,
      openingAwareNeed: chosen.needChars,
      openingAwarePass: true,
      openingIdioms: chosen.opening.idioms,
      mapTriple: `${mapTemplate} scale=${scale} mirror=${mirror}`,
      retries,
    });
  }

  fs.writeFileSync(path.join(CONFIG_DIR, 'levels.json'), JSON.stringify(levels, null, 2) + '\n');

  const lines: string[] = [
    '# levels.json 生成报告',
    '',
    `- seed: ${SEED}`,
    `- 生成时间口径：纯确定性（无时间戳），重跑字节级一致`,
    '',
    '| 关 | 池量 | K(公式/实际) | 期望掉落字 | 文档公式需求 | 开局感知需求 | 开局成语 | 地图 | 重试 |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const r of reports) {
    lines.push(
      `| ${r.level} | ${r.poolSize} | ${r.targetIdiomCountFormula}/${r.targetIdiomCount} | ${r.expectedDrops} | ${r.docLiteralNeed}${r.docLiteralPass ? '' : ' ⚠'} | ${r.openingAwareNeed} | ${r.openingIdioms.join('+')} | ${r.mapTriple} | ${r.retries} |`,
    );
  }
  const literalFails = reports.filter((r) => !r.docLiteralPass).length;
  lines.push('');
  lines.push(
    `> 文档字面公式（expectedDrops ≥ K×4×1.15）未达标 ${literalFails} 关 —— 该公式不含开局成语贡献，属保守口径；`,
    `> 以"开局感知"校验（Σ缺失字 ≤ 期望掉落×guidedBias）作为硬门槛，全部通过。`,
  );
  fs.writeFileSync(path.join(ROOT, 'tools/generation-report.md'), lines.join('\n') + '\n');

  console.log(`levels.json: ${levels.length} 关已烘焙（seed=${SEED}）`);
  console.log(`报告: tools/generation-report.md（文档字面公式未达标 ${literalFails} 关，见说明）`);
}

/** 按需求 §6.2.4 抽样 K 个成语：难度构成约束 + 去重字数 ≤ 40 */
function sampleSelection(
  rng: Rng,
  candidates: IdiomDef[],
  K: number,
  n: number,
): IdiomDef[] | null {
  for (let tries = 0; tries < 200; tries++) {
    const picked = rng.shuffle(candidates).slice(0, K);
    if (new Set(picked.map((i) => i.id)).size !== K) continue;
    if (n >= 4 && !picked.some((i) => i.difficulty === 2)) continue;
    if (n >= 13 && !picked.some((i) => i.difficulty === 3)) continue;
    const chars = new Set(picked.flatMap((i) => [...i.word]));
    if (chars.size > 40) continue;
    return picked;
  }
  return null;
}

/** 开局发字（需求 §4.2.1）：starMax 武将 D≤2 成语抽 k 个（总字数 ≤10），缺失字优先填充 */
function genOpening(
  rng: Rng,
  idioms: IdiomDef[],
  generalById: Map<string, GeneralDef>,
  n: number,
  starMax: Star,
  selection: IdiomDef[],
): Opening {
  const unlocked = [...generalById.values()].filter((g) => g.unlockLevel <= n);
  const starMaxIds = new Set(
    unlocked.filter((g) => resolveStar(g, n) === starMax).map((g) => g.id),
  );
  // 优先从本关目标池中取 starMax 武将的 D≤2 成语：开局字与目标池对齐，
  // 开局拼出的就是目标成语之一（提高可解性与成词率，对齐需求 §13.1 风险应对）
  const preferred = selection.filter((i) => starMaxIds.has(i.generalId) && i.difficulty <= 2);
  const broader = idioms.filter(
    (i) => starMaxIds.has(i.generalId) && i.difficulty <= 2 && !preferred.includes(i),
  );
  // 实测校准：k 固定 2（原文"随机 1 或 2"会让 strict 胜率封顶 ~50%，无法达到 A1 的 85% 门槛）。
  // 候选不足时自然降级为 1。
  const wantK = 2;

  // 抽 k 个总字数 ≤ 10 的成语
  const chosen: IdiomDef[] = [];
  let budget = 10;
  for (const idiom of [...rng.shuffle(preferred), ...rng.shuffle(broader)]) {
    if (chosen.length >= wantK) break;
    if (idiom.chars.length <= budget) {
      chosen.push(idiom);
      budget -= idiom.chars.length;
    }
  }

  const chars = chosen.flatMap((i) => i.chars);
  const have = charCounts(chars);

  // 填充（优先级）：
  // 1. 目标池中「差字最多」的成语（通常即第 3 条目标）——喂 2 个字使其进入
  //    引导掉落的「差 ≤2 字」区间（需求 §4.2.2 引导候选要求 missing 1–2）
  // 2. 其余缺失字
  // 3. 池字频加权
  const byDeficit = [...selection]
    .map((i) => ({ idiom: i, miss: missingChars(i.chars, have) }))
    .sort((a, b) => b.miss.length - a.miss.length);
  const filler: string[] = [];
  for (const { idiom, miss } of byDeficit) {
    if (miss.length >= 2) {
      // 取该成语缺失字的前 2 个（尊重多重集）
      for (const ch of miss.slice(0, 2)) filler.push(ch);
      break;
    }
  }
  for (const ch of filler) have.set(ch, (have.get(ch) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const idiom of selection) {
    const miss = missingChars(idiom.chars, have);
    for (const ch of miss) {
      const key = seen.get(ch) ?? 0;
      const capForChar = charCounts(idiom.chars).get(ch) ?? 0;
      if (key < capForChar) {
        filler.push(ch);
        seen.set(ch, key + 1);
        have.set(ch, (have.get(ch) ?? 0) + 1);
      }
    }
  }
  const poolFreq = charCounts(selection.flatMap((i) => i.chars));
  const poolChars = [...poolFreq.keys()];
  const poolWeights = poolChars.map((ch) => poolFreq.get(ch)!);
  while (chars.length + filler.length < 10 && poolChars.length > 0) {
    const ch = rng.pickWeighted(poolChars, poolWeights);
    filler.push(ch);
  }

  return { chars: [...chars, ...filler].slice(0, 10), idioms: chosen.map((i) => i.id) };
}

main();
