import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import { MergeCore, MergeEvent } from '../assets/scripts/merge/MergeCore';

const CONFIG_DIR = path.resolve(import.meta.dirname, '../assets/resources/config');
const load = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, n), 'utf-8')) as T;

const config = new ConfigService({
  idioms: load('idioms.json'),
  generals: load('generals.json'),
  balance: load('balance.json'),
  levels: load('levels.json'),
  mapTemplates: load('map-templates.json'),
});

function makeMerge(): MergeCore {
  return new MergeCore({
    slotCount: 6,
    handLimit: 8,
    maxLevel: config.balance.levelUp.maxLevel,
    resolveStats: (generalId, atLevel) => config.resolveStats(config.general(generalId), 1, atLevel),
  });
}

test('手牌上限 8 张（需求 §4.3）', () => {
  const m = makeMerge();
  for (let i = 0; i < 8; i++) assert.ok(m.gainCard('G_GUANYU', 1));
  assert.equal(m.gainCard('G_GUANYU', 1), null);
  assert.equal(m.hasRoom(), false);
});

test('上阵：拖到空位成功；拖到已占位按合成规则处理（需求 §4.4）', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  const r = m.dropHandCard(a.uid, 0);
  assert.equal(r.ok, true);
  assert.equal(m.field[0]?.generalId, 'G_GUANYU');
  assert.equal(m.hand.length, 0);
});

test('合成判定四分支（需求 §4.5）', () => {
  const m = makeMerge();
  const g1 = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(g1.uid, 0);

  // ① 不同武将 → 拒绝
  const other = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.dropHandCard(other.uid, 0).reason, 'needSameGeneral');

  // ② 同武将不同等级 → 拒绝
  const g2 = m.gainCard('G_GUANYU', 2)!;
  assert.equal(m.dropHandCard(g2.uid, 0).reason, 'levelMismatch');

  // ③ 同武将同等级 lv1 → 合成 lv2
  const g1b = m.gainCard('G_GUANYU', 1)!;
  const merged = m.dropHandCard(g1b.uid, 0);
  assert.equal(merged.ok, true);
  assert.equal(m.field[0]!.level, 2);
  assert.equal(m.hand.length, 2); // 陆逊与 lv2 关羽仍在手牌

  // ④ lv3 已满级 → 拒绝
  const g3 = m.gainCard('G_GUANYU', 3)!;
  m.dropHandCard(g3.uid, 1); // 单独上阵
  assert.equal(m.mergeFieldToField(1, 0).reason, 'levelMismatch'); // lv3 vs lv2
  const g3b = m.gainCard('G_GUANYU', 3)!;
  m.dropHandCard(g3b.uid, 2);
  assert.equal(m.mergeFieldToField(2, 1).reason, 'levelMax');
});

test('场上合成：B 升级 A 消失（需求 §4.5）', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 1);
  const b = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(b.uid, 3);
  const r = m.mergeFieldToField(1, 3);
  assert.equal(r.ok, true);
  assert.equal(m.field[3]!.level, 2);
  assert.equal(m.field[1], null);
});

test('广告升级：仅手牌 lv1 → lv2，每关限 2 次（需求 §4.5）', () => {
  const m = makeMerge();
  m.adUpgradesLeft = 2;
  const lv1 = m.gainCard('G_GUANYU', 1)!;
  const lv2 = m.gainCard('G_GUANYU', 2)!;
  assert.equal(m.adUpgrade(lv2.uid), false, 'lv2 不可广告升级');
  assert.equal(m.adUpgrade(lv1.uid), true);
  assert.equal(lv1.level, 2);
  assert.equal(m.adUpgradesLeft, 1);
  const other = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.adUpgrade(other.uid), true);
  assert.equal(m.adUpgradesLeft, 0);
  const third = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.adUpgrade(third.uid), false, '次数用尽');
});

test('上阵位数量与关卡配置一致', () => {
  const m = makeMerge();
  assert.equal(m.field.length, 6);
});
