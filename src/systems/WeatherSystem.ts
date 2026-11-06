import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/missionTypes';

/** Rain on/off with a smooth 0..1 `amount` for fading sky, fog and particles. */
export class WeatherSystem {
  raining = false;
  amount = 0;

  constructor(
    private readonly bus: EventBus<GameEvents>,
    private readonly fadeSeconds: number,
  ) {}

  toggle(): void {
    this.raining = !this.raining;
    this.bus.emit('weather:rain', { raining: this.raining });
  }

  update(dt: number): void {
    const step = dt / this.fadeSeconds;
    this.amount = this.raining ? Math.min(1, this.amount + step) : Math.max(0, this.amount - step);
  }

  dispose(): void {
    this.raining = false;
    this.amount = 0;
  }
}
