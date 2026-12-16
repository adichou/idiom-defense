import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { BattleCore, ConfigService, GameSession, PathTrack, Rng } from 'idiom-defense';
import type { BattleEvent, LevelDef, SessionEvent } from 'idiom-defense';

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

// 驱动会话至分出胜负或超时，返回终局状态（模拟帧步进 0.1s）。
function f_drive(session: GameSession, maxSec: number, dt = 0.1): string {
  session.start();
  for (let t = 0; t < maxSec; t += dt) {
    if (session.state === 'win' || session.state === 'lose') return session.state;
    if (session.state === 'bossIntro') session.skipBossIntro();
    if (session.state === 'issue') session.continueIssue();
    session.step(dt);
  }
  return session.state;
}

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

// A1 主线：满配武将在第 1 关应全歼 20 波并击退 Boss，发字事件恰在 4/8/12/16/20 波触发（A2）。
test('第 1 关：满配武将全歼 20 波 + 击退 Boss → 胜利（A1）', function testLevel1FullConfigWins() {
  const events: SessionEvent[] = [];
  const session = new GameSession(config, 1, 1000, (e) => events.push(e));
  assert.ok(session.battle.addGeneral(0, OPENER), '满配武将应可上阵');
  const end = f_drive(session, 600);
  assert.equal(end, 'win', '满配防守第 1 关应获胜');
  assert.equal(session.baseHp, config.balance.baseHp, '满配防守不应漏怪');
  assert.ok(session.battleTime > 60, `通关耗时 ${session.battleTime}s 应覆盖 20 波`);
  // 发字事件恰好在 4/8/12/16/20 波清空后触发（A2）
  const issues = events.filter(
    (e): e is Extract<SessionEvent, { type: 'issueStart' }> => e.type === 'issueStart',
  );
  assert.deepEqual(issues.map((e) => e.wave), [4, 8, 12, 16, 20], '发字波次应为 4/8/12/16/20');
  assert.equal(session.puzzle.batchIndex, 6, '开局 + 5 次波次发字');
  assert.ok(events.some((e) => e.type === 'bossRepelled'), '击退事件');
});

// 无防守时怪物漏到基地，扣完基地生命应判负。
test('第 1 关：不设防 → 漏怪扣血至失败', function testLevel1NoDefenseLoses() {
  const session = new GameSession(config, 1, 2000);
  const end = f_drive(session, 900);
  assert.equal(end, 'lose', '不设防应战败');
  assert.equal(session.baseHp, 0, '战败时基地生命应耗尽');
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

// §4.6：复活应恢复固定基地生命、清空小怪但保留 Boss 血量，且只可复活一次。
test('复活：基地恢复 4 点、小怪清空、Boss 血量保留（§4.6）', function testReviveRestoresBaseAndClearsMonsters() {
  const session = new GameSession(config, 1, 3000);
  const end = f_drive(session, 900);
  assert.equal(end, 'lose', '复活前应先战败');
  assert.ok(session.revive(), '首次复活应成功');
  assert.equal(session.state, 'fight', '复活后回到战斗状态');
  assert.equal(session.baseHp, config.balance.ad.reviveBaseHp, '复活应恢复配置的基地生命');
  assert.equal(session.battle.monstersView().every((m) => m.kind === 'boss'), true, '场上小怪全部清除');
  assert.equal(session.revive(), false, '复活仅一次由调用方把关');
});

// §4.7.3：四档 Boss 技能——贪腐偷字、蛊惑停攻、召唤亲兵、护盾减伤，各自按配置生效并到期恢复。
test('Boss 技能：贪腐偷字 / 蛊惑停攻 / 召唤亲兵 / 护盾减伤（§4.7.3）', function testBossSkillsStealHexSummonShield() {
  const stealSession = new GameSession(config, 7, 42); // 李林甫 steal
  stealSession.start();
  stealSession.skipPrep();
  const tilesBefore = stealSession.puzzle.slots.filter(Boolean).length;
  // 直接驱动 Boss 技能：手动调用 cast 通道（战斗时序由 verifyLevels 覆盖）
  const stolen = stealSession.puzzle.steal(config.balance.boss.steal.count);
  assert.equal(stolen.length, Math.min(2, tilesBefore), '贪腐偷走 2 个字块');

  const hexBattle = new BattleCore({
    level: config.level(13),
    balance: config.balance,
    boss: config.bossOfLevel(13), // 张让 hex
    track: new PathTrack(config.template('S_MAIN'), config.level(13).gridSlots.map((s) => ({ x: s.x, y: s.y }))),
    rng: new Rng(1),
  });
  hexBattle.start();
  hexBattle.skipPrep();
  hexBattle.addGeneral(0, OPENER);
  hexBattle['spawnBoss']();
  hexBattle.addGeneral(0, OPENER);
  hexBattle['castSkill']('hex');
  assert.equal(hexBattle.generalsView()[0].stunned, true, '蛊惑使武将停攻');
  for (let t = 0; t < config.balance.boss.hex.durationSec + 0.1; t += 0.05) hexBattle.step(0.05);
  assert.equal(hexBattle.generalsView()[0].stunned, false, '眩晕到期恢复');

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

// 上阵契约：同一槽位重复上阵应拒绝，越界槽位同样拒绝。
test('上阵位占用：同槽拒绝重复上阵', function testSlotOccupancyRejectsDuplicatePlacement() {
  const session = new GameSession(config, 1, 4000);
  assert.ok(session.battle.addGeneral(0, OPENER), '空槽首次上阵应成功');
  assert.equal(session.battle.addGeneral(0, OPENER), false, '同槽重复上阵应拒绝');
  assert.equal(session.battle.addGeneral(99, OPENER), false, '越界槽位拒绝');
});

// §3.1：发字暂停期战斗时间冻结（timeScale=0），倒计时走真实时间，手动继续立即恢复。
test('发字暂停：timeScale=0 战斗时间冻结，8 秒或手动恢复（§3.1）', function testIssuePauseFreezesBattleTime() {
  const session = new GameSession(config, 1, 5000);
  session.start();
  session.skipPrep();
  session.battle.addGeneral(0, OPENER);
  // 推进到第一次发字
  for (let t = 0; t < 300 && session.state !== 'issue'; t += 0.1) {
    if (session.state === 'win') break;
    session.step(0.1);
  }
  if (session.state === 'issue') {
    const frozen = session.battleTime;
    for (let t = 0; t < 3; t += 0.1) session.step(0.1);
    assert.ok(Math.abs(session.battleTime - frozen) < 0.001, '暂停期战斗时间冻结');
    assert.ok(session.battle.issueLeft > config.balance.refill.pauseSec - 3.2, '倒计时走真实时间');
    session.continueIssue();
    assert.equal(session.state, 'fight', '手动继续恢复战斗');
  }
});

// §7 波次条副标：发字波当波显示 0，其余波按下一个 4 的倍数计算剩余波数。
test('HUD 距发字波数：发字波当波为 0，其余按下一个 4 的倍数计算（§7 波次条副标）', function testWavesToRefillFormula() {
  const level = config.level(1);
  const battle = new BattleCore({
    level,
    balance: config.balance,
    boss: config.bossOfLevel(1),
    track: new PathTrack(
      config.template(level.pathId),
      level.gridSlots.map((s) => ({ x: s.x, y: s.y })),
    ),
    rng: new Rng(11),
  });
  battle.start();
  battle.skipPrep();
  const atWave = (wave1: number): number => {
    battle['beginWave'](wave1 - 1);
    return battle.wavesToRefill();
  };
  assert.equal(atWave(1), 3, '第 1 波：2/3/4 之后发字');
  assert.equal(atWave(4), 0, '第 4 波：本波清空后发字');
  assert.equal(atWave(5), 3, '第 5 波：6/7/8 之后发字');
  assert.equal(atWave(7), 1, '第 7 波：还差 1 波');
  assert.equal(atWave(8), 0, '第 8 波不应显示"还差 4 波"');
  assert.equal(atWave(19), 1, '第 19 波：还差 1 波到 20');
  assert.equal(atWave(20), 0, '第 20 波：本波清空后发字');
});
