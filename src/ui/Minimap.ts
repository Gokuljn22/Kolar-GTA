import type { MinimapDef, MinimapModel, MinimapWorld } from '../core/minimapTypes';
import { clampToCircle, scaleFor, toMap, type MapView } from './minimapMath';

const HALF = 0.5;
const TWO_PI = Math.PI * 2;

/** Round, rotating minimap: the player's arrow always points up and the world turns around it. */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly scale: number;
  private readonly radius: number;

  constructor(
    private readonly def: MinimapDef,
    private readonly world: MinimapWorld,
  ) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.canvas.height = Math.round(def.size * dpr);
    this.canvas.style.width = this.canvas.style.height = `${def.size}px`;
    this.canvas.className = 'hud-minimap';
    this.ctx = this.canvas.getContext('2d');
    this.ctx?.scale(dpr, dpr);
    this.scale = scaleFor(def.size, def.range);
    this.radius = def.size * HALF - def.borderWidth;
  }

  draw(m: MinimapModel): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const d = this.def;
    const c = d.size * HALF;
    const view: MapView = { ...m.player, scale: this.scale, cx: c, cy: c };

    ctx.save();
    ctx.clearRect(0, 0, d.size, d.size);
    ctx.beginPath();
    ctx.arc(c, c, this.radius, 0, TWO_PI);
    ctx.clip();
    ctx.fillStyle = d.background;
    ctx.fillRect(0, 0, d.size, d.size);

    this.drawWorld(ctx, view);
    this.drawMovers(ctx, view, m);
    this.drawTarget(ctx, view, m.target);
    ctx.restore();

    this.drawArrow(ctx, c);
    ctx.beginPath();
    ctx.arc(c, c, this.radius, 0, TWO_PI);
    ctx.strokeStyle = d.border;
    ctx.lineWidth = d.borderWidth;
    ctx.stroke();
  }

  dispose(): void {
    this.canvas.remove();
  }

  /** A world-space rectangle (centre, size) as a rotated polygon. */
  private rect(
    ctx: CanvasRenderingContext2D,
    v: MapView,
    x: number,
    z: number,
    w: number,
    dd: number,
    fill: string,
  ): void {
    const corners = [
      [x - w * HALF, z - dd * HALF],
      [x + w * HALF, z - dd * HALF],
      [x + w * HALF, z + dd * HALF],
      [x - w * HALF, z + dd * HALF],
    ] as const;
    ctx.beginPath();
    corners.forEach(([wx, wz], i) => {
      const p = toMap(v, wx, wz);
      if (i === 0) ctx.moveTo(p.u, p.v);
      else ctx.lineTo(p.u, p.v);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  private drawWorld(ctx: CanvasRenderingContext2D, v: MapView): void {
    const w = this.world;
    const d = this.def;
    const roadW = Math.max(w.roadWidth, d.minRoadPx / this.scale);
    this.rect(ctx, v, 0, 0, w.townHalf * 2, w.townHalf * 2, d.town);
    this.rect(ctx, v, w.park.x, w.park.z, w.park.w, w.park.d, d.park);
    const lake = toMap(v, w.lake.x, w.lake.z);
    ctx.beginPath();
    ctx.arc(lake.u, lake.v, w.lake.radius * this.scale, 0, TWO_PI);
    ctx.fillStyle = d.lake;
    ctx.fill();
    const len = w.roadExtent * 2;
    for (const line of w.roadLines) {
      this.rect(ctx, v, line, 0, roadW, len, d.roads);
      this.rect(ctx, v, 0, line, len, roadW, d.roads);
    }
    const hw = w.highway;
    this.rect(
      ctx,
      v,
      0,
      hw.z,
      hw.halfLength * 2,
      Math.max(hw.width, d.minRoadPx / this.scale),
      d.highway,
    );
    for (const lm of w.landmarks) this.dot(ctx, toMap(v, lm.x, lm.z), lm.color, d.dot);
  }

  private drawMovers(ctx: CanvasRenderingContext2D, v: MapView, m: MinimapModel): void {
    const d = this.def;
    for (const p of m.parked) this.square(ctx, toMap(v, p.x, p.z), d.parked, d.dot);
    const red = Math.sin(m.time * d.police.rate * TWO_PI) > 0;
    for (const p of m.police) {
      this.dot(ctx, toMap(v, p.x, p.z), red ? d.police.red : d.police.blue, d.dot + 1);
    }
  }

  /** The target ring; clamped to the map edge (as a dot) when it is out of range. */
  private drawTarget(ctx: CanvasRenderingContext2D, v: MapView, t: MinimapModel['target']): void {
    const d = this.def;
    const p = toMap(v, t.x, t.z);
    const c = d.size * HALF;
    const edge = clampToCircle(p.u, p.v, c, c, this.radius - d.edgeMargin);
    ctx.lineWidth = 2;
    ctx.strokeStyle = t.color;
    ctx.fillStyle = t.color;
    ctx.beginPath();
    if (edge.clamped) {
      ctx.arc(edge.u, edge.v, d.dot + 1, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.arc(p.u, p.v, Math.max(t.radius * this.scale, d.minRingPx), 0, TWO_PI);
      ctx.stroke();
    }
  }

  private drawArrow(ctx: CanvasRenderingContext2D, c: number): void {
    const a = this.def.arrow;
    ctx.beginPath();
    ctx.moveTo(c, c - a.size);
    ctx.lineTo(c + a.size * 0.7, c + a.size * 0.8);
    ctx.lineTo(c, c + a.size * 0.4);
    ctx.lineTo(c - a.size * 0.7, c + a.size * 0.8);
    ctx.closePath();
    ctx.fillStyle = a.color;
    ctx.strokeStyle = a.outline;
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
  }

  private dot(
    ctx: CanvasRenderingContext2D,
    p: { u: number; v: number },
    color: string,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.arc(p.u, p.v, r, 0, TWO_PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = this.def.outline;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  private square(
    ctx: CanvasRenderingContext2D,
    p: { u: number; v: number },
    color: string,
    r: number,
  ): void {
    ctx.fillStyle = color;
    ctx.fillRect(p.u - r, p.v - r, r * 2, r * 2);
    ctx.strokeStyle = this.def.outline;
    ctx.lineWidth = 1;
    ctx.strokeRect(p.u - r, p.v - r, r * 2, r * 2);
  }
}
