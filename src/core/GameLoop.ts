export interface LoopConfig {
  /** Fixed simulation step in seconds (1/60). */
  readonly step: number;
  /** Max frame time accepted, to avoid a spiral of death after tab switches. */
  readonly maxFrame: number;
}

/** Fixed-timestep loop with render interpolation. Drive it by calling frame(dt). */
export class GameLoop {
  private accumulator = 0;

  constructor(
    private readonly config: LoopConfig,
    private readonly update: (step: number) => void,
    private readonly render: (alpha: number) => void,
  ) {}

  frame(frameSeconds: number): void {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), this.config.maxFrame);
    while (this.accumulator >= this.config.step) {
      this.update(this.config.step);
      this.accumulator -= this.config.step;
    }
    this.render(this.accumulator / this.config.step);
  }

  dispose(): void {
    this.accumulator = 0;
  }
}
