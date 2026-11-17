/**
 * 配置服务（纯 TS，零引擎依赖）—— 详细设计 AD3。
 * 运行时（Cocos 资源加载）与构建期工具（Node）共用同一份数据视图与派生逻辑。
 */
import type {
  BalanceDef,
  GeneralDef,
  IdiomDef,
  LevelDef,
  MapTemplate,
  Star,
  StarKey,
} from './types';

export interface ConfigRaw {
  idioms: IdiomDef[];
  generals: GeneralDef[];
  balance: BalanceDef;
  levels: LevelDef[];
  mapTemplates: MapTemplate[];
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

export class ConfigService {
  readonly idioms: IdiomDef[];
  readonly generals: GeneralDef[];
  readonly balance: BalanceDef;
  readonly levels: LevelDef[];
  readonly mapTemplates: MapTemplate[];

  private readonly idiomById = new Map<string, IdiomDef>();
  private readonly idiomByWord = new Map<string, IdiomDef>();
  /** 全词库所有词的全部真前缀（长度 ≥1），拼词三态判定用（详细设计 §3.3） */
  private readonly prefixSet = new Set<string>();
  private readonly generalById = new Map<string, GeneralDef>();
  private readonly levelByNo = new Map<number, LevelDef>();
  private readonly templateById = new Map<string, MapTemplate>();

  constructor(raw: ConfigRaw) {
    this.idioms = raw.idioms;
    this.generals = raw.generals;
    this.balance = raw.balance;
    this.levels = raw.levels;
    this.mapTemplates = raw.mapTemplates;

    for (const g of raw.generals) this.generalById.set(g.id, g);
    for (const t of raw.mapTemplates) this.templateById.set(t.id, t);
    for (const l of raw.levels) this.levelByNo.set(l.level, l);
    for (const i of raw.idioms) {
      this.idiomById.set(i.id, i);
      this.idiomByWord.set(i.word, i);
      // 真前缀：word 自身的所有前缀中长度 < word.length 的（等长前缀即整词）
      for (let len = 1; len < i.word.length; len++) {
        this.prefixSet.add(i.word.slice(0, len));
      }
    }
  }

  static buildPrefixSet(words: string[]): Set<string> {
    const set = new Set<string>();
    for (const w of words) {
      for (let len = 1; len < w.length; len++) set.add(w.slice(0, len));
    }
    return set;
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

  template(id: string): MapTemplate {
    const t = this.templateById.get(id);
    if (!t) throw new Error(`map template not found: ${id}`);
    return t;
  }

  /** 关羽动态星级查表（需求 §15.1.1：星级只在关卡开始时确定，本关内不变） */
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
    for (let lv = 1; lv < atLevel; lv++) stats = applyLevelUp(stats, this.balance.levelUp, lv);
    return stats;
  }

  /** 第 n 关可用武将（unlockLevel ≤ n，需求 §5.2） */
  unlockedGenerals(n: number): GeneralDef[] {
    return this.generals.filter((g) => g.unlockLevel <= n);
  }

  /** 允许难度上限：n≤12 → 2，n≥13 → 3（需求 §6.2.1） */
  difficultyCap(n: number): 2 | 3 {
    return n <= 12 ? 2 : 3;
  }

  /** 第 n 关可用成语池（双重过滤：武将解锁 + 难度上限，需求 §6.2.2） */
  availableIdioms(n: number): IdiomDef[] {
    const cap = this.difficultyCap(n);
    return this.idioms.filter(
      (i) => i.difficulty <= cap && this.general(i.generalId).unlockLevel <= n,
    );
  }
}

/** 升阶成长（需求 §4.5：相对上一级乘算 + 暴击百分点累加，上限截断） */
export function applyLevelUp(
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
