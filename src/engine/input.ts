import type { DriveInput } from '../core/vehicleTypes';

export type Command = 'throttle' | 'brake' | 'left' | 'right' | 'handbrake';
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
  private readonly onDown = (e: KeyboardEvent): void => {
    if (Object.values(this.map).some((keys) => keys.includes(e.code))) e.preventDefault();
    this.held.add(e.code);
  };
  private readonly onUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };
  private readonly onBlur = (): void => this.held.clear();

  constructor(
    private readonly map: ControlMap,
    private readonly target: Window = window,
  ) {
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
  }

  read(): DriveInput {
    return commandsFromKeys(this.held, this.map);
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.held.clear();
  }
}
