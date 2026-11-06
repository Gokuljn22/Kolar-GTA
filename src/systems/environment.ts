import { clamp, lerp } from '../core/math';
import { lerpRgb, parseHex, scaleRgb, toHexInt } from '../core/color';
import type { EnvKey, EnvState, EnvironmentDef } from '../core/environmentTypes';

const HOURS_PER_DAY = 24;
/** Sun elevation (sin of angle) that counts as fully up/down for light strength. */
const HORIZON_GAIN = 5;

export function advanceHour(hour: number, dt: number, dayLength: number): number {
  return (hour + (dt / dayLength) * HOURS_PER_DAY) % HOURS_PER_DAY;
}

function bracket(keys: readonly EnvKey[], hour: number): [EnvKey, EnvKey, number] {
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1] as EnvKey;
    const b = keys[i] as EnvKey;
    if (hour <= b.h) return [a, b, b.h === a.h ? 0 : (hour - a.h) / (b.h - a.h)];
  }
  const last = keys[keys.length - 1] as EnvKey;
  return [last, last, 0];
}

/** Pure: sky, light and fog settings for an hour of day and rain amount (0..1). */
export function environmentAt(def: EnvironmentDef, hour: number, rain: number): EnvState {
  const [a, b, t] = bracket(def.keys, hour);
  const num = (x: number, y: number): number => lerp(x, y, t);
  const col = (x: string, y: string) => lerpRgb(parseHex(x), parseHex(y), t);

  const night = num(a.night, b.night);
  const angle = ((hour - def.sunriseHour) / def.daylightHours) * Math.PI;
  const dir: [number, number, number] = [-Math.cos(angle), Math.sin(angle), def.sunTilt];
  const len = Math.hypot(...dir);
  const sunDir: [number, number, number] = [dir[0] / len, dir[1] / len, dir[2] / len];

  const r = def.rain;
  const rainSky = scaleRgb(parseHex(r.skyColor), 1 - r.nightDim * night);
  const sky = lerpRgb(col(a.sky, b.sky), rainSky, r.skyMix * rain);

  return {
    hour,
    sky: toHexInt(sky),
    sunColor: toHexInt(col(a.sunColor, b.sunColor)),
    sunIntensity:
      num(a.sunIntensity, b.sunIntensity) *
      clamp(sunDir[1] * HORIZON_GAIN, 0, 1) *
      (1 - (1 - r.sunScale) * rain),
    ambientColor: toHexInt(col(a.ambientColor, b.ambientColor)),
    ambientIntensity:
      num(a.ambientIntensity, b.ambientIntensity) * (1 - (1 - r.ambientScale) * rain),
    moonIntensity: num(a.moonIntensity, b.moonIntensity) * clamp(-sunDir[1] * HORIZON_GAIN, 0, 1),
    night,
    sunDir,
    fogNear: def.fog.near,
    fogFar: lerp(def.fog.far, r.fogFar, rain),
  };
}
