import { describe, expect, it } from 'vitest';
import { offeredPlaces } from '../../../places.config';
import { createRoadGraph } from '../../../src/domain/journey/road-graph';
import { planRoundTrip } from '../../../src/domain/journey/round-trip';
import {
  cutCorners,
  project,
  routeLine,
  separateRepeats,
  type Point,
} from '../../../src/ui/map/geometry';
import { onLand as insideIsland } from '../../../src/ui/map/land';
import { buildMapModel } from '../../../src/ui/map/map-model';
import { AIRPORT, PLACES } from '../../../src/ui/map/places';
import { ROAD_NETWORK } from '../../../src/ui/map/roads';

/**
 * The route line is decoration, but it must never cross the sea (docs/DESIGN.md, "Routes").
 * These checks run against the same smoothed outline (src/ui/map/land.ts) and corner cutting the
 * page draws with.
 */

const stopIds = [AIRPORT.id, ...PLACES.map((place) => place.id)];
const nodePoint = (id: string): Point => {
  const node = ROAD_NETWORK.nodes[id];
  if (node === undefined) throw new Error(`No road node "${id}"`);
  return project(node);
};
/** Stops on the coast (Galle, Mirissa...) sit on the outline itself, so allow a little slack there. */
const nearAStop = (p: Point): boolean =>
  stopIds.some((id) => {
    const [sx, sy] = nodePoint(id);
    return Math.hypot(p[0] - sx, p[1] - sy) < 7;
  });

/** The first point off the island, checking `steps` points along each segment. */
function leavesLand(points: readonly Point[], steps = 10): Point | undefined {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1] ?? [0, 0];
    const [bx, by] = points[i] ?? [0, 0];
    for (let k = 0; k <= steps; k++) {
      const p: Point = [ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps];
      if (!nearAStop(p) && !insideIsland(p)) return p;
    }
  }
  return undefined;
}

const graphResult = createRoadGraph(ROAD_NETWORK);
if (!graphResult.ok) throw new Error(graphResult.error.message);
const graph = graphResult.value;

describe('places.config.ts', () => {
  it('offers only towns on the road sketch, each once, never the airport', () => {
    const ids = offeredPlaces.map((place) => place.id);
    expect(ids.filter((id) => ROAD_NETWORK.nodes[id] === undefined)).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(AIRPORT.id);
    expect(ROAD_NETWORK.nodes[AIRPORT.id]).toEqual({ lat: AIRPORT.lat, lon: AIRPORT.lon });
  });

  it('gives every place a distinct, non-empty name', () => {
    const names = offeredPlaces.map((place) => place.name.trim());
    expect(names.filter((name) => name === '')).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('island map data', () => {
  it('keeps every road node inside the island', () => {
    const outside = Object.keys(ROAD_NETWORK.nodes).filter(
      (id) => !insideIsland(nodePoint(id)) && !stopIds.includes(id),
    );
    expect(outside).toEqual([]);
  });

  it('keeps every corridor on land', () => {
    const wet = ROAD_NETWORK.edges.filter(
      ([a, b]) => leavesLand([nodePoint(a), nodePoint(b)]) !== undefined,
    );
    expect(wet).toEqual([]);
  });

  it('keeps the smoothed route between every pair of stops on land', () => {
    const wet: string[] = [];
    for (const from of stopIds) {
      for (const to of stopIds) {
        if (from >= to) continue;
        const line = cutCorners(graph.path(from, to).map(nodePoint), 3);
        if (leavesLand(line, 2) !== undefined) wet.push(`${from} -> ${to}`);
      }
    }
    expect(wet).toEqual([]);
  });
});

describe('separateRepeats', () => {
  const at: Record<string, Point> = { a: [0, 0], b: [10, 0], c: [20, 0] };
  const pointOf = (id: string): Point => at[id] ?? [0, 0];

  it("draws a road driven twice beside the first pass, on the driver's left", () => {
    // Out east from a to c, then back west: the way back is drawn on its left, which is south.
    const [out, back] = separateRepeats(
      [
        ['a', 'b', 'c'],
        ['c', 'b', 'a'],
      ],
      pointOf,
      4,
    );
    expect(out).toEqual([at.a, at.b, at.c]);
    expect(back).toEqual([at.c, [10, 4], at.a]);
  });

  it('leaves roads driven once, and the ends of every leg, where they are', () => {
    const legs = separateRepeats(
      [
        ['a', 'b'],
        ['b', 'c'],
      ],
      pointOf,
      4,
    );
    expect(legs).toEqual([
      [at.a, at.b],
      [at.b, at.c],
    ]);
  });
});

describe('drawn trips', () => {
  // The planner draws with this gap (src/ui/scripts/trip-planner.ts).
  const GAP = 4.6;
  const drawn = (stops: readonly string[]): Point[] => {
    const trip = planRoundTrip(graph, AIRPORT.id, stops);
    if (!trip.ok) throw new Error(trip.error.message);
    return separateRepeats(trip.value.legs, nodePoint, GAP, insideIsland).flatMap((leg) => [
      ...cutCorners(leg, 3),
    ]);
  };

  it('keeps every place picked at once on land, there-and-back passes included', () => {
    expect(leavesLand(drawn(PLACES.map((place) => place.id)))).toBeUndefined();
  });

  it('keeps every two-place trip on land, there-and-back passes included', () => {
    const wet: string[] = [];
    for (const a of PLACES) {
      for (const b of PLACES) {
        // Corner cutting already leaves points close together, so fewer checks per segment do.
        if (a.id < b.id && leavesLand(drawn([a.id, b.id]), 2) !== undefined)
          wet.push(`${a.id} + ${b.id}`);
      }
    }
    expect(wet).toEqual([]);
  });
});

describe('trips through the hills', () => {
  const legsOf = (stops: readonly string[]): readonly (readonly string[])[] => {
    const trip = planRoundTrip(graph, AIRPORT.id, stops);
    if (!trip.ok) throw new Error(trip.error.message);
    return trip.value.legs;
  };
  const hillRoads = new Set(
    ROAD_NETWORK.edges
      .filter(([, , pace]) => pace === 'hill')
      .map(([a, b]) => [a, b].sort().join('|')),
  );
  /** Hill roads a trip drives more than once: the twin lines a visitor saw in the hills. */
  const hillRoadsTwice = (legs: readonly (readonly string[])[]): string[] => {
    const driven = legs.flatMap((leg) =>
      leg.slice(1).map((to, i) => [leg[i] ?? '', to].sort().join('|')),
    );
    return driven.filter((road, i) => hillRoads.has(road) && driven.indexOf(road) !== i);
  };

  it('comes down from Ella to Colombo on the A4, not back through Kandy', () => {
    const legs = legsOf(['sigiriya', 'kandy', 'nuwara', 'ella', 'colombo']);
    expect(legs.find((leg) => leg[0] === 'ella')).toEqual([
      'ella',
      'bandarawela',
      'beragala',
      'balangoda',
      'ratnapura',
      'avissawella',
      'colombo',
    ]);
  });

  it('loops through the hill country rather than driving a hill road twice', () => {
    for (const stops of [
      ['kandy', 'ella'],
      ['kandy', 'nuwara', 'ella'],
      ['sigiriya', 'kandy', 'nuwara', 'ella', 'colombo'],
      ['sigiriya', 'kandy', 'ella', 'mirissa', 'galle'],
    ])
      expect(hillRoadsTwice(legsOf(stops)), stops.join(', ')).toEqual([]);
  });
});

describe('routeLine', () => {
  it('keeps every stop on the line and reports where each leg ends', () => {
    const legs = [
      graph.path('airport', 'kandy').map(nodePoint),
      graph.path('kandy', 'airport').map(nodePoint),
    ];
    const line = routeLine(legs);
    expect(line.d.startsWith('M')).toBe(true);
    expect(line.legEnds).toHaveLength(2);
    expect(line.legEnds[0]).toBeCloseTo(0.5, 5);
    expect(line.legEnds[1]).toBe(1);
  });

  it('leaves the ends of a leg where they are', () => {
    const leg: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    const cut = cutCorners(leg, 3);
    expect(cut[0]).toEqual([0, 0]);
    expect(cut.at(-1)).toEqual([10, 10]);
  });
});

/**
 * A rough box around a label: the map's bold Atkinson Hyperlegible Next averages about half an em
 * per character (measured on the rendered map). tests/e2e/planner.spec.ts checks the real boxes.
 */
function labelBox(pin: ReturnType<typeof buildMapModel>['pins'][number], size: number) {
  const width = pin.name.length * size * 0.5;
  const left =
    pin.anchor === 'start'
      ? pin.labelX
      : pin.anchor === 'end'
        ? pin.labelX - width
        : pin.labelX - width / 2;
  return {
    left,
    right: left + width,
    top: pin.labelY - size * 0.8,
    bottom: pin.labelY + size * 0.2,
  };
}

type Box = ReturnType<typeof labelBox>;
const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const covers = (box: Box, { x, y }: { x: number; y: number }): boolean =>
  x > box.left && x < box.right && y > box.top && y < box.bottom;

describe('buildMapModel', () => {
  it('keeps place names clear of each other and of other pins', () => {
    const model = buildMapModel();
    const size = model.labelSize;
    const boxes = model.pins.map((pin) => ({ pin, box: labelBox(pin, size) }));
    const clashes = boxes.flatMap(({ pin, box }) => [
      ...boxes
        .filter((other) => other.pin.id > pin.id && overlaps(box, other.box))
        .map((other) => `${pin.name} / ${other.pin.name}`),
      ...model.pins
        .filter((dot) => dot.id !== pin.id && covers(box, dot))
        .map((dot) => `${pin.name} covers the ${dot.name} pin`),
    ]);
    expect(clashes).toEqual([]);
  });

  it('draws a pin for every place, with its label inside the frame', () => {
    const model = buildMapModel();
    expect(model.pins).toHaveLength(PLACES.length);
    const { x, y, width, height } = model.frame;
    for (const pin of model.pins) {
      expect(pin.labelX).toBeGreaterThan(x);
      expect(pin.labelX).toBeLessThan(x + width);
      expect(pin.labelY).toBeGreaterThan(y);
      expect(pin.labelY).toBeLessThan(y + height);
    }
  });
});
