import { offeredPlaces, type LabelSide } from '../../../places.config';
import { AIRPORT, type Place } from '../../domain/journey/places';
import { ROAD_NETWORK } from './roads';

export interface MapPlace extends Place {
  readonly label: LabelSide;
}

export { AIRPORT };

/**
 * The places on the map: the owner's list (places.config.ts), positioned at their town on the road
 * sketch. tests/unit/ui/island-map.test.ts fails the build for an id that is not on the sketch;
 * this throw is the same check, for anyone who skips the tests.
 */
export const PLACES: readonly MapPlace[] = offeredPlaces.map((place) => {
  const town = ROAD_NETWORK.nodes[place.id];
  if (town === undefined) {
    throw new Error(`places.config.ts: "${place.id}" is not a town in src/ui/map/roads.ts.`);
  }
  return { ...place, lat: town.lat, lon: town.lon };
});
