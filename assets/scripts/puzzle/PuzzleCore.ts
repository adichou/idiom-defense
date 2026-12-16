/**
 * 拼词内核（纯 TS）—— V2.4.2 §4.3 / §4.4。
 * 三态判定沿用 V1.0：成词 / 是某词前缀（保留继续拼）/ 都不是（退回）。
 * V2.0 重写字块经济：18 格、generation 两代滚存（§4.3.3.1 统一代际模型）、
 * 溢出保护（随机删上批 2 字，seed=关卡+批号 可复现）、弃字（§4.3.3）、
 * 三连击 combo → 下一次召唤 lv2（§14.1）。
 * V2.4：死亡掉字全部取消，字块只来自"发字批 + 波次清空补给 1 字"
 * （7 级放宽表取字，永不空发，seed = 关卡 seed × 31 + 波号 可复现，§4.3.2）。
 */
import type { BalanceDef, IdiomDef } from '../config/types';
import { i_Rng } from '../core/rng';

interface CharTile {
  uid: number;
  char: string;
  /** 代际号：定时发字与换字都推进一代（§4.3.3.1） */
  generation: number;
}

interface TrayTile {
  tile: CharTile;
  fromSlot: number;
}

type PickOutcome =
  | { type: 'hit'; idiom: IdiomDef; generalId: string; summonLevel: 1 | 2; combo: number; comboReward: boolean }
  | { type: 'dup'; idiom: IdiomDef }
  | { type: 'handFull'; idiom: IdiomDef }
  | { type: 'prefix' }
  | { type: 'reject'; char: string; toSlot: number }
  | { type: 'trayFull' }
  | { type: 'empty' };

export interface PuzzleDeps {
  /** 全词库 Map<word, IdiomDef>（§4.4 精确字符串匹配） */
  idiomByWord: ReadonlyMap<string, IdiomDef>;
  /** 全词库全部真前缀（支持 3–8 字长短语） */
  prefixes: ReadonlySet<string>;
  /** 换字抽取池（本关已解锁、不限难度，levels.rerollPool 烘焙值）；波次补给取字同用本池 */
  rerollIdioms: IdiomDef[];
  /** 字 → 出现次数（波次补给与换字填充的加权池，levels.charPoolWeights 烘焙值） */
  charPoolWeights: Record<string, number>;
  drop: BalanceDef['drop'];
  combo: BalanceDef['combo'];
  /** 换字保底优先组：是否当前已解锁最高星级武将的成语（§4.3.4） */
  isStarMaxIdiom: (idiom: IdiomDef) => boolean;
  isHandFull: () => boolean;
  rng: i_Rng;
  onEvent?: (e: PuzzleEvent) => void;
}

export type PuzzleEvent =
  | {
      type: 'issued';
      batchIndex: number;
      generation: number;
      isReroll: boolean;
      chars: string[];
      /** 到期回收（gen ≤ new−2）与溢出丢弃的字块，表现层播淡出/飘字 */
      recycled: CharTile[];
      overflowDropped: CharTile[];
    }
  | { type: 'dropped'; char: string; slotIndex: number }
  | { type: 'stolen'; tiles: CharTile[] }
  | { type: 'discarded'; tile: CharTile }
  | { type: 'slotsFull' }
  | {
      type: 'hit';
      idiom: IdiomDef;
      generalId: string;
      summonLevel: 1 | 2;
      combo: number;
      comboReward: boolean;
    }
  | { type: 'comboChanged'; combo: number; rewardArmed: boolean }
  | { type: 'changed' };

/** 多重集：字块不区分重复字（"人山人海"需要两个"人"） */
export function i_countChars(chars: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of chars) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

/** need − have 的缺失字数组（多重集减法） */
export function i_missingChars(need: string[], have: Map<string, number>): string[] {
  const result: string[] = [];
  for (const [ch, cnt] of i_countChars(need)) {
    const rest = cnt - (have.get(ch) ?? 0);
    for (let i = 0; i < rest; i++) result.push(ch);
  }
  return result;
}

/** 从候选池取通过校验的字（频次加权随机；无候选时返回 null，由放宽表下一级接管） */
function f_pickValid(
  pool: string[],
  ok: (ch: string) => boolean,
  weighted: (pool: string[]) => string,
): string | null {
  const valid = pool.filter(ok);
  return valid.length > 0 ? weighted(valid) : null;
}

interface IssueResult {
  batchIndex: number;
  generation: number;
  isReroll: boolean;
  recycled: CharTile[];
  overflowDropped: CharTile[];
  placed: CharTile[];
}

export class i_PuzzleCore {
  readonly slots: (CharTile | null)[];
  readonly tray: TrayTile[] = [];
  readonly used = new Set<string>();
  readonly idiomsFound: IdiomDef[] = [];
  /** 当前代际号（开局=1，每发一批 +1） */
  generation = 0;
  /** 批次号：开局=1，波次发字 2..5；换字不推进批次（§4.3.4 状态显示） */
  batchIndex = 0;
  combo = 0;
  /** 三连击已触发：下一次命中直接 lv2（§14.1） */
  rewardArmed = false;
  lastIssued: IssueResult | null = null;

  private readonly deps: PuzzleDeps;
  private uidSeq = 1;
  /** 波次补给"连续同字"计数：按实际发出的字逐次比较，发字批打断不清零（V2.4 §4.3.2） */
  private waveDropStreakChar: string | null = null;
  private waveDropStreak = 0;
  /** 拼词槽上限 8 字（§4.4 可变长度 3–8 格） */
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

  private liveTiles(): CharTile[] {
    return this.slots.filter((t): t is CharTile => t !== null);
  }

  // ── 发字（§4.3.3.1 统一代际模型：gen+1 → 回收 gen≤new−2 → 溢出保护 → 投放）──

  /** 开局发字：铺烘焙好的 openingChars（第 1 批），运行时零随机（§4.2.1 沿用） */
  initOpening(chars: string[]): IssueResult {
    this.generation = 1;
    this.batchIndex = 1;
    const placed = this.placeBatch(chars, 1);
    this.lastIssued = {
      batchIndex: 1,
      generation: 1,
      isReroll: false,
      recycled: [],
      overflowDropped: [],
      placed,
    };
    this.emit({
      type: 'issued',
      batchIndex: 1,
      generation: 1,
      isReroll: false,
      chars,
      recycled: [],
      overflowDropped: [],
    });
    return this.lastIssued;
  }

  /**
   * 波次发字批（第 4/8/12/16 波清空后；第 20 波清空发 0 字直接进 Boss 过场，V2.4.1）。
   * seed = 关卡 seed + 批号：溢出丢弃可复现（V2.2 §4.3.3.1）。
   */
  issueBatch(chars: string[], seed: number): IssueResult {
    this.batchIndex++;
    return this.advanceGeneration(chars, seed, false);
  }

  /**
   * 换字（激励视频，仅发字暂停期内由会话放行）：替换当前代 10 字为新一批，
   * 同样推进一代、保留上批残留（§4.3.4 / §4.3.3.1 统一动作）。
   */
  reroll(): IssueResult | null {
    if (this.deps.rerollIdioms.length === 0) return null;
    this.clearTray();
    const rng = this.deps.rng;
    // 保底：优先 starMax 组中 difficulty 最高（尽量给 lv2 召唤机会，§4.3.4）
    const starMaxPool = this.deps.rerollIdioms.filter((i) => this.deps.isStarMaxIdiom(i));
    const pool = starMaxPool.length > 0 ? starMaxPool : this.deps.rerollIdioms;
    const maxDiff = Math.max(...pool.map((i) => i.difficulty));
    const chosen = rng.pick(pool.filter((i) => i.difficulty === maxDiff));
    const chars = [...chosen.chars];
    // 其余字按已解锁词库字频加权补足 10 字
    const freq = i_countChars(this.deps.rerollIdioms.flatMap((i) => i.chars));
    const keys = [...freq.keys()];
    while (chars.length < 10) {
      chars.push(rng.pickWeighted(keys, keys.map((c) => freq.get(c)!)));
    }
    return this.advanceGeneration(rng.shuffle(chars), 0, true);
  }

  /** 统一推进一代并投放新批（定时/换字同一套动作，§4.3.3.1） */
  private advanceGeneration(chars: string[], seed: number, isReroll: boolean): IssueResult {
    const newGen = this.generation + 1;
    // ① 到期回收：gen ≤ new−2（存活窗口 2 代，240ms 淡出由表现层播）
    const recycled: CharTile[] = [];
    for (let i = 0; i < this.slots.length; i++) {
      const t = this.slots[i];
      if (t && t.generation <= newGen - 2) {
        recycled.push(t);
        this.slots[i] = null;
      }
    }
    // ② 溢出保护：现存 + 新批 > 18 → 随机删上批(gen=new−1) 2 字；不足再按废字→最老补足
    const overflowDropped: CharTile[] = [];
    const capacity = this.slots.length;
    if (this.liveTiles().length + chars.length > capacity) {
      const rngOverflow = new i_Rng(seed >>> 0);
      const prev = rngOverflow.shuffle(this.liveTiles().filter((t) => t.generation === newGen - 1));
      for (let i = 0; i < Math.min(this.deps.drop.overflowDropPrev, prev.length); i++) {
        this.removeTile(prev[i]);
        overflowDropped.push(prev[i]);
      }
      // 仍超出：按 废字 → 最老字 顺序补足（§4.3.3.1 第 2 步；保底成语字永不在此被删——它们必非废字）
      while (this.liveTiles().length + chars.length > capacity) {
        const dead = new Set(this.computeDeadUids());
        const candidates = this.liveTiles().sort((a, b) => {
          const da = dead.has(a.uid) ? 0 : 1;
          const db = dead.has(b.uid) ? 0 : 1;
          return da - db || a.generation - b.generation || a.uid - b.uid;
        });
        const victim = candidates[0];
        if (!victim) break; // 槽已空（理论不可达：18 槽 ≥ 10 新字）
        this.removeTile(victim);
        overflowDropped.push(victim);
      }
    }
    // ③ 废字替换（§4.3.2 填充字"保证不浪费"）：已拼出成语的专属字不再重复投放，
    //    就地换成未使用成语缺失的字（优先补最接近成词者），无可换时保留原字
    const effective = this.replacePureDeadChars(chars);
    // ④ 投放新批（gen=new）
    const placed = this.placeBatch(effective, newGen);
    this.generation = newGen;
    this.lastIssued = { batchIndex: this.batchIndex, generation: newGen, isReroll, recycled, overflowDropped, placed };
    this.emit({
      type: 'issued',
      batchIndex: this.batchIndex,
      generation: newGen,
      isReroll,
      chars: effective,
      recycled,
      overflowDropped,
    });
    return this.lastIssued;
  }

  /**
   * 未使用成语的字 → 需求总配额（废字替换与精英掉字共用，§4.3.2）。
   * 只统计未拼出（used 之外）的成语；配额为 0 的字在本关内不可能再有用。
   */
  private unusedCharNeeds(): Map<string, number> {
    const need = new Map<string, number>();
    for (const idiom of this.deps.rerollIdioms) {
      if (this.used.has(idiom.id)) continue;
      for (const [c, n] of i_countChars(idiom.chars)) need.set(c, (need.get(c) ?? 0) + n);
    }
    return need;
  }

  /**
   * 发字前就地替换"纯废字"：不属于任何未使用成语的字（本关内永远无用，
   * 即 §4.3.2"已拼出成语不重复作为保底"的运行时落点）。换成未使用成语的
   * 缺失字，优先补齐最接近成词（缺失最少）的成语；无可换字时保留原字。
   * 槽内已有的超额字不在此替换：它们仍可能随软引导区间（miss≤3）重新变有用。
   */
  private replacePureDeadChars(chars: string[]): string[] {
    const need = this.unusedCharNeeds();
    if (need.size === 0) return chars;
    const out = [...chars];
    const have = i_countChars([
      ...this.liveTiles().map((t) => t.char),
      ...this.tray.map((t) => t.tile.char),
      ...out,
    ]);
    for (let i = 0; i < out.length; i++) {
      if ((need.get(out[i]) ?? 0) > 0) continue;
      const missing = this.nearestMissingChar(have);
      if (!missing) break;
      out[i] = missing;
      have.set(missing, (have.get(missing) ?? 0) + 1);
    }
    return out;
  }

  /** 未使用成语中"缺失字"的选取：缺失最少的成语优先（最接近成词），随机打破平局 */
  private nearestMissingChar(have: Map<string, number>): string | null {
    let best: { idiom: IdiomDef; miss: string[] } | null = null;
    const ties: { idiom: IdiomDef; miss: string[] }[] = [];
    for (const idiom of this.deps.rerollIdioms) {
      if (this.used.has(idiom.id)) continue;
      const miss = i_missingChars(idiom.chars, have);
      if (miss.length === 0) continue;
      if (!best || miss.length < best.miss.length) {
        best = { idiom, miss };
        ties.length = 0;
        ties.push(best);
      } else if (miss.length === best.miss.length) {
        ties.push({ idiom, miss });
      }
    }
    if (!best) return null;
    const chosen = this.deps.rng.pick(ties);
    return this.deps.rng.pick(chosen.miss);
  }

  private placeBatch(chars: string[], generation: number): CharTile[] {
    const placed: CharTile[] = [];
    for (const char of chars) {
      const slotIndex = this.slots.findIndex((s) => s === null);
      if (slotIndex < 0) {
        this.emit({ type: 'slotsFull' });
        break;
      }
      const tile: CharTile = { uid: this.uidSeq++, char, generation };
      this.slots[slotIndex] = tile;
      placed.push(tile);
    }
    this.touch();
    return placed;
  }

  private removeTile(tile: CharTile): void {
    const idx = this.slots.indexOf(tile);
    if (idx >= 0) this.slots[idx] = null;
  }

  // ── 波次清空补给（V2.4.1：白名单内非批波清空时补 1 字，标当前代，§4.3.1/§4.3.2）──

  /**
   * 波次清空补给 1 字。取字按"补缺 → 起头 → 字频随机"优先级，冲突时按 7 级放宽表
   * 逐级放宽（保证永不空发，C13：每关可用字池 ≥ 10 个不同字，构建期断言兜底）。
   * 硬约束：① 不得连续 3 次给同一个字（按实际发出的字逐次比较，批间不清零）；
   * ② 不得给槽内已有 ≥3 个的字。seed = 关卡 seed × 31 + 波号，同一关同一波结果固定。
   */
  waveDrop(wave1: number, seed: number): { placed: boolean; char?: string; slotIndex?: number } {
    const slotIndex = this.slots.findIndex((s) => s === null);
    if (slotIndex < 0) {
      this.emit({ type: 'slotsFull' });
      return { placed: false };
    }
    const rng = new i_Rng((seed >>> 0) + wave1);
    const char = this.pickWaveDropChar(rng);
    const tile: CharTile = { uid: this.uidSeq++, char, generation: this.generation };
    this.slots[slotIndex] = tile;
    if (this.waveDropStreakChar === char) this.waveDropStreak++;
    else {
      this.waveDropStreakChar = char;
      this.waveDropStreak = 1;
    }
    this.emit({ type: 'dropped', char, slotIndex });
    this.touch();
    return { placed: true, char, slotIndex };
  }

  /** 7 级放宽表取字（V2.4 §4.3.2 冲突消解顺序）：约束①连字 ②槽内 ≥3，逐级放宽，永不空发 */
  private pickWaveDropChar(rng: i_Rng): string {
    const have = this.currentChars();
    const freqPool = Object.keys(this.deps.charPoolWeights);
    const gapPool: string[] = [];
    const leadingPool: string[] = [];
    for (const idiom of this.deps.rerollIdioms) {
      if (this.used.has(idiom.id)) continue;
      // 补缺：槽内已有字 + 1 个字能凑成该成语（缺失恰 1 字）→ 直接给那个缺字
      const miss = i_missingChars(idiom.chars, have);
      if (miss.length === 1) gapPool.push(miss[0]);
      // 起头：本关可用词池成语的首字，作下一轮拼词引子
      leadingPool.push(idiom.chars[0]);
    }
    const weighted = (pool: string[]): string =>
      rng.pickWeighted(pool, pool.map((ch) => this.deps.charPoolWeights[ch] ?? 1));
    const streakBan = (ch: string): boolean => this.waveDropStreak >= 2 && this.waveDropStreakChar === ch;
    const overSlot = (ch: string): boolean => (have.get(ch) ?? 0) >= 3;
    // 尝试序列：1–3 全约束；4–5 放宽②；6 全放宽；7 兜底（排除槽内 ≥5，防极端刷屏）
    const attempts: (() => string | null)[] = [
      () => f_pickValid(gapPool, (ch) => !streakBan(ch) && !overSlot(ch), weighted),
      () => f_pickValid(leadingPool, (ch) => !streakBan(ch) && !overSlot(ch), weighted),
      () => f_pickValid(freqPool, (ch) => !streakBan(ch) && !overSlot(ch), weighted),
      () => f_pickValid(gapPool, (ch) => !streakBan(ch), weighted),
      () => f_pickValid(leadingPool, (ch) => !streakBan(ch), weighted),
      () => f_pickValid(freqPool, (ch) => !streakBan(ch), weighted),
      () => f_pickValid(freqPool, (ch) => (have.get(ch) ?? 0) < 5, weighted),
    ];
    for (const attempt of attempts) {
      const char = attempt();
      if (char !== null) return char;
    }
    // 第 7 级兜底必然存在解（C13 构建期断言：每关可用字池 ≥ 10 个不同字）；此处仅为防御
    if (freqPool.length === 0) throw new Error('波次补给无字可发：字池为空（C13 断言失效）');
    return weighted(freqPool);
  }

  // ── Boss 贪腐：偷字（优先废字，§4.7.3）──

  steal(count: number): CharTile[] {
    const dead = new Set(this.computeDeadUids());
    const pool = this.deps.rng
      .shuffle(this.liveTiles())
      .sort((a, b) => (dead.has(a.uid) ? 0 : 1) - (dead.has(b.uid) ? 0 : 1));
    const stolen: CharTile[] = [];
    for (const tile of pool) {
      if (stolen.length >= count) break;
      this.removeTile(tile);
      stolen.push(tile);
    }
    if (stolen.length > 0) {
      this.emit({ type: 'stolen', tiles: stolen });
      this.touch();
    }
    return stolen;
  }

  // ── 弃字（长按 0.6s，无消耗无次数限制，§4.3.3）──

  discard(slotIndex: number): boolean {
    const tile = this.slots[slotIndex];
    if (!tile) return false;
    this.slots[slotIndex] = null;
    this.emit({ type: 'discarded', tile });
    this.touch();
    return true;
  }

  // ── 拼词（§4.4：每填一字立即全词库比对；combo §14.1）──

  pick(slotIndex: number): PickOutcome {
    if (slotIndex < 0 || slotIndex >= this.slots.length || !this.slots[slotIndex]) {
      return { type: 'empty' };
    }
    if (this.tray.length >= i_PuzzleCore.TRAY_MAX) return { type: 'trayFull' };

    const tile = this.slots[slotIndex]!;
    this.slots[slotIndex] = null;
    this.tray.push({ tile, fromSlot: slotIndex });

    const word = this.tray.map((t) => t.tile.char).join('');
    const idiom = this.deps.idiomByWord.get(word);
    if (idiom) {
      if (this.used.has(idiom.id)) {
        this.revertAll();
        return { type: 'dup', idiom };
      }
      if (this.deps.isHandFull()) {
        this.revertAll();
        return { type: 'handFull', idiom };
      }
      // 命中：消耗已选字块；连击与"文思泉涌"（§14.1：第 3 连触发，下一次召唤 lv2）
      let comboReward = false;
      if (this.rewardArmed) {
        comboReward = true;
        this.rewardArmed = false;
        this.combo = 0;
      } else {
        this.combo += 1;
        if (this.combo >= this.deps.combo.streakToReward) this.rewardArmed = true;
      }
      this.emit({ type: 'comboChanged', combo: this.combo, rewardArmed: this.rewardArmed });
      const summonLevel: 1 | 2 = comboReward || idiom.difficulty === 3 ? 2 : 1;
      this.used.add(idiom.id);
      this.idiomsFound.push(idiom);
      this.tray.length = 0;
      this.touch();
      const e: PuzzleEvent = {
        type: 'hit',
        idiom,
        generalId: idiom.generalId,
        summonLevel,
        combo: this.combo,
        comboReward,
      };
      this.emit(e);
      return { type: 'hit', idiom, generalId: idiom.generalId, summonLevel, combo: this.combo, comboReward };
    }
    if (this.deps.prefixes.has(word)) {
      this.touch();
      return { type: 'prefix' };
    }
    // 未命中：无惩罚退回 + 连击清零（§14.1 中断）
    if (this.combo !== 0 || this.rewardArmed) {
      this.combo = 0;
      this.rewardArmed = false;
      this.emit({ type: 'comboChanged', combo: 0, rewardArmed: false });
    }
    const to = this.revertLast();
    this.touch();
    return { type: 'reject', char: tile.char, toSlot: to };
  }

  /** 点击拼词槽内字块 → 退回字块槽原位置（§7 交互表） */
  giveBack(trayIndex: number): boolean {
    if (trayIndex < 0 || trayIndex >= this.tray.length) return false;
    const [t] = this.tray.splice(trayIndex, 1);
    this.restore(t);
    this.touch();
    return true;
  }

  /** 清空所选字块，全部退回（§3.3） */
  clearTray(): void {
    while (this.tray.length > 0) this.giveBack(this.tray.length - 1);
  }

  /** 字块回到原位（原位被占则落第一个空位） */
  private restore(t: TrayTile): void {
    const slotIndex =
      t.fromSlot >= 0 && this.slots[t.fromSlot] === null ? t.fromSlot : this.slots.findIndex((s) => s === null);
    if (slotIndex >= 0) this.slots[slotIndex] = t.tile;
  }

  private revertLast(): number {
    const t = this.tray.pop()!;
    const slotIndex =
      t.fromSlot >= 0 && this.slots[t.fromSlot] === null ? t.fromSlot : this.slots.findIndex((s) => s === null);
    if (slotIndex >= 0) this.slots[slotIndex] = t.tile;
    return slotIndex;
  }

  /** 整词退回（重复/手牌满时使用） */
  private revertAll(): void {
    while (this.tray.length > 0) this.revertLast();
  }

  // ── 废字判定（§4.3.3 自动保护：无法参与任何未用成语 → 灰显"废"）──

  computeDeadUids(): number[] {
    const have = this.currentChars();
    const useful = new Map<string, number>();
    for (const idiom of this.deps.rerollIdioms) {
      if (this.used.has(idiom.id)) continue;
      const miss = i_missingChars(idiom.chars, have);
      // 已可拼出（miss=0）或差 ≤3 字（软引导区间）的成语：
      // 其全部字都可能参与——已在槽中的字与缺失字同样有用（如 败走+麦城 差 2 字时 败/走 不是废字）
      if (miss.length <= 3) {
        for (const c of idiom.chars) useful.set(c, (useful.get(c) ?? 0) + i_countChars(idiom.chars).get(c)!);
      }
    }
    const dead: number[] = [];
    const seen = new Map<string, number>();
    for (const t of this.liveTiles()) {
      const usedSoFar = seen.get(t.char) ?? 0;
      if (usedSoFar >= (useful.get(t.char) ?? 0)) dead.push(t.uid);
      else seen.set(t.char, usedSoFar + 1);
    }
    return dead;
  }

  /** 字块多重集是否完整覆盖某成语（引导/模拟器用） */
  canSpell(idiom: IdiomDef): boolean {
    return i_missingChars(idiom.chars, this.currentChars()).length === 0;
  }

  private currentChars(): Map<string, number> {
    return i_countChars([
      ...this.liveTiles().map((s) => s.char),
      ...this.tray.map((t) => t.tile.char),
    ]);
  }
}
