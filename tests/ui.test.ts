import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ConfigService } from "../assets/scripts/config/ConfigService";
import {
  GameController,
  type UiRules,
} from "../assets/scripts/ui/GameController";
import { LocalSave } from "../assets/scripts/platform/LocalSave";

const load = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const config = new ConfigService({
  idioms: load("../assets/resources/config/idioms.json"),
  generals: load("../assets/resources/config/generals.json"),
  balance: load("../assets/resources/config/balance.json"),
  levels: load("../assets/resources/config/levels.json"),
  mapTemplates: load("../assets/resources/config/map-templates.json"),
});
const rules: UiRules = load("../assets/resources/ui/rules.json");
function setup(mockAds = true) {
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
function tick(game: GameController, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds / rules.fixedStep); i++)
    game.tick(rules.fixedStep);
}
function spell(game: GameController, word: string) {
  for (const ch of word) {
    const index = game.session!.puzzle.slots.findIndex((s) => s?.char === ch);
    assert.ok(index >= 0, `当前字块中应存在「${ch}」，要拼的词为「${word}」`);
    game.pick(index);
  }
  tick(game, rules.meaningSeconds + 0.05);
}
function opening(game: GameController) {
  game.enterLevel();
  spell(game, config.idiom(game.session!.level.openingIdioms[0]).word);
}

test("首关引导等待拼词上阵，开始命令提前不可跳过", () => {
  const { game, save } = setup();
  game.enterLevel();
  tick(game, 10);
  game.startFight();
  assert.equal(game.session!.state, "prep", "未上阵时不能开战");
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel,
  );
  const s = game.session!;
  spell(game, config.idiom(s.level.openingIdioms[0]).word);
  assert.equal(s.merge.hand.length, 1, "拼出成语应生成一张待命卡");
  game.selectHand(s.merge.hand[0].uid);
  game.slot(0);
  game.startFight();
  assert.equal(s.state, "fight");
  assert.equal(s.battle.generalsView().length, 1);
});

test("释义至少展示配置时长，展示期间拒绝点击与战斗推进", () => {
  const { game } = setup();
  game.enterLevel();
  const s = game.session!;
  for (const ch of config.idiom(s.level.openingIdioms[0]).chars)
    game.pick(s.puzzle.slots.findIndex((t) => t?.char === ch));
  assert.ok(game.meaning);
  game.selectHand(s.merge.hand[0].uid);
  assert.equal(game.selection, null, "释义显示期间不应透传到手牌");
  tick(game, rules.meaningSeconds / 2);
  assert.ok(game.meaning, "释义不能提前消失");
  tick(game, rules.meaningSeconds);
  assert.equal(game.meaning, null);
});

test("场上合成只留下升级武将，被消耗阵位不再攻击", () => {
  const { game } = setup();
  opening(game);
  const s = game.session!;
  game.selectHand(s.merge.hand[0].uid);
  game.slot(0);
  spell(game, config.idiom(s.level.openingIdioms[1]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.slot(1);
  assert.equal(s.battle.generalsView().length, 2);
  game.slot(0);
  game.slot(1);
  assert.equal(s.merge.field[0], null);
  assert.equal(s.merge.field[1]!.level, 2);
  assert.deepEqual(
    s.battle.generalsView().map((g) => [g.slotIndex, g.stats.level]),
    [[1, 2]],
    "合成后战斗实体必须与阵位一致",
  );
});

test("暂停、后台隐藏都冻结时钟，恢复后仍需继续", () => {
  const { game } = setup();
  opening(game);
  const s = game.session!;
  game.selectHand(s.merge.hand[0].uid);
  game.slot(0);
  game.startFight();
  tick(game, 1);
  const before = s.battleTime;
  game.open("pause");
  tick(game, 10);
  assert.equal(s.battleTime, before);
  game.closeModal();
  tick(game, 1);
  assert.ok(s.battleTime > before);
  game.suspend();
  const hidden = s.battleTime;
  tick(game, 10);
  game.resume();
  tick(game, 1);
  assert.equal(s.battleTime, hidden, "返回前台后继续弹窗仍应暂停");
  game.closeModal();
  tick(game, 1);
  assert.ok(s.battleTime > hidden);
});

test("主动退出只返还一次预扣体力，不开放未解锁关卡", () => {
  const { game, save } = setup();
  game.chooseLevel(2);
  game.enterLevel(2);
  assert.equal(game.session, null);
  game.enterLevel();
  game.leave();
  game.leave();
  assert.equal(save.data.stamina, config.balance.stamina.init);
  assert.equal(game.scene, "home");
});

test("模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求", () => {
  const { game, save } = setup();
  game.enterLevel();
  const before = game.session!.puzzle.slots.map((t) => t?.char);
  game.requestAd({ kind: "reroll" });
  assert.equal(game.modal, "ad");
  game.completeMockAd(false);
  assert.deepEqual(
    game.session!.puzzle.slots.map((t) => t?.char),
    before,
  );
  assert.equal(game.rerollsLeft, config.balance.ad.rerollPerLevel);
  game.requestAd({ kind: "reroll" });
  game.completeMockAd(true);
  assert.equal(game.rerollsLeft, config.balance.ad.rerollPerLevel - 1);
  game.setting("parentMode");
  game.requestAd({ kind: "reroll" });
  assert.equal(game.modal, null);
  assert.equal(save.data.settings.parentMode, true);
});

test("发布模式不模拟广告或发放奖励", () => {
  const { game } = setup(false);
  game.enterLevel();
  game.requestAd({ kind: "reroll" });
  game.completeMockAd(true);
  assert.equal(game.rerollsLeft, config.balance.ad.rerollPerLevel);
  assert.notEqual(game.modal, "ad");
});

test("通过界面命令完成首关，结算解锁、返回、重试扣体力正确", () => {
  const { game, save, read } = setup();
  game.enterLevel();
  const s = game.session!;
  for (const id of s.level.openingIdioms) {
    spell(game, config.idiom(id).word);
    game.selectHand(s.merge.hand[0].uid);
    game.slot(s.merge.field.findIndex((c) => !c));
  }
  game.startFight();
  tick(game, 500);
  assert.equal(
    s.state,
    "win",
    `首关两个开局武将应能守关，实际 ${s.state}，生命 ${s.baseHp}`,
  );
  assert.equal(game.modal, "result");
  assert.equal(save.data.stats.totalWins, 1);
  assert.equal(save.data.maxUnlockedLevel, 2);
  tick(game, 10);
  assert.equal(save.data.stats.totalWins, 1, "结算不得重复累计");
  const saved = JSON.parse(read()!);
  assert.equal(saved.maxUnlockedLevel, 2, "通关进度必须持久化");
  game.enterLevel(2);
  assert.equal(game.session!.levelNo, 2);
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel * 2,
  );
});

test("失败不返还，复活广告中途关闭后仍能放弃返回", () => {
  const { game, save } = setup();
  save.data.maxUnlockedLevel = 2;
  game.enterLevel(2);
  tick(game, 500);
  assert.equal(game.session!.state, "lose");
  game.requestAd({ kind: "revive" });
  game.completeMockAd(false);
  assert.equal(game.modal, "result");
  assert.equal(game.revivesLeft, config.balance.ad.revivePerLevel);
  game.leave();
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel,
  );
});

test("离线恢复按整周期累积，满体力与时间回拨重置计时", () => {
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
  assert.equal(save.spend(now), true);
  save.recover(now + rules.recoverSeconds * 1000);
  assert.equal(save.data.stamina, rules.max - rules.costPerLevel + 1);
  save.recover(now - 1000);
  assert.equal(save.data.lastRecoverTs, now - 1000);
  const restored = new LocalSave(storage, rules, now);
  assert.equal(restored.data.stamina, save.data.stamina);
});

test("存储被禁用或损坏时可进入游戏，写入失败不崩溃", () => {
  const save = new LocalSave(
    {
      read: () => {
        throw new Error("禁止访问");
      },
      write: () => {
        throw new Error("无法写入");
      },
    },
    config.balance.stamina,
  );
  const game = new GameController(config, rules, save);
  game.enterLevel();
  assert.ok(game.session);
  assert.equal(save.storageAvailable, false);
  const corrupt = new LocalSave(
    { read: () => "{bad", write: () => {} },
    config.balance.stamina,
  );
  assert.equal(corrupt.data.maxUnlockedLevel, 1);
});

test("开局换字后，引导改用新字块里可拼出的成语", () => {
  const { game } = setup();
  game.enterLevel();
  game.requestAd({ kind: "reroll" });
  game.completeMockAd(true);
  const target = game.guideIdiom;
  assert.ok(target, "换字保底应提供可用的引导词");
  assert.ok(game.guide.includes(target.word));
  spell(game, target.word);
  assert.equal(game.session!.merge.hand.length, 1, "换字之后也能完成召唤引导");
});
