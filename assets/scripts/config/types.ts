/**
 * 全局数据契约 —— 与《成语塔防_需求文档_v1.0.md》§5 对应。
 * 所有数值必须来自配置 JSON（需求 §0.2 / A10），本文件只定义类型。
 */

export type Difficulty = 1 | 2 | 3;
export type AttackType = 'charge' | 'spell';
export type ProjectileType = 'melee' | 'spell';
export type Star = 2 | 3 | 4 | 5;
export type StarKey = '5' | '4' | '3' | '2';
export type MonsterKind = 'normal' | 'elite' | 'boss';

export interface IdiomDef {
  id: string;
  /** 成语原文，全库唯一（需求 §5.1） */
  word: string;
  /** 难度①=小学课本常见 ②=初中或需典故 ③=生僻/长短语（需求 §5.1） */
  difficulty: Difficulty;
  /** 召唤的武将，必须存在于 generals.json（构建脚本做外键校验） */
  generalId: string;
  /** word 的逐字拆解，3–6 字（需求 §5.1） */
  chars: string[];
  pinyin: string;
  meaning: string;
  /** 出处；正史与演义必须如实区分（需求 §15.4.3） */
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
  /** 缺省 fixed；全库仅关羽 dynamic（需求 §5.2） */
  starMode?: 'fixed' | 'dynamic';
  /** 仅 dynamic 单位；须从 fromLevel=1 起、单调不减、覆盖到 5★ */
  starCurve?: StarCurveSeg[];
  /** 仅 dynamic 单位；须覆盖 2–5 全部四档；运行时不读 baseAtk（需求 §5.2） */
  baseAtkByStar?: Record<StarKey, number>;
  /** 仅 dynamic 单位；射程随星级（详细设计 AD5） */
  rangeByStar?: Record<StarKey, number>;
  camp: string;
  attackType: AttackType;
  /** 解锁关卡 1–25，全库唯一但不连续（需求 §5.2） */
  unlockLevel: number;
  baseAtk: number;
  baseCritRate: number;
  baseAtkSpeed: number;
  range: number;
  /** charge→melee，spell→spell，一一对应（需求 §5.2） */
  projectileType: ProjectileType;
  desc: string;
}

/** 需求 §5.3 + 构建期烘焙字段 */
export interface LevelDef {
  level: number;
  /** 本关通关解锁的武将 id；空窗关为 null（需求 §5.3） */
  unlockGeneral: string | null;
  waves: number;
  monsterTotal: number;
  baseHp: number;
  slots: number;
  mapTemplate: string;
  pathScale: number;
  mirror: boolean;
  /** 300 × 1.057^(n-1) 四舍五入，构建期烘焙（需求 §4.1） */
  baseHpPerMonster: number;
  /** 43→78 线性内插，构建期烘焙（需求 §4.1） */
  monsterSpeed: number;
  /** 本关目标成语集合（掉落字池来源，需求 §4.2 / §6.2） */
  idiomPool: string[];
  targetIdiomCount: number;
  /** 开局固定 10 字，构建期烘焙、运行时零随机（需求 §4.2.1 / Q11） */
  openingChars: string[];
  /** 开局字保证可拼出的成语（需求 §5.3） */
  openingIdioms: string[];
  /** 换字可用成语，不限难度，仅 unlockLevel ≤ n（需求 §5.3 / §6.2.5.6） */
  rerollPool: string[];
  /** 字 → 出现次数，由所选成语构造（需求 §6.2.5） */
  charPoolWeights: Record<string, number>;
  /** 本关已解锁的最高星级；关羽星级恒等于它（需求 §6.2.5.7） */
  starMax: Star;
  reward: { staminaRefund: number };
}

export interface BalanceDef {
  baseHp: number;
  stamina: { max: number; init: number; recoverSeconds: number; costPerLevel: number };
  /** 星级 → lv1 攻击力（需求 §4.4：100/80/60/40） */
  starAtk: Record<StarKey, number>;
  /** 星级 → lv1 暴击率（需求 §4.4：6%/5%/5%/4%） */
  starCrit: Record<StarKey, number>;
  /** 星级 → lv1 攻速（需求 §4.4：1.10/1.15/1.20/1.22） */
  starAtkSpeed: Record<StarKey, number>;
  /** 星级 → lv1 射程·冲锋型（需求 §4.4：280/270/265/260） */
  starRangeCharge: Record<StarKey, number>;
  /** 星级 → lv1 射程·法术型（需求 §4.4：320/310/305/300） */
  starRangeSpell: Record<StarKey, number>;
  /** 暴击伤害倍率，固定 150%（需求 §4.4） */
  critDamage: number;
  /** 怪物类型倍率（需求 §4.1 表格；bossHpMul 实测校准 15→10：×15 下 Boss 驻留规则必败，见 verification-report） */
  monster: {
    eliteHpMul: number;
    bossHpMul: number;
    eliteSpeedMul: number;
    bossSpeedMul: number;
  };
  levelUp: {
    maxLevel: number;
    lv1to2: { atkMul: number; critAdd: number; speedMul: number };
    lv2to3: { atkMul: number; critAdd: number; speedMul: number };
    critCap: number;
  };
  /** 波次节奏；clearGapSec=4 来自需求 §4.1，其余需求未定 → 可配置默认 + TBD */
  waves: {
    /** 上一波清空后到下一波刷新的间隔（需求 §4.1：4 秒） */
    clearGapSec: number;
    /** 按时间轴强制刷新：波开始后最多等这么久（TBD: 需求未定） */
    forceGapSec: number;
    /** 同一波内怪物出生间隔（TBD: 需求未定） */
    spawnIntervalSec: number;
  };
  /** Boss 到达终点后驻留攻击基地的间隔（需求 §4.6：每 2 秒扣 1 点） */
  boss: { campAttackIntervalSec: number };
  /** 准备阶段倒计时（需求 §3.2：3 秒） */
  prep: { countdownSec: number };
  /** 开局字数量（需求 §4.2.1：10） */
  openingChars: number;
  /** 开局成语数区间 [min, max]（需求 §4.2.1：1–2） */
  openingIdiomCount: [number, number];
  drop: {
    normalRate: number;
    eliteCount: number;
    bossCount: number;
    slotCapacity: number;
    guidedBias: number;
    /**
     * 引导掉落的最大缺失字数。原文"差 1–2 字"按 4 字成语口径写成；
     * 5–6 字长短语开局后差 3 字，扩展到 ≤3 才能进入引导区间（详细设计裁决 #16）。
     */
    guidedMaxMissing: number;
    starWeight: { starMax: number; starMaxMinus1: number; lower: number };
  };
  /** 拼词减速 timeScale（需求 §3.3：0.4；配 1.0 关闭） */
  puzzleSlowMotion: number;
  handLimit: number;
  ad: {
    generalUpgradePerLevel: number;
    rerollPerLevel: number;
    revivePerLevel: number;
    reviveBaseHp: number;
  };
}

export interface Vec {
  x: number;
  y: number;
}

export interface MapTemplate {
  id: string;
  name: string;
  /** 折线点数组，基准长度约 2400px，设计分辨率坐标（需求 §4.1.1） */
  points: Vec[];
  /** 上阵位坐标超集（≥9 个，运行时按 levels[n].slots 取前 N，详细设计 §5.2） */
  slots: Vec[];
  /** 装饰物锚点（V1.0 可为空数组） */
  deco: { pos: Vec; type: string }[];
}

/** 战场区域（需求 §7：战场区 48%，设计分辨率 750×1334） */
export interface FieldRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
