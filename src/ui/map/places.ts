import { AIRPORT, PLACES as DOMAIN_PLACES, type Place } from '../../domain/journey/places';

/** Which side of its pin a place name is written on, so labels do not collide. */
type LabelSide = 'left' | 'right' | 'below';

export interface MapPlace extends Place {
  readonly label: LabelSide;
}

const LABEL_SIDES: Readonly<Record<string, LabelSide>> = {
  jaffna: 'right',
  anuradhapura: 'left',
  trincomalee: 'right',
  sigiriya: 'left',
  polonnaruwa: 'right',
  kandy: 'left',
  nuwara: 'left',
  ella: 'right',
  arugam: 'right',
  yala: 'right',
  galle: 'left',
  mirissa: 'below',
  colombo: 'left',
};

export { AIRPORT };

/** The places on the map, with where each label goes. */
export const PLACES: readonly MapPlace[] = DOMAIN_PLACES.map((place) => ({
  ...place,
  label: LABEL_SIDES[place.id] ?? 'right',
}));
