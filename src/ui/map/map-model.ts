import { hillContours, project, scaleAbout, smoothPath, type Point } from './geometry';
import { COASTLINE } from './island';
import { AIRPORT, PLACES, type MapPlace } from './places';

/** Everything the island map draws, precomputed at build time so the page ships plain SVG. */
export interface MapModel {
  readonly viewBox: string;
  readonly frame: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  /** Map units per "size step": strokes, dots and labels scale with it. */
  readonly scale: number;
  readonly labelSize: number;
  readonly coast: string;
  readonly depthLines: readonly {
    readonly d: string;
    readonly dash: string;
    readonly opacity: number;
  }[];
  readonly contours: readonly {
    readonly d: string;
    readonly fillOpacity: number;
    readonly width: number;
  }[];
  readonly airport: { readonly x: number; readonly y: number };
  readonly pins: readonly MapPin[];
}

interface MapPin {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly labelX: number;
  readonly labelY: number;
  readonly anchor: 'start' | 'end' | 'middle';
}

const VIEW = { x: -30, y: -15, width: 345, height: 430 } as const;
const SCALE = 1.15;
const LABEL_SIZE = 12;
const DEPTH_CENTRE: Point = [130, 215];

function pinFor(place: MapPlace): MapPin {
  const [x, y] = project(place);
  const offsets = {
    left: { dx: -7 * SCALE, dy: 3.6 * SCALE, anchor: 'end' },
    right: { dx: 7 * SCALE, dy: 3.6 * SCALE, anchor: 'start' },
    below: { dx: 0, dy: 15 * SCALE, anchor: 'middle' },
  } as const;
  const { dx, dy, anchor } = offsets[place.label];
  return { id: place.id, name: place.name, x, y, labelX: x + dx, labelY: y + dy, anchor };
}

export function buildMapModel(): MapModel {
  const coast = COASTLINE.map(project);
  const [airportX, airportY] = project(AIRPORT);
  return {
    viewBox: `${String(VIEW.x)} ${String(VIEW.y)} ${String(VIEW.width)} ${String(VIEW.height)}`,
    frame: VIEW,
    scale: SCALE,
    labelSize: LABEL_SIZE,
    coast: smoothPath(coast, true),
    depthLines: [
      { factor: 1.3, dash: '1.5 4', opacity: 0.35 },
      { factor: 1.17, dash: '3 3', opacity: 0.5 },
      { factor: 1.07, dash: '5 3', opacity: 0.65 },
    ].map(({ factor, dash, opacity }) => ({
      d: smoothPath(scaleAbout(coast, DEPTH_CENTRE, factor), true),
      dash,
      opacity,
    })),
    contours: hillContours().map((ring, i) => ({
      d: smoothPath(ring, true),
      fillOpacity: i === 0 ? 0.05 : i === 5 ? 0.14 : 0,
      width: (i % 2 === 1 ? 0.55 : 0.9) * SCALE,
    })),
    airport: { x: airportX, y: airportY },
    pins: PLACES.map(pinFor),
  };
}
