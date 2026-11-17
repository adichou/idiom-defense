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
  speedUnlockLevel: number;
  speeds: number[];
  stages: { name: string; subtitle: string; from: number; to: number }[];
}
export type Modal = "settings" | "pause" | "exit" | "result" | "ad" | null;
export type Selection =
  | { source: "hand"; uid: number }
  | { source: "field"; slot: number }
  | null;
type AdReward =
  | { kind: "reroll" }
  | { kind: "revive" }
  | { kind: "upgrade"; uid: number };

/** 浏览器预览和 Cocos 共用同一组命令、计时和界面状态。 */
export class GameController {
  scene: "home" | "battle" = "home";
  session: GameSession | null = null;
  selectedLevel: number;
  stageIndex: number;
  modal: Modal = null;
  selection: Selection = null;
  speed = 1;
  meaning: IdiomDef | null = null;
  toast = "";
  rerollsLeft = 0;
  revivesLeft = 0;
  guideStarted = false;
  private meaningLeft = 0;
  private toastLeft = 0;
  private accumulator = 0;
  private timeScale = 1;
  private pendingAd: AdReward | null = null;
  private resultRecorded = false;
  private suspended = false;
  onChange: () => void = () => {};
  onEvent: (event: SessionEvent) => void = () => {};

  constructor(
    readonly config: ConfigService,
    readonly rules: UiRules,
    readonly save: LocalSave,
    readonly mockAds = false,
    private readonly nextSeed: () => number = () => Date.now() >>> 0,
  ) {
    this.selectedLevel = Math.min(
      config.levels.length,
      save.data.maxUnlockedLevel,
    );
    this.stageIndex = Math.max(
      0,
      rules.stages.findIndex(
        (s) => this.selectedLevel >= s.from && this.selectedLevel <= s.to,
      ),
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
      [...s.level.openingIdioms, ...s.level.rerollPool]
        .map((id) => this.config.idiom(id))
        .find((i) => !s.puzzle.used.has(i.id) && s.puzzle.canSpell(i)) ?? null
    );
  }

  get guide(): string {
    const s = this.session;
    if (!s) return "";
    if (this.tutorial) {
      if (s.merge.field.some(Boolean)) return "④ 阵容就位，点击「开始守关」";
      if (s.merge.hand.length) return "③ 拖动武将到阵位，也可以点选后点击阵位";
      const word =
        this.guideIdiom?.word ??
        this.config.idiom(s.level.openingIdioms[0]).word;
      return `${s.puzzle.tray.length ? "② 继续拼出" : "① 依次点击字块，拼出"}「${word}」`;
    }
    return this.selection
      ? "点击阵位上阵 · 相同武将、相同等级可合成"
      : "点字成词召唤武将 · 拖动相同武将合成升级";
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
    if (level > this.save.data.maxUnlockedLevel)
      return this.showToast("先完成前一关，再来挑战");
    if (!this.config.levels.some((l) => l.level === level)) return;
    this.selectedLevel = level;
    this.notify();
  }

  enterLevel(level = this.selectedLevel): void {
    if (this.scene !== "home" && this.modal !== "result") return;
    if (
      level > this.save.data.maxUnlockedLevel ||
      !this.config.levels.some((l) => l.level === level)
    )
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
    this.rerollsLeft = this.config.balance.ad.rerollPerLevel;
    this.revivesLeft = this.config.balance.ad.revivePerLevel;
    this.session = new GameSession(this.config, level, this.nextSeed(), (e) =>
      this.handleEvent(e),
    );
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
    if (
      !this.playable ||
      !this.session ||
      (this.tutorial && this.session.state === "prep")
    )
      return;
    const target = this.session.puzzle.tray.length
      ? this.config.balance.puzzleSlowMotion
      : 1;
    this.timeScale =
      target < this.timeScale
        ? target
        : Math.min(
            target,
            this.timeScale + dt / this.rules.slowRecoverySeconds,
          );
    this.accumulator += dt * this.speed * this.timeScale;
    while (this.accumulator >= this.rules.fixedStep && this.playable) {
      this.accumulator -= this.rules.fixedStep;
      this.session.step(this.rules.fixedStep);
    }
  }

  pick(index: number): void {
    if (!this.playable || !this.session) return;
    if (
      this.tutorial &&
      !this.session.merge.hand.length &&
      !this.session.merge.field.some(Boolean)
    ) {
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

  selectHand(uid: number): void {
    if (!this.playable || !this.session?.merge.hand.some((c) => c.uid === uid))
      return;
    this.selection =
      this.selection?.source === "hand" && this.selection.uid === uid
        ? null
        : { source: "hand", uid };
    this.notify();
  }

  slot(index: number): void {
    if (!this.playable || !this.session) return;
    if (this.selection) {
      const result =
        this.selection.source === "hand"
          ? this.session.dropHandCard(this.selection.uid, index)
          : this.session.mergeField(this.selection.slot, index);
      if (result.ok) this.selection = null;
      else this.mergeFeedback(result);
    } else if (this.session.merge.field[index])
      this.selection = { source: "field", slot: index };
    else this.showToast("先拼出成语，再把武将拖到这里");
    this.notify();
  }

  private mergeFeedback(result: MergeResult): void {
    const messages = {
      needSameGeneral: "相同武将才能合成",
      levelMismatch: "相同等级才能合成",
      levelMax: "已达到最高等级",
      badSlot: "请拖到可用阵位",
      notInHand: "这张卡已上阵",
      notInField: "请先选择一位武将",
    };
    if (result.reason) this.showToast(messages[result.reason]);
  }

  cycleSpeed(): void {
    if (
      !this.playable ||
      !this.session ||
      this.session.levelNo < this.rules.speedUnlockLevel
    )
      return;
    this.speed =
      this.rules.speeds[
        (this.rules.speeds.indexOf(this.speed) + 1) % this.rules.speeds.length
      ];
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
    if (this.session.state === "prep" || this.session.state === "fight")
      this.save.refund(this.config.balance.stamina.costPerLevel);
    this.scene = "home";
    this.session = null;
    this.meaning = null;
    this.modal = null;
    this.selection = null;
    this.stageIndex = Math.max(
      0,
      this.rules.stages.findIndex(
        (s) => this.selectedLevel >= s.from && this.selectedLevel <= s.to,
      ),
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
    if (!s || this.save.data.settings.parentMode)
      return this.showToast("家长模式已关闭广告");
    if (reward.kind === "revive" ? s.state !== "lose" : !this.playable) return;
    if (reward.kind === "reroll" && this.rerollsLeft <= 0) return;
    if (reward.kind === "revive" && this.revivesLeft <= 0) return;
    if (
      reward.kind === "upgrade" &&
      (s.merge.adUpgradesLeft <= 0 ||
        !s.merge.hand.some((c) => c.uid === reward.uid && c.level === 1))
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

  private handleEvent(event: SessionEvent): void {
    if (event.type === "hit") {
      this.meaning = event.idiom;
      this.meaningLeft = this.rules.meaningSeconds;
    }
    if (event.type === "slotsFull")
      this.showToast("字块槽已满，先拼出一些成语吧");
    if (event.type === "merged")
      this.showToast(`${event.card.name}升至 Lv.${event.card.level}`);
    if (event.type === "win" || event.type === "lose") {
      this.modal = "result";
      if (event.type === "win" && !this.resultRecorded) {
        this.resultRecorded = true;
        this.save.data.stats.totalWins++;
        this.save.data.maxUnlockedLevel = Math.min(
          this.config.levels.length,
          Math.max(this.save.data.maxUnlockedLevel, this.session!.levelNo + 1),
        );
        this.save.refund(this.session!.level.reward.staminaRefund);
      }
    }
    this.onEvent(event);
    this.notify();
  }
}
