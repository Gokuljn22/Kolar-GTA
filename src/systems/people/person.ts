import type {
  AgeGroup,
  BodyShape,
  BuildType,
  Look,
  Outfit,
  PersonSpec,
} from '../../core/humanoidTypes';
import type { PeopleDef } from '../../core/peopleDefTypes';

const OUTFITS: readonly Outfit[] = ['shirt', 'kurta', 'saree'];

export interface PersonRequest {
  age?: AgeGroup;
  female?: boolean;
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length] as T;
}

/** Pick an index with the given weights. */
function weighted(rng: () => number, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i] as number;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

const between = (rng: () => number, r: readonly number[]): number =>
  (r[0] ?? 0) + rng() * ((r[1] ?? 0) - (r[0] ?? 0));

/**
 * Pure: make one person. Children are 0.6 of adult height with a bigger head, elderly people
 * stoop and take short steps, builds change the torso and hips (not the whole model), adult
 * height varies by +-8%, and clothes come from an Indian palette (shirts, kurtas, sarees).
 */
export function makePerson(rng: () => number, def: PeopleDef, req: PersonRequest = {}): PersonSpec {
  const age: AgeGroup = req.age ?? pick(rng, ['adult', 'adult', 'adult', 'elderly'] as const);
  const female = req.female ?? rng() < 0.45;
  const ageDef = def.ages[age];
  const build: BuildType = pick(rng, ageDef.builds);
  const shape: BodyShape = { ...def.builds[build], headScale: ageDef.headScale };

  const child = age === 'child';
  const odds = child
    ? female
      ? def.outfits.childFemale
      : def.outfits.childMale
    : female
      ? def.outfits.female
      : def.outfits.male;
  const outfit = OUTFITS[weighted(rng, odds)] as Outfit;

  const hairStyle: Look['hairStyle'] =
    female && !child ? (weighted(rng, def.womenHair) as 0 | 1 | 2) : female ? 1 : 0;
  const look: Look = {
    skin: pick(rng, def.skins),
    shirt: pick(rng, def.shirts),
    pants: pick(rng, def.pants),
    hair: pick(rng, ageDef.hairs),
    accent: pick(rng, def.accents),
    hairStyle,
    outfit,
    moustache: !female && !child && rng() < def.moustacheChance,
    bindi: female && !child && rng() < def.bindiChance,
    bag: false,
  };
  return {
    age,
    build,
    female,
    look,
    height: between(rng, ageDef.height),
    shape,
    posture: { ...ageDef.posture },
  };
}

/** Pure: collision radius (m) of a person. Smaller for children, wider for heavy builds. */
export function bodyRadius(spec: PersonSpec, base: number): number {
  return base * Math.max(0.6, spec.height) * Math.max(1, spec.shape.hipW);
}

/** Pure: walking-speed multiplier for an age (children are a little slower, elderly much slower). */
export const speedFactor = (spec: PersonSpec, def: PeopleDef): number => def.ages[spec.age].speed;
