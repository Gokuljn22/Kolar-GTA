const SECONDS_PER_MINUTE = 60;
const MPS_TO_KMH = 3.6;
const METRES_PER_KM = 1000;

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / SECONDS_PER_MINUTE);
  return `${m}:${String(s % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

export const formatKmh = (metresPerSecond: number): number =>
  Math.round(metresPerSecond * MPS_TO_KMH);

export const formatMoney = (rupees: number): string => `₹${Math.round(rupees)}`;

export function formatDistance(metres: number): string {
  return metres >= METRES_PER_KM
    ? `${(metres / METRES_PER_KM).toFixed(1)} km`
    : `${Math.round(metres)} m`;
}

const HOURS_PER_HALF_DAY = 12;

/** 24 h float -> "7:30 AM". */
export function formatClock(hour: number): string {
  const total = Math.floor(hour * SECONDS_PER_MINUTE) % (24 * SECONDS_PER_MINUTE);
  const h = Math.floor(total / SECONDS_PER_MINUTE);
  const m = total % SECONDS_PER_MINUTE;
  const h12 = h % HOURS_PER_HALF_DAY === 0 ? HOURS_PER_HALF_DAY : h % HOURS_PER_HALF_DAY;
  return `${h12}:${String(m).padStart(2, '0')} ${h < HOURS_PER_HALF_DAY ? 'AM' : 'PM'}`;
}

const THOUSAND = 1000;

/** Text for the F3 overlay. */
export function formatDebug(fps: number, calls: number, triangles: number): string {
  const tris = triangles >= THOUSAND ? `${(triangles / THOUSAND).toFixed(1)}k` : String(triangles);
  return `FPS ${Math.round(fps)}  |  draw calls ${calls}  |  triangles ${tris}`;
}
