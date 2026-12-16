/**
 * 配置服务（纯 TS，零引擎依赖）—— 详细设计 AD3，V2.0 数据视图。
 * 运行时（Cocos 资源加载）与构建期工具（Node）共用同一份数据视图与派生逻辑。
 */
import type {
  BalanceDef,
  BossDef,
  GeneralDef,
  GridAnchorDef,
  IdiomDef,
  LevelDef,
  PathTemplate,
  Star,
  StarKey,
  UnitDef,
  UnitsDef,
  WavePlanGroup,
} from './types';

export interface ConfigRaw {
  idioms: IdiomDef[];
  generals: GeneralDef[];
  balance: BalanceDef;
  levels: LevelDef[];
  mapTemplates: PathTemplate[];
  bosses: BossDef[];
  gridAnchors: GridAnchorDef[];
  units: UnitsDef;
}

export interface ResolvedStats {
  generalId: string;
  name: string;
  level: number;
  star: Star;
  atk: number;
  critRate: number;
  atkSpeed: number;
  range: number;
  projectileType: 'melee' | 'spell';
}

export class i_ConfigService {
  readonly idioms: IdiomDef[];
  readonly generals: GeneralDef[];
  readonly balance: BalanceDef;
  readonly levels: LevelDef[];
  readonly mapTemplates: PathTemplate[];
  readonly bosses: BossDef[];
  readonly gridAnchors: GridAnchorDef[];
  readonly units: UnitsDef;

  private readonly idiomById = new Map<string, IdiomDef>();
  private readonly idiomByWord = new Map<string, IdiomDef>();
  /** 全词库所有词的全部真前缀（长度 ≥1），拼词三态判定用（详细设计 §3.3） */
  private readonly prefixSet = new Set<string>();
  private readonly generalById = new Map<string, GeneralDef>();
  private readonly levelByNo = new Map<number, LevelDef>();
  private readonly templateById = new Map<string, PathTemplate>();
  private readonly bossById = new Map<string, BossDef>();
  private readonly bossByLevel = new Map<number, BossDef>();
  private readonly unitById = new Map<string, UnitDef>();
  private readonly wavePlanByGroup = new Map<string, WavePlanGroup>();

  constructor(raw: ConfigRaw) {
    this.idioms = raw.idioms;
    this.generals = raw.generals;
    this.balance = raw.balance;
    this.levels = raw.levels;
    this.mapTemplates = raw.mapTemplates;
    this.bosses = raw.bosses;
    this.gridAnchors = raw.gridAnchors;
    this.units = raw.units;

    for (const g of raw.generals) this.generalById.set(g.id, g);
    for (const t of raw.mapTemplates) this.templateById.set(t.id, t);
    for (const l of raw.levels) this.levelByNo.set(l.level, l);
    for (const boss of raw.bosses) {
      this.bossById.set(boss.id, boss);
      this.bossByLevel.set(boss.level, boss);
    }
    for (const u of [...raw.units.smallUnits, ...raw.units.eliteUnits]) this.unitById.set(u.id, u);
    for (const g of raw.units.wavePlan) this.wavePlanByGroup.set(g.group, g);
    for (const i of raw.idioms) {
      this.idiomById.set(i.id, i);
      this.idiomByWord.set(i.word, i);
      // 真前缀：word 自身的所有前缀中长度 < word.length 的（等长前缀即整词）
      for (let len = 1; len < i.word.length; len++) {
        this.prefixSet.add(i.word.slice(0, len));
      }
    }
  }

  get idiomMap(): ReadonlyMap<string, IdiomDef> {
    return this.idiomByWord;
  }

  get prefixes(): ReadonlySet<string> {
    return this.prefixSet;
  }

  general(id: string): GeneralDef {
    const g = this.generalById.get(id);
    if (!g) throw new Error(`general not found: ${id}`);
    return g;
  }

  idiom(id: string): IdiomDef {
    const i = this.idiomById.get(id);
    if (!i) throw new Error(`idiom not found: ${id}`);
    return i;
  }

  level(n: number): LevelDef {
    const l = this.levelByNo.get(n);
    if (!l) throw new Error(`level not found: ${n}`);
    return l;
  }

  template(id: string): PathTemplate {
    const t = this.templateById.get(id);
    if (!t) throw new Error(`map template not found: ${id}`);
    return t;
  }

  boss(id: string): BossDef {
    const b = this.bossById.get(id);
    if (!b) throw new Error(`boss not found: ${id}`);
    return b;
  }

  bossOfLevel(n: number): BossDef {
    const b = this.bossByLevel.get(n);
    if (!b) throw new Error(`boss of level not found: ${n}`);
    return b;
  }

  unit(id: string): UnitDef {
    const u = this.unitById.get(id);
    if (!u) throw new Error(`unit not found: ${id}`);
    return u;
  }

  /** 波次编成查表（V2.4.2：wavePlan 白名单覆盖 1–20 波，每波唯一小兵 + 精英，C17） */
  unitPlanOf(wave1: number): { group: WavePlanGroup; small: UnitDef; elite: UnitDef } {
    const plan = this.units.wavePlan.find((g) => wave1 >= g.from && wave1 <= g.to);
    if (!plan) throw new Error(`unit plan not found for wave ${wave1}`);
    return { group: plan, small: this.unit(plan.smallId), elite: this.unit(plan.eliteId) };
  }

  /** 关羽动态星级查表（沿用 V1.0 §15.1.1：星级只在关卡开始时确定，本关内不变） */
  resolveStar(g: GeneralDef, levelNo: number): Star {
    if (g.starMode !== 'dynamic') return g.star;
    const curve = g.starCurve;
    if (!curve || curve.length === 0) throw new Error(`dynamic general ${g.id} missing starCurve`);
    let s = curve[0].star;
    for (const seg of curve) if (levelNo >= seg.fromLevel) s = seg.star;
    return s;
  }

  /** 星级 → lv1 基础属性（dynamic 单位按 baseAtkByStar 查表，不读 baseAtk） */
  resolveStats(g: GeneralDef, levelNo: number, atLevel = 1): ResolvedStats {
    const star = this.resolveStar(g, levelNo);
    const key = String(star) as StarKey;
    const atk = g.starMode === 'dynamic' ? g.baseAtkByStar![key] : g.baseAtk;
    // dynamic 单位的暴击/攻速同样随星级取表值（def 字段仅为其初始 2★ 形态值）
    const isDynamic = g.starMode === 'dynamic';
    const critRate = isDynamic ? this.balance.starCrit[key] : g.baseCritRate;
    const atkSpeed = isDynamic ? this.balance.starAtkSpeed[key] : g.baseAtkSpeed;
    const range = isDynamic ? g.rangeByStar![key] : g.range;
    let stats: ResolvedStats = {
      generalId: g.id,
      name: g.name,
      level: 1,
      star,
      atk,
      critRate,
      atkSpeed,
      range,
      projectileType: g.projectileType,
    };
    for (let lv = 1; lv < atLevel; lv++) stats = i_applyLevelUp(stats, this.balance.levelUp, lv);
    return stats;
  }

  /** 第 n 关可用武将（unlockLevel ≤ n，沿用 V1.0 §5.2） */
  unlockedGenerals(n: number): GeneralDef[] {
    return this.generals.filter((g) => g.unlockLevel <= n);
  }

  /** 第 n 关可用成语池（武将解锁过滤；V2.0 发字难度过滤由各调用方按场景处理） */
  availableIdioms(n: number): IdiomDef[] {
    return this.idioms.filter((i) => this.general(i.generalId).unlockLevel <= n);
  }
}

/** 升阶成长（V2.0 §4.5：相对上一级乘算 + 暴击百分点累加，上限截断） */
export function i_applyLevelUp(
  stats: ResolvedStats,
  levelUp: BalanceDef['levelUp'],
  fromLevel: number,
): ResolvedStats {
  const rule = fromLevel === 1 ? levelUp.lv1to2 : levelUp.lv2to3;
  return {
    ...stats,
    level: fromLevel + 1,
    atk: stats.atk * rule.atkMul,
    critRate: Math.min(levelUp.critCap, stats.critRate + rule.critAdd),
    atkSpeed: stats.atkSpeed * rule.speedMul,
  };
}
