import type { PoliceDef } from '../../core/policeTypes';
import type { AudioHub } from './AudioHub';

const HALF = 0.5;
const SMOOTHING = 0.05;

/** Wailing siren: a tone swept up and down by a slow LFO. Louder when the chaser is close. */
export class SirenSound {
  private gain: GainNode | null = null;
  private nodes: AudioScheduledSourceNode[] = [];

  constructor(
    private readonly hub: AudioHub,
    private readonly def: PoliceDef['siren'],
  ) {}

  /** `distance` to the nearest chasing car, or null when there is no chase. */
  update(distance: number | null): void {
    const ctx = this.hub.context;
    if (!ctx) return;
    if (!this.gain) this.start(ctx);
    const volume = distance === null ? 0 : this.def.gain / (1 + distance / this.def.refDistance);
    this.gain?.gain.setTargetAtTime(volume, ctx.currentTime, SMOOTHING);
  }

  dispose(): void {
    this.nodes.forEach((n) => {
      n.stop();
      n.disconnect();
    });
    this.gain?.disconnect();
    this.nodes = [];
    this.gain = null;
  }

  private start(ctx: AudioContext): void {
    const d = this.def;
    const tone = ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.value = (d.loHz + d.hiHz) * HALF;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = d.sweepHz;
    const depth = ctx.createGain();
    depth.gain.value = (d.hiHz - d.loHz) * HALF;
    lfo.connect(depth).connect(tone.frequency);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    tone.connect(gain).connect(ctx.destination);
    tone.start();
    lfo.start();
    this.gain = gain;
    this.nodes = [tone, lfo];
  }
}
