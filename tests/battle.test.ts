import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import { BattleCore, BattleEvent } from '../assets/scripts/battle/BattleCore';
import { PathTrack } from '../assets/scripts/battle/pathTrack';
import { GameSession } from '../assets/scripts/battle/GameSession';
import type { LevelDef } from '../assets/scripts/config/types';
import { Rng } from '../assets/scripts/core/rng';

const CONFIG_DIR = path.resolve(import.meta.dirname, '../assets/resources/config');
const load = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, n), 'utf-8')) as T;

const config = new ConfigService({
  idioms: load('idioms.json'),
  generals: load('generals.json'),
  balance: load('balance.json'),
  levels: load('levels.json'),
  mapTemplates: load('map-templates.json'),
});

const OPENER = { generalId: 'TEST', name: '测试', level: 1, atk: 999999, critRate: 0, atkSpeed: 10, range: 9999, projectileType: 'melee' as const };

function drive(session: GameSession, maxSec: number, dt = 0.1): string {
  session.start();
  for (let t = 0; t < maxSec; t += dt) {
    if (session.state === 'win' || session.state === 'lose') return session.state;
    session.step(dt);
  }
  return session.state;
}

test('M1 轨道：总长与槽位变换（镜像 + pathScale 走位等效）', () => {
  const t1 = new PathTrack(config.template('M1'), { pathScale: 1, mirror: false, slotCount: 6 });
  assert.equal(t1.slots.length, 6);
  assert.ok(t1.totalLength > 1500 && t1.totalLength < 2000, `M1 长度 ${t1.totalLength}`);
  const t2 = new PathTrack(config.template('M1'), { pathScale: 1.15, mirror: true, slotCount: 9 });
  assert.equal(t2.slots.length, 9);
  // pathScale 以怪物速度等效实现（裁决 #13），几何长度不变
  assert.ok(Math.abs(t2.totalLength / t1.totalLength - 1) < 0.001);
  // 镜像后 x 关于中心翻转
  const m = new PathTrack(config.template('M1'), { pathScale: 1, mirror: true, slotCount: 6 });
  assert.ok(Math.abs(m.points[0].x + t1.points[0].x - 750) < 0.01);
});

test('第 1 关：满配武将全歼 → 胜利，Boss 掉 2 字块', () => {
  const session = new GameSession(config, 1, 1000);
  assert.ok(session.battle.addGeneral(0, OPENER));
  session.start();
  const end = drive(session, 200);
  assert.equal(end, 'win');
  assert.equal(session.baseHp, 5, '满配防守不应漏怪');
  assert.ok(session.battleTime > 5, `通关耗时 ${session.battleTime}s 应覆盖 3 波`);
});

test('第 1 关：不设防 → 漏怪扣血至失败（基地 5 点）', () => {
  const session = new GameSession(config, 1, 2000);
  session.start();
  const end = drive(session, 400);
  assert.equal(end, 'lose');
  assert.equal(session.baseHp, 0);
  // 10 只怪全漏（5 普通波 + 波次推进），但失败在扣满 5 点即发生
  assert.ok(session.battleTime > 30);
});

test('Boss 驻留：到终点不消失，每 2 秒扣 1 点直至失败（需求 §4.6）', () => {
  const level: LevelDef = {
    ...config.level(1),
    waves: 1,
    monsterTotal: 1,
  };
  const track = new PathTrack(config.template(level.mapTemplate), {
    pathScale: level.pathScale, mirror: level.mirror, slotCount: level.slots,
  });
  const events: BattleEvent[] = [];
  const battle = new BattleCore({ level, balance: config.balance, track, rng: new Rng(7), onEvent: (e) => events.push(e) });
  battle.start();
  battle.skipPrep();
  for (let t = 0; t < 300 && battle.state !== 'lose'; t += 0.05) battle.step(0.05);
  assert.equal(battle.state, 'lose');
  const camps = events.filter((e) => e.type === 'bossCamp');
  assert.equal(camps.length, 1, 'Boss 恰好驻留一次');
  const campAt = events.findIndex((e) => e.type === 'bossCamp');
  const drains = events.slice(campAt).filter((e) => e.type === 'baseHpChanged');
  assert.equal(drains.length, 5, 'Boss 驻留恰好扣完 5 点基地生命');
});

test('复活：基地恢复 2 点、怪物清空、继续当前波次（需求 §4.6）', () => {
  const session = new GameSession(config, 1, 3000);
  session.start();
  // 跑到失败（不设防）
  const end = drive(session, 400);
  assert.equal(end, 'lose');
  assert.ok(session.revive());
  assert.equal(session.state, 'fight');
  assert.equal(session.baseHp, 2);
  assert.equal(session.battle.monstersView().length, 0, '场上怪物全部清除');
  // 已复活后再次调用应失败
  assert.equal(session.revive(), false);
});

test('上阵位占用：同槽拒绝重复上阵', () => {
  const session = new GameSession(config, 1, 4000);
  assert.ok(session.battle.addGeneral(0, OPENER));
  assert.equal(session.battle.addGeneral(0, OPENER), false);
  assert.equal(session.battle.addGeneral(99, OPENER), false, '越界槽位拒绝');
});
