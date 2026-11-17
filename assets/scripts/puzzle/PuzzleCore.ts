/**
 * 拼词内核（纯 TS）—— 详细设计 §3.3。
 * 三态判定：成词 / 是某词前缀（保留继续拼）/ 都不是（退回）。
 * 掉落偏置与字块槽规则全部读 balance.drop（需求 §4.2）。
 */
import type { BalanceDef, IdiomDef } from '../config/types';
import { Rng } from '../core/rng';

export interface CharTile {
  char: string;
}

export interface TrayTile {
  char: string;
  fromSlot: number;
}

export type PickOutcome =
  | { type: 'hit'; idiom: IdiomDef; generalId: string; summonLevel: 1 | 2 }
  | { type: 'dup'; idiom: IdiomDef }
  | { type: 'handFull'; idiom: IdiomDef }
  | { type: 'prefix' }
  | { type: 'reject'; char: string; toSlot: number }
  | { type: 'trayFull' }
  | { type: 'empty' };

export interface PuzzleDeps {
  /** 全词库 Map<word, IdiomDef>（需求 §4.3 精确字符串匹配） */
  idiomByWord: ReadonlyMap<string, IdiomDef>;
  /** 全词库全部真前缀（支持 5–8 字长短语，需求 §4.3 / 详细设计裁决 #1） */
  prefixes: ReadonlySet<string>;
  /** 本关目标成语集合（idiomPool 烘焙值） */
  poolIdioms: IdiomDef[];
  /** 换字可用成语（rerollPool 烘焙值，不限难度） */
  rerollIdioms: IdiomDef[];
  /** 字 → 出现次数（charPoolWeights 烘焙值） */
  charPoolWeights: Record<string, number>;
  drop: BalanceDef['drop'];
  openingChars: number;
  /** 引导掉落的星级权重（需求 §4.2.5：starMax×2.0 / starMax−1×1.0 / 更低×0.5） */
  starWeightFor: (idiom: IdiomDef) => number;
  /** 保底判定：是否当前已解锁最高星级武将的成语（需求 §4.2.1） */
  isStarMaxIdiom: (idiom: IdiomDef) => boolean;
  isHandFull: () => boolean;
  rng: Rng;
  onEvent?: (e: PuzzleEvent) => void;
}

export type PuzzleEvent =
  | { type: 'dropped'; char: string; slotIndex: number }
  | { type: 'slotsFull' }
  | { type: 'hit'; idiom: IdiomDef; generalId: string; summonLevel: 1 | 2 }
  | { type: 'rerolled'; discarded: string[]; chars: string[] }
  | { type: 'changed' };

export interface Multiset {
  get(ch: string): number | undefined;
}

/** 多重集：字块不区分重复字（"人山人海"需要两个"人"，需求 §4.2.4） */
export function countChars(chars: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of chars) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

/** need − have 的缺失字数组（多重集减法） */
export function missingChars(need: string[], have: Map<string, number>): string[] {
  const result: string[] = [];
  for (const [ch, cnt] of countChars(need)) {
    const rest = cnt - (have.get(ch) ?? 0);
    for (let i = 0; i < rest; i++) result.push(ch);
  }
  return result;
}

export class PuzzleCore {
  readonly slots: (CharTile | null)[];
  readonly tray: TrayTile[] = [];
  readonly used = new Set<string>();
  readonly idiomsFound: IdiomDef[] = [];

  private readonly deps: PuzzleDeps;
  /** 拼词槽上限 8 字（需求 §4.3 可变长度 3–8 格） */
  private static readonly TRAY_MAX = 8;

  constructor(deps: PuzzleDeps) {
    this.deps = deps;
    this.slots = new Array(deps.drop.slotCapacity).fill(null);
  }

  private emit(e: PuzzleEvent): void {
    this.deps.onEvent?.(e);
  }

  private touch(): void {
    this.emit({ type: 'changed' });
  }

  /** 开局发字：直接铺烘焙好的 openingChars，运行时零随机（需求 §4.2.1 / Q11） */
  initOpening(chars: string[]): void {
    chars.forEach((char, i) => {
      if (i < this.slots.length) this.slots[i] = { char };
    });
    this.touch();
  }

  /** 点击字块槽 → 飞入拼词槽并立即做全词库比对（需求 §4.3） */
  pick(slotIndex: number): PickOutcome {
    if (slotIndex < 0 || slotIndex >= this.slots.length || !this.slots[slotIndex]) {
      return { type: 'empty' };
    }
    if (this.tray.length >= PuzzleCore.TRAY_MAX) return { type: 'trayFull' };

    const tile = this.slots[slotIndex]!;
    this.slots[slotIndex] = null;
    this.tray.push({ char: tile.char, fromSlot: slotIndex });

    const word = this.tray.map((t) => t.char).join('');
    const idiom = this.deps.idiomByWord.get(word);
    if (idiom) {
      if (this.used.has(idiom.id)) {
        // 此计已用：整词退回，给玩家完整反馈
        this.revertAll();
        return { type: 'dup', idiom };
      }
      if (this.deps.isHandFull()) {
        this.revertAll();
        return { type: 'handFull', idiom };
      }
      // 命中：消耗已选字块（需求 §4.3）
      const summonLevel = idiom.difficulty === 3 ? 2 : 1;
      this.used.add(idiom.id);
      this.idiomsFound.push(idiom);
      this.tray.length = 0;
      this.touch();
      const e: PuzzleEvent = { type: 'hit', idiom, generalId: idiom.generalId, summonLevel };
      this.emit(e);
      return { type: 'hit', idiom, generalId: idiom.generalId, summonLevel };
    }
    if (this.deps.prefixes.has(word)) {
      this.touch();
      return { type: 'prefix' };
    }
    const to = this.revertLast();
    this.touch();
    return { type: 'reject', char: tile.char, toSlot: to };
  }

  /** 点击拼词槽内字块 → 退回字块槽原位置（需求 §7） */
  giveBack(trayIndex: number): boolean {
    if (trayIndex < 0 || trayIndex >= this.tray.length) return false;
    const [t] = this.tray.splice(trayIndex, 1);
    this.slots[t.fromSlot] = { char: t.char };
    this.touch();
    return true;
  }

  /** 清空所选字块，全部退回（需求 §3.3：清空即恢复时间流速） */
  clearTray(): void {
    while (this.tray.length > 0) this.giveBack(this.tray.length - 1);
  }

  private revertLast(): number {
    const t = this.tray.pop()!;
    this.slots[t.fromSlot] = { char: t.char };
    return t.fromSlot;
  }

  /** 整词退回（重复/手牌满时使用，保持"整个提交被拒绝"的语义） */
  private revertAll(): void {
    while (this.tray.length > 0) this.revertLast();
  }

  // ── 掉落（需求 §4.2）──

  /** 怪物死亡产出 1 个字块；满槽作废并提示（需求 §4.2.3） */
  dropOnce(): { placed: boolean; char?: string; slotIndex?: number } {
    const slotIndex = this.slots.findIndex((s) => s === null);
    if (slotIndex < 0) {
      this.emit({ type: 'slotsFull' });
      return { placed: false };
    }
    const char = this.rollChar();
    this.slots[slotIndex] = { char };
    this.emit({ type: 'dropped', char, slotIndex });
    this.touch();
    return { placed: true, char, slotIndex };
  }

  private rollChar(): string {
    const r = this.deps.rng.next();
    if (r < this.deps.drop.guidedBias) {
      // 70%：从"差 1–guidedMaxMissing 字即可成词"的候选中抽（软引导保成词率，需求 §4.2.2）
      const have = this.currentChars();
      const maxMissing = this.deps.drop.guidedMaxMissing;
      const candidates = this.deps.poolIdioms.filter((idiom) => {
        if (this.used.has(idiom.id)) return false;
        const miss = missingChars(idiom.chars, have).length;
        return miss >= 1 && miss <= maxMissing;
      });
      if (candidates.length > 0) {
        const weights = candidates.map((idiom) => Math.max(0.0001, this.deps.starWeightFor(idiom)));
        const chosen = this.deps.rng.pickWeighted(candidates, weights);
        const miss = missingChars(chosen.chars, this.currentChars());
        return this.deps.rng.pick(miss);
      }
    }
    // 30%（或无引导候选）：按字频加权均匀抽取（需求 §4.2.2）
    const chars = Object.keys(this.deps.charPoolWeights);
    const weights = chars.map((ch) => this.deps.charPoolWeights[ch]);
    return this.deps.rng.pickWeighted(chars, weights);
  }

  private currentChars(): Map<string, number> {
    return countChars([
      ...this.slots.filter((s): s is CharTile => s !== null).map((s) => s.char),
      ...this.tray.map((t) => t.char),
    ]);
  }

  // ── 换字（需求 §4.2.1，激励视频触发）──

  /**
   * 丢弃未使用的全部字块，重发 10 字。
   * 保底：必须含 ≥1 个最高星级武将成语，优先 difficulty 最高（详细设计裁决 #4）。
   */
  reroll(): { discarded: string[]; chars: string[] } | null {
    if (this.deps.rerollIdioms.length === 0) return null;
    this.clearTray();

    const discarded = this.slots.filter((s): s is CharTile => s !== null).map((s) => s.char);
    for (let i = 0; i < this.slots.length; i++) this.slots[i] = null;

    // 换字走全库频次（rerollPool 不限难度，与 charPoolWeights 的目标池不同源）
    const freq = countChars(this.deps.rerollIdioms.flatMap((i) => i.chars));

    // 保底：星级最高组内取 difficulty 最高的成语
    const starMaxPool = this.deps.rerollIdioms.filter((i) => this.deps.isStarMaxIdiom(i));
    const placed: string[] = [];
    if (starMaxPool.length > 0) {
      const maxDiff = Math.max(...starMaxPool.map((i) => i.difficulty));
      const top = starMaxPool.filter((i) => i.difficulty === maxDiff);
      const chosen = this.deps.rng.pick(top);
      for (const ch of chosen.chars) placed.push(ch);
    }

    // 其余字从 rerollPool 按字频加权补足（共 10 字，需求 §4.2.1）
    const chars = Object.keys(freq);
    const weights = chars.map((ch) => freq.get(ch)!);
    while (placed.length < this.deps.openingChars) {
      placed.push(this.deps.rng.pickWeighted(chars, weights));
    }

    placed.forEach((char, i) => {
      this.slots[i] = { char };
    });
    this.touch();
    const e: PuzzleEvent = { type: 'rerolled', discarded, chars: placed };
    this.emit(e);
    return { discarded, chars: placed };
  }

  /** 字块多重集是否完整覆盖某成语（模拟器/引导用） */
  canSpell(idiom: IdiomDef): boolean {
    return missingChars(idiom.chars, this.currentChars()).length === 0;
  }
}
