import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, PuzzleCore, Rng } from 'idiom-defense';
import type { PuzzleDeps, UnitsDef } from 'idiom-defense';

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

const config = new ConfigService({
  idioms: f_load('idioms.json'),
  generals: f_load('generals.json'),
  balance: f_load('balance.json'),
  levels: f_load('levels.json'),
  mapTemplates: f_load('map-templates.json'),
  bosses: f_load('bosses.json'),
  gridAnchors: f_load('gridAnchors.json'),
  units: f_load<UnitsDef>('units.json'),
});

// 构造指定字池/保底词的拼词器（可覆盖依赖项）。
function f_makePuzzle(overrides: Partial<PuzzleDeps> = {}): PuzzleCore {
  return new PuzzleCore({
    idiomByWord: config.idiomMap,
    prefixes: config.prefixes,
    rerollIdioms: [config.idiom('GY01'), config.idiom('GY06')],
    charPoolWeights: { 桃: 1, 园: 1, 结: 1, 义: 1 },
    drop: config.balance.drop,
    combo: config.balance.combo,
    isStarMaxIdiom: () => true,
    isHandFull: () => false,
    rng: new Rng(42),
    ...overrides,
  });
}

// 依槽位序列逐字选字拼词，返回最后一次 pick 的结果。
function f_spell(p: PuzzleCore, word: string, slots: number[]): ReturnType<PuzzleCore['pick']> {
  let last: ReturnType<PuzzleCore['pick']> | null = null;
  for (let i = 0; i < word.length; i++) {
    last = p.pick(slots[i]);
    if (last.type !== 'prefix') break;
  }
  return last!;
}

// 长短语（6 字）难度③：直接召唤 lv2（§4.5）；长短语无任何保底关卡、字块随机不可稳定触发，页面不可测。
test('6 字长短语：过五关斩六将 → 难度③直接 lv2（§4.5）', function testLongIdiomSummonsLevelTwo() {
  const p = f_makePuzzle({ rerollIdioms: [config.idiom('GY05'), config.idiom('GY06')] });
  p.initOpening(['过', '五', '关', '斩', '六', '将', '甲', '乙', '丙', '丁']);
  const hit = f_spell(p, '过五关斩六将', [0, 1, 2, 3, 4, 5]);
  assert.equal(hit.type, 'hit', '六字长短语应命中');
  if (hit.type === 'hit') assert.equal(hit.summonLevel, 2, '难度③直接召唤 lv2');
});

// 溢出保护（V2.2 §4.3.3.1）：>18 时删上批 ≥2 字，同 seed 同批号结果可复现；seed 断言不可 UI 观察
//（超容 toast「随机丢弃上批 N 字」已在 tests/ui 批次经济用例附带观察）。
test('溢出保护：>18 时随机删上批 2 字，seed 可复现（V2.2 §4.3.3.1）', function testOverflowDeterministicBySeed() {
  const build = (): PuzzleCore => {
    const p = f_makePuzzle();
    p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
    p.issueBatch(['望', '梅', '止', '渴', '割', '发', '代', '首', '老', '骥'], 7); // 8 残留 + 10 = 18
    return p;
  };
  const p = build();
  assert.equal(p.slots.filter(Boolean).length, 18, '铺垫后恰为 18 字');
  const r1 = p.issueBatch(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'], 55);
  // 18 + 10 > 18 → 删上批(gen2) 2 字 + 仍超时继续按废字/最老补足
  assert.ok(r1.overflowDropped.length >= 2, `溢出丢弃 ${r1.overflowDropped.length} ≥ 2`);
  assert.ok(p.slots.filter(Boolean).length <= 18, '回收后不超容');
  // 可复现：同 seed 同结果
  const q = build();
  const r2 = q.issueBatch(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'], 55);
  assert.deepEqual(
    r1.overflowDropped.map((t) => t.char),
    r2.overflowDropped.map((t) => t.char),
    'seed=关卡+批号 的丢弃结果一致',
  );
});

// Boss 贪腐（§4.7.3）：偷字优先偷对任何成语都无用的废字——选择逻辑为内核行为，UI 只能观察偷字发生。
test('Boss 贪腐：优先偷废字（§4.7.3）', function testBossStealPrefersDeadTiles() {
  const p = f_makePuzzle();
  // 只留无法参与任何成语的字
  p.initOpening(['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']);
  const dead = p.computeDeadUids();
  assert.equal(dead.length, 10, '全部为废字');
  const stolen = p.steal(2);
  assert.equal(stolen.length, 2, '偷走 2 个字');
  assert.equal(p.slots.filter(Boolean).length, 8, '场上剩 8 字');
});

// 废字替换边界：成语全部拼出、无字可换时批内字保持原样。
test('废字替换：无可换字（成语全部拼出）时保留原字', function testDeadTileReplacementKeepsCharsWhenNoSwap() {
  const p = f_makePuzzle({ rerollIdioms: [config.idiom('GY01')] });
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  f_spell(p, '桃园结义', [0, 1, 2, 3]);
  const r = p.issueBatch(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'], 12);
  assert.deepEqual(
    r.placed.map((t) => t.char),
    ['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'],
    '无未用成语时批内字保持不变',
  );
});

// 波次补给取字（V2.4 §4.3.2）：优先"补缺"——槽内差 1 字成词时直接给那个缺字（V2.4 取消死亡掉落，
// 原"精英掉字只从未使用成语所需字中抽取"的取字偏好由波次补缺的同语义断言承接）；需定制字池权重，页面无法构造。
test('波次补给：补缺优先，差 1 字成词即给缺字（V2.4 §4.3.2）', function testWaveDropFillsGapFirst() {
  const p = f_makePuzzle({
    charPoolWeights: { 桃: 4, 园: 4, 结: 4, 义: 4, 刮: 1, 骨: 1, 疗: 1, 毒: 1 },
  });
  // 槽内已有 刮/骨/疗（差「毒」1 字成词 GY06 刮骨疗毒），补给应直接给缺字
  p.initOpening(['刮', '骨', '疗', '火', '烧', '连', '营', '甲', '乙', '丙']);
  const drop = p.waveDrop(5, 77);
  assert.equal(drop.placed, true, '槽位未满时应可补给');
  assert.equal(drop.char, '毒', `补缺应给缺字「毒」（实际 ${drop.char}）`);
});

// 波次清空补给（V2.4.1 §4.3.1）：1 字标当前代；满 18 格后作废（不再有死亡掉落，
// 原"精英掉字满槽作废"分支由波次补给的同语义断言承接；补字标记当前代同时在此核对）。
test('波次补给：标当前代；满 18 格作废（V2.4.1）', function testWaveDropGenerationAndFullTray() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  const r = p.waveDrop(1, 100);
  assert.equal(r.placed, true, '未满时应可补给');
  assert.equal(p.slots.find((s) => s?.char === r.char)?.generation, p.generation, '波次补给标当前代');
  // 填满 18
  for (let i = 0; i < 8; i++) p.waveDrop(2 + i, 100 + i);
  assert.equal(p.slots.filter(Boolean).length, 18, '填满 18 格');
  const full = p.waveDrop(20, 999);
  assert.equal(full.placed, false, '满槽作废');
});
