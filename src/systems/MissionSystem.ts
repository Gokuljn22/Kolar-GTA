import type { EventBus } from '../core/EventBus';
import type {
  CarSample,
  GameEvents,
  MissionDef,
  MissionPhase,
  MissionSnapshot,
  RingDef,
} from '../core/missionTypes';
import { canStopIn, payout, pickDrop, timeLimit } from './missions/rules';

/** Tomato delivery: load at the market, deliver before the timer ends. */
export class MissionSystem {
  private phase: MissionPhase = 'pickup';
  private crates = 0;
  private timeLeft = 0;
  private drop: RingDef | null = null;
  private lastDropId: string | null = null;
  private cooldown = 0;
  /** Set by the weather: delivery pays a bonus while raining. */
  rain = false;

  constructor(
    private readonly def: MissionDef,
    private readonly bus: EventBus<GameEvents>,
    private readonly rng: () => number = Math.random,
  ) {}

  /** Call once per fixed step. `impact` is the hardest collision speed this step. */
  update(dt: number, car: CarSample, impact: number, inAuto = true): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.phase === 'pickup') {
      if (inAuto && canStopIn(car, this.def.pickup, this.def.stopSpeed)) this.load();
      return;
    }
    this.timeLeft -= dt;
    if (impact > this.def.crashSpeed && this.cooldown === 0) this.loseCrate();
    if (this.phase !== 'delivering' || !this.drop) return;
    if (inAuto && canStopIn(car, this.drop, this.def.stopSpeed)) this.deliver();
    else if (this.timeLeft <= 0) this.fail('time');
  }

  /** Drop the current job (used by "Back to market"). */
  abort(): void {
    this.reset();
    this.cooldown = 0;
    this.bus.emit('mission:aborted', {});
  }

  snapshot(): MissionSnapshot {
    return {
      phase: this.phase,
      crates: this.crates,
      timeLeft: Math.max(0, this.timeLeft),
      target: this.phase === 'delivering' && this.drop ? this.drop : this.def.pickup,
    };
  }

  dispose(): void {
    this.phase = 'pickup';
    this.crates = 0;
    this.drop = null;
  }

  private load(): void {
    this.drop = pickDrop(this.def.drops, this.lastDropId, this.rng);
    this.lastDropId = this.drop.id;
    this.crates = this.def.crates;
    this.timeLeft = timeLimit(this.def.pickup, this.drop, this.def.timer);
    this.phase = 'delivering';
    this.bus.emit('mission:loaded', {
      crates: this.crates,
      dropName: this.drop.name,
      timeLimit: this.timeLeft,
    });
  }

  private loseCrate(): void {
    this.crates -= 1;
    this.cooldown = this.def.crashCooldown;
    this.bus.emit('mission:crateLost', { remaining: this.crates });
    if (this.crates <= 0) this.fail('crates');
  }

  private deliver(): void {
    const secondsLeft = Math.max(0, Math.floor(this.timeLeft));
    const pay = payout(this.crates, secondsLeft, this.def.pay, this.rain);
    this.bus.emit('mission:delivered', { crates: this.crates, secondsLeft, pay });
    this.reset();
  }

  private fail(reason: 'time' | 'crates'): void {
    this.bus.emit('mission:failed', { reason });
    this.reset();
  }

  private reset(): void {
    this.phase = 'pickup';
    this.crates = 0;
    this.timeLeft = 0;
    this.drop = null;
  }
}
