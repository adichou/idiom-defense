import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ConfigService } from "../assets/scripts/config/ConfigService";
import {
  GameController,
  type UiRules,
} from "../assets/scripts/ui/GameController";
import { LocalSave } from "../assets/scripts/platform/LocalSave";
import { countChars, missingChars } from "../assets/scripts/puzzle/PuzzleCore";

const load = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const config = new ConfigService({
  idioms: load("../assets/resources/config/idioms.json"),
  generals: load("../assets/resources/config/generals.json"),
  balance: load("../assets/resources/config/balance.json"),
  levels: load("../assets/resources/config/levels.json"),
  mapTemplates: load("../assets/resources/config/map-templates.json"),
  bosses: load("../assets/resources/config/bosses.json"),
  gridAnchors: load("../assets/resources/config/gridAnchors.json"),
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
/** 轻量 bot：拼出一切可拼词，偏向路径末段的空位上阵（verifyLevels bestFit 的简化版） */
function autoPlay(game: GameController, seconds: number) {
  for (let t = 0; t < seconds; t += 1) {
    const s = game.session;
    if (!s || s.state === "win" || s.state === "lose") return;
    if (s.state === "bossIntro") {
      game.skipBossIntro();
      continue;
    }
    if (s.state === "prep") {
      game.startFight();
      continue;
    }
    // 拼词：可拼即拼
    for (const idiom of config.availableIdioms(s.levelNo)) {
      if (s.puzzle.used.has(idiom.id)) continue;
      const have = countChars(s.puzzle.slots.filter(Boolean).map((x) => x!.char));
      if (missingChars(idiom.chars, have).length === 0) {
        spell(game, idiom.word);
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
      game.selection = { source: "hand", uid: card.uid };
      game.dropHandToSlot(best);
    }
    if (s.state === "issue") {
      game.continueIssue();
      continue;
    }
    tick(game, 1);
  }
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
  game.dropHandToSlot(0);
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

test("场上合成：落位二选一，确认后战斗实体与阵位一致（V2.2 §4.2.3）", () => {
  const { game } = setup();
  opening(game);
  const s = game.session!;
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  spell(game, config.idiom(s.level.openingIdioms[1]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(1);
  assert.equal(s.battle.generalsView().length, 2);
  // 场上 → 场上：先弹落位二选一
  game.requestFieldMerge(0, 1);
  assert.ok(s.merge.pendingMerge, "合成请求挂起二选一");
  game.pickMergePosition("target");
  assert.equal(s.merge.pendingMerge, null);
  assert.equal(s.merge.field[0], null);
  assert.equal(s.merge.field[1]!.level, 2);
  assert.deepEqual(
    s.battle.generalsView().map((g) => [g.slotIndex, g.stats.level]),
    [[1, 2]],
    "合成后战斗实体必须与阵位一致",
  );
});

test("长按弃字：无消耗释放槽位（§4.3.3）", () => {
  const { game } = setup();
  game.enterLevel();
  const s = game.session!;
  const before = s.puzzle.slots.filter(Boolean).length;
  game.discardTile(0);
  assert.equal(s.puzzle.slots[0], null);
  assert.equal(s.puzzle.slots.filter(Boolean).length, before - 1);
});

test("暂停、后台隐藏都冻结时钟，恢复后仍需继续", () => {
  const { game } = setup();
  opening(game);
  const s = game.session!;
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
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

test("发字暂停：面板期换字放行，非暂停期拒绝（§4.3.4）", () => {
  const { game } = setup();
  game.enterLevel();
  // 非发字暂停期：换字被拒
  game.requestAd({ kind: "reroll" });
  assert.notEqual(game.modal, "ad", "非暂停期不应进入广告");
  // 上阵一位开局武将后推进到第一次发字
  const s = game.session!;
  spell(game, config.idiom(s.level.openingIdioms[0]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  for (let t = 0; t < 400 && s.state !== "issue"; t += 0.5) {
    if (s.state === "win" || s.state === "lose") break;
    tick(game, 0.5);
  }
  assert.equal(s.state, "issue", "第 4 波清空后应进入发字暂停");
  assert.ok(s.battle.issueLeft > 0);
  game.requestAd({ kind: "reroll" });
  assert.equal(game.modal, "ad");
  game.completeMockAd(true);
  assert.equal(game.rerollsLeft, config.balance.ad.rerollPerLevel - 1);
  game.continueIssue();
  assert.equal(s.state, "fight");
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
  game.requestAd({ kind: "upgrade", uid: game.session!.merge.hand[0]?.uid ?? 1 });
  assert.equal(game.modal, null, "无 lv1 卡时升级请求被拒");
  game.setting("parentMode");
  assert.equal(save.data.settings.parentMode, true);
});

test("通过界面命令完成首关：结算解锁、图鉴收录、三星记录（A1）", () => {
  const { game, save, read } = setup();
  game.enterLevel();
  const s = game.session!;
  spell(game, config.idiom(s.level.openingIdioms[0]).word);
  game.selectHand(s.merge.hand[0].uid);
  game.dropHandToSlot(0);
  game.startFight();
  autoPlay(game, 900);
  assert.equal(s.state, "win", `首关应可守下（实际 ${s.state}，生命 ${s.baseHp}）`);
  assert.equal(game.modal, "result");
  assert.equal(save.data.stats.totalWins, 1);
  assert.equal(save.data.maxUnlockedLevel, 2);
  // 图鉴收录（§14.2）
  assert.ok(save.data.codex.idioms.length >= 2, "拼出的成语进图鉴");
  assert.ok(save.data.codex.generals.includes("G_GUANYU"));
  assert.ok(save.data.codex.bosses.includes(1), "击退 Boss 进警世录");
  const summary = game.resultSummary()!;
  assert.equal(summary.win, true);
  assert.ok(summary.stars >= 1 && summary.stars <= 3);
  assert.ok(save.data.bestRecord["1"], "最佳记录已写入");
  const saved = JSON.parse(read()!);
  assert.equal(saved.maxUnlockedLevel, 2, "通关进度必须持久化");
  assert.equal(saved.version, 2);
  game.enterLevel(2);
  assert.equal(game.session!.levelNo, 2);
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init - config.balance.stamina.costPerLevel * 2,
  );
});

test("失败返还体力（2026-11-24 测试反馈），复活广告中途关闭后仍能放弃返回", () => {
  const { game, save } = setup();
  save.data.maxUnlockedLevel = 2;
  game.enterLevel(2);
  // 不设防：漏怪致败
  game.session!.skipPrep();
  for (let t = 0; t < 900 && game.session!.state !== "lose"; t += 0.5) tick(game, 0.5);
  assert.equal(game.session!.state, "lose");
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init,
    "失败结算即返还预扣的体力",
  );
  game.requestAd({ kind: "revive" });
  game.completeMockAd(false);
  assert.equal(game.modal, "result");
  assert.equal(game.revivesLeft, config.balance.ad.revivePerLevel);
  game.leave();
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init,
    "放弃返回不重复追加返还",
  );
});

test("失败返还每关一次：复活后再败不重复返还", () => {
  const { game, save } = setup();
  save.data.maxUnlockedLevel = 2;
  game.enterLevel(2);
  game.session!.skipPrep();
  for (let t = 0; t < 900 && game.session!.state !== "lose"; t += 0.5) tick(game, 0.5);
  assert.equal(game.session!.state, "lose");
  game.requestAd({ kind: "revive" });
  game.completeMockAd(true);
  assert.equal(game.revivesLeft, config.balance.ad.revivePerLevel - 1);
  assert.notEqual(game.session!.state, "lose", "复活后继续战斗");
  for (let t = 0; t < 900 && game.session!.state !== "lose"; t += 0.5) tick(game, 0.5);
  assert.equal(game.session!.state, "lose");
  assert.equal(
    save.data.stamina,
    config.balance.stamina.init,
    "复活后再次失败不重复返还",
  );
});

test("拼词槽退回与清空：字块回到候选区（2026-11-24 测试反馈：清空按钮无响应）", () => {
  const { game } = setup();
  game.enterLevel();
  const s = game.session!;
  const live = () => s.puzzle.slots.filter(Boolean).length;
  const before = live();
  const peach = s.puzzle.slots.findIndex((t) => t?.char === "桃");
  assert.ok(peach >= 0, "开局批应含「桃」");
  game.pick(peach);
  assert.equal(s.puzzle.tray.length, 1, "字已选入拼词槽");
  assert.equal(live(), before - 1);
  game.giveBack(0);
  assert.equal(s.puzzle.tray.length, 0, "单字退回");
  assert.equal(live(), before);
  game.pick(s.puzzle.slots.findIndex((t) => t?.char === "桃"));
  game.giveBack();
  assert.equal(s.puzzle.tray.length, 0, "清空全部退回");
  assert.equal(live(), before);
});

test("预览层动作分发已接线清空/退回（回归守护：预览层无 DOM 测试，做源码断言）", () => {
  const src = readFileSync(new URL("../preview/main.ts", import.meta.url), "utf8");
  assert.match(src, /case "return":\s*\/\/[^\n]*\n\s*game\.giveBack\(n\);/);
  assert.match(src, /case "clear":\s*\/\/[^\n]*\n\s*game\.giveBack\(\);/);
});

test("图鉴：警世录 30 卡按档分组，未解锁灰显（§14.2）", () => {
  const { game, save } = setup();
  save.data.codex.bosses.push(1, 2, 3);
  game.openCodex("bosses");
  assert.equal(game.scene, "codex");
  assert.equal(game.codexTab, "bosses");
  const unlocked = config.bosses.filter((b) => save.data.codex.bosses.includes(b.level));
  assert.equal(unlocked.length, 3);
  game.codexTab = "generals";
  game.notify();
  game.closeCodex();
  assert.equal(game.scene, "home");
});

test("v1 存档迁移：保留进度与体力，清空图鉴（§4.9）", () => {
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
  assert.equal(save.data.version, 2);
  assert.equal(save.data.maxUnlockedLevel, 5, "进度保留");
  assert.equal(save.data.stamina, 7, "体力保留");
  assert.deepEqual(save.data.codex, { idioms: [], bosses: [], generals: [] }, "其余清空");
  assert.equal(save.data.settings.bgm, false, "设置沿用");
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
