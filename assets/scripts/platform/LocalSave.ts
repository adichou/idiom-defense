import type { BalanceDef } from "../config/types";

export interface SaveData {
  version: 1;
  maxUnlockedLevel: number;
  stamina: number;
  lastRecoverTs: number;
  settings: { bgm: boolean; sfx: boolean; parentMode: boolean };
  stats: { totalGames: number; totalWins: number };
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
    this.data = this.isValid(saved)
      ? saved
      : {
          version: 1,
          maxUnlockedLevel: 1,
          stamina: rules.init,
          lastRecoverTs: now,
          settings: { bgm: true, sfx: true, parentMode: false },
          stats: { totalGames: 0, totalWins: 0 },
        };
    this.recover(now);
  }

  private isValid(value: unknown): value is SaveData {
    const d = value as SaveData | null;
    return (
      !!d &&
      d.version === 1 &&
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
      d.stats.totalWins >= 0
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
}
