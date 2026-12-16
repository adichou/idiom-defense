import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, MergeCore } from 'idiom-defense';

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

// 构造 6 手牌格 / 8 上限 / 3 阶封顶、按配置解析属性的合成器。
function f_makeMerge(): MergeCore {
  return new MergeCore({
    slotCount: 6,
    handLimit: 8,
    maxLevel: config.balance.levelUp.maxLevel,
    resolveStats: (generalId, atLevel) => config.resolveStats(config.general(generalId), 1, atLevel),
  });
}

// 手牌上限契约（§4.4）：8 张满后继续抽卡应失败且 hasRoom 为 false。
test('手牌上限 8 张（§4.4）', function testHandLimitEightCards() {
  const m = f_makeMerge();
  for (let i = 0; i < 8; i++) assert.ok(m.gainCard('G_GUANYU', 1), `第 ${i + 1} 张抽卡应成功`);
  assert.equal(m.gainCard('G_GUANYU', 1), null, '满 8 张后抽卡应返回 null');
  assert.equal(m.hasRoom(), false, '满手牌时 hasRoom 应为 false');
});

// 上阵契约（V2.2 §4.2.3）：手牌拖到空位成功，上阵即锁定离手。
test('上阵：拖到空位成功，上阵即锁定（V2.2 §4.2.3）', function testDeployToEmptySlotLocksCard() {
  const m = f_makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  const r = m.dropHandCard(a.uid, 0);
  assert.equal(r.ok, true, '拖到空位应成功');
  assert.equal(m.field[0]?.generalId, 'G_GUANYU', '目标位应是该武将');
  assert.equal(m.hand.length, 0, '上阵后手牌清空（即锁定）');
});

// 手牌→场上合成（V2.2 §4.2.3 情形表）：直接落目标位升阶，不弹落位二选一。
test('手牌→场上合成：直接落目标位，不弹选择器（V2.2 §4.2.3 情形表）', function testHandToFieldMergeNoPicker() {
  const m = f_makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 0);
  const b = m.gainCard('G_GUANYU', 1)!;
  const merged = m.dropHandCard(b.uid, 0);
  assert.equal(merged.ok, true, '同将同级合成应成功');
  assert.equal(m.field[0]!.level, 2, '结果留在目标位 B');
  assert.equal(m.pendingMerge, null, '手牌来源无选择器');
});

// 合成拒绝分支（§4.5）：不同武将、同将不同级都应拒绝并给出原因。
test('合成判定拒绝分支（§4.5）', function testMergeRejectBranches() {
  const m = f_makeMerge();
  const g1 = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(g1.uid, 0);
  // 不同武将
  const other = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.dropHandCard(other.uid, 0).reason, 'needSameGeneral', '不同武将应拒绝 needSameGeneral');
  // 同武将不同等级
  const g2 = m.gainCard('G_GUANYU', 2)!;
  assert.equal(m.dropHandCard(g2.uid, 0).reason, 'levelMismatch', '同将不同级应拒绝 levelMismatch');
});

// 场上→场上合成（V2.2 §4.2.3）：请求后挂起二选一，默认落 target，确认前两卡都在场，确认后升阶落 source、另一位清空。
test('场上→场上合成：落位二选一（V2.2 §4.2.3）', function testFieldMergeChoiceFlow() {
  const m = f_makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 1);
  const b = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(b.uid, 3);
  // 请求合成 → 挂起二选一
  const req = m.requestFieldMerge(1, 3);
  assert.equal(req.ok, true, '合法场上合成请求应挂起');
  assert.ok(req.pending, '请求应进入 pending 状态');
  assert.equal(m.pendingMerge?.fromSlot, 1, '挂起记录来源位 A');
  assert.equal(m.pendingMerge?.toSlot, 3, '挂起记录目标位 B');
  assert.equal(m.pendingMerge?.defaultPick, 'target', '默认落目标位');
  assert.equal(m.field[1]?.level, 1, '确认前两卡都留在场上');
  assert.equal(m.field[3]?.level, 1, '确认前目标位仍为原卡');
  // 点选 source 位 → Lv2 落 A 位
  const r = m.confirmMergeChoice('source');
  assert.equal(r.ok, true, '确认 source 应成功');
  assert.equal(m.field[1]!.level, 2, 'Lv+1 落 source 位');
  assert.equal(m.field[3], null, '另一原位清空');
  assert.equal(m.pendingMerge, null, '确认后挂起清空');
});

// 场上→场上合成默认/取消路径：默认落 target；挂起期间重复请求报 mergePending，取消后两卡复位。
test('场上→场上合成：默认/取消路径', function testFieldMergeDefaultAndCancel() {
  const m = f_makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 0);
  const b = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(b.uid, 2);
  m.requestFieldMerge(0, 2);
  const r = m.confirmMergeChoice('target');
  assert.equal(r.ok, true, '默认确认应成功');
  assert.equal(m.field[2]!.level, 2, '默认落 target 位');
  assert.equal(m.field[0], null, '来源位清空');

  // 挂起期间再请求 → mergePending
  const c = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(c.uid, 4);
  const d = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(d.uid, 5);
  m.requestFieldMerge(4, 5);
  assert.equal(m.requestFieldMerge(4, 5).reason, 'mergePending', '挂起期间重复请求应拒绝');
  m.cancelMergeChoice();
  assert.equal(m.field[4]?.level, 1, '取消后两卡复位');
  assert.equal(m.field[5]?.level, 1, '取消后目标卡复位');
});

// 手牌→手牌合成（§4.4）：结果留在 B 的手牌格并升阶；跨武将拒绝。
test('手牌→手牌合成：结果留在 B 的手牌格（§4.4）', function testHandToHandMergeStaysInSlotB() {
  const m = f_makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  const b = m.gainCard('G_GUANYU', 1)!;
  const r = m.mergeHandToHand(a.uid, b.uid);
  assert.equal(r.ok, true, '同将同级手牌合成应成功');
  assert.equal(m.hand.length, 1, '合成后手牌剩 1 张');
  assert.equal(m.hand[0].uid, b.uid, '留在 B 格');
  assert.equal(m.hand[0].level, 2, '合成结果 2 阶');
  // 跨武将 / 跨级拒绝
  const c = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.mergeHandToHand(b.uid, c.uid).reason, 'needSameGeneral', '跨武将手牌合成应拒绝');
});

// 满级（lv3）不可再合成（§4.5）。
test('lv3 满级拒绝合成（§4.5）', function testMaxLevelMergeRejected() {
  const m = f_makeMerge();
  const g3a = m.gainCard('G_GUANYU', 3)!;
  m.dropHandCard(g3a.uid, 0);
  const g3b = m.gainCard('G_GUANYU', 3)!;
  m.dropHandCard(g3b.uid, 1);
  assert.equal(m.requestFieldMerge(0, 1).reason, 'levelMax', '满级合成应拒绝 levelMax');
});

// 广告升级契约（§4.8）：仅手牌 lv1 可升 lv2，每关限 2 次。
test('广告升级：仅手牌 lv1 → lv2，每关限 2 次（§4.8）', function testAdUpgradeConstraints() {
  const m = f_makeMerge();
  m.adUpgradesLeft = 2;
  const lv1 = m.gainCard('G_GUANYU', 1)!;
  const lv2 = m.gainCard('G_GUANYU', 2)!;
  assert.equal(m.adUpgrade(lv2.uid), false, 'lv2 不可广告升级');
  assert.equal(m.adUpgrade(lv1.uid), true, 'lv1 广告升级应成功');
  assert.equal(lv1.level, 2, '升级后变为 lv2');
  assert.equal(m.adUpgradesLeft, 1, '次数扣至 1');
  const other = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.adUpgrade(other.uid), true, '第二张 lv1 仍可升级');
  assert.equal(m.adUpgradesLeft, 0, '次数用尽');
  const third = m.gainCard('G_LUXUN', 1)!;
  assert.equal(m.adUpgrade(third.uid), false, '次数用尽后应拒绝');
});
