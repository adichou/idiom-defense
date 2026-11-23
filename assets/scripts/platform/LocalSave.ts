import type { BalanceDef } from "../config/types";

/** 单关最佳记录（三星评价与更快通关刷新，§4.9 / §14.3） */
export interface LevelRecord {
  timeSec: number;
  baseHpLeft: number;
  idioms: number;
  stars: number;
}

export interface SaveData {
  version: 2;
  maxUnlockedLevel: number;
  stamina: number;
  lastRecoverTs: number;
  settings: { bgm: boolean; sfx: boolean; parentMode: boolean };
  stats: { totalGames: number; totalWins: number };
  /** 图鉴：拼出的成语 / 击退的 Boss / 结识的武将（§14.2） */
  codex: {
    idioms: string[];
    bosses: number[];
    generals: string[];
  };
  /** 每关最佳记录（levelNo → record） */
  bestRecord: Record<string, LevelRecord>;
}

export interface SaveStorage {
  read(): string | null;
  write(value: string): void;
}

export class LocalSave {
  readonly data: SaveData;
  storageAvailable = true;

  constructor(
    private storage: SaveStorage,
    private rules: BalanceDef["stamina"],
    now = Date.now(),
  ) {
    let saved: unknown;
    try {
      saved = JSON.parse(storage.read() ?? "null");
    } catch {
      this.storageAvailable = false;
    }
    this.data = this.load(saved ?? null, now);
    this.recover(now);
  }

  /** v1 → v2 迁移：保留 maxUnlockedLevel 与 stamina，清空其余（§4.9） */
  private load(value: unknown, now: number): SaveData {
    const d = value as Record<string, unknown> | null;
    if (d && d.version === 2 && this.isValid(d as unknown as SaveData)) {
      return d as unknown as SaveData;
    }
    const fresh: SaveData = {
      version: 2,
      maxUnlockedLevel: 1,
      stamina: this.rules.init,
      lastRecoverTs: now,
      settings: { bgm: true, sfx: true, parentMode: false },
      stats: { totalGames: 0, totalWins: 0 },
      codex: { idioms: [], bosses: [], generals: [] },
      bestRecord: {},
    };
    if (d && d.version === 1) {
      const v1 = d as unknown as {
        maxUnlockedLevel?: unknown;
        stamina?: unknown;
        settings?: SaveData["settings"];
      };
      if (Number.isInteger(v1.maxUnlockedLevel) && (v1.maxUnlockedLevel as number) >= 1) {
        fresh.maxUnlockedLevel = v1.maxUnlockedLevel as number;
      }
      if (Number.isInteger(v1.stamina) && (v1.stamina as number) >= 0) {
        fresh.stamina = Math.min(this.rules.max, v1.stamina as number);
      }
      if (v1.settings && typeof v1.settings.bgm === "boolean") {
        fresh.settings = { ...v1.settings };
      }
    }
    return fresh;
  }

  private isValid(value: unknown): value is SaveData {
    const d = value as SaveData | null;
    return (
      !!d &&
      d.version === 2 &&
      Number.isInteger(d.maxUnlockedLevel) &&
      d.maxUnlockedLevel >= 1 &&
      Number.isInteger(d.stamina) &&
      d.stamina >= 0 &&
      d.stamina <= this.rules.max &&
      Number.isFinite(d.lastRecoverTs) &&
      typeof d.settings?.bgm === "boolean" &&
      typeof d.settings?.sfx === "boolean" &&
      typeof d.settings?.parentMode === "boolean" &&
      Number.isInteger(d.stats?.totalGames) &&
      d.stats.totalGames >= 0 &&
      Number.isInteger(d.stats?.totalWins) &&
      d.stats.totalWins >= 0 &&
      Array.isArray(d.codex?.idioms) &&
      Array.isArray(d.codex?.bosses) &&
      Array.isArray(d.codex?.generals) &&
      typeof d.bestRecord === "object" &&
      d.bestRecord !== null
    );
  }

  persist(): void {
    try {
      this.storage.write(JSON.stringify(this.data));
    } catch {
      this.storageAvailable = false;
    }
  }

  recover(now = Date.now()): void {
    const d = this.data;
    if (now < d.lastRecoverTs || d.stamina >= this.rules.max) {
      d.lastRecoverTs = now;
    } else {
      const interval = this.rules.recoverSeconds * 1000;
      const count = Math.floor((now - d.lastRecoverTs) / interval);
      d.stamina = Math.min(this.rules.max, d.stamina + count);
      d.lastRecoverTs =
        d.stamina === this.rules.max ? now : d.lastRecoverTs + count * interval;
    }
    this.persist();
  }

  spend(now = Date.now()): boolean {
    this.recover(now);
    if (this.data.stamina < this.rules.costPerLevel) return false;
    this.data.stamina -= this.rules.costPerLevel;
    this.persist();
    return true;
  }

  refund(amount: number): void {
    this.recover();
    this.data.stamina = Math.min(this.rules.max, this.data.stamina + amount);
    this.persist();
  }

  // ── 图鉴收录（§14.2：拼出该武将/击退该 Boss 即解锁）──

  unlockIdiom(id: string): void {
    if (!this.data.codex.idioms.includes(id)) {
      this.data.codex.idioms.push(id);
      this.persist();
    }
  }

  unlockGeneral(id: string): void {
    if (!this.data.codex.generals.includes(id)) {
      this.data.codex.generals.push(id);
      this.persist();
    }
  }

  unlockBoss(level: number): void {
    if (!this.data.codex.bosses.includes(level)) {
      this.data.codex.bosses.push(level);
      this.persist();
    }
  }

  /** 通关记录：更快或更高星则刷新（§14.3） */
  recordLevel(level: number, rec: LevelRecord): void {
    const key = String(level);
    const prev = this.data.bestRecord[key];
    if (!prev || rec.stars > prev.stars || (rec.stars === prev.stars && rec.timeSec < prev.timeSec)) {
      this.data.bestRecord[key] = rec;
      this.persist();
    }
  }
}
