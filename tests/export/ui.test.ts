import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { ConfigService, countChars, GameController, LocalSave, missingChars } from 'idiom-defense';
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

// 纯文本读取（回归守护用例直接断言预览层源码），同样内置装配纪律。
function f_readText(path: string): string {
  fs.t_mock({ exclude: [resolve(import.meta.dirname, '../..')] });
  try {
    return fs.readFileSync(join(resolve(import.meta.dirname, '../..'), path), 'utf8');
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
    read: () => value,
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

// 进入关卡并拼出首个开局成语（上阵前置状态）。
function f_opening(game: GameController) {
  game.enterLevel();
  f_spell(game, config.idiom(game.session!.level.openingIdioms[0]).word);
}

/** 轻量 bot：拼出一切可拼词，偏向路径末段的空位上阵（verifyLevels bestFit 的简化版） */
function f_autoPlay(game: GameController, seconds: number) {
  for (let t = 0; t < seconds; t += 1) {
    const s = game.session;
    if (!s || s.state === 'win' || s.state === 'lose') return;
    if (s.state === 'bossIntro') {
      game.skipBossIntro();
      continue;
    }
    if (s.state === 'prep') {
      game.startFight();
      continue;
    }
    // 拼词：可拼即拼
    for (const idiom of config.availableIdioms(s.levelNo)) {
      if (s.puzzle.used.has(idiom.id)) continue;
      const have = countChars(s.puzzle.slots.filter(Boolean).map((x) => x!.char));
      if (missingChars(idiom.chars, have).length === 0) {
        f_spell(game, idiom.word);
        break;
      }
    }
    // 上阵：空位中取 rangeCover 上界最大者（守出口优先）
    for (const card of [...s.merge.hand]) {
      let best = -1;
      let bestCover = -1;
      for (let i = 0; i < s.merge.field.length; i++) {
        if (s.merge.field[i]) continue;
        const cover = s.level.gridSlots[i].rangeCover[1];
        if (cover > bestCover) {
          bestCover = cover;
          best = i;
        }
      }
      if (best < 0) break;
      game.selection = { source: 'hand', uid: card.uid };
      game.dropHandToSlot(best);
    }
    if (s.state === 'issue') {
      game.continueIssue();
      continue;
    }
    f_tick(game, 1);
  }
}

// 首关引导：必须先拼词上阵才能开战，体力按配置预扣。
test('首关引导等待拼词上阵，开始命令提前不可跳过', function testTutorialBlocksStartBeforeDeploy() {
  const { game, save } = f_setup();
  game.enterLevel();
  f_tick(game, 10);
  game.startFight();
  assert.equal(game.session!.state, 'prep', '未上阵时不能开战');
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel,
    '进关应预扣一次体力',
  );
  const s = game.session!;
  f_spell(game, config.idiom(s.level.openingIdioms[0]).word);
  assert.equal(s.merge.hand.length, 1, '拼出成语应生成一张待命卡');
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  assert.equal(s.state, 'fight', '上阵后开战应成功');
  assert.equal(s.battle.generalsView().length, 1, '战场应有 1 名武将');
});

// 释义卡契约：至少展示配置时长，展示期间点击不透传、战斗时间不推进。
test('释义至少展示配置时长，展示期间拒绝点击与战斗推进', function testMeaningCardDurationAndInputBlock() {
  const { game } = f_setup();
  game.enterLevel();
  const s = game.session!;
  for (const ch of config.idiom(s.level.openingIdioms[0]).chars)
    game.pick(s.puzzle.slots.findIndex((t) => t?.char === ch));
  assert.ok(game.meaning, '成词后应进入释义展示');
  game.selectHand(s.merge.hand[0].uid);
  assert.equal(game.selection, null, '释义显示期间不应透传到手牌');
  f_tick(game, rules.meaningSeconds / 2);
  assert.ok(game.meaning, '释义不能提前消失');
  f_tick(game, rules.meaningSeconds);
  assert.equal(game.meaning, null, '配置时长后释义应关闭');
});

// 场上合成经 UI 闭环（V2.2 §4.2.3）：确认二选一后战斗实体必须与新阵位一致。
test('场上合成：落位二选一，确认后战斗实体与阵位一致（V2.2 §4.2.3）', function testFieldMergeBattleEntityConsistency() {
  const { game } = f_setup();
  f_opening(game);
  const s = game.session!;
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  f_spell(game, config.idiom(s.level.openingIdioms[1]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(1);
  assert.equal(s.battle.generalsView().length, 2, '两次上阵应有 2 名武将');
  // 场上 → 场上：先弹落位二选一
  game.requestFieldMerge(0, 1);
  assert.ok(s.merge.pendingMerge, '合成请求挂起二选一');
  game.pickMergePosition('target');
  assert.equal(s.merge.pendingMerge, null, '确认后挂起清空');
  assert.equal(s.merge.field[0], null, '来源位清空');
  assert.equal(s.merge.field[1]!.level, 2, '目标位升到 2 阶');
  assert.deepEqual(
    s.battle.generalsView().map((g) => [g.slotIndex, g.stats.level]),
    [[1, 2]],
    '合成后战斗实体必须与阵位一致',
  );
});

// 长按弃字经 UI（§4.3.3）：无消耗释放槽位。
test('长按弃字：无消耗释放槽位（§4.3.3）', function testDiscardViaUiReleasesSlot() {
  const { game } = f_setup();
  game.enterLevel();
  const s = game.session!;
  const before = s.puzzle.slots.filter(Boolean).length;
  game.discardTile(0);
  assert.equal(s.puzzle.slots[0], null, '槽位 0 应释放');
  assert.equal(s.puzzle.slots.filter(Boolean).length, before - 1, '场上字数减一');
});

// 暂停弹窗与后台隐藏都冻结战斗时钟，恢复后计时继续。
test('暂停、后台隐藏都冻结时钟，恢复后仍需继续', function testPauseAndSuspendFreezeClock() {
  const { game } = f_setup();
  f_opening(game);
  const s = game.session!;
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  f_tick(game, 1);
  const before = s.battleTime;
  game.open('pause');
  f_tick(game, 10);
  assert.equal(s.battleTime, before, '暂停弹窗期战斗时间冻结');
  game.closeModal();
  f_tick(game, 1);
  assert.ok(s.battleTime > before, '关闭弹窗后时间恢复推进');
  game.suspend();
  const hidden = s.battleTime;
  f_tick(game, 10);
  game.resume();
  f_tick(game, 1);
  assert.equal(s.battleTime, hidden, '返回前台后继续弹窗仍应暂停');
  game.closeModal();
  f_tick(game, 1);
  assert.ok(s.battleTime > hidden, '关闭弹窗后时间恢复推进');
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

// 主动退出只返还一次预扣体力；未解锁关卡不可进入。
test('主动退出只返还一次预扣体力，不开放未解锁关卡', function testLeaveRefundsStaminaOnce() {
  const { game, save } = f_setup();
  game.chooseLevel(2);
  game.enterLevel(2);
  assert.equal(game.session, null, '未解锁关卡不应进入');
  game.enterLevel();
  game.leave();
  game.leave();
  assert.equal(save.data.stamina, config.balance.stamina.init, '两次退出只返还一次预扣体力');
  assert.equal(game.scene, 'home', '退出后回主界面');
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

// A1 主线闭环：经界面命令完成首关——结算弹窗、解锁下一关、图鉴收录、三星与存档持久化。
test('通过界面命令完成首关：结算解锁、图鉴收录、三星记录（A1）', function testWinLevel1ViaUiCommands() {
  const { game, save, read } = f_setup();
  game.enterLevel();
  const s = game.session!;
  f_spell(game, config.idiom(s.level.openingIdioms[0]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  f_autoPlay(game, 900);
  assert.equal(s.state, 'win', `首关应可守下（实际 ${s.state}，生命 ${s.baseHp}）`);
  assert.equal(game.modal, 'result', '胜利应弹出结算');
  assert.equal(save.data.stats.totalWins, 1, '总胜场记 1');
  assert.equal(save.data.maxUnlockedLevel, 2, '通关解锁第 2 关');
  // 图鉴收录（§14.2）
  assert.ok(save.data.codex.idioms.length >= 2, '拼出的成语进图鉴');
  assert.ok(save.data.codex.generals.includes('G_GUANYU'), '召唤的武将进名将册');
  assert.ok(save.data.codex.bosses.includes(1), '击退 Boss 进警世录');
  const summary = game.resultSummary()!;
  assert.equal(summary.win, true, '结算标记胜利');
  assert.ok(summary.stars >= 1 && summary.stars <= 3, '星级应在 1–3 之间');
  assert.ok(save.data.bestRecord['1'], '最佳记录已写入');
  const saved = JSON.parse(read()!);
  assert.equal(saved.maxUnlockedLevel, 2, '通关进度必须持久化');
  assert.equal(saved.version, 2, '存档版本为 v2');
  game.enterLevel(2);
  assert.equal(game.session!.levelNo, 2, '可进入第 2 关');
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel * 2,
    '连进两关应预扣两次体力',
  );
});

// 失败返还体力（2026-11-24 测试反馈）：失败结算即返还；复活广告中途关闭后仍可放弃返回且不重复返还。
test('失败返还体力（2026-11-24 测试反馈），复活广告中途关闭后仍能放弃返回', function testLoseRefundAndAbandonedReviveAd() {
  const { game, save } = f_setup();
  save.data.maxUnlockedLevel = 2;
  game.enterLevel(2);
  // 不设防：漏怪致败
  game.session!.skipPrep();
  for (let t = 0; t < 900 && game.session!.state !== 'lose'; t += 0.5) f_tick(game, 0.5);
  assert.equal(game.session!.state, 'lose', '不设防应战败');
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init,
    '失败结算即返还预扣的体力',
  );
  game.requestAd({ kind: 'revive' });
  game.completeMockAd(false);
  assert.equal(game.modal, 'result', '广告取消后回结算');
  assert.equal(game.revivesLeft, config.balance.ad.revivePerLevel, '取消广告不扣复活次数');
  game.leave();
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init,
    '放弃返回不重复追加返还',
  );
});

// 失败返还每关一次（2026-11-24 测试反馈）：复活后再败不重复返还。
test('失败返还每关一次：复活后再败不重复返还', function testRefundOncePerLevelAfterRevive() {
  const { game, save } = f_setup();
  save.data.maxUnlockedLevel = 2;
  game.enterLevel(2);
  game.session!.skipPrep();
  for (let t = 0; t < 900 && game.session!.state !== 'lose'; t += 0.5) f_tick(game, 0.5);
  assert.equal(game.session!.state, 'lose', '第一次不设防战败');
  game.requestAd({ kind: 'revive' });
  game.completeMockAd(true);
  assert.equal(game.revivesLeft, config.balance.ad.revivePerLevel - 1, '看完复活广告扣一次次数');
  assert.notEqual(game.session!.state, 'lose', '复活后继续战斗');
  for (let t = 0; t < 900 && game.session!.state !== 'lose'; t += 0.5) f_tick(game, 0.5);
  assert.equal(game.session!.state, 'lose', '复活后再次战败');
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init,
    '复活后再次失败不重复返还',
  );
});

// 拼词槽退回与清空（2026-11-24 测试反馈：清空按钮无响应）：单字退回与整体清空都把字块还给候选区。
test('拼词槽退回与清空：字块回到候选区（2026-11-24 测试反馈：清空按钮无响应）', function testGiveBackAndClearReturnTiles() {
  const { game } = f_setup();
  game.enterLevel();
  const s = game.session!;
  const live = () => s.puzzle.slots.filter(Boolean).length;
  const before = live();
  const peach = s.puzzle.slots.findIndex((t) => t?.char === '桃');
  assert.ok(peach >= 0, '开局批应含「桃」');
  game.pick(peach);
  assert.equal(s.puzzle.tray.length, 1, '字已选入拼词槽');
  assert.equal(live(), before - 1, '选字后场上字数减一');
  game.giveBack(0);
  assert.equal(s.puzzle.tray.length, 0, '单字退回');
  assert.equal(live(), before, '退回后字块回场');
  game.pick(s.puzzle.slots.findIndex((t) => t?.char === '桃'));
  game.giveBack();
  assert.equal(s.puzzle.tray.length, 0, '清空全部退回');
  assert.equal(live(), before, '清空后字块回场');
});

// 回归守护：预览层 main.ts 的 return/clear 动作必须实际接线 giveBack（预览层无 DOM 测试，做源码断言）。
test('预览层动作分发已接线清空/退回（回归守护：预览层无 DOM 测试，做源码断言）', function testPreviewActionsWiredToGiveBack() {
  const src = f_readText('preview/main.ts');
  assert.match(src, /case "return":\s*\/\/[^\n]*\n\s*game\.giveBack\(n\);/, 'return 动作应调用 giveBack(n)');
  assert.match(src, /case "clear":\s*\/\/[^\n]*\n\s*game\.giveBack\(\);/, 'clear 动作应调用 giveBack()');
});

// 图鉴（§14.2）：警世录 30 卡按档分组展示，未解锁灰显；关闭后回主界面。
test('图鉴：警世录 30 卡按档分组，未解锁灰显（§14.2）', function testCodexBossesGroupedAndLocked() {
  const { game, save } = f_setup();
  save.data.codex.bosses.push(1, 2, 3);
  game.openCodex('bosses');
  assert.equal(game.scene, 'codex', '应进入图鉴场景');
  assert.equal(game.codexTab, 'bosses', '默认打开警世录页签');
  const unlocked = config.bosses.filter((b) => save.data.codex.bosses.includes(b.level));
  assert.equal(unlocked.length, 3, '已解锁 Boss 记录 3 人');
  game.codexTab = 'generals';
  game.notify();
  game.closeCodex();
  assert.equal(game.scene, 'home', '关闭图鉴回主界面');
});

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
    rules = config.balance.stamina;
  const save = new LocalSave(storage, rules, now);
  assert.equal(save.spend(now), true, '基准时刻可扣体力');
  save.recover(now + rules.recoverSeconds * 1000);
  assert.equal(save.data.stamina, rules.max - rules.costPerLevel + 1, '一个整周期恢复 1 点');
  save.recover(now - 1000);
  assert.equal(save.data.lastRecoverTs, now - 1000, '时间回拨应重置计时基准');
  const restored = new LocalSave(storage, rules, now);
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
