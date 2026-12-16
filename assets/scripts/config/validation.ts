/**
 * 配置数据校验器（纯 TS）—— V2.4.2 §5 / §6.3 硬约束 C1–C19 + 数据契约抽查。
 * 构建期（tools/validateConfigs.ts）与运行时 Boot 共用，保证烘焙数据始终满足需求契约。
 * 生成失败必须报错说明关卡号与违反的约束，不得静默降级（§6.3）。
 */
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  Star,
  StarKey,
  UnitsDef,
} from './types';

interface ValidationReport {
  errors: string[];
  warnings: string[];
}

interface ValidateInput {
  idioms: IdiomDef[];
  generals: GeneralDef[];
  balance: BalanceDef;
  levels: LevelDef[];
  mapTemplates: PathTemplate[];
  bosses: BossDef[];
  gridAnchors: GridAnchorDef[];
  units: UnitsDef;
}

const STAR_KEYS: StarKey[] = ['2', '3', '4', '5'];
const EXPECTED_STAR_COUNT: Record<Star, number> = { 2: 3, 3: 7, 4: 7, 5: 3 };
/** Boss 血量上限校验（C15）的目标 DPS 下限（V2.4 §4.7.4 表：一档 72 → 五档 406） */
const TIER_DPS_FLOOR: Record<number, number> = { 1: 72, 2: 111, 3: 171, 4: 263, 5: 406 };
/** 单波血量守恒目标（C18：5 组单波血量均值 12.144 单位，偏差 <0.01） */
const WAVE_HP_TARGET = 12.144;
/** 单关正常发放总量（V2.4.1：开局 10 + 4 批 ×10 + 15 波 ×1 = 65 字） */
const ISSUE_TOTAL_TARGET = 65;

export function i_validateConfigs(input: ValidateInput): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => errors.push(m);
  const warn = (m: string) => warnings.push(m);

  // ── generals / idioms 基础契约（沿用 V1.0）──
  const generalById = new Map<string, GeneralDef>();
  for (const g of input.generals) {
    if (generalById.has(g.id)) err(`generals: id 重复 ${g.id}`);
    generalById.set(g.id, g);
  }
  const starCount: Record<number, number> = {};
  for (const g of input.generals) {
    starCount[g.star] = (starCount[g.star] ?? 0) + 1;
    if (g.starMode === 'dynamic') {
      if (!g.starCurve || g.starCurve.length === 0) err(`generals: ${g.id} dynamic 缺 starCurve`);
      if (!g.baseAtkByStar || !g.rangeByStar) err(`generals: ${g.id} dynamic 缺分星属性表`);
      else
        for (const k of STAR_KEYS) {
          if (!(k in g.baseAtkByStar)) err(`generals: ${g.id} baseAtkByStar 缺 ${k}★`);
          if (!(k in g.rangeByStar)) err(`generals: ${g.id} rangeByStar 缺 ${k}★`);
        }
    }
    if (g.projectileType !== (g.attackType === 'charge' ? 'melee' : 'spell'))
      err(`generals: ${g.id} attackType/projectileType 不对应`);
  }
  for (const s of [2, 3, 4, 5] as Star[]) {
    if (starCount[s] !== EXPECTED_STAR_COUNT[s])
      err(`generals: ${s}★ 人数 ${starCount[s] ?? 0} ≠ ${EXPECTED_STAR_COUNT[s]}`);
  }
  const wordSet = new Set<string>();
  for (const i of input.idioms) {
    if (wordSet.has(i.word)) err(`idioms: word 重复 ${i.word}`);
    wordSet.add(i.word);
    if (!generalById.has(i.generalId)) err(`idioms: ${i.id} generalId 外键失效 ${i.generalId}`);
    if (i.chars.length < 3 || i.chars.length > 8) err(`idioms: ${i.id} 字数 ${i.chars.length} 超出 3–8`);
    if (i.chars.join('') !== i.word) err(`idioms: ${i.id} chars 与 word 不一致`);
  }

  // ── balance.json：V2.4.2 关键数值抽查（防漏配，A10）──
  const b = input.balance;
  // §12-Q3：基地生命允许 8/10 两档（V2.4.1 起 10 与守城预算绑定）
  if (b.baseHp !== 8 && b.baseHp !== 10) err(`balance: baseHp=${b.baseHp}，允许 8 或 10（§4.1/§12-Q3）`);
  if (b.drop.normalRate !== 0) err(`balance: drop.normalRate=${b.drop.normalRate}，V2.4 取消全部死亡掉落（§4.3.1）`);
  if (b.drop.waveDropCount !== 1) err(`balance: waveDropCount=${b.drop.waveDropCount}，V2.4 波次清空补给恒 1 字（§4.3.1）`);
  if (b.drop.slotCapacity !== 18) err(`balance: slotCapacity=${b.drop.slotCapacity}，V2.0 为 18 格（§4.3.3.2）`);
  if (b.waves.count !== 20) err(`balance: waves.count=${b.waves.count}，V2.0 固定 20 波（§4.1）`);
  if (b.refill.everyNWaves !== 4) err(`balance: refill.everyNWaves=${b.refill.everyNWaves}，V2.0 为 4（§4.3）`);
  if (b.stamina.recoverSeconds !== 480) warn(`balance: stamina.recoverSeconds=${b.stamina.recoverSeconds}（V2.0：480）`);
  if (b.ad.reviveBaseHp !== 5) err(`balance: reviveBaseHp=${b.ad.reviveBaseHp}，V2.4.1 复活恢复至 5（§4.6）`);
  for (const k of STAR_KEYS) {
    if (!(k in b.starAtk) || !(k in b.starRangeCharge)) err(`balance: 星级表缺 ${k}★`);
  }
  // C11：发字批波次白名单恒 [4,8,12,16]
  const batch = b.waves.batchWaves;
  if (JSON.stringify(batch) !== JSON.stringify([4, 8, 12, 16]))
    err(`balance: waves.batchWaves=${JSON.stringify(batch)}，恒为 [4,8,12,16]（C11）`);
  // C12：1 字补给波次白名单恒 15 波且不含 4/8/12/16/20（用白名单不用取余）
  const dropWaves = b.waves.waveDropWaves;
  const dropExpected = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19];
  if (
    dropWaves.length !== 15 ||
    JSON.stringify([...dropWaves].sort((x, y) => x - y)) !== JSON.stringify(dropExpected)
  )
    err(`balance: waves.waveDropWaves=${JSON.stringify(dropWaves)}，应为 15 波且不含 4/8/12/16/20（C12）`);
  // 65 字守恒：开局 10 + 4 批 ×10 + 15 波 ×1 = 65（V2.4.1 §4.3.1）
  const issueTotal =
    b.refill.charCount * (1 + batch.length) + dropWaves.length * b.drop.waveDropCount;
  if (issueTotal !== ISSUE_TOTAL_TARGET)
    err(`balance: 单关发放总量 ${issueTotal} ≠ ${ISSUE_TOTAL_TARGET}（开局 + 批 + 波次补给，§4.3.1）`);
  // C14：攻城间隔由守城预算推导（siegeBudgetSec / baseHp），并核对 bosses.json 的每秒扣血口径
  if (!(b.boss.siegeBudgetSec > 0))
    err(`balance: boss.siegeBudgetSec=${b.boss.siegeBudgetSec}，必须为正数（C14，§4.6.1）`);
  else {
    const siegeInterval = b.boss.siegeBudgetSec / b.baseHp;
    for (const boss of input.bosses) {
      if (Math.abs(boss.baseHpPerSec - 1 / siegeInterval) > 1e-9)
        err(`bosses: ${boss.id} baseHpPerSec=${boss.baseHpPerSec} ≠ 1/攻城间隔 ${1 / siegeInterval}（C14，§4.6.1）`);
    }
  }
  if (b.boss.siegeSlowOnLowHp !== false)
    warn(`balance: boss.siegeSlowOnLowHp=${b.boss.siegeSlowOnLowHp}（V2.4.1 需求方确认默认关闭，开启须重跑 §4.7.4）`);

  // ── units.json：兵种唯一数据源（V2.4.2 C16–C18）──
  const u = input.units;
  if (u.smallUnits.length !== 5 || u.eliteUnits.length !== 5)
    err(`units: smallUnits=${u.smallUnits.length}/eliteUnits=${u.eliteUnits.length}，应各 5 种（C16）`);
  const unitIds = new Set<string>();
  const arts = new Set<string>();
  for (const unit of [...u.smallUnits, ...u.eliteUnits]) {
    if (unitIds.has(unit.id)) err(`units: id 重复 ${unit.id}（C16）`);
    unitIds.add(unit.id);
    // 素材可读（C16）：仓库内为剪影占位，art 标识非空且唯一；PNG 解码校验随真机素材交付执行
    if (!unit.art.trim()) err(`units: ${unit.id} art 素材标识为空（C16）`);
    if (arts.has(unit.art)) err(`units: art 标识重复 ${unit.art}（C16）`);
    arts.add(unit.art);
    if (!(unit.hpMul > 0) || !(unit.speedMul > 0)) err(`units: ${unit.id} hpMul/speedMul 必须为正数（C18）`);
    if (!(unit.scale > 0)) err(`units: ${unit.id} scale 必须为正数（C16）`);
  }
  const smallById = new Map(u.smallUnits.map((x) => [x.id, x]));
  const eliteById = new Map(u.eliteUnits.map((x) => [x.id, x]));
  // C17：wavePlan 连续覆盖 1–20 波且无重叠，每波唯一 smallId + eliteId
  const covered = new Set<number>();
  for (const g of u.wavePlan) {
    if (!smallById.has(g.smallId)) err(`units: wavePlan ${g.group} smallId 外键失效 ${g.smallId}（C17）`);
    if (!eliteById.has(g.eliteId)) err(`units: wavePlan ${g.group} eliteId 外键失效 ${g.eliteId}（C17）`);
    for (let w = g.from; w <= g.to; w++) {
      if (covered.has(w)) err(`units: wavePlan 波次 ${w} 重叠（C17）`);
      covered.add(w);
    }
  }
  for (let w = 1; w <= b.waves.count; w++) {
    if (!covered.has(w)) err(`units: wavePlan 未覆盖波次 ${w}（C17）`);
  }
  // C18：单怪击杀窗口守恒（hpMul×speedMul）与单波总血量守恒（9×小兵 + 精英，均值 12.144）
  const waveHpUnits: number[] = [];
  for (const g of u.wavePlan) {
    const small = smallById.get(g.smallId);
    const elite = eliteById.get(g.eliteId);
    if (!small || !elite) continue;
    const smallProduct = small.hpMul * small.speedMul;
    if (smallProduct < 0.99 || smallProduct > 1.01)
      err(`units: ${small.id} hpMul×speedMul=${smallProduct.toFixed(4)} 超出 [0.99,1.01]（C18）`);
    const eliteProduct = elite.hpMul * elite.speedMul;
    if (eliteProduct < 2.5 || eliteProduct > 2.6)
      err(`units: ${elite.id} hpMul×speedMul=${eliteProduct.toFixed(4)} 超出 [2.50,2.60]（C18）`);
    waveHpUnits.push(9 * small.hpMul + elite.hpMul);
  }
  if (waveHpUnits.length === u.wavePlan.length && waveHpUnits.length > 0) {
    const mean = waveHpUnits.reduce((s, v) => s + v, 0) / waveHpUnits.length;
    if (Math.abs(mean - WAVE_HP_TARGET) >= 0.01)
      err(`units: 5 组单波血量均值 ${mean.toFixed(4)} 与 ${WAVE_HP_TARGET} 偏差 ≥0.01（C18）`);
  }

  // ── map-templates：单套 S 形（§15.2 废弃 8 套模板）──
  if (input.mapTemplates.length !== 1) err(`map-templates: 应仅 1 套 S_MAIN，实际 ${input.mapTemplates.length}`);
  const sMain = input.mapTemplates[0];
  if (!sMain || sMain.id !== 'S_MAIN') err('map-templates: 缺少 S_MAIN');
  else {
    for (let i = 1; i < sMain.points.length; i++) {
      const dx = Math.abs(sMain.points[i].x - sMain.points[i - 1].x);
      const dy = Math.abs(sMain.points[i].y - sMain.points[i - 1].y);
      if ((dx > 0.01 && dy > 0.01) || (dx < 0.01 && dy < 0.01))
        err(`map-templates: 第 ${i} 段非正交横竖段`);
    }
    if (sMain.cornerRadius <= 0) err('map-templates: cornerRadius 必须 > 0');
  }

  // ── gridAnchors：数量与互斥（§4.2.2 Step5）──
  if (input.gridAnchors.length < 18)
    err(`gridAnchors: 候选 ${input.gridAnchors.length} < 18（§4.2.2 Step5）`);
  for (let i = 0; i < input.gridAnchors.length; i++) {
    for (let j = i + 1; j < input.gridAnchors.length; j++) {
      const a = input.gridAnchors[i];
      const c = input.gridAnchors[j];
      if (Math.hypot(a.x - c.x, a.y - c.y) < 130)
        err(`gridAnchors: ${a.id}/${c.id} 间距 < 130`);
    }
  }

  // ── bosses.json：C7 + C8（§6.3）──
  const bossById = new Map<string, BossDef>();
  const tierCount: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const boss of input.bosses) {
    if (bossById.has(boss.id)) err(`bosses: id 重复 ${boss.id}`);
    bossById.set(boss.id, boss);
    tierCount[boss.tier]++;
    if (boss.skills.includes('none') && boss.skills.length > 1)
      err(`bosses: ${boss.id} none 不能与其他技能共存`);
    const validSkills = new Set(['none', 'steal', 'hex', 'summon', 'shield']);
    for (const s of boss.skills) if (!validSkills.has(s)) err(`bosses: ${boss.id} 未知技能 ${s}`);
  }
  if (input.bosses.length !== 30) err(`bosses: 应 30 条，实际 ${input.bosses.length}`);
  for (let lv = 1; lv <= 30; lv++) {
    if (!input.bosses.some((x) => x.level === lv)) err(`bosses: C7 level=${lv} 缺失`);
  }
  const dupLevels = new Set<number>();
  for (const boss of input.bosses) {
    if (dupLevels.has(boss.level)) err(`bosses: C7 level=${boss.level} 重复`);
    dupLevels.add(boss.level);
  }
  for (const t of [1, 2, 3, 4, 5]) {
    if (tierCount[t] !== 6) err(`bosses: C8 第 ${t} 档 ${tierCount[t]} 人 ≠ 6`);
  }
  const bossIdiomSet = new Set(input.bosses.map((x) => x.idiom));
  if (bossIdiomSet.size !== input.bosses.length) err('bosses: 30 条成语互不重复（§5.2）');
  for (const boss of input.bosses) {
    // 需求自带冲突：§4.7.2 指定董卓=倒行逆施，而 §15.1 复用的 V1.0 词库已含该词。
    // Boss 成语仅用于图鉴/登场字幕（§5.2 注），不参与拼词判定，降级为警告。
    if (wordSet.has(boss.idiom)) warn(`bosses: ${boss.id} 成语「${boss.idiom}」与主词库重名（需求 §4.7.2 与 §15.1 的固有冲突，仅展示用）`);
  }

  // ── levels.json：V2.4.2 字段 + C1–C11/C13/C15（§6.3）──
  if (input.levels.length !== 30) err(`levels: 应 30 条，实际 ${input.levels.length}`);
  const idiomById = new Map(input.idioms.map((i) => [i.id, i]));
  const anchorById = new Map(input.gridAnchors.map((a) => [a.id, a]));
  let prevSpawnInterval = Infinity;
  for (const l of input.levels) {
    const tag = `levels[${l.level}]`;
    if (l.waves !== 20) err(`${tag}: waves=${l.waves} ≠ 20`);
    if (l.pathId !== 'S_MAIN') err(`${tag}: pathId=${l.pathId} ≠ S_MAIN`);
    // C1：格位数
    const slotsExpected = 6 + Math.floor((l.level - 1) / 6);
    if (l.gridSlots.length !== l.slots || l.slots !== slotsExpected)
      err(`${tag}: C1 gridSlots=${l.gridSlots.length} / slots=${l.slots} ≠ ${slotsExpected}`);
    // C2：间距
    for (let i = 0; i < l.gridSlots.length; i++) {
      for (let j = i + 1; j < l.gridSlots.length; j++) {
        const a = l.gridSlots[i];
        const c = l.gridSlots[j];
        if (Math.hypot(a.x - c.x, a.y - c.y) < 130) err(`${tag}: C2 格位间距 < 130`);
      }
    }
    // C3：三段各至少 1
    const segs = [0, 0, 0];
    for (const s of l.gridSlots) {
      const mid = (s.rangeCover[0] + s.rangeCover[1]) / 2;
      segs[mid < 0.33 ? 0 : mid < 0.66 ? 1 : 2]++;
    }
    if (segs.some((v) => v === 0)) err(`${tag}: C3 三段分布 ${segs.join('/')}，有段为空`);
    // C4：每批 10 字含保底成语全部字
    const checkIssue = (chars: string[], ids: string[], label: string): void => {
      if (chars.length !== 10) err(`${tag}: ${label} 字数 ${chars.length} ≠ 10`);
      const have = new Map<string, number>();
      for (const c of chars) have.set(c, (have.get(c) ?? 0) + 1);
      for (const id of ids) {
        const idiom = idiomById.get(id);
        if (!idiom) {
          err(`${tag}: ${label} 保底成语 ${id} 不在 idioms.json`);
          continue;
        }
        const need = new Map<string, number>();
        for (const c of idiom.chars) need.set(c, (need.get(c) ?? 0) + 1);
        for (const [ch, cnt] of need) if ((have.get(ch) ?? 0) < cnt) err(`${tag}: ${label} 缺保底字「${ch}」`);
      }
    };
    checkIssue(l.openingChars, l.openingIdioms, '开局');
    // C11：发字批恒 4 批（第 4/8/12/16 波清空后；第 20 波清空发 0 字直接进 Boss 过场）
    if (l.refillChars.length !== 4) err(`${tag}: C11 refillChars 应 4 批，实际 ${l.refillChars.length}`);
    l.refillChars.forEach((chars, i) => checkIssue(chars, l.refillIdioms[i], `第 ${i + 2} 批`));
    // C6：bossId 外键
    if (!bossById.has(l.bossId)) err(`${tag}: C6 bossId=${l.bossId} 不存在于 bosses.json`);
    else if (bossById.get(l.bossId)!.level !== l.level)
      err(`${tag}: bossId 与关卡号不对应`);
    // 锚点外键
    for (const s of l.gridSlots) if (!anchorById.has(s.anchorId)) err(`${tag}: 锚点 ${s.anchorId} 不存在`);
    // C9：每波恒 9 小兵 + 1 精英共 10 只，单关恒 200 只（V2.4 起与关卡号无关）
    if (l.perWave !== 10) err(`${tag}: C9 perWave=${l.perWave} ≠ 10（9 小兵 + 1 精英）`);
    if (l.monsterTotal !== 20 * 10) err(`${tag}: C9 monsterTotal=${l.monsterTotal} ≠ 200`);
    // C10：出怪间隔落在 [0.32, 0.55] 且随 n 单调不增
    if (l.spawnInterval < b.waves.spawnIntervalMinSec - 1e-9 || l.spawnInterval > b.waves.spawnIntervalBaseSec + 1e-9)
      err(`${tag}: C10 spawnInterval=${l.spawnInterval} 超出 [${b.waves.spawnIntervalMinSec},${b.waves.spawnIntervalBaseSec}]`);
    if (l.spawnInterval > prevSpawnInterval + 1e-9)
      err(`${tag}: C10 spawnInterval=${l.spawnInterval} 高于上一关 ${prevSpawnInterval}，应单调不增`);
    prevSpawnInterval = l.spawnInterval;
    // 数值公式抽查（V2.4 §4.1/§4.7.4：小兵基准 125×1.066，Boss 冻结基准 300×1.045 × 1.03 阶梯）
    const baseHpExpected = Math.round(
      b.monsterCurve.baseHp * Math.pow(b.monsterCurve.growth, l.level - 1),
    );
    if (l.baseHpPerMonster !== baseHpExpected)
      err(`${tag}: baseHpPerMonster=${l.baseHpPerMonster} ≠ ${baseHpExpected}（monsterCurve 系数）`);
    const spawnExpected =
      Math.round(
        Math.max(b.waves.spawnIntervalMinSec, b.waves.spawnIntervalBaseSec + b.waves.spawnIntervalPerLevel * (l.level - 1)) * 100,
      ) / 100;
    if (l.spawnInterval !== spawnExpected)
      err(`${tag}: spawnInterval=${l.spawnInterval} ≠ ${spawnExpected}（waves 出怪间隔公式，C10）`);
    const bossRefHp = Math.round(
      b.bossCurve.refBaseHp * Math.pow(b.bossCurve.refGrowth, l.level - 1),
    );
    const boss = bossById.get(l.bossId);
    if (boss) {
      const bossHpExpected = Math.round(bossRefHp * boss.hpMul * Math.pow(b.bossCurve.growth, l.level - 1));
      if (l.bossHp !== bossHpExpected)
        err(`${tag}: bossHp=${l.bossHp} ≠ ${bossHpExpected}（冻结基准 × hpMul × bossCurve.growth^(n−1)，§4.7.4）`);
      // C15：Boss 血量上限校验（可输出窗口 = 行走时间 + 有效守城预算 60s）
      const walkSec = l.pathLength / (l.monsterSpeed * b.monster.bossSpeedMul);
      const windowSec = walkSec + (b.baseHp + b.ad.reviveBaseHp) * (b.boss.siegeBudgetSec / b.baseHp);
      const dpsFloor = TIER_DPS_FLOOR[boss.tier];
      if (l.bossHp > dpsFloor * windowSec)
        err(`${tag}: C15 bossHp=${l.bossHp} 超出 DPS 下限 × 可输出窗口（${dpsFloor}×${windowSec.toFixed(1)}=${Math.round(dpsFloor * windowSec)}）`);
    }
    // C13：波次补给"永不空发"的构建期保证——每关可用字池 ≥ 10 个不同字
    const poolChars = Object.keys(l.charPoolWeights);
    if (poolChars.length < 10)
      err(`${tag}: C13 charPoolWeights 仅 ${poolChars.length} 个不同字（<10），第 7 级兜底可能空发`);
    if (l.bossHp < 2000) warn(`${tag}: bossHp=${l.bossHp} 偏低，请核对烘焙`);
    if (l.openingChars.some((c) => !c.trim())) err(`${tag}: openingChars 含空字`);
  }

  // C5（V2.3 修订）：每批 10 字至少含 1 个可拼成语，不再要求跨批不重复——重复仅提示
  for (const l of input.levels) {
    const all = [...l.openingIdioms, ...l.refillIdioms.flat()];
    const seen = new Set<string>();
    const dups: string[] = [];
    for (const id of all) {
      if (seen.has(id)) dups.push(id);
      seen.add(id);
    }
    if (dups.length > 0) {
      warn(`levels[${l.level}]: C5 保底成语 ${dups.length} 处重复（V2.3 起允许，仅软优选不排除）`);
    }
  }

  return { errors, warnings };
}
