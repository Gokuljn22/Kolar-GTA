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
