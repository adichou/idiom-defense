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
});

function makePuzzle(overrides: Partial<PuzzleDeps> = {}): PuzzleCore {
  return new PuzzleCore({
    idiomByWord: config.idiomMap,
    prefixes: config.prefixes,
    poolIdioms: [config.idiom('GY01')],
    rerollIdioms: [config.idiom('GY01')],
    charPoolWeights: { 桃: 1, 园: 1, 结: 1, 义: 1 },
    drop: config.balance.drop,
    openingChars: 10,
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

test('开局发字：铺满前 10 格，运行时零随机（需求 §4.2.1 / Q11）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  assert.equal(p.slots.filter((s) => s !== null).length, 10);
  assert.equal(p.slots[10], null);
  assert.equal(p.slots[11], null);
});

test('三态判定：成词命中 / 前缀保留 / 其余退回（详细设计裁决 #1）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '水', '淹', '七', '军', '刀', '败']);
  assert.equal(p.pick(0).type, 'prefix'); // 桃
  assert.equal(p.pick(1).type, 'prefix'); // 桃园
  assert.equal(p.pick(2).type, 'prefix'); // 桃园结
  const hit = p.pick(3); // 桃园结义
  assert.equal(hit.type, 'hit');
  if (hit.type === 'hit') {
    assert.equal(hit.idiom.id, 'GY01');
    assert.equal(hit.generalId, 'G_GUANYU');
    assert.equal(hit.summonLevel, 1); // 难度① → lv1
  }
  assert.equal(p.tray.length, 0, '命中后消耗全部字块');
  assert.equal(p.used.has('GY01'), true);

  // 前缀保留
  assert.equal(p.pick(4).type, 'prefix'); // 水
  assert.equal(p.tray.length, 1);

  // 未命中 → 最后一个字退回原格
  const rej = p.pick(8); // 水淹刀
  assert.equal(rej.type, 'reject');
  if (rej.type === 'reject') assert.equal(rej.toSlot, 8);
  assert.equal(p.tray.length, 1, '仅退回导致未命中的字');
  assert.equal(p.slots[8]?.char, '刀');
});

test('6 字长短语：过五关斩六将（需求 §4.3 可变长度）', () => {
  const p = makePuzzle();
  p.initOpening(['过', '五', '关', '斩', '六', '将', '甲', '乙', '丙', '丁']);
  const hit = spell(p, '过五关斩六将', [0, 1, 2, 3, 4, 5]);
  assert.equal(hit.type, 'hit');
  if (hit.type === 'hit') assert.equal(hit.summonLevel, 2); // 难度③ → 直接 lv2（需求 §4.4）
});

test('重复拼词：此计已用，字块不消耗（需求 §4.3 allowRepeatPerLevel:false）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '桃', '园', '结', '义', '甲', '乙']);
  assert.equal(spell(p, '桃园结义', [0, 1, 2, 3]).type, 'hit');
  const dup = spell(p, '桃园结义', [4, 5, 6, 7]);
  assert.equal(dup.type, 'dup');
  assert.equal(p.slots[4]?.char, '桃', '字块退回原位');
  assert.equal(p.idiomsFound.length, 1);
});

test('手牌已满：禁止提交，字块退回（需求 §4.3 / 详细设计裁决 #2）', () => {
  const p = makePuzzle({ isHandFull: () => true });
  p.initOpening(['桃', '园', '结', '义', '甲', '乙', '丙', '丁', '戊', '己']);
  const r = spell(p, '桃园结义', [0, 1, 2, 3]);
  assert.equal(r.type, 'handFull');
  assert.equal(p.slots[0]?.char, '桃');
  assert.equal(p.idiomsFound.length, 0);
});

test('掉落：满槽作废（需求 §4.2.3）', () => {
  const p = makePuzzle();
  p.initOpening(['桃', '园', '结', '义', '火', '烧', '连', '营', '甲', '乙']);
  // 剩 2 空格
  assert.equal(p.dropOnce().placed, true);
  assert.equal(p.dropOnce().placed, true);
  const full = p.dropOnce();
  assert.equal(full.placed, false, '第 13 个字应作废');
  assert.equal(p.slots.filter((s) => s !== null).length, 12);
});

test('掉落偏置：引导通道显著偏向缺失字（需求 §4.2.2 guidedBias=0.7）', () => {
  // 槽内已有 桃园结 3 字 → 引导候选仅缺「义」；
  // 引导(70%)必掉「义」，均匀(30%)掉「义」概率 0.25 → 单次掉落命中期望 ≈ 0.775
  let hits = 0;
  const trials = 300;
  for (let t = 0; t < trials; t++) {
    const p = makePuzzle({ rng: new Rng(t + 1) });
    p.initOpening(['桃', '园', '结', '甲', '乙', '丙', '丁', '戊', '己', '庚']);
    p.dropOnce();
    const chars = p.slots.filter((s) => s !== null).map((s) => s!.char);
    if (chars.includes('义')) hits++;
  }
  const rate = hits / trials;
  assert.ok(rate > 0.6 && rate < 0.95, `引导偏置异常：命中率 ${rate.toFixed(3)}（期望 ≈0.775）`);
});

test('换字：保底含最高星级成语且优先 difficulty 最高（需求 §4.2.1）', () => {
  // 刮骨疗毒(③) 与 桃园结义(①) 同为关羽 → 保底应给 刮骨疗毒
  const p = makePuzzle({
    rerollIdioms: [config.idiom('GY01'), config.idiom('GY06')],
  });
  p.initOpening(['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']);
  const r = p.reroll();
  assert.ok(r, '换字应成功');
  if (r) {
    assert.equal(r.discarded.length, 10);
    assert.equal(r.chars.length, 10);
  }
  const chars = p.slots.filter((s) => s !== null).map((s) => s!.char);
  for (const ch of ['刮', '骨', '疗', '毒']) {
    assert.ok(chars.includes(ch), `保底成语缺字: ${ch}`);
  }
});

test('第 1 关会话：开局字可完整拼出 openingIdioms（构建期硬保证）', () => {
  const session = new GameSession(config, 1, 9000);
  const level = session.level;
  assert.equal(level.openingIdioms.length, 2, '第 1 关固定 k=2');
  for (const id of level.openingIdioms) {
    const idiom = config.idiom(id);
    // 逐字拾取应命中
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
