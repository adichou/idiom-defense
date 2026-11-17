import type { GameController } from "../assets/scripts/ui/GameController";
import type { SessionEvent } from "../assets/scripts/battle/GameSession";

interface Tracer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  until: number;
  crit: boolean;
  spell: boolean;
}

export class BattleField {
  private context: CanvasRenderingContext2D;
  private tracers: Tracer[] = [];
  private rings: { x: number; y: number; until: number }[] = [];
  private now = 0;
  constructor(
    private canvas: HTMLCanvasElement,
    private game: GameController,
  ) {
    this.context = canvas.getContext("2d")!;
  }

  event(e: SessionEvent): void {
    const s = this.game.session;
    if (!s) return;
    if (e.type === "generalAttack") {
      const from = s.track.slots[e.slotIndex];
      const to = s.battle.monstersView().find((m) => m.id === e.monsterId);
      if (to)
        this.tracers.push({
          x: from.x,
          y: 760 - from.y,
          tx: to.x,
          ty: 760 - to.y,
          until: this.now + 0.08,
          crit: e.crit,
          spell: e.projectileType === "spell",
        });
    }
    if (e.type === "merged") {
      const pos = s.track.slots[e.slotIndex];
      this.rings.push({ x: pos.x, y: 760 - pos.y, until: this.now + 0.4 });
    }
  }

  draw(now: number): void {
    this.now = now;
    const s = this.game.session;
    if (!s || !this.canvas.isConnected) return;
    const ctx = this.context;
    const box = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(box.width * ratio),
      h = Math.round(box.height * ratio);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    ctx.setTransform(w / 750, 0, 0, h / 640, 0, 0);
    ctx.clearRect(0, 0, 750, 640);
    ctx.fillStyle = "#e7e9d9";
    ctx.fillRect(0, 0, 750, 640);
    ctx.strokeStyle = "#dce0cf";
    ctx.lineWidth = 1;
    for (let x = 30; x < 750; x += 38)
      for (let y = 20; y < 640; y += 38) {
        ctx.beginPath();
        ctx.moveTo(x - 3, y);
        ctx.lineTo(x + 3, y);
        ctx.moveTo(x, y - 3);
        ctx.lineTo(x, y + 3);
        ctx.stroke();
      }
    const path = (): void => {
      ctx.beginPath();
      s.track.points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, 760 - p.y);
        else ctx.lineTo(p.x, 760 - p.y);
      });
    };
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    path();
    ctx.lineWidth = 57;
    ctx.strokeStyle = "#c5c9b2";
    ctx.stroke();
    path();
    ctx.lineWidth = 47;
    ctx.strokeStyle = "#f3ead4";
    ctx.stroke();
    path();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#c8b993";
    ctx.setLineDash([6, 15]);
    ctx.stroke();
    ctx.setLineDash([]);
    const start = s.track.points[0],
      end = s.track.points[s.track.points.length - 1];
    this.flag(start.x, 760 - start.y, "入口", "#a97459");
    this.flag(end.x, 760 - end.y, "阵地", "#3f6658");
    ctx.fillStyle = "#bac6af";
    for (const [x, y] of [
      [46, 50],
      [662, 53],
      [350, 605],
      [55, 334],
      [684, 395],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 20, 7, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#a7b89e";
      ctx.beginPath();
      ctx.moveTo(x - 16, y);
      ctx.lineTo(x - 6, y - 14);
      ctx.lineTo(x + 9, y - 10);
      ctx.lineTo(x + 17, y + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#bac6af";
    }
    if (this.game.selection) {
      const selected = this.game.selection;
      const card =
        selected.source === "field" ? s.merge.field[selected.slot] : null;
      if (card) {
        const p = s.track.slots[card.slotIndex];
        ctx.beginPath();
        ctx.arc(p.x, 760 - p.y, s.merge.statsFor(card).range, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(62,142,90,.05)";
        ctx.fill();
        ctx.strokeStyle = "#71977b";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    for (const m of s.battle.monstersView()) {
      const x = m.x,
        y = 760 - m.y;
      const radius = m.kind === "boss" ? 29 : m.kind === "elite" ? 23 : 17;
      const color =
        m.kind === "boss"
          ? "#805065"
          : m.kind === "elite"
            ? "#b08547"
            : ["#6d798b", "#718674", "#938476"][m.id % 3];
      ctx.fillStyle = color;
      if (m.kind === "elite") {
        ctx.beginPath();
        ctx.moveTo(x, y - radius);
        ctx.lineTo(x + radius, y);
        ctx.lineTo(x, y + radius);
        ctx.lineTo(x - radius, y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(
          x - radius,
          y - radius,
          radius * 2,
          radius * 2,
          m.kind === "boss" ? 7 : 11,
        );
        ctx.fill();
      }
      ctx.fillStyle = "#fff7e6";
      ctx.fillRect(x - 8, y - 4, 4, 5);
      ctx.fillRect(x + 4, y - 4, 4, 5);
      if (m.kind === "boss") {
        ctx.font = "bold 14px serif";
        ctx.textAlign = "center";
        ctx.fillText("首领", x, y - radius - 17);
      }
      ctx.fillStyle = "#d2cfbe";
      ctx.fillRect(x - radius, y - radius - 10, radius * 2, 5);
      ctx.fillStyle = m.kind === "boss" ? "#a95f69" : "#4f7b62";
      ctx.fillRect(
        x - radius,
        y - radius - 10,
        radius * 2 * Math.max(0, m.hp / m.maxHp),
        5,
      );
    }
    this.tracers = this.tracers.filter((t) => t.until > now);
    for (const t of this.tracers) {
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.tx, t.ty);
      ctx.lineWidth = t.crit ? 6 : 3;
      ctx.strokeStyle = t.crit ? "#c89642" : t.spell ? "#5374a2" : "#c8322b";
      ctx.stroke();
    }
    this.rings = this.rings.filter((r) => r.until > now);
    for (const r of this.rings) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, 45 + (1 - (r.until - now) / 0.4) * 50, 0, 2 * Math.PI);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#c49a50";
      ctx.stroke();
    }
  }

  private flag(x: number, y: number, text: string, color: string): void {
    const c = this.context;
    const labelX = Math.max(38, Math.min(712, x));
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(labelX - 31, y - 21, 62, 42, 5);
    c.fill();
    c.fillStyle = "#fff8e8";
    c.font = "bold 19px serif";
    c.textAlign = "center";
    c.fillText(text, labelX, y + 7);
  }
}
