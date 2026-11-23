import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import { MergeCore } from '../assets/scripts/merge/MergeCore';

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

function makeMerge(): MergeCore {
  return new MergeCore({
    slotCount: 6,
    handLimit: 8,
    maxLevel: config.balance.levelUp.maxLevel,
    resolveStats: (generalId, atLevel) => config.resolveStats(config.general(generalId), 1, atLevel),
  });
}

test('手牌上限 8 张（§4.4）', () => {
  const m = makeMerge();
  for (let i = 0; i < 8; i++) assert.ok(m.gainCard('G_GUANYU', 1));
  assert.equal(m.gainCard('G_GUANYU', 1), null);
  assert.equal(m.hasRoom(), false);
});

test('上阵：拖到空位成功，上阵即锁定（V2.2 §4.2.3）', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  const r = m.dropHandCard(a.uid, 0);
  assert.equal(r.ok, true);
  assert.equal(m.field[0]?.generalId, 'G_GUANYU');
  assert.equal(m.hand.length, 0);
});

test('手牌→场上合成：直接落目标位，不弹选择器（V2.2 §4.2.3 情形表）', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 0);
  const b = m.gainCard('G_GUANYU', 1)!;
  const merged = m.dropHandCard(b.uid, 0);
  assert.equal(merged.ok, true);
  assert.equal(m.field[0]!.level, 2, '结果留在目标位 B');
  assert.equal(m.pendingMerge, null, '手牌来源无选择器');
});

test('合成判定拒绝分支（§4.5）', () => {
  const m = makeMerge();
  const g1 = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(g1.uid, 0);
  // 不同武将
  const other = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.dropHandCard(other.uid, 0).reason, 'needSameGeneral');
  // 同武将不同等级
  const g2 = m.gainCard('G_GUANYU', 2)!;
  assert.equal(m.dropHandCard(g2.uid, 0).reason, 'levelMismatch');
});

test('场上→场上合成：落位二选一（V2.2 §4.2.3）', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 1);
  const b = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(b.uid, 3);
  // 请求合成 → 挂起二选一
  const req = m.requestFieldMerge(1, 3);
  assert.equal(req.ok, true);
  assert.ok(req.pending);
  assert.equal(m.pendingMerge?.fromSlot, 1);
  assert.equal(m.pendingMerge?.toSlot, 3);
  assert.equal(m.pendingMerge?.defaultPick, 'target', '默认落目标位');
  assert.equal(m.field[1]?.level, 1, '确认前两卡都留在场上');
  assert.equal(m.field[3]?.level, 1);
  // 点选 source 位 → Lv2 落 A 位
  const r = m.confirmMergeChoice('source');
  assert.equal(r.ok, true);
  assert.equal(m.field[1]!.level, 2, 'Lv+1 落 source 位');
  assert.equal(m.field[3], null, '另一原位清空');
  assert.equal(m.pendingMerge, null);
});

test('场上→场上合成：默认/取消路径', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 0);
  const b = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(b.uid, 2);
  m.requestFieldMerge(0, 2);
  const r = m.confirmMergeChoice('target');
  assert.equal(r.ok, true);
  assert.equal(m.field[2]!.level, 2, '默认落 target 位');
  assert.equal(m.field[0], null);

  // 挂起期间再请求 → mergePending
  const c = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(c.uid, 4);
  const d = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(d.uid, 5);
  m.requestFieldMerge(4, 5);
  assert.equal(m.requestFieldMerge(4, 5).reason, 'mergePending');
  m.cancelMergeChoice();
  assert.equal(m.field[4]?.level, 1, '取消后两卡复位');
  assert.equal(m.field[5]?.level, 1);
});

test('手牌→手牌合成：结果留在 B 的手牌格（§4.4）', () => {
  const m = makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  const b = m.gainCard('G_GUANYU', 1)!;
  const r = m.mergeHandToHand(a.uid, b.uid);
  assert.equal(r.ok, true);
  assert.equal(m.hand.length, 1);
  assert.equal(m.hand[0].uid, b.uid, '留在 B 格');
  assert.equal(m.hand[0].level, 2);
  // 跨武将 / 跨级拒绝
  const c = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.mergeHandToHand(b.uid, c.uid).reason, 'needSameGeneral');
});

test('lv3 满级拒绝合成（§4.5）', () => {
  const m = makeMerge();
  const g3a = m.gainCard('G_GUANYU', 3)!;
  m.dropHandCard(g3a.uid, 0);
  const g3b = m.gainCard('G_GUANYU', 3)!;
  m.dropHandCard(g3b.uid, 1);
  assert.equal(m.requestFieldMerge(0, 1).reason, 'levelMax');
});

test('广告升级：仅手牌 lv1 → lv2，每关限 2 次（§4.8）', () => {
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
