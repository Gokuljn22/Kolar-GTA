import type { AgeGroup, BodyShape, BuildType, Posture } from './humanoidTypes';

export interface AgeDef {
  /** [min, max] height multiplier (1 = 1.75 m). */
  height: number[];
  headScale: number;
  posture: Posture;
  /** Multiplier on walking speed. */
  speed: number;
  /** Hair colours for this age (elderly are grey). */
  hairs: string[];
  builds: BuildType[];
}

/** Everything that makes people look different: ages, builds, palettes and clothing odds. */
export interface PeopleDef {
  ages: Record<AgeGroup, AgeDef>;
  builds: Record<BuildType, Omit<BodyShape, 'headScale'>>;
  skins: string[];
  shirts: string[];
  pants: string[];
  /** Saree and sash colours. */
  accents: string[];
  hairs: string[];
  /** Chance an adult man has a moustache; a woman a bindi. */
  moustacheChance: number;
  bindiChance: number;
  /** Outfit odds [shirt, kurta, saree] for men, women and children. */
  outfits: { male: number[]; female: number[]; childMale: number[]; childFemale: number[] };
  /** Chance of hair style [short, long, bun] for women. */
  womenHair: number[];
  /** Body radius (m) of an average adult; scaled by height and build. */
  radius: number;
}
