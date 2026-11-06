import type { DriveInput } from '../core/vehicleTypes';

export type Command =
  | 'throttle'
  | 'brake'
  | 'left'
  | 'right'
  | 'handbrake'
  | 'horn'
  | 'rain'
  | 'pause'
  | 'run'
  | 'enter'
  | 'debug';
export type ControlMap = Record<Command, readonly string[]>;

/** Pure: turn the set of held key codes into drive commands. */
export function commandsFromKeys(held: ReadonlySet<string>, map: ControlMap): DriveInput {
  const on = (c: Command): boolean => map[c].some((k) => held.has(k));
  return {
    steer: (on('left') ? 1 : 0) - (on('right') ? 1 : 0),
    thr: on('throttle'),
    brk: on('brake'),
    hb: on('handbrake'),
  };
}

export class InputManager {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private pointerDown = false;
  private dragX = 0;
  private dragY = 0;
  private readonly onDown = (e: KeyboardEvent): void => {
    if (Object.values(this.map).some((keys) => keys.includes(e.code))) e.preventDefault();
    if (!e.repeat) this.pressed.add(e.code);
    this.held.add(e.code);
  };
  private readonly onUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };
  private readonly onBlur = (): void => {
    this.held.clear();
    this.pressed.clear();
    this.pointerDown = false;
  };
  private readonly onPointerDown = (): void => {
    this.pointerDown = true;
  };
  private readonly onPointerUp = (): void => {
    this.pointerDown = false;
  };
  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.dragX += e.movementX;
    this.dragY += e.movementY;
  };

  constructor(
    private readonly map: ControlMap,
    private readonly target: Window = window,
  ) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
    target.addEventListener('pointerdown', this.onPointerDown);
    target.addEventListener('pointerup', this.onPointerUp);
    target.addEventListener('pointermove', this.onPointerMove);
  }

  /** True once per key press (not while held). */
  consumePress(command: Command): boolean {
    const keys = this.map[command];
    const hit = keys.some((k) => this.pressed.has(k));
    keys.forEach((k) => this.pressed.delete(k));
    return hit;
  }

  isHeld(command: Command): boolean {
    return this.map[command].some((k) => this.held.has(k));
  }

  /** Mouse movement while a button is held, since the last call. */
  consumeDrag(): { dx: number; dy: number; active: boolean } {
    const d = { dx: this.dragX, dy: this.dragY, active: this.pointerDown };
    this.dragX = 0;
    this.dragY = 0;
    return d;
  }

  read(): DriveInput {
    return commandsFromKeys(this.held, this.map);
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.target.removeEventListener('pointerdown', this.onPointerDown);
    this.target.removeEventListener('pointerup', this.onPointerUp);
    this.target.removeEventListener('pointermove', this.onPointerMove);
    this.held.clear();
    this.pressed.clear();
  }
}
