import { clamp } from '../../core/math';
import type { AudioDef } from '../../core/audioTypes';
import type { AudioHub } from './AudioHub';

const NOISE_MIN_VOLUME = 0.2;
const THUMP_END_HZ = 25;

/** Crash = a burst of filtered noise plus a falling thump. Louder for harder impacts. */
export class CrashSound {
  private lastPlay = -Infinity;

  constructor(
    private readonly hub: AudioHub,
    private readonly def: AudioDef['crash'],
  ) {}

  play(impact: number): void {
    const ctx = this.hub.context;
    const d = this.def;
    if (!ctx || impact < d.minImpact || ctx.currentTime - this.lastPlay < d.minInterval) return;
    this.lastPlay = ctx.currentTime;
    const volume = clamp(impact / d.fullImpact, NOISE_MIN_VOLUME, 1);
    const now = ctx.currentTime;

    const length = Math.floor(ctx.sampleRate * d.duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = d.filterHz;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(d.gain * volume, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + d.duration);
    noise.connect(filter).connect(noiseGain).connect(ctx.destination);
    noise.start(now);
    noise.onended = () => noiseGain.disconnect();

    const thump = ctx.createOscillator();
    thump.frequency.setValueAtTime(d.thumpHz, now);
    thump.frequency.exponentialRampToValueAtTime(THUMP_END_HZ, now + d.duration);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(d.thumpGain * volume, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + d.duration);
    thump.connect(thumpGain).connect(ctx.destination);
    thump.start(now);
    thump.stop(now + d.duration);
    thump.onended = () => thumpGain.disconnect();
  }

  dispose(): void {
    this.lastPlay = -Infinity;
  }
}
