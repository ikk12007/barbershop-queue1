/**
 * Build turn-by-turn GPS navigation URLs for customers to find a barber's shop.
 */
export function googleMapsDirUrl(destLat, destLng, originLat = null, originLng = null) {
  if (destLat == null || destLng == null) return '';
  const params = new URLSearchParams({
    api: '1',
    destination: `${Number(destLat)},${Number(destLng)}`,
    travelmode: 'driving',
  });
  if (originLat != null && originLng != null) {
    params.set('origin', `${Number(originLat)},${Number(originLng)}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function openDirections(destLat, destLng, originLat = null, originLng = null) {
  const url = googleMapsDirUrl(destLat, destLng, originLat, originLng);
  if (!url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
