import type { AudioDef } from '../core/audioTypes';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/missionTypes';
import type { HornDef } from '../core/trafficTypes';
import { AudioHub } from '../engine/audio/AudioHub';
import { CrashSound } from '../engine/audio/CrashSound';
import { EngineSound } from '../engine/audio/EngineSound';
import { HornSound } from '../engine/audio/HornSound';
import { SirenSound } from '../engine/audio/SirenSound';
import type { PoliceDef } from '../core/policeTypes';

/** All game audio: engine drone, horns (player + traffic by distance) and crashes. */
export class AudioDirector {
  private readonly hub = new AudioHub();
  private readonly engine: EngineSound;
  private readonly horn: HornSound;
  private readonly crash: CrashSound;
  private readonly siren: SirenSound;
  private readonly offs: (() => void)[];

  constructor(
    bus: EventBus<GameEvents>,
    audio: AudioDef,
    private readonly hornDef: HornDef,
    private readonly listener: () => { x: number; z: number },
    sirenDef: PoliceDef['siren'],
    private readonly chaserDistance: () => number | null,
  ) {
    this.engine = new EngineSound(this.hub, audio.engine);
    this.horn = new HornSound(this.hub, hornDef);
    this.crash = new CrashSound(this.hub, audio.crash);
    this.siren = new SirenSound(this.hub, sirenDef);
    this.offs = [
      bus.on('horn:honked', (e) => this.onHorn(e)),
      bus.on('vehicle:crashed', (e) => this.crash.play(e.impact)),
    ];
  }

  update(speed: number, maxSpeed: number, active: boolean): void {
    this.engine.update(speed, maxSpeed, active);
    this.siren.update(this.chaserDistance());
  }

  setPaused(paused: boolean): void {
    if (paused) this.hub.suspend();
    else this.hub.resume();
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    this.engine.dispose();
    this.horn.dispose();
    this.crash.dispose();
    this.siren.dispose();
    this.hub.dispose();
  }

  private onHorn(e: GameEvents['horn:honked']): void {
    if (e.source === 'player') {
      this.horn.play(1, 1);
      return;
    }
    const me = this.listener();
    const distance = Math.hypot(e.x - me.x, e.z - me.z);
    this.horn.play(this.hornDef.trafficPitch, 1 / (1 + distance / this.hornDef.refDistance));
  }
}
