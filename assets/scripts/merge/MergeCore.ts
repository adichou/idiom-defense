/**
 * 合成内核（纯 TS）—— 详细设计 §3.4。
 * 手牌 / 上阵 / 合成（需求 §4.4–4.5），四种拒绝分支文案由 UI 按 reason 映射。
 */
import { Rng } from '../core/rng';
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
  | 'notInField';

export type MergeEvent =
  | { type: 'handGained'; card: HandCard }
  | { type: 'placed'; card: FieldCard }
  | { type: 'merged'; slotIndex: number; card: FieldCard }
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
}

export class MergeCore {
  readonly hand: HandCard[] = [];
  readonly field: (FieldCard | null)[];
  /** 每关广告升级剩余次数（需求 §4.5：每关 2 次，由 Meta 层扣减） */
  adUpgradesLeft: number;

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

  /** 拼词成功 → 卡牌加入手牌（需求 §4.3） */
  gainCard(generalId: string, level: number): HandCard | null {
    if (!this.hasRoom()) return null;
    const stats = this.opts.resolveStats(generalId, level);
    const card: HandCard = { uid: this.uidSeq++, generalId, name: stats.name, level };
    this.hand.push(card);
    this.emit({ type: 'handGained', card });
    return card;
  }

  /**
   * 手牌拖拽到上阵位（需求 §4.4）：
   * 空位 → 上阵；已占据 → 满足合成条件则合成，否则拒绝。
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
    return this.attemptMerge(card, occupant, () => this.hand.splice(handIdx, 1));
  }

  /** 场上阵位间拖拽合成（需求 §1.1 / §4.5） */
  mergeFieldToField(fromSlot: number, toSlot: number): MergeResult {
    if (fromSlot < 0 || fromSlot >= this.field.length || !this.field[fromSlot]) {
      return { ok: false, reason: 'notInField' };
    }
    if (toSlot < 0 || toSlot >= this.field.length || !this.field[toSlot]) {
      return { ok: false, reason: 'badSlot' };
    }
    if (fromSlot === toSlot) return { ok: false, reason: 'levelMax' };
    const mover = this.field[fromSlot]!;
    const target = this.field[toSlot]!;
    return this.attemptMerge(mover, target, () => {
      this.field[fromSlot] = null;
    });
  }

  /**
   * 合成判定（需求 §4.5）：
   * 可合成 ⟺ 同武将 ∧ 同等级 ∧ level < maxLevel
   */
  private attemptMerge(
    mover: { generalId: string; level: number },
    target: FieldCard,
    consumeMover: () => void,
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
    consumeMover();
    target.level += 1;
    this.emit({ type: 'merged', slotIndex: target.slotIndex, card: target });
    return { ok: true, card: target };
  }

  /** 手牌 lv1 卡看广告直升 lv2；lv2 及以上不可（需求 §4.5） */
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
