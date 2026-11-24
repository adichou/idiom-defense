import { GameSession, type SessionEvent } from "../battle/GameSession";
import type { ConfigService } from "../config/ConfigService";
import type { IdiomDef } from "../config/types";
import type { MergeResult } from "../merge/MergeCore";
import { LocalSave } from "../platform/LocalSave";

export interface UiRules {
  fixedStep: number;
  maxFrameDelta: number;
  visibilityGraceSeconds: number;
  slowRecoverySeconds: number;
  meaningSeconds: number;
  tileFlySeconds: number;
  toastSeconds: number;
  /** 合成落位选择器默认自动确认延时（需求原文 300ms 与玩家点选体验冲突：实现为显式点选，此值保留兜底） */
  mergePickDefaultMs: number;
  /** 长按弃字阈值（§4.3.3：0.6s） */
  discardLongPressMs: number;
  speedUnlockLevel: number;
  speeds: number[];
  stages: { name: string; subtitle: string; from: number; to: number }[];
}
export type Modal =
  | "settings"
  | "pause"
  | "exit"
  | "issue"
  | "bossIntro"
  | "result"
  | "ad"
  | "discard"
  | null;
export type Selection = { source: "hand"; uid: number } | null;
export type CodexTab = "bosses" | "generals";
type AdReward = { kind: "reroll" } | { kind: "revive" } | { kind: "upgrade"; uid: number };

/** 结算摘要（胜/败共用，叙事改写 §14.4） */
export interface ResultSummary {
  win: boolean;
  levelNo: number;
  durationSec: number;
  idioms: IdiomDef[];
  firstTimeIdioms: IdiomDef[];
  baseHpLeft: number;
  baseHpMax: number;
  stars: number;
  starConditions: { cleared: boolean; hpTwo: boolean; timeThree: boolean };
  bossName: string;
  bossIdiom: string;
}

/** 浏览器预览和 Cocos 共用同一组命令、计时和界面状态。 */
export class GameController {
  scene: "home" | "battle" | "codex" = "home";
  session: GameSession | null = null;
  selectedLevel: number;
  stageIndex: number;
  codexTab: CodexTab = "bosses";
  modal: Modal = null;
  selection: Selection = null;
  speed = 1;
  meaning: IdiomDef | null = null;
  toast = "";
  rerollsLeft = 0;
  revivesLeft = 0;
  guideStarted = false;
  /** 发字面板当前批（battle.issueIndex 驱动，UI 直读 session） */
  private meaningLeft = 0;
  private toastLeft = 0;
  private accumulator = 0;
  private timeScale = 1;
  private pendingAd: AdReward | null = null;
  private resultRecorded = false;
  /** 失败返还体力每关只发一次：复活后再次失败不重复返（2026-11-24 测试反馈修订） */
  private lossRefunded = false;
  private suspended = false;
  /** 本关开始前的图鉴成语快照：结算时算"首次拼出"（§14.4） */
  private codexIdiomSnapshot: Set<string> = new Set();
  private firstTimeBuffer: IdiomDef[] = [];
  onChange: () => void = () => {};
  onEvent: (event: SessionEvent) => void = () => {};

  constructor(
    readonly config: ConfigService,
    readonly rules: UiRules,
    readonly save: LocalSave,
    readonly mockAds = false,
    private readonly nextSeed: () => number = () => Date.now() >>> 0,
  ) {
    this.selectedLevel = Math.min(config.levels.length, save.data.maxUnlockedLevel);
    this.stageIndex = Math.max(
      0,
      rules.stages.findIndex((s) => this.selectedLevel >= s.from && this.selectedLevel <= s.to),
    );
  }

  get playable(): boolean {
    return (
      this.scene === "battle" &&
      !!this.session &&
      !this.modal &&
      !this.meaning &&
      !this.suspended &&
      this.session.state !== "win" &&
      this.session.state !== "lose"
    );
  }

  get tutorial(): boolean {
    return this.session?.levelNo === 1 && !this.guideStarted;
  }

  get guideIdiom(): IdiomDef | null {
    const s = this.session;
    if (!s) return null;
    return (
      [...s.level.openingIdioms, ...s.level.refillIdioms.flat(), ...s.level.rerollPool]
        .map((id) => this.config.idiom(id))
        .find((i) => !s.puzzle.used.has(i.id) && s.puzzle.canSpell(i)) ?? null
    );
  }

  get guide(): string {
    const s = this.session;
    if (!s) return "";
    if (this.tutorial) {
      if (s.merge.field.some(Boolean)) return "④ 阵容就位，点击「开始守关」";
      if (s.merge.hand.length) return "③ 拖动武将到格位上阵（相同武将、相同等级可合成）";
      const word = this.guideIdiom?.word ?? this.config.idiom(s.level.openingIdioms[0]).word;
      return `${s.puzzle.tray.length ? "② 继续拼出" : "① 依次点击字块，拼出"}「${word}」`;
    }
    if (s.state === "issue") return "发字暂停中 · 整理字块，点击「继续」恢复战斗";
    if (this.selection) return "拖到格位上阵 · 相同武将、相同等级可合成";
    if (s.puzzle.rewardArmed) return "文思泉涌！下一次召唤直接 Lv2";
    return "点字成词召唤武将 · 拖动合成升级";
  }

  notify(): void {
    this.onChange();
  }

  showToast(message: string): void {
    this.toast = message;
    this.toastLeft = this.rules.toastSeconds;
    this.notify();
  }

  chooseStage(index: number): void {
    if (!this.rules.stages[index]) return;
    this.stageIndex = index;
    this.notify();
  }

  chooseLevel(level: number): void {
    if (level > this.save.data.maxUnlockedLevel) return this.showToast("先完成前一关，再来挑战");
    if (!this.config.levels.some((l) => l.level === level)) return;
    this.selectedLevel = level;
    this.notify();
  }

  openCodex(tab: CodexTab = "bosses"): void {
    if (this.scene !== "home") return;
    this.codexTab = tab;
    this.scene = "codex";
    this.notify();
  }

  closeCodex(): void {
    if (this.scene !== "codex") return;
    this.scene = "home";
    this.notify();
  }

  enterLevel(level = this.selectedLevel): void {
    if (this.scene !== "home" && this.scene !== "codex" && this.modal !== "result") return;
    if (level > this.save.data.maxUnlockedLevel || !this.config.levels.some((l) => l.level === level))
      return;
    if (!this.save.spend()) return this.showToast("体力不足，稍作休息后再来吧");
    this.selectedLevel = level;
    this.scene = "battle";
    this.modal = null;
    this.selection = null;
    this.meaning = null;
    this.toast = "";
    this.guideStarted = false;
    this.speed = this.rules.speeds[0];
    this.accumulator = 0;
    this.timeScale = 1;
    this.resultRecorded = false;
    this.codexIdiomSnapshot = new Set(this.save.data.codex.idioms);
    this.firstTimeBuffer = [];
    this.rerollsLeft = this.config.balance.ad.rerollPerLevel;
    this.revivesLeft = this.config.balance.ad.revivePerLevel;
    this.lossRefunded = false;
    this.session = new GameSession(this.config, level, this.nextSeed(), (e) => this.handleEvent(e));
    this.save.data.stats.totalGames++;
    this.save.persist();
    this.session.start();
    this.notify();
  }

  startFight(): void {
    if (!this.playable || this.session?.state !== "prep") return;
    if (this.tutorial && !this.session.merge.field.some(Boolean))
      return this.showToast("先拼出成语，召唤一位武将上阵");
    this.guideStarted = true;
    this.session.skipPrep();
    this.notify();
  }

  tick(realDt: number): void {
    const dt = Math.min(realDt, this.rules.maxFrameDelta);
    if (!this.suspended && this.toastLeft > 0) {
      this.toastLeft -= dt;
      if (this.toastLeft <= 0) {
        this.toast = "";
        this.notify();
      }
    }
    if (!this.suspended && this.meaningLeft > 0) {
      this.meaningLeft -= dt;
      if (this.meaningLeft <= 0) {
        this.meaning = null;
        this.notify();
      }
    }
    const s = this.session;
    if (!s) return;
    // 准备 / 发字暂停 / Boss 过场走真实时间：倍速与拼词减速均无效（§4.6）
    if (s.state === "prep") {
      // 新手引导期：准备倒计时挂起，等玩家完成第一步召唤再开战（§7 新手引导）
      if (!this.tutorial && !this.suspended) s.step(dt);
      return;
    }
    if (s.state === "issue" || s.state === "bossIntro") {
      if (!this.suspended) s.step(dt);
      return;
    }
    if (!this.playable) return;
    const target = s.puzzle.tray.length ? this.config.balance.puzzleSlowMotion : 1;
    this.timeScale =
      target < this.timeScale
        ? target
        : Math.min(target, this.timeScale + dt / this.rules.slowRecoverySeconds);
    this.accumulator += dt * this.speed * this.timeScale;
    while (this.accumulator >= this.rules.fixedStep && this.playable) {
      this.accumulator -= this.rules.fixedStep;
      s.step(this.rules.fixedStep);
    }
  }

  pick(index: number): void {
    if (!this.playable || !this.session) return;
    if (this.tutorial && !this.session.merge.hand.length && !this.session.merge.field.some(Boolean)) {
      const target = this.guideIdiom?.chars[this.session.puzzle.tray.length];
      if (target && this.session.puzzle.slots[index]?.char !== target)
        return this.showToast(`试着先点击「${target}」`);
    }
    const result = this.session.pickChar(index);
    if (result.type === "reject") this.showToast("再接再厉，换个字试试");
    if (result.type === "dup") this.showToast("此计已用，试试别的成语");
    if (result.type === "handFull") this.showToast("手牌已满，请先上阵");
    this.notify();
  }

  giveBack(index?: number): void {
    if (!this.playable) return;
    if (index === undefined) this.session?.clearTray();
    else this.session?.giveBack(index);
    this.notify();
  }

  /** 长按弃字（§4.3.3：无消耗无次数限制） */
  discardTile(index: number): void {
    if (!this.playable || !this.session) return;
    if (this.session.discardTile(index)) this.showToast("已弃置该字块");
    this.notify();
  }

  selectHand(uid: number): void {
    if (!this.playable || !this.session?.merge.hand.some((c) => c.uid === uid)) return;
    this.selection =
      this.selection?.source === "hand" && this.selection.uid === uid ? null : { source: "hand", uid };
    this.notify();
  }

  /** 手牌卡落到格位（空位上阵 / 占位合成）；uid 由调用方给出，拖拽路径不依赖点选状态 */
  dropHandCard(uid: number, slotIndex: number): void {
    if (!this.playable || !this.session) return;
    const result = this.session.dropHandCard(uid, slotIndex);
    if (result.ok) {
      if (this.selection?.uid === uid) this.selection = null;
    } else this.mergeFeedback(result);
    this.notify();
  }

  /** 点选手牌后点击格位：等价于把选中的卡放到该格位 */
  dropHandToSlot(slotIndex: number): void {
    if (!this.selection) return;
    this.dropHandCard(this.selection.uid, slotIndex);
  }

  /** 手牌 A 拖到手牌 B：同将同级直接合成（§4.4） */
  dropHandToHand(uid: number, targetUid: number): void {
    if (!this.playable || !this.session) return;
    const result = this.session.mergeHandToHand(uid, targetUid);
    if (result.ok) {
      if (this.selection?.uid === uid || this.selection?.uid === targetUid) this.selection = null;
    } else this.mergeFeedback(result);
    this.notify();
  }

  /** 场上 A 拖到场上 B：请求合成 → 弹出落位二选一（V2.2 §4.2.3） */
  requestFieldMerge(fromSlot: number, toSlot: number): void {
    if (!this.playable || !this.session) return;
    const result = this.session.requestFieldMerge(fromSlot, toSlot);
    if (!result.ok) this.mergeFeedback(result);
    this.notify();
  }

  /** 落位二选一点选（'source' | 'target'） */
  pickMergePosition(pick: "source" | "target"): void {
    if (!this.session?.merge.pendingMerge) return;
    this.session.confirmMergeChoice(pick);
    this.notify();
  }

  private mergeFeedback(result: MergeResult): void {
    const messages: Record<string, string> = {
      needSameGeneral: "相同武将才能合成",
      levelMismatch: "相同等级才能合成",
      levelMax: "已达到最高等级",
      badSlot: "请拖到可用格位",
      notInHand: "这张卡已上阵",
      notInField: "请先选择一位武将",
      slotLocked: "上阵后位置锁定，只能合成",
      mergePending: "请先完成当前的落位选择",
    };
    if (result.reason) this.showToast(messages[result.reason] ?? result.reason);
  }

  cycleSpeed(): void {
    if (!this.playable || !this.session || this.session.levelNo < this.rules.speedUnlockLevel) return;
    this.speed =
      this.rules.speeds[(this.rules.speeds.indexOf(this.speed) + 1) % this.rules.speeds.length];
    this.notify();
  }

  open(modal: "settings" | "pause" | "exit"): void {
    if (this.meaning || (this.scene === "battle" && !this.session)) return;
    this.modal = modal;
    this.notify();
  }

  closeModal(): void {
    if (this.modal === "result") return;
    this.suspended = false;
    this.pendingAd = null;
    this.modal = null;
    this.notify();
  }

  /** 发字面板"继续"（§3.1） */
  continueIssue(): void {
    if (this.session?.state === "issue") this.session.continueIssue();
    this.notify();
  }

  /** 跳过 Boss 登场过场 */
  skipBossIntro(): void {
    if (this.session?.state === "bossIntro") this.session.skipBossIntro();
    this.notify();
  }

  suspend(): void {
    this.suspended = true;
    if (this.scene === "battle" && !this.modal) this.modal = "pause";
    this.notify();
  }

  resume(): void {
    this.suspended = false;
    this.save.recover();
    this.notify();
  }

  leave(): void {
    if (!this.session) return;
    if (this.session.state === "prep" || this.session.state === "fight" || this.session.state === "issue" || this.session.state === "bossIntro" || this.session.state === "bossFight")
      this.save.refund(this.config.balance.stamina.costPerLevel);
    this.scene = "home";
    this.session = null;
    this.meaning = null;
    this.modal = null;
    this.selection = null;
    this.stageIndex = Math.max(
      0,
      this.rules.stages.findIndex((s) => this.selectedLevel >= s.from && this.selectedLevel <= s.to),
    );
    this.notify();
  }

  setting(key: keyof LocalSave["data"]["settings"]): void {
    this.save.data.settings[key] = !this.save.data.settings[key];
    this.save.persist();
    this.notify();
  }

  requestAd(reward: AdReward): void {
    const s = this.session;
    if (!s || this.save.data.settings.parentMode) return this.showToast("家长模式已关闭广告");
    if (reward.kind === "revive" ? s.state !== "lose" : !this.playable) return;
    // 换字仅发字暂停期内（§4.3.4）
    if (reward.kind === "reroll" && s.state !== "issue") return this.showToast("仅发字暂停期内可换字");
    if (reward.kind === "reroll" && this.rerollsLeft <= 0) return this.showToast("本关换字已用完");
    if (reward.kind === "revive" && this.revivesLeft <= 0) return;
    if (
      reward.kind === "upgrade" &&
      (s.merge.adUpgradesLeft <= 0 || !s.merge.hand.some((c) => c.uid === reward.uid && c.level === 1))
    )
      return;
    if (!this.mockAds) return this.showToast("广告暂时不可用，请稍后再试");
    this.pendingAd = reward;
    this.modal = "ad";
    this.notify();
  }

  completeMockAd(completed: boolean): void {
    const reward = this.pendingAd;
    this.pendingAd = null;
    this.modal = this.session?.state === "lose" ? "result" : null;
    if (completed && reward && this.session) {
      if (reward.kind === "reroll" && this.session.reroll()) this.rerollsLeft--;
      if (reward.kind === "revive" && this.session.revive()) {
        this.revivesLeft--;
        this.modal = null;
      }
      if (reward.kind === "upgrade") this.session.adUpgradeHand(reward.uid);
    }
    this.notify();
  }

  /** 结算摘要（胜/败共用；失败叙事改写 §14.4） */
  resultSummary(): ResultSummary | null {
    const s = this.session;
    if (!s || (s.state !== "win" && s.state !== "lose")) return null;
    const win = s.state === "win";
    const boss = this.config.bossOfLevel(s.levelNo);
    const hpTwo = s.baseHp >= this.config.balance.stars.hpForTwoStars;
    const timeThree = s.battleTime <= s.level.targetSec * this.config.balance.stars.timeRatio;
    const stars = win ? 1 + (hpTwo ? 1 : 0) + (timeThree ? 1 : 0) : 0;
    return {
      win,
      levelNo: s.levelNo,
      durationSec: s.battleTime,
      idioms: s.idiomsFound,
      firstTimeIdioms: this.firstTimeBuffer,
      baseHpLeft: Math.max(0, s.baseHp),
      baseHpMax: s.level.baseHp,
      stars,
      starConditions: { cleared: win, hpTwo, timeThree },
      bossName: boss.name,
      bossIdiom: boss.idiom,
    };
  }

  private handleEvent(event: SessionEvent): void {
    const s = this.session;
    if (!s) return;
    switch (event.type) {
      case "hit": {
        this.meaning = event.idiom;
        this.meaningLeft = this.rules.meaningSeconds;
        this.save.unlockIdiom(event.idiom.id);
        this.save.unlockGeneral(event.generalId);
        if (!this.codexIdiomSnapshot.has(event.idiom.id)) this.firstTimeBuffer.push(event.idiom);
        if (event.comboReward) this.showToast("文思泉涌！直接召唤 Lv2");
        break;
      }
      case "slotsFull":
        this.showToast("字块已满，请先弃置或拼词");
        break;
      case "issued":
        if (event.overflowDropped.length > 0)
          this.showToast(`字块已满，随机丢弃上批 ${event.overflowDropped.length} 字`);
        else if (event.recycled.length > 0)
          this.showToast(`第 ${event.batchIndex - 1} 批剩余 ${event.recycled.length} 字已过期回收`);
        break;
      case "stolen":
        this.showToast(`「${this.config.bossOfLevel(s.levelNo).name}」偷走了 ${event.tiles.length} 个字块`);
        break;
      case "merged":
        this.showToast(`${event.card.name}升至 Lv.${event.card.level}`);
        break;
      case "bossEntrance":
        this.showToast(`「${this.config.bossOfLevel(s.levelNo).name}」登场！`);
        break;
      case "generalHexed":
        this.showToast("蛊惑！一名武将暂时停止攻击");
        break;
      case "bossRepelled":
        this.showToast(`击退「${this.config.bossOfLevel(s.levelNo).name}」！`);
        break;
      case "win":
      case "lose": {
        this.modal = "result";
        // 失败返还体力（2026-11-24 测试反馈修订，每关只返一次）：复活后再败不重复返
        if (event.type === "lose" && !this.lossRefunded) {
          this.lossRefunded = true;
          this.save.refund(this.config.balance.stamina.costPerLevel);
        }
        if (event.type === "win" && !this.resultRecorded) {
          this.resultRecorded = true;
          const summary = this.resultSummary();
          this.save.data.stats.totalWins++;
          this.save.data.maxUnlockedLevel = Math.min(
            this.config.levels.length,
            Math.max(this.save.data.maxUnlockedLevel, s.levelNo + 1),
          );
          this.save.unlockBoss(s.levelNo);
          this.save.refund(s.level.reward.staminaRefund);
          if (summary) {
            this.save.recordLevel(s.levelNo, {
              timeSec: summary.durationSec,
              baseHpLeft: summary.baseHpLeft,
              idioms: summary.idioms.length,
              stars: summary.stars,
            });
          }
        }
        break;
      }
      default:
        break;
    }
    this.onEvent(event);
    this.notify();
  }
}
