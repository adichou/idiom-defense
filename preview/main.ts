import "./style.css";
import { i_ConfigService } from "../assets/scripts/config/ConfigService";
import type { ConfigRaw } from "../assets/scripts/config/ConfigService";
import { i_validateConfigs } from "../assets/scripts/config/validation";
import { i_GameController } from "../assets/scripts/ui/GameController";
import type { UiRules, CodexTab } from "../assets/scripts/ui/GameController";
import { i_LocalSave } from "../assets/scripts/platform/LocalSave";
import type { SessionEvent } from "../assets/scripts/battle/GameSession";
import type { i_GameSession } from "../assets/scripts/battle/GameSession";
import type { PendingMerge } from "../assets/scripts/merge/MergeCore";
import { i_C, i_TIER, i_TOKENS } from "../assets/scripts/ui/Tokens";
import { i_icon, i_landscape } from "./art";
import { i_BattleField, i_toCanvas } from "./field";
import { i_GameAudio } from "./sound";

/** 设计分辨率（ui-tokens layout.design）：舞台恒为 750×1334，整体缩放适配视口，UI 坐标恒用设计 px */
const DESIGN_W: number = i_TOKENS.layout.design.width;
const DESIGN_H: number = i_TOKENS.layout.design.height;
/** 战场区高度（layout.zones.field.h）；合成落位气泡据此在两个原位的下方/上方择一摆放 */
const FIELD_H: number = i_TOKENS.layout.zones.field.h;
const PICKER_H = 136;
/** 弃置确认气泡高度（含与字块的 8px 间距）；放不下时改摆到字块上方 */
const DISCARD_POP_H = 128;

const stage = document.querySelector<HTMLDivElement>("#stage")!;
const sceneRoot = document.querySelector<HTMLDivElement>("#scene-root")!;
const overlayRoot = document.querySelector<HTMLDivElement>("#overlay-root")!;
const modalRoot = document.querySelector<HTMLDivElement>("#modal-root")!;
const toastEl = document.querySelector<HTMLDivElement>("#toast")!;
const ghostEl = document.querySelector<HTMLElement>("#drag-ghost")!;

type DragKind = "hand" | "field";
interface DragState {
  kind: DragKind;
  id: number;
  startX: number;
  startY: number;
  moved: boolean;
  name: string;
}
interface DiscardTarget {
  slot: number;
  char: string;
  x: number;
  y: number;
  above: boolean;
}
interface OverlayView {
  key: string;
  html: string;
}
interface ModalView {
  key: string;
  html: string;
  label: string;
  /** 整屏弹窗（结算）：不带遮罩、铺满舞台 */
  full?: boolean;
}

const f_escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const f_pad = (value: number): string => String(value).padStart(2, "0");
const f_clamp = (value: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, value));
const f_clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${f_pad(Math.floor(seconds % 60))}`;

/** Boss 五档名称（§4.7.2）与登场过场的两字题词 */
const TIER_NAMES = ["一档 · 昏庸", "二档 · 奸佞", "三档 · 专权", "四档 · 祸国", "五档 · 遗臭"];
const TIER_MOTTO = ["昏 庸", "奸 佞", "专 权", "祸 国", "遗 臭"];

const f_button = (
  action: string,
  label: string,
  cls = "",
  disabled = false,
): string => {
  const names: Record<string, string> = {
    settings: "游戏设置",
    pause: "暂停战局",
    close: "关闭对话框",
  };
  const iconOnly = !label.replace(/<[^>]*>/g, "").trim();
  const aria = names[action] && iconOnly ? ` aria-label="${names[action]}"` : "";
  return `<button type="button" data-action="${action}"${aria} class="${cls}"${disabled ? " disabled" : ""}>${label}</button>`;
};

/**
 * ui-tokens → CSS 变量：颜色 / 字号 / 字体 / 阴影 / 缓动的单一真源。
 * 键名统一转 kebab-case（goldBright → --c-gold-bright），与样式表中的引用保持一致。
 */
function f_injectTokenVars(): void {
  const root = document.documentElement.style;
  const kebab = (key: string): string =>
    key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  for (const [group, value] of Object.entries(i_TOKENS.color)) {
    if (Array.isArray(value)) {
      value.forEach((hex, i) => root.setProperty(`--c-${group}${i + 1}`, hex));
    } else {
      for (const [key, hex] of Object.entries(value)) {
        root.setProperty(`--c-${kebab(key)}`, hex);
      }
    }
  }
  for (const [key, size] of Object.entries(i_TOKENS.font.size)) {
    root.setProperty(`--fs-${key}`, `${size}px`);
  }
  root.setProperty("--font", i_TOKENS.font.family);
  root.setProperty("--font-kai", i_TOKENS.font.familyKai);
  root.setProperty("--shadow-card", i_TOKENS.shadow.card);
  root.setProperty("--shadow-panel", i_TOKENS.shadow.panel);
  root.setProperty("--ease-standard", i_TOKENS.motion.easingStandard);
  root.setProperty("--ease-bounce", i_TOKENS.motion.easingBounce);
  root.setProperty("--design-w", `${DESIGN_W}px`);
  root.setProperty("--design-h", `${DESIGN_H}px`);
}

/**
 * 舞台缩放：取"宽比 / 高比"中较小者，使 750×1334 整体完整落入视口。
 * 居中由样式表完成（布局盒中心对齐视口 + 绕中心缩放），这里只负责比例。
 */
function f_fitStage(): void {
  const scale = Math.min(
    window.innerWidth / DESIGN_W,
    window.innerHeight / DESIGN_H,
  );
  document.documentElement.style.setProperty(
    "--scale",
    Math.max(0.05, scale).toFixed(4),
  );
}

/** Boss 剪影占位（正式版按 400×500 PNG 替换，§8.1） */
const f_bossSilhouette = (tier: number): string => `
<svg class="boss-silhouette" viewBox="0 0 150 170" aria-hidden="true">
  <g fill="#0E0E12">
    <path d="M40,38 Q75,8 110,38 L104,50 L46,50 Z"/>
    <rect x="58" y="14" width="34" height="16" rx="3"/>
    <circle cx="75" cy="34" r="4" fill="${i_C.goldBright}"/>
    <rect x="66" y="48" width="18" height="18" rx="6"/>
    <path d="M75,66 Q34,70 26,120 L24,170 L126,170 L124,120 Q116,70 75,66 Z"/>
    <path d="M46,88 L75,104 L104,88 L98,120 L52,120 Z" fill="#1A1A20"/>
    <path d="M75,104 L75,170" stroke="${i_TIER[tier - 1]}" stroke-width="3"/>
  </g>
</svg>`;

async function f_boot(): Promise<void> {
  f_injectTokenVars();
  f_fitStage();
  window.addEventListener("resize", f_fitStage);
  window.visualViewport?.addEventListener("resize", f_fitStage);

  const names = [
    "idioms",
    "generals",
    "balance",
    "levels",
    "map-templates",
    "bosses",
    "gridAnchors",
    "units",
  ];
  const files = await Promise.all(
    names.map((name) =>
      fetch(`/assets/resources/config/${name}.json`).then((r) => {
        if (!r.ok) throw new Error(`无法加载 ${name}`);
        return r.json();
      }),
    ),
  );
  const raw = {
    idioms: files[0],
    generals: files[1],
    balance: files[2],
    levels: files[3],
    mapTemplates: files[4],
    bosses: files[5],
    gridAnchors: files[6],
    units: files[7],
  } as unknown as ConfigRaw;
  const validation = i_validateConfigs(raw);
  if (validation.errors.length) throw new Error(validation.errors.join("；"));
  const rules = (await fetch("/assets/resources/ui/rules.json").then((r) =>
    r.json(),
  )) as UiRules;
  const config = new i_ConfigService(raw);
  const save = new i_LocalSave(
    {
      read: () => localStorage.getItem("idiom-defense.save.v2"),
      write: (v) => localStorage.setItem("idiom-defense.save.v2", v),
    },
    config.balance.stamina,
  );
  // SPEC-2（仅测试构建）：进关前在页面设置 __idiomSeedOverride（整数），本局 GameSession 用该种子；
  // 未设置时保持现行为（Date.now()）。生产构建传 undefined 走控制器默认，不暴露该入口。
  // 顺带记录本局实际种子供 t_idiomObservation.seed 回传（startBattle 创建对局时调用一次）。
  let runSeed = 0;
  const devNextSeed = (): number => {
    const override = (window as unknown as { __idiomSeedOverride?: unknown }).__idiomSeedOverride;
    runSeed =
      typeof override === "number" && Number.isInteger(override)
        ? override >>> 0
        : Date.now() >>> 0;
    return runSeed;
  };
  const game = new i_GameController(
    config,
    rules,
    save,
    import.meta.env.DEV,
    import.meta.env.DEV ? devNextSeed : undefined,
  );
  // 设置对象按引用读写（i_GameController.setting 原地取反），这里取一次即可始终拿到最新值
  const settings = save.data.settings;
  const audio = new i_GameAudio();
  let field: i_BattleField | null = null;
  let lastScene = "";
  let lastHomeHtml = "";
  let lastCodexHtml = "";
  const fragments = new Map<string, string>();
  let renderQueued = false;

  // ── 输入状态 ──
  let discardTarget: DiscardTarget | null = null;
  let longPressTimer = 0;
  let longPressFired = false;
  let suppressClick = false;
  let drag: DragState | null = null;

  // ── 主界面（选关） ──

  function home(): string {
    const info = rules.stages[game.stageIndex] ?? rules.stages[0];
    const level = config.level(game.selectedLevel);
    const general = level.unlockGeneral
      ? config.general(level.unlockGeneral)
      : null;
    const boss = config.bossOfLevel(level.level);
    const completed = Math.max(0, save.data.maxUnlockedLevel - 1);
    const roman = ["一", "二", "三", "四"];
    const levelNode = (l: { level: number }): string => {
      const locked = l.level > save.data.maxUnlockedLevel;
      const done = l.level < save.data.maxUnlockedLevel;
      const selected = l.level === game.selectedLevel;
      const stars = save.data.bestRecord[String(l.level)]?.stars ?? 1;
      const state = locked ? "，未解锁" : done ? "，已通关" : "，可挑战";
      return `<button type="button" data-action="level:${l.level}" class="level-node${locked ? " locked" : ""}${done ? " completed" : ""}${selected ? " selected" : ""}" aria-pressed="${selected}" aria-label="第${l.level}关${state}"><span>${locked ? i_icon("lock", 24) : f_pad(l.level)}</span><small>${locked ? "待解锁" : done ? "★".repeat(stars) : "可挑战"}</small></button>`;
    };
    return `<header class="home-header"><div class="mini-brand"><span class="mini-seal">合</span><span>成语合战</span></div><div class="header-actions"><span class="stamina" title="每 ${config.balance.stamina.recoverSeconds / 60} 分钟恢复 1 点">${i_icon("leaf", 20)} ${save.data.stamina}<small>/ ${config.balance.stamina.max}</small></span>${f_button("settings", i_icon("settings", 32), "icon-button")}</div></header>
    <section class="home-hero"><div class="hero-copy"><span class="eyebrow">成语 × 合成 × 塔防</span><h2>提笔成词<br />落字为兵<span class="hero-period">。</span></h2><p>拼出成语召唤武将，二十波击退历史反派</p></div><span class="hero-seal kai">以文<br />会武</span>${i_landscape}</section>
    <section class="campaign"><div class="section-title"><h3><span class="eyebrow">山河战卷</span>选一关，试试身手</h3><span class="progress-count"><b>${f_pad(completed)}</b> / ${config.levels.length} 关</span></div><div class="progress-line"><i style="width:${(completed / config.levels.length) * 100}%"></i></div>
    <div class="stage-tabs" role="tablist" aria-label="关卡阶段">${rules.stages.map((s, i) => `<button type="button" role="tab" aria-selected="${game.stageIndex === i}" data-action="stage:${i}" class="${game.stageIndex === i ? "active" : ""}"><small>第${roman[i]}卷</small>${s.name}</button>`).join("")}</div>
    <div class="chapter-heading"><span>${info.name}</span><small>第 ${info.from}—${info.to} 关</small></div><div class="level-grid">${config.levels
      .filter((l) => l.level >= info.from && l.level <= info.to)
      .map(levelNode)
      .join("")}</div>
    <div class="codex-entry">${f_button("codex:bosses", `<b>警世录</b><small>三十名反派与成语典故 ${save.data.codex.bosses.length}/${config.bosses.length}</small>`)}${f_button("codex:generals", `<b>名将册</b><small>拼词结识群英 ${save.data.codex.generals.length}/${config.generals.length}</small>`)}</div></section>
    <section class="level-panel"><div class="level-details"><span class="detail-seal kai">${general ? general.name.slice(-1) : "战"}</span><div><strong>第 ${f_pad(level.level)} 关 · Boss ${boss.name}</strong><p>${general ? `本关结识 ${general.name}` : "群英集结，再赴新程"}<span>·</span>${level.waves} 波来敌 / ${level.slots} 个格位</p></div></div>${f_button("start", `<span>开始守关<small>消耗 ${config.balance.stamina.costPerLevel} 点体力</small></span>${i_icon("arrow", 24)}`, "btn primary start-button")}<p class="home-tip">${i_icon("book", 16)} ${info.subtitle}<span class="tip-right">进度保存在本机</span></p></section>`;
  }

  // ── 警世录 / 名将册（图鉴，§14.2） ──

  function codex(): string {
    const body =
      game.codexTab === "bosses"
        ? [1, 2, 3, 4, 5]
            .map((tier) => {
              const cards = config.bosses
                .filter((b) => b.tier === tier)
                .map((b) => {
                  const unlocked = save.data.codex.bosses.includes(b.level);
                  return `<div class="ccard t${tier}${unlocked ? "" : " lock"}"><span class="no">${f_pad(b.level)}</span><div class="nm kai">${unlocked ? b.name : "？"}</div><div class="idi kai">${unlocked ? b.idiom : "未解锁"}</div>${unlocked ? `<div class="dyn2">${b.dynasty}</div><div class="detail">${f_escapeHtml(b.idiomMeaning)}</div>` : ""}</div>`;
                })
                .join("");
              return `<div class="tier-title t${tier}">${TIER_NAMES[tier - 1]}</div><div class="cgrid">${cards}</div>`;
            })
            .join("")
        : `<div class="tier-title s5">名将册 · 群英二十人</div><div class="cgrid">${config.generals
            .map((g) => {
              const unlocked = save.data.codex.generals.includes(g.id);
              return `<div class="ccard s${g.star}${unlocked ? "" : " lock"}"><span class="no">${"★".repeat(g.star)}</span><div class="nm kai">${unlocked ? g.name : "？"}</div><div class="idi">${unlocked ? `${g.camp} · 第 ${g.unlockLevel} 关结识` : "未解锁"}</div>${unlocked ? `<div class="detail">${f_escapeHtml(g.desc)}</div>` : ""}</div>`;
            })
            .join("")}</div>`;
    const bosses = game.codexTab === "bosses";
    return `<div class="codex-hd"><button type="button" data-action="codex-back" class="back">${i_icon("back", 22)} 返回</button><span class="title kai">${bosses ? "警世录" : "名将册"}</span><span class="count">${bosses ? `${save.data.codex.bosses.length}/${config.bosses.length}` : `${save.data.codex.generals.length}/${config.generals.length}`}</span></div>
    <div class="codex-tabs"><button type="button" data-action="codex-tab:bosses" class="${bosses ? "active" : ""}">警世录</button><button type="button" data-action="codex-tab:generals" class="${bosses ? "" : "active"}">名将册</button></div>
    <div class="codex-body">${body}</div>`;
  }

  // ── 战斗界面骨架（五分区） ──

  function battle(): string {
    const s = game.session!;
    return `<div class="hud"><span class="lv">第${s.levelNo}关</span><div class="wave"><div class="ticks" id="wave-ticks" aria-hidden="true"></div><span class="lbl" id="wave-label"></span><span class="lbl sub" id="batch-label"></span></div><span class="hp" id="hud-hp"></span><span class="controls" id="hud-controls"></span></div>
    <div class="battle-field" aria-label="战场"><canvas id="field-canvas" aria-label="怪物沿 S 形道路进攻，武将自动防守"></canvas><div class="field-slots" id="field-slots"></div><div class="field-badges"><span class="combo-badge" id="combo-badge"></span><span class="slow-tag" id="slow-tag">拼词减速中</span><span class="unit-notice" id="unit-notice" aria-live="polite"></span></div></div>
    <div class="hand" id="hand" aria-label="武将手牌"></div>
    <div class="puzzle" id="tray-row" aria-label="拼词槽"></div>
    <div class="tiles" id="tiles" aria-label="字块槽"></div>
    <div class="guide-bar" id="guide" aria-live="polite"></div>`;
  }

  function mergePicker(p: PendingMerge): string {
    const s = game.session!;
    const ring = (
      slot: number,
      label: string,
      pick: "source" | "target",
      def: boolean,
    ): string => {
      const pos = s.track.slots[slot];
      const q = i_toCanvas(pos.x, pos.y);
      // 顶带格位的徽标改放到光环下方，避免被战场上边缘裁切
      const low = q.y < 90;
      return `<button type="button" class="merge-choice-ring${def ? " def" : ""}${low ? " low" : ""}" data-action="merge-pick:${pick}" data-pick="${pick}" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px" aria-label="Lv${p.card.level} 留在 ${label} 位"></button>`;
    };
    const posA = s.track.slots[p.fromSlot];
    const posB = s.track.slots[p.toSlot];
    const a = i_toCanvas(posA.x, posA.y);
    const b = i_toCanvas(posB.x, posB.y);
    const below = Math.max(a.y, b.y) + (Math.max(a.y, b.y) < 90 ? 86 : 74); // 光环半径 60 + 间距（徽标在下方时再让 12）
    const above = Math.min(a.y, b.y) - 86; // 上方光环顶部还有字母徽标
    const fitsBelow = below + PICKER_H <= FIELD_H - 8;
    const fitsAbove = above - PICKER_H >= 8;
    const useAbove = !fitsBelow && fitsAbove;
    const y = useAbove ? above : Math.min(below, FIELD_H - PICKER_H - 8);
    return `${ring(p.fromSlot, "A", "source", false)}${ring(p.toSlot, "B", "target", true)}<div class="merge-pick${useAbove ? " above" : ""}" style="left:${f_clamp((a.x + b.x) / 2, 180, 570).toFixed(1)}px;top:${y.toFixed(1)}px"><b>合成落位 · 二选一</b><span class="opts">${f_button("merge-pick:source", "留 A 位")}${f_button("merge-pick:target", "留 B 位 ✓", "def")}</span></div>`;
  }

  // ── 战斗界面局部刷新 ──

  function syncBattle(): void {
    const s = game.session!;
    const setHtml = (selector: string, html: string): void => {
      const el = sceneRoot.querySelector(selector);
      if (!el || fragments.get(selector) === html) return;
      el.innerHTML = html;
      fragments.set(selector, html);
    };
    const progress = s.waveProgress();
    const bossPhase =
      s.state === "bossIntro" || s.state === "bossFight" || s.state === "win";

    // HUD 波次条：20 刻度，每 4 个一组（§7）
    const reached = bossPhase ? s.level.waves : s.state === "prep" ? 0 : progress.current;
    setHtml(
      "#wave-ticks",
      Array.from(
        { length: s.level.waves },
        (_, i) =>
          `<i class="${i < reached ? "on" : ""}${i % 4 === 3 && i < s.level.waves - 1 ? " gap" : ""}"></i>`,
      ).join(""),
    );
    const toRefill = s.wavesToRefill();
    const wave = `波次 ${progress.current}/${s.level.waves}`;
    const isBatchWave = config.balance.waves.batchWaves.includes(progress.current);
    setHtml(
      "#wave-label",
      bossPhase
        ? `${wave} · BOSS 来袭，击退即通关`
        : s.state === "issue"
          ? `${wave} · 发字暂停中`
          : s.state === "prep"
            ? `共 ${s.level.waves} 波 · 每 ${config.balance.refill.everyNWaves} 波发字`
            : isBatchWave && toRefill === 0
              ? `${wave} · 本波清空后发字`
              : toRefill > 0
                ? `${wave} · 距发字还差 ${toRefill} 波`
                : `${wave} · 发字已收官，清空即迎战 Boss`,
    );
    // 批次状态（§6.9）：本批 / 上批（旧）剩余字数
    const gen = s.puzzle.generation;
    const current = s.puzzle.slots.filter((t) => t?.generation === gen).length;
    const previous = s.puzzle.slots.filter(
      (t) => t?.generation === gen - 1,
    ).length;
    setHtml(
      "#batch-label",
      `第 ${s.puzzle.batchIndex} 批 · 本批 <b>${current}</b>${previous > 0 ? ` + 上批 ${previous}（旧）` : ""}`,
    );
    setHtml("#hud-hp", `❤${Math.max(0, s.baseHp)}`);
    setHtml(
      "#hud-controls",
      s.state === "prep"
        ? f_button(
            "fight",
            `开始守关${i_icon("play", 20)}`,
            "hud-btn go",
            game.tutorial && !s.merge.field.some(Boolean),
          )
        : `${f_button("pause", i_icon("pause", 26), "hud-btn")}<button type="button" data-action="speed" class="hud-btn spd" aria-label="切换倍速，当前 ${game.speed} 倍">${game.speed}×</button>`,
    );
    setHtml(
      "#guide",
      `${i_icon(game.tutorial ? "arrow" : "book", 16)}<span>${game.guide}</span>`,
    );

    // 格位 + 场上武将（上阵即锁定：只能作为合成目标，不能拖去空位）
    // 高亮类名由 applySlotHighlights 单独切换，这里的内容只在占用变化时才重建，
    // 以免拖拽途中替换了正被拖动的元素。
    const stunned = new Map(
      s.battle.generalsView().map((g) => [g.slotIndex, g.stunned]),
    );
    const pending = s.merge.pendingMerge;
    const slots = s.track.slots
      .map((pos, i) => {
        const q = i_toCanvas(pos.x, pos.y);
        const c = s.merge.field[i];
        const inner = c
          ? (() => {
              const star = config.resolveStar(
                config.general(c.generalId),
                s.levelNo,
              );
              return `<span class="hero-card s${star}${stunned.get(i) ? " stunned" : ""}" data-card="field:${i}"><strong>${c.name}</strong><i class="lvtag">Lv${c.level}</i></span>`;
            })()
          : `<span class="slot-plus" aria-hidden="true">＋</span>`;
        return `<button type="button" class="grid-slot${c ? " occupied" : ""}" data-action="slot:${i}" data-drop="slot:${i}" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px" aria-label="格位${i + 1}${c ? `，${c.name} Lv${c.level}` : "，空格位"}">${inner}</button>`;
      })
      .join("");
    setHtml("#field-slots", slots + (pending ? mergePicker(pending) : ""));

    // 手牌：8 张全可见，点选或拖动（§4.4）
    setHtml(
      "#hand",
      s.merge.hand.length
        ? s.merge.hand
            .map((c) => {
              const star = config.resolveStar(
                config.general(c.generalId),
                s.levelNo,
              );
              const selected =
                game.selection?.source === "hand" &&
                game.selection.uid === c.uid;
              const upgrade =
                c.level === 1 &&
                s.merge.adUpgradesLeft > 0 &&
                !save.data.settings.parentMode;
              return `<div class="hand-item"><button type="button" class="hcard s${star}${selected ? " is-selected" : ""}" data-action="hand:${c.uid}" data-card="hand:${c.uid}" data-drop="hand:${c.uid}" aria-pressed="${selected}" aria-label="${c.name} Lv${c.level}，${star} 星，点击选中或拖到格位"><strong>${c.name}</strong><i>Lv${c.level}</i></button>${upgrade ? f_button(`upgrade:${c.uid}`, "升级", "card-upgrade") : ""}</div>`;
            })
            .join("")
        : `<div class="empty-hand"><span class="empty-card">将</span><p>${s.merge.field.some(Boolean) ? "武将已上阵，再谋下一计" : "你的第一位武将，藏在成语里"}<small>在下方拼出成语，即可召唤</small></p></div>`,
    );

    // 拼词槽：3–8 格自适应（§4.4）
    const trayCount = Math.max(4, s.puzzle.tray.length);
    setHtml(
      "#tray-row",
      Array.from({ length: trayCount }, (_, i) => {
        const t = s.puzzle.tray[i];
        return `<button type="button" class="pcell${t ? " fill" : ""}" data-action="return:${i}" aria-label="${t ? `退回「${t.tile.char}」` : "空拼词格"}"${t ? "" : " disabled"}>${t ? t.tile.char : ""}</button>`;
      }).join("") +
        (s.puzzle.tray.length ? f_button("clear", "清空", "clear-btn") : ""),
    );

    // 字块槽：3×6=18 格；本批实线 / 上批虚线+"旧"（§4.3.3.1），废字灰显"废"（§4.3.3）
    const dead = new Set(s.puzzle.computeDeadUids());
    const inTray = new Set(s.puzzle.tray.map((t) => t.tile.uid));
    setHtml(
      "#tiles",
      s.puzzle.slots
        .map((t, i) => {
          if (!t) return `<div class="tile empty"></div>`;
          const cls =
            t.generation === s.puzzle.generation ? "current" : "old";
          const marks = [
            t.generation === s.puzzle.generation ? "" : "上一批",
            dead.has(t.uid) ? "无法参与成语" : "",
            inTray.has(t.uid) ? "已选入拼词槽" : "",
          ]
            .filter(Boolean)
            .join("，");
          return `<div class="tile ${cls}${dead.has(t.uid) ? " dead" : ""}${inTray.has(t.uid) ? " in-tray" : ""}" data-tile="${i}" role="button" aria-label="字块「${t.char}」${marks ? `，${marks}` : ""}">${t.char}</div>`;
        })
        .join(""),
    );

    // 连击（§14.1）与拼词减速提示
    const combo = s.puzzle.rewardArmed
      ? "文思泉涌 · 下次召唤 Lv2"
      : s.puzzle.combo > 0
        ? `连击 ×${s.puzzle.combo}`
        : "";
    const comboEl = sceneRoot.querySelector("#combo-badge")!;
    if (comboEl.textContent !== combo) comboEl.textContent = combo;
    comboEl.className = `combo-badge${combo ? " visible" : ""}${s.puzzle.rewardArmed ? " armed" : ""}`;
    sceneRoot
      .querySelector("#slow-tag")!
      .classList.toggle("visible", s.puzzle.tray.length > 0);
  }

  // ── 发字面板（第 4/8/12/16 波清空后；第 20 波清空发 0 字直接进 Boss 过场） ──

  function issueOverlay(): OverlayView {
    const s = game.session;
    const empty = { key: "", html: "" };
    if (game.scene !== "battle" || !s || s.state !== "issue" || game.modal) {
      return empty;
    }
    const issued = s.puzzle.lastIssued;
    const chars = issued?.placed.map((t) => t.char) ?? [];
    const left = game.rerollsLeft;
    const reroll = `<button type="button" data-action="reroll" data-ad class="btn ad"${left > 0 ? "" : " disabled"}>${left > 0 ? `换一批（${left}/${config.balance.ad.rerollPerLevel}）` : "本关已用完"}</button>`;
    return {
      // 换字后新一批字与剩余次数都要刷新，所以按键内容比对而非只看"是否在发字"
      key: `issue|${s.battle.issueIndex}|${issued?.isReroll ?? false}|${chars.join("")}|${left}`,
      html: `<div class="overlay" role="dialog" aria-modal="true" aria-label="发字面板"><div class="mask"></div><div class="panel"><h3 class="kai">第 ${s.puzzle.batchIndex} 批 · 获得 10 字</h3><div class="sub">战场已暂停 <b id="issue-countdown">${Math.ceil(s.battle.issueLeft)}</b> 秒 · 上批残留保留一代</div><div class="issue-grid">${chars.map((ch) => `<div class="tile current">${ch}</div>`).join("")}</div><div class="row">${f_button("continue-issue", "继续", "btn primary")}${reroll}</div><div class="count">换字同样推进一代：只替换本批 10 字，保留上批残留；旧字到下批发字时过期</div></div></div>`,
    };
  }

  // ── Boss 登场过场 ──

  function bossIntroOverlay(): OverlayView {
    const s = game.session;
    const empty = { key: "", html: "" };
    if (game.scene !== "battle" || !s || s.state !== "bossIntro" || game.modal) {
      return empty;
    }
    const boss = config.bossOfLevel(s.levelNo);
    return {
      key: `boss|${boss.id}`,
      html: `<div class="overlay boss-overlay" role="dialog" aria-modal="true" aria-label="Boss 登场"><div class="mask"></div>${f_bossSilhouette(boss.tier)}<div class="tier">${TIER_MOTTO[boss.tier - 1]}</div><div class="bname kai">${boss.name}</div><div class="dyn">${boss.dynasty} · ${["一", "二", "三", "四", "五"][boss.tier - 1]}档 Boss</div><div class="fact kai">「${f_escapeHtml(boss.fact)}」</div><div class="idiom kai">${boss.idiom}</div><div class="idiom-meaning">${f_escapeHtml(boss.idiomMeaning)}</div>${f_button("skip-boss", "迎战 ▷", "skip")}</div>`,
    };
  }

  // ── 弹窗：释义 / 设置 / 暂停 / 退出 / 广告 / 结算 ──

  function modalView(): ModalView {
    const none: ModalView = { key: "", html: "", label: "" };
    if (game.meaning) {
      const i = game.meaning;
      return {
        key: `meaning|${i.id}`,
        label: "成语释义",
        html: `<div class="meaning-card" role="status"><span class="eyebrow">妙计已成 · ${config.general(i.generalId).name}前来助阵</span><h2 class="kai">${i.word}</h2><p class="pinyin">${i.pinyin}</p><p class="meaning">${f_escapeHtml(i.meaning)}</p><small class="source">${f_escapeHtml(i.source)}</small></div>`,
      };
    }
    const s = game.session;
    const settings = save.data.settings;
    switch (game.modal) {
      case "settings":
        return {
          key: `settings|${settings.bgm}|${settings.sfx}|${settings.parentMode}|${save.storageAvailable}`,
          label: "游戏设置",
          html: `<div class="modal-header"><span class="eyebrow">片刻静心</span>${f_button("close", i_icon("close", 28), "icon-button")}</div><h2>游戏设置</h2><div class="settings-list">${(
            [
              ["bgm", "背景音乐", "轻声伴你，落字从容"],
              ["sfx", "游戏音效", "拼词、上阵与合成提示"],
              ["parentMode", "家长模式", "开启后隐藏所有广告操作"],
            ] as const
          )
            .map(
              ([key, title, desc]) =>
                `<button type="button" class="setting-row" data-action="setting:${key}" role="switch" aria-checked="${settings[key]}"><span><strong>${title}</strong><small>${desc}</small></span><span class="toggle${settings[key] ? " on" : ""}" aria-hidden="true"><i></i></span></button>`,
            )
            .join("")}</div><p class="modal-note">进度保存在本机，无需账号。${save.storageAvailable ? "" : "<br />当前浏览器无法保存，关闭页面后进度会丢失。"}</p>${f_button("close", "收起设置", "btn primary full")}`,
        };
      case "pause":
        return {
          key: "pause",
          label: "战局已暂停",
          html: `<span class="modal-emblem kai">歇</span><span class="eyebrow">兵马稍歇，谋定再动</span><h2>战局已暂停</h2><p>阵地和武将都在等你。</p><div class="stack">${f_button("close", `${i_icon("play", 20)} 继续守关`, "btn primary full")}${f_button("settings", "游戏设置", "btn ghost full")}${f_button("exit", "退出本关", "btn text full")}</div>`,
        };
      case "exit":
        return {
          key: "exit",
          label: "退出确认",
          html: `<span class="modal-emblem kai">归</span><h2>暂且收兵？</h2><p>本局进度不会保存。主动退出不返还本局体力（消耗 ${config.balance.stamina.costPerLevel} 点），<br />随时可以重新挑战。</p><div class="stack">${f_button("leave", "确认退出", "btn primary full")}${f_button("close", "继续守关", "btn ghost full")}</div>`,
        };
      case "ad":
        return {
          key: "ad",
          label: "激励视频",
          html: `<span class="modal-emblem kai">视</span><span class="eyebrow">浏览器开发预览</span><h2>模拟激励视频</h2><p>此处用于检查界面流程。<br />只有「模拟看完」会发放奖励，中途关闭不发放。</p><div class="stack">${f_button("ad-complete", "模拟看完", "btn primary full")}${f_button("ad-cancel", "中途关闭", "btn ghost full")}</div>`,
        };
      case "result": {
        const r = game.resultSummary();
        if (!r || !s) return none;
        const first = new Set(r.firstTimeIdioms.map((i) => i.id));
        const chips = r.idioms
          .map(
            (i) =>
              `<span class="idiom-chip${first.has(i.id) ? " new" : ""}">${i.word}</span>`,
          )
          .join("");
        const mark = (ok: boolean): string =>
          ok ? '<span class="ok"> ✓</span>' : "";
        const timeTarget = Math.round(
          s.level.targetSec * config.balance.stars.timeRatio,
        );
        // 失败且本关还有复活次数时提供复活入口（§4.6：每关 1 次）
        const revive = !r.win && game.revivesLeft > 0 && !settings.parentMode;
        return {
          key: `result|${r.win}|${r.stars}|${r.idioms.length}|${first.size}|${game.revivesLeft}|${settings.parentMode}|${r.levelNo}`,
          label: "本局结算",
          full: true,
          html: `<div class="result-hd"><span class="eyebrow">第 ${f_pad(r.levelNo)} 关 · ${r.win ? "落字有声，寸土不让" : "胜负之间，再谋一计"}</span><h2 class="kai">${r.win ? "守城成功" : "再接再厉"}</h2><div class="stars">${r.win ? "★".repeat(r.stars) + "☆".repeat(3 - r.stars) : "☆☆☆"}</div></div>
          <div class="result-body"><div class="res-stats"><div><b>${f_clock(r.durationSec)}</b><span>用时</span></div><div><b>${r.idioms.length}</b><span>拼出成语</span></div><div><b>${r.baseHpLeft}<small> / ${r.baseHpMax}</small></b><span>剩余生命</span></div></div>
          <div class="res-title">本局成语回顾</div><div class="idiom-list">${chips || `<p>还没有拼出成语——先从开局的字块试试。</p>`}</div>
          <div class="narr">${r.win ? `本局小结：你拼出了 <b>${r.idioms.length} 个成语</b>，其中 <b>${first.size} 个是首次</b>；击退了「${r.bossName}」，警世录收录 <b>${r.bossIdiom}</b>。` : `本局小结：虽未守住，你仍拼出了 <b>${r.idioms.length} 个成语</b>，其中 <b>${first.size} 个是首次</b>。把学到的组合再用一次，定能击退「${r.bossName}」。`}</div>
          <div class="res-title">三星条件</div><div class="cond">★ 通关${mark(r.starConditions.cleared)}<br />★★ 剩余生命 ≥ ${config.balance.stars.hpForTwoStars}${mark(r.starConditions.hpTwo)}<br />★★★ 用时 ≤ ${timeTarget} 秒${mark(r.starConditions.timeThree)}</div></div>
          <div class="result-btns">${f_button("retry", "再战此关", "btn ghost")}${r.win && r.levelNo < config.levels.length ? f_button("next", `下一关${i_icon("arrow", 22)}`, "btn primary") : ""}${revive ? f_button("revive", `看广告继续（剩 ${game.revivesLeft} 次）`, "btn ad") : ""}${f_button("leave", "返回战卷", "btn text")}</div>`,
        };
      }
      default:
        return none;
    }
  }

  // ── 选中 / 拖动中的卡 → 格位高亮与射程预览 ──

  function activeCard(): {
    card: { generalId: string; level: number } | null;
    fromHand: boolean;
  } {
    const s = game.session;
    const d = drag;
    if (!s) return { card: null, fromHand: false };
    if (d?.moved) {
      if (d.kind === "hand") {
        return {
          card: s.merge.hand.find((h) => h.uid === d.id) ?? null,
          fromHand: true,
        };
      }
      return { card: s.merge.field[d.id] ?? null, fromHand: false };
    }
    const sel = game.selection;
    if (sel) {
      return {
        card: s.merge.hand.find((h) => h.uid === sel.uid) ?? null,
        fromHand: true,
      };
    }
    return { card: null, fromHand: false };
  }

  /** 只切换类名、不重建 DOM：拖拽途中正被拖动的元素保持存活（指针捕获不丢） */
  function applySlotHighlights(): void {
    const s = game.session;
    if (!s || game.scene !== "battle") return;
    const { card, fromHand } = activeCard();
    const max = config.balance.levelUp.maxLevel;
    const d = drag;
    sceneRoot
      .querySelectorAll<HTMLButtonElement>("#field-slots .grid-slot")
      .forEach((btn, i) => {
        const c = s.merge.field[i];
        const isSource = !!d?.moved && d.kind === "field" && d.id === i;
        btn.classList.toggle(
          "valid-target",
          !!card && fromHand && !c && !isSource,
        );
        btn.classList.toggle(
          "merge-target",
          !!card &&
            !!c &&
            !isSource &&
            c.generalId === card.generalId &&
            c.level === card.level &&
            c.level < max,
        );
        btn.classList.toggle("drag-source", isSource);
      });
    if (field) {
      field.previewRange =
        card && fromHand ? s.merge.statsFor(card).range : null;
    }
  }

  function sceneHtml(): string {
    if (game.scene === "home") {
      lastHomeHtml = home();
      return `<div class="scene scene-home">${lastHomeHtml}</div>`;
    }
    if (game.scene === "codex") {
      lastCodexHtml = codex();
      return `<div class="scene scene-codex">${lastCodexHtml}</div>`;
    }
    return `<div class="scene scene-battle">${battle()}</div>`;
  }

  // ── 整体渲染：场景 → 战斗局部 → 浮层 → 弹窗 → 提示 ──

  function render(): void {
    renderQueued = false;
    const s = game.session;
    const sceneKey = `${game.scene}:${s?.levelNo ?? ""}:${save.data.stats.totalGames}`;
    if (lastScene !== sceneKey) {
      field = null;
      fragments.clear();
      discardTarget = null;
      drag = null;
      ghostEl.style.display = "none";
      sceneRoot.innerHTML = sceneHtml();
      lastScene = sceneKey;
      if (game.scene === "battle") {
        field = new i_BattleField(
          sceneRoot.querySelector<HTMLCanvasElement>("#field-canvas")!,
          game,
        );
      }
    } else if (game.scene === "home") {
      const html = home();
      if (lastHomeHtml !== html) {
        const focused = (document.activeElement as HTMLElement | null)?.dataset
          .action;
        const scrollTop =
          sceneRoot.querySelector(".campaign")?.scrollTop ?? 0;
        lastHomeHtml = html;
        sceneRoot.innerHTML = `<div class="scene scene-home">${html}</div>`;
        const list = sceneRoot.querySelector<HTMLElement>(".campaign");
        if (list) list.scrollTop = scrollTop;
        if (focused) {
          sceneRoot
            .querySelector<HTMLElement>(`[data-action="${focused}"]`)
            ?.focus({ preventScroll: true });
        }
      }
    } else if (game.scene === "codex") {
      const html = codex();
      if (lastCodexHtml !== html) {
        const scrollTop =
          sceneRoot.querySelector(".codex-body")?.scrollTop ?? 0;
        lastCodexHtml = html;
        sceneRoot.innerHTML = `<div class="scene scene-codex">${html}</div>`;
        const body = sceneRoot.querySelector<HTMLElement>(".codex-body");
        if (body) body.scrollTop = scrollTop;
      }
    }
    if (game.scene === "battle") syncBattle();

    // 战斗态浮层：发字面板 / Boss 登场（弹窗打开时让位给弹窗）
    let floating: OverlayView | null = null;
    if (game.scene === "battle") {
      const issue = issueOverlay();
      floating = issue.html ? issue : bossIntroOverlay();
    }
    const floatingKey = floating?.key ?? "";
    if ((overlayRoot.dataset.key ?? "") !== floatingKey) {
      overlayRoot.dataset.key = floatingKey;
      overlayRoot.innerHTML = floating?.html ?? "";
    }

    // 弹窗：按"决定内容的状态"比对，避免每次渲染重建导致点击落空
    const mv = modalView();
    if ((modalRoot.dataset.key ?? "") !== mv.key) {
      modalRoot.dataset.key = mv.key;
      modalRoot.innerHTML = mv.html
        ? `<div class="overlay">${mv.full ? "" : '<div class="mask"></div>'}<div class="modal${mv.full ? " result-screen" : ""}" role="dialog" aria-modal="true" aria-label="${mv.label}" tabindex="-1">${mv.html}</div></div>`
        : "";
      if (mv.html) {
        window.setTimeout(
          () =>
            modalRoot
              .querySelector<HTMLElement>("button:not(:disabled)")
              ?.focus({ preventScroll: true }),
          0,
        );
      }
    }
    // 弹窗/释义卡期间整块场景不可交互（inert 是布尔属性，必须用属性值赋值）
    const sceneEl = sceneRoot.querySelector<HTMLElement>(".scene");
    if (sceneEl) sceneEl.inert = !!mv.html;

    if (toastEl.textContent !== game.toast) toastEl.textContent = game.toast;
    // 弹窗打开时不显示提示条，避免压住弹窗标题
    toastEl.classList.toggle("show", !!game.toast && !game.modal);
    document.body.classList.toggle("parent-mode", settings.parentMode);

    // 弃置确认气泡（长按 0.6s 触发，§4.3.3）
    const existing = stage.querySelector<HTMLElement>(".discard-pop");
    if (discardTarget && game.scene === "battle" && game.playable) {
      const t = discardTarget;
      const key = `${t.slot}|${t.char}`;
      if (existing?.dataset.key !== key) {
        existing?.remove();
        stage.insertAdjacentHTML(
          "beforeend",
          `<div class="discard-pop${t.above ? " above" : ""}" data-key="${key}" style="left:${t.x.toFixed(1)}px;top:${t.y.toFixed(1)}px" role="dialog" aria-label="弃置确认"><span>弃置「${t.char}」？不消耗任何资源</span><span class="row"><button type="button" class="danger" data-discard="yes">弃置</button><button type="button" data-discard="no">取消</button></span></div>`,
        );
      }
    } else existing?.remove();

    applySlotHighlights();
    audio.configure(
      settings.bgm,
      settings.sfx,
      game.scene === "battle" && !game.modal && !game.meaning,
    );
  }

  game.onChange = () => {
    if (renderQueued) return;
    renderQueued = true;
    // 不依赖 requestAnimationFrame：后台标签页/内嵌 webview 会节流 rAF，导致界面停在旧状态
    window.setTimeout(render, 0);
  };
  game.onEvent = (event: SessionEvent) => {
    field?.event(event);
    audio.event(event.type);
    // 新兵种组提示（V2.4.2：第 5/9/13/17 波换组）：1.2 秒提示，战斗继续推进不暂停
    if (event.type === "waveUnitChanged") {
      const el = sceneRoot.querySelector("#unit-notice");
      if (el) {
        el.textContent = `第 ${event.wave} 波起新兵种：${event.smallName} + ${event.eliteName}`;
        el.classList.add("visible");
        window.setTimeout(() => el.classList.remove("visible"), 1200);
      }
    }
  };

  // ── 动作分发 ──

  function action(value: string): void {
    audio.unlock();
    const [name, raw = ""] = value.split(":");
    const n = Number(raw);
    switch (name) {
      case "start":
        game.enterLevel();
        break;
      case "stage":
        game.chooseStage(n);
        break;
      case "level":
        game.chooseLevel(n);
        break;
      case "codex":
        game.openCodex(raw as CodexTab);
        break;
      case "codex-tab":
        game.codexTab = raw as CodexTab;
        game.notify();
        break;
      case "codex-back":
        game.closeCodex();
        break;
      case "settings":
        game.open("settings");
        break;
      case "pause":
        game.open("pause");
        break;
      case "close":
        game.closeModal();
        break;
      case "exit":
        game.open("exit");
        break;
      case "leave":
        game.leave();
        break;
      case "fight":
        game.startFight();
        break;
      case "continue-issue":
        game.continueIssue();
        break;
      case "skip-boss":
        game.skipBossIntro();
        break;
      case "merge-pick":
        game.pickMergePosition(raw === "source" ? "source" : "target");
        break;
      case "hand":
        game.selectHand(n);
        break;
      case "slot":
        if (game.selection) game.dropHandToSlot(n);
        break;
      case "return":
        // 点击拼词槽内字块：退回字块槽（§7 交互表）
        game.giveBack(n);
        break;
      case "clear":
        // 清空拼词槽：全部退回候选区
        game.giveBack();
        break;
      case "speed":
        game.cycleSpeed();
        break;
      case "setting":
        game.setting(raw as "bgm" | "sfx" | "parentMode");
        break;
      case "reroll":
        game.requestAd({ kind: "reroll" });
        break;
      case "upgrade":
        game.requestAd({ kind: "upgrade", uid: n });
        break;
      case "revive":
        game.requestAd({ kind: "revive" });
        break;
      case "ad-complete":
        game.completeMockAd(true);
        break;
      case "ad-cancel":
        game.completeMockAd(false);
        break;
      case "retry":
        game.enterLevel(game.session!.levelNo);
        break;
      case "next":
        game.enterLevel(game.session!.levelNo + 1);
        break;
    }
  }

  /** 点击字块 → 飞入拼词槽（150ms，规格动效表）；拼词槽可能因新增一格而重排，渲染后再取落点 */
  function pickTile(index: number, tileEl: HTMLElement): void {
    const s = game.session;
    if (!s || !game.playable) return;
    const char = s.puzzle.slots[index]?.char;
    const from = tileEl.getBoundingClientRect();
    const trayIndex = s.puzzle.tray.length;
    game.pick(index);
    render();
    if (
      !char ||
      s.puzzle.slots[index] !== null ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const target = sceneRoot
      .querySelectorAll<HTMLElement>("#tray-row .pcell")
      .item(trayIndex);
    if (!target) return;
    const to = target.getBoundingClientRect();
    const fly = document.createElement("span");
    fly.className = "flying-char";
    fly.setAttribute("aria-hidden", "true");
    fly.textContent = char;
    fly.style.left = `${from.x + from.width / 2}px`;
    fly.style.top = `${from.y + from.height / 2}px`;
    document.body.appendChild(fly);
    const dx = to.x + to.width / 2 - from.x - from.width / 2;
    const dy = to.y + to.height / 2 - from.y - from.height / 2;
    const animation = fly.animate(
      [
        { transform: "translate(-50%, -50%) scale(1)" },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.8)` },
      ],
      { duration: rules.tileFlySeconds * 1000, easing: "ease-out" },
    );
    animation.onfinish = () => fly.remove();
  }

  /** 长按字块 → 弃置气泡锚点：默认挂在字块下方，底部行放不下则改到上方；横向不出舞台 */
  function popoverAnchor(slot: number): DiscardTarget | null {
    const char = game.session?.puzzle.slots[slot]?.char;
    const tileEl = sceneRoot.querySelector<HTMLElement>(
      `[data-tile="${slot}"]`,
    );
    if (!char || !tileEl) return null;
    const origin = stage.getBoundingClientRect();
    const scale = origin.width / DESIGN_W;
    const rect = tileEl.getBoundingClientRect();
    const top = (rect.top - origin.top) / scale;
    const bottom = (rect.bottom - origin.top) / scale;
    const above = bottom + DISCARD_POP_H > DESIGN_H;
    return {
      slot,
      char,
      x: f_clamp((rect.left - origin.left + rect.width / 2) / scale, 150, DESIGN_W - 150),
      y: above ? top - 8 : bottom + 8,
      above,
    };
  }

  const cancelLongPress = (): void => window.clearTimeout(longPressTimer);

  // 拖拽结束：指针被捕获时事件目标恒为被拖的卡，落点必须按坐标重新命中
  function endDrag(e: PointerEvent, cancelled: boolean): void {
    const d = drag;
    drag = null;
    cancelLongPress();
    ghostEl.style.display = "none";
    if (!d?.moved) return; // 未产生位移：当作点击，交给随后的 click 处理
    suppressClick = true;
    window.setTimeout(() => {
      suppressClick = false;
    }, 0);
    const drop = () => {
      if (!game.playable || cancelled) return;
      const hit = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("[data-drop]");
      const [kind = "", raw = ""] = hit?.dataset.drop?.split(":") ?? [];
      const target = Number(raw);
      if (d.kind === "hand" && kind === "slot") {
        game.dropHandCard(d.id, target);
      } else if (d.kind === "hand" && kind === "hand") {
        // 拖回自己身上＝取消拖动，视同点选
        if (target === d.id) game.selectHand(d.id);
        else game.dropHandToHand(d.id, target);
      } else if (d.kind === "field" && kind === "slot") {
        if (game.session?.merge.field[target]) {
          game.requestFieldMerge(d.id, target);
        } else {
          game.showToast("武将上阵后位置锁定，只能与相同武将合成");
        }
      } else if (d.kind === "hand") {
        game.selection = null;
        game.notify();
      }
    };
    drop();
    applySlotHighlights();
  }

  stage.addEventListener("click", (e) => {
    // 拖拽 / 长按之后浏览器仍会补发一次 click，吞掉，避免误拼字或误触
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (longPressFired) {
      longPressFired = false;
      return;
    }
    if (game.session?.state === "bossIntro" && !game.modal) {
      game.skipBossIntro(); // 过场点击任意处即迎战
      return;
    }
    const origin = e.target as HTMLElement;
    const discardBtn = origin.closest<HTMLElement>("[data-discard]");
    const actionBtn = origin.closest<HTMLButtonElement>("button[data-action]");
    if (discardTarget) {
      const t = discardTarget;
      discardTarget = null;
      if (discardBtn?.dataset.discard === "yes") game.discardTile(t.slot);
      game.notify(); // 点在气泡外：只收起气泡，本次点击不再向下透传
      return;
    }
    if (actionBtn && !actionBtn.disabled) {
      action(actionBtn.dataset.action!);
      return;
    }
    const tile = origin.closest<HTMLElement>("[data-tile]");
    if (tile && game.playable) pickTile(Number(tile.dataset.tile), tile);
  });

  stage.addEventListener("contextmenu", (e) => e.preventDefault());

  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    longPressFired = false;
    if (discardTarget || !game.playable) return;
    const origin = e.target as HTMLElement;
    const card = origin.closest<HTMLElement>("[data-card]");
    if (card && !game.session?.merge.pendingMerge) {
      const [source, raw] = card.dataset.card!.split(":");
      drag = {
        kind: source as DragKind,
        id: Number(raw),
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        name: card.querySelector("strong")?.textContent ?? "",
      };
      try {
        card.setPointerCapture(e.pointerId);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "NotFoundError")) {
          throw error;
        }
        // 指针已失效时，由 window 上的监听兜底。
      }
      return;
    }
    const tile = origin.closest<HTMLElement>("[data-tile]");
    const index = Number(tile?.dataset.tile);
    if (!tile || game.session?.puzzle.slots[index] == null) return;
    cancelLongPress();
    longPressTimer = window.setTimeout(
      () => {
        longPressFired = true;
        discardTarget = popoverAnchor(index);
        game.notify();
      },
      rules.discardLongPressMs,
    );
  });

  window.addEventListener("pointermove", (e) => {
    const d = drag;
    if (!d) return;
    if (
      !d.moved &&
      Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8
    ) {
      return;
    }
    cancelLongPress();
    if (!d.moved) {
      d.moved = true;
      ghostEl.textContent = d.name;
      ghostEl.style.display = "grid";
      applySlotHighlights();
    }
    if (e.buttons === 0) {
      endDrag(e, true); // 指针在窗口外松开：按取消处理
      return;
    }
    ghostEl.style.left = `${e.clientX}px`;
    ghostEl.style.top = `${e.clientY}px`;
  });
  window.addEventListener("pointerup", (e) => {
    cancelLongPress();
    if (drag) endDrag(e, false);
  });
  window.addEventListener("pointercancel", (e) => {
    cancelLongPress();
    if (drag) endDrag(e, true);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (discardTarget) {
      discardTarget = null;
      game.notify();
    } else if (game.modal === "ad") game.completeMockAd(false);
    else if (game.modal && game.modal !== "result") game.closeModal();
    else if (game.scene === "battle" && !game.modal) game.open("pause");
  });

  // 切到后台暂停；回到前台需手动继续。同一帧内的短暂隐藏不触发。
  let hiddenTimer = 0;
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(hiddenTimer);
    if (document.hidden) {
      hiddenTimer = window.setTimeout(
        () => {
          if (document.hidden) {
            game.suspend();
            audio.suspend();
          }
        },
        rules.visibilityGraceSeconds * 1000,
      );
    } else game.resume();
  });

  // ── 心跳：rAF 驱动；rAF 被节流（后台 / 部分内嵌 webview）时用定时器兜底，保证对局继续推进 ──
  let previous = performance.now();
  let lastFrameAt = previous;
  const frameWork = (now: number): void => {
    game.tick((now - previous) / 1000);
    previous = now;
    field?.draw(now / 1000);
    const countdown = overlayRoot.querySelector("#issue-countdown");
    if (countdown && game.session) {
      countdown.textContent = String(
        Math.max(0, Math.ceil(game.session.battle.issueLeft)),
      );
    }
  };
  const frame = (now: number): void => {
    lastFrameAt = now;
    frameWork(now);
    requestAnimationFrame(frame);
  };
  window.setInterval(() => {
    const now = performance.now();
    if (now - lastFrameAt < 200) return;
    frameWork(now);
  }, 50);

  render();
  requestAnimationFrame(frame);
  window.setInterval(() => {
    if (game.scene === "home") {
      save.recover();
      game.notify();
    }
  }, 1000 * 30);

  if (import.meta.env.DEV) {
    // 开发调试句柄（仅 DEV 构建）：自动化测试用它推进时间，交互仍走真实输入
    const w = window as unknown as {
      t_idiomObservation: {
        readonly seed: number;
        readonly rngLog: number[];
        slot: (index: number) => Record<string, number | string> | null;
        monsters: () => Record<string, number | string | boolean | null>[];
      };
    };

    // SPEC-1（仅测试构建）：只读观察快照 t_idiomObservation（页面全局登记入口），从实际游戏状态返回独立数据：
    // seed（本局种子）、rngLog（与本局操作关联的有限 RNG 原始返回记录，值域 [0,1)、有界 ≤200）、
    // slot(index)（格位武将快照，config.resolveStats 按实际星级与等级解析）。
    // BUG-20261217-002 扩展 monsters()：敌军只读快照（兵种/血量/体型/驻留/召唤/护盾），
    // 供迁移用例对算 units.json 数值契约；仍只读、不预置结果。
    // 快照只读、不预置结果，状态变化仍只由页面操作触发。
    let currentSession: i_GameSession | null = game.session;
    let rngLog: number[] = [];
    const devWrapRng = (rng: { next: () => number }): void => {
      const originalNext = rng.next.bind(rng);
      rng.next = (): number => {
        const value = originalNext();
        if (rngLog.length < 200) rngLog.push(value);
        return value;
      };
    };
    const devWireSession = (session: i_GameSession | null): void => {
      currentSession = session;
      rngLog = [];
      if (!session) return;
      // 对局三个随机流中进主内核的两条：拼词流（deps.rng）与战斗流（battle 私有 rng）
      devWrapRng(
        (session.puzzle as unknown as { deps: { rng: { next: () => number } } }).deps.rng,
      );
      devWrapRng((session.battle as unknown as { rng: { next: () => number } }).rng);
    };
    // session 是公开字段，这里换成存取器以便每局创建时重挂 RNG 记录（读路径全部不变）
    Object.defineProperty(game, "session", {
      get: () => currentSession,
      set: (session) => devWireSession(session),
    });
    w.t_idiomObservation = {
      get seed(): number {
        return runSeed;
      },
      get rngLog(): number[] {
        return rngLog.slice();
      },
      slot(index: number): Record<string, number | string> | null {
        const session = currentSession;
        if (!session || !Number.isInteger(index) || index < 0 || index >= session.merge.field.length)
          return null;
        const card = session.merge.field[index];
        if (!card) return null;
        const stats = config.resolveStats(config.general(card.generalId), session.levelNo, card.level);
        return { ...stats };
      },
      monsters(): Record<string, number | string | boolean | null>[] {
        const session = currentSession;
        if (!session) return [];
        return session.battle.monstersView().map((m) => ({
          id: m.id,
          kind: m.kind,
          hp: m.hp,
          maxHp: m.maxHp,
          x: m.x,
          y: m.y,
          state: m.state,
          summoned: m.summoned,
          shielded: m.shielded,
          casting: m.casting,
          unitId: m.unitId ?? null,
          unitName: m.unitName ?? null,
          scale: m.scale ?? null,
        }));
      },
    };
  }
}

f_boot().catch((error) => {
  console.error(error);
  sceneRoot.innerHTML = `<div class="boot"><span class="seal kai">合<br />战</span><h2>战卷暂未展开</h2><p>${f_escapeHtml(String(error))}</p><button type="button" onclick="location.reload()" class="btn primary">重新加载</button></div>`;
});
