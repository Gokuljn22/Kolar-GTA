import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/missionTypes';
import { formatMoney, formatTime } from './format';
import type { HudModel } from './hudModel';
import './hud.css';

export interface HudTiming {
  readonly toastMs: number;
  readonly toastFadeMs: number;
  readonly maxToasts: number;
}

type ToastKind = 'info' | 'good' | 'bad';

function el(tag: string, className: string, parent?: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  parent?.appendChild(e);
  return e;
}

/** HTML overlay: job card, timer, crate pips, fare meter and toasts. */
export class Hud {
  private readonly root = el('div', 'hud');
  private readonly objective: HTMLElement;
  private readonly distance: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly pips: HTMLElement;
  private readonly money: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly rainTag: HTMLElement;
  private readonly heatTag: HTMLElement;
  private readonly envBox: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly lockHint: HTMLElement;
  private readonly toasts: HTMLElement;
  private readonly offs: (() => void)[] = [];
  private readonly timeouts = new Set<number>();
  private pipCount = -1;

  constructor(
    bus: EventBus<GameEvents>,
    private readonly timing: HudTiming,
  ) {
    const card = el('div', 'hud-card', this.root);
    el('h3', '', card).textContent = 'Tomato run';
    this.objective = el('div', 'hud-objective', card);
    this.distance = el('div', 'hud-distance', card);

    const env = el('div', 'hud-env', this.root);
    this.envBox = env;
    this.clock = el('div', 'hud-clock', env);
    this.heatTag = el('div', 'hud-heat', env);
    this.rainTag = el('div', 'hud-rain', env);
    this.rainTag.textContent = 'RAIN +25% PAY';

    const top = el('div', 'hud-top', this.root);
    this.timer = el('div', 'hud-timer', top);
    this.pips = el('div', 'hud-pips', top);

    const fare = el('div', 'hud-fare', this.root);
    this.money = el('div', 'hud-money', fare);
    this.speed = el('div', 'hud-speed', fare);

    this.prompt = el('div', 'hud-prompt', this.root);
    this.lockHint = el('div', 'hud-lockhint', this.root);
    this.lockHint.textContent = 'Click to look around';
    this.lockHint.style.display = 'none';
    this.toasts = el('div', 'hud-toasts', this.root);
    document.body.appendChild(this.root);

    this.offs.push(
      bus.on('mission:loaded', (e) =>
        this.toast(
          `Loaded ${e.crates} crates → ${e.dropName} (${formatTime(e.timeLimit)})`,
          'info',
        ),
      ),
      bus.on('weather:rain', (e) =>
        this.toast(e.raining ? 'Rain started: less grip, +25% pay' : 'Rain stopped', 'info'),
      ),
      bus.on('heat:changed', (e) =>
        this.toast(
          e.heat === 0 ? 'Heat cleared' : `Wanted: ${e.name}`,
          e.heat === 0 ? 'good' : 'bad',
        ),
      ),
      bus.on('police:caught', (e) => this.toast(`Busted! Fine ${formatMoney(e.fine)}`, 'bad')),
      bus.on('signal:redLightRun', () => this.toast('You ran a red light!', 'bad')),
      bus.on('player:hint', (e) => this.toast(e.text, 'bad')),
      bus.on('mission:aborted', () => this.toast('Back at the market', 'info')),
      bus.on('mission:crateLost', (e) => this.toast(`Crate lost! ${e.remaining} left`, 'bad')),
      bus.on('mission:delivered', (e) =>
        this.toast(`Delivered! +${formatMoney(e.pay)} (${e.secondsLeft}s bonus time)`, 'good'),
      ),
      bus.on('mission:failed', (e) =>
        this.toast(
          e.reason === 'time' ? "Time's up! Load again at the market" : 'All crates lost!',
          'bad',
        ),
      ),
    );
  }

  /** "Click to look around" while the mouse is not captured. */
  setLockHint(visible: boolean): void {
    this.lockHint.style.display = visible ? 'block' : 'none';
  }

  /** Put an element (the minimap) under the clock and tags. */
  attach(element: HTMLElement): void {
    this.envBox.appendChild(element);
  }

  render(m: HudModel): void {
    this.set(this.objective, m.objective);
    this.set(this.distance, m.distance);
    this.set(this.timer, m.timer ?? '');
    this.timer.classList.toggle('urgent', m.urgent);
    this.set(this.clock, m.clock);
    this.set(this.heatTag, m.heat > 0 ? `HEAT ${m.heat}  ${m.heatName.toUpperCase()}` : '');
    this.heatTag.style.display = m.heat > 0 ? 'block' : 'none';
    this.set(this.prompt, m.prompt ?? '');
    this.prompt.style.display = m.prompt ? 'block' : 'none';
    this.rainTag.style.display = m.rain ? 'block' : 'none';
    this.set(this.money, m.money);
    this.set(this.speed, `${m.kmh} km/h`);
    this.renderPips(m.crates, m.capacity);
  }

  toast(text: string, kind: ToastKind): void {
    const t = el('div', `hud-toast ${kind}`, this.toasts);
    t.textContent = text;
    while (this.toasts.children.length > this.timing.maxToasts)
      this.toasts.firstElementChild?.remove();
    const fade = window.setTimeout(() => t.classList.add('fade'), this.timing.toastMs);
    const gone = window.setTimeout(() => {
      t.remove();
      this.timeouts.delete(fade);
      this.timeouts.delete(gone);
    }, this.timing.toastMs + this.timing.toastFadeMs);
    this.timeouts.add(fade);
    this.timeouts.add(gone);
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    this.timeouts.forEach((id) => window.clearTimeout(id));
    this.timeouts.clear();
    this.root.remove();
  }

  private set(target: HTMLElement, text: string): void {
    if (target.textContent !== text) target.textContent = text;
  }

  private renderPips(full: number, capacity: number): void {
    if (this.pips.children.length !== capacity) {
      this.pips.replaceChildren(...Array.from({ length: capacity }, () => el('div', 'hud-pip')));
      this.pipCount = -1;
    }
    if (full === this.pipCount) return;
    this.pipCount = full;
    Array.from(this.pips.children).forEach((p, i) => p.classList.toggle('full', i < full));
  }
}
