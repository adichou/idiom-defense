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

// 烘焙产物必须通过 C1–C8 全部数据契约校验，否则运行时服务不可信（需求 §6.3）。
test('烘焙数据通过全部契约校验 C1–C8（需求 §6.3）', function testBakedDataPassesAllContracts() {
  const { errors } = validateConfigs({
    idioms,
    generals,
    balance,
    levels,
    mapTemplates,
    bosses,
    gridAnchors,
  });
  assert.deepEqual(errors, [], `校验错误: ${errors.join('; ')}`);
});

// 30 关结构公式：固定 20 波、perWave = 2+⌈n/7⌉、格位 6+⌊(n−1)/6⌋、seed=n×7919 可复现（需求 §4.1）。
test('30 关结构：固定 20 波 / perWave 公式 / 格位 6–10（需求 §4.1）', function testThirtyLevelStructureFormulas() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
  assert.equal(config.levels.length, 30, 'V2.0 固定 30 关');
  for (const l of config.levels) {
    const perWave = 2 + Math.ceil(l.level / 7);
    assert.equal(l.waves, 20, `第 ${l.level} 关固定 20 波`);
    assert.equal(l.perWave, perWave, `第 ${l.level} 关 perWave 应符合 2+⌈n/7⌉`);
    assert.equal(l.monsterTotal, 20 * perWave, `第 ${l.level} 关总怪数 = 波数×每波`);
    assert.equal(l.slots, 6 + Math.floor((l.level - 1) / 6), `第 ${l.level} 关格位数公式`);
    assert.equal(l.gridSlots.length, l.slots, `第 ${l.level} 关 C1`);
    assert.equal(l.pathId, 'S_MAIN', `第 ${l.level} 关只用 S_MAIN 单路径`);
    assert.equal(l.gridSeed, l.level * 7919, 'seed = n × 7919 可复现');
    assert.equal(l.waveInterval, 2.5, `第 ${l.level} 关波间隔 2.5s`);
  }
  assert.equal(config.levels[0].slots, 6, '第 1 关 6 格位（下限）');
  assert.equal(config.levels[29].slots, 10, '第 30 关 10 格位（上限）');
});

// C2 间距 ≥130、C3 三段分布各 ≥1、且有格位覆盖路径终点（≤260px，Boss 驻留集火位，R4 对策）。
test('格位约束 C2/C3 + 终点覆盖（需求 §4.2.2 / R4 对策）', function testSlotConstraintsAndExitCoverage() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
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

// C4/C5 发字硬保证：每批 10 字包含保底成语的全部字（逐关逐批），除第 1 关外保底成语不重复（§4.3.2）。
test('发字硬保证 C4/C5：每批 10 字含保底成语全字、尽量不重复（§4.3.2）', function testIssueHardGuarantee() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
  for (const l of levels) {
    const batches: [string[], string[]][] = [
      [l.openingChars, l.openingIdioms],
      ...l.refillChars.map((c, i) => [c, l.refillIdioms[i]] as [string[], string[]]),
    ];
    for (const [chars, ids] of batches) {
      assert.equal(chars.length, 10, `第 ${l.level} 关每批 10 字`);
      const have = new Map<string, number>();
      for (const ch of chars) have.set(ch, (have.get(ch) ?? 0) + 1);
      for (const id of ids) {
        for (const ch of config.idiom(id).chars) {
          assert.ok((have.get(ch) ?? 0) > 0, `第 ${l.level} 关 C4 缺保底字「${ch}」`);
          have.set(ch, have.get(ch)! - 1);
        }
      }
    }
    // C5：除第 1 关（候选池 5 < 7）外不重复
    const all = [...l.openingIdioms, ...l.refillIdioms.flat()];
    if (l.level > 1) {
      assert.equal(new Set(all).size, all.length, `第 ${l.level} 关 C5 保底成语重复`);
    }
  }
});

// C6/C7/C8 Boss 绑定：30 人一一对应、bossHp 烘焙公式一致、五档各 6 人且技能按档次表（§4.7）。
test('Boss 绑定 C6/C7/C8：30 人一一对应、档次 6/6/6/6/6（§4.7）', function testBossBindingContracts() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
  const byLevel = new Map(config.bosses.map((b) => [b.level, b]));
  for (const l of config.levels) {
    const boss = byLevel.get(l.level);
    assert.ok(boss, `C7 第 ${l.level} 关 Boss 缺失`);
    assert.equal(l.bossId, boss!.id, 'C6 bossId 与关卡对应');
    const expectedHp = Math.round(
      config.balance.monsterCurve.baseHp *
        Math.pow(config.balance.monsterCurve.growth, l.level - 1) *
        boss!.hpMul *
        Math.pow(config.balance.monsterCurve.bossGrowth, l.level - 1),
    );
    assert.equal(l.bossHp, expectedHp, `第 ${l.level} 关 bossHp 烘焙公式`);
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

// 第 1 关开局 k=2 且两词均为 starMax=2 的关羽词（§4.3.2 候选 C）。
test('第 1 关：开局 2 成语均来自 starMax 武将（§4.3.2 候选 C）', function testLevel1OpeningFromStarMaxGeneral() {
  const l1 = levels[0];
  assert.equal(l1.openingIdioms.length, 2, '第 1 关开局 2 个保底成语');
  assert.equal(l1.starMax, 2, '第 1 关 starMax=2');
  assert.equal(l1.unlockGeneral, 'G_GUANYU', '第 1 关解锁关羽');
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
  for (const id of l1.openingIdioms) {
    const idiom = config.idiom(id);
    assert.equal(idiom.generalId, 'G_GUANYU', '第 1 关 starMax=2，仅关羽（动态 2★）可开局');
  }
});

// 升星节点（沿用 V1.0 §15.1.2）：第 6/16/23 关分别解锁周瑜/岳飞/项羽并放宽 starMax 至 3/4/5。
test('第 6/16/23 关为关羽升星节点且解锁 3★/4★/5★ 首将（沿用 V1.0 §15.1.2）', function testStarUpNodesUnlockGenerals() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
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
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
  for (const n of [26, 27, 28, 29, 30]) {
    assert.equal(config.levels[n - 1].unlockGeneral, null, `第 ${n} 关不应解锁武将`);
  }
});
