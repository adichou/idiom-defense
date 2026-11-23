/**
 * 合成内核（纯 TS）—— V2.0 §4.5 / V2.2 修订。
 * 规则：
 * - 可合成 ⟺ 同武将 ∧ 同等级 ∧ level < 3（沿用 V1.0）
 * - 拖动触发；场上→场上的合成落位"二选一"：先 requestFieldMerge 挂起，
 *   玩家点选 source/target 原位（默认 target，300ms 无操作落 target）后 confirmMergeChoice 生效
 * - 手牌→场上、手牌→手牌：source 无战场位置，直接落目标位，不弹选择器
 * - 上阵即锁定（V2.2 §4.2.3）：场上武将不可拖走换位，只能作为合成目标
 */
import type { ResolvedStats } from '../config/ConfigService';

export interface HandCard {
  uid: number;
  generalId: string;
  name: string;
  level: number;
}

export interface FieldCard {
  uid: number;
  generalId: string;
  name: string;
  level: number;
  slotIndex: number;
}

export type MergeRejectReason =
  | 'notInHand'
  | 'badSlot'
  | 'needSameGeneral'
  | 'levelMismatch'
  | 'levelMax'
  | 'notInField'
  | 'slotLocked'
  | 'mergePending';

/** 场上合成落位二选一的挂起状态（§4.2.3） */
export interface PendingMerge {
  fromSlot: number;
  toSlot: number;
  /** 合成后的卡（level 已 +1，落位未定） */
  card: FieldCard;
  /** 默认落位（'target'，300ms 无操作落此） */
  defaultPick: 'source' | 'target';
}

export type MergeEvent =
  | { type: 'handGained'; card: HandCard }
  | { type: 'placed'; card: FieldCard }
  | { type: 'merged'; slotIndex: number; card: FieldCard }
  | { type: 'mergeChoice'; pending: PendingMerge }
  | { type: 'mergeChoiceCancelled' }
  | { type: 'adUpgraded'; card: HandCard }
  | { type: 'rejected'; reason: MergeRejectReason };

export interface MergeCoreOptions {
  slotCount: number;
  handLimit: number;
  maxLevel: number;
  /** generalId + level → 当前属性（关卡星级快照 + 等级曲线） */
  resolveStats: (generalId: string, level: number) => ResolvedStats;
  onEvent?: (e: MergeEvent) => void;
}

export interface MergeResult {
  ok: boolean;
  reason?: MergeRejectReason;
  card?: FieldCard;
  /** ok 且来自场上→场上：落位二选一挂起，等待 confirmMergeChoice */
  pending?: PendingMerge;
}

export class MergeCore {
  readonly hand: HandCard[] = [];
  readonly field: (FieldCard | null)[];
  /** 每关广告升级剩余次数（§4.8：每关 2 次，由 Meta 层扣减） */
  adUpgradesLeft: number;
  pendingMerge: PendingMerge | null = null;

  private readonly opts: MergeCoreOptions;
  private uidSeq = 1;

  constructor(opts: MergeCoreOptions) {
    this.opts = opts;
    this.field = new Array(opts.slotCount).fill(null);
    this.adUpgradesLeft = 0; // 由会话按 balance.ad.generalUpgradePerLevel 初始化
  }

  private emit(e: MergeEvent): void {
    this.opts.onEvent?.(e);
  }

  hasRoom(): boolean {
    return this.hand.length < this.opts.handLimit;
  }

  /** 拼词成功 → 卡牌加入手牌（§4.4） */
  gainCard(generalId: string, level: number): HandCard | null {
    if (!this.hasRoom()) return null;
    const stats = this.opts.resolveStats(generalId, level);
    const card: HandCard = { uid: this.uidSeq++, generalId, name: stats.name, level };
    this.hand.push(card);
    this.emit({ type: 'handGained', card });
    return card;
  }

  /**
   * 手牌卡拖到格位（§4.2.3）：
   * 空位 → 上阵（此后锁定）；已占据 → 满足合成条件则直接合成（落目标位，无选择器）。
   */
  dropHandCard(uid: number, slotIndex: number): MergeResult {
    const handIdx = this.hand.findIndex((c) => c.uid === uid);
    if (handIdx < 0) return { ok: false, reason: 'notInHand' };
    if (slotIndex < 0 || slotIndex >= this.field.length) return { ok: false, reason: 'badSlot' };

    const card = this.hand[handIdx];
    const occupant = this.field[slotIndex];
    if (!occupant) {
      const [placed] = this.hand.splice(handIdx, 1);
      const fieldCard: FieldCard = { ...placed, slotIndex };
      this.field[slotIndex] = fieldCard;
      this.emit({ type: 'placed', card: fieldCard });
      return { ok: true, card: fieldCard };
    }
    return this.attemptMerge(card, occupant, () => this.hand.splice(handIdx, 1), slotIndex);
  }

  /** 手牌 A 拖到手牌 B：同将同级合成，结果留在 B 的手牌格（§4.4） */
  mergeHandToHand(uid: number, targetUid: number): MergeResult {
    if (uid === targetUid) return { ok: false, reason: 'badSlot' };
    const a = this.hand.find((c) => c.uid === uid);
    const b = this.hand.find((c) => c.uid === targetUid);
    if (!a) return { ok: false, reason: 'notInHand' };
    if (!b) return { ok: false, reason: 'badSlot' };
    const check = this.checkMerge(a, b);
    if (!check.ok) return check;
    this.hand.splice(this.hand.findIndex((c) => c.uid === uid), 1);
    b.level += 1;
    this.emit({ type: 'merged', slotIndex: -1, card: { ...b, slotIndex: -1 } });
    return { ok: true, card: { ...b, slotIndex: -1 } };
  }

  /**
   * 场上 A 拖到场上 B：校验通过后挂起"落位二选一"（§4.2.3），
   * 等待 confirmMergeChoice('source' | 'target')。两卡在确认前都留在场上。
   */
  requestFieldMerge(fromSlot: number, toSlot: number): MergeResult {
    if (this.pendingMerge) return { ok: false, reason: 'mergePending' };
    if (fromSlot < 0 || fromSlot >= this.field.length || !this.field[fromSlot]) {
      return { ok: false, reason: 'notInField' };
    }
    if (toSlot < 0 || toSlot >= this.field.length || !this.field[toSlot]) {
      return { ok: false, reason: 'badSlot' };
    }
    if (fromSlot === toSlot) return { ok: false, reason: 'badSlot' };
    const mover = this.field[fromSlot]!;
    const target = this.field[toSlot]!;
    const check = this.checkMerge(mover, target);
    if (!check.ok) return check;
    const card: FieldCard = { ...target, level: target.level + 1 };
    this.pendingMerge = { fromSlot, toSlot, card, defaultPick: 'target' };
    this.emit({ type: 'mergeChoice', pending: this.pendingMerge });
    return { ok: true, pending: this.pendingMerge };
  }

  /** 玩家点选落位（或 300ms 默认超时 / 无 UI 模拟器直接调用） */
  confirmMergeChoice(pick: 'source' | 'target'): MergeResult {
    const pending = this.pendingMerge;
    if (!pending) return { ok: false, reason: 'notInField' };
    this.pendingMerge = null;
    const settleSlot = pick === 'source' ? pending.fromSlot : pending.toSlot;
    const otherSlot = pick === 'source' ? pending.toSlot : pending.fromSlot;
    this.field[settleSlot] = { ...pending.card, slotIndex: settleSlot };
    this.field[otherSlot] = null;
    this.emit({ type: 'merged', slotIndex: settleSlot, card: this.field[settleSlot]! });
    return { ok: true, card: this.field[settleSlot]! };
  }

  cancelMergeChoice(): void {
    if (!this.pendingMerge) return;
    this.pendingMerge = null;
    this.emit({ type: 'mergeChoiceCancelled' });
  }

  /** 合成判定（§4.5）：同武将 ∧ 同等级 ∧ level < maxLevel */
  private checkMerge(
    mover: { generalId: string; level: number },
    target: { generalId: string; level: number },
  ): MergeResult {
    if (mover.generalId !== target.generalId) {
      this.emit({ type: 'rejected', reason: 'needSameGeneral' });
      return { ok: false, reason: 'needSameGeneral' };
    }
    if (mover.level !== target.level) {
      this.emit({ type: 'rejected', reason: 'levelMismatch' });
      return { ok: false, reason: 'levelMismatch' };
    }
    if (target.level >= this.opts.maxLevel) {
      this.emit({ type: 'rejected', reason: 'levelMax' });
      return { ok: false, reason: 'levelMax' };
    }
    return { ok: true };
  }

  /** 手牌→场上占位合成（直接落目标位；V2.2 §4.2.3 情形表） */
  private attemptMerge(
    mover: { generalId: string; level: number },
    target: FieldCard,
    consumeMover: () => void,
    slotIndex: number,
  ): MergeResult {
    const check = this.checkMerge(mover, target);
    if (!check.ok) return check;
    consumeMover();
    target.level += 1;
    this.emit({ type: 'merged', slotIndex, card: target });
    return { ok: true, card: target };
  }

  /** 手牌 lv1 卡看广告直升 lv2；lv2 及以上不可（§4.8） */
  adUpgrade(uid: number): boolean {
    if (this.adUpgradesLeft <= 0) return false;
    const card = this.hand.find((c) => c.uid === uid);
    if (!card || card.level !== 1) return false;
    card.level = 2;
    this.adUpgradesLeft--;
    this.emit({ type: 'adUpgraded', card });
    return true;
  }

  /** 指定上阵位当前属性（BattleCore.addGeneral 用） */
  statsFor(card: { generalId: string; level: number }): ResolvedStats {
    return this.opts.resolveStats(card.generalId, card.level);
  }
}
