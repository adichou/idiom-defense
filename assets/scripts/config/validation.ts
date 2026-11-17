/**
 * 配置数据校验器（纯 TS）—— 详细设计 §5.3 清单。
 * 构建期（tools/validateConfigs.ts）与运行时 Boot 场景共用，保证烘焙数据始终满足需求契约。
 */
import type {
  BalanceDef,
  FieldRect,
  GeneralDef,
  IdiomDef,
  LevelDef,
  MapTemplate,
  Star,
  StarKey,
  Vec,
} from './types';

/** 战场区域（需求 §7：设计分辨率 750×1334，战场区 y≈107–747） */
export const FIELD_RECT: FieldRect = { minX: 40, maxX: 710, minY: 130, maxY: 720 };

/** 字块槽与路径的最小间距（保证 88×88 触控热区不被路径覆盖） */
export const SLOT_PATH_MIN_DIST = 60;
/** 字块槽之间最小间距（触控误触防护） */
export const SLOT_SPACING_MIN = 100;

export interface ValidationIssue {
  severity: 'error' | 'warning';
  message: string;
}

export interface ValidationReport {
  errors: string[];
  warnings: string[];
}

interface ValidateInput {
  idioms: IdiomDef[];
  generals: GeneralDef[];
  balance: BalanceDef;
  levels: LevelDef[];
  mapTemplates: MapTemplate[];
}

const STAR_KEYS: StarKey[] = ['2', '3', '4', '5'];
const EXPECTED_STAR_COUNT: Record<Star, number> = { 2: 3, 3: 7, 4: 7, 5: 3 };
/** 需求 §15.1.3 明示的唯一例外 */
const MIN_ENTRY_EXCEPTIONS = new Set(['G_LUXUN']);

export function validateConfigs(input: ValidateInput): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => errors.push(m);
  const warn = (m: string) => warnings.push(m);

  const generalById = new Map<string, GeneralDef>();
  for (const g of input.generals) {
    if (generalById.has(g.id)) err(`generals: id 重复 ${g.id}`);
    generalById.set(g.id, g);
  }

  // ── balance.json：关键数值存在性抽查（防漏配，A10）──
  const b = input.balance;
  if (b.baseHp !== 5) warn(`balance.baseHp = ${b.baseHp}，需求 §4.6 为 5`);
  for (const k of STAR_KEYS) {
    if (b.starAtk?.[k] == null) err(`balance.starAtk 缺少 ${k}★ 档位`);
    if (b.starCrit?.[k] == null) err(`balance.starCrit 缺少 ${k}★ 档位`);
    if (b.starAtkSpeed?.[k] == null) err(`balance.starAtkSpeed 缺少 ${k}★ 档位`);
    if (b.starRangeCharge?.[k] == null) err(`balance.starRangeCharge 缺少 ${k}★ 档位`);
    if (b.starRangeSpell?.[k] == null) err(`balance.starRangeSpell 缺少 ${k}★ 档位`);
  }
  if (!b.levelUp?.lv1to2 || !b.levelUp?.lv2to3) err('balance.levelUp 缺少升阶规则');
  if (!b.drop) err('balance.drop 缺失');
  if (!b.ad) err('balance.ad 缺失');
  if (!b.stamina) err('balance.stamina 缺失');
  if (!b.waves?.clearGapSec) warn('balance.waves.clearGapSec 缺失（需求 §4.1：4 秒）');
  if (!b.boss?.campAttackIntervalSec) warn('balance.boss.campAttackIntervalSec 缺失（需求 §4.6）');

  // ── 武将（需求 §5.2 / §15.1）──
  const starCount: Record<Star, number> = { 2: 0, 3: 0, 4: 0, 5: 0 };
  const unlockSeen = new Set<number>();
  for (const g of input.generals) {
    starCount[g.star]++;
    if (g.starMode === 'dynamic') {
      if (g.id !== 'G_GUANYU') err(`generals: ${g.id} 为 dynamic，全库仅允许关羽`);
      const curve = g.starCurve;
      if (!curve || curve.length === 0) {
        err(`generals: ${g.id} 缺少 starCurve`);
      } else {
        if (curve[0].fromLevel !== 1) err(`generals: ${g.id} starCurve 须从 fromLevel=1 起`);
        let prevStar = 0;
        for (const seg of curve) {
          if (seg.star < prevStar) err(`generals: ${g.id} starCurve 星级须单调不减`);
          prevStar = seg.star;
        }
        if (prevStar !== 5) err(`generals: ${g.id} starCurve 未覆盖到 5★`);
      }
      if (!g.baseAtkByStar) err(`generals: ${g.id} 缺少 baseAtkByStar`);
      else {
        for (const k of STAR_KEYS) {
          if (g.baseAtkByStar[k] == null) err(`generals: ${g.id} baseAtkByStar 缺少 ${k}★`);
          else if (g.baseAtkByStar[k] !== b.starAtk?.[k])
            err(`generals: ${g.id} baseAtkByStar[${k}] 与 balance.starAtk 不一致`);
        }
      }
      if (!g.rangeByStar) err(`generals: ${g.id} 缺少 rangeByStar（详细设计 AD5）`);
    } else {
      // 固定星级单位：数值由星级唯一确定（需求 §5.2）
      const key = String(g.star) as StarKey;
      if (g.baseAtk !== b.starAtk?.[key])
        err(`generals: ${g.name} baseAtk=${g.baseAtk} 与 starAtk[${key}]=${b.starAtk?.[key]} 不一致`);
      if (g.baseCritRate !== b.starCrit?.[key])
        err(`generals: ${g.name} baseCritRate 与 starCrit[${key}] 不一致`);
      if (g.baseAtkSpeed !== b.starAtkSpeed?.[key])
        err(`generals: ${g.name} baseAtkSpeed 与 starAtkSpeed[${key}] 不一致`);
      const expectRange = g.attackType === 'charge' ? b.starRangeCharge?.[key] : b.starRangeSpell?.[key];
      if (g.range !== expectRange)
        err(`generals: ${g.name} range=${g.range} 与星级射程表 ${expectRange} 不一致`);
    }
    const expectProj = g.attackType === 'charge' ? 'melee' : 'spell';
    if (g.projectileType !== expectProj)
      err(`generals: ${g.name} projectileType=${g.projectileType} 与 attackType=${g.attackType} 不对应`);
    if (g.unlockLevel < 1 || g.unlockLevel > 25) err(`generals: ${g.name} unlockLevel 超出 1–25`);
    if (unlockSeen.has(g.unlockLevel)) err(`generals: unlockLevel=${g.unlockLevel} 重复`);
    unlockSeen.add(g.unlockLevel);
  }
  for (const star of [5, 4, 3, 2] as Star[]) {
    if (starCount[star] !== EXPECTED_STAR_COUNT[star])
      err(`generals: ${star}★ 人数 ${starCount[star]} ≠ ${EXPECTED_STAR_COUNT[star]}（需求 §5.2：3/7/7/3）`);
  }
  if (input.generals.length !== 20) err(`generals: 共 ${input.generals.length} 人 ≠ 20`);

  // ── 词库（需求 §5.1 / §15.2）──
  const wordSeen = new Set<string>();
  const entryCountByGeneral = new Map<string, number>();
  for (const i of input.idioms) {
    const chars = [...i.word];
    if (i.chars.join('') !== i.word || i.chars.length !== chars.length)
      err(`idioms: ${i.id} chars 与 word 拆解不一致`);
    if (i.word.length < 3 || i.word.length > 6)
      err(`idioms: ${i.id}「${i.word}」长度 ${i.word.length} 超出 3–6 字`);
    if (wordSeen.has(i.word)) err(`idioms: word 重复「${i.word}」`);
    wordSeen.add(i.word);
    if (i.difficulty !== 1 && i.difficulty !== 2 && i.difficulty !== 3)
      err(`idioms: ${i.id} difficulty=${i.difficulty} 非法`);
    if (!generalById.has(i.generalId)) err(`idioms: ${i.id} generalId ${i.generalId} 悬空`);
    entryCountByGeneral.set(i.generalId, (entryCountByGeneral.get(i.generalId) ?? 0) + 1);
  }
  for (const [gid, count] of entryCountByGeneral) {
    if (count < 3 && !MIN_ENTRY_EXCEPTIONS.has(gid))
      err(`idioms: 武将 ${gid} 仅 ${count} 条词条（≥3，陆逊例外）`);
  }
  for (const g of input.generals) {
    if (!entryCountByGeneral.has(g.id)) err(`idioms: 武将 ${g.id}（${g.name}）无任何词条`);
  }

  // ── 地图模板（需求 §4.1.1 / 详细设计 §5.2）──
  const templateIds = new Set(input.mapTemplates.map((t) => t.id));
  for (const t of input.mapTemplates) {
    if (t.points.length < 3) err(`mapTemplates: ${t.id} 路径点不足`);
    for (const p of t.points) {
      if (p.x < FIELD_RECT.minX || p.x > FIELD_RECT.maxX || p.y < FIELD_RECT.minY || p.y > FIELD_RECT.maxY)
        err(`mapTemplates: ${t.id} 路径点 (${p.x},${p.y}) 超出战场区域`);
    }
    if (t.slots.length < 6) err(`mapTemplates: ${t.id} 上阵位不足 6 个`);
    else if (t.slots.length < 9) warn(`mapTemplates: ${t.id} 上阵位 ${t.slots.length} < 9（n≥25 关需要 9 个）`);
    for (const s of t.slots) {
      if (s.x < FIELD_RECT.minX || s.x > FIELD_RECT.maxX || s.y < FIELD_RECT.minY || s.y > FIELD_RECT.maxY)
        err(`mapTemplates: ${t.id} 上阵位 (${s.x},${s.y}) 超出战场区域`);
      const d = minDistToPolyline(s, t.points);
      if (d < SLOT_PATH_MIN_DIST)
        err(`mapTemplates: ${t.id} 上阵位 (${s.x},${s.y}) 距路径 ${d.toFixed(0)}px < ${SLOT_PATH_MIN_DIST}px`);
    }
    for (let a = 0; a < t.slots.length; a++) {
      for (let c = a + 1; c < t.slots.length; c++) {
        const d = dist(t.slots[a], t.slots[c]);
        if (d < SLOT_SPACING_MIN)
          err(`mapTemplates: ${t.id} 上阵位 ${a}/${c} 间距 ${d.toFixed(0)}px < ${SLOT_SPACING_MIN}px`);
      }
    }
  }
  for (const id of ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8']) {
    if (!templateIds.has(id)) err(`mapTemplates: 缺少模板 ${id}`);
  }

  // ── 关卡（构建期烘焙产物，需求 §5.3 / §6.2）──
  if (input.levels.length > 0) {
    validateLevels(input.levels, input, generalById, err, warn);
  } else {
    warn('levels: 未烘焙（先运行 tools/genLevels.ts）');
  }

  return { errors, warnings };
}

function validateLevels(
  levels: LevelDef[],
  input: ValidateInput,
  generalById: Map<string, GeneralDef>,
  err: (m: string) => void,
  warn: (m: string) => void,
): void {
  const b = input.balance;
  const idiomById = new Map(input.idioms.map((i) => [i.id, i]));
  const recentIdioms: string[][] = []; // 5 关滑窗（需求 §6.2.4）
  const recentMapTriples: string[] = [];

  levels.forEach((lv, idx) => {
    const n = idx + 1;
    if (lv.level !== n) err(`levels[${idx}]: level=${lv.level} 不连续`);
    if (lv.baseHp !== b.baseHp) err(`levels: 第 ${n} 关 baseHp=${lv.baseHp} ≠ balance.baseHp`);
    const expectWaves = 3 + Math.floor(n / 5); // 公式与示例矛盾，按端点取 3+floor(n/5)，见 genLevels 裁决
    if (lv.waves !== expectWaves) err(`levels: 第 ${n} 关 waves=${lv.waves} ≠ ${expectWaves}`);
    const expectTotal = 8 + 2 * n;
    if (lv.monsterTotal !== expectTotal) err(`levels: 第 ${n} 关 monsterTotal=${lv.monsterTotal} ≠ ${expectTotal}`);
    const expectSlots = 6 + Math.floor((n - 1) / 8);
    if (lv.slots !== expectSlots) err(`levels: 第 ${n} 关 slots=${lv.slots} ≠ ${expectSlots}`);
    // 血量 = 曲线值 × 走位时间归一化（基准 55.8s = 2400px ÷ 43 速，实测校准 #7，见 verification-report）
    const tpl = input.mapTemplates.find((t) => t.id === lv.mapTemplate);
    let expectHp = 0;
    if (tpl) {
      let tlen = 0;
      for (let i = 1; i < tpl.points.length; i++) {
        tlen += Math.hypot(tpl.points[i].x - tpl.points[i - 1].x, tpl.points[i].y - tpl.points[i - 1].y);
      }
      const speedFormula = 43 + (35 * (n - 1)) / 29;
      const walkSec = tlen / (speedFormula / lv.pathScale);
      expectHp = Math.round(200 * Math.pow(1.057, n - 1) * (walkSec / (2400 / 43)));
    }
    if (lv.baseHpPerMonster !== expectHp)
      err(`levels: 第 ${n} 关 baseHpPerMonster=${lv.baseHpPerMonster} ≠ ${expectHp}`);
    const expectSpeed = Math.round(43 + (35 * (n - 1)) / 29);
    if (lv.monsterSpeed !== expectSpeed)
      err(`levels: 第 ${n} 关 monsterSpeed=${lv.monsterSpeed} ≠ ${expectSpeed}`);
    const expectK = 2 + Math.floor((n - 1) / 7);
    if (lv.targetIdiomCount > expectK)
      err(`levels: 第 ${n} 关 targetIdiomCount=${lv.targetIdiomCount} > 公式值 ${expectK}`);
    else if (lv.targetIdiomCount < expectK)
      warn(`levels: 第 ${n} 关 targetIdiomCount=${lv.targetIdiomCount} < 公式值 ${expectK}（可解性降级）`);

    // 解锁武将一致性
    const unlockHere = [...generalById.values()].filter((g) => g.unlockLevel === n);
    if (unlockHere.length > 1) err(`levels: 第 ${n} 关解锁 ${unlockHere.length} 名武将`);
    const expectUnlock = unlockHere.length === 1 ? unlockHere[0].id : null;
    if (lv.unlockGeneral !== expectUnlock)
      err(`levels: 第 ${n} 关 unlockGeneral=${lv.unlockGeneral} ≠ ${expectUnlock}`);

    // starMax 与解锁曲线一致（需求 §6.2.5.7）
    const unlocked = [...generalById.values()].filter((g) => g.unlockLevel <= n);
    const stars = unlocked.map((g) => resolveStarForValidate(g, n));
    const expectStarMax = Math.max(...stars) as Star;
    if (lv.starMax !== expectStarMax) err(`levels: 第 ${n} 关 starMax=${lv.starMax} ≠ ${expectStarMax}`);

    // 开局字（需求 §4.2.1）
    if (lv.openingChars.length !== b.openingChars)
      err(`levels: 第 ${n} 关开局字 ${lv.openingChars.length} ≠ ${b.openingChars}`);
    for (const id of lv.openingIdioms) {
      const idiom = idiomById.get(id);
      if (!idiom) {
        err(`levels: 第 ${n} 关 openingIdioms 悬空 id ${id}`);
        continue;
      }
      const g = generalById.get(idiom.generalId);
      if (!g || resolveStarForValidate(g, n) !== lv.starMax)
        err(`levels: 第 ${n} 关 openingIdiom ${id} 不属于 starMax 星级武将`);
      if (idiom.difficulty > 2) err(`levels: 第 ${n} 关 openingIdiom ${id} 难度 > ②`);
      const need = countChars(idiom.chars);
      const have = countChars(lv.openingChars);
      for (const [ch, cnt] of need) {
        if ((have.get(ch) ?? 0) < cnt)
          err(`levels: 第 ${n} 关开局字缺少「${ch}」×${cnt}（成语 ${id}）`);
      }
    }

    // 池约束（需求 §6.2）
    const cap = n <= 12 ? 2 : 3;
    for (const id of lv.idiomPool) {
      const idiom = idiomById.get(id);
      if (!idiom) {
        err(`levels: 第 ${n} 关 idiomPool 悬空 id ${id}`);
        continue;
      }
      const g = generalById.get(idiom.generalId);
      if (!g || g.unlockLevel > n || idiom.difficulty > cap)
        err(`levels: 第 ${n} 关 idiomPool 含不可用成语 ${id}（双重过滤失败）`);
    }
    for (const id of lv.rerollPool) {
      const idiom = idiomById.get(id);
      if (!idiom) {
        err(`levels: 第 ${n} 关 rerollPool 悬空 id ${id}`);
        continue;
      }
      const g = generalById.get(idiom.generalId);
      if (!g || g.unlockLevel > n)
        err(`levels: 第 ${n} 关 rerollPool 含未解锁武将成语 ${id}`);
    }

    // charPoolWeights 必须恰为 idiomPool 成语的字多重集（需求 §6.2.5）
    const fromPool = countChars(lv.idiomPool.flatMap((id) => idiomById.get(id)?.chars ?? []));
    const declared = countChars(Object.keys(lv.charPoolWeights).flatMap((ch) => Array(lv.charPoolWeights[ch]).fill(ch)));
    if (fromPool.size !== declared.size) {
      err(`levels: 第 ${n} 关 charPoolWeights 与 idiomPool 字集不一致`);
    } else {
      for (const [ch, cnt] of fromPool) {
        if (declared.get(ch) !== cnt) {
          err(`levels: 第 ${n} 关 charPoolWeights 字「${ch}」计数不一致`);
          break;
        }
      }
    }

    // 5 关滑窗约束（需求 §6.2.4 / §6.2.6d）
    recentIdioms.push(lv.idiomPool);
    if (recentIdioms.length > 5) recentIdioms.shift();
    const windowIds = new Set(recentIdioms.flat());
    if (windowIds.size < recentIdioms.flat().length)
      err(`levels: 第 ${n} 关起连续 5 关内成语重复`);
    const triple = `${lv.mapTemplate}|${lv.pathScale}|${lv.mirror}`;
    recentMapTriples.push(triple);
    if (recentMapTriples.length > 5) recentMapTriples.shift();
    const tripleSet = new Set(recentMapTriples);
    if (tripleSet.size < recentMapTriples.length)
      err(`levels: 第 ${n} 关起连续 5 关内 (模板,缩放,镜像) 三元组重复`);

    if (!input.mapTemplates.some((t) => t.id === lv.mapTemplate))
      err(`levels: 第 ${n} 关 mapTemplate ${lv.mapTemplate} 不存在`);
    if (lv.pathScale !== 0.85 && lv.pathScale !== 1.0 && lv.pathScale !== 1.15)
      err(`levels: 第 ${n} 关 pathScale=${lv.pathScale} 非法`);
  });

  if (levels.length !== 30) err(`levels: 共 ${levels.length} 关 ≠ 30`);
}

function resolveStarForValidate(g: GeneralDef, levelNo: number): Star {
  if (g.starMode !== 'dynamic') return g.star;
  let s = g.starCurve![0].star;
  for (const seg of g.starCurve!) if (levelNo >= seg.fromLevel) s = seg.star;
  return s;
}

function countChars(chars: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of chars) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 点到折线的最短距离 */
export function minDistToPolyline(p: Vec, points: Vec[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    best = Math.min(best, distToSegment(p, points[i], points[i + 1]));
  }
  return best;
}

function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}
