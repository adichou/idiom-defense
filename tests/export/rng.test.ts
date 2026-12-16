import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from 'idiom-defense';

// 同种子伪随机流应逐位一致，保证关卡烘焙与战斗掉落的可复现性。
test('Rng 同种子序列完全一致', function testRngSameSeedSameSequence() {
  const a = new Rng(42);
  const b = new Rng(42);
  for (let i = 0; i < 100; i++) assert.equal(a.next(), b.next(), `第 ${i} 次采样两个实例应一致`);
});

// 不同种子必须产生不同序列，否则随机源退化、seed 机制失效。
test('Rng 不同种子序列不同', function testRngDifferentSeedDifferentSequence() {
  const a = new Rng(1);
  const b = new Rng(2);
  const seqA = Array.from({ length: 10 }, () => a.next());
  const seqB = Array.from({ length: 10 }, () => b.next());
  assert.notDeepEqual(seqA, seqB, '种子 1 与种子 2 的前 10 个采样不应完全相同');
});

// next() 的值域契约：任意次数的采样都必须落在 [0,1) 区间内。
test('next() 落在 [0,1)', function testNextWithinUnitInterval() {
  const r = new Rng(7);
  for (let i = 0; i < 1000; i++) {
    const v = r.next();
    assert.ok(v >= 0 && v < 1, `第 ${i} 次采样值 ${v} 应落在 [0,1)`);
  }
});

// 其余项权重为 0 时，pickWeighted 应恒选唯一非零权重项。
test('pickWeighted 全权重落在单点', function testPickWeightedCollapsesToSinglePoint() {
  const r = new Rng(9);
  for (let i = 0; i < 50; i++) assert.equal(r.pickWeighted(['a', 'b'], [0, 1]), 'b', `第 ${i} 次应恒选唯一非零项 b`);
});

// 大样本频率应收敛到权重比例（7:3 → a 频率 0.7±0.03）。
test('pickWeighted 大样本频率符合权重', function testPickWeightedFrequencyMatchesWeights() {
  const r = new Rng(123);
  const counts = { a: 0, b: 0 };
  for (let i = 0; i < 10000; i++) {
    counts[r.pickWeighted(['a', 'b'], [7, 3]) as 'a' | 'b']++;
  }
  assert.ok(Math.abs(counts.a / 10000 - 0.7) < 0.03, `a 的采样频率 ${counts.a / 10000} 应接近权重 0.7`);
});
