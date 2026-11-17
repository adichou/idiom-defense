/**
 * 战斗内核（纯 TS，零引擎依赖）—— 详细设计 AD2 / §3.2。
 * 输入：LevelDef + balance + 轨道 + seed；输出：事件流。
 * 表现层（Cocos）与蒙特卡洛模拟器（tools/verifyLevels）消费同一份事件。
 */
import type { BalanceDef, LevelDef, MonsterKind, ProjectileType } from '../config/types';
import { Rng } from '../core/rng';
import { PathTrack, TrackPoint } from './pathTrack';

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
}

interface GeneralEnt {
  slotIndex: number;
  stats: GeneralStats;
  cooldown: number;
}

export interface MonsterView {
  id: number;
  kind: MonsterKind;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  angle: number;
  state: 'walk' | 'camp';
}

export interface GeneralView {
  slotIndex: number;
  stats: GeneralStats;
  x: number;
  y: number;
}

export type BattleEvent =
  | { type: 'prepStart'; seconds: number }
  | { type: 'waveStart'; index: number; total: number }
  | { type: 'monsterSpawn'; id: number; kind: MonsterKind }
  | { type: 'monsterDead'; id: number; kind: MonsterKind; dropChars: number }
  | { type: 'monsterLeak'; id: number; kind: MonsterKind }
  | { type: 'bossCamp'; id: number }
  | { type: 'baseHpChanged'; hp: number; delta: number }
  | { type: 'generalAttack'; slotIndex: number; monsterId: number; dmg: number; crit: boolean; projectileType: ProjectileType }
  | { type: 'generalPlaced'; slotIndex: number; generalId: string }
  | { type: 'generalUpgraded'; slotIndex: number; level: number }
  | { type: 'win'; durationSec: number }
  | { type: 'lose'; durationSec: number };

export interface BattleCoreOptions {
  level: LevelDef;
  balance: BalanceDef;
  track: PathTrack;
  rng: Rng;
  onEvent?: (e: BattleEvent) => void;
}

const HP_MUL: Record<MonsterKind, keyof BalanceDef['monster']> = {
  normal: 'eliteHpMul', // 占位，normal 在下方特判 ×1
  elite: 'eliteHpMul',
  boss: 'bossHpMul',
};
const SPEED_MUL: Record<MonsterKind, keyof BalanceDef['monster']> = {
  normal: 'eliteSpeedMul',
  elite: 'eliteSpeedMul',
  boss: 'bossSpeedMul',
};

export class BattleCore {
  readonly track: PathTrack;
  baseHp: number;
  state: 'prep' | 'fight' | 'win' | 'lose' = 'prep';
  /** 战斗时间（不含准备阶段），已由外部 dt 缩放（TimeService/模拟步长） */
  time = 0;

  private readonly level: LevelDef;
  private readonly balance: BalanceDef;
  private readonly rng: Rng;
  private readonly onEvent: (e: BattleEvent) => void;
  private readonly monsters: MonsterEnt[] = [];
  private readonly generals = new Map<number, GeneralEnt>();
  private spawnQueue: { kind: MonsterKind; at: number }[] = [];

  private prepLeft: number;
  private waveIdx = -1;
  private waveStartAt = 0;
  private nextWaveAt: number | null = null;
  private aliveCount = 0;
  private monsterSeq = 1;

  constructor(opts: BattleCoreOptions) {
    this.level = opts.level;
    this.balance = opts.balance;
    this.track = opts.track;
    this.rng = opts.rng;
    this.onEvent = opts.onEvent ?? (() => undefined);
    this.baseHp = opts.level.baseHp;
    this.prepLeft = opts.balance.prep.countdownSec;
  }

  private emit(e: BattleEvent): void {
    this.onEvent(e);
  }

  start(): void {
    if (this.state !== 'prep') return;
    this.emit({ type: 'prepStart', seconds: this.balance.prep.countdownSec });
  }

  /** 准备阶段可点击"开始"提前进入（需求 §3.2） */
  skipPrep(): void {
    if (this.state === 'prep') this.beginFight();
  }

  private beginFight(): void {
    this.state = 'fight';
    this.beginWave(0);
  }

  private waveCount(): number {
    return this.level.waves;
  }

  private beginWave(index: number): void {
    this.waveIdx = index;
    this.waveStartAt = this.time;
    this.nextWaveAt = null;
    const total = this.waveCount();
    const perWave = Math.ceil(this.level.monsterTotal / total);
    const isLast = index === total - 1;
    const size = isLast ? this.level.monsterTotal - perWave * (total - 1) : perWave;

    // 波次构成：普通怪；第 3 波（index≥2）起每波 1 精英；最后一波含 Boss（需求 §4.1）
    const kinds: MonsterKind[] = [];
    const eliteCount = index >= 2 ? Math.min(this.balance.drop.eliteCount, size) : 0;
    const bossCount = isLast ? 1 : 0;
    for (let i = 0; i < eliteCount; i++) kinds.push('elite');
    for (let i = 0; i < bossCount; i++) kinds.push('boss');
    for (let i = kinds.length; i < size; i++) kinds.push('normal');
    const ordered = this.rng.shuffle(kinds);

    const interval = this.balance.waves.spawnIntervalSec;
    this.spawnQueue = ordered.map((kind, j) => ({ kind, at: this.time + j * interval }));
    this.emit({ type: 'waveStart', index, total });
  }

  step(dt: number): void {
    if (this.state === 'win' || this.state === 'lose') return;
    if (this.state === 'prep') {
      this.prepLeft -= dt;
      if (this.prepLeft <= 0) this.beginFight();
      return;
    }

    this.time += dt;
    this.updateSpawns();
    this.updateMonsters(dt);
    this.updateGenerals(dt);
    this.updateWaves();
    this.checkEnd();
  }

  private updateSpawns(): void {
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].at <= this.time) {
      const { kind } = this.spawnQueue.shift()!;
      this.spawnMonster(kind);
    }
  }

  private spawnMonster(kind: MonsterKind): void {
    const m = this.balance.monster;
    const hpMul = kind === 'normal' ? 1 : m[HP_MUL[kind]];
    const speedMul = kind === 'normal' ? 1 : m[SPEED_MUL[kind]];
    const ent: MonsterEnt = {
      id: this.monsterSeq++,
      kind,
      hp: this.level.baseHpPerMonster * hpMul,
      maxHp: this.level.baseHpPerMonster * hpMul,
      // pathScale 以走位时间等效实现：几何不动（保槽位覆盖），速度反比缩放（详细设计裁决 #13）
      speed: (this.level.monsterSpeed * speedMul) / this.level.pathScale,
      dist: 0,
      state: 'walk',
      campTick: 0,
    };
    this.monsters.push(ent);
    this.aliveCount++;
    this.emit({ type: 'monsterSpawn', id: ent.id, kind });
  }

  private updateMonsters(dt: number): void {
    for (const ent of this.monsters) {
      if (ent.state === 'walk') {
        ent.dist += ent.speed * dt;
        if (ent.dist >= this.track.totalLength) {
          if (ent.kind === 'boss') {
            // Boss 特殊规则：到终点不消失，驻留每 2s 扣 1 点（需求 §4.6）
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
        if (ent.campTick >= this.balance.boss.campAttackIntervalSec) {
          ent.campTick -= this.balance.boss.campAttackIntervalSec;
          this.damageBase(1);
        }
      }
    }
    // 清理本步死亡（被击杀/漏怪）的实体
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
    if (this.state === 'lose') return;
    this.baseHp -= delta;
    this.emit({ type: 'baseHpChanged', hp: this.baseHp, delta: -delta });
  }

  private updateGenerals(dt: number): void {
    for (const g of this.generals.values()) {
      g.cooldown -= dt;
      if (g.cooldown > 0) continue;
      const target = this.pickTarget(g);
      if (!target) {
        g.cooldown = 0;
        continue;
      }
      const crit = this.rng.next() < g.stats.critRate;
      const dmg = g.stats.atk * (crit ? this.balance.critDamage : 1);
      target.hp -= dmg;
      this.emit({
        type: 'generalAttack',
        slotIndex: g.slotIndex,
        monsterId: target.id,
        dmg,
        crit,
        projectileType: g.stats.projectileType,
      });
      if (target.hp <= 0) this.killMonster(target);
      g.cooldown += 1 / g.stats.atkSpeed;
    }
  }

  /** 选敌策略：射程内路径最靠前（pathDist 最大）的怪（需求 §5.2 targeting） */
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
    const drop =
      ent.kind === 'normal'
        ? this.rng.next() < this.balance.drop.normalRate
          ? 1
          : 0
        : ent.kind === 'elite'
          ? this.balance.drop.eliteCount
          : this.balance.drop.bossCount;
    this.emit({ type: 'monsterDead', id: ent.id, kind: ent.kind, dropChars: drop });
  }

  private updateWaves(): void {
    const total = this.waveCount();
    if (this.waveIdx >= total - 1) return;
    const allSpawned = this.spawnQueue.length === 0;
    if (allSpawned && this.aliveCount === 0 && this.nextWaveAt === null) {
      this.nextWaveAt = this.time + this.balance.waves.clearGapSec;
    }
    const forced = allSpawned && this.aliveCount > 0 && this.time - this.waveStartAt >= this.balance.waves.forceGapSec;
    if ((this.nextWaveAt !== null && this.time >= this.nextWaveAt) || forced) {
      this.beginWave(this.waveIdx + 1);
    }
  }

  private checkEnd(): void {
    if (this.state !== 'fight') return;
    if (this.baseHp <= 0) {
      this.state = 'lose';
      this.emit({ type: 'lose', durationSec: this.time });
      return;
    }
    const total = this.waveCount();
    if (
      this.waveIdx === total - 1 &&
      this.spawnQueue.length === 0 &&
      this.aliveCount === 0 &&
      this.monsters.every((m) => m.hp <= 0)
    ) {
      this.state = 'win';
      this.emit({ type: 'win', durationSec: this.time });
    }
  }

  // ── 命令（由 GameSession/桥接层调用）──

  addGeneral(slotIndex: number, stats: GeneralStats): boolean {
    if (this.state === 'win' || this.state === 'lose') return false;
    if (slotIndex < 0 || slotIndex >= this.track.slots.length) return false;
    if (this.generals.has(slotIndex)) return false;
    this.generals.set(slotIndex, { slotIndex, stats, cooldown: 0 });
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

  /** 场上合成后，移除已被消耗阵位的攻击实体。 */
  removeGeneral(slotIndex: number): void {
    this.generals.delete(slotIndex);
  }

  /** 复活（需求 §4.6）：基地恢复至 2 点、场上怪物全清（不掉字）、保留武将与波次进度 */
  revive(): boolean {
    if (this.state !== 'lose') return false;
    this.baseHp = this.balance.ad.reviveBaseHp;
    this.aliveCount = 0;
    this.monsters.length = 0;
    this.emit({ type: 'baseHpChanged', hp: this.baseHp, delta: this.baseHp });
    this.state = 'fight';
    return true;
  }

  // ── 视图（表现层每帧读取）──

  monstersView(): MonsterView[] {
    return this.monsters
      .filter((m) => m.hp > 0)
      .map((m) => {
        const p: TrackPoint = this.track.posAt(m.dist);
        return { id: m.id, kind: m.kind, hp: m.hp, maxHp: m.maxHp, x: p.x, y: p.y, angle: p.angle, state: m.state };
      });
  }

  generalsView(): GeneralView[] {
    return [...this.generals.values()].map((g) => {
      const p = this.track.slots[g.slotIndex];
      return { slotIndex: g.slotIndex, stats: g.stats, x: p.x, y: p.y };
    });
  }

  waveProgress(): { current: number; total: number } {
    return { current: this.waveIdx + 1, total: this.waveCount() };
  }
}
