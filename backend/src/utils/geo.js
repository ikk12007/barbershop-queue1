'use strict';

const EARTH_RADIUS_M = 6371008.8; // IUGG mean radius

const toRad = (deg) => (deg * Math.PI) / 180;

/**
 * Great-circle distance in metres (Haversine). The API itself measures with PostGIS
 * (spheroidal, ST_DWithin); this pure version is the independent cross-check used by the
 * tests and anywhere a database round-trip is not wanted. A sphere and the WGS84 spheroid differ by up
 * to ~0.5 % (about 0.15 m at 30 m), which is why PostGIS stays the single source of truth for the cut-off.
 */
function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Point `meters` away from (lat,lng) along `bearingDeg` (0 = north). Spherical approximation. */
function destinationPoint(lat, lng, meters, bearingDeg) {
  const d = meters / EARTH_RADIUS_M;
  const brg = toRad(bearingDeg);
  const phi1 = toRad(lat);
  const lam1 = toRad(lng);
  const phi2 = Math.asin(Math.sin(phi1) * Math.cos(d) + Math.cos(phi1) * Math.sin(d) * Math.cos(brg));
  const lam2 = lam1 + Math.atan2(
    Math.sin(brg) * Math.sin(d) * Math.cos(phi1),
    Math.cos(d) - Math.sin(phi1) * Math.sin(phi2),
  );
  return { lat: (phi2 * 180) / Math.PI, lng: ((((lam2 * 180) / Math.PI) + 540) % 360) - 180 };
}

module.exports = { haversineMeters, destinationPoint, EARTH_RADIUS_M };
