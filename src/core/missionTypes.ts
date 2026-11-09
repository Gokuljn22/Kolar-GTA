export interface RingDef {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly color: string;
}

export interface MissionDef {
  readonly crates: number;
  /** Must be slower than this (m/s) inside a ring to load or deliver. */
  readonly stopSpeed: number;
  /** Impact speed (m/s) above which a crate is lost. */
  readonly crashSpeed: number;
  /** Seconds between crate losses, so one crash drops one crate. */
  readonly crashCooldown: number;
  readonly timer: { readonly speed: number; readonly base: number; readonly urgentBelow: number };
  readonly pay: {
    readonly perCrate: number;
    readonly perSecond: number;
    /** Extra fraction of pay while it rains (0.25 = +25%). */
    readonly rainBonus: number;
  };
  /** Where "Back to market" puts the auto. */
  readonly respawn: { readonly x: number; readonly z: number; readonly headingDeg: number };
  readonly pickup: RingDef;
  readonly drops: readonly RingDef[];
  readonly ring: {
    readonly tube: number;
    readonly beamHeight: number;
    readonly beamOpacity: number;
    readonly pulseSpeed: number;
    readonly pulseAmount: number;
    readonly lift: number;
  };
  readonly crate: { readonly size: number; readonly color: string };
  /** Crate positions on the rack, relative to the auto origin. */
  readonly slots: readonly (readonly number[])[];
  readonly fly: {
    readonly upSpeed: number;
    readonly sideSpeed: number;
    readonly backSpeed: number;
    readonly gravity: number;
    readonly spin: number;
    readonly restTime: number;
  };
  readonly arrow: {
    readonly height: number;
    readonly length: number;
    readonly width: number;
    readonly color: string;
    readonly bob: number;
    readonly bobSpeed: number;
  };
}

export type MissionPhase = 'pickup' | 'delivering';

export interface CarSample {
  readonly x: number;
  readonly z: number;
  readonly speed: number;
}

export interface MissionSnapshot {
  readonly phase: MissionPhase;
  readonly crates: number;
  readonly timeLeft: number;
  readonly target: RingDef;
}

export interface GameEvents {
  'mission:loaded': { crates: number; dropName: string; timeLimit: number };
  'mission:crateLost': { remaining: number };
  'mission:delivered': { crates: number; secondsLeft: number; pay: number };
  'mission:failed': { reason: 'time' | 'crates' };
  'money:changed': { money: number };
  'mission:aborted': Record<string, never>;
  'weather:rain': { raining: boolean };
  'vehicle:crashed': { impact: number; x: number; z: number };
  'player:mode': { mode: 'driving' | 'walking'; vehicle: string | null };
  'player:hint': { text: string };
  'ped:knocked': { x: number; z: number; speed: number };
  'signal:redLightRun': { x: number; z: number };
  'police:rammed': { x: number; z: number };
  'police:caught': { fine: number; heat: number };
  'heat:changed': { heat: number; name: string };
  'horn:honked': { x: number; z: number; source: 'player' | 'traffic' };
}

export interface MoneyStorage {
  load(): Promise<number>;
  save(money: number): Promise<void>;
}
