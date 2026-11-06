export interface AudioDef {
  engine: {
    waveform: 'sine' | 'square' | 'sawtooth' | 'triangle';
    idleHz: number;
    hzPerMps: number;
    filterHz: number;
    idleGain: number;
    maxGain: number;
    smoothing: number;
  };
  crash: {
    minImpact: number;
    fullImpact: number;
    minInterval: number;
    duration: number;
    gain: number;
    filterHz: number;
    thumpHz: number;
    thumpGain: number;
  };
}
