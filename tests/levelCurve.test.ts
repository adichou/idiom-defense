import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigService, applyLevelUp } from '../assets/scripts/config/ConfigService';

const CONFIG_DIR = path.resolve(import.meta.dirname, '../assets/resources/config');
const load = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, n), 'utf-8')) as T;

const config = new ConfigService({
  idioms: load('idioms.json'),
  generals: load('generals.json'),
  balance: load('balance.json'),
  levels: load('levels.json'),
  mapTemplates: load('map-templates.json'),
});

test('关羽动态星级：2★→5★ 攻击力查表（需求 §15.1.1）', () => {
  const gy = config.general('G_GUANYU');
  assert.equal(config.resolveStar(gy, 1), 2);
  assert.equal(config.resolveStar(gy, 5), 2);
  assert.equal(config.resolveStar(gy, 6), 3);
  assert.equal(config.resolveStar(gy, 16), 4);
  assert.equal(config.resolveStar(gy, 23), 5);
  assert.equal(config.resolveStats(gy, 1).atk, 40);
  assert.equal(config.resolveStats(gy, 6).atk, 60);
  assert.equal(config.resolveStats(gy, 16).atk, 80);
  assert.equal(config.resolveStats(gy, 23).atk, 100);
  assert.equal(config.resolveStats(gy, 23).range, 280);
});

test('5★ 关羽升阶曲线：100→140→224 / 6%→26%→56%（需求 §4.5 示例）', () => {
  const gy = config.general('G_GUANYU');
  const lv1 = config.resolveStats(gy, 23, 1);
  const lv2 = config.resolveStats(gy, 23, 2);
  const lv3 = config.resolveStats(gy, 23, 3);
  assert.equal(lv1.atk, 100);
  assert.equal(lv2.atk, 140);
  assert.equal(lv3.atk, 224);
  assert.equal(lv1.critRate, 0.06);
  assert.equal(lv2.critRate, 0.26);
  assert.equal(lv3.critRate, 0.56);
  assert.ok(Math.abs(lv2.atkSpeed - 1.265) < 1e-9);
  assert.ok(Math.abs(lv3.atkSpeed - 1.518) < 1e-9);
});

test('2★ 陆逊（法术型）：40→56→89.6（需求 §4.5 示例）', () => {
  const lx = config.general('G_LUXUN');
  const lv1 = config.resolveStats(lx, 2, 1);
  const lv3 = config.resolveStats(lx, 2, 3);
  assert.equal(lv1.atk, 40);
  assert.equal(lv1.projectileType, 'spell');
  assert.equal(lv1.range, 300);
  assert.ok(Math.abs(lv3.atk - 89.6) < 1e-9);
  assert.ok(Math.abs(lv3.atkSpeed - 1.22 * 1.15 * 1.2) < 1e-9);
});

test('固定星级武将属性由星级唯一确定', () => {
  const zy = config.resolveStats(config.general('G_ZHOUYU'), 6, 1);
  assert.equal(zy.atk, 60);
  assert.equal(zy.critRate, 0.05);
  assert.ok(Math.abs(zy.atkSpeed - 1.2) < 1e-9);
  assert.equal(zy.range, 305);
});

test('暴击率上限 75% 截断（需求 §4.5）', () => {
  const base = {
    generalId: 'X', name: 'X', level: 1, star: 5 as const,
    atk: 1, critRate: 0.7, atkSpeed: 1, range: 1, projectileType: 'melee' as const,
  };
  const up = applyLevelUp(base, config.balance.levelUp, 1);
  assert.equal(up.critRate, 0.75);
});

test('词库前缀集合覆盖长短语中间态（过五关斩六将）', () => {
  const p = config.prefixes;
  for (const part of ['过', '过五', '过五关', '过五关斩', '过五关斩六']) {
    assert.ok(p.has(part), `前缀缺失: ${part}`);
  }
  assert.ok(config.idiomMap.has('过五关斩六将'));
});
