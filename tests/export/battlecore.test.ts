import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { BattleCore, ConfigService, GameSession, PathTrack, Rng } from 'idiom-defense';
import type { BattleEvent, LevelDef } from 'idiom-defense';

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

const OPENER = { generalId: 'TEST', name: '测试', level: 1, atk: 999999, critRate: 0, atkSpeed: 10, range: 9999, projectileType: 'melee' as const };

// M1 轨道契约：S_MAIN 圆角等距采样长度 ≈1875、点距 12px、O(1) 取点单调推进、终点为出口坐标（V2.0 §4.2.1）。
test('M1 轨道：S_MAIN 等距采样与烘焙格位（V2.0 §4.2.1）', function testM1TrackSamplingAndSlots() {
  const level = config.level(1);
  const track = new PathTrack(
    config.template(level.pathId),
    level.gridSlots.map((s) => ({ x: s.x, y: s.y })),
  );
  assert.equal(track.slots.length, level.slots, '轨道格位数应等于关卡烘焙格位数');
  // 精确长度 ≈1875（文档口径），12px 等距采样
  assert.ok(track.totalLength > 1800 && track.totalLength < 1950, `长度 ${track.totalLength}`);
  assert.ok(Math.abs(track.points.length - track.totalLength / 12) <= 2, '约每 12px 一个采样点');
  // O(1) 取点：起点/终点/中点单调推进
  const p0 = track.posAt(0);
  const pMid = track.posAt(track.totalLength / 2);
  const pEnd = track.posAt(track.totalLength);
  assert.ok(p0.y < pMid.y && pMid.y < pEnd.y, 'y-down 坐标沿路径推进');
  assert.ok(Math.hypot(pEnd.x - 620, pEnd.y - 745) < 2, '终点即出口 (620,745)');
});

// §4.6：Boss 到终点驻留不消失，每 2 秒扣 1 点基地生命直至失败。
test('Boss 驻留：到终点不消失，每 2 秒扣 1 点直至失败（§4.6）', function testBossCampDrainsBaseHp() {
  const level: LevelDef = {
    ...config.level(1),
    perWave: 1,
    baseHpPerMonster: 1,
    bossHp: 10_000_000, // 弱武将打不动 → 必驻留
  };
  const track = new PathTrack(
    config.template(level.pathId),
    level.gridSlots.map((s) => ({ x: s.x, y: s.y })),
  );
  const events: BattleEvent[] = [];
  const weak = { ...OPENER, atk: 1, atkSpeed: 5, range: 9999 };
  const battle = new BattleCore({
    level,
    balance: config.balance,
    boss: config.bossOfLevel(1),
    track,
    rng: new Rng(7),
    onEvent: (e) => events.push(e),
  });
  battle.start();
  battle.skipPrep();
  battle.addGeneral(0, weak);
  for (let t = 0; t < 1200 && battle.state !== 'lose'; t += 0.1) {
    if (battle.state === 'issue') battle.continueIssue();
    if (battle.state === 'bossIntro') battle.skipBossIntro();
    battle.step(0.1);
  }
  assert.equal(battle.state, 'lose', 'Boss 驻留且防守无效时应战败');
  const camps = events.filter((e) => e.type === 'bossCamp');
  assert.equal(camps.length, 1, 'Boss 恰好驻留一次');
  const campAt = events.findIndex((e) => e.type === 'bossCamp');
  const drains = events.slice(campAt).filter((e) => e.type === 'baseHpChanged');
  assert.equal(drains.length, config.balance.baseHp, 'Boss 驻留恰好扣满基地生命');
});

// §4.7.3 内核时序：召唤亲兵（数量与精英属性）与护盾减伤只有画布渲染、页面不可观察；
// 偷字与蛊惑有页面反馈（toast / stunned 卡），已迁 tests/ui/battle.test.ts。
test('Boss 技能内核时序：召唤亲兵 / 护盾减伤（§4.7.3）', function testBossSkillsSummonShieldKernelTiming() {
  const summonSession = new GameSession(config, 19, 42); // 高俅 summon
  summonSession.start();
  summonSession.skipPrep();
  const summonBattle = summonSession.battle;
  summonBattle['spawnBoss']();
  const before = summonBattle.monstersView().length;
  summonBattle['castSkill']('summon');
  assert.equal(summonBattle.monstersView().length - before, config.balance.boss.summon.count, '召唤 2 只亲兵');
  const summoned = summonBattle.monstersView().filter((m) => m.summoned);
  assert.ok(summoned.every((m) => m.kind === 'elite'), '亲兵为精英');

  const shieldSession = new GameSession(config, 25, 42); // 来俊臣 shield
  shieldSession.start();
  shieldSession.skipPrep();
  const shieldBattle = shieldSession.battle;
  shieldBattle['spawnBoss']();
  shieldBattle['castSkill']('shield');
  assert.equal(shieldBattle.monstersView().some((m) => m.kind === 'boss' && m.shielded), true, '护盾激活');
});

// 上阵契约：越界槽位在页面上没有可点击目标，属内核契约；同槽占用拒绝有页面 toast，已迁 tests/ui。
test('上阵位契约：越界槽位拒绝', function testOutOfBoundSlotRejected() {
  const session = new GameSession(config, 1, 4000);
  assert.equal(session.battle.addGeneral(99, OPENER), false, '越界槽位拒绝');
});
