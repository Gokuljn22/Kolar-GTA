import { clamp } from '../../core/math';
import type { AudioDef } from '../../core/audioTypes';
import type { AudioHub } from './AudioHub';

/** Looping engine drone whose pitch and loudness follow vehicle speed. */
export class EngineSound {
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;

  constructor(
    private readonly hub: AudioHub,
    private readonly def: AudioDef['engine'],
  ) {}

  update(speed: number, maxSpeed: number, active: boolean): void {
    const ctx = this.hub.context;
    if (!ctx) return;
    if (!this.osc || !this.gain) this.start(ctx);
    const d = this.def;
    const t = clamp(speed / maxSpeed, 0, 1);
    this.osc?.frequency.setTargetAtTime(
      d.idleHz + speed * d.hzPerMps,
      ctx.currentTime,
      d.smoothing,
    );
    this.gain?.gain.setTargetAtTime(
      active ? d.idleGain + t * (d.maxGain - d.idleGain) : 0,
      ctx.currentTime,
      d.smoothing,
    );
  }

  dispose(): void {
    this.osc?.stop();
    this.osc?.disconnect();
    this.gain?.disconnect();
    this.osc = null;
    this.gain = null;
  }

  private start(ctx: AudioContext): void {
    const osc = ctx.createOscillator();
    osc.type = this.def.waveform;
    osc.frequency.value = this.def.idleHz;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.def.filterHz;
    const gain = ctx.createGain();
    gain.gain.value = this.def.idleGain;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    this.osc = osc;
    this.gain = gain;
  }
}
