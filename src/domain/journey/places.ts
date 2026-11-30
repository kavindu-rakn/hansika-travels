import type { LatLng } from './geo';

/** A place a visitor can pick for their trip. */
export interface Place extends LatLng {
  readonly id: string;
  readonly name: string;
}

/** Every planned trip starts and ends here: Bandaranaike International Airport, Katunayake. */
export const AIRPORT: Place = { id: 'airport', name: 'Airport', lat: 7.181, lon: 79.884 };
