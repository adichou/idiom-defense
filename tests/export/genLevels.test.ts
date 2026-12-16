import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, validateConfigs } from 'idiom-defense';
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  UnitsDef,
} from 'idiom-defense';

const CONFIG_DIR = resolve(import.meta.dirname, '../../assets/resources/config');

// 读取仓库内真实配置（lite-fs 未 mock 时透传真实 fs；用例链内装配纪律由本 helper 内置 t_mock/t_unmock）。
function f_load<T>(n: string): T {
  fs.t_mock({ exclude: [resolve(import.meta.dirname, '../..')] });
  try {
    return JSON.parse(fs.readFileSync(join(CONFIG_DIR, n), 'utf-8')) as T;
  } finally {
    fs.t_unmock();
  }
}

const idioms = f_load<IdiomDef[]>('idioms.json');
const generals = f_load<GeneralDef[]>('generals.json');
const balance = f_load<BalanceDef>('balance.json');
const levels = f_load<LevelDef[]>('levels.json');
const mapTemplates = f_load<PathTemplate[]>('map-templates.json');
const bosses = f_load<BossDef[]>('bosses.json');
const gridAnchors = f_load<GridAnchorDef[]>('gridAnchors.json');
const units = f_load<UnitsDef>('units.json');

const RAW = { idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units };

// 烘焙产物必须通过 C1–C19 全部数据契约校验（含 V2.4.2 编成/发字/攻城/兵种约束），否则运行时服务不可信（需求 §6.3）。
test('烘焙数据通过全部契约校验 C1–C19（需求 §6.3）', function testBakedDataPassesAllContracts() {
  const { errors } = validateConfigs(RAW);
  assert.deepEqual(errors, [], `校验错误: ${errors.join('; ')}`);
});

// 30 关结构公式（V2.4）：固定 20 波、每波恒 10 只、单关恒 200 只（C9）、格位 6+⌊(n−1)/6⌋、seed=n×7919 可复现。
test('30 关结构：固定 20 波 / 每波 10 只 200 只 / 格位 6–10（V2.4 §4.1/C9）', function testThirtyLevelStructureFormulas() {
  const config = new ConfigService(RAW);
  assert.equal(config.levels.length, 30, 'V2.0 固定 30 关');
  for (const l of config.levels) {
    assert.equal(l.waves, 20, `第 ${l.level} 关固定 20 波`);
    assert.equal(l.perWave, 10, `第 ${l.level} 关每波 9 小兵 + 1 精英共 10 只（C9）`);
    assert.equal(l.monsterTotal, 200, `第 ${l.level} 关总怪数恒 200（C9）`);
    assert.equal(l.slots, 6 + Math.floor((l.level - 1) / 6), `第 ${l.level} 关格位数公式`);
    assert.equal(l.gridSlots.length, l.slots, `第 ${l.level} 关 C1`);
    assert.equal(l.pathId, 'S_MAIN', `第 ${l.level} 关只用 S_MAIN 单路径`);
    assert.equal(l.gridSeed, l.level * 7919, 'seed = n × 7919 可复现');
    assert.equal(l.waveInterval, 2.5, `第 ${l.level} 关波间隔 2.5s`);
    // C10：出怪间隔落在 [0.32, 0.55] 且随 n 单调不增
    assert.ok(
      l.spawnInterval >= 0.32 && l.spawnInterval <= 0.55,
      `第 ${l.level} 关出怪间隔 ${l.spawnInterval} 应在 [0.32,0.55]（C10）`,
    );
    const expectedSpawn = Math.round(Math.max(0.32, 0.55 - 0.008 * (l.level - 1)) * 100) / 100;
    assert.equal(l.spawnInterval, expectedSpawn, `第 ${l.level} 关出怪间隔公式 0.55−0.008×(n−1)`);
  }
  assert.equal(config.levels[0].slots, 6, '第 1 关 6 格位（下限）');
  assert.equal(config.levels[29].slots, 10, '第 30 关 10 格位（上限）');
});

// C2 间距 ≥130、C3 三段分布各 ≥1、且有格位覆盖路径终点（≤260px，Boss 驻留集火位，R4 对策）。
test('格位约束 C2/C3 + 终点覆盖（需求 §4.2.2 / R4 对策）', function testSlotConstraintsAndExitCoverage() {
  const config = new ConfigService(RAW);
  const tpl = config.template(config.levels[0].pathId);
  const end = tpl.points[tpl.points.length - 1];
  for (const l of config.levels) {
    const segs = [0, 0, 0];
    for (let i = 0; i < l.gridSlots.length; i++) {
      for (let j = i + 1; j < l.gridSlots.length; j++) {
        const a = l.gridSlots[i];
        const b = l.gridSlots[j];
        assert.ok(
          Math.hypot(a.x - b.x, a.y - b.y) >= 130,
          `第 ${l.level} 关 C2 间距不足`,
        );
      }
      const mid = (l.gridSlots[i].rangeCover[0] + l.gridSlots[i].rangeCover[1]) / 2;
      segs[mid < 0.33 ? 0 : mid < 0.66 ? 1 : 2]++;
    }
    assert.ok(segs.every((v) => v >= 1), `第 ${l.level} 关 C3 三段分布 ${segs.join('/')}`);
    assert.ok(
      l.gridSlots.some((s) => Math.hypot(s.x - end.x, s.y - end.y) <= 260),
      `第 ${l.level} 关须有格位覆盖路径终点（Boss 驻留集火位）`,
    );
  }
});

// C4 发字硬保证（V2.4 节奏）：开局 + 4 批各 10 字、每批含保底成语全部字、单关正常发放总量 65 字（§4.3.1/C11）。
test('发字节奏 V2.4.2：开局 + 4 批各 10 字含保底成语、65 字守恒（C4/C11）', function testIssueHardGuarantee() {
  const config = new ConfigService(RAW);
  for (const l of levels) {
    assert.equal(l.openingChars.length, 10, `第 ${l.level} 关开局 10 字`);
    // C11：发字批恒 4 批（第 4/8/12/16 波；第 20 波清空发 0 字直接进 Boss 过场）
    assert.equal(l.refillChars.length, 4, `第 ${l.level} 关 C11 发字批应 4 批`);
    const batches: [string[], string[]][] = [
      [l.openingChars, l.openingIdioms],
      ...l.refillChars.map((c, i) => [c, l.refillIdioms[i]] as [string[], string[]]),
    ];
    for (const [chars, ids] of batches) {
      assert.equal(chars.length, 10, `第 ${l.level} 关每批 10 字`);
      const have = new Map<string, number>();
      for (const ch of chars) have.set(ch, (have.get(ch) ?? 0) + 1);
      assert.ok(ids.length >= 1, `第 ${l.level} 关每批应有保底成语`);
      for (const id of ids) {
        for (const ch of config.idiom(id).chars) {
          assert.ok((have.get(ch) ?? 0) > 0, `第 ${l.level} 关 C4 缺保底字「${ch}」`);
          have.set(ch, have.get(ch)! - 1);
        }
      }
    }
    // 65 字守恒（V2.4.1 §4.3.1）：开局 10 + 4 批 ×10 + 15 波 ×1
    const total =
      l.openingChars.length +
      l.refillChars.reduce((sum, c) => sum + c.length, 0) +
      balance.waves.waveDropWaves.length * balance.drop.waveDropCount;
    assert.equal(total, 65, `第 ${l.level} 关单关发放总量应恒 65 字`);
  }
});

// C6/C7/C8 Boss 绑定 + V2.4 冻结基准公式：30 人一一对应、bossHp 走 bossRefHp×hpMul×1.03、五档各 6 人（§4.7）。
test('Boss 绑定 C6/C7/C8：30 人一一对应、冻结基准公式、档次 6/6/6/6/6（§4.7.4）', function testBossBindingContracts() {
  const config = new ConfigService(RAW);
  const byLevel = new Map(config.bosses.map((b) => [b.level, b]));
  for (const l of config.levels) {
    const boss = byLevel.get(l.level);
    assert.ok(boss, `C7 第 ${l.level} 关 Boss 缺失`);
    assert.equal(l.bossId, boss!.id, 'C6 bossId 与关卡对应');
    // V2.4 §4.7.4：bossRefHp = round(refBaseHp×refGrowth^(n−1)) 冻结基准，bossHp = round(ref × hpMul × growth^(n−1))
    const refHp = Math.round(
      balance.bossCurve.refBaseHp * Math.pow(balance.bossCurve.refGrowth, l.level - 1),
    );
    const expectedHp = Math.round(refHp * boss!.hpMul * Math.pow(balance.bossCurve.growth, l.level - 1));
    assert.equal(l.bossHp, expectedHp, `第 ${l.level} 关 bossHp 冻结基准烘焙公式`);
  }
  const tiers = [1, 2, 3, 4, 5].map((t) => config.bosses.filter((b) => b.tier === t).length);
  assert.deepEqual(tiers, [6, 6, 6, 6, 6], 'C8 每档 6 人');
  // 档次技能表（§4.7.2）
  for (const b of config.bosses) {
    if (b.tier === 1) assert.deepEqual(b.skills, ['none'], '一档 Boss 无技能');
    if (b.tier === 2) assert.deepEqual(b.skills, ['steal'], '二档 Boss 贪腐');
    if (b.tier === 3) assert.deepEqual(b.skills, ['hex'], '三档 Boss 蛊惑');
    if (b.tier === 4) assert.deepEqual(b.skills, ['summon'], '四档 Boss 召唤');
    if (b.tier === 5) {
      assert.equal(b.skills.length, 2, '五档 Boss 技能两项');
      assert.ok(b.skills.includes('shield'), '五档必有护盾');
    }
  }
});

// C15 Boss 血量上限：bossHp ≤ 目标 DPS 下限(tier) × 可输出窗口（行走时间 + 有效守城预算 60s，§4.7.4）。
test('Boss 血量上限 C15：30 关全部不超 DPS 下限 × 可输出窗口（§4.7.4/V2.4.1）', function testBossHpWithinDpsWindow() {
  const dpsFloor: Record<number, number> = { 1: 72, 2: 111, 3: 171, 4: 263, 5: 406 };
  const bossByLevel = new Map(bosses.map((b) => [b.level, b]));
  const failures: string[] = [];
  for (const l of levels) {
    const boss = bossByLevel.get(l.level)!;
    const walkSec = l.pathLength / (l.monsterSpeed * balance.monster.bossSpeedMul);
    const windowSec =
      walkSec + (balance.baseHp + balance.ad.reviveBaseHp) * (balance.boss.siegeBudgetSec / balance.baseHp);
    const limit = dpsFloor[boss.tier] * windowSec;
    if (l.bossHp > limit) failures.push(`第 ${l.level} 关 bossHp=${l.bossHp} > ${limit.toFixed(0)}`);
  }
  assert.deepEqual(failures, [], `C15 超窗清单: ${failures.join('; ')}`);
  // 校验器对真实烘焙数据同样放行（C15 构建期断言与用例口径一致）
  assert.deepEqual(validateConfigs(RAW).errors, [], '真实配置应通过校验器');
  // 有效守城预算 = (生命上限 + 复活回血) × 攻城间隔 = 守城预算 × 1.5（§4.6.1）
  const siegeInterval = balance.boss.siegeBudgetSec / balance.baseHp;
  assert.equal(siegeInterval, 4, 'C14：攻城间隔 40 ÷ 10 = 4 秒');
  assert.equal((balance.baseHp + balance.ad.reviveBaseHp) * siegeInterval, 60, '有效守城预算应为 60 秒');
});

// C16/C17/C18 兵种唯一数据源：units.json 五小兵 + 五精英、波次编成连续覆盖 1–20、倍率守恒与素材标识。
test('兵种编成 C16/C17/C18：units.json 唯一数据源、波次计划全覆盖、倍率守恒（V2.4.2）', function testUnitContractsFromUnitsJson() {
  assert.equal(units.smallUnits.length, 5, 'C16：五种小兵');
  assert.equal(units.eliteUnits.length, 5, 'C16：五种精英');
  const ids = [...units.smallUnits, ...units.eliteUnits].map((u) => u.id);
  assert.equal(new Set(ids).size, 10, 'C16：兵种 ID 唯一');
  for (const u of [...units.smallUnits, ...units.eliteUnits]) {
    assert.ok(u.art.trim(), `C16：${u.id} 素材标识非空`);
    assert.ok(u.hpMul > 0 && u.speedMul > 0, `C18：${u.id} 倍率必须为正`);
  }
  // C17：wavePlan 连续覆盖 1–20 且无重叠，每波唯一 smallId + eliteId
  const covered = new Set<number>();
  for (const g of units.wavePlan) {
    for (let w = g.from; w <= g.to; w++) {
      assert.ok(!covered.has(w), `C17：波次 ${w} 重叠`);
      covered.add(w);
    }
  }
  for (let w = 1; w <= 20; w++) assert.ok(covered.has(w), `C17：波次 ${w} 未覆盖`);
  // 每四波换组（V2.4.2：第 5/9/13/17 波换新组，A–E 固定顺序）
  assert.deepEqual(
    units.wavePlan.map((g) => [g.group, g.from, g.to]),
    [
      ['A', 1, 4],
      ['B', 5, 8],
      ['C', 9, 12],
      ['D', 13, 16],
      ['E', 17, 20],
    ],
    '编成组应按 A–E 每四波换组',
  );
  // C18：单怪击杀窗口守恒 + 单波总血量守恒（均值 12.144，偏差 <0.01）
  const smallById = new Map(units.smallUnits.map((u) => [u.id, u]));
  const eliteById = new Map(units.eliteUnits.map((u) => [u.id, u]));
  const waveHp: number[] = [];
  for (const g of units.wavePlan) {
    const small = smallById.get(g.smallId)!;
    const elite = eliteById.get(g.eliteId)!;
    const sp = small.hpMul * small.speedMul;
    assert.ok(sp >= 0.99 && sp <= 1.01, `C18：${small.id} hpMul×speedMul=${sp.toFixed(4)} 应在 [0.99,1.01]`);
    const ep = elite.hpMul * elite.speedMul;
    assert.ok(ep >= 2.5 && ep <= 2.6, `C18：${elite.id} hpMul×speedMul=${ep.toFixed(4)} 应在 [2.50,2.60]`);
    waveHp.push(9 * small.hpMul + elite.hpMul);
  }
  const mean = waveHp.reduce((s, v) => s + v, 0) / waveHp.length;
  assert.ok(Math.abs(mean - 12.144) < 0.01, `C18：单波血量均值 ${mean.toFixed(4)} 应 ≈12.144`);
  // 校验器对真实 units.json 同样放行（C16–C18 构建期断言与用例口径一致）
  assert.deepEqual(validateConfigs(RAW).errors, [], '真实配置应通过校验器');
});

// 构建检查覆盖异常输入（V2.4.2 §6.3）：未达约束时报错说明关卡号与违反的约束，不静默通过。
test('校验失败输出关卡与违反约束（异常输入覆盖，§6.3）', function testValidationReportsLevelAndConstraint() {
  // C9：改第 5 关 perWave → 报错含关卡号与 C9
  const badLevels: LevelDef[] = levels.map((l) => (l.level === 5 ? { ...l, perWave: 3 } : l));
  const c9 = validateConfigs({ ...RAW, levels: badLevels });
  assert.ok(
    c9.errors.some((e) => e.includes('levels[5]') && e.includes('C9')),
    `应报告第 5 关 C9：${c9.errors.join('; ')}`,
  );
  // C11：发字批改回 5 批 → 报错含 C11
  const badRefill: LevelDef[] = levels.map((l) => ({
    ...l,
    refillChars: [...l.refillChars, l.refillChars[0]],
    refillIdioms: [...l.refillIdioms, l.refillIdioms[0]],
  }));
  const c11 = validateConfigs({ ...RAW, levels: badRefill });
  assert.ok(
    c11.errors.some((e) => e.includes('levels[1]') && e.includes('C11')),
    `应报告 C11 发字批数：${c11.errors.join('; ')}`,
  );
  // C15：第 30 关 Boss hpMul 抬到超窗量级（bossHp 按公式同步重烘，仅触发 C15）→ 报错含关卡号与 C15
  const fatBoss = bosses.map((b) => (b.level === 30 ? { ...b, hpMul: 150 } : b));
  const fatBoss30 = fatBoss.find((b) => b.level === 30)!;
  const badBossHp: LevelDef[] = levels.map((l) => {
    if (l.level !== 30) return l;
    const refHp = Math.round(balance.bossCurve.refBaseHp * Math.pow(balance.bossCurve.refGrowth, l.level - 1));
    return { ...l, bossHp: Math.round(refHp * fatBoss30.hpMul * Math.pow(balance.bossCurve.growth, l.level - 1)) };
  });
  const c15 = validateConfigs({ ...RAW, levels: badBossHp, bosses: fatBoss });
  assert.ok(
    c15.errors.some((e) => e.includes('levels[30]') && e.includes('C15')),
    `应报告第 30 关 C15：${c15.errors.join('; ')}`,
  );
  // C16：删一种精英 → 报错含 C16
  const c16 = validateConfigs({ ...RAW, units: { ...units, eliteUnits: units.eliteUnits.slice(0, 4) } });
  assert.ok(c16.errors.some((e) => e.includes('C16')), `应报告 C16：${c16.errors.join('; ')}`);
  // C18：破坏击杀窗口守恒 → 报错含 C18
  const stretched = units.smallUnits.map((u) => (u.id === 'S03' ? { ...u, hpMul: 1.3, speedMul: 1.3 } : u));
  const c18 = validateConfigs({ ...RAW, units: { ...units, smallUnits: stretched } });
  assert.ok(c18.errors.some((e) => e.includes('C18')), `应报告 C18：${c18.errors.join('; ')}`);
});

// 第 1 关开局 k=2 且两词均为 starMax=2 的关羽词（§4.3.2 候选 C）。
test('第 1 关：开局 2 成语均来自 starMax 武将（§4.3.2 候选 C）', function testLevel1OpeningFromStarMaxGeneral() {
  const l1 = levels[0];
  assert.equal(l1.openingIdioms.length, 2, '第 1 关开局 2 个保底成语');
  assert.equal(l1.starMax, 2, '第 1 关 starMax=2');
  assert.equal(l1.unlockGeneral, 'G_GUANYU', '第 1 关解锁关羽');
  const config = new ConfigService(RAW);
  for (const id of l1.openingIdioms) {
    const idiom = config.idiom(id);
    assert.equal(idiom.generalId, 'G_GUANYU', '第 1 关 starMax=2，仅关羽（动态 2★）可开局');
  }
});

// 升星节点（沿用 V1.0 §15.1.2）：第 6/16/23 关分别解锁周瑜/岳飞/项羽并放宽 starMax 至 3/4/5。
test('第 6/16/23 关为关羽升星节点且解锁 3★/4★/5★ 首将（沿用 V1.0 §15.1.2）', function testStarUpNodesUnlockGenerals() {
  const config = new ConfigService(RAW);
  const byNo = new Map(config.levels.map((l) => [l.level, l]));
  assert.equal(byNo.get(6)!.unlockGeneral, 'G_ZHOUYU', '第 6 关解锁周瑜');
  assert.equal(byNo.get(6)!.starMax, 3, '第 6 关 starMax 放宽到 3');
  assert.equal(byNo.get(16)!.unlockGeneral, 'G_YUEFEI', '第 16 关解锁岳飞');
  assert.equal(byNo.get(16)!.starMax, 4, '第 16 关 starMax 放宽到 4');
  assert.equal(byNo.get(23)!.unlockGeneral, 'G_XIANGYU', '第 23 关解锁项羽');
  assert.equal(byNo.get(23)!.starMax, 5, '第 23 关 starMax 放宽到 5');
});

// 收官段（26–30 关）不再引入新武将，避免终盘改变阵型理解。
test('26–30 关无新解锁武将（收官段）', function testFinalLevelsHaveNoNewGenerals() {
  const config = new ConfigService(RAW);
  for (const n of [26, 27, 28, 29, 30]) {
    assert.equal(config.levels[n - 1].unlockGeneral, null, `第 ${n} 关不应解锁武将`);
  }
});
