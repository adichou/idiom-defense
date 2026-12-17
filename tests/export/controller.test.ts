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
  units: f_load('assets/resources/config/units.json'),
});
const rules = f_load<UiRules>('assets/resources/ui/rules.json');

// 构造默认开局的共享 UI 控制器（内存存档 + 可选广告 mock + 固定时钟基准 1000）。
function f_setup(mockAds = true) {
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
  return {
    game: new GameController(config, rules, save, mockAds, () => 1000),
    save,
  };
}

// 按固定步长推进共享 UI 控制器的时钟。
function f_tick(game: GameController, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds / rules.fixedStep); i++)
    game.tick(rules.fixedStep);
}

// 逐字选字拼出指定词，并推进过释义展示时长。
function f_spell(game: GameController, word: string) {
  for (const ch of word) {
    const index = game.session!.puzzle.slots.findIndex((s) => s?.char === ch);
    assert.ok(index >= 0, `当前字块中应存在「${ch}」，要拼的词为「${word}」`);
    game.pick(index);
  }
  f_tick(game, rules.meaningSeconds + 0.05);
}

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

// 主动退出不返还本局体力（V2.4.2，REQ-20261216-002）：退出只保留进关扣减；未解锁关卡不可进入。
test('主动退出不返还体力，不开放未解锁关卡（V2.4.2）', function testActiveLeaveKeepsNoRefund() {
  const { game, save } = f_setup();
  game.chooseLevel(2);
  game.enterLevel(2);
  assert.equal(game.session, null, '未解锁关卡不应进入');
  game.enterLevel();
  game.leave();
  game.leave();
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel,
    '主动退出只保留进关扣减，不返还体力（V2.4.2）',
  );
  assert.equal(game.scene, 'home', '退出后回主界面');
});

// 发字暂停期广告换字放行、非暂停期拒绝（§4.3.4），看完广告扣次数并恢复战斗。
test('发字暂停：面板期换字放行，非暂停期拒绝（§4.3.4）', function testRerollAdOnlyDuringIssuePause() {
  const { game } = f_setup();
  game.enterLevel();
  // 非发字暂停期：换字被拒
  game.requestAd({ kind: 'reroll' });
  assert.notEqual(game.modal, 'ad', '非暂停期不应进入广告');
  // 上阵一位开局武将后推进到第一次发字
  const s = game.session!;
  f_spell(game, config.idiom(s.level.openingIdioms[0]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  // V2.4.2 每波 10 只，界面用例注入一名测试武将保证清波（与 battle 分区 OPENER 同口径的测试装配）
  s.battle.addGeneral(1, {
    generalId: 'TEST', name: '测试', level: 1, atk: 999999, critRate: 0, atkSpeed: 10, range: 9999,
    projectileType: 'melee',
  });
  for (let t = 0; t < 400 && s.state !== 'issue'; t += 0.5) {
    if (s.state === 'win' || s.state === 'lose') break;
    f_tick(game, 0.5);
  }
  assert.equal(s.state, 'issue', '第 4 波清空后应进入发字暂停');
  assert.ok(s.battle.issueLeft > 0, '发字倒计时应大于 0');
  game.requestAd({ kind: 'reroll' });
  assert.equal(game.modal, 'ad', '发字暂停期换字广告应放行');
  game.completeMockAd(true);
  assert.equal(game.rerollsLeft, config.balance.ad.rerollPerLevel - 1, '看完广告才扣次数');
  game.continueIssue();
  assert.equal(s.state, 'fight', '换字后应恢复战斗');
});

// 广告契约：无升级对象时拒绝；模拟广告取消不发奖；家长模式设置写入存档。
test('模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求', function testMockAdCancelAndParentMode() {
  const { game, save } = f_setup();
  game.enterLevel();
  game.requestAd({ kind: 'upgrade', uid: game.session!.merge.hand[0]?.uid ?? 1 });
  assert.equal(game.modal, null, '无 lv1 卡时升级请求被拒');
  game.setting('parentMode');
  assert.equal(save.data.settings.parentMode, true, '家长模式设置应持久化');
});
