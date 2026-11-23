import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { validateConfigs } from '../assets/scripts/config/validation';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
} from '../assets/scripts/config/types';

const CONFIG_DIR = path.resolve(import.meta.dirname, '../assets/resources/config');
const load = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, n), 'utf-8')) as T;

const idioms = load<IdiomDef[]>('idioms.json');
const generals = load<GeneralDef[]>('generals.json');
const balance = load<BalanceDef>('balance.json');
const levels = load<LevelDef[]>('levels.json');
const mapTemplates = load<PathTemplate[]>('map-templates.json');
const bosses = load<BossDef[]>('bosses.json');
const gridAnchors = load<GridAnchorDef[]>('gridAnchors.json');

test('烘焙数据通过全部契约校验 C1–C8（需求 §6.3）', () => {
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

test('30 关结构：固定 20 波 / perWave 公式 / 格位 6–10（需求 §4.1）', () => {
  assert.equal(levels.length, 30);
  for (const l of levels) {
    const perWave = 2 + Math.ceil(l.level / 7);
    assert.equal(l.waves, 20, `第 ${l.level} 关固定 20 波`);
    assert.equal(l.perWave, perWave);
    assert.equal(l.monsterTotal, 20 * perWave);
    assert.equal(l.slots, 6 + Math.floor((l.level - 1) / 6));
    assert.equal(l.gridSlots.length, l.slots, 'C1');
    assert.equal(l.pathId, 'S_MAIN');
    assert.equal(l.gridSeed, l.level * 7919, 'seed = n × 7919 可复现');
    assert.equal(l.waveInterval, 2.5);
  }
  assert.equal(levels[0].slots, 6);
  assert.equal(levels[29].slots, 10);
});

test('格位约束 C2/C3 + 终点覆盖（需求 §4.2.2 / R4 对策）', () => {
  const tpl = mapTemplates[0];
  const end = tpl.points[tpl.points.length - 1];
  for (const l of levels) {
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

test('发字硬保证 C4/C5：每批 10 字含保底成语全字、尽量不重复（§4.3.2）', () => {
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

test('Boss 绑定 C6/C7/C8：30 人一一对应、档次 6/6/6/6/6（§4.7）', () => {
  const byLevel = new Map(bosses.map((b) => [b.level, b]));
  for (const l of levels) {
    const boss = byLevel.get(l.level);
    assert.ok(boss, `C7 第 ${l.level} 关 Boss 缺失`);
    assert.equal(l.bossId, boss!.id, 'C6 bossId 与关卡对应');
    const expectedHp = Math.round(
      balance.monsterCurve.baseHp *
        Math.pow(balance.monsterCurve.growth, l.level - 1) *
        boss!.hpMul *
        Math.pow(balance.monsterCurve.bossGrowth, l.level - 1),
    );
    assert.equal(l.bossHp, expectedHp, `第 ${l.level} 关 bossHp 烘焙公式`);
  }
  const tiers = [1, 2, 3, 4, 5].map((t) => bosses.filter((b) => b.tier === t).length);
  assert.deepEqual(tiers, [6, 6, 6, 6, 6], 'C8 每档 6 人');
  // 档次技能表（§4.7.2）
  for (const b of bosses) {
    if (b.tier === 1) assert.deepEqual(b.skills, ['none']);
    if (b.tier === 2) assert.deepEqual(b.skills, ['steal']);
    if (b.tier === 3) assert.deepEqual(b.skills, ['hex']);
    if (b.tier === 4) assert.deepEqual(b.skills, ['summon']);
    if (b.tier === 5) {
      assert.equal(b.skills.length, 2);
      assert.ok(b.skills.includes('shield'), '五档必有护盾');
    }
  }
});

test('第 1 关：开局 2 成语均来自 starMax 武将（§4.3.2 候选 C）', () => {
  const l1 = levels[0];
  assert.equal(l1.openingIdioms.length, 2);
  assert.equal(l1.starMax, 2);
  assert.equal(l1.unlockGeneral, 'G_GUANYU');
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates, bosses, gridAnchors });
  for (const id of l1.openingIdioms) {
    const idiom = config.idiom(id);
    assert.equal(idiom.generalId, 'G_GUANYU', '第 1 关 starMax=2，仅关羽（动态 2★）可开局');
  }
});

test('第 6/16/23 关为关羽升星节点且解锁 3★/4★/5★ 首将（沿用 V1.0 §15.1.2）', () => {
  const byNo = new Map(levels.map((l) => [l.level, l]));
  assert.equal(byNo.get(6)!.unlockGeneral, 'G_ZHOUYU');
  assert.equal(byNo.get(6)!.starMax, 3);
  assert.equal(byNo.get(16)!.unlockGeneral, 'G_YUEFEI');
  assert.equal(byNo.get(16)!.starMax, 4);
  assert.equal(byNo.get(23)!.unlockGeneral, 'G_XIANGYU');
  assert.equal(byNo.get(23)!.starMax, 5);
});

test('26–30 关无新解锁武将（收官段）', () => {
  for (const n of [26, 27, 28, 29, 30]) {
    assert.equal(levels[n - 1].unlockGeneral, null, `第 ${n} 关不应解锁武将`);
  }
});
