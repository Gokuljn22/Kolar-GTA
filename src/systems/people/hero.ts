import type { CharacterDef } from '../../core/characterTypes';
import type { AnimDef, AnimState, Look, PersonSpec } from '../../core/humanoidTypes';
import type { PeopleDef } from '../../core/peopleDefTypes';
import { clamp, wrapAngle } from '../../core/math';

/** The main character as a PersonSpec: an average adult man with the configured look. */
export function heroSpec(look: Look, people: PeopleDef): PersonSpec {
  return {
    age: 'adult',
    build: 'average',
    female: false,
    look,
    height: 1,
    shape: { ...people.builds.average, headScale: people.ages.adult.headScale },
    posture: { ...people.ages.adult.posture },
  };
}

/**
 * Picks the animation state for the player on foot: idle, walk or run by speed (the crossfade
 * makes the change smooth), jump while airborne, a short landing crouch, and the climb out of a
 * vehicle.
 */
export class HeroAnimator {
  private airborne = false;
  private forced: AnimState | null = null;
  private left = 0;

  constructor(
    private readonly def: CharacterDef['anim'],
    private readonly times: Pick<AnimDef, 'landTime' | 'exitTime'>,
  ) {}

  /** Play a short one-off animation, e.g. 'exit' right after getting out of a vehicle. */
  trigger(state: 'exit' | 'land'): void {
    this.forced = state;
    this.left = state === 'exit' ? this.times.exitTime : this.times.landTime;
  }

  step(dt: number, grounded: boolean, speed: number): AnimState {
    if (!grounded) {
      this.airborne = true;
      this.forced = null;
      return 'jump';
    }
    if (this.airborne) {
      this.airborne = false;
      this.trigger('land');
    }
    if (this.forced) {
      this.left -= dt;
      if (this.left > 0) return this.forced;
      this.forced = null;
    }
    if (speed < this.def.idleBelow) return 'idle';
    return speed < this.def.runAbove ? 'walk' : 'run';
  }
}

/** Pure: how far the head turns toward where the camera looks, limited so the neck stays natural. */
export function headTurn(
  bodyHeading: number,
  cameraYaw: number,
  max: number,
  share: number,
): number {
  return clamp(wrapAngle(cameraYaw - bodyHeading), -max, max) * share;
}
