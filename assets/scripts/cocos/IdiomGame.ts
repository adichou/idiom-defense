import {
  _decorator,
  Color,
  Component,
  EventTouch,
  game as engineGame,
  Game,
  Graphics,
  JsonAsset,
  Label,
  Layers,
  Node,
  resources,
  sys,
  UITransform,
  Vec3,
  view,
  ResolutionPolicy,
} from "cc";
import { i_ConfigService, type ConfigRaw } from "../config/ConfigService";
import { i_validateConfigs } from "../config/validation";
import { i_GameController, type UiRules } from "../ui/GameController";
import { i_LocalSave } from "../platform/LocalSave";
import type { SessionEvent } from "../battle/GameSession";
import type { Vec } from "../config/types";

const { ccclass, property } = _decorator;
const C = {
  paper: "#F5EFE0",
  red: "#C8322B",
  ink: "#2C4A6E",
  green: "#3F6658",
  muted: "#8B8D7E",
  line: "#DED8C8",
  field: "#E7E9D9",
};
interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  action: () => void;
  card?: { source: "hand" | "field"; id: number; name: string; fromSlot?: number };
}
interface WechatStorage {
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: string): void;
}

/** 挂到 2D Canvas 的子节点，即可由配置生成全部场景；无需手工拼装预制件。 */
@ccclass("IdiomGame")
export class IdiomGame extends Component {
  @property({ tooltip: "仅开发时打开。发布包保持关闭，未配置广告时不给奖励。" })
  mockAds = false;

  private controller: i_GameController | null = null;
  private paint!: Graphics;
  private actors!: Graphics;
  private overlayPaint!: Graphics;
  private labelRoot!: Node;
  private overlayRoot!: Node;
  private labels: Label[] = [];
  private overlayLabels: Label[] = [];
  private labelCount = 0;
  private overlayCount = 0;
  private hits: Hit[] = [];
  private drag: { hit: Hit; start: Vec; moved: boolean; pos: Vec } | null =
    null;
  private dirty = true;
  private handOffset = 0;
  private resultOffset = 0;
  private elapsed = 0;
  private lastClock = "";
  private traces: { a: Vec; b: Vec; until: number }[] = [];
  private rings: { pos: Vec; until: number }[] = [];
  private activeOverlay = false;
  private mounted = true;

  protected async start(): Promise<void> {
    view.setDesignResolutionSize(750, 1334, ResolutionPolicy.SHOW_ALL);
    this.node.layer = Layers.Enum.UI_2D;
    const transform =
      this.node.getComponent(UITransform) ??
      this.node.addComponent(UITransform);
    transform.setContentSize(750, 1334);
    this.paint = this.layer("画面");
    this.actors = this.layer("战场实体");
    this.labelRoot = this.root("界面文字");
    this.overlayPaint = this.layer("弹层");
    this.overlayRoot = this.root("弹层文字");
    this.text("正在铺开战卷…", 375, 640, 32, C.green);
    this.node.on(Node.EventType.TOUCH_START, this.touchStart, this);
    this.node.on(Node.EventType.TOUCH_MOVE, this.touchMove, this);
    this.node.on(Node.EventType.TOUCH_END, this.touchEnd, this);
    this.node.on(Node.EventType.TOUCH_CANCEL, this.touchCancel, this);
    engineGame.on(Game.EVENT_HIDE, this.onHide, this);
    engineGame.on(Game.EVENT_SHOW, this.onShow, this);
    try {
      const [idioms, generals, balance, levels, mapTemplates, rules] =
        await Promise.all(
          [
            "config/idioms",
            "config/generals",
            "config/balance",
            "config/levels",
            "config/map-templates",
            "ui/rules",
          ].map((path) => this.loadJson(path)),
        );
      if (!this.mounted) return;
      const raw = {
        idioms,
        generals,
        balance,
        levels,
        mapTemplates,
      } as unknown as ConfigRaw;
      const report = i_validateConfigs(raw);
      if (report.errors.length) throw new Error(report.errors.join("；"));
      const config = new i_ConfigService(raw);
      const wxApi = (globalThis as typeof globalThis & { wx?: WechatStorage })
        .wx;
      const key = "idiom-defense.save.v1";
      const save = new i_LocalSave(
        {
          read: () =>
            wxApi
              ? String(wxApi.getStorageSync(key) || "null")
              : sys.localStorage.getItem(key),
          write: (value) => {
            if (wxApi) wxApi.setStorageSync(key, value);
            else sys.localStorage.setItem(key, value);
          },
        },
        config.balance.stamina,
      );
      this.controller = new i_GameController(
        config,
        rules as unknown as UiRules,
        save,
        this.mockAds,
      );
      this.controller.onChange = () => {
        this.dirty = true;
      };
      this.controller.onEvent = (e) => this.event(e);
      this.dirty = true;
    } catch (error) {
      if (!this.mounted) return;
      this.labelCount = 0;
      this.text("战卷暂未展开", 375, 540, 38, C.red);
      this.text(String(error), 375, 650, 23, C.muted, 620, 180);
      console.error(error);
    }
  }

  private loadJson(path: string): Promise<unknown> {
    return new Promise((resolve, reject) =>
      resources.load(path, JsonAsset, (error, asset) =>
        error ? reject(error) : resolve(asset.json),
      ),
    );
  }

  private root(name: string): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    this.node.addChild(n);
    n.addComponent(UITransform).setContentSize(750, 1334);
    return n;
  }

  private layer(name: string): Graphics {
    return this.root(name).addComponent(Graphics);
  }
  private color(hex: string): Color {
    return new Color().fromHEX(hex);
  }
  private point(pos: Vec): Vec {
    return {
      x: 30 + (pos.x * 690) / 750,
      y: 177 + ((760 - pos.y) * 440) / 640,
    };
  }

  private box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke = "",
    radius = 12,
    graphics = this.paint,
  ): void {
    graphics.roundRect(x - 375, 667 - y - h, w, h, radius);
    graphics.fillColor = this.color(fill);
    graphics.fill();
    if (stroke) {
      graphics.strokeColor = this.color(stroke);
      graphics.lineWidth = 2;
      graphics.stroke();
    }
  }

  private text(
    value: string,
    x: number,
    y: number,
    size = 24,
    color: string = C.green,
    width = 680,
    height = 70,
  ): void {
    const overlay = this.activeOverlay;
    const index = overlay ? this.overlayCount++ : this.labelCount++;
    const pool = overlay ? this.overlayLabels : this.labels;
    let label = pool[index];
    if (!label) {
      const node = new Node("文字");
      node.layer = Layers.Enum.UI_2D;
      (overlay ? this.overlayRoot : this.labelRoot).addChild(node);
      label = node.addComponent(Label);
      label.horizontalAlign = Label.HorizontalAlign.CENTER;
      label.verticalAlign = Label.VerticalAlign.CENTER;
      label.overflow = Label.Overflow.SHRINK;
      label.fontFamily = "KaiTi";
      pool[index] = label;
    }
    label.node.active = true;
    label.node.setPosition(x - 375, 667 - y, 0);
    label.node.getComponent(UITransform)!.setContentSize(width, height);
    label.string = value;
    label.fontSize = size;
    label.lineHeight = size * 1.45;
    label.color = this.color(color);
  }

  private button(
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    action: () => void,
    primary = false,
    enabled = true,
    card?: Hit["card"],
  ): void {
    this.box(
      x,
      y,
      w,
      h,
      enabled ? (primary ? C.red : "#EEE8D9") : "#E2DFD0",
      primary ? C.red : C.line,
      12,
      this.activeOverlay ? this.overlayPaint : this.paint,
    );
    this.text(
      label,
      x + w / 2,
      y + h / 2,
      26,
      enabled ? (primary ? C.paper : C.green) : "#A5A693",
      w - 12,
      h - 8,
    );
    if (enabled)
      this.hits.push({
        x: x + w / 2,
        y: y + h / 2,
        w: Math.max(88, w),
        h: Math.max(88, h),
        action,
        card,
      });
  }

  protected update(dt: number): void {
    const c = this.controller;
    if (!c) return;
    this.elapsed += dt;
    c.tick(dt);
    const clock = `${c.session?.state}:${Math.floor(c.session?.battleTime ?? 0)}`;
    if (clock !== this.lastClock) {
      this.lastClock = clock;
      this.dirty = true;
    }
    if (this.dirty) this.render();
    this.drawActors();
  }

  private render(): void {
    const c = this.controller!;
    this.dirty = false;
    this.paint.clear();
    this.overlayPaint.clear();
    this.labelCount = 0;
    this.overlayCount = 0;
    this.hits = [];
    this.activeOverlay = false;
    this.box(0, 0, 750, 1334, C.paper, "", 0);
    if (c.scene === "home") this.home();
    else this.battle();
    if (c.modal || c.meaning) this.modal();
    if (c.toast) {
      this.activeOverlay = true;
      this.box(70, 1168, 610, 88, "#3D4C3E", "", 12, this.overlayPaint);
      this.text(c.toast, 375, 1212, 23, C.paper, 575);
    }
    this.labels.forEach((label, i) => {
      label.node.active = i < this.labelCount;
    });
    this.overlayLabels.forEach((label, i) => {
      label.node.active = i < this.overlayCount;
    });
    this.activeOverlay = false;
  }

  private home(): void {
    const c = this.controller!,
      config = c.config,
      data = c.save.data;
    this.text("成 语 合 战", 182, 115, 36, C.green, 300);
    this.text(
      `体力 ${data.stamina}/${config.balance.stamina.max}`,
      535,
      115,
      24,
      C.green,
      200,
    );
    this.hits.push({
      x: 685,
      y: 115,
      w: 88,
      h: 88,
      action: () => c.open("settings"),
    });
    this.text("⚙", 685, 115, 36, C.muted, 88);
    this.text("成语 × 合成 × 塔防", 375, 190, 20, C.muted);
    this.text("提笔成词，落字为兵", 375, 266, 51, C.green);
    this.text("一场藏在成语里的群英合战", 375, 330, 23, C.muted);
    this.mountain(
      [
        { x: 30, y: 570 },
        { x: 150, y: 410 },
        { x: 250, y: 490 },
        { x: 420, y: 374 },
        { x: 720, y: 560 },
      ],
      "#D7DDCD",
    );
    this.mountain(
      [
        { x: 30, y: 585 },
        { x: 240, y: 480 },
        { x: 370, y: 550 },
        { x: 570, y: 440 },
        { x: 720, y: 555 },
      ],
      "#A4B8A0",
    );
    this.paint.fillColor = this.color(C.red);
    this.paint.circle(220, 240, 35);
    this.paint.fill();
    this.box(486, 490, 100, 72, C.paper, C.green, 2);
    this.text("书院", 536, 526, 27, C.green, 90);
    this.text(
      `山河战卷                         已过 ${Math.max(0, data.maxUnlockedLevel - 1)} / ${config.levels.length} 关`,
      375,
      628,
      24,
      C.green,
    );
    c.rules.stages.forEach((stage, i) =>
      this.button(
        stage.name,
        30 + i * 177,
        675,
        159,
        88,
        () => {
          this.handOffset = 0;
          c.chooseStage(i);
        },
        i === c.stageIndex,
      ),
    );
    const stage = c.rules.stages[c.stageIndex];
    const levels = config.levels.filter(
      (l) => l.level >= stage.from && l.level <= stage.to,
    );
    levels.forEach((level, i) => {
      const unlocked = level.level <= data.maxUnlockedLevel;
      this.button(
        unlocked
          ? `${level.level < data.maxUnlockedLevel ? "✓ " : ""}${String(level.level).padStart(2, "0")}`
          : "待解锁",
        30 + (i % 6) * 118,
        800 + Math.floor(i / 6) * 110,
        100,
        88,
        () => c.chooseLevel(level.level),
        level.level === c.selectedLevel,
        unlocked,
      );
    });
    const selected = config.level(c.selectedLevel);
    const general = selected.unlockGeneral
      ? config.general(selected.unlockGeneral).name
      : "群英";
    this.text(
      `第 ${String(selected.level).padStart(2, "0")} 关 · 结识${general} · ${selected.waves} 波 / ${selected.slots} 个阵位`,
      375,
      1060,
      24,
      C.muted,
    );
    this.button(
      `开始守关    →    消耗 ${config.balance.stamina.costPerLevel} 点体力`,
      50,
      1120,
      650,
      94,
      () => c.enterLevel(),
      true,
    );
    this.text("字有乾坤 · 计在心中     /     本地存档", 375, 1250, 20, C.muted);
  }

  private mountain(points: Vec[], fill: string): void {
    this.paint.moveTo(points[0].x - 375, 667 - points[0].y);
    points.slice(1).forEach((p) => this.paint.lineTo(p.x - 375, 667 - p.y));
    this.paint.lineTo(345, 77);
    this.paint.lineTo(-345, 77);
    this.paint.close();
    this.paint.fillColor = this.color(fill);
    this.paint.fill();
  }

  private battle(): void {
    const c = this.controller!,
      s = c.session!,
      config = c.config;
    this.hits.push({
      x: 60,
      y: 114,
      w: 88,
      h: 88,
      action: () => c.open("pause"),
    });
    this.text("‹", 60, 111, 51, C.green, 88);
    this.text(
      `第 ${String(s.levelNo).padStart(2, "0")} 关`,
      210,
      107,
      33,
      C.green,
      200,
    );
    const wave = s.waveProgress();
    this.text(
      `阵地 ${"♥".repeat(Math.max(0, s.baseHp))}`,
      185,
      153,
      22,
      C.red,
      300,
    );
    this.text(`波次 ${wave.current}/${wave.total}`, 475, 107, 23, C.muted, 150);
    if (s.levelNo >= c.rules.speedUnlockLevel)
      this.button(`${c.speed}×`, 555, 70, 88, 88, () => c.cycleSpeed());
    this.hits.push({
      x: 690,
      y: 114,
      w: 88,
      h: 88,
      action: () => c.open("pause"),
    });
    this.text("Ⅱ", 690, 107, 33, C.green, 88);
    this.text(
      `${Math.floor(s.battleTime / 60)}:${String(Math.floor(s.battleTime % 60)).padStart(2, "0")}`,
      645,
      153,
      23,
      C.muted,
      130,
    );
    this.box(30, 177, 690, 440, C.field, "#CBD0BA");
    const points = s.track.points.map((p) => this.point(p));
    for (const [width, color] of [
      [44, "#C5C9B2"],
      [34, "#F3EAD4"],
    ] as const) {
      this.paint.moveTo(points[0].x - 375, 667 - points[0].y);
      points.slice(1).forEach((p) => this.paint.lineTo(p.x - 375, 667 - p.y));
      this.paint.lineWidth = width;
      this.paint.strokeColor = this.color(color);
      this.paint.stroke();
    }
    this.text("入口", points[0].x, points[0].y, 22, "#A97459", 90);
    this.text(
      "阵地",
      points[points.length - 1].x,
      points[points.length - 1].y,
      22,
      C.green,
      90,
    );
    s.track.slots.forEach((p, i) => {
      const pos = this.point(p),
        card = s.merge.field[i];
      // V2.2：上阵即锁定，场上卡不可作为拖动源（仅合成目标）；点击=手牌选中时上阵
      this.box(
        pos.x - 40,
        pos.y - 39,
        80,
        78,
        C.paper,
        card ? C.green : "#ACB59B",
        10,
      );
      this.text(
        card?.name ?? "＋",
        pos.x,
        pos.y + (card ? 4 : 0),
        card ? 29 : 33,
        card ? C.green : "#A2AE91",
        78,
        65,
      );
      if (card)
        this.text(`Lv.${card.level}`, pos.x, pos.y - 31, 18, C.green, 88, 30);
      this.hits.push({
        x: pos.x,
        y: pos.y,
        w: 88,
        h: 88,
        action: () => {
          if (c.selection) c.dropHandToSlot(i);
        },
        card: card
          ? { source: "field", id: i, name: card.name, fromSlot: i }
          : undefined,
      });
    });
    if (s.state === "prep")
      this.button(
        "开始守关  ▷",
        240,
        526,
        270,
        88,
        () => c.startFight(),
        true,
        !c.tutorial || s.merge.field.some(Boolean),
      );
    this.text(c.guide, 375, 647, 20, "#8C7D53", 690, 50);
    this.text(
      `待命武将 ${s.merge.hand.length}/${config.balance.handLimit}`,
      210,
      685,
      23,
      C.green,
      350,
    );
    if (s.merge.hand.length > 4) {
      this.button("‹", 508, 655, 88, 88, () => {
        this.handOffset = Math.max(0, this.handOffset - 4);
        this.dirty = true;
      });
      this.button("›", 610, 655, 88, 88, () => {
        this.handOffset = Math.min(
          Math.max(0, s.merge.hand.length - 4),
          this.handOffset + 4,
        );
        this.dirty = true;
      });
    }
    this.handOffset = Math.min(
      this.handOffset,
      Math.max(0, s.merge.hand.length - 1),
    );
    s.merge.hand
      .slice(this.handOffset, this.handOffset + 4)
      .forEach((card, index) => {
        const x = 45 + index * 170;
        const selected =
          c.selection?.source === "hand" && c.selection.uid === card.uid;
        this.button(
          `${card.name}\nLv.${card.level}`,
          x,
          710,
          145,
          100,
          () => c.selectHand(card.uid),
          selected,
          true,
          { source: "hand", id: card.uid, name: card.name },
        );
      });
    if (!s.merge.hand.length)
      this.text(
        s.merge.field.some(Boolean)
          ? "武将已上阵，再谋下一计"
          : "拼出成语，召唤你的第一位武将",
        375,
        765,
        24,
        C.muted,
      );
    const selected = c.selection;
    if (selected?.source === "hand" && !c.save.data.settings.parentMode) {
      this.button(
        "观看广告升级",
        510,
        625,
        190,
        88,
        () => c.requestAd({ kind: "upgrade", uid: selected.uid }),
        false,
        s.merge.adUpgradesLeft > 0,
      );
    }
    const count = Math.max(4, s.puzzle.tray.length),
      width = Math.min(88, 690 / count);
    for (let i = 0; i < count; i++)
      this.button(
        s.puzzle.tray[i]?.tile.char ?? "·",
        375 - (count * width) / 2 + i * width + 3,
        822,
        width - 6,
        88,
        () => c.giveBack(i),
        false,
        !!s.puzzle.tray[i],
      );
    if (count <= 4) {
      this.hits.push({
        x: 95,
        y: 866,
        w: 120,
        h: 88,
        action: () => c.giveBack(),
      });
      this.text("清空", 95, 866, 21, C.muted, 110);
    }
    if (!c.save.data.settings.parentMode)
      this.button(
        `观看广告换字 ${c.rerollsLeft}次`,
        470,
        912,
        230,
        88,
        () => c.requestAd({ kind: "reroll" }),
        false,
        c.rerollsLeft > 0,
      );
    this.text(
      s.puzzle.tray.length ? "凝神拼词 · 战场减速" : "连字成计，落字为兵",
      240,
      956,
      20,
      C.muted,
      390,
    );
    s.puzzle.slots.forEach((tile, i) =>
      this.button(
        tile?.char ?? "·",
        35 + (i % 4) * 177,
        1008 + Math.floor(i / 4) * 88,
        148,
        80,
        () => c.pick(i),
        false,
        !!tile,
      ),
    );
  }

  private modal(): void {
    const c = this.controller!,
      s = c.session;
    this.activeOverlay = true;
    this.hits = [];
    this.box(0, 0, 750, 1334, "#62695B", "", 0, this.overlayPaint);
    this.box(65, 215, 620, 905, C.paper, C.line, 20, this.overlayPaint);
    const close = (): void => c.closeModal();
    if (c.meaning) {
      const i = c.meaning;
      this.text("妙计已成", 375, 395, 25, C.muted);
      this.text(i.word, 375, 505, 52, C.red, 550, 150);
      this.text(i.pinyin, 375, 620, 23, C.muted, 540);
      this.text(i.meaning, 375, 760, 29, C.green, 515, 180);
      return;
    }
    if (c.modal === "settings") {
      this.text("游戏设置", 375, 315, 44);
      (["bgm", "sfx", "parentMode"] as const).forEach((key, i) =>
        this.button(
          `${{ bgm: "背景音乐", sfx: "游戏音效", parentMode: "家长模式（关闭广告）" }[key]}    ${c.save.data.settings[key] ? "开" : "关"}`,
          110,
          420 + i * 125,
          530,
          95,
          () => c.setting(key),
          c.save.data.settings[key],
        ),
      );
      this.text("进度保存在本机，无需账号。", 375, 865, 23, C.muted);
      this.button("收起设置", 110, 970, 530, 94, close, true);
    } else if (c.modal === "pause") {
      this.text("战局已暂停", 375, 430, 46);
      this.text("兵马稍歇，谋定再动", 375, 535, 26, C.muted);
      this.button("继续守关", 110, 660, 530, 94, close, true);
      this.button("游戏设置", 110, 800, 530, 94, () => c.open("settings"));
      this.button("退出本关", 110, 940, 530, 94, () => c.open("exit"));
    } else if (c.modal === "exit") {
      this.text("暂且收兵？", 375, 440, 46);
      this.text(
        `本局进度不保存，主动退出返还\n${c.config.balance.stamina.costPerLevel} 点体力，随时可以重新挑战。`,
        375,
        610,
        28,
        C.muted,
        510,
        170,
      );
      this.button(
        "确认退出 · 返还体力",
        110,
        800,
        530,
        94,
        () => c.leave(),
        true,
      );
      this.button("继续守关", 110, 950, 530, 94, close);
    } else if (c.modal === "ad") {
      this.text("模拟激励视频", 375, 430, 42);
      this.text(
        "仅开发预览。只有模拟看完才发放奖励。",
        375,
        610,
        27,
        C.muted,
        510,
        150,
      );
      this.button(
        "模拟看完",
        110,
        800,
        530,
        94,
        () => c.completeMockAd(true),
        true,
      );
      this.button("中途关闭", 110, 950, 530, 94, () => c.completeMockAd(false));
    } else if (c.modal === "result" && s) {
      const win = s.state === "win";
      this.text(
        win ? "守关成功" : "再接再厉",
        375,
        315,
        45,
        win ? C.red : C.muted,
      );
      this.text(
        `用时 ${Math.floor(s.battleTime)} 秒 · 成语 ${s.idiomsFound.length} 计 · 阵地 ${Math.max(0, s.baseHp)}`,
        375,
        405,
        25,
        C.green,
        550,
      );
      this.resultOffset = Math.min(
        this.resultOffset,
        Math.max(0, s.idiomsFound.length - 1),
      );
      const idiom = s.idiomsFound[this.resultOffset];
      if (idiom) {
        this.text(idiom.word, 375, 510, 35, C.red, 500);
        this.text(
          `${idiom.pinyin}\n${idiom.meaning}\n${idiom.source}`,
          375,
          625,
          23,
          C.muted,
          500,
          170,
        );
        if (s.idiomsFound.length > 1) {
          this.button("‹", 110, 475, 88, 88, () => {
            this.resultOffset =
              (this.resultOffset + s.idiomsFound.length - 1) %
              s.idiomsFound.length;
            this.dirty = true;
          });
          this.button("›", 550, 475, 88, 88, () => {
            this.resultOffset = (this.resultOffset + 1) % s.idiomsFound.length;
            this.dirty = true;
          });
        }
      }
      this.button(
        win && s.levelNo < c.config.levels.length ? "挑战下一关" : "再战此关",
        110,
        760,
        530,
        94,
        () => {
          this.resultOffset = 0;
          c.enterLevel(
            win && s.levelNo < c.config.levels.length
              ? s.levelNo + 1
              : s.levelNo,
          );
        },
        true,
      );
      if (!win && c.revivesLeft > 0 && !c.save.data.settings.parentMode)
        this.button("观看广告 · 继续守关", 110, 880, 530, 94, () =>
          c.requestAd({ kind: "revive" }),
        );
      this.button("返回战卷", 110, 1000, 530, 94, () => c.leave());
    }
  }

  private event(e: SessionEvent): void {
    const s = this.controller?.session;
    if (!s) return;
    if (e.type === "generalAttack") {
      const m = s.battle
        .monstersView()
        .find((monster) => monster.id === e.monsterId);
      if (m)
        this.traces.push({
          a: this.point(s.track.slots[e.slotIndex]),
          b: this.point(m),
          until: this.elapsed + 0.08,
        });
    }
    if (e.type === "merged")
      this.rings.push({
        pos: this.point(s.track.slots[e.slotIndex]),
        until: this.elapsed + 0.4,
      });
  }

  private drawActors(): void {
    this.actors.clear();
    const c = this.controller,
      s = c?.session;
    if (!c || !s || c.scene !== "battle") return;
    for (const monster of s.battle.monstersView()) {
      const p = this.point(monster),
        r = monster.kind === "boss" ? 27 : monster.kind === "elite" ? 21 : 16;
      this.box(
        p.x - r,
        p.y - r,
        r * 2,
        r * 2,
        monster.kind === "boss"
          ? "#805065"
          : monster.kind === "elite"
            ? "#B08547"
            : "#718674",
        "",
        7,
        this.actors,
      );
      this.box(p.x - r, p.y - r - 9, r * 2, 5, "#CDCBB5", "", 0, this.actors);
      this.box(
        p.x - r,
        p.y - r - 9,
        r * 2 * Math.max(0, monster.hp / monster.maxHp),
        5,
        C.green,
        "",
        0,
        this.actors,
      );
    }
    this.traces = this.traces.filter((t) => t.until > this.elapsed);
    this.traces.forEach((t) => {
      this.actors.moveTo(t.a.x - 375, 667 - t.a.y);
      this.actors.lineTo(t.b.x - 375, 667 - t.b.y);
      this.actors.strokeColor = this.color(C.red);
      this.actors.lineWidth = 4;
      this.actors.stroke();
    });
    this.rings = this.rings.filter((r) => r.until > this.elapsed);
    this.rings.forEach((r) => {
      this.actors.circle(
        r.pos.x - 375,
        667 - r.pos.y,
        40 + (0.4 - r.until + this.elapsed) * 110,
      );
      this.actors.strokeColor = this.color("#C49A50");
      this.actors.lineWidth = 4;
      this.actors.stroke();
    });
    if (this.drag?.moved)
      this.box(
        this.drag.pos.x - 35,
        this.drag.pos.y - 40,
        70,
        80,
        "#F4E4BC",
        "#C49A50",
        8,
        this.actors,
      );
  }

  private touchPoint(event: EventTouch): Vec {
    const p = event.getUILocation();
    const local = this.node
      .getComponent(UITransform)!
      .convertToNodeSpaceAR(new Vec3(p.x, p.y, 0));
    return { x: local.x + 375, y: 667 - local.y };
  }
  private findHit(p: Vec): Hit | undefined {
    return [...this.hits]
      .reverse()
      .find(
        (h) => Math.abs(h.x - p.x) <= h.w / 2 && Math.abs(h.y - p.y) <= h.h / 2,
      );
  }
  private touchStart(event: EventTouch): void {
    const p = this.touchPoint(event),
      hit = this.findHit(p);
    if (hit) this.drag = { hit, start: p, pos: p, moved: false };
    event.propagationStopped = true;
  }
  private touchMove(event: EventTouch): void {
    if (!this.drag || !this.drag.hit.card || !this.controller?.playable) return;
    const p = this.touchPoint(event);
    this.drag.pos = p;
    if (Math.hypot(p.x - this.drag.start.x, p.y - this.drag.start.y) < 12)
      return;
    this.drag.moved = true;
    // V2.2：仅手牌卡可拖起；场上武将锁定（编译参考组件以点击目标位方式触发合成）
    if (this.drag.hit.card.source === "hand")
      this.controller.selection = { source: "hand", uid: this.drag.hit.card.id };
    this.dirty = true;
  }
  private touchEnd(event: EventTouch): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    const p = this.touchPoint(event),
      c = this.controller;
    if (drag.moved && c?.session && c.playable) {
      const index = c.session.track.slots.findIndex((pos) => {
        const t = this.point(pos);
        return Math.abs(t.x - p.x) < 44 && Math.abs(t.y - p.y) < 44;
      });
      if (index >= 0 && drag.hit.card?.source === "hand") {
        c.dropHandToSlot(index);
      } else if (
        index >= 0 &&
        drag.hit.card?.source === "field" &&
        drag.hit.card.fromSlot !== undefined &&
        drag.hit.card.fromSlot !== index
      ) {
        // 场上→场上：请求合成并默认落目标位（本组件为编译参考，完整落位二选一 UI 见 preview）
        c.requestFieldMerge(drag.hit.card.fromSlot, index);
        if (c.session?.merge.pendingMerge) c.pickMergePosition("target");
      } else {
        c.selection = null;
        c.notify();
      }
    } else if (
      Math.abs(p.x - drag.hit.x) <= drag.hit.w / 2 &&
      Math.abs(p.y - drag.hit.y) <= drag.hit.h / 2
    )
      drag.hit.action();
    event.propagationStopped = true;
  }
  private touchCancel(): void {
    this.drag = null;
    if (this.controller) {
      this.controller.selection = null;
      this.controller.notify();
    }
  }
  private onHide(): void {
    this.controller?.suspend();
  }
  private onShow(): void {
    this.controller?.resume();
  }
  protected onDestroy(): void {
    this.mounted = false;
    engineGame.off(Game.EVENT_HIDE, this.onHide, this);
    engineGame.off(Game.EVENT_SHOW, this.onShow, this);
  }
}
