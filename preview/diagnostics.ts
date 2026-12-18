/**
 * 内核契约诊断页（仅测试构建，BUG-20261217-002 SPEC-4）。
 *
 * 与游戏同源：直接 import 生产内核（validateConfigs / Rng / GameSession / BattleCore /
 * PathTrack / ConfigService），在浏览器里按「选择场景 → 填写 JSON 参数 → 点击运行 →
 * 展示真实结果或诊断错误」交互。页面只读配置、真实执行内核，不预置任何结果、
 * 不写游戏状态。正式构建不打包本入口（vite.config.ts 按 mode 门控，SPEC-5）。
 */
import type { ConfigRaw } from "../assets/scripts/config/ConfigService";
import { i_ConfigService } from "../assets/scripts/config/ConfigService";
import { i_validateConfigs } from "../assets/scripts/config/validation";
import type { LevelDef } from "../assets/scripts/config/types";
import { i_Rng } from "../assets/scripts/core/rng";
import { i_BattleCore } from "../assets/scripts/battle/BattleCore";
import type { BattleEvent } from "../assets/scripts/battle/BattleCore";
import type { GeneralStats } from "../assets/scripts/battle/BattleCore";
import { i_GameSession } from "../assets/scripts/battle/GameSession";
import { i_PathTrack } from "../assets/scripts/battle/pathTrack";
import { i_TOKENS } from "../assets/scripts/ui/Tokens";

/** 诊断错误：结果面板标记 data-diag-status="error" 并展示说明，不产生成功结果 */
class DiagFailure extends Error {}

const scenarioSelect = document.querySelector<HTMLSelectElement>("[data-diag-scenario]")!;
const inputArea = document.querySelector<HTMLTextAreaElement>("[data-diag-input]")!;
const runButton = document.querySelector<HTMLButtonElement>("[data-diag-run]")!;
const resultPanel = document.querySelector<HTMLElement>("[data-diag-result]")!;
const hintArea = document.querySelector<HTMLElement>("[data-diag-hint]")!;

/** 各场景示例参数（切换场景时预填；与登记用例 SC-2 的三组输入一致） */
const SAMPLES: Record<string, { input: string; hint: string }> = {
  "config-validate": {
    input: '{"level":5,"perWave":3}',
    hint: "输入 JSON 为配置补丁：level 指定关卡号（其余字段浅覆盖该关）；顶层键（如 units/bosses/levels）浅覆盖对应配置段；空对象 {} 即对烘焙数据做全量校验。输出生产 validateConfigs 的完整报告。",
  },
  "rng-sample": {
    input: '{"items":["a","b"],"weights":[0,1],"samples":10000}',
    hint: "三种输入形态：{items,weights,samples} 输出各项计数；{seed,samples} 输出 next() 值域统计；{seedA,seedB,samples} 输出两条种子流的采样序列并比对是否一致。",
  },
  "slot-contract": {
    input: '{"slot":99}',
    hint: "四种输入形态：{slot} 经第 1 关真实会话调用 battle.addGeneral 并回报是否接受；{track:true} 输出第 1 关生产 PathTrack 的长度/采样/格位；{siege:true} 在浏览器内驱动生产 BattleCore 的 Boss 驻留攻城链路；{hand:true} 经生产 MergeCore 验证手牌 8 张上限（第 9 张被拒）。",
  },
};

/** 诊断用通用武将属性（仅用于触发内核的接受/拒绝与攻城链路，不进正式对局） */
function f_diagGeneral(overrides: Partial<GeneralStats>): GeneralStats {
  return {
    generalId: "DIAG",
    name: "诊断",
    level: 1,
    atk: 40,
    critRate: 0,
    atkSpeed: 1.22,
    range: 260,
    projectileType: "melee",
    ...overrides,
  };
}

function f_isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 把输入文本解析为 JSON 对象，非法 JSON 走诊断错误路径 */
function f_parseParams(text: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new DiagFailure(`参数不是合法 JSON（${error instanceof Error ? error.message : String(error)}）。请修正后重试。`);
  }
  if (!f_isPlainObject(parsed)) throw new DiagFailure('参数应为 JSON 对象（{"key":value} 形态）。');
  return parsed;
}

function f_uint(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new DiagFailure(`${label} 应为非负整数，实际 ${String(value)}`);
  }
  return value >>> 0;
}

function f_posInt(value: unknown, label: string, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > max) {
    throw new DiagFailure(`${label} 应为 1～${max} 的整数，实际 ${String(value)}`);
  }
  return value;
}

// ── 场景一：配置契约校验（生产 validateConfigs）──

const PATCHABLE_SECTIONS = ["idioms", "generals", "balance", "levels", "mapTemplates", "bosses", "gridAnchors", "units"] as const;

function f_runConfigValidate(raw: ConfigRaw, params: Record<string, unknown>): { errors: string[]; warnings: string[] } {
  const candidate: ConfigRaw = structuredClone(raw);
  const { level: levelNo, ...patch } = params;
  const entries = Object.entries(patch);
  if (levelNo !== undefined) {
    // 关卡补丁：level 指定关卡号，其余字段浅覆盖该关（如 {"level":5,"perWave":3}）
    if (typeof levelNo !== "number" || !Number.isInteger(levelNo) || levelNo < 1) {
      throw new DiagFailure(`level 应为正整数关卡号，实际 ${String(levelNo)}`);
    }
    const target = candidate.levels.find((l) => l.level === levelNo);
    if (!target) throw new DiagFailure(`找不到第 ${levelNo} 关（levels 共 ${candidate.levels.length} 关）`);
    for (const [key, value] of entries) {
      (target as unknown as Record<string, unknown>)[key] = value;
    }
  } else {
    // 配置段补丁：顶层键浅覆盖对应配置段（如 {"units":{…}}）；空对象 {} 即全量校验
    for (const [key, value] of entries) {
      if (!(PATCHABLE_SECTIONS as readonly string[]).includes(key)) {
        throw new DiagFailure(`未知配置段「${key}」，可补丁段：${PATCHABLE_SECTIONS.join("、")}`);
      }
      (candidate as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return i_validateConfigs(candidate);
}

// ── 场景二：RNG 抽样统计（生产 Rng）──

function f_runRngSample(params: Record<string, unknown>): unknown {
  if (params.items !== undefined) {
    const items = params.items;
    const weights = params.weights;
    if (!Array.isArray(items) || items.length === 0) throw new DiagFailure("items 应为非空数组");
    if (!Array.isArray(weights) || weights.length !== items.length) {
      throw new DiagFailure("weights 应与 items 等长");
    }
    if (weights.some((w) => typeof w !== "number" || !(w >= 0))) {
      throw new DiagFailure("weights 应为非负数数组");
    }
    if (weights.reduce((sum, w) => sum + (w as number), 0) <= 0) {
      throw new DiagFailure("weights 总和必须为正（至少一项权重非零）");
    }
    const samples = f_posInt(params.samples, "samples", 2_000_000);
    const seed = params.seed === undefined ? 20_260_919 : f_uint(params.seed, "seed");
    const rng = new i_Rng(seed);
    const counts = new Map<string, number>();
    for (let i = 0; i < samples; i++) {
      const picked = String(rng.pickWeighted(items as unknown[], weights as number[]));
      counts.set(picked, (counts.get(picked) ?? 0) + 1);
    }
    return Object.fromEntries(items.map((item) => [String(item), counts.get(String(item)) ?? 0]));
  }
  if (params.seedA !== undefined || params.seedB !== undefined) {
    const seedA = f_uint(params.seedA, "seedA");
    const seedB = f_uint(params.seedB, "seedB");
    const samples = f_posInt(params.samples, "samples", 100_000);
    const draw = (seed: number): number[] => {
      const rng = new i_Rng(seed);
      return Array.from({ length: samples }, () => rng.next());
    };
    const a = draw(seedA);
    const b = draw(seedB);
    return { samples, identical: a.every((value, i) => value === b[i]), a, b };
  }
  if (params.seed !== undefined) {
    const seed = f_uint(params.seed, "seed");
    const samples = f_posInt(params.samples, "samples", 1_000_000);
    const rng = new i_Rng(seed);
    let min = 1;
    let max = 0;
    for (let i = 0; i < samples; i++) {
      const value = rng.next();
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { samples, min, max, inUnitInterval: min >= 0 && max < 1 };
  }
  throw new DiagFailure("无法识别的 rng-sample 参数：支持 {items,weights,samples}、{seed,samples} 或 {seedA,seedB,samples}");
}

// ── 场景三：内核契约（生产 GameSession / PathTrack / BattleCore）──

function f_buildTrack(config: i_ConfigService, level: LevelDef): i_PathTrack {
  return new i_PathTrack(config.template(level.pathId), level.gridSlots.map((s) => ({ x: s.x, y: s.y })));
}

function f_runSlotContract(config: i_ConfigService, params: Record<string, unknown>): unknown {
  if (params.slot !== undefined) {
    if (typeof params.slot !== "number" || !Number.isInteger(params.slot)) {
      throw new DiagFailure("slot 应为整数格位号");
    }
    // 第 1 关真实会话：越界槽位由生产内核拒绝（对照 kernel addGeneral 契约）
    const session = new i_GameSession(config, 1, 20_260_919);
    const accepted = session.battle.addGeneral(Math.trunc(params.slot), f_diagGeneral({}));
    return { slot: params.slot, accepted };
  }
  if (params.track) {
    const level = config.level(1);
    const track = f_buildTrack(config, level);
    const start = track.posAt(0);
    const mid = track.posAt(track.totalLength / 2);
    const exit = track.posAt(track.totalLength);
    return {
      slots: track.slots.length,
      totalLength: track.totalLength,
      points: track.points.length,
      start: { x: start.x, y: start.y },
      mid: { x: mid.x, y: mid.y },
      exit: { x: exit.x, y: exit.y },
    };
  }
  if (params.siege) {
    // Boss 驻留攻城链路：无法从正常页面操作触达（Boss 需在无防守下走到终点），
    // 与迁移前内核用例同口径构造：单怪波、弱武将清波、Boss 血量不可击破 → 必驻留
    const base = config.level(1);
    const level: LevelDef = { ...base, perWave: 1, baseHpPerMonster: 1, bossHp: 10_000_000 };
    const events: BattleEvent[] = [];
    const battle = new i_BattleCore({
      level,
      balance: config.balance,
      boss: config.bossOfLevel(1),
      track: f_buildTrack(config, level),
      rng: new i_Rng(7),
      unitForWave: (wave1) => config.unitPlanOf(wave1),
      onEvent: (e) => events.push(e),
    });
    battle.start();
    battle.skipPrep();
    battle.addGeneral(0, f_diagGeneral({ atk: 1, atkSpeed: 5, range: 9999 }));
    let campAt: number | null = null;
    const drains: number[] = [];
    for (let t = 0; t < 1200 && battle.state !== "lose"; t += 0.1) {
      const before = events.length;
      if (battle.state === "issue") battle.continueIssue();
      if (battle.state === "bossIntro") battle.skipBossIntro();
      battle.step(0.1);
      const fresh = events.slice(before);
      if (campAt === null && fresh.some((e) => e.type === "bossCamp")) campAt = t;
      if (campAt !== null && fresh.some((e) => e.type === "baseHpChanged")) {
        drains.push(Math.round((t - campAt) * 10) / 10);
      }
    }
    // 复活契约（迁移对照 battlecore·复活）：战败后复活恢复 5 点、清空小怪只留 Boss、
    // Boss 血量保留、仅一次（第二次复活被拒）。
    const baseHpAtLose = battle.baseHp;
    const stateAtLose = battle.state;
    const bossBefore = battle.monstersView().find((m) => m.kind === 'boss');
    const revived = battle.revive();
    const after = battle.monstersView();
    const bossAfter = after.find((m) => m.kind === 'boss');
    return {
      siegeIntervalSec: battle.siegeIntervalSec,
      campAt,
      drains,
      drainCount: drains.length,
      baseHpEnd: baseHpAtLose,
      state: stateAtLose,
      revivedBaseHp: revived ? battle.baseHp : null,
      monstersAfterRevive: after.map((m) => ({ kind: m.kind, hp: m.hp, maxHp: m.maxHp })),
      bossHpPreserved: bossBefore !== undefined && bossAfter !== undefined && bossBefore.hp === bossAfter.hp && bossAfter.hp > 0,
      secondRevive: battle.revive(),
    };
  }
  if (params.hand) {
    // 手牌上限契约（迁移对照 mergecore·testHandLimitEightCards）：页面无法自然触达——
    // 单局可拼成语经内核 dup 去重（「此计已用」）、第 1 关词库仅 7 词且开局布阵消耗，
    // 手牌自然峰值低于上限。与迁移前内核用例同口径构造：连续 gainCard 填满手牌，
    // 第 9 张被 hasRoom=false 拒绝（返回 null）。
    const session = new i_GameSession(config, 1, 20_260_919);
    const generalId = config.idioms.find((i) => i.generalId !== "")?.generalId ?? "G_GUANYU";
    const gains: number[] = [];
    for (let i = 0; i < 8; i++) {
      const card = session.merge.gainCard(generalId, 1);
      if (!card) throw new DiagFailure(`第 ${i + 1} 次 gainCard 不应被拒（手牌应未满）`);
      gains.push(session.merge.hand.length);
    }
    const ninth = session.merge.gainCard(generalId, 1);
    return { gains, handSize: session.merge.hand.length, ninthAccepted: ninth !== null };
  }
  throw new DiagFailure("无法识别的 slot-contract 参数：支持 {slot}、{track:true}、{siege:true} 或 {hand:true}");
}

// ── 页面装配 ─—

function f_injectTokenVars(): void {
  const root = document.documentElement.style;
  const kebab = (key: string): string => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  for (const [group, value] of Object.entries(i_TOKENS.color)) {
    if (Array.isArray(value)) continue;
    for (const [key, hex] of Object.entries(value)) {
      root.setProperty(`--c-${group}-${kebab(key)}`, hex);
    }
  }
  root.setProperty("--font", i_TOKENS.font.family);
  root.setProperty("--shadow-panel", i_TOKENS.shadow.panel);
}

function f_showResult(output: string, isError: boolean): void {
  resultPanel.textContent = output;
  if (isError) resultPanel.setAttribute("data-diag-status", "error");
  else resultPanel.removeAttribute("data-diag-status");
}

function f_loadSample(): void {
  const sample = SAMPLES[scenarioSelect.value];
  inputArea.value = sample.input;
  hintArea.textContent = sample.hint;
}

async function f_boot(): Promise<void> {
  f_injectTokenVars();
  const names = ["idioms", "generals", "balance", "levels", "map-templates", "bosses", "gridAnchors", "units"];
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
  const config = new i_ConfigService(raw);

  scenarioSelect.addEventListener("change", f_loadSample);
  f_loadSample();

  runButton.addEventListener("click", () => {
    try {
      const params = f_parseParams(inputArea.value);
      let output: unknown;
      switch (scenarioSelect.value) {
        case "config-validate":
          output = f_runConfigValidate(raw, params);
          break;
        case "rng-sample":
          output = f_runRngSample(params);
          break;
        case "slot-contract":
          output = f_runSlotContract(config, params);
          break;
        default:
          throw new DiagFailure(`未知场景：${scenarioSelect.value}`);
      }
      f_showResult(JSON.stringify(output, null, 2), false);
    } catch (error) {
      const message = error instanceof DiagFailure ? error.message : `诊断执行异常：${error instanceof Error ? error.message : String(error)}`;
      f_showResult(`诊断错误：${message}`, true);
    }
  });
}

f_boot().catch((error) => {
  f_showResult(`诊断错误：页面装配失败（${error instanceof Error ? error.message : String(error)}）`, true);
});
