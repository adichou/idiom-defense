/**
 * 全局数据契约 —— 与《成语塔防_需求文档_v2.0.md》§5 对应（V2.2 修订同步）。
 * 所有数值必须来自配置 JSON（需求 §0.2 / A10），本文件只定义类型。
 */

export type Difficulty = 1 | 2 | 3;
export type AttackType = 'charge' | 'spell';
export type ProjectileType = 'melee' | 'spell';
export type Star = 2 | 3 | 4 | 5;
export type StarKey = '5' | '4' | '3' | '2';
export type MonsterKind = 'normal' | 'elite' | 'boss';
export type BossSkillId = 'none' | 'steal' | 'hex' | 'summon' | 'shield';

export interface IdiomDef {
  id: string;
  /** 成语原文，全库唯一（沿用 V1.0 §5.1） */
  word: string;
  /** 难度①=小学课本常见 ②=初中或需典故 ③=生僻/长短语；难度③直接召唤 lv2 */
  difficulty: Difficulty;
  /** 召唤的武将，必须存在于 generals.json（构建脚本做外键校验） */
  generalId: string;
  /** word 的逐字拆解，3–6 字 */
  chars: string[];
  pinyin: string;
  meaning: string;
  source: string;
}

export interface StarCurveSeg {
  fromLevel: number;
  star: Star;
}

export interface GeneralDef {
  id: string;
  name: string;
  star: Star;
  /** 缺省 fixed；全库仅关羽 dynamic（沿用 V1.0 §5.2） */
  starMode?: 'fixed' | 'dynamic';
  /** 仅 dynamic 单位；须从 fromLevel=1 起、单调不减、覆盖到 5★ */
  starCurve?: StarCurveSeg[];
  /** 仅 dynamic 单位；须覆盖 2–5 全部四档；运行时不读 baseAtk */
  baseAtkByStar?: Record<StarKey, number>;
  /** 仅 dynamic 单位；射程随星级 */
  rangeByStar?: Record<StarKey, number>;
  camp: string;
  attackType: AttackType;
  /** 解锁关卡 1–25，全库唯一但不连续 */
  unlockLevel: number;
  baseAtk: number;
  baseCritRate: number;
  baseAtkSpeed: number;
  range: number;
  /** charge→melee，spell→spell，一一对应 */
  projectileType: ProjectileType;
  desc: string;
}

/** S 形路径模板（V2.0 §4.2.1：单套固定路径，坐标为战场区局部 y-up 坐标） */
export interface PathTemplate {
  id: string;
  name: string;
  /** 折线点；相邻段必须正交（横竖交替） */
  points: Vec[];
  /** 90° 转角圆角半径（V2.0 §4.2.1：R=90） */
  cornerRadius: number;
  /** 战场区局部 y 带（作者坐标系，路径与格位合法区间的上下界） */
  band: { minY: number; maxY: number };
}

/** 候选格位锚点（V2.0 §4.2.2，由 tools/buildAnchors.ts 求解烘焙） */
export interface GridAnchorDef {
  id: string;
  x: number;
  y: number;
  /** 射程圆（range=280）与路径相交的行程百分比 [min, max] */
  rangeCover: [number, number];
}

/** 关卡格位（构建期分层抽样烘焙，V2.0 §4.2.2 / §5.1） */
export interface GridSlotDef {
  anchorId: string;
  x: number;
  y: number;
  rangeCover: [number, number];
}

export interface BossDef {
  id: string;
  /** 对应关卡 1–30，全库唯一且连续 */
  level: number;
  name: string;
  dynasty: string;
  /** 档次 1–5，严格每档 6 人 */
  tier: 1 | 2 | 3 | 4 | 5;
  /** 与 Boss 强绑定的成语（不进 idioms.json，只用于图鉴与登场字幕） */
  idiom: string;
  idiomMeaning: string;
  /** 一句史实描述：只陈述行为，不做人身攻击（需求 §5.2 字段约束） */
  fact: string;
  /** 一档 ["none"]；二档 ["steal"]；三档 ["hex"]；四档 ["summon"]；五档 ["shield", 前述之一] */
  skills: BossSkillId[];
  /** Boss 血量倍率：一档 18.0，每档 +1.0（五档 22.0），配合 bossHp 公式 */
  hpMul: number;
  speedMul: number;
  /** 到达终点后每秒扣基地生命（0.5 = 每 2 秒 1 点） */
  baseHpPerSec: number;
  art: string;
}

/** 需求 §5.1（V2.0）+ 构建期烘焙字段 */
export interface LevelDef {
  level: number;
  bossId: string;
  /** 恒为 20（V2.0 §4.1） */
  waves: number;
  perWave: number;
  monsterTotal: number;
  /** 基地生命 8（V2.0 §4.1） */
  baseHp: number;
  /** 格位数 6–10：slots(n) = 6 + floor((n−1)/6) */
  slots: number;
  /** V2.0 恒为 "S_MAIN" */
  pathId: string;
  /** 由路径几何精确计算烘焙（V2.0 §4.2.1） */
  pathLength: number;
  /** 构建期分层抽样结果，长度 === slots */
  gridSlots: GridSlotDef[];
  /** n × 7919（V2.0 §4.2.2，保证同关布局可复现） */
  gridSeed: number;
  /** 本关通关解锁的武将 id；空窗关为 null（沿用 V1.0 供 UI 展示） */
  unlockGeneral: string | null;
  /** round(300 × 1.045^(n−1)) 烘焙（V2.0 §4.1） */
  baseHpPerMonster: number;
  /** round(43 + 35×(n−1)/29) 烘焙（V2.0 §4.1） */
  monsterSpeed: number;
  /** 上一波清空后到下一波刷新的间隔（V2.0 §4.1：2.5 秒） */
  waveInterval: number;
  /** 波内出怪间隔 0.9 − 0.02×(n−1)，下限 0.3（V2.0 §4.1） */
  spawnInterval: number;
  /** round(300×1.045^(n−1) × hpMul(tier) × 1.03^(n−1)) 烘焙（V2.0 §4.7.4） */
  bossHp: number;
  /** 开局 10 字（保底 2 个成语的全部字，V2.0 §4.3.2） */
  openingChars: string[];
  openingIdioms: string[];
  /** 5 次波次发字，各 10 字（第 4/8/12/16/20 波清空后） */
  refillChars: string[][];
  refillIdioms: string[][];
  /** 换字可用成语（不限难度，仅 unlockLevel ≤ n；运行时换字抽取池） */
  rerollPool: string[];
  /** 字 → 出现次数（精英掉字与发字填充的加权池，构建期烘焙） */
  charPoolWeights: Record<string, number>;
  /** 本关已解锁的最高星级；关羽星级恒等于它（沿用 V1.0） */
  starMax: Star;
  /** 三星用时目标（★★★ = 用时 ≤ targetSec × stars.timeRatio，V2.0 §14.3） */
  targetSec: number;
  reward: { staminaRefund: number };
}

export interface BalanceDef {
  /** 基地生命 8（V2.0 §4.1） */
  baseHp: number;
  /**
   * 怪物血量曲线系数（V2.0 §4.1 公式 round(baseHp × growth^(n−1)) 的两个系数；
   * 文档自评数值可信度 5/10，允许按 §6.4 校准系数、不改公式结构——见 tools/verification-report.md）。
   */
  monsterCurve: { baseHp: number; growth: number; bossGrowth: number };
  stamina: { max: number; init: number; recoverSeconds: number; costPerLevel: number };
  starAtk: Record<StarKey, number>;
  starCrit: Record<StarKey, number>;
  starAtkSpeed: Record<StarKey, number>;
  starRangeCharge: Record<StarKey, number>;
  starRangeSpell: Record<StarKey, number>;
  critDamage: number;
  /** 怪物类型倍率（V2.0 §4.1：精英 ×3 / ×0.85，Boss ×0.6；Boss 血量走 levels.bossHp 烘焙值） */
  monster: {
    eliteHpMul: number;
    eliteSpeedMul: number;
    bossSpeedMul: number;
  };
  levelUp: {
    maxLevel: number;
    lv1to2: { atkMul: number; critAdd: number; speedMul: number };
    lv2to3: { atkMul: number; critAdd: number; speedMul: number };
    critCap: number;
  };
  /** 20 波节奏（V2.0 §4.1 + §14.7 呼吸设计） */
  waves: {
    count: number;
    clearGapSec: number;
    /** 按时间轴强制刷新：波开始后最多等这么久（TBD: 需求未定） */
    forceGapSec: number;
    spawnIntervalBaseSec: number;
    spawnIntervalPerLevel: number;
    spawnIntervalMinSec: number;
    /** 第 20 波出怪间隔缩短 30%（§14.7） */
    finalWaveSpawnMul: number;
    /** 发字点前 2 波出怪频率降低 15% → 间隔 ×1.15（§14.7） */
    preRefillSpawnMul: number;
  };
  /** 每 4 波发字（V2.0 §4.3） */
  refill: { everyNWaves: number; charCount: number; pauseSec: number };
  /** 准备阶段倒计时（V2.0 §3.1：3 秒） */
  prep: { countdownSec: number };
  drop: {
    /** V2.0 取消普通怪掉字：恒 0，切勿误开（需求 §5.3 注） */
    normalRate: number;
    eliteCount: number;
    slotCapacity: number;
    guidedBias: number;
    /** 溢出保护：随机丢弃上一批的字数（V2.2 §4.3.3.1） */
    overflowDropPrev: number;
    /** 引导掉落的最大缺失字数（沿用 V1.0 裁决 #16） */
    guidedMaxMissing: number;
    starWeight: { starMax: number; starMaxMinus1: number; lower: number };
  };
  /** 拼词减速 timeScale（V2.0 §3.3：0.4；配 1.0 关闭） */
  puzzleSlowMotion: number;
  handLimit: number;
  /** 成语连击（V2.0 §14.1：连续 3 次命中 → 下一次召唤直接 lv2） */
  combo: { streakToReward: number; rewardLevel: number };
  boss: {
    /** 登场过场秒数。需求 §4.7.1 写 10 秒、UI 规格 §6.7 写 2000ms；取 UI 规格默认 2s 可调（UI 可点击跳过） */
    entranceSec: number;
    /** 到达终点后驻留攻击基地的间隔（§4.6：每 2 秒扣 1 点） */
    campAttackIntervalSec: number;
    /** 技能前摇（§4.7.3：0.5 秒） */
    windupSec: number;
    /** 同一 Boss 多技能错开的最小间隔（§4.7.3：≥2 秒） */
    skillGapSec: number;
    steal: { count: number; intervalSec: number };
    hex: { durationSec: number; intervalSec: number };
    summon: { count: number; intervalSec: number };
    shield: { reduce: number; durationSec: number; cdSec: number };
  };
  /** 三星条件（V2.0 §14.3：★ 通关｜★★ 剩余生命｜★★★ 用时） */
  stars: { hpForTwoStars: number; timeRatio: number };
  ad: {
    generalUpgradePerLevel: number;
    rerollPerLevel: number;
    revivePerLevel: number;
    /** 复活恢复至 4 点（V2.0 §4.6） */
    reviveBaseHp: number;
  };
}

export interface Vec {
  x: number;
  y: number;
}

/** 战场区域（战场区局部 y-up 坐标带，V2.0 §4.2.1） */
export interface FieldRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
