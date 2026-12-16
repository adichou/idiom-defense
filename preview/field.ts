import type { i_GameController } from "../assets/scripts/ui/GameController";
import type { SessionEvent } from "../assets/scripts/battle/GameSession";
import type { PathTemplate } from "../assets/scripts/config/types";
import { i_C } from "../assets/scripts/ui/Tokens";

/**
 * 战场 Canvas 渲染器 —— 坐标系换算（ui-tokens v2.2 layout.zones.field）：
 * 作者空间（路径 y∈[110,780] y-down）→ 战场区 750×642 做等比缩放，x 居中、y 平移。
 * 映射带在路径带上下各放宽 30px（[80,784]）：顶带锚点（y=128）与底带锚点（y≈733）上的
 * 武将卡才不会被战场上下边缘裁切。装饰层（远山/草地/溪流/军帐/花草，z=5）与路径（z=10）绘入离屏缓存。
 */
const BAND_MIN_Y = 80;
const BAND_MAX_Y = 784;
const BAND_H = BAND_MAX_Y - BAND_MIN_Y;
const FIELD_W = 750;
const FIELD_H = 642;
const S = FIELD_H / BAND_H;
const OX = (FIELD_W - 750 * S) / 2;

/** 作者坐标 → 画布坐标 */
export function i_toCanvas(x: number, y: number): { x: number; y: number } {
  return { x: x * S + OX, y: (y - BAND_MIN_Y) * S };
}

interface Tracer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  until: number;
  crit: boolean;
  spell: boolean;
  grey: boolean;
}

export class i_BattleField {
  private context: CanvasRenderingContext2D;
  private decor: HTMLCanvasElement | null = null;
  private tracers: Tracer[] = [];
  private rings: { x: number; y: number; until: number }[] = [];
  private now = 0;
  private campFlashUntil = 0;
  private campShakeUntil = 0;
  /** 选中/拖动手牌卡时的射程预览半径（设计 px）；null 不预览 */
  previewRange: number | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private game: i_GameController,
  ) {
    this.context = canvas.getContext("2d")!;
  }

  /** 装饰+路径离屏缓存（每关一次） */
  private buildDecor(template: PathTemplate): HTMLCanvasElement {
    const off = document.createElement("canvas");
    off.width = FIELD_W * 2;
    off.height = FIELD_H * 2;
    const ctx = off.getContext("2d")!;
    ctx.scale(2, 2);

    // 天空 → 原野 → 草地渐变底（v2.2 丰富化）
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD_H);
    grad.addColorStop(0, i_C.sky + "44");
    grad.addColorStop(0.16, i_C.field);
    grad.addColorStop(1, i_C.meadow + "cc");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);

    const p = (fn: () => void): void => {
      ctx.beginPath();
      fn();
    };
    // 远山两叠（冷调）
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = i_C.sky;
    p(() => {
      ctx.moveTo(0, 96);
      ctx.quadraticCurveTo(76, 44, 156, 84);
      ctx.quadraticCurveTo(240, 32, 336, 76);
      ctx.quadraticCurveTo(424, 38, 516, 72);
      ctx.quadraticCurveTo(624, 26, 750, 70);
      ctx.lineTo(750, 150);
      ctx.lineTo(0, 150);
      ctx.closePath();
    });
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#DCD5BD";
    p(() => {
      ctx.moveTo(0, 128);
      ctx.quadraticCurveTo(80, 76, 160, 112);
      ctx.quadraticCurveTo(250, 66, 340, 104);
      ctx.quadraticCurveTo(430, 68, 520, 100);
      ctx.quadraticCurveTo(630, 58, 750, 100);
      ctx.lineTo(750, 170);
      ctx.lineTo(0, 170);
      ctx.closePath();
    });
    ctx.fill();
    ctx.globalAlpha = 1;

    // 溪流（两条曲线，蓝色 + 白高光）
    const stream = (yBase: number, w: number): void => {
      ctx.strokeStyle = i_C.sky;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = w;
      p(() => {
        ctx.moveTo(0, yBase);
        ctx.quadraticCurveTo(120, yBase - 12, 240, yBase + 14);
        ctx.quadraticCurveTo(500, yBase + 26, 750, yBase + 6);
      });
      ctx.stroke();
      ctx.strokeStyle = "#FFFFFF";
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    stream(508, 8);
    stream(196, 6);

    // 草地近景
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = i_C.meadow;
    p(() => {
      ctx.moveTo(0, 596);
      ctx.quadraticCurveTo(190, 572, 380, 596);
      ctx.quadraticCurveTo(570, 618, 750, 592);
      ctx.lineTo(750, 642);
      ctx.lineTo(0, 642);
      ctx.closePath();
    });
    ctx.fill();
    ctx.globalAlpha = 1;

    // 行军装饰：帐篷 + 旗帜 + 栅栏 + 石头 + 花草（指针不参与交互，z=5）
    const tent = (x: number, y: number, w: number, h: number, flag: "red" | "blue" | null): void => {
      const q = i_toCanvas(x, y);
      ctx.fillStyle = i_C.campCanvas;
      ctx.strokeStyle = i_C.campWood;
      ctx.lineWidth = 2;
      p(() => {
        ctx.moveTo(q.x - w / 2, q.y);
        ctx.lineTo(q.x, q.y - h);
        ctx.lineTo(q.x + w / 2, q.y);
        ctx.closePath();
      });
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = i_C.campShadow;
      p(() => {
        ctx.moveTo(q.x - w / 6, q.y);
        ctx.lineTo(q.x, q.y - h / 2);
        ctx.lineTo(q.x + w / 6, q.y);
        ctx.closePath();
      });
      ctx.fill();
      if (flag) {
        ctx.strokeStyle = i_C.campWood;
        ctx.lineWidth = 3;
        p(() => {
          ctx.moveTo(q.x, q.y - h);
          ctx.lineTo(q.x, q.y - h - 26);
        });
        ctx.stroke();
        ctx.fillStyle = flag === "red" ? i_C.red : i_C.blue;
        p(() => {
          ctx.moveTo(q.x + 1, q.y - h - 26);
          ctx.lineTo(q.x + 30, q.y - h - 19);
          ctx.lineTo(q.x + 1, q.y - h - 11);
          ctx.closePath();
        });
        ctx.fill();
      }
    };
    // 装饰落点取锚点之间的空档，且离路面 ≥ 40px（不遮挡格位、不压暗路面）
    tent(300, 612, 64, 46, "red");
    tent(366, 628, 44, 32, null);
    tent(268, 346, 52, 38, "blue");

    const fence = (x: number, y: number, n: number): void => {
      const q = i_toCanvas(x, y);
      ctx.fillStyle = i_C.earth;
      for (let i = 0; i < n; i++) ctx.fillRect(q.x + i * 22, q.y - 22 + (i % 2) * 6, 5, 28);
      ctx.fillStyle = i_C.campCanvas;
      ctx.fillRect(q.x - 6, q.y - 14, n * 22 + 6, 4);
    };
    fence(540, 596, 3);
    fence(176, 648, 3);

    const rock = (x: number, y: number, r: number): void => {
      const q = i_toCanvas(x, y);
      ctx.fillStyle = "#B9B09B";
      p(() => ctx.ellipse(q.x, q.y, r, r * 0.62, 0.3, 0, Math.PI * 2));
      ctx.fill();
    };
    rock(78, 338, 14);
    rock(96, 346, 9);
    rock(568, 326, 12);

    // 花草（多彩：绿茎 + 珊瑚/紫/金黄花点）
    const grassTuft = (x: number, y: number): void => {
      const q = i_toCanvas(x, y);
      ctx.strokeStyle = i_C.meadow;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      p(() => {
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x - 8, q.y - 18);
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x, q.y - 24);
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x + 9, q.y - 15);
      });
      ctx.stroke();
    };
    const flower = (x: number, y: number, color: string): void => {
      const q = i_toCanvas(x, y);
      ctx.fillStyle = color;
      p(() => ctx.arc(q.x, q.y - 26, 5, 0, Math.PI * 2));
      ctx.fill();
    };
    const flora: [number, number, string][] = [
      [300, 512, i_C.coral], [420, 772, i_C.lily], [530, 768, i_C.plum],
      [704, 486, i_C.lily], [712, 575, i_C.coral], [472, 336, i_C.plum], [250, 770, i_C.coral],
    ];
    for (const [x, y, color] of flora) {
      grassTuft(x, y);
      flower(x, y, color);
    }

    // S 形道路三层描边 + 中线（z=10）——用 i_PathTrack 的圆角采样点
    const session = this.game.session!;
    const path = (): void => {
      ctx.beginPath();
      session.track.points.forEach((pt, i) => {
        const q = i_toCanvas(pt.x, pt.y);
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      });
    };
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    path();
    ctx.lineWidth = 44;
    ctx.strokeStyle = i_C.roadEdge;
    ctx.stroke();
    path();
    ctx.lineWidth = 34;
    ctx.strokeStyle = i_C.road;
    ctx.stroke();
    path();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFFDF5";
    ctx.setLineDash([12, 14]);
    ctx.stroke();
    ctx.setLineDash([]);

    return off;
  }

  event(e: SessionEvent): void {
    const s = this.game.session;
    if (!s) return;
    if (e.type === "generalAttack") {
      const from = s.track.slots[e.slotIndex];
      const to = s.battle.monstersView().find((m) => m.id === e.monsterId);
      if (from && to) {
        const a = i_toCanvas(from.x, from.y);
        const b = i_toCanvas(to.x, to.y);
        this.tracers.push({
          x: a.x, y: a.y, tx: b.x, ty: b.y,
          until: this.now + 0.08,
          crit: e.crit,
          spell: e.projectileType === "spell",
          grey: e.grey,
        });
      }
    }
    if (e.type === "merged") {
      const pos = e.slotIndex >= 0 ? s.track.slots[e.slotIndex] : null;
      if (pos) {
        const q = i_toCanvas(pos.x, pos.y);
        this.rings.push({ x: q.x, y: q.y, until: this.now + 0.4 });
      }
    }
    if (e.type === "baseHpChanged" || e.type === "monsterLeak") {
      this.campFlashUntil = this.now + 0.2;
      this.campShakeUntil = this.now + 0.2;
    }
  }

  private camp(ctx: CanvasRenderingContext2D, hp: number, maxHp: number, destroyed: boolean): void {
    // 统帅军营（V2.2 §4.6）：主帅大帐 + 中军帅旗("帅") + 两侧小帐 + 栅栏 + 点将台
    const exit = this.game.session!.track.points[this.game.session!.track.points.length - 1];
    const shake = this.now < this.campShakeUntil ? Math.sin(this.now * 60) * 3 : 0;
    // 军营落在路径终点；锚点略高于终点，使地台与 ❤ 徽章都完整落在战场内
    const base = i_toCanvas(exit.x, exit.y - 16);
    const cx = base.x + shake;
    const cy = base.y;
    ctx.save();
    ctx.translate(cx, cy);
    // 地台阴影
    ctx.fillStyle = "rgba(0,0,0,.10)";
    ctx.beginPath();
    ctx.ellipse(0, 34, 72, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // 点将台
    ctx.fillStyle = i_C.campShadow;
    ctx.strokeStyle = i_C.campWood;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-64, 30); ctx.lineTo(64, 30); ctx.lineTo(48, 18); ctx.lineTo(-48, 18);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    const smallTent = (dx: number, w: number, h: number): void => {
      ctx.fillStyle = i_C.campCanvas;
      ctx.beginPath();
      ctx.moveTo(dx - w / 2, 18); ctx.lineTo(dx, 18 - h); ctx.lineTo(dx + w / 2, 18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = i_C.campShadow;
      ctx.beginPath();
      ctx.moveTo(dx - w / 6, 18); ctx.lineTo(dx, 18 - h / 2); ctx.lineTo(dx + w / 6, 18);
      ctx.closePath(); ctx.fill();
    };
    smallTent(-42, 36, 26);
    smallTent(42, 36, 26);
    // 主帅大帐
    ctx.fillStyle = i_C.campCanvas;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-44, 18); ctx.lineTo(0, -30); ctx.lineTo(44, 18);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = i_C.campWood;
    ctx.beginPath();
    ctx.moveTo(-20, 18); ctx.lineTo(0, -8); ctx.lineTo(20, 18);
    ctx.closePath(); ctx.fill();
    // 中军帅旗（归零倒旗）
    ctx.strokeStyle = i_C.campWood;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(0, -66);
    ctx.stroke();
    if (destroyed) {
      ctx.save();
      ctx.translate(0, -66);
      ctx.rotate(Math.PI / 2.2);
      ctx.fillStyle = i_C.red;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(34, 8); ctx.lineTo(0, 16);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = i_C.red;
      ctx.beginPath();
      ctx.moveTo(2, -66); ctx.lineTo(36, -58); ctx.lineTo(2, -50);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = i_C.lily;
      ctx.font = "bold 13px 'STKaiti','KaiTi',serif";
      ctx.fillText("帅", 12, -54);
    }
    ctx.restore();
    // ❤ 血徽章（与 HUD 同源、受击闪红，font lg 32 / i_C.hp）
    const flash = this.now < this.campFlashUntil;
    ctx.fillStyle = flash ? i_C.red : "rgba(44,74,110,.92)";
    ctx.strokeStyle = i_C.goldBright;
    ctx.lineWidth = 2.5;
    const bw = 88;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - 128, bw, 42, 20);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = i_C.hp;
    ctx.font = "bold 32px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`❤${Math.max(0, hp)}`, cx, cy - 98);
    ctx.textAlign = "left";
    void maxHp;
  }

  draw(now: number): void {
    this.now = now;
    const s = this.game.session;
    if (!s || !this.canvas.isConnected) return;
    const ctx = this.context;
    const dpr = 2;
    if (this.canvas.width !== FIELD_W * dpr || this.canvas.height !== FIELD_H * dpr) {
      this.canvas.width = FIELD_W * dpr;
      this.canvas.height = FIELD_H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.decor) {
      this.decor = this.buildDecor(this.game.config.template(s.level.pathId));
    }
    ctx.clearRect(0, 0, FIELD_W, FIELD_H);
    ctx.drawImage(this.decor, 0, 0, FIELD_W, FIELD_H);

    // 我方基地
    this.camp(ctx, s.baseHp, s.level.baseHp, s.baseHp <= 0);

    // 选中/拖动手牌卡时：空格位上预览射程圈（由外部经 previewRange 注入）
    if (this.previewRange !== null) {
      ctx.strokeStyle = "rgba(47,112,71,.35)";
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      s.track.slots.forEach((slot, i) => {
        if (s.merge.field[i]) return;
        const q = i_toCanvas(slot.x, slot.y);
        ctx.beginPath();
        ctx.arc(q.x, q.y, this.previewRange! * S, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }

    // 怪物
    for (const m of s.battle.monstersView()) {
      const q = i_toCanvas(m.x, m.y);
      if (m.kind === "boss") {
        // Boss：剪影式占位（正式版 400×500 PNG，§8.1）+ 血条 + 护盾/前摇
        const w = 88, h = 104;
        ctx.save();
        ctx.translate(q.x, q.y);
        if (m.casting) {
          ctx.shadowColor = i_C.red;
          ctx.shadowBlur = 24;
        }
        ctx.fillStyle = m.casting ? "#5a1520" : "#1E1E26";
        ctx.beginPath();
        ctx.moveTo(-w / 2, h / 2);
        ctx.quadraticCurveTo(-w / 2 - 10, -h / 4, -18, -h / 2);
        ctx.quadraticCurveTo(0, -h / 2 - 18, 18, -h / 2);
        ctx.quadraticCurveTo(w / 2 + 10, -h / 4, w / 2, h / 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // 双眼
        ctx.fillStyle = i_C.goldBright;
        ctx.beginPath();
        ctx.arc(q.x - 14, q.y - 18, 5, 0, Math.PI * 2);
        ctx.arc(q.x + 14, q.y - 18, 5, 0, Math.PI * 2);
        ctx.fill();
        // 护盾罩
        if (m.shielded) {
          ctx.strokeStyle = "rgba(224,190,85,.8)";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(q.x, q.y, w * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "rgba(224,190,85,.12)";
          ctx.fill();
        }
        // 名字 + 血条
        ctx.font = "bold 22px 'STKaiti','KaiTi',serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(0,0,0,.6)";
        ctx.lineWidth = 4;
        const name = this.game.config.bossOfLevel(s.levelNo).name;
        ctx.strokeText(name, q.x, q.y - h / 2 - 18);
        ctx.fillText(name, q.x, q.y - h / 2 - 18);
        ctx.fillStyle = "#d2cfbe";
        ctx.fillRect(q.x - 56, q.y - h / 2 - 12, 112, 10);
        ctx.fillStyle = i_C.hp;
        ctx.fillRect(q.x - 56, q.y - h / 2 - 12, 112 * Math.max(0, m.hp / m.maxHp), 10);
        ctx.textAlign = "left";
        continue;
      }
      // 体型按 units.json 的 scale（V2.4.2：精英 ×1.3，E05 ×1.8；小兵 ×1.0）
      const base = m.kind === "elite" ? (m.summoned ? 38 : 42) : 32;
      const size = base * (m.scale ?? 1);
      ctx.fillStyle = m.summoned ? "#9A6FB0" : ["#6d798b", "#718674", "#938476"][m.id % 3];
      if (m.kind === "elite") {
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - size);
        ctx.lineTo(q.x + size, q.y);
        ctx.lineTo(q.x, q.y + size);
        ctx.lineTo(q.x - size, q.y);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = m.summoned ? "#7A5C8C" : i_C.red;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.roundRect(q.x - size / 2, q.y - size / 2, size, size, 10);
        ctx.fill();
      }
      // 眼睛
      ctx.fillStyle = "#fff7e6";
      ctx.fillRect(q.x - size / 4 - 3, q.y - 5, 6, 7);
      ctx.fillRect(q.x + size / 4 - 3, q.y - 5, 6, 7);
      // 血条
      ctx.fillStyle = "#d2cfbe";
      ctx.fillRect(q.x - size / 2, q.y - size / 2 - 10, size, 5);
      ctx.fillStyle = m.kind === "elite" ? i_C.goldBright : "#4f7b62";
      ctx.fillRect(q.x - size / 2, q.y - size / 2 - 10, size * Math.max(0, m.hp / m.maxHp), 5);
    }

    // 弹道（0.08s 直线色带；灰 = Boss 护盾减伤显示）
    this.tracers = this.tracers.filter((t) => t.until > now);
    for (const t of this.tracers) {
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.tx, t.ty);
      ctx.lineWidth = t.crit ? 9 : 5;
      ctx.strokeStyle = t.grey
        ? "#9aa0a6"
        : t.crit
          ? "#c89642"
          : t.spell
            ? "#5374a2"
            : i_C.red;
      ctx.stroke();
    }
    // 合成金环（400ms 扩散）
    this.rings = this.rings.filter((r) => r.until > now);
    for (const r of this.rings) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, 50 + (1 - (r.until - now) / 0.4) * 70, 0, Math.PI * 2);
      ctx.lineWidth = 7;
      ctx.strokeStyle = "#c49a50";
      ctx.stroke();
    }
  }
}
