/**
 * 注入式 seeded PRNG（mulberry32）—— 详细设计 AD7。
 * 内核不使用 Math.random，保证掉落分布可单测、对局可回放。
 */
export class i_Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  /** [0, 1) */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** [0, n) 整数 */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** 等权随机取一 */
  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }

  /** 按 weights 加权随机取一；weights 与 arr 等长且非负 */
  pickWeighted<T>(arr: readonly T[], weights: readonly number[]): T {
    let total = 0;
    for (const w of weights) total += w;
    let r = this.next() * total;
    for (let i = 0; i < arr.length; i++) {
      r -= weights[i];
      if (r <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  }

  /** Fisher–Yates，返回新数组 */
  shuffle<T>(arr: readonly T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** 随机整数 [min, max]，1 或 2 等小区间用 */
  intRange(min: number, max: number): number {
    return min + this.int(max - min + 1);
  }
}
