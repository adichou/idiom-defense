/**
 * 配置数据校验器（纯 TS）—— V2.0 §5 / §6.3 硬约束 C1–C8 + 数据契约抽查。
 * 构建期（tools/validateConfigs.ts）与运行时 Boot 共用，保证烘焙数据始终满足需求契约。
 * 生成失败必须报错，不得静默降级（§6.3）。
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
} from './types';

export interface ValidationReport {
  errors: string[];
  warnings: string[];
}

export interface ValidateInput {
  idioms: IdiomDef[];
  generals: GeneralDef[];
  balance: BalanceDef;
  levels: LevelDef[];
  mapTemplates: PathTemplate[];
  bosses: BossDef[];
  gridAnchors: GridAnchorDef[];
}

const STAR_KEYS: StarKey[] = ['2', '3', '4', '5'];
const EXPECTED_STAR_COUNT: Record<Star, number> = { 2: 3, 3: 7, 4: 7, 5: 3 };

export function validateConfigs(input: ValidateInput): ValidationReport {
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

  // ── balance.json：V2 关键数值抽查（防漏配，A10）──
  const b = input.balance;
  // §12-Q3：基地生命允许 8/10 两档（校准后取 10，见 verification-report）
  if (b.baseHp !== 8 && b.baseHp !== 10) err(`balance: baseHp=${b.baseHp}，允许 8 或 10（§4.1/§12-Q3）`);
  if (b.drop.normalRate !== 0) err(`balance: drop.normalRate=${b.drop.normalRate}，V2.0 取消普通怪掉字（§5.3 注）`);
  if (b.drop.slotCapacity !== 18) err(`balance: slotCapacity=${b.drop.slotCapacity}，V2.0 为 18 格（§4.3.3.2）`);
  if (b.waves.count !== 20) err(`balance: waves.count=${b.waves.count}，V2.0 固定 20 波（§4.1）`);
  if (b.refill.everyNWaves !== 4) err(`balance: refill.everyNWaves=${b.refill.everyNWaves}，V2.0 为 4（§4.3）`);
  if (b.stamina.recoverSeconds !== 480) warn(`balance: stamina.recoverSeconds=${b.stamina.recoverSeconds}（V2.0：480）`);
  if (b.ad.reviveBaseHp !== 4) err(`balance: reviveBaseHp=${b.ad.reviveBaseHp}，V2.0 复活恢复至 4（§4.6）`);
  for (const k of STAR_KEYS) {
    if (!(k in b.starAtk) || !(k in b.starRangeCharge)) err(`balance: 星级表缺 ${k}★`);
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

  // ── levels.json：V2 字段 + C1–C6（§6.3）──
  if (input.levels.length !== 30) err(`levels: 应 30 条，实际 ${input.levels.length}`);
  const idiomById = new Map(input.idioms.map((i) => [i.id, i]));
  const anchorById = new Map(input.gridAnchors.map((a) => [a.id, a]));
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
    if (l.refillChars.length !== 5) err(`${tag}: refillChars 应 5 批，实际 ${l.refillChars.length}`);
    l.refillChars.forEach((chars, i) => checkIssue(chars, l.refillIdioms[i], `第 ${i + 2} 批`));
    // C6：bossId 外键
    if (!bossById.has(l.bossId)) err(`${tag}: C6 bossId=${l.bossId} 不存在于 bosses.json`);
    else if (bossById.get(l.bossId)!.level !== l.level)
      err(`${tag}: bossId 与关卡号不对应`);
    // 锚点外键
    for (const s of l.gridSlots) if (!anchorById.has(s.anchorId)) err(`${tag}: 锚点 ${s.anchorId} 不存在`);
    // 数值公式抽查（§4.1）
    const perWaveExpected = 2 + Math.ceil(l.level / 7);
    if (l.perWave !== perWaveExpected) err(`${tag}: perWave=${l.perWave} ≠ ${perWaveExpected}`);
    if (l.monsterTotal !== 20 * perWaveExpected) err(`${tag}: monsterTotal 公式不符`);
    if (l.bossHp < 2000) warn(`${tag}: bossHp=${l.bossHp} 偏低，请核对烘焙`);
    if (l.openingChars.some((c) => !c.trim())) err(`${tag}: openingChars 含空字`);
  }

  // C5：同一关 6 次发字的保底成语不重复（池不足时允许最小必要重复，§4.3.2 步骤 7）
  for (const l of input.levels) {
    const all = [...l.openingIdioms, ...l.refillIdioms.flat()];
    const seen = new Set<string>();
    const dups: string[] = [];
    for (const id of all) {
      if (seen.has(id)) dups.push(id);
      seen.add(id);
    }
    if (dups.length > 0) {
      const poolSize = input.idioms.filter(
        (i) =>
          i.difficulty <= 2 &&
          generalById.get(i.generalId)!.unlockLevel <= l.level,
      ).length;
      // 池不足以供 7 次发字（开局 2 + 波次 5）时允许最小必要重复，否则报错
      if (poolSize < all.length)
        warn(`levels[${l.level}]: C5 池仅 ${poolSize} 条 < ${all.length} 次所需，${dups.length} 处重复为兜底`);
      else err(`levels[${l.level}]: C5 保底成语重复 ${dups.join(',')}（池 ${poolSize} 足够）`);
    }
  }

  return { errors, warnings };
}
