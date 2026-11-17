import "./style.css";
import {
  ConfigService,
  type ConfigRaw,
} from "../assets/scripts/config/ConfigService";
import { validateConfigs } from "../assets/scripts/config/validation";
import {
  GameController,
  type UiRules,
} from "../assets/scripts/ui/GameController";
import { LocalSave } from "../assets/scripts/platform/LocalSave";
import type { SessionEvent } from "../assets/scripts/battle/GameSession";
import { icon, landscape } from "./art";
import { BattleField } from "./field";
import { GameAudio } from "./sound";

const app = document.querySelector<HTMLDivElement>("#app")!;
const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const button = (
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
  return `<button type="button" data-action="${action}" ${names[action] && iconOnly ? `aria-label="${names[action]}"` : ""} class="${cls}" ${disabled ? "disabled" : ""}>${label}</button>`;
};
const pad = (value: number): string => String(value).padStart(2, "0");

async function boot(): Promise<void> {
  const names = ["idioms", "generals", "balance", "levels", "map-templates"];
  const files = await Promise.all(
    names.map((name) =>
      fetch(`/assets/resources/config/${name}.json`).then((r) => {
        if (!r.ok) throw new Error(`无法加载 ${name}`);
        return r.json();
      }),
    ),
  );
  const raw: ConfigRaw = {
    idioms: files[0],
    generals: files[1],
    balance: files[2],
    levels: files[3],
    mapTemplates: files[4],
  };
  const validation = validateConfigs(raw);
  if (validation.errors.length) throw new Error(validation.errors.join("；"));
  const rules = (await fetch("/assets/resources/ui/rules.json").then((r) =>
    r.json(),
  )) as UiRules;
  const config = new ConfigService(raw);
  const save = new LocalSave(
    {
      read: () => localStorage.getItem("idiom-defense.save.v1"),
      write: (v) => localStorage.setItem("idiom-defense.save.v1", v),
    },
    config.balance.stamina,
  );
  const game = new GameController(config, rules, save, import.meta.env.DEV);
  const audio = new GameAudio();
  let field: BattleField | null = null;
  let lastScene = "";
  let lastHomeHtml = "";
  const fragments = new Map<string, string>();
  let renderQueued = false;
  let drag: {
    source: "hand" | "field";
    id: number;
    startX: number;
    startY: number;
    moved: boolean;
    name: string;
  } | null = null;
  let suppressClick = false;

  function home(): string {
    const stage = rules.stages[game.stageIndex];
    const level = config.level(game.selectedLevel);
    const general = level.unlockGeneral
      ? config.general(level.unlockGeneral)
      : null;
    const completed = Math.max(0, save.data.maxUnlockedLevel - 1);
    return `<header class="home-header"><div class="mini-brand"><span class="mini-seal">合</span><span>成语合战</span></div><div class="header-actions"><span class="stamina" title="每 ${config.balance.stamina.recoverSeconds / 60} 分钟恢复 1 点">${icon("leaf", 17)} ${save.data.stamina}<small>/ ${config.balance.stamina.max}</small></span>${button("settings", icon("settings"), "icon-button", false)}</div></header>
    <section class="home-hero"><div class="hero-copy"><span class="eyebrow">成语 × 合成 × 塔防</span><h2>提笔成词<br>落字为兵<span class="hero-period">。</span></h2><p>一场藏在成语里的群英合战</p></div><span class="hero-seal">以文<br>会武</span>${landscape}<div class="hero-bottom"><span>三十关山，一卷征途</span><span>卷 壹</span></div></section>
    <section class="campaign"><div class="section-title"><div><span class="eyebrow">山河战卷</span><h3>选一关，试试身手</h3></div><span class="progress-count"><b>${pad(completed)}</b><span>/ ${config.levels.length} 关</span></span></div><div class="progress-line"><i style="width:${(completed / config.levels.length) * 100}%"></i></div>
    <div class="stage-tabs" role="tablist" aria-label="关卡阶段">${rules.stages.map((s, i) => `<button role="tab" aria-selected="${game.stageIndex === i}" data-action="stage:${i}" class="${game.stageIndex === i ? "active" : ""}"><small>第${["一", "二", "三", "四"][i]}卷</small>${s.name}</button>`).join("")}</div>
    <div class="chapter-heading"><span>${stage.name}</span><small>第 ${stage.from}—${stage.to} 关</small></div><div class="level-grid">${config.levels
      .filter((l) => l.level >= stage.from && l.level <= stage.to)
      .map((l) => {
        const locked = l.level > save.data.maxUnlockedLevel;
        const done = l.level < save.data.maxUnlockedLevel;
        return `<button data-action="level:${l.level}" class="level-node ${locked ? "locked" : ""} ${done ? "completed" : ""} ${l.level === game.selectedLevel ? "selected" : ""}" aria-label="第${l.level}关${locked ? "，未解锁" : done ? "，已通关" : ""}" aria-pressed="${l.level === game.selectedLevel}"><span>${locked ? icon("lock", 20) : pad(l.level)}</span><small>${locked ? "待解锁" : done ? `${icon("check", 12)} 已过关` : "可挑战"}</small></button>`;
      })
      .join("")}</div>
    <div class="level-details"><span class="detail-seal">${general ? general.name.slice(-1) : "战"}</span><div><strong>第 ${pad(level.level)} 关 · ${level.level === 1 ? "初试锋芒" : config.template(level.mapTemplate).name}</strong><p>${general ? `本关结识 ${general.name}` : "群英集结，再赴新程"}<span>·</span>${level.waves} 波来敌 / ${level.slots} 个阵位</p></div>${icon("flag", 20)}</div>
    ${button("start", `<span>开始守关<small>消耗 ${config.balance.stamina.costPerLevel} 点体力</small></span>${icon("arrow", 23)}`, "primary start-button")}
    <p class="home-tip">${icon("book", 14)} ${stage.subtitle}</p></section><footer class="game-footer"><span>字有乾坤 · 计在心中</span><span>本地存档</span></footer>`;
  }

  function battle(): string {
    const s = game.session!;
    return `<header class="battle-header">${button("pause", icon("back"), "icon-button", false)}<div class="battle-title"><small>山河战卷 · ${rules.stages.find((t) => s.levelNo >= t.from && s.levelNo <= t.to)!.name}</small><strong>第 ${pad(s.levelNo)} 关</strong></div><div class="battle-controls">${s.levelNo >= rules.speedUnlockLevel ? button("speed", `${game.speed}×`, "speed-button") : ""}${button("pause", icon("pause"), "icon-button")}</div></header>
    <div class="battle-hud"><div class="base-health"><span>阵地</span><span id="hearts"></span></div><span id="wave-label"></span><span class="battle-clock" id="clock">00:00</span></div>
    <section class="battle-field" aria-label="战场"><canvas id="field-canvas" aria-label="怪物沿路径进攻，武将自动防守"></canvas><div id="field-slots"></div><span class="field-tag">${icon("flag", 12)} 守住阵地</span><span class="slow-tag" id="slow-tag">凝神拼词 · 战场减速</span><div id="prep-control"></div></section>
    <div class="guide-bar" id="guide" aria-live="polite"></div>
    <section class="hand-section"><div class="compact-heading"><h3>待命武将 <small id="hand-count"></small></h3><span>拖动上阵 · 同将同级合成</span></div><div id="hand" class="hand-row" aria-label="武将手牌"></div></section>
    <section class="puzzle-section"><div class="compact-heading"><h3>连字成计</h3>${button("clear", "清空所选", "text-button")}</div><div id="tray" class="tray" aria-label="拼词槽"></div><div class="tile-heading"><span>依次点字，成语即召唤</span>${button("reroll", `${icon("refresh", 13)} 换一批字 <small>观看广告 · ${game.rerollsLeft}次</small>`, "reroll-button", save.data.settings.parentMode || game.rerollsLeft <= 0)}</div><div id="tiles" class="tile-grid" aria-label="字块槽"></div></section><footer class="battle-footer"><span>以字为兵，以智守关</span><span id="found-count"></span></footer>`;
  }

  function syncBattle(): void {
    const s = game.session!;
    const setHtml = (selector: string, html: string): void => {
      const el = app.querySelector(selector)!;
      if (fragments.get(selector) !== html) {
        el.innerHTML = html;
        fragments.set(selector, html);
      }
    };
    const progress = s.waveProgress();
    setHtml(
      "#hearts",
      Array.from(
        { length: s.level.baseHp },
        (_, i) =>
          `<span class="${i < s.baseHp ? "" : "empty-heart"}">${icon("heart", 16)}</span>`,
      ).join(""),
    );
    setHtml(
      "#wave-label",
      `<span class="wave-dot"></span>波次 <b>${progress.current || "—"}</b> / ${progress.total}`,
    );
    setHtml(
      "#guide",
      `${icon(game.tutorial ? "arrow" : "book", 15)}<span>${game.guide}</span>`,
    );
    const prep =
      s.state === "prep"
        ? button(
            "fight",
            `${game.tutorial ? "开始守关" : "准备就绪，提前开始"} ${icon("play", 14)}`,
            "prep-button",
            game.tutorial && !s.merge.field.some(Boolean),
          )
        : "";
    setHtml("#prep-control", prep);
    setHtml(
      "#hand-count",
      `${s.merge.hand.length}/${config.balance.handLimit}`,
    );
    const selected = game.selection;
    setHtml(
      "#hand",
      s.merge.hand.length
        ? s.merge.hand
            .map((c) => {
              const g = config.general(c.generalId);
              return `<div class="hand-item"><button data-action="hand:${c.uid}" data-card="hand:${c.uid}" class="general-card camp-${g.camp} ${selected?.source === "hand" && selected.uid === c.uid ? "is-selected" : ""}" aria-label="${c.name}，等级${c.level}，点击后选择阵位"><small>Lv.${c.level}</small><strong>${c.name}</strong><span>${"✦".repeat(config.resolveStar(g, s.levelNo))}</span></button>${button(`upgrade:${c.uid}`, "观看广告升级", "card-upgrade", c.level !== 1 || !s.merge.adUpgradesLeft || save.data.settings.parentMode)}</div>`;
            })
            .join("")
        : `<div class="empty-hand"><span class="empty-card">将</span><p>${s.merge.field.some(Boolean) ? "武将已上阵，再谋下一计" : "你的第一位武将，藏在成语里"}<small>在下方拼出成语，即可召唤</small></p></div>`,
    );
    setHtml(
      "#field-slots",
      s.track.slots
        .map((pos, i) => {
          const c = s.merge.field[i];
          const active = selected?.source === "field" && selected.slot === i;
          let compatible = false;
          if (selected && c) {
            const mover =
              selected.source === "hand"
                ? s.merge.hand.find((h) => h.uid === selected.uid)
                : s.merge.field[selected.slot];
            compatible =
              !!mover &&
              mover.generalId === c.generalId &&
              mover.level === c.level &&
              c.level < config.balance.levelUp.maxLevel &&
              mover.uid !== c.uid;
          }
          return `<button data-action="slot:${i}" ${c ? `data-card="field:${i}"` : ""} class="field-slot ${c ? "occupied" : ""} ${active ? "is-selected" : ""} ${compatible ? "merge-target" : ""} ${selected ? "placing" : ""}" style="left:${(pos.x / 750) * 100}%;top:${((760 - pos.y) / 640) * 100}%" aria-label="阵位${i + 1}${c ? `，${c.name}，等级${c.level}` : "，空位"}">${c ? `<small>Lv.${c.level}</small><strong>${c.name}</strong>` : `<span>＋</span><small>阵位</small>`}</button>`;
        })
        .join(""),
    );
    const trayCount = Math.max(4, s.puzzle.tray.length);
    setHtml(
      "#tray",
      Array.from({ length: trayCount }, (_, i) =>
        button(
          `return:${i}`,
          s.puzzle.tray[i]?.char ?? "<span>·</span>",
          `tray-tile ${s.puzzle.tray[i] ? "filled" : ""}`,
          !s.puzzle.tray[i],
        ),
      ).join(""),
    );
    let guideChar = "";
    if (game.tutorial && !s.merge.hand.length && !s.merge.field.some(Boolean))
      guideChar = game.guideIdiom?.chars[s.puzzle.tray.length] ?? "";
    const guideIndex = s.puzzle.slots.findIndex((t) => t?.char === guideChar);
    setHtml(
      "#tiles",
      s.puzzle.slots
        .map((t, i) =>
          button(
            `pick:${i}`,
            t?.char ?? "<span>·</span>",
            `char-tile ${t ? "" : "empty"} ${i === guideIndex ? "guide-tile" : ""}`,
            !t,
          ),
        )
        .join(""),
    );
    setHtml("#found-count", `已成 ${s.idiomsFound.length} 计`);
    app
      .querySelector("#slow-tag")!
      .classList.toggle("visible", s.puzzle.tray.length > 0);
    const reroll = app.querySelector<HTMLButtonElement>(
      '[data-action="reroll"]',
    )!;
    reroll.disabled = save.data.settings.parentMode || game.rerollsLeft <= 0;
    reroll.innerHTML = `${icon("refresh", 13)} 换一批字 <small>观看广告 · ${game.rerollsLeft}次</small>`;
    const speed = app.querySelector('[data-action="speed"]');
    if (speed) speed.textContent = `${game.speed}×`;
  }

  function modalContent(): string {
    if (game.meaning) {
      const i = game.meaning;
      return `<div class="meaning-card" role="status"><span class="eyebrow">妙计已成 · ${config.general(i.generalId).name}前来助阵</span><h2>${i.word}</h2><p class="pinyin">${i.pinyin}</p><p>${escapeHtml(i.meaning)}</p><div class="meaning-rule"></div><small>字有所出，计有所成</small></div>`;
    }
    if (!game.modal) return "";
    const s = game.session;
    if (game.modal === "settings")
      return `<div class="modal-header"><span class="eyebrow">片刻静心</span>${button("close", icon("close"), "icon-button")}</div><h2>游戏设置</h2><div class="settings-list">${(
        [
          ["bgm", "背景音乐", "轻声伴你，落字从容"],
          ["sfx", "游戏音效", "拼词、上阵与合成提示"],
          ["parentMode", "家长模式", "开启后隐藏所有广告操作"],
        ] as const
      )
        .map(
          ([key, title, desc]) =>
            `<button class="setting-row" data-action="setting:${key}" role="switch" aria-checked="${save.data.settings[key]}"><span><strong>${title}</strong><small>${desc}</small></span><span class="toggle ${save.data.settings[key] ? "on" : ""}"><i></i></span></button>`,
        )
        .join(
          "",
        )}</div><p class="modal-note">进度保存在本机。无需账号，安心游玩。${save.storageAvailable ? "" : "<br>当前浏览器无法保存，关闭页面后进度将丢失。"}</p>${button("close", "收起设置", "primary full")}`;
    if (game.modal === "pause")
      return `<span class="modal-emblem">歇</span><span class="eyebrow">兵马稍歇，谋定再动</span><h2>战局已暂停</h2><p>阵地和武将都在等你。</p>${button("close", `${icon("play", 17)} 继续守关`, "primary full")}${button("settings", "游戏设置", "secondary full")}${button("exit", "退出本关", "text-button full")}`;
    if (game.modal === "exit")
      return `<span class="modal-emblem">归</span><h2>暂且收兵？</h2><p>本局进度不会保存。主动退出会返还<br>${config.balance.stamina.costPerLevel} 点体力，随时可以重新挑战。</p>${button("leave", "确认退出 · 返还体力", "primary full")}${button("close", "继续守关", "secondary full")}`;
    if (game.modal === "ad")
      return `<span class="eyebrow">浏览器开发预览</span><h2>模拟激励视频</h2><p>此处用于检查界面流程。<br>仅「模拟看完」会发放奖励；中途关闭不发放。</p>${button("ad-complete", "模拟看完", "primary full")}${button("ad-cancel", "中途关闭", "secondary full")}`;
    if (game.modal === "result" && s) {
      const win = s.state === "win";
      return `<span class="result-stamp ${win ? "" : "lose"}">${win ? "守关成功" : "再接再厉"}</span><span class="eyebrow">第 ${pad(s.levelNo)} 关 · ${win ? "落字有声，寸土不让" : "胜负之间，再谋一计"}</span><h2>${win ? "这一战，成了！" : "下次定能守住"}</h2><div class="result-stats"><div><b>${Math.floor(s.battleTime / 60)}:${pad(Math.floor(s.battleTime % 60))}</b><span>守关用时</span></div><div><b>${s.idiomsFound.length}<small> 计</small></b><span>本关成语</span></div><div><b>${Math.max(0, s.baseHp)}<small> / ${s.level.baseHp}</small></b><span>阵地生命</span></div></div><div class="result-idioms">${s.idiomsFound.length ? s.idiomsFound.map((i) => `<details><summary>${i.word}<span>${config.general(i.generalId).name} ${icon("book", 13)}</span></summary><p>${i.pinyin}<br>${escapeHtml(i.meaning)}<br><small>${escapeHtml(i.source)}</small></p></details>`).join("") : "<p>先拼出开局成语，再把武将放到阵位上试试。</p>"}</div>${win && s.levelNo < config.levels.length ? button("next", `继续第 ${pad(s.levelNo + 1)} 关 ${icon("arrow", 17)}`, "primary full") : button("retry", "再战此关", "primary full")}${!win && game.revivesLeft > 0 && !save.data.settings.parentMode ? button("revive", `观看广告 · 继续守关（${game.revivesLeft}次）`, "secondary full") : ""}${button("leave", "返回战卷", "text-button full")}`;
    }
    return "";
  }

  function render(): void {
    renderQueued = false;
    const sceneKey = `${game.scene}:${game.session?.levelNo ?? ""}:${save.data.stats.totalGames}`;
    if (lastScene !== sceneKey) {
      field = null;
      fragments.clear();
      app.innerHTML = `<div id="scene" class="scene ${game.scene}"></div><div id="overlay-root"></div><div id="toast" role="status" aria-live="polite"></div><div id="drag-ghost"></div>`;
      lastScene = sceneKey;
      app.querySelector("#scene")!.innerHTML =
        game.scene === "home" ? home() : battle();
      if (game.scene === "home") lastHomeHtml = home();
      if (game.scene === "battle")
        field = new BattleField(
          app.querySelector<HTMLCanvasElement>("#field-canvas")!,
          game,
        );
    } else if (game.scene === "home") {
      const focusedAction = (document.activeElement as HTMLElement)?.dataset
        .action;
      const scene = app.querySelector("#scene")!;
      const html = home();
      if (lastHomeHtml !== html) {
        lastHomeHtml = html;
        scene.innerHTML = html;
        if (focusedAction)
          app
            .querySelector<HTMLButtonElement>(
              `[data-action="${focusedAction}"]`,
            )
            ?.focus({ preventScroll: true });
      }
    }
    if (game.scene === "battle") syncBattle();
    const content = modalContent();
    const overlay = app.querySelector("#overlay-root")!;
    const key = `${game.modal}:${game.meaning?.id ?? ""}:${content}`;
    if (overlay.getAttribute("data-key") !== key) {
      const hadOverlay = !!overlay.innerHTML;
      overlay.setAttribute("data-key", key);
      overlay.innerHTML = content
        ? `<div class="overlay"><section class="modal ${game.meaning ? "meaning-modal" : ""}" role="dialog" aria-modal="true" aria-label="${game.meaning ? "成语释义" : "游戏对话框"}" tabindex="-1">${content}</section></div>`
        : "";
      if (content)
        requestAnimationFrame(() =>
          overlay
            .querySelector<HTMLElement>("button:not(:disabled), .modal")
            ?.focus(),
        );
      else if (hadOverlay)
        app
          .querySelector<HTMLElement>(
            '[data-action="pause"], [data-action="settings"]',
          )
          ?.focus();
    }
    app.querySelector<HTMLElement>("#scene")!.inert = !!content;
    const toast = app.querySelector("#toast")!;
    toast.textContent = game.toast;
    toast.classList.toggle("show", !!game.toast);
    const status = document.querySelector("#local-status")!;
    status.textContent = save.storageAvailable
      ? "进度保存在当前设备"
      : "当前浏览器无法保存进度";
    app.classList.toggle("parent-mode", save.data.settings.parentMode);
    audio.configure(
      save.data.settings.bgm,
      save.data.settings.sfx,
      game.scene === "battle" && !game.modal,
    );
  }

  game.onChange = () => {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(render);
  };
  game.onEvent = (event: SessionEvent) => {
    field?.event(event);
    audio.event(event.type);
  };

  function action(value: string): void {
    audio.unlock();
    const [name, raw] = value.split(":");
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
      case "pick": {
        const s = game.session;
        const char = s?.puzzle.slots[n]?.char;
        const from = app
          .querySelector(`[data-action="pick:${n}"]`)
          ?.getBoundingClientRect();
        const index = s?.puzzle.tray.length ?? 0;
        game.pick(n);
        if (
          char &&
          from &&
          s?.puzzle.slots[n] === null &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          const target = app
            .querySelector("#tray")!
            .children[
              Math.min(index, app.querySelector("#tray")!.children.length - 1)
            ].getBoundingClientRect();
          const tile = document.createElement("span");
          tile.className = "flying-char";
          tile.setAttribute("aria-hidden", "true");
          tile.textContent = char;
          tile.style.left = `${from.x + from.width / 2}px`;
          tile.style.top = `${from.y + from.height / 2}px`;
          app.appendChild(tile);
          const animation = tile.animate(
            [
              { transform: "translate(-50%, -50%)" },
              {
                transform: `translate(calc(-50% + ${target.x + target.width / 2 - from.x - from.width / 2}px), calc(-50% + ${target.y + target.height / 2 - from.y - from.height / 2}px))`,
              },
            ],
            { duration: rules.tileFlySeconds * 1000, easing: "ease-out" },
          );
          animation.onfinish = () => tile.remove();
        }
        break;
      }
      case "return":
        game.giveBack(n);
        break;
      case "clear":
        game.giveBack();
        break;
      case "hand":
        game.selectHand(n);
        break;
      case "slot":
        game.slot(n);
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

  app.addEventListener("click", (e) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-action]",
    );
    if (!target || target.disabled) return;
    action(target.dataset.action!);
  });
  app.addEventListener("pointerdown", (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-card]",
    );
    if (!target || !game.playable) return;
    const [source, id] = target.dataset.card!.split(":");
    drag = {
      source: source as "hand" | "field",
      id: Number(id),
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      name: target.querySelector("strong")!.textContent!,
    };
    target.setPointerCapture(e.pointerId);
  });
  app.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (
      !drag.moved &&
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 7
    )
      return;
    if (!drag.moved) {
      drag.moved = true;
      game.selection =
        drag.source === "hand"
          ? { source: "hand", uid: drag.id }
          : { source: "field", slot: drag.id };
      game.notify();
    }
    const ghost = app.querySelector<HTMLElement>("#drag-ghost")!;
    ghost.textContent = drag.name;
    ghost.style.cssText = `display:grid;left:${e.clientX}px;top:${e.clientY}px`;
  });
  const endDrag = (e: PointerEvent): void => {
    if (!drag) return;
    if (drag.moved) {
      suppressClick = true;
      const target = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>(".field-slot");
      if (target) game.slot(Number(target.dataset.action!.split(":")[1]));
      else {
        game.selection = null;
        game.notify();
      }
      window.setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
    drag = null;
    app.querySelector<HTMLElement>("#drag-ghost")!.style.display = "none";
  };
  app.addEventListener("pointerup", endDrag);
  app.addEventListener("pointercancel", () => {
    drag = null;
    game.selection = null;
    app.querySelector<HTMLElement>("#drag-ghost")!.style.display = "none";
    game.notify();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (game.modal === "ad") game.completeMockAd(false);
      else if (game.modal && game.modal !== "result") game.closeModal();
      else if (game.scene === "battle") game.open("pause");
    }
    if (e.key === "Tab" && app.querySelector(".modal")) {
      const nodes = [
        ...app.querySelectorAll<HTMLElement>(
          ".modal button:not(:disabled), .modal summary",
        ),
      ];
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          !nodes.includes(document.activeElement as HTMLElement))
      ) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  });
  let hiddenTimer = 0;
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(hiddenTimer);
    if (document.hidden) {
      // 浏览器重新布局可能同帧隐藏再显示；仅持续隐藏才进入后台暂停。
      hiddenTimer = window.setTimeout(() => {
        if (document.hidden) {
          game.suspend();
          audio.suspend();
        }
      }, rules.visibilityGraceSeconds * 1000);
    } else game.resume();
  });
  let previous = performance.now();
  let clockValue = "";
  function frame(now: number): void {
    game.tick((now - previous) / 1000);
    previous = now;
    field?.draw(now / 1000);
    if (game.session) {
      const value = `${pad(Math.floor(game.session.battleTime / 60))}:${pad(Math.floor(game.session.battleTime % 60))}`;
      if (value !== clockValue) {
        clockValue = value;
        const node = app.querySelector("#clock");
        if (node) node.textContent = value;
      }
    }
    requestAnimationFrame(frame);
  }
  render();
  requestAnimationFrame(frame);
  window.setInterval(() => {
    if (game.scene === "home") {
      save.recover();
      game.notify();
    }
  }, 1000 * 30);
}

boot().catch((error) => {
  console.error(error);
  app.innerHTML = `<div class="boot"><span class="seal">合<br>战</span><h2>战卷暂未展开</h2><p>${escapeHtml(String(error))}</p><button onclick="location.reload()" class="primary">重新加载</button></div>`;
});
