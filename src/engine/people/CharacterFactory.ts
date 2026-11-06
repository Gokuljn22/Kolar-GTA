import type { Group } from 'three';
import type { HumanoidDef, PersonFrame, PersonSpec } from '../../core/humanoidTypes';
import { PeopleView } from './PeopleView';

/** Draws a set of people. Behaviour code only ever hands it frames: who is doing what, where. */
export interface PeopleRenderer {
  readonly group: Group;
  /** One frame per person, in the same order as the specs the renderer was made with. */
  update(frames: readonly PersonFrame[], dt: number): void;
  dispose(): void;
}

/**
 * The seam for swapping in real models later: a GLB-based factory can implement this same
 * interface (skinned meshes + AnimationMixer) without changing any behaviour code.
 */
export interface CharacterFactory {
  createPeople(specs: readonly PersonSpec[]): PeopleRenderer;
}

/** People built from boxes and tapered limbs, animated procedurally and drawn instanced. */
export class ProceduralCharacterFactory implements CharacterFactory {
  constructor(private readonly humanoid: HumanoidDef) {}

  createPeople(specs: readonly PersonSpec[]): PeopleRenderer {
    return new PeopleView(specs, this.humanoid);
  }
}
