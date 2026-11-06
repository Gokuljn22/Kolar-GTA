import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { AnimBlender } from '../src/core/anim';
import { phaseRate } from '../src/core/gait';
import type { PersonFrame } from '../src/core/humanoidTypes';
import { ProceduralCharacterFactory } from '../src/engine/people/CharacterFactory';
import { HeroAnimator, headTurn, heroSpec } from '../src/systems/people/hero';

const c = DEFS.character;
const anim = () => new HeroAnimator(c.anim, DEFS.humanoid.anim);

describe('hero animation state', () => {
  it('idle when still, walk at walking speed, run at running speed', () => {
    const a = anim();
    expect(a.step(0.016, true, 0)).toBe('idle');
    expect(a.step(0.016, true, c.walkSpeed)).toBe('walk');
    expect(a.step(0.016, true, c.runSpeed)).toBe('run');
    expect(c.walkSpeed).toBeLessThan(c.anim.runAbove);
    expect(c.runSpeed).toBeGreaterThan(c.anim.runAbove);
  });
  it('jump while airborne, then a short landing crouch, then back to locomotion', () => {
    const a = anim();
    expect(a.step(0.016, false, 2)).toBe('jump');
    expect(a.step(0.016, false, 2)).toBe('jump');
    expect(a.step(0.016, true, 2)).toBe('land');
    expect(a.step(0.1, true, 2)).toBe('land');
    expect(a.step(DEFS.humanoid.anim.landTime, true, 2)).toBe('walk');
  });
  it('climbing out of a vehicle plays the exit animation first', () => {
    const a = anim();
    a.trigger('exit');
    expect(a.step(0.2, true, 0)).toBe('exit');
    expect(a.step(DEFS.humanoid.anim.exitTime, true, 0)).toBe('idle');
  });
  it('speeding up from a walk to a run changes the pose smoothly, frame by frame', () => {
    const b = new AnimBlender(DEFS.humanoid);
    const g = DEFS.humanoid.gait;
    const dt = 1 / 60;
    let phase = 0;
    let prev = 0;
    let biggest = 0;
    for (let i = 0; i < 180; i++) {
      // Ramp from walking to running over one second, then hold.
      const speed =
        c.walkSpeed + (c.runSpeed - c.walkSpeed) * Math.min(1, Math.max(0, (i - 60) / 60));
      phase += phaseRate(speed, g, DEFS.humanoid.dims.hipY, 1, 1) * dt;
      const state = speed > c.anim.runAbove ? 'run' : 'walk';
      const hip = b.step(dt, state, phase, speed / g.refSpeed, 1).joints.hipL;
      if (i > 0) biggest = Math.max(biggest, Math.abs(hip - prev));
      prev = hip;
    }
    expect(biggest).toBeLessThan(0.25); // never a snap between frames
  });
});

describe('hero look', () => {
  it('is an average adult man with the configured face, hair and clothes', () => {
    const s = heroSpec(c.look, DEFS.people);
    expect(s.age).toBe('adult');
    expect(s.build).toBe('average');
    expect(s.look).toEqual(c.look);
    expect(s.shape.torsoW).toBe(1);
    expect(s.posture.stoop).toBe(0);
  });
  it('the head follows the camera a little, never past the limit', () => {
    expect(headTurn(0, 0.5, c.anim.headTurnMax, c.anim.headTurnShare)).toBeCloseTo(
      0.5 * c.anim.headTurnShare,
    );
    expect(headTurn(0, 3, c.anim.headTurnMax, c.anim.headTurnShare)).toBeCloseTo(
      c.anim.headTurnMax * c.anim.headTurnShare,
    );
    expect(headTurn(3, -3, c.anim.headTurnMax, c.anim.headTurnShare)).toBeCloseTo(
      0.283 * c.anim.headTurnShare,
      2,
    );
  });
  it('turns smoothly at 8 rad/s, not instantly', () => {
    expect(c.turnRate).toBeLessThanOrEqual(8);
  });
});

describe('hero through the shared renderer', () => {
  it('draws one person, and a jump lifts the whole body off the ground', () => {
    const view = new ProceduralCharacterFactory(DEFS.humanoid).createPeople([
      heroSpec(c.look, DEFS.people),
    ]);
    const frame = (lift: number): PersonFrame => ({
      x: 0,
      z: 0,
      heading: 0,
      state: 'idle',
      speed: 0,
      lookYaw: 0,
      detail: 2,
      lift,
    });
    const mesh = view.group.children[0] as unknown as {
      getMatrixAt: (i: number, m: Matrix4) => void;
    };
    const m = new Matrix4();
    view.update([frame(0)], 0.016);
    mesh.getMatrixAt(0, m);
    const low = new Vector3().setFromMatrixPosition(m).y;
    view.update([frame(1)], 0.016);
    mesh.getMatrixAt(0, m);
    expect(new Vector3().setFromMatrixPosition(m).y).toBeGreaterThan(low + 0.9);
    view.dispose();
  });
});
