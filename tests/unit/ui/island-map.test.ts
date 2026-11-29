import { describe, expect, it } from 'vitest';
import { createRoadGraph } from '../../../src/domain/journey/road-graph';
import {
  cutCorners,
  project,
  routeLine,
  sampleSmooth,
  type Point,
} from '../../../src/ui/map/geometry';
import { COASTLINE } from '../../../src/ui/map/island';
import { buildMapModel } from '../../../src/ui/map/map-model';
import { AIRPORT, PLACES } from '../../../src/ui/map/places';
import { ROAD_NETWORK } from '../../../src/ui/map/roads';

/**
 * The route line is decoration, but it must never cross the sea (docs/DESIGN.md, "Routes").
 * These checks run against the same smoothed outline and corner cutting the page draws with.
 */

const outline = sampleSmooth(COASTLINE.map(project), true, 40);

function insideIsland([x, y]: Point): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i] ?? [0, 0];
    const [xj, yj] = outline[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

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

function leavesLand(points: readonly Point[]): Point | undefined {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1] ?? [0, 0];
    const [bx, by] = points[i] ?? [0, 0];
    for (let k = 0; k <= 10; k++) {
      const p: Point = [ax + ((bx - ax) * k) / 10, ay + ((by - ay) * k) / 10];
      if (!nearAStop(p) && !insideIsland(p)) return p;
    }
  }
  return undefined;
}

const graphResult = createRoadGraph(ROAD_NETWORK);
if (!graphResult.ok) throw new Error(graphResult.error.message);
const graph = graphResult.value;

describe('island map data', () => {
  it('puts every place and the airport on the road network, at the same spot', () => {
    for (const place of [AIRPORT, ...PLACES]) {
      expect(ROAD_NETWORK.nodes[place.id]).toEqual({ lat: place.lat, lon: place.lon });
    }
  });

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
        if (leavesLand(line) !== undefined) wet.push(`${from} -> ${to}`);
      }
    }
    expect(wet).toEqual([]);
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

describe('buildMapModel', () => {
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
