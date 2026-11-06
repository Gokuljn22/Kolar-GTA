import { BufferGeometry, Matrix4 } from 'three';
import type { BodyShape, JointAngles, Look } from '../../core/humanoidTypes';
import { merge, paint, type HumanoidGeometry, type PartSpec } from './geometry';
import { makeSegments, NEUTRAL_SHAPE, type Skeleton } from './skeleton';

/** Does this person wear/show this part? Hair, clothes and accessories depend on their look. */
export function wears(part: PartSpec, look: Look): boolean {
  switch (part.id) {
    case 'hairShort':
      return look.hairStyle === 0;
    case 'hairLong':
      return look.hairStyle === 1;
    case 'hairBun':
      return look.hairStyle === 2;
    case 'moustache':
      return look.moustache;
    case 'bindi':
      return look.bindi;
    case 'bag':
      return look.bag;
    case 'kurta':
      return look.outfit === 'kurta';
    case 'sareeSkirt':
    case 'pallu':
      return look.outfit === 'saree';
    default:
      return true;
  }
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
  shape: BodyShape = NEUTRAL_SHAPE,
): BufferGeometry {
  const segments = makeSegments();
  skeleton.compute(body, pose, shape, 0, segments);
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
