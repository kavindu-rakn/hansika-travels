/** A point on the Earth's surface in decimal degrees. */
export interface LatLng {
  readonly lat: number;
  readonly lon: number;
}

const KM_PER_DEGREE = 111.32;
const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * Straight-line distance in kilometres, using an equirectangular approximation. Across an island
 * the size of Sri Lanka the error is well under one per cent, which is plenty for ordering stops.
 */
export function distanceKm(a: LatLng, b: LatLng): number {
  const meanLat = ((a.lat + b.lat) / 2) * RADIANS_PER_DEGREE;
  const east = (b.lon - a.lon) * Math.cos(meanLat);
  const north = b.lat - a.lat;
  return Math.hypot(east, north) * KM_PER_DEGREE;
}
