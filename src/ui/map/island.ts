import type { LatLng } from '../../domain/journey/geo';

/**
 * PLACEHOLDER: a hand-simplified outline of Sri Lanka, good enough for the demo map. Before launch,
 * replace it with a simplified Natural Earth outline (public domain), credit the source in
 * CREDITS.md, and re-run tests/unit/ui/island-map.test.ts (AGENTS.md §7).
 *
 * Points run clockwise from the north coast of the Jaffna peninsula.
 */
export const COASTLINE: readonly LatLng[] = [
  { lat: 9.81, lon: 80.04 },
  { lat: 9.83, lon: 80.23 },
  { lat: 9.7, lon: 80.4 },
  { lat: 9.55, lon: 80.42 },
  { lat: 9.27, lon: 80.81 },
  { lat: 8.94, lon: 81.0 },
  { lat: 8.57, lon: 81.23 },
  { lat: 8.23, lon: 81.43 },
  { lat: 7.72, lon: 81.7 },
  { lat: 7.41, lon: 81.83 },
  { lat: 6.84, lon: 81.83 },
  { lat: 6.52, lon: 81.7 },
  { lat: 6.37, lon: 81.52 },
  { lat: 6.21, lon: 81.33 },
  { lat: 6.12, lon: 81.12 },
  { lat: 6.02, lon: 80.8 },
  { lat: 5.92, lon: 80.59 },
  { lat: 5.95, lon: 80.46 },
  { lat: 6.03, lon: 80.22 },
  { lat: 6.14, lon: 80.1 },
  { lat: 6.42, lon: 80.0 },
  { lat: 6.58, lon: 79.96 },
  { lat: 6.93, lon: 79.85 },
  { lat: 7.21, lon: 79.83 },
  { lat: 7.58, lon: 79.79 },
  { lat: 8.0, lon: 79.75 },
  { lat: 8.3, lon: 79.76 },
  { lat: 8.45, lon: 79.88 },
  { lat: 8.75, lon: 79.92 },
  { lat: 8.98, lon: 79.92 },
  { lat: 9.1, lon: 79.73 },
  { lat: 9.05, lon: 79.95 },
  { lat: 9.3, lon: 80.05 },
  { lat: 9.5, lon: 80.21 },
  { lat: 9.62, lon: 80.05 },
  { lat: 9.7, lon: 79.92 },
];
