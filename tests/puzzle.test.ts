import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import { GameSession } from '../assets/scripts/battle/GameSession';
import { PuzzleCore, PuzzleDeps } from '../assets/scripts/puzzle/PuzzleCore';
import { Rng } from '../assets/scripts/core/rng';

const CONFIG_DIR = path.resolve(import.meta.dirname, '../assets/resources/config');
const load = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, n), 'utf-8')) as T;

const config = new ConfigService({
  idioms: load('idioms.json'),
  generals: load('generals.json'),
  balance: load('balance.json'),
  levels: load('levels.json'),
  mapTemplates: load('map-templates.json'),
  bosses: load('bosses.json'),
  gridAnchors: load('gridAnchors.json'),
});

function makePuzzle(overrides: Partial<PuzzleDeps> = {}): PuzzleCore {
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

function spell(p: PuzzleCore, word: string, slots: number[]): ReturnType<PuzzleCore['pick']> {
  let last: ReturnType<PuzzleCore['pick']> | null = null;
  for (let i = 0; i < word.length; i++) {
    last = p.pick(slots[i]);
    if (last.type !== 'prefix') break;
  }
  return last!;
}

test('开局发字：铺 10 字（第 1 批），运行时零随机（§4.2.1 沿用）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  assert.equal(p.slots.filter((s) => s !== null).length, 10);
  assert.equal(p.batchIndex, 1);
  assert.equal(p.generation, 1);
  assert.ok(p.slots.every((s) => s === null || s.generation === 1));
});

test('三态判定：成词命中 / 前缀保留 / 其余退回', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '败']);
  assert.equal(p.pick(0).type, 'prefix'); // 桃
  assert.equal(p.pick(1).type, 'prefix'); // 桃园
  assert.equal(p.pick(2).type, 'prefix'); // 桃园结
  const hit = p.pick(3); // 桃园结义
  assert.equal(hit.type, 'hit');
  if (hit.type === 'hit') {
    assert.equal(hit.idiom.id, 'GY01');
    assert.equal(hit.summonLevel, 1); // 难度① → lv1
  }
  assert.equal(p.tray.length, 0, '命中后消耗全部字块');
  assert.equal(p.used.has('GY01'), true);

  assert.equal(p.pick(4).type, 'prefix'); // 水
  assert.equal(p.tray.length, 1);

  const rej = p.pick(8); // 水淹刀
  assert.equal(rej.type, 'reject');
  if (rej.type === 'reject') assert.equal(rej.toSlot, 8);
  assert.equal(p.tray.length, 1, '仅退回导致未命中的字');
  assert.equal(p.slots[8]?.char, '刀');
});

test('6 字长短语：过五关斩六将 → 难度③直接 lv2（§4.5）', () => {
  const p = makePuzzle({ rerollIdioms: [config.idiom('GY05'), config.idiom('GY06')] });
  p.initOpening(['过', '五', '关', '斩', '六', '将', '甲', '乙', '丙', '丁']);
  const hit = spell(p, '过五关斩六将', [0, 1, 2, 3, 4, 5]);
  assert.equal(hit.type, 'hit');
  if (hit.type === 'hit') assert.equal(hit.summonLevel, 2);
});

test('连击：连续 3 次命中触发文思泉涌，下一次召唤直接 lv2（§14.1）', () => {
  const p = makePuzzle({ rerollIdioms: [config.idiom('GY01'), config.idiom('GY02'), config.idiom('GY04'), config.idiom('GY06')] });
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
  const r0 = spell(p, words[0], findSlots(words[0]));
  const r1 = spell(p, words[1], findSlots(words[1]));
  assert.equal(r0.type, 'hit');
  assert.equal(r1.type, 'hit');
  assert.equal(p.rewardArmed, false, '第 2 连不触发');
  p.issueBatch(['单', '刀', '赴', '会', '刮', '骨', '疗', '毒', '丙', '丁'], 9);
  const r2 = spell(p, words[2], findSlots(words[2]));
  assert.equal(r2.type, 'hit');
  assert.equal(p.rewardArmed, true, '第 3 连触发文思泉涌');
  const r3 = spell(p, words[3], findSlots(words[3]));
  assert.equal(r3.type, 'hit');
  assert.equal(r3.summonLevel, 2, '奖励召唤直接 lv2');
  assert.equal(r3.comboReward, true);
  assert.equal(p.combo, 0, '奖励消耗后连击清零');
});

test('两代滚存：T 批在 T/T+1 可用，发 T+2 时清除 T 残留（§4.3.3.1）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  // 消耗 4 字（拼出桃园结义）
  spell(p, '桃园结义', [0, 1, 2, 3]);
  assert.equal(p.slots.filter(Boolean).length, 6, '上批残留 6 字');
  // 第 2 批
  p.issueBatch(['望', '梅', '止', '渴', '割', '发', '代', '首', '老', '骥'], 101);
  assert.equal(p.generation, 2);
  assert.equal(p.batchIndex, 2);
  assert.equal(p.slots.filter(Boolean).length, 16, '6 残留 + 10 新字');
  const gen1 = p.slots.filter((s) => s?.generation === 1).length;
  const gen2 = p.slots.filter((s) => s?.generation === 2).length;
  assert.equal(gen1, 6, '上批残留保留一代');
  assert.equal(gen2, 10, '新批标记当前代');
  // 第 3 批 → 第 1 批残留回收；10 旧 + 10 新 = 20 > 18 → 溢出删上批（第 2 批）2 字
  const result = p.issueBatch(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'], 102);
  assert.equal(p.generation, 3);
  assert.equal(result.recycled.length, 6, '第 1 批 6 字到期回收');
  assert.equal(p.slots.filter((s) => s?.generation === 1).length, 0);
  assert.equal(result.overflowDropped.length, 2, '溢出随机删上批 2 字');
  assert.equal(
    p.slots.filter((s) => s?.generation === 2).length,
    10 - result.overflowDropped.length,
    '第 2 批降为旧字保留（扣除溢出丢弃）',
  );
  assert.ok(p.slots.filter(Boolean).length <= 18, '不超容');
});

test('溢出保护：>18 时随机删上批 2 字，seed 可复现（V2.2 §4.3.3.1）', () => {
  const build = (): PuzzleCore => {
    const p = makePuzzle();
    p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
    p.issueBatch(['望', '梅', '止', '渴', '割', '发', '代', '首', '老', '骥'], 7); // 8 残留 + 10 = 18
    return p;
  };
  const p = build();
  assert.equal(p.slots.filter(Boolean).length, 18);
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

test('精英掉字：标当前代；满 18 格作废（§4.3.1）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  const r = p.eliteDrop();
  assert.equal(r.placed, true);
  assert.equal(p.slots.find((s) => s?.char === r.char)?.generation, p.generation, '精英掉字标当前代');
  // 填满 18
  for (let i = 0; i < 7; i++) p.eliteDrop();
  assert.equal(p.slots.filter(Boolean).length, 18);
  const full = p.eliteDrop();
  assert.equal(full.placed, false, '满槽作废');
});

test('弃字：无消耗释放槽位（§4.3.3）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  const before = p.slots.filter(Boolean).length;
  assert.equal(p.discard(0), true);
  assert.equal(p.slots[0], null);
  assert.equal(p.slots.filter(Boolean).length, before - 1);
  assert.equal(p.discard(0), false, '空位不可弃');
});

test('Boss 贪腐：优先偷废字（§4.7.3）', () => {
  const p = makePuzzle();
  // 只留无法参与任何成语的字
  p.initOpening(['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']);
  const dead = p.computeDeadUids();
  assert.equal(dead.length, 10, '全部为废字');
  const stolen = p.steal(2);
  assert.equal(stolen.length, 2);
  assert.equal(p.slots.filter(Boolean).length, 8);
});

test('换字：推进一代、保底高难成语、保留上批残留（§4.3.4）', () => {
  const p = makePuzzle({
    rerollIdioms: [config.idiom('GY01'), config.idiom('GY06')], // 桃园结义① + 刮骨疗毒③
  });
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  spell(p, '桃园结义', [0, 1, 2, 3]);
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

test('第 1 关会话：开局字可完整拼出 openingIdioms（构建期硬保证 C4）', () => {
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

test('废字替换：已拼出成语的专属字不再重复投放，换为未用成语缺失字（2026-11-24 测试反馈）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  spell(p, '桃园结义', [0, 1, 2, 3]);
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

test('废字替换：无可换字（成语全部拼出）时保留原字', () => {
  const p = makePuzzle({ rerollIdioms: [config.idiom('GY01')] });
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  spell(p, '桃园结义', [0, 1, 2, 3]);
  const r = p.issueBatch(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'], 12);
  assert.deepEqual(
    r.placed.map((t) => t.char),
    ['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '赴'],
    '无未用成语时批内字保持不变',
  );
});

test('废字替换：批内保底成语缺字时自动补齐（§4.3.2 硬保证的运行时落点）', () => {
  const p = makePuzzle();
  p.initOpening(['火', '烧', '连', '营', '甲', '乙', '丙', '丁', '戊', '己']);
  const r = p.issueBatch(['桃', '园', '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'], 13);
  const chars = r.placed.map((t) => t.char);
  for (const c of '桃园结义') {
    assert.ok(chars.includes(c), `保底成语字「${c}」应完整投放`);
  }
});

test('精英掉字：只从"未使用成语所需"的字中抽取（2026-11-24 测试反馈）', () => {
  const p = makePuzzle({
    charPoolWeights: { 桃: 4, 园: 4, 结: 4, 义: 4, 刮: 1, 骨: 1, 疗: 1, 毒: 1 },
  });
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  spell(p, '桃园结义', [0, 1, 2, 3]);
  // 剩余 6 格全部用于掉字，验证掉的字始终属于未使用成语（GY06 刮骨疗毒）
  for (let i = 0; i < 6; i++) {
    const drop = p.eliteDrop();
    assert.ok(drop.placed, '槽位未满时应可掉字');
    assert.ok('刮骨疗毒'.includes(drop.char!), `掉字「${drop.char}」应属于未使用成语`);
  }
});
