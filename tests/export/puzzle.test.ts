import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, GameSession, PuzzleCore, Rng } from 'idiom-defense';
import type { PuzzleDeps } from 'idiom-defense';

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
    starWeightFor: () => 2,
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

// 开局发字契约（§4.2.1 沿用）：第 1 批铺满 10 字、批次/代数初始化、运行时零随机。
test('开局发字：铺 10 字（第 1 批），运行时零随机（§4.2.1 沿用）', function testOpeningIssueFillsTenTiles() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  assert.equal(p.slots.filter((s) => s !== null).length, 10, '开局应铺 10 字');
  assert.equal(p.batchIndex, 1, '开局为第 1 批');
  assert.equal(p.generation, 1, '开局为第 1 代');
  assert.ok(p.slots.every((s) => s === null || s.generation === 1), '开局字全部标第 1 代');
});

// 三态判定：成词命中消耗全部字块、前缀保留、非法序列把尾部字退回原槽位。
test('三态判定：成词命中 / 前缀保留 / 其余退回', function testThreeStatePickOutcome() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '败']);
  assert.equal(p.pick(0).type, 'prefix', '「桃」应为前缀'); // 桃
  assert.equal(p.pick(1).type, 'prefix', '「桃园」应为前缀'); // 桃园
  assert.equal(p.pick(2).type, 'prefix', '「桃园结」应为前缀'); // 桃园结
  const hit = p.pick(3); // 桃园结义
  assert.equal(hit.type, 'hit', '「桃园结义」应命中');
  if (hit.type === 'hit') {
    assert.equal(hit.idiom.id, 'GY01', '命中 GY01');
    assert.equal(hit.summonLevel, 1, '难度① → lv1'); // 难度① → lv1
  }
  assert.equal(p.tray.length, 0, '命中后消耗全部字块');
  assert.equal(p.used.has('GY01'), true, 'GY01 应记入已用');

  assert.equal(p.pick(4).type, 'prefix', '「水」应为前缀'); // 水
  assert.equal(p.tray.length, 1, '前缀保留在拼词槽');

  const rej = p.pick(8); // 水淹刀
  assert.equal(rej.type, 'reject', '「水淹刀」应被拒绝');
  if (rej.type === 'reject') assert.equal(rej.toSlot, 8, '非法字退回原槽位 8');
  assert.equal(p.tray.length, 1, '仅退回导致未命中的字');
  assert.equal(p.slots[8]?.char, '刀', '「刀」回到槽位 8');
});

// 长短语（6 字）难度③：直接召唤 lv2（§4.5）。
test('6 字长短语：过五关斩六将 → 难度③直接 lv2（§4.5）', function testLongIdiomSummonsLevelTwo() {
  const p = f_makePuzzle({ rerollIdioms: [config.idiom('GY05'), config.idiom('GY06')] });
  p.initOpening(['过', '五', '关', '斩', '六', '将', '甲', '乙', '丙', '丁']);
  const hit = f_spell(p, '过五关斩六将', [0, 1, 2, 3, 4, 5]);
  assert.equal(hit.type, 'hit', '六字长短语应命中');
  if (hit.type === 'hit') assert.equal(hit.summonLevel, 2, '难度③直接召唤 lv2');
});

// 连击（§14.1）：连续 3 次命中触发文思泉涌，奖励召唤直接 lv2 且消耗后连击清零。
test('连击：连续 3 次命中触发文思泉涌，下一次召唤直接 lv2（§14.1）', function testComboTriggersRewardSummon() {
  const p = f_makePuzzle({ rerollIdioms: [config.idiom('GY01'), config.idiom('GY02'), config.idiom('GY04'), config.idiom('GY06')] });
  // 先拼开局批 2 词（消耗 8 字，避免后续溢出误删），再发第 2 批续拼
  p.initOpening(['桃', '园', '结', '义', '水', '淹', '七', '军', '甲', '乙']);
  const words = ['桃园结义', '水淹七军', '单刀赴会', '刮骨疗毒'];
  const findSlots = (word: string): number[] => {
    const slots: number[] = [];
    for (const ch of word) {
      const idx = p.slots.findIndex((s, i) => s !== null && s.char === ch && !slots.includes(i));
      assert.ok(idx >= 0, `缺字「${ch}」`);
      slots.push(idx);
    }
    return slots;
  };
  const r0 = f_spell(p, words[0], findSlots(words[0]));
  const r1 = f_spell(p, words[1], findSlots(words[1]));
  assert.equal(r0.type, 'hit', '第 1 词应命中');
  assert.equal(r1.type, 'hit', '第 2 词应命中');
  assert.equal(p.rewardArmed, false, '第 2 连不触发');
  p.issueBatch(['单', '刀', '赴', '会', '刮', '骨', '疗', '毒', '丙', '丁'], 9);
  const r2 = f_spell(p, words[2], findSlots(words[2]));
  assert.equal(r2.type, 'hit', '第 3 词应命中');
  assert.equal(p.rewardArmed, true, '第 3 连触发文思泉涌');
  const r3 = f_spell(p, words[3], findSlots(words[3]));
  assert.equal(r3.type, 'hit', '奖励词应命中');
  assert.equal(r3.summonLevel, 2, '奖励召唤直接 lv2');
  assert.equal(r3.comboReward, true, '奖励标记为连击奖励');
  assert.equal(p.combo, 0, '奖励消耗后连击清零');
});

// 两代滚存（§4.3.3.1）：T 批在 T/T+1 可用；发 T+2 时清除 T 残留，超容按上批溢出删除。
test('两代滚存：T 批在 T/T+1 可用，发 T+2 时清除 T 残留（§4.3.3.1）', function testTwoGenerationCarryover() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  // 消耗 4 字（拼出桃园结义）
  f_spell(p, '桃园结义', [0, 1, 2, 3]);
  assert.equal(p.slots.filter(Boolean).length, 6, '上批残留 6 字');
  // 第 2 批
  p.issueBatch(['望', '梅', '止', '渴', '割', '发', '代', '首', '老', '骥'], 101);
  assert.equal(p.generation, 2, '第 2 批进入第 2 代');
  assert.equal(p.batchIndex, 2, '批次号推进到 2');
  assert.equal(p.slots.filter(Boolean).length, 16, '6 残留 + 10 新字');
  const gen1 = p.slots.filter((s) => s?.generation === 1).length;
  const gen2 = p.slots.filter((s) => s?.generation === 2).length;
  assert.equal(gen1, 6, '上批残留保留一代');
  assert.equal(gen2, 10, '新批标记当前代');
  // 第 3 批 → 第 1 批残留回收；10 旧 + 10 新 = 20 > 18 → 溢出删上批（第 2 批）2 字
  const result = p.issueBatch(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'], 102);
  assert.equal(p.generation, 3, '第 3 批进入第 3 代');
  assert.equal(result.recycled.length, 6, '第 1 批 6 字到期回收');
  assert.equal(p.slots.filter((s) => s?.generation === 1).length, 0, '第 1 代残留清零');
  assert.equal(result.overflowDropped.length, 2, '溢出随机删上批 2 字');
  assert.equal(
    p.slots.filter((s) => s?.generation === 2).length,
    10 - result.overflowDropped.length,
    '第 2 批降为旧字保留（扣除溢出丢弃）',
  );
  assert.ok(p.slots.filter(Boolean).length <= 18, '不超容');
});

// 溢出保护（V2.2 §4.3.3.1）：>18 时删上批 ≥2 字，同 seed 同批号结果可复现。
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

// 精英掉字（§4.3.1）：掉字标当前代；满 18 格后作废。
test('精英掉字：标当前代；满 18 格作废（§4.3.1）', function testEliteDropGenerationAndFullTray() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  const r = p.eliteDrop();
  assert.equal(r.placed, true, '未满时应可掉字');
  assert.equal(p.slots.find((s) => s?.char === r.char)?.generation, p.generation, '精英掉字标当前代');
  // 填满 18
  for (let i = 0; i < 7; i++) p.eliteDrop();
  assert.equal(p.slots.filter(Boolean).length, 18, '填满 18 格');
  const full = p.eliteDrop();
  assert.equal(full.placed, false, '满槽作废');
});

// 长按弃字（§4.3.3）：无消耗释放槽位，空位不可再弃。
test('弃字：无消耗释放槽位（§4.3.3）', function testDiscardReleasesSlotFreely() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  const before = p.slots.filter(Boolean).length;
  assert.equal(p.discard(0), true, '弃字应成功');
  assert.equal(p.slots[0], null, '槽位 0 释放');
  assert.equal(p.slots.filter(Boolean).length, before - 1, '场上字数减一');
  assert.equal(p.discard(0), false, '空位不可弃');
});

// Boss 贪腐（§4.7.3）：偷字优先偷对任何成语都无用的废字。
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

// 换字（§4.3.4）：推进一代、保底高难成语字、保留上批残留、不推进批次号。
test('换字：推进一代、保底高难成语、保留上批残留（§4.3.4）', function testRerollAdvancesGenerationWithGuarantee() {
  const p = f_makePuzzle({
    rerollIdioms: [config.idiom('GY01'), config.idiom('GY06')], // 桃园结义① + 刮骨疗毒③
  });
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  f_spell(p, '桃园结义', [0, 1, 2, 3]);
  const genBefore = p.generation;
  const r = p.reroll();
  assert.ok(r, '换字应成功');
  assert.equal(p.generation, genBefore + 1, '换字同样推进一代');
  const chars = p.slots.filter((s) => s !== null).map((s) => s.char);
  for (const ch of ['刮', '骨', '疗', '毒']) {
    assert.ok(chars.includes(ch), `保底成语缺字: ${ch}`);
  }
  assert.equal(p.batchIndex, 1, '换字不推进批次号');
});

// 构建期硬保证 C4 的运行时落点：第 1 关开局字应能完整拼出全部 openingIdioms。
test('第 1 关会话：开局字可完整拼出 openingIdioms（构建期硬保证 C4）', function testLevel1SessionCanSpellOpeningIdioms() {
  const session = new GameSession(config, 1, 9000);
  const level = session.level;
  assert.equal(level.openingIdioms.length, 2, '第 1 关固定 k=2');
  for (const id of level.openingIdioms) {
    const idiom = config.idiom(id);
    const slotsUsed: number[] = [];
    let hit = false;
    for (const ch of idiom.chars) {
      const idx = session.puzzle.slots.findIndex((s, i) => s !== null && s.char === ch && !slotsUsed.includes(i));
      assert.ok(idx >= 0, `开局字缺「${ch}」`);
      slotsUsed.push(idx);
      const r = session.pickChar(idx);
      if (r.type === 'hit') hit = true;
    }
    assert.ok(hit, `开局成语 ${idiom.word} 应命中`);
  }
});

// 废字替换（2026-11-24 测试反馈）：已拼出成语的专属字不再投放，换为未用成语缺失字。
test('废字替换：已拼出成语的专属字不再重复投放，换为未用成语缺失字（2026-11-24 测试反馈）', function testDeadTileReplacementSwapsUsedIdiomChars() {
  const p = f_makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  f_spell(p, '桃园结义', [0, 1, 2, 3]);
  const r = p.issueBatch(['桃', '园', '结', '义', '甲', '乙', '丙', '丁', '戊', '己'], 11);
  const chars = r.placed.map((t) => t.char);
  assert.equal(chars.length, 10, '投放字数不变');
  for (const c of '桃园结义') {
    assert.ok(!chars.includes(c), `已用成语专属字「${c}」不应再次投放`);
  }
  for (const c of '刮骨疗毒') {
    assert.ok(chars.includes(c), `未用成语缺失字「${c}」应补入本批`);
  }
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

// 废字替换的保底落点：批内保底成语缺字时自动补齐（§4.3.2 硬保证的运行时落点）。
test('废字替换：批内保底成语缺字时自动补齐（§4.3.2 硬保证的运行时落点）', function testDeadTileReplacementFillsGuaranteeChars() {
  const p = f_makePuzzle();
  p.initOpening(['火', '烧', '连', '营', '甲', '乙', '丙', '丁', '戊', '己']);
  const r = p.issueBatch(['桃', '园', '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'], 13);
  const chars = r.placed.map((t) => t.char);
  for (const c of '桃园结义') {
    assert.ok(chars.includes(c), `保底成语字「${c}」应完整投放`);
  }
});

// 精英掉字抽池（2026-11-24 测试反馈）：只从「未使用成语所需」的字中抽取。
test('精英掉字：只从"未使用成语所需"的字中抽取（2026-11-24 测试反馈）', function testEliteDropDrawsFromUnusedIdiomChars() {
  const p = f_makePuzzle({
    charPoolWeights: { 桃: 4, 园: 4, 结: 4, 义: 4, 刮: 1, 骨: 1, 疗: 1, 毒: 1 },
  });
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  f_spell(p, '桃园结义', [0, 1, 2, 3]);
  // 剩余 6 格全部用于掉字，验证掉的字始终属于未使用成语（GY06 刮骨疗毒）
  for (let i = 0; i < 6; i++) {
    const drop = p.eliteDrop();
    assert.ok(drop.placed, '槽位未满时应可掉字');
    assert.ok('刮骨疗毒'.includes(drop.char!), `掉字「${drop.char}」应属于未使用成语`);
  }
});
