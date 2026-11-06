import { advanceHour } from './environment';

/** Game hour of day (0..24). One full day takes `dayLength` real seconds. */
export class DayClock {
  hour: number;

  constructor(
    private readonly dayLength: number,
    startHour: number,
  ) {
    this.hour = startHour;
  }

  update(dt: number): void {
    this.hour = advanceHour(this.hour, dt, this.dayLength);
  }

  dispose(): void {
    this.hour = 0;
  }
}
