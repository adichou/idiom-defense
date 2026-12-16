/**
 * 对局会话（纯 TS 组合根）—— V2.0。
 * UI 桥接层与蒙特卡洛模拟器通过同一命令/事件接口驱动对局。
 * 接线：发字事件→字块内核、精英死亡→掉字、Boss 贪腐→偷字、拼词命中→召唤、
 * 合成确认→战斗实体增删；换字仅在发字暂停期内放行（§4.3.4）。
 */
import { i_ConfigService } from '../config/ConfigService';
import { LevelDef } from '../config/types';
import { i_Rng } from '../core/rng';
import { i_BattleCore, BattleEvent, GeneralStats } from './BattleCore';
import { i_PathTrack } from './pathTrack';
import { i_MergeCore, MergeEvent } from '../merge/MergeCore';
import { i_PuzzleCore, PuzzleEvent } from '../puzzle/PuzzleCore';

export type SessionEvent = BattleEvent | PuzzleEvent | MergeEvent;

export class i_GameSession {
  readonly level: LevelDef;
  readonly track: i_PathTrack;
  readonly battle: i_BattleCore;
  readonly puzzle: i_PuzzleCore;
  readonly merge: i_MergeCore;
  readonly levelNo: number;
  private readonly balance: i_ConfigService['balance'];

  constructor(config: i_ConfigService, levelNo: number, seed: number, onEvent?: (e: SessionEvent) => void) {
    this.levelNo = levelNo;
    this.level = config.level(levelNo);
    const balance = config.balance;
    this.balance = balance;
    this.track = new i_PathTrack(
      config.template(this.level.pathId),
      this.level.gridSlots.map((s) => ({ x: s.x, y: s.y })),
    );

    const emit = onEvent ?? (() => undefined);
    // 三个独立随机流：战斗暴击、拼词掉落/换字、杂项，互不干扰且可复现（AD7）
    const rngBattle = new i_Rng(seed);
    const rngPuzzle = new i_Rng(seed ^ 0x9e3779b9);

    this.merge = new i_MergeCore({
      slotCount: this.level.slots,
      handLimit: balance.handLimit,
      maxLevel: balance.levelUp.maxLevel,
      resolveStats: (generalId, atLevel) =>
        config.resolveStats(config.general(generalId), levelNo, atLevel),
      onEvent: (e) => this.onMergeEvent(e, emit),
    });

    this.puzzle = new i_PuzzleCore({
      idiomByWord: config.idiomMap,
      prefixes: config.prefixes,
      rerollIdioms: this.level.rerollPool.map((id) => config.idiom(id)),
      charPoolWeights: this.level.charPoolWeights,
      drop: balance.drop,
      combo: balance.combo,
      starWeightFor: (idiom) => this.starWeightOf(config, idiom),
      isStarMaxIdiom: (idiom) =>
        config.resolveStar(config.general(idiom.generalId), levelNo) === this.level.starMax,
      isHandFull: () => !this.merge.hasRoom(),
      rng: rngPuzzle,
      onEvent: (e) => this.onPuzzleEvent(e, emit),
    });

    this.battle = new i_BattleCore({
      level: this.level,
      balance,
      boss: config.bossOfLevel(levelNo),
      track: this.track,
      rng: rngBattle,
      onEvent: (e) => this.onBattleEvent(e, emit),
    });

    this.puzzle.initOpening(this.level.openingChars);
    this.merge.adUpgradesLeft = balance.ad.generalUpgradePerLevel;
  }

  // ── 事件路由 ──

  private onBattleEvent(e: BattleEvent, emit: (e: SessionEvent) => void): void {
    emit(e);
    switch (e.type) {
      case 'issueStart':
        // 发字：第 refillIndex 批（1..5），溢出 seed = 关卡 seed + 批号（可复现，V2.2 §4.3.3.1）
        this.puzzle.issueBatch(this.level.refillChars[e.refillIndex - 1], this.level.gridSeed + e.refillIndex);
        break;
      case 'monsterDead':
        // 精英必掉 1 字（普通怪/亲兵 0，§4.3.1）
        for (let i = 0; i < e.dropChars; i++) this.puzzle.eliteDrop();
        break;
      case 'bossSkillCast':
        if (e.skill === 'steal') this.puzzle.steal(this.balance.boss.steal.count);
        break;
      default:
        break;
    }
  }

  private onMergeEvent(e: MergeEvent, emit: (e: SessionEvent) => void): void {
    emit(e);
    if (e.type === 'placed') {
      this.battle.addGeneral(e.card.slotIndex, this.resolveCardStats(e.card));
    } else if (e.type === 'merged') {
      if (e.slotIndex >= 0) {
        // 场上合成：先清空两个原位，再在新位上架 Lv+1（落位二选一的确认路径）
        this.battle.upgradeGeneral(e.slotIndex, this.resolveCardStats(e.card));
      }
      // slotIndex === -1：手牌间合成，战场无变化
    }
  }

  private onPuzzleEvent(e: PuzzleEvent, emit: (e: SessionEvent) => void): void {
    emit(e);
    if (e.type === 'hit') {
      this.merge.gainCard(e.generalId, e.summonLevel);
    }
  }

  private resolveCardStats(card: { generalId: string; level: number }): GeneralStats {
    return this.merge.statsFor(card);
  }

  /** 引导掉落的星级权重（沿用 V1.0 §4.2.5） */
  private starWeightOf(config: i_ConfigService, idiom: { generalId: string }): number {
    const g = config.general(idiom.generalId);
    const star = config.resolveStar(g, this.levelNo);
    const w = config.balance.drop.starWeight;
    if (star === this.level.starMax) return w.starMax;
    if (star === this.level.starMax - 1) return w.starMaxMinus1;
    return w.lower;
  }

  // ── 命令（§3.2 局内循环）──

  start(): void {
    this.battle.start();
  }

  skipPrep(): void {
    this.battle.skipPrep();
  }

  step(dt: number): void {
    this.battle.step(dt);
  }

  /** 发字暂停"继续"（§3.1） */
  continueIssue(): void {
    this.battle.continueIssue();
  }

  /** 跳过 Boss 登场过场 */
  skipBossIntro(): void {
    this.battle.skipBossIntro();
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

  discardTile(slotIndex: number): boolean {
    return this.puzzle.discard(slotIndex);
  }

  dropHandCard(uid: number, slotIndex: number) {
    return this.merge.dropHandCard(uid, slotIndex);
  }

  /** 场上→场上合成：挂起落位二选一 */
  requestFieldMerge(fromSlot: number, toSlot: number) {
    return this.merge.requestFieldMerge(fromSlot, toSlot);
  }

  /** 确认落位（'source' | 'target'） */
  confirmMergeChoice(pick: 'source' | 'target') {
    const result = this.merge.confirmMergeChoice(pick);
    if (result.ok) this.syncFieldAfterMerge();
    return result;
  }

  cancelMergeChoice(): void {
    this.merge.cancelMergeChoice();
  }

  /** 合成确认后同步战斗实体：被让出的原位移除、落位原位升级（merged 事件已处理升级） */
  private syncFieldAfterMerge(): void {
    for (let i = 0; i < this.merge.field.length; i++) {
      if (!this.merge.field[i]) this.battle.removeGeneral(i);
    }
  }

  mergeHandToHand(uid: number, targetUid: number) {
    return this.merge.mergeHandToHand(uid, targetUid);
  }

  /** 手牌 lv1 广告升级（次数与观看由 Meta/AdService 把关，此处只做规则校验） */
  adUpgradeHand(uid: number): boolean {
    return this.merge.adUpgrade(uid);
  }

  /** 换字（仅发字暂停期内放行，§4.3.4） */
  reroll() {
    if (this.battle.state !== 'issue') return null;
    return this.puzzle.reroll();
  }

  revive(): boolean {
    return this.battle.revive();
  }

  // ── 状态读取（HUD/结算/模拟器）──

  get state(): 'prep' | 'fight' | 'issue' | 'bossIntro' | 'bossFight' | 'win' | 'lose' {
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

  wavesToRefill(): number {
    return this.battle.wavesToRefill();
  }
}
