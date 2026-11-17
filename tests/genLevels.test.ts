import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { validateConfigs } from '../assets/scripts/config/validation';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import type { BalanceDef, GeneralDef, IdiomDef, LevelDef, MapTemplate } from '../assets/scripts/config/types';

const CONFIG_DIR = path.resolve(import.meta.dirname, '../assets/resources/config');
const load = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, n), 'utf-8')) as T;

const idioms = load<IdiomDef[]>('idioms.json');
const generals = load<GeneralDef[]>('generals.json');
const balance = load<BalanceDef>('balance.json');
const levels = load<LevelDef[]>('levels.json');
const mapTemplates = load<MapTemplate[]>('map-templates.json');

test('烘焙数据通过全部契约校验（需求 §5 / 详细设计 §5.3）', () => {
  const { errors, warnings } = validateConfigs({ idioms, generals, balance, levels, mapTemplates });
  assert.deepEqual(errors, [], `校验错误: ${errors.join('; ')}`);
  assert.deepEqual(warnings, [], `校验警告: ${warnings.join('; ')}`);
});

test('30 关数值公式抽查（需求 §4.1）', () => {
  assert.equal(levels[0].waves, 3);
  assert.equal(levels[0].monsterTotal, 10);
  assert.equal(levels[29].waves, 9);
  assert.equal(levels[29].monsterTotal, 68);
  assert.equal(levels[0].slots, 6);
  assert.equal(levels[29].slots, 9);
  // 血量 = 曲线 × 走位时间归一化（实测校准 #7）——用模板长度复算
  const len = (id: string): number => {
    const pts = mapTemplates.find((t) => t.id === id)!.points;
    let l = 0;
    for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return l;
  };
  const expectHp = (n: number): number => {
    const lv = levels[n - 1];
    const speed = 43 + (35 * (n - 1)) / 29;
    const walk = len(lv.mapTemplate) / (speed / lv.pathScale);
    return Math.round(200 * Math.pow(1.057, n - 1) * (walk / (2400 / 43)));
  };
  assert.equal(levels[0].baseHpPerMonster, expectHp(1));
  assert.equal(levels[29].baseHpPerMonster, expectHp(30));
  // 血量与走位时间正相关：短路径模板（M5）的单怪血量应显著低于长路径模板（M4）
  const hp19 = levels[18].baseHpPerMonster;
  const hp17 = levels[16].baseHpPerMonster;
  assert.ok(hp19 < hp17, `M5 关 (${hp19}) 血量应低于 M4 关 (${hp17})`);
});

test('第 1 关：开局含 2 个完整成语，全部来自 starMax 武将（需求 §4.2.1）', () => {
  const l1 = levels[0];
  assert.equal(l1.openingIdioms.length, 2);
  assert.equal(l1.starMax, 2);
  assert.equal(l1.unlockGeneral, 'G_GUANYU');
  const config = new ConfigService({ idioms, generals, balance, levels, mapTemplates });
  for (const id of l1.openingIdioms) {
    const idiom = config.idiom(id);
    assert.equal(idiom.generalId, 'G_GUANYU', '第 1 关 starMax=2，仅关羽（动态 2★）可开局');
    const have = new Map<string, number>();
    for (const ch of l1.openingChars) have.set(ch, (have.get(ch) ?? 0) + 1);
    for (const ch of idiom.chars) {
      assert.ok((have.get(ch) ?? 0) > 0, `开局字缺「${ch}」`);
      have.set(ch, have.get(ch)! - 1);
    }
  }
});

test('第 6/16/23 关为关羽升星节点且解锁 3★/4★/5★ 首将（需求 §15.1.2）', () => {
  const byNo = new Map(levels.map((l) => [l.level, l]));
  assert.equal(byNo.get(6)!.unlockGeneral, 'G_ZHOUYU');
  assert.equal(byNo.get(6)!.starMax, 3);
  assert.equal(byNo.get(16)!.unlockGeneral, 'G_YUEFEI');
  assert.equal(byNo.get(16)!.starMax, 4);
  assert.equal(byNo.get(23)!.unlockGeneral, 'G_XIANGYU');
  assert.equal(byNo.get(23)!.starMax, 5);
});

test('26–30 关无新解锁武将（需求 §15.1.2 收官段）', () => {
  for (const n of [26, 27, 28, 29, 30]) {
    assert.equal(levels[n - 1].unlockGeneral, null, `第 ${n} 关不应解锁武将`);
  }
});
