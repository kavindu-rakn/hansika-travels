import type { LatLng } from '../../domain/journey/geo';

/** Which side of its pin a place name is written on, so labels do not collide. */
type LabelSide = 'left' | 'right' | 'below';

export interface MapPlace extends LatLng {
  readonly id: string;
  readonly name: string;
  readonly label: LabelSide;
}

/** Every planned trip starts and ends here: Bandaranaike International Airport, Katunayake. */
export const AIRPORT: LatLng & { readonly id: string; readonly name: string } = {
  id: 'airport',
  name: 'Airport',
  lat: 7.181,
  lon: 79.884,
};

/**
 * Places a visitor can pick on the map. Coordinates are approximate town centres (Yala is the
 * national park area). The list moves to the `places` table in D1 with the admin (AGENTS.md §5).
 */
export const PLACES: readonly MapPlace[] = [
  { id: 'jaffna', name: 'Jaffna', lat: 9.661, lon: 80.026, label: 'right' },
  { id: 'anuradhapura', name: 'Anuradhapura', lat: 8.312, lon: 80.413, label: 'left' },
  { id: 'trincomalee', name: 'Trincomalee', lat: 8.587, lon: 81.215, label: 'right' },
  { id: 'sigiriya', name: 'Sigiriya', lat: 7.957, lon: 80.76, label: 'left' },
  { id: 'polonnaruwa', name: 'Polonnaruwa', lat: 7.94, lon: 81.019, label: 'right' },
  { id: 'kandy', name: 'Kandy', lat: 7.291, lon: 80.634, label: 'left' },
  { id: 'nuwara', name: 'Nuwara Eliya', lat: 6.95, lon: 80.789, label: 'left' },
  { id: 'ella', name: 'Ella', lat: 6.867, lon: 81.047, label: 'right' },
  { id: 'arugam', name: 'Arugam Bay', lat: 6.84, lon: 81.836, label: 'right' },
  { id: 'yala', name: 'Yala', lat: 6.37, lon: 81.45, label: 'right' },
  { id: 'galle', name: 'Galle', lat: 6.033, lon: 80.217, label: 'left' },
  { id: 'mirissa', name: 'Mirissa', lat: 5.948, lon: 80.456, label: 'below' },
  { id: 'colombo', name: 'Colombo', lat: 6.927, lon: 79.861, label: 'left' },
];
