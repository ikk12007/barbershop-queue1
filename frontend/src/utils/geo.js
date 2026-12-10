/** Business rule shared with the API (which enforces it): barbers are only shown within 30 km (30,000 m). */
export const PROXIMITY_RADIUS_M = 30_000;

const R = 6371008.8; // mean Earth radius, meters
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in meters (used for "did I move?" checks and the defensive radius filter). */
export function haversineMeters(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Last line of defence on the screen: even if a response ever contained a farther barber,
 * nobody beyond the radius is drawn or listed. Nearest first.
 */
export function withinRadius(barbers, radius = PROXIMITY_RADIUS_M) {
  return (barbers ?? [])
    .filter((b) => Number.isFinite(b?.distance_m) && b.distance_m <= radius)
    .sort((a, b) => a.distance_m - b.distance_m);
}
