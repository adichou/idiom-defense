import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, MergeCore } from 'idiom-defense';
import type { UnitsDef } from 'idiom-defense';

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

// 构造 6 手牌格 / 8 上限 / 3 阶封顶、按配置解析属性的合成器。
function f_makeMerge(): MergeCore {
  return new MergeCore({
    slotCount: 6,
    handLimit: 8,
    maxLevel: config.balance.levelUp.maxLevel,
    resolveStats: (generalId, atLevel) => config.resolveStats(config.general(generalId), 1, atLevel),
  });
}

// 手牌上限契约（§4.4）：8 张满后继续抽卡应失败且 hasRoom 为 false；满 8 张需不防守活到第 20 波，页面不可构造。
test('手牌上限 8 张（§4.4）', function testHandLimitEightCards() {
  const m = f_makeMerge();
  for (let i = 0; i < 8; i++) assert.ok(m.gainCard('G_GUANYU', 1), `第 ${i + 1} 张抽卡应成功`);
  assert.equal(m.gainCard('G_GUANYU', 1), null, '满 8 张后抽卡应返回 null');
  assert.equal(m.hasRoom(), false, '满手牌时 hasRoom 应为 false');
});

// 场上→场上合成（V2.2 §4.2.3）：挂起期间重复请求报 mergePending，取消后两卡复位；
// 落位二选一面板无取消入口（仅留 A/留 B），cancelMergeChoice/mergePending 页面不可达。
test('场上→场上合成：取消复位与挂起重复请求拒绝（V2.2 §4.2.3）', function testFieldMergeCancelAndPendingRejected() {
  const m = f_makeMerge();
  const a = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(a.uid, 0);
  const b = m.gainCard('G_GUANYU', 1)!;
  m.dropHandCard(b.uid, 2);
  m.requestFieldMerge(0, 2);
  // 挂起期间再请求 → mergePending
  assert.equal(m.requestFieldMerge(0, 2).reason, 'mergePending', '挂起期间重复请求应拒绝');
  m.cancelMergeChoice();
  assert.equal(m.pendingMerge, null, '取消后挂起清空');
  assert.equal(m.field[0]?.level, 1, '取消后两卡复位');
  assert.equal(m.field[2]?.level, 1, '取消后目标卡复位');
});
