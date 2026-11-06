import { clamp } from '../core/math';

export interface MouseConfig {
  readonly sensitivity: number;
  readonly sensitivityMin: number;
  readonly sensitivityMax: number;
  readonly sensitivityStep: number;
  readonly invertY: boolean;
  readonly storageKey: string;
}

/** Mouse-look settings the player can change at runtime. Sensitivity is remembered between visits. */
export class MouseSettings {
  sensitivity: number;
  invertY: boolean;

  constructor(private readonly cfg: MouseConfig) {
    this.invertY = cfg.invertY;
    this.sensitivity = this.restore() ?? cfg.sensitivity;
  }

  setSensitivity(value: number): void {
    this.sensitivity = clamp(value, this.cfg.sensitivityMin, this.cfg.sensitivityMax);
    try {
      localStorage.setItem(this.cfg.storageKey, String(this.sensitivity));
    } catch {
      // Storage can be blocked (private window); the setting then lasts for this visit only.
    }
  }

  private restore(): number | null {
    try {
      const saved = Number(localStorage.getItem(this.cfg.storageKey));
      return saved > 0 ? clamp(saved, this.cfg.sensitivityMin, this.cfg.sensitivityMax) : null;
    } catch {
      return null;
    }
  }
}
