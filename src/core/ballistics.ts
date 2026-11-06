export interface FlyingBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/** Advance a thrown body one step under gravity. Returns true once it rests on the floor. */
export function stepBody(b: FlyingBody, dt: number, gravity: number, floorY: number): boolean {
  if (b.y <= floorY && b.vy <= 0) return true;
  b.vy -= gravity * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  if (b.y <= floorY) {
    b.y = floorY;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    return true;
  }
  return false;
}
