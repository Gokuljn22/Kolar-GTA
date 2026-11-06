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

/**
 * Keyboard and mouse. The mouse is captured with the Pointer Lock API: click the game to lock,
 * then mouse movement turns the camera. The browser releases the lock itself on Esc.
 */
export class InputManager {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private locked = false;
  private lockLost = false;
  private lookX = 0;
  private lookY = 0;
  private wheel = 0;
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
  };
  private readonly onMove = (e: MouseEvent): void => {
    if (!this.locked) return;
    this.lookX += e.movementX;
    this.lookY += e.movementY;
  };
  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.locked) return;
    e.preventDefault();
    this.wheel += e.deltaY;
  };
  private readonly onLockChange = (): void => {
    const now = document.pointerLockElement === this.surface;
    if (this.locked && !now) this.lockLost = true;
    this.locked = now;
  };
  private readonly onClick = (): void => this.requestLock();

  constructor(
    private readonly map: ControlMap,
    private readonly surface: HTMLElement,
    private readonly target: Window = window,
  ) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
    target.addEventListener('mousemove', this.onMove);
    target.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('pointerlockchange', this.onLockChange);
    surface.addEventListener('click', this.onClick);
  }

  get isLocked(): boolean {
    return this.locked;
  }

  /** Capture the mouse. Browsers only allow this right after a click or key press. */
  requestLock(): void {
    if (this.locked) return;
    try {
      void Promise.resolve(this.surface.requestPointerLock()).catch(() => undefined);
    } catch {
      // Not allowed right now; the "Click to look around" hint stays up.
    }
  }

  /** Give the mouse back, e.g. when pausing. */
  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  /** True once if the lock was released since the last call (the player pressed Esc). */
  consumeLockLost(): boolean {
    const lost = this.lockLost;
    this.lockLost = false;
    return lost;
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

  /** Mouse movement and wheel scroll since the last call. */
  consumeLook(): { dx: number; dy: number; wheel: number } {
    const look = { dx: this.lookX, dy: this.lookY, wheel: this.wheel };
    this.lookX = this.lookY = this.wheel = 0;
    return look;
  }

  read(): DriveInput {
    return commandsFromKeys(this.held, this.map);
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.target.removeEventListener('mousemove', this.onMove);
    this.target.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.surface.removeEventListener('click', this.onClick);
    this.unlock();
    this.held.clear();
    this.pressed.clear();
  }
}
