/**
 * 战斗内核（纯 TS，零引擎依赖）—— V2.4.2 §3.1 / §4.1 / §4.6 / §4.7。
 * 状态机：prep → fight(波 1–20) → issue(4/8/12/16 波清空后，8s 暂停) →
 *         第 20 波清空发 0 字直接 bossIntro → bossFight → win / lose。
 * 编成：每波 9 小兵 + 1 精英共 10 只（C9），兵种倍率唯一数据源 config/units.json
 * （A–E 五组每四波换组，第 5/9/13/17 波换新组，C17/C19）。
 * Boss：30 名历史人物（bosses.json 驱动），四技能状态机（steal/hex/summon/shield），
 * CD 从入场起算、0.5s 前摇、多技能错开 ≥2s、不吃控制；
 * 到终点驻留按守城预算攻城：间隔 = siegeBudgetSec / baseHp（V2.4.1 §4.6.1，C14）。
 */
import type {
  BalanceDef,
  BossDef,
  BossSkillId,
  LevelDef,
  MonsterKind,
  ProjectileType,
  UnitDef,
  UnitGroupId,
  WavePlanGroup,
} from '../config/types';
import { i_Rng } from '../core/rng';
import { i_PathTrack } from './pathTrack';
import type { TrackPoint } from './pathTrack';

export interface GeneralStats {
  generalId: string;
  name: string;
  level: number;
  atk: number;
  critRate: number;
  atkSpeed: number;
  range: number;
  projectileType: ProjectileType;
}

interface MonsterEnt {
  id: number;
  kind: MonsterKind;
  hp: number;
  maxHp: number;
  speed: number;
  dist: number;
  state: 'walk' | 'camp';
  campTick: number;
  /** 兵种（V2.4.2：units.json 唯一数据源；Boss 无兵种条目） */
  unit?: UnitDef;
  /** Boss 召唤的亲兵：不掉字（V2.4 起精英也不掉字，字块只来自发字批与波次清空） */
  summoned?: boolean;
  /** 由哪个 Boss 技能召唤（表现层溯源） */
  summoner?: number;
}

interface GeneralEnt {
  slotIndex: number;
  stats: GeneralStats;
  cooldown: number;
  /** 蛊惑眩晕剩余秒数：期间不攻击且冷却不恢复（§4.7.3 hex） */
  stunLeft: number;
}

interface BossSkillState {
  id: BossSkillId;
  timer: number;
  windupLeft: number;
}

interface MonsterView {
  id: number;
  kind: MonsterKind;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  angle: number;
  state: 'walk' | 'camp';
  summoned: boolean;
  shielded: boolean;
  casting: BossSkillId | null;
  /** 兵种标识与体型（表现层按 units.json 素材/比例绘制，V2.4.2） */
  unitId?: string;
  unitName?: string;
  scale?: number;
}

interface GeneralView {
  slotIndex: number;
  stats: GeneralStats;
  x: number;
  y: number;
  stunned: boolean;
}

export type BattleEvent =
  | { type: 'prepStart'; seconds: number }
  | { type: 'waveStart'; index: number; total: number }
  | { type: 'waveCleared'; index: number; total: number }
  | { type: 'monsterSpawn'; id: number; kind: MonsterKind; summoned: boolean }
  | { type: 'monsterDead'; id: number; kind: MonsterKind; dropChars: number }
  | { type: 'monsterLeak'; id: number; kind: MonsterKind }
  | { type: 'issueStart'; refillIndex: number; wave: number; countdownSec: number }
  | { type: 'issueEnd'; refillIndex: number }
  | {
      /** 波次清空补给 1 字（V2.4.1：白名单内非批波清空时；由会话路由到拼词内核） */
      type: 'waveDrop';
      wave: number;
    }
  | {
      /** 新兵种组提示（V2.4.2：第 5/9/13/17 波换组；战斗继续推进不暂停） */
      type: 'waveUnitChanged';
      wave: number;
      group: UnitGroupId;
      smallId: string;
      eliteId: string;
      smallName: string;
      eliteName: string;
    }
  | { type: 'bossIntro'; bossId: string; seconds: number }
  | { type: 'bossEntrance'; bossId: string; id: number }
  | { type: 'bossCamp'; id: number }
  | { type: 'bossSkillWindup'; id: number; skill: BossSkillId }
  | { type: 'bossSkillCast'; id: number; skill: BossSkillId }
  | { type: 'bossShieldUp'; id: number }
  | { type: 'bossShieldDown'; id: number }
  | { type: 'generalHexed'; slotIndex: number; durationSec: number }
  | { type: 'baseHpChanged'; hp: number; delta: number }
  | {
      type: 'generalAttack';
      slotIndex: number;
      monsterId: number;
      dmg: number;
      crit: boolean;
      projectileType: ProjectileType;
      /** Boss 护盾期间伤害灰显（§4.7.3 shield） */
      grey: boolean;
    }
  | { type: 'generalPlaced'; slotIndex: number; generalId: string }
  | { type: 'generalUpgraded'; slotIndex: number; level: number }
  | { type: 'bossRepelled'; id: number; bossId: string }
  | { type: 'win'; durationSec: number }
  | { type: 'lose'; durationSec: number };

interface BattleCoreOptions {
  level: LevelDef;
  balance: BalanceDef;
  boss: BossDef;
  track: i_PathTrack;
  rng: i_Rng;
  /** 波次编成查表（V2.4.2：units.json 唯一数据源，业务代码不写死兵种） */
  unitForWave: (wave1: number) => { group: WavePlanGroup; small: UnitDef; elite: UnitDef };
  onEvent?: (e: BattleEvent) => void;
}

type BattleState =
  | 'prep'
  | 'fight'
  | 'issue'
  | 'bossIntro'
  | 'bossFight'
  | 'win'
  | 'lose';

export class i_BattleCore {
  readonly track: i_PathTrack;
  readonly boss: BossDef;
  baseHp: number;
  state: BattleState = 'prep';
  /** 战斗时间（不含准备/发字暂停/登场过场；受外部 timeScale 缩放） */
  time = 0;
  /** 发字暂停剩余秒（真实时间，倍速无效，§4.6） */
  issueLeft = 0;
  issueIndex = 0;
  /** Boss 登场过场剩余秒（真实时间） */
  introLeft = 0;

  private readonly level: LevelDef;
  private readonly balance: BalanceDef;
  private readonly rng: i_Rng;
  private readonly unitForWave: BattleCoreOptions['unitForWave'];
  private readonly onEvent: (e: BattleEvent) => void;
  private readonly monsters: MonsterEnt[] = [];
  private readonly generals = new Map<number, GeneralEnt>();
  private spawnQueue: { kind: MonsterKind; unit?: UnitDef; at: number; summoned: boolean }[] = [];

  private prepLeft: number;
  private waveIdx = -1;
  private waveStartAt = 0;
  private nextWaveAt: number | null = null;
  private aliveCount = 0;
  private monsterSeq = 1;
  private bossEnt: MonsterEnt | null = null;
  private bossShieldLeft = 0;
  private readonly skills: BossSkillState[] = [];
  private windupSkill: BossSkillState | null = null;
  private lastCastAt = -Infinity;

  constructor(opts: BattleCoreOptions) {
    this.level = opts.level;
    this.balance = opts.balance;
    this.boss = opts.boss;
    this.track = opts.track;
    this.rng = opts.rng;
    this.unitForWave = opts.unitForWave;
    this.onEvent = opts.onEvent ?? (() => undefined);
    this.baseHp = opts.level.baseHp;
    this.prepLeft = opts.balance.prep.countdownSec;
    // 技能 CD 从入场时开始计时：timer 初值 = intervalSec（§4.7.3 通用约束）
    const cfg = opts.balance.boss;
    for (const id of opts.boss.skills) {
      if (id === 'none') continue;
      const interval =
        id === 'steal'
          ? cfg.steal.intervalSec
          : id === 'hex'
            ? cfg.hex.intervalSec
            : id === 'summon'
              ? cfg.summon.intervalSec
              : cfg.shield.cdSec;
      this.skills.push({ id, timer: interval, windupLeft: 0 });
    }
  }

  private emit(e: BattleEvent): void {
    this.onEvent(e);
  }

  start(): void {
    if (this.state !== 'prep') return;
    this.emit({ type: 'prepStart', seconds: this.balance.prep.countdownSec });
  }

  /** 准备阶段可点击"开始"提前进入（§3.1） */
  skipPrep(): void {
    if (this.state === 'prep') this.beginFight();
  }

  private beginFight(): void {
    this.state = 'fight';
    this.beginWave(0);
  }

  // ── 波次调度（V2.4 §4.1：固定 20 波，每波 9 小兵 + 1 精英；间隔公式烘焙在 level）──

  private waveCount(): number {
    return this.level.waves;
  }

  /** Boss 攻城间隔（V2.4.1 §4.6.1：siegeBudgetSec / baseHp 推导，不独立配置，C14） */
  get siegeIntervalSec(): number {
    return this.balance.boss.siegeBudgetSec / this.balance.baseHp;
  }

  /** 发字点前 2 波出怪频率降低 15%（§14.7 呼吸设计） */
  private isPreRefillWave(waveIdx0: number): boolean {
    const everyN = this.balance.refill.everyNWaves;
    const wave1 = waveIdx0 + 1;
    const nextRefill = Math.ceil(wave1 / everyN) * everyN;
    return nextRefill - wave1 === 1 || nextRefill - wave1 === 2;
  }

  private beginWave(index: number): void {
    // 换组提示（V2.4.2：第 5/9/13/17 波换新组；提示期间战斗继续推进不暂停）
    if (index > 0) {
      const prev = this.unitForWave(index);
      const plan = this.unitForWave(index + 1);
      if (plan.group.group !== prev.group.group) {
        this.emit({
          type: 'waveUnitChanged',
          wave: index + 1,
          group: plan.group.group,
          smallId: plan.small.id,
          eliteId: plan.elite.id,
          smallName: plan.small.name,
          eliteName: plan.elite.name,
        });
      }
    }
    this.waveIdx = index;
    this.waveStartAt = this.time;
    this.nextWaveAt = null;
    const total = this.waveCount();
    const size = this.level.perWave;
    const isFinal = index === total - 1;

    // 每波 9 小兵 + 1 精英（V2.4：最后一只为精英，C17；兵种查 units.json 波次编成）
    const plan = this.unitForWave(index + 1);
    const kinds: { kind: MonsterKind; unit: UnitDef }[] = [];
    for (let i = 0; i < size - 1; i++) kinds.push({ kind: 'normal', unit: plan.small });
    kinds.push({ kind: 'elite', unit: plan.elite });

    let interval = this.level.spawnInterval;
    if (isFinal) interval *= this.balance.waves.finalWaveSpawnMul; // 第 20 波间隔 −30%
    else if (this.isPreRefillWave(index)) interval *= this.balance.waves.preRefillSpawnMul;
    this.spawnQueue = kinds.map((entry, j) => ({
      kind: entry.kind,
      unit: entry.unit,
      at: this.time + j * interval,
      summoned: false,
    }));
    this.emit({ type: 'waveStart', index, total });
  }

  step(dt: number): void {
    if (this.state === 'win' || this.state === 'lose') return;
    if (this.state === 'prep') {
      this.prepLeft -= dt;
      if (this.prepLeft <= 0) this.beginFight();
      return;
    }
    if (this.state === 'issue') {
      // 发字暂停：timeScale=0，倒计时走真实时间（§3.1 关键规则）
      this.issueLeft -= dt;
      if (this.issueLeft <= 0) this.endIssue();
      return;
    }
    if (this.state === 'bossIntro') {
      this.introLeft -= dt;
      if (this.introLeft <= 0) this.spawnBoss();
      return;
    }

    this.time += dt;
    this.updateSpawns();
    this.updateMonsters(dt);
    this.updateGenerals(dt);
    if (this.state === 'fight') this.updateWaves();
    if (this.state === 'bossFight') this.updateBossSkills(dt);
    this.checkEnd();
  }

  private updateSpawns(): void {
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].at <= this.time) {
      const { kind, unit, summoned } = this.spawnQueue.shift()!;
      this.spawnMonster(kind, summoned, 0, unit);
    }
  }

  private spawnMonster(kind: MonsterKind, summoned = false, atDist = 0, unit?: UnitDef): MonsterEnt {
    // V2.4.2：兵种 hp/速度 = units.json 倍率 × 关卡基准（C19）；Boss 血量走烘焙值
    const resolved =
      unit ?? (kind === 'elite' ? this.unitForWave(Math.min(this.waveIdx + 1, this.waveCount())).elite : undefined);
    const hpMul = kind === 'boss' ? 1 : (resolved?.hpMul ?? 1);
    const speedMul = kind === 'boss' ? this.boss.speedMul : (resolved?.speedMul ?? 1);
    const hp = kind === 'boss' ? this.level.bossHp : Math.round(this.level.baseHpPerMonster * hpMul);
    const ent: MonsterEnt = {
      id: this.monsterSeq++,
      kind,
      hp,
      maxHp: hp,
      speed: Math.round(this.level.monsterSpeed * speedMul * 10) / 10,
      dist: atDist,
      state: 'walk',
      campTick: 0,
      unit: kind === 'boss' ? undefined : resolved,
      summoned,
    };
    this.monsters.push(ent);
    this.aliveCount++;
    if (kind === 'boss') this.bossEnt = ent;
    this.emit({ type: 'monsterSpawn', id: ent.id, kind, summoned });
    return ent;
  }

  private updateMonsters(dt: number): void {
    for (const ent of this.monsters) {
      if (ent.state === 'walk') {
        ent.dist += ent.speed * dt;
        if (ent.dist >= this.track.totalLength) {
          if (ent.kind === 'boss') {
            // Boss 到终点驻留，每 2s 扣 1（§4.6）
            ent.state = 'camp';
            ent.campTick = 0;
            ent.dist = this.track.totalLength;
            this.emit({ type: 'bossCamp', id: ent.id });
          } else {
            this.leakMonster(ent);
          }
        }
      } else {
        ent.campTick += dt;
        // 攻城间隔 = 守城预算 / 生命上限（V2.4.1 §4.6.1，C14；当前 40/10 = 每 4 秒扣 1）
        if (ent.campTick >= this.siegeIntervalSec) {
          ent.campTick -= this.siegeIntervalSec;
          this.damageBase(1);
        }
      }
    }
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      if (this.monsters[i].hp <= 0) this.monsters.splice(i, 1);
    }
  }

  private leakMonster(ent: MonsterEnt): void {
    ent.hp = 0;
    this.aliveCount--;
    this.emit({ type: 'monsterLeak', id: ent.id, kind: ent.kind });
    this.damageBase(1);
  }

  private damageBase(delta: number): void {
    if (this.state === 'lose' || this.state === 'win') return;
    this.baseHp -= delta;
    this.emit({ type: 'baseHpChanged', hp: this.baseHp, delta: -delta });
  }

  private updateGenerals(dt: number): void {
    for (const g of this.generals.values()) {
      if (g.stunLeft > 0) {
        // 蛊惑：停攻期间不重置/恢复攻击冷却（§4.7.3 hex）
        g.stunLeft -= dt;
        continue;
      }
      g.cooldown -= dt;
      if (g.cooldown > 0) continue;
      const target = this.pickTarget(g);
      if (!target) {
        g.cooldown = 0;
        continue;
      }
      const crit = this.rng.next() < g.stats.critRate;
      let dmg = g.stats.atk * (crit ? this.balance.critDamage : 1);
      const grey = target === this.bossEnt && this.bossShieldLeft > 0;
      if (grey) dmg *= 1 - this.balance.boss.shield.reduce; // 护盾受伤 −40%（§4.7.3）
      target.hp -= dmg;
      this.emit({
        type: 'generalAttack',
        slotIndex: g.slotIndex,
        monsterId: target.id,
        dmg,
        crit,
        projectileType: g.stats.projectileType,
        grey,
      });
      if (target.hp <= 0) this.killMonster(target);
      g.cooldown += 1 / g.stats.atkSpeed;
    }
  }

  /** 选敌策略：射程内路径最靠前的怪（沿用 V1.0 §5.2 targeting） */
  private pickTarget(g: GeneralEnt): MonsterEnt | null {
    const pos = this.track.slots[g.slotIndex];
    let best: MonsterEnt | null = null;
    for (const m of this.monsters) {
      if (m.hp <= 0) continue;
      const p = this.track.posAt(m.dist);
      if (Math.hypot(p.x - pos.x, p.y - pos.y) > g.stats.range) continue;
      if (!best || m.dist > best.dist) best = m;
    }
    return best;
  }

  private killMonster(ent: MonsterEnt): void {
    ent.hp = 0;
    this.aliveCount--;
    // V2.4：无任何死亡掉落，字块只来自"发字批 + 波次清空"（§4.3.1）；事件保留 dropChars 字段恒 0
    this.emit({ type: 'monsterDead', id: ent.id, kind: ent.kind, dropChars: 0 });
  }

  private updateWaves(): void {
    const total = this.waveCount();
    const allSpawned = this.spawnQueue.length === 0;
    if (allSpawned && this.aliveCount === 0 && this.nextWaveAt === null && this.state === 'fight') {
      const wave1 = this.waveIdx + 1;
      this.emit({ type: 'waveCleared', index: this.waveIdx, total });
      if (this.balance.waves.batchWaves.includes(wave1)) {
        // 发字批：第 4/8/12/16 波清空后发 10 字（V2.4 §4.3.1；这几波不发 1 字补给，C11）
        this.enterIssue();
        return;
      }
      if (wave1 >= total) {
        // 第 20 波清空后发 0 字：不弹面板、不插暂停，直接进 Boss 登场过场（V2.4.1 §4.3.1）
        this.state = 'bossIntro';
        this.introLeft = this.balance.boss.entranceSec;
        this.emit({ type: 'bossIntro', bossId: this.boss.id, seconds: this.balance.boss.entranceSec });
        return;
      }
      if (this.balance.waves.waveDropWaves.includes(wave1)) {
        // 波次清空补给 1 字（V2.4.1 白名单：15 个非批波、非第 20 波；由会话路由到拼词内核）
        this.emit({ type: 'waveDrop', wave: wave1 });
      }
      this.nextWaveAt = this.time + this.level.waveInterval;
      return;
    }
    // 时间轴强制刷新（波开始后最多等这么久，§4.1；末波不再刷新新波）
    const forced =
      this.waveIdx < total - 1 &&
      allSpawned &&
      this.aliveCount > 0 &&
      this.time - this.waveStartAt >= this.balance.waves.forceGapSec;
    if ((this.nextWaveAt !== null && this.time >= this.nextWaveAt) || forced) {
      this.beginWave(this.waveIdx + 1);
    }
  }

  // ── 发字暂停（§3.1：timeScale=0，8s 自动恢复或手动继续）──

  private enterIssue(): void {
    this.state = 'issue';
    this.issueIndex++;
    this.issueLeft = this.balance.refill.pauseSec;
    this.emit({
      type: 'issueStart',
      refillIndex: this.issueIndex,
      wave: this.waveIdx + 1,
      countdownSec: this.balance.refill.pauseSec,
    });
  }

  /** 玩家点击"继续"提前结束发字暂停 */
  continueIssue(): void {
    if (this.state === 'issue') this.endIssue();
  }

  private endIssue(): void {
    const idx = this.issueIndex;
    this.emit({ type: 'issueEnd', refillIndex: idx });
    // 发字批结束回战斗（V2.4.2：第 20 波清空不再发字，Boss 过场由第 20 波清空直接触发）
    this.state = 'fight';
    this.beginWave(this.waveIdx + 1);
  }

  // ── Boss（§4.7）──

  skipBossIntro(): void {
    if (this.state === 'bossIntro') this.spawnBoss();
  }

  private spawnBoss(): void {
    this.state = 'bossFight';
    const ent = this.spawnMonster('boss');
    this.emit({ type: 'bossEntrance', bossId: this.boss.id, id: ent.id });
  }

  private updateBossSkills(dt: number): void {
    const boss = this.bossEnt;
    if (!boss || boss.hp <= 0) return;
    if (this.bossShieldLeft > 0) {
      this.bossShieldLeft -= dt;
      if (this.bossShieldLeft <= 0) this.emit({ type: 'bossShieldDown', id: boss.id });
    }
    // 前摇进行中
    if (this.windupSkill) {
      this.windupSkill.windupLeft -= dt;
      if (this.windupSkill.windupLeft <= 0) {
        this.castSkill(this.windupSkill.id);
        this.windupSkill = null;
      }
      return;
    }
    for (const s of this.skills) {
      s.timer -= dt;
      if (s.timer > 0) continue;
      // 多技能不得同时释放，错开 ≥2s（§4.7.3）
      if (this.time - this.lastCastAt < this.balance.boss.skillGapSec) continue;
      // 0.5s 前摇（Boss 变红/举手）
      s.windupLeft = this.balance.boss.windupSec;
      this.windupSkill = s;
      this.emit({ type: 'bossSkillWindup', id: boss.id, skill: s.id });
      break;
    }
  }

  private castSkill(skill: BossSkillId): void {
    const boss = this.bossEnt;
    if (!boss) return;
    const cfg = this.balance.boss;
    switch (skill) {
      case 'steal':
        this.emit({ type: 'bossSkillCast', id: boss.id, skill });
        break; // 会话路由到 i_PuzzleCore.steal（§4.7.3）
      case 'hex': {
        const active = [...this.generals.values()].filter((g) => g.stunLeft <= 0);
        if (active.length > 0) {
          const victim = active[Math.floor(this.rng.next() * active.length)];
          victim.stunLeft = cfg.hex.durationSec;
          this.emit({ type: 'generalHexed', slotIndex: victim.slotIndex, durationSec: cfg.hex.durationSec });
        }
        this.emit({ type: 'bossSkillCast', id: boss.id, skill });
        break;
      }
      case 'summon': {
        for (let i = 0; i < cfg.summon.count; i++) {
          const ent = this.spawnMonster('elite', true, Math.max(0, boss.dist - 6 - i * 12));
          ent.summoner = boss.id;
        }
        this.emit({ type: 'bossSkillCast', id: boss.id, skill });
        break;
      }
      case 'shield':
        this.bossShieldLeft = cfg.shield.durationSec;
        this.emit({ type: 'bossShieldUp', id: boss.id });
        this.emit({ type: 'bossSkillCast', id: boss.id, skill });
        break;
      default:
        break;
    }
    const interval =
      skill === 'steal'
        ? cfg.steal.intervalSec
        : skill === 'hex'
          ? cfg.hex.intervalSec
          : skill === 'summon'
            ? cfg.summon.intervalSec
            : cfg.shield.cdSec;
    const state = this.skills.find((s) => s.id === skill);
    if (state) state.timer = interval;
    this.lastCastAt = this.time;
  }

  private checkEnd(): void {
    if (this.state !== 'fight' && this.state !== 'bossFight') return;
    if (this.baseHp <= 0) {
      this.state = 'lose';
      this.emit({ type: 'lose', durationSec: this.time });
      return;
    }
    if (this.state === 'bossFight' && this.bossEnt && this.bossEnt.hp <= 0) {
      this.state = 'win';
      this.emit({ type: 'bossRepelled', id: this.bossEnt.id, bossId: this.boss.id });
      this.emit({ type: 'win', durationSec: this.time });
    }
  }

  // ── 命令（由 i_GameSession/桥接层调用）──

  addGeneral(slotIndex: number, stats: GeneralStats): boolean {
    if (this.state === 'win' || this.state === 'lose') return false;
    if (slotIndex < 0 || slotIndex >= this.track.slots.length) return false;
    if (this.generals.has(slotIndex)) return false;
    this.generals.set(slotIndex, { slotIndex, stats, cooldown: 0, stunLeft: 0 });
    this.emit({ type: 'generalPlaced', slotIndex, generalId: stats.generalId });
    return true;
  }

  upgradeGeneral(slotIndex: number, stats: GeneralStats): boolean {
    const g = this.generals.get(slotIndex);
    if (!g || g.stats.generalId !== stats.generalId) return false;
    g.stats = stats;
    this.emit({ type: 'generalUpgraded', slotIndex, level: stats.level });
    return true;
  }

  /** 场上合成确认后，移除被让出阵位的攻击实体 */
  removeGeneral(slotIndex: number): void {
    this.generals.delete(slotIndex);
  }

  /** 复活（§4.6）：基地恢复至配置值（V2.4.1：5 点）、清除小怪（Boss 血量保留）、保留武将与进度 */
  revive(): boolean {
    if (this.state !== 'lose') return false;
    this.baseHp = this.balance.ad.reviveBaseHp;
    this.aliveCount = 0;
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      if (this.monsters[i].kind !== 'boss') this.monsters.splice(i, 1);
    }
    for (const m of this.monsters) {
      m.hp = Math.max(m.hp, 1);
      this.aliveCount++;
    }
    this.emit({ type: 'baseHpChanged', hp: this.baseHp, delta: this.baseHp });
    this.state = this.bossEnt && this.bossEnt.hp > 0 ? 'bossFight' : 'fight';
    return true;
  }

  // ── 视图（表现层每帧读取）──

  monstersView(): MonsterView[] {
    return this.monsters
      .filter((m) => m.hp > 0)
      .map((m) => {
        const p: TrackPoint = this.track.posAt(m.dist);
        return {
          id: m.id,
          kind: m.kind,
          hp: m.hp,
          maxHp: m.maxHp,
          x: p.x,
          y: p.y,
          angle: p.angle,
          state: m.state,
          summoned: !!m.summoned,
          shielded: m === this.bossEnt && this.bossShieldLeft > 0,
          casting: this.windupSkill && m === this.bossEnt ? this.windupSkill.id : null,
          unitId: m.unit?.id,
          unitName: m.unit?.name,
          scale: m.unit?.scale,
        };
      });
  }

  generalsView(): GeneralView[] {
    return [...this.generals.values()].map((g) => {
      const p = this.track.slots[g.slotIndex];
      return { slotIndex: g.slotIndex, stats: g.stats, x: p.x, y: p.y, stunned: g.stunLeft > 0 };
    });
  }

  waveProgress(): { current: number; total: number } {
    return { current: Math.min(this.waveIdx + 1, this.waveCount()), total: this.waveCount() };
  }

  /** 距下一次发字批还差几波（HUD 波次条副标，§7）：当前波即发字波时为 0（"本波清空后发字"）；
   *  第 16 波之后不再有发字批（第 20 波清空直接进 Boss 过场），返回 0 由表现层按白名单区分文案 */
  wavesToRefill(): number {
    if (this.state === 'bossIntro' || this.state === 'bossFight' || this.state === 'win' || this.state === 'lose')
      return 0;
    const wave1 = Math.max(1, this.waveIdx + 1);
    const next = this.balance.waves.batchWaves.find((w) => w >= wave1);
    return next === undefined ? 0 : next - wave1;
  }
}
