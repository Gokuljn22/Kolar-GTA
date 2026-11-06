import { BufferGeometry, Matrix4 } from 'three';
import type { JointAngles, Look } from '../../core/humanoidTypes';
import { merge, paint, type HumanoidGeometry, type PartSpec } from './geometry';
import { makeSegments, type Skeleton } from './skeleton';

/** Does this person wear/show this part? Long hair and dresses go together. */
export function wears(part: PartSpec, look: Look): boolean {
  if (part.id === 'hairShort') return look.hairStyle === 0;
  if (part.id === 'hairLong' || part.id === 'dress') return look.hairStyle === 1;
  return true;
}

/**
 * Freeze a person in a pose into ONE vertex-coloured geometry (one draw call). Used for
 * drivers and riders, who do not animate their joints.
 */
export function bakeHumanoid(
  parts: HumanoidGeometry,
  skeleton: Skeleton,
  look: Look,
  pose: JointAngles,
  body: Matrix4,
): BufferGeometry {
  const segments = makeSegments();
  skeleton.compute(body, pose, segments);
  const pieces: BufferGeometry[] = [];
  for (const part of parts.parts) {
    if (!wears(part, look)) continue;
    for (const key of part.segments) {
      const g = part.geometry.clone().applyMatrix4(segments[key]);
      pieces.push(part.zone === 'detail' ? g : paint(g, look[part.zone]));
    }
  }
  return merge(pieces);
}
