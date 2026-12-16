import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { BattleCore, ConfigService, GameSession, PathTrack, Rng } from 'idiom-defense';
import type { BattleEvent, LevelDef, SessionEvent, UnitsDef } from 'idiom-defense';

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

const units = f_load<UnitsDef>('units.json');

const config = new ConfigService({
  idioms: f_load('idioms.json'),
  generals: f_load('generals.json'),
  balance: f_load('balance.json'),
  levels: f_load('levels.json'),
  mapTemplates: f_load('map-templates.json'),
  bosses: f_load('bosses.json'),
  gridAnchors: f_load('gridAnchors.json'),
  units,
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

// A1 主线 + V2.4.2 编成/发字守恒：满配武将在第 1 关全歼 20 波并击退 Boss；
// 发字批恰在 4/8/12/16 波（各 10 字）、其余 15 波清空各补 1 字、第 20 波发 0 字直接进 Boss 过场（C11/C12，共 65 字）。
test('第 1 关：满配全歼 20 波 + 65 字发放节奏 + 第 20 波直接过场（A1/A2/C11/C12）', function testLevel1FullConfigWins() {
  const events: SessionEvent[] = [];
  const session = new GameSession(config, 1, 1000, (e) => events.push(e));
  assert.ok(session.battle.addGeneral(0, OPENER), '满配武将应可上阵');
  const end = f_drive(session, 900);
  assert.equal(end, 'win', '满配防守第 1 关应获胜');
  assert.equal(session.baseHp, config.balance.baseHp, '满配防守不应漏怪');
  assert.ok(session.battleTime > 60, `通关耗时 ${session.battleTime}s 应覆盖 20 波`);
  // 发字批恰在 4/8/12/16 波清空后（V2.4.2：第 20 波清空发 0 字，不再有第 5 批，C11）
  const issues = events.filter(
    (e): e is Extract<SessionEvent, { type: 'issueStart' }> => e.type === 'issueStart',
  );
  assert.deepEqual(issues.map((e) => e.wave), [4, 8, 12, 16], '发字波次应为 4/8/12/16');
  assert.equal(session.puzzle.batchIndex, 5, '开局 + 4 次波次发字批');
  // 波次清空补给恰为白名单 15 波（V2.4.1 C12：不含 4/8/12/16/20）
  const drops = events.filter(
    (e): e is Extract<SessionEvent, { type: 'waveDrop' }> => e.type === 'waveDrop',
  );
  assert.deepEqual(
    drops.map((e) => e.wave),
    config.balance.waves.waveDropWaves,
    '1 字补给波次应恰为白名单 15 波',
  );
  // 65 字守恒：开局 10 + 4 批 ×10 + 15 波 ×1（V2.4.1 §4.3.1）
  const issuedChars = events
    .filter((e): e is Extract<SessionEvent, { type: 'issued' }> => e.type === 'issued')
    .reduce((sum, e) => sum + e.chars.length, 0);
  const droppedChars = drops.length * config.balance.drop.waveDropCount;
  assert.equal(issuedChars + droppedChars, 65, '正常通关发放总量应为 65 字');
  // 第 20 波清空后：直接 bossIntro，无发字暂停（V2.4.1：不弹面板不插暂停）
  const lastClear = events.findIndex((e) => e.type === 'waveCleared' && e.index === 19);
  assert.ok(lastClear >= 0, '应观察到第 20 波清空事件');
  assert.equal(events[lastClear + 1]?.type, 'bossIntro', '第 20 波清空后下一事件应直接是 Boss 登场过场');
  assert.ok(events.some((e) => e.type === 'bossRepelled'), '击退事件');
});

// V2.4.2 编成（C17）：每波 9 小兵 + 1 精英，兵种按 units.json 波次编成 A–E 每四波换组，换组波发提示。
test('第 1 关：每波 9 小兵 + 1 精英，A–E 每四波换组并发提示（C17/V2.4.2）', function testWaveCompositionAndUnitGroups() {
  const events: BattleEvent[] = [];
  const level = config.level(1);
  const battle = new BattleCore({
    level,
    balance: config.balance,
    boss: config.bossOfLevel(1),
    track: new PathTrack(config.template(level.pathId), level.gridSlots.map((s) => ({ x: s.x, y: s.y }))),
    rng: new Rng(21),
    unitForWave: (wave1) => config.unitPlanOf(wave1),
    onEvent: (e) => events.push(e),
  });
  battle.start();
  battle.skipPrep();
  battle.addGeneral(0, OPENER);
  for (let t = 0; t < 900 && battle.state !== 'win'; t += 0.1) {
    if (battle.state === 'issue') battle.continueIssue();
    if (battle.state === 'bossIntro') battle.skipBossIntro();
    battle.step(0.1);
  }
  assert.equal(battle.state, 'win', '满配武将应击退 Boss');
  // 按波归集出生数量：waveStart 事件之间的 monsterSpawn 属同一波
  let wave = 0;
  const perWave = new Map<number, { normal: number; elite: number }>();
  for (const e of events) {
    if (e.type === 'waveStart') {
      wave = e.index + 1;
      perWave.set(wave, { normal: 0, elite: 0 });
    } else if (e.type === 'monsterSpawn') {
      if (e.kind === 'boss') continue; // Boss 在第 20 波清空后单独登场，不计入编成
      const bucket = perWave.get(wave);
      assert.ok(bucket, `出生事件应有所属波次（波 ${wave}）`);
      bucket[e.kind === 'elite' ? 'elite' : 'normal']++;
    }
  }
  assert.equal(perWave.size, 20, '应观察到全部 20 波');
  for (const [wave1, bucket] of perWave) {
    assert.equal(bucket.normal, 9, `第 ${wave1} 波应生成 9 只小兵`);
    assert.equal(bucket.elite, 1, `第 ${wave1} 波应生成 1 只精英`);
  }
  // 换组提示恰在第 5/9/13/17 波（V2.4.2：A–E 每四波换组）
  const notices = events.filter(
    (e): e is Extract<BattleEvent, { type: 'waveUnitChanged' }> => e.type === 'waveUnitChanged',
  );
  assert.deepEqual(notices.map((e) => e.wave), [5, 9, 13, 17], '换组提示应在第 5/9/13/17 波');
  assert.deepEqual(
    notices.map((e) => [e.group, e.smallId, e.eliteId]),
    [
      ['B', 'S02', 'E02'],
      ['C', 'S03', 'E03'],
      ['D', 'S04', 'E04'],
      ['E', 'S05', 'E05'],
    ],
    '换组顺序应按 units.json 波次编成 A→E',
  );
});

// V2.4.2 兵种数值唯一数据源：小兵/精英 hp 与速度由 units.json 倍率乘以关卡基准（C19）。
test('兵种数值：unitHp/unitSpeed 由 units.json 倍率乘以关卡基准（C19）', function testUnitStatsFromConfig() {
  // 巨额基地生命：无防守漏怪推进（怪沿路径行走存活，便于捕获兵种视图），不会判负
  const level: LevelDef = { ...config.level(9), baseHp: 9999 };
  const track = new PathTrack(config.template(level.pathId), level.gridSlots.map((s) => ({ x: s.x, y: s.y })));
  const battle = new BattleCore({
    level,
    balance: config.balance,
    boss: config.bossOfLevel(9),
    track,
    rng: new Rng(5),
    unitForWave: (wave1) => config.unitPlanOf(wave1),
  });
  battle.start();
  battle.skipPrep();
  // 推进到第 9 波（第 9 波属 C 组：S03 ×1.0/×1.0 + E03 ×3.0/×0.85）
  for (let t = 0; t < 900 && battle.waveProgress().current < 9; t += 0.1) {
    if (battle.state === 'issue') battle.continueIssue();
    battle.step(0.1);
  }
  assert.ok(battle.waveProgress().current >= 9, '推进预算内应到第 9 波');
  let smallView: ReturnType<BattleCore['monstersView']>[number] | null = null;
  let eliteView: ReturnType<BattleCore['monstersView']>[number] | null = null;
  for (let t = 0; t < 300 && (!smallView || !eliteView); t += 0.05) {
    battle.step(0.05);
    const view = battle.monstersView();
    smallView ??= view.find((m) => m.kind === 'normal' && m.unitId === 'S03') ?? null;
    eliteView ??= view.find((m) => m.kind === 'elite' && m.unitId === 'E03') ?? null;
  }
  const small = config.units.smallUnits.find((u) => u.id === 'S03')!;
  const elite = config.units.eliteUnits.find((u) => u.id === 'E03')!;
  assert.ok(smallView && eliteView, '第 9 波应出生小兵与精英');
  assert.equal(smallView!.unitId, 'S03', '第 9 波小兵应为 S03');
  assert.equal(eliteView!.unitId, 'E03', '第 9 波精英应为 E03');
  assert.equal(smallView!.maxHp, Math.round(level.baseHpPerMonster * small.hpMul), '小兵 hp = 关卡基准 × units.json hpMul');
  assert.equal(eliteView!.maxHp, Math.round(level.baseHpPerMonster * elite.hpMul), '精英 hp = 关卡基准 × units.json hpMul');
  assert.equal(smallView!.scale, small.scale, '小兵体型取 units.json scale');
  assert.equal(eliteView!.scale, elite.scale, '精英体型取 units.json scale');
});

// §4.6.1（V2.4.1）：Boss 到终点驻留不消失，攻城间隔 = siegeBudgetSec / baseHp（40/10 = 每 4 秒扣 1，C14）。
test('Boss 攻城：驻留后按守城预算每 4 秒扣 1 点直至失败（C14/§4.6.1）', function testBossCampDrainsBaseHp() {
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
    unitForWave: (wave1) => config.unitPlanOf(wave1),
    onEvent: (e) => events.push(e),
  });
  assert.equal(battle.siegeIntervalSec, config.balance.boss.siegeBudgetSec / config.balance.baseHp, '攻城间隔应由守城预算推导（C14）');
  assert.equal(battle.siegeIntervalSec, 4, '守城预算 40 ÷ 生命上限 10 = 每 4 秒扣 1');
  battle.start();
  battle.skipPrep();
  battle.addGeneral(0, weak);
  let campTime: number | null = null;
  const drainTimes: number[] = [];
  for (let t = 0; t < 1200 && battle.state !== 'lose'; t += 0.1) {
    const before = events.length;
    if (battle.state === 'issue') battle.continueIssue();
    if (battle.state === 'bossIntro') battle.skipBossIntro();
    battle.step(0.1);
    if (campTime === null && events.slice(before).some((e) => e.type === 'bossCamp')) campTime = t;
    if (campTime !== null && events.slice(before).some((e) => e.type === 'baseHpChanged')) drainTimes.push(t);
  }
  assert.equal(battle.state, 'lose', 'Boss 驻留且防守无效时应战败');
  const camps = events.filter((e) => e.type === 'bossCamp');
  assert.equal(camps.length, 1, 'Boss 恰好驻留一次');
  const drains = events.filter((e) => e.type === 'baseHpChanged');
  assert.equal(drains.length, config.balance.baseHp, 'Boss 驻留恰好扣满基地生命');
  // 攻城节奏：第一扣发生在驻留后约一个攻城间隔（每 4 秒扣 1，非旧口径 2 秒）
  assert.ok(campTime !== null && drainTimes.length >= 2, '驻留后应观察到至少两次攻城扣血');
  assert.ok(
    drainTimes[0] - campTime! >= 3.8 && drainTimes[0] - campTime! <= 4.3,
    `首次攻城扣血应在驻留后约 4 秒（实际 ${(drainTimes[0] - campTime!).toFixed(1)}s）`,
  );
  assert.ok(
    drainTimes[1] - drainTimes[0] >= 3.8 && drainTimes[1] - drainTimes[0] <= 4.3,
    `第二次攻城扣血应再隔约 4 秒（实际 ${(drainTimes[1] - drainTimes[0]).toFixed(1)}s）`,
  );
});

// §4.6（V2.4.1）：复活应恢复 5 点、清空小怪但保留 Boss 血量，且只可复活一次。
test('复活：基地恢复 5 点、小怪清空、Boss 血量保留（§4.6/V2.4.1）', function testReviveRestoresBaseAndClearsMonsters() {
  const session = new GameSession(config, 1, 3000);
  const end = f_drive(session, 900);
  assert.equal(end, 'lose', '复活前应先战败');
  assert.ok(session.revive(), '首次复活应成功');
  assert.equal(session.state, 'fight', '复活后回到战斗状态');
  assert.equal(session.baseHp, config.balance.ad.reviveBaseHp, '复活应恢复配置的基地生命');
  assert.equal(config.balance.ad.reviveBaseHp, 5, 'V2.4.1 复活回 5 点');
  assert.equal(session.battle.monstersView().every((m) => m.kind === 'boss'), true, '场上小怪全部清除');
  assert.equal(session.revive(), false, '复活仅一次由调用方把关');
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

// §7 波次条副标（V2.4.2）：发字批波当波显示 0，批后按下一批波计算；第 16 波之后不再有发字批。
test('HUD 距发字波数：批波当波为 0，第 16 波后收官归 0（§7/V2.4.2）', function testWavesToRefillFormula() {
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
    unitForWave: (wave1) => config.unitPlanOf(wave1),
  });
  battle.start();
  battle.skipPrep();
  const atWave = (wave1: number): number => {
    battle['beginWave'](wave1 - 1);
    return battle.wavesToRefill();
  };
  assert.equal(atWave(1), 3, '第 1 波：4 波清空后发字');
  assert.equal(atWave(4), 0, '第 4 波：本波清空后发字');
  assert.equal(atWave(5), 3, '第 5 波：8 波清空后发字');
  assert.equal(atWave(7), 1, '第 7 波：还差 1 波');
  assert.equal(atWave(8), 0, '第 8 波不应显示"还差 4 波"');
  assert.equal(atWave(16), 0, '第 16 波：最后一批发字');
  assert.equal(atWave(17), 0, '第 17 波：发字已收官（第 20 波清空直接进 Boss 过场）');
  assert.equal(atWave(19), 0, '第 19 波：发字已收官');
  assert.equal(atWave(20), 0, '第 20 波：清空即迎战 Boss');
});

// V2.4.1 波次补给（§4.3.2）：取字按 7 级放宽表、同关同 seed 可复现、不连续 3 次同字。
test('波次补给：同关同 seed 可复现，序列不连续 3 次同字（§4.3.2/V2.4.1）', function testWaveDropDeterministicAndStreak() {
  // 两个同 seed 会话对照：同一波次序列的补给结果必须逐字一致（可复现）；补给后回收字块避免 18 格占满
  const f_runDrops = (): string[] => {
    const session = new GameSession(config, 1, 7000);
    session.start();
    const seq: string[] = [];
    for (const wave1 of config.balance.waves.waveDropWaves) {
      const r = session.puzzle.waveDrop(wave1, session.level.gridSeed * 31 + wave1);
      assert.equal(r.placed, true, `第 ${wave1} 波补给应入槽（永不空发，C13）`);
      seq.push(r.char!);
      session.puzzle.discard(r.slotIndex!);
    }
    return seq;
  };
  const a = f_runDrops();
  const b = f_runDrops();
  assert.deepEqual(a, b, '同一关同一波 seed 的补给序列应逐字一致');
  assert.equal(a.length, 15, '15 个白名单波各补 1 字');
  // 连字约束：不得连续 3 次给同一个字（按实际发出的字逐次比较）
  for (let i = 2; i < a.length; i++) {
    assert.ok(
      !(a[i] === a[i - 1] && a[i] === a[i - 2]),
      `补给序列不得连续 3 次同字：${a.slice(Math.max(0, i - 2), i + 1).join('')}`,
    );
  }
});
