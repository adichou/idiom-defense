import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../assets/scripts/core/rng';

test('Rng 同种子序列完全一致', () => {
  const a = new Rng(42);
  const b = new Rng(42);
  for (let i = 0; i < 100; i++) assert.equal(a.next(), b.next());
});

test('Rng 不同种子序列不同', () => {
  const a = new Rng(1);
  const b = new Rng(2);
  const seqA = Array.from({ length: 10 }, () => a.next());
  const seqB = Array.from({ length: 10 }, () => b.next());
  assert.notDeepEqual(seqA, seqB);
});

test('next() 落在 [0,1)', () => {
  const r = new Rng(7);
  for (let i = 0; i < 1000; i++) {
    const v = r.next();
    assert.ok(v >= 0 && v < 1);
  }
});

test('pickWeighted 全权重落在单点', () => {
  const r = new Rng(9);
  for (let i = 0; i < 50; i++) assert.equal(r.pickWeighted(['a', 'b'], [0, 1]), 'b');
});

test('pickWeighted 大样本频率符合权重', () => {
  const r = new Rng(123);
  const counts = { a: 0, b: 0 };
  for (let i = 0; i < 10000; i++) {
    counts[r.pickWeighted(['a', 'b'], [7, 3]) as 'a' | 'b']++;
  }
  assert.ok(Math.abs(counts.a / 10000 - 0.7) < 0.03);
});
