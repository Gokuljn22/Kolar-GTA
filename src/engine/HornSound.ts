import type { HornDef } from '../core/trafficTypes';

/** Generated horn: two detuned oscillators through a low-pass filter. No audio files. */
export class HornSound {
  private ctx: AudioContext | null = null;

  constructor(private readonly def: HornDef) {}

  /** `pitch` scales the frequencies; `volume` is 0..1. */
  play(pitch: number, volume: number): void {
    const ctx = this.context();
    if (!ctx || volume <= 0) return;
    void ctx.resume();
    const d = this.def;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(d.gain * volume, now + d.attack);
    gain.gain.setValueAtTime(d.gain * volume, now + d.duration - d.release);
    gain.gain.linearRampToValueAtTime(0, now + d.duration);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = d.filterHz;
    filter.connect(gain).connect(ctx.destination);
    for (const f of d.freqs) {
      const osc = ctx.createOscillator();
      osc.type = d.waveform;
      osc.frequency.value = f * pitch;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + d.duration);
      osc.onended = () => osc.disconnect();
    }
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }

  /** Created on first use so the browser allows it (needs a user gesture). */
  private context(): AudioContext | null {
    if (!this.ctx && typeof AudioContext !== 'undefined') this.ctx = new AudioContext();
    return this.ctx;
  }
}
