import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, GameController, LocalSave } from 'idiom-defense';
import type { UiRules } from 'idiom-defense';

// 读取仓库内真实文件（lite-fs 未 mock 时透传真实 fs；用例链内装配纪律由本 helper 内置 t_mock/t_unmock）。
function f_load<T>(path: string): T {
  fs.t_mock({ exclude: [resolve(import.meta.dirname, '../..')] });
  try {
    return JSON.parse(fs.readFileSync(join(resolve(import.meta.dirname, '../..'), path), 'utf8')) as T;
  } finally {
    fs.t_unmock();
  }
}

const config = new ConfigService({
  idioms: f_load('assets/resources/config/idioms.json'),
  generals: f_load('assets/resources/config/generals.json'),
  balance: f_load('assets/resources/config/balance.json'),
  levels: f_load('assets/resources/config/levels.json'),
  mapTemplates: f_load('assets/resources/config/map-templates.json'),
  bosses: f_load('assets/resources/config/bosses.json'),
  gridAnchors: f_load('assets/resources/config/gridAnchors.json'),
});
const rules = f_load<UiRules>('assets/resources/ui/rules.json');

// v1 存档迁移（§4.9）：保留进度与体力，图鉴清空，设置沿用，版本升到 v2。
test('v1 存档迁移：保留进度与体力，清空图鉴（§4.9）', function testV1SaveMigration() {
  const v1 = {
    version: 1,
    maxUnlockedLevel: 5,
    stamina: 7,
    lastRecoverTs: Date.now(),
    settings: { bgm: false, sfx: true, parentMode: false },
    stats: { totalGames: 9, totalWins: 3 },
  };
  let value = JSON.stringify(v1);
  const save = new LocalSave(
    { read: () => value, write: (v) => (value = v) },
    config.balance.stamina,
  );
  assert.equal(save.data.version, 2, '迁移后版本为 v2');
  assert.equal(save.data.maxUnlockedLevel, 5, '进度保留');
  assert.equal(save.data.stamina, 7, '体力保留');
  assert.deepEqual(save.data.codex, { idioms: [], bosses: [], generals: [] }, '其余清空');
  assert.equal(save.data.settings.bgm, false, '设置沿用');
});

// 体力恢复：离线按整周期累积，满体力不再涨；时间回拨重置计时基准。
test('离线恢复按整周期累积，满体力与时间回拨重置计时', function testOfflineStaminaRecoveryAndClockRollback() {
  let value: string | null = null;
  const storage = {
    read: () => value,
    write: (v: string) => {
      value = v;
    },
  };
  const now = Date.now(),
    rules2 = config.balance.stamina;
  const save = new LocalSave(storage, rules2, now);
  assert.equal(save.spend(now), true, '基准时刻可扣体力');
  save.recover(now + rules2.recoverSeconds * 1000);
  assert.equal(save.data.stamina, rules2.max - rules2.costPerLevel + 1, '一个整周期恢复 1 点');
  save.recover(now - 1000);
  assert.equal(save.data.lastRecoverTs, now - 1000, '时间回拨应重置计时基准');
  const restored = new LocalSave(storage, rules2, now);
  assert.equal(restored.data.stamina, save.data.stamina, '重载存档体力一致');
});

// 存储异常兜底：读写抛错或存档损坏时仍可进入游戏且不崩溃，损坏档按新档处理。
test('存储被禁用或损坏时可进入游戏，写入失败不崩溃', function testBrokenStorageGracefulFallback() {
  const save = new LocalSave(
    {
      read: () => {
        throw new Error('禁止访问');
      },
      write: () => {
        throw new Error('无法写入');
      },
    },
    config.balance.stamina,
  );
  const game = new GameController(config, rules, save);
  game.enterLevel();
  assert.ok(game.session, '存储异常时仍可进入关卡');
  assert.equal(save.storageAvailable, false, '应标记存储不可用');
  const corrupt = new LocalSave(
    { read: () => '{bad', write: () => {} },
    config.balance.stamina,
  );
  assert.equal(corrupt.data.maxUnlockedLevel, 1, '损坏存档按全新档处理');
});

// 后台挂起冻结（visibilitychange 挂起页面不可真实触发，保留内核用例）：suspend 冻结时钟，
// 回到前台弹窗仍在、需手动继续；关闭弹窗后时间恢复推进（暂停弹窗部分已迁 tests/ui/battle.test.ts）。
test('后台挂起：suspend 冻结时钟，回到前台仍需手动继续', function testSuspendFreezesClockUntilManualResume() {
  let value: string | null = null;
  const save = new LocalSave(
    {
      read: () => value,
      write: (v) => {
        value = v;
      },
    },
    config.balance.stamina,
  );
  const game = new GameController(config, rules, save, true, () => 1000);
  const tick = (seconds: number) => {
    for (let i = 0; i < Math.ceil(seconds / rules.fixedStep); i++) game.tick(rules.fixedStep);
  };
  const spell = (word: string) => {
    for (const ch of word) {
      const index = game.session!.puzzle.slots.findIndex((s) => s?.char === ch);
      assert.ok(index >= 0, `当前字块中应存在「${ch}」，要拼的词为「${word}」`);
      game.pick(index);
    }
    tick(rules.meaningSeconds + 0.05);
  };
  game.enterLevel();
  spell(config.idiom(game.session!.level.openingIdioms[0]).word);
  game.selectHand(game.session!.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  tick(1);
  game.suspend();
  const hidden = game.session!.battleTime;
  tick(10);
  game.resume();
  tick(1);
  assert.equal(game.session!.battleTime, hidden, '返回前台后继续弹窗仍应暂停');
  game.closeModal();
  tick(1);
  assert.ok(game.session!.battleTime > hidden, '关闭弹窗后时间恢复推进');
});
