import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { applyLevelUp, ConfigService } from 'idiom-defense';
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

// 关羽动态星级查表：2★→5★ 固定 2/2/3/4/5，攻击力 40/60/80/100，5★ 射程 280（沿用 V1.0 §15.1.1）。
test('关羽动态星级：2★→5★ 攻击力查表（沿用 V1.0 §15.1.1）', function testGuanyuDynamicStarLookup() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const gy = config.general('G_GUANYU');
  assert.equal(config.resolveStar(gy, 1), 2, '关卡 1 时关羽为 2★');
  assert.equal(config.resolveStar(gy, 5), 2, '关卡 5 时关羽仍为 2★');
  assert.equal(config.resolveStar(gy, 6), 3, '关卡 6 时关羽升 3★');
  assert.equal(config.resolveStar(gy, 16), 4, '关卡 16 时关羽升 4★');
  assert.equal(config.resolveStar(gy, 23), 5, '关卡 23 时关羽升 5★');
  assert.equal(config.resolveStats(gy, 1).atk, 40, '2★ 关羽攻击 40');
  assert.equal(config.resolveStats(gy, 6).atk, 60, '3★ 关羽攻击 60');
  assert.equal(config.resolveStats(gy, 16).atk, 80, '4★ 关羽攻击 80');
  assert.equal(config.resolveStats(gy, 23).atk, 100, '5★ 关羽攻击 100');
  assert.equal(config.resolveStats(gy, 23).range, 280, '5★ 关羽射程 280');
});

// 5★ 关羽升阶曲线（V2.0 §4.5）：攻击 100→140→224，暴击 6%→26%→56%，攻速按配置乘积逼近。
test('5★ 关羽升阶曲线：100→140→224 / 6%→26%→56%（V2.0 §4.5）', function testFiveStarLevelUpCurve() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const gy = config.general('G_GUANYU');
  const lv1 = config.resolveStats(gy, 23, 1);
  const lv2 = config.resolveStats(gy, 23, 2);
  const lv3 = config.resolveStats(gy, 23, 3);
  assert.equal(lv1.atk, 100, '1 阶攻击 100');
  assert.equal(lv2.atk, 140, '2 阶攻击 140');
  assert.equal(lv3.atk, 224, '3 阶攻击 224');
  assert.equal(lv1.critRate, 0.06, '1 阶暴击 6%');
  assert.equal(lv2.critRate, 0.26, '2 阶暴击 26%');
  assert.equal(lv3.critRate, 0.56, '3 阶暴击 56%');
  assert.ok(Math.abs(lv2.atkSpeed - 1.265) < 1e-9, '2 阶攻速应为 1.265');
  assert.ok(Math.abs(lv3.atkSpeed - 1.518) < 1e-9, '3 阶攻速应为 1.518');
});

// 2★ 陆逊（法术型）升阶曲线：攻击 40→89.6，弹道 spell、射程 300（V2.0 §4.5）。
test('2★ 陆逊（法术型）：40→56→89.6（V2.0 §4.5）', function testLuxunSpellCurve() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const lx = config.general('G_LUXUN');
  const lv1 = config.resolveStats(lx, 2, 1);
  const lv3 = config.resolveStats(lx, 2, 3);
  assert.equal(lv1.atk, 40, '陆逊 1 阶攻击 40');
  assert.equal(lv1.projectileType, 'spell', '陆逊为法术弹道');
  assert.equal(lv1.range, 300, '陆逊射程 300');
  assert.ok(Math.abs(lv3.atk - 89.6) < 1e-9, '3 阶攻击应为 89.6');
  assert.ok(Math.abs(lv3.atkSpeed - 1.22 * 1.15 * 1.2) < 1e-9, '3 阶攻速应为配置乘积 1.22×1.15×1.2');
});

// 固定星级武将的属性只由星级决定，与关卡/升阶无关。
test('固定星级武将属性由星级唯一确定', function testFixedStarStatsDeterminedByStarOnly() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const zy = config.resolveStats(config.general('G_ZHOUYU'), 6, 1);
  assert.equal(zy.atk, 60, '周瑜 6★ 攻击 60');
  assert.equal(zy.critRate, 0.05, '周瑜 6★ 暴击 5%');
  assert.ok(Math.abs(zy.atkSpeed - 1.2) < 1e-9, '周瑜 6★ 攻速 1.2');
  assert.equal(zy.range, 305, '周瑜 6★ 射程 305');
});

// 广告升阶的暴击率加成应在 75% 上限处截断（V2.0 §4.5）。
test('暴击率上限 75% 截断（V2.0 §4.5）', function testCritRateCapClampedAt75() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const base = {
    generalId: 'X', name: 'X', level: 1, star: 5 as const,
    atk: 1, critRate: 0.7, atkSpeed: 1, range: 1, projectileType: 'melee' as const,
  };
  const up = applyLevelUp(base, config.balance.levelUp, 1);
  assert.equal(up.critRate, 0.75, '升阶后暴击率应截断在 75% 上限');
});

// 怪物曲线烘焙公式（V2.4.2 §4.1）：血量 round(125×1.066^(n−1))、速度 43→78 线性、出怪间隔 max(0.32, 0.55−0.008×(n−1)) 保留 2 位小数。
test('怪物曲线烘焙：round(base × growth^(n−1))，速度 43→78 线性（V2.4 §4.1 公式结构）', function testMonsterCurveBakingFormula() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const curve = config.balance.monsterCurve;
  for (const l of config.levels) {
    const expectedHp = Math.round(curve.baseHp * Math.pow(curve.growth, l.level - 1));
    assert.equal(l.baseHpPerMonster, expectedHp, `第 ${l.level} 关怪物血量烘焙`);
    const expectedSpeed = Math.round(43 + (35 * (l.level - 1)) / 29);
    assert.equal(l.monsterSpeed, expectedSpeed, `第 ${l.level} 关怪速烘焙`);
    // V2.4：出怪间隔 0.55→0.32，保留 2 位小数（C10 区间与单调性由 genLevels 分区校验）
    const expectedSpawn = Math.round(
      Math.max(
        config.balance.waves.spawnIntervalMinSec,
        config.balance.waves.spawnIntervalBaseSec + config.balance.waves.spawnIntervalPerLevel * (l.level - 1),
      ) * 100,
    ) / 100;
    assert.equal(l.spawnInterval, expectedSpawn, `第 ${l.level} 关出怪间隔烘焙`);
  }
  assert.equal(config.levels[0].spawnInterval, 0.55, '第 1 关出怪间隔 0.55（V2.4）');
  assert.equal(config.levels[29].spawnInterval, 0.32, '第 30 关出怪间隔 0.32 下限（V2.4）');
  assert.equal(config.levels[0].monsterSpeed, 43, '第 1 关怪速 43');
  assert.equal(config.levels[29].monsterSpeed, 78, '第 30 关怪速 78');
});

// 词库前缀索引必须覆盖长短语的全部中间态，完整词在成语映射中（过五关斩六将）。
test('词库前缀集合覆盖长短语中间态（过五关斩六将）', function testPrefixSetCoversLongIdiomPrefixes() {
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors, units });
  const p = config.prefixes;
  for (const part of ['过', '过五', '过五关', '过五关斩', '过五关斩六']) {
    assert.ok(p.has(part), `前缀缺失: ${part}`);
  }
  assert.ok(config.idiomMap.has('过五关斩六将'), '完整词「过五关斩六将」应在成语映射中');
});
