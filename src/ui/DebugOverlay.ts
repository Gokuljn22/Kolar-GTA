import { formatDebug } from './format';

/** F3 overlay: frames per second, draw calls and triangles. */
export class DebugOverlay {
  private readonly el = document.createElement('div');
  private frameTime = 1 / 60;

  constructor(private readonly smoothing: number) {
    this.el.className = 'hud-debug';
    this.el.style.display = 'none';
    document.body.appendChild(this.el);
  }

  get visible(): boolean {
    return this.el.style.display !== 'none';
  }

  toggle(): void {
    this.el.style.display = this.visible ? 'none' : 'block';
  }

  /** Call every frame with the real frame time and the renderer's counts. */
  update(dt: number, calls: number, triangles: number): void {
    if (dt > 0) this.frameTime += (dt - this.frameTime) * this.smoothing;
    if (!this.visible) return;
    this.el.textContent = formatDebug(1 / this.frameTime, calls, triangles);
  }

  dispose(): void {
    this.el.remove();
  }
}
