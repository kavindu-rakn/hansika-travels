import type { LatLng } from './geo';

/** A place a visitor can pick for their trip. */
export interface Place extends LatLng {
  readonly id: string;
  readonly name: string;
}

/** Every planned trip starts and ends here: Bandaranaike International Airport, Katunayake. */
export const AIRPORT: Place = { id: 'airport', name: 'Airport', lat: 7.181, lon: 79.884 };

/**
 * Places a visitor can pick. Coordinates are approximate town centres (Yala is the national park
 * area). The list moves to the `places` table in D1 with the admin (AGENTS.md §5).
 */
export const PLACES: readonly Place[] = [
  { id: 'jaffna', name: 'Jaffna', lat: 9.661, lon: 80.026 },
  { id: 'anuradhapura', name: 'Anuradhapura', lat: 8.312, lon: 80.413 },
  { id: 'trincomalee', name: 'Trincomalee', lat: 8.587, lon: 81.215 },
  { id: 'sigiriya', name: 'Sigiriya', lat: 7.957, lon: 80.76 },
  { id: 'polonnaruwa', name: 'Polonnaruwa', lat: 7.94, lon: 81.019 },
  { id: 'kandy', name: 'Kandy', lat: 7.291, lon: 80.634 },
  { id: 'nuwara', name: 'Nuwara Eliya', lat: 6.95, lon: 80.789 },
  { id: 'ella', name: 'Ella', lat: 6.867, lon: 81.047 },
  { id: 'arugam', name: 'Arugam Bay', lat: 6.84, lon: 81.836 },
  { id: 'yala', name: 'Yala', lat: 6.37, lon: 81.45 },
  { id: 'galle', name: 'Galle', lat: 6.033, lon: 80.217 },
  { id: 'mirissa', name: 'Mirissa', lat: 5.948, lon: 80.456 },
  { id: 'colombo', name: 'Colombo', lat: 6.927, lon: 79.861 },
];

export const PLACE_IDS: ReadonlySet<string> = new Set(PLACES.map((place) => place.id));
