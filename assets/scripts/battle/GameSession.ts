/**
 * 对局会话（纯 TS 组合根）—— 详细设计 §1.1 桥接层之下。
 * UI 桥接层与蒙特卡洛模拟器通过同一命令/事件接口驱动对局。
 */
import { ConfigService, ResolvedStats } from '../config/ConfigService';
import { LevelDef } from '../config/types';
import { Rng } from '../core/rng';
import { BattleCore, BattleEvent, GeneralStats } from './BattleCore';
import { PathTrack } from './pathTrack';
import { MergeCore, MergeEvent } from '../merge/MergeCore';
import { PuzzleCore, PuzzleEvent } from '../puzzle/PuzzleCore';

export type SessionEvent = BattleEvent | PuzzleEvent | MergeEvent;

export class GameSession {
  readonly level: LevelDef;
  readonly track: PathTrack;
  readonly battle: BattleCore;
  readonly puzzle: PuzzleCore;
  readonly merge: MergeCore;
  readonly levelNo: number;

  constructor(config: ConfigService, levelNo: number, seed: number, onEvent?: (e: SessionEvent) => void) {
    this.levelNo = levelNo;
    this.level = config.level(levelNo);
    const balance = config.balance;
    const template = config.template(this.level.mapTemplate);
    this.track = new PathTrack(template, {
      pathScale: this.level.pathScale,
      mirror: this.level.mirror,
      slotCount: this.level.slots,
    });

    const emit = onEvent ?? (() => undefined);
    // 三个独立随机流：战斗暴击/掉落判定、拼词掉落、换字抽取，互不干扰且可复现（AD7）
    const rngBattle = new Rng(seed);
    const rngPuzzle = new Rng(seed ^ 0x9e3779b9);
    const rngMisc = new Rng(seed ^ 0x85ebca6b);

    this.merge = new MergeCore({
      slotCount: this.level.slots,
      handLimit: balance.handLimit,
      maxLevel: balance.levelUp.maxLevel,
      resolveStats: (generalId, atLevel) =>
        config.resolveStats(config.general(generalId), levelNo, atLevel),
      onEvent: (e) => this.onMergeEvent(e, emit),
    });

    this.puzzle = new PuzzleCore({
      idiomByWord: config.idiomMap,
      prefixes: config.prefixes,
      poolIdioms: this.level.idiomPool.map((id) => config.idiom(id)),
      rerollIdioms: this.level.rerollPool.map((id) => config.idiom(id)),
      charPoolWeights: this.level.charPoolWeights,
      drop: balance.drop,
      openingChars: balance.openingChars,
      starWeightFor: (idiom) => this.starWeightOf(config, idiom),
      isStarMaxIdiom: (idiom) =>
        config.resolveStar(config.general(idiom.generalId), levelNo) === this.level.starMax,
      isHandFull: () => !this.merge.hasRoom(),
      rng: rngPuzzle,
      onEvent: (e) => this.onPuzzleEvent(e, emit),
    });

    this.battle = new BattleCore({
      level: this.level,
      balance,
      track: this.track,
      rng: rngBattle,
      onEvent: (e) => this.onBattleEvent(e, emit, rngMisc),
    });

    this.puzzle.initOpening(this.level.openingChars);
    this.merge.adUpgradesLeft = balance.ad.generalUpgradePerLevel;
  }

  // ── 事件路由 ──

  private onBattleEvent(
    e: BattleEvent,
    emit: (e: SessionEvent) => void,
    rngMisc: Rng,
  ): void {
    emit(e);
    if (e.type === 'monsterDead' && e.dropChars > 0) {
      for (let i = 0; i < e.dropChars; i++) this.puzzle.dropOnce();
    }
  }

  private onMergeEvent(e: MergeEvent, emit: (e: SessionEvent) => void): void {
    emit(e);
    if (e.type === 'placed') {
      this.battle.addGeneral(e.card.slotIndex, this.resolveCardStats(e.card));
    } else if (e.type === 'merged') {
      this.battle.upgradeGeneral(e.card.slotIndex, this.resolveCardStats(e.card));
    }
  }

  private onPuzzleEvent(e: PuzzleEvent, emit: (e: SessionEvent) => void): void {
    emit(e);
    // 命中：消耗字块 → 生成武将卡加入手牌（需求 §4.3），难度③直接 lv2（需求 §4.4）
    if (e.type === 'hit') {
      this.merge.gainCard(e.generalId, e.summonLevel);
    }
  }

  private resolveCardStats(card: { generalId: string; level: number }): GeneralStats {
    return this.merge.statsFor(card);
  }

  /** 引导掉落的星级权重（需求 §4.2.5） */
  private starWeightOf(config: ConfigService, idiom: { generalId: string }): number {
    const g = config.general(idiom.generalId);
    const star = config.resolveStar(g, this.levelNo);
    const w = config.balance.drop.starWeight;
    if (star === this.level.starMax) return w.starMax;
    if (star === this.level.starMax - 1) return w.starMaxMinus1;
    return w.lower;
  }

  // ── 命令（需求 §3.2 局内循环）──

  start(): void {
    this.battle.start();
  }

  skipPrep(): void {
    this.battle.skipPrep();
  }

  step(dt: number): void {
    this.battle.step(dt);
  }

  pickChar(slotIndex: number) {
    return this.puzzle.pick(slotIndex);
  }

  giveBack(trayIndex: number): boolean {
    return this.puzzle.giveBack(trayIndex);
  }

  clearTray(): void {
    this.puzzle.clearTray();
  }

  dropHandCard(uid: number, slotIndex: number) {
    return this.merge.dropHandCard(uid, slotIndex);
  }

  mergeField(fromSlot: number, toSlot: number) {
    const result = this.merge.mergeFieldToField(fromSlot, toSlot);
    if (result.ok) this.battle.removeGeneral(fromSlot);
    return result;
  }

  /** 手牌 lv1 广告升级（广告次数与观看由 Meta/AdService 把关，此处只做规则校验） */
  adUpgradeHand(uid: number): boolean {
    return this.merge.adUpgrade(uid);
  }

  reroll() {
    return this.puzzle.reroll();
  }

  revive(): boolean {
    return this.battle.revive();
  }

  // ── 状态读取（HUD/结算/模拟器）──

  get state(): 'prep' | 'fight' | 'win' | 'lose' {
    return this.battle.state;
  }

  get baseHp(): number {
    return this.battle.baseHp;
  }

  get battleTime(): number {
    return this.battle.time;
  }

  get idiomsFound() {
    return this.puzzle.idiomsFound;
  }

  waveProgress(): { current: number; total: number } {
    return this.battle.waveProgress();
  }
}
