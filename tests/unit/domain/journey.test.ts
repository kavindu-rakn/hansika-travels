import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { distanceKm } from '../../../src/domain/journey/geo';
import {
  createRoadGraph,
  type RoadGraph,
  type RoadNetwork,
} from '../../../src/domain/journey/road-graph';
import { MAX_EXACT_STOPS, MAX_STOPS, planRoundTrip } from '../../../src/domain/journey/round-trip';

/** A 4 x 4 grid of towns 0.1 degrees apart, every neighbour joined, plus one diagonal shortcut. */
function gridNetwork(): RoadNetwork {
  const nodes: Record<string, { lat: number; lon: number }> = {};
  const edges: [string, string][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      nodes[`n${String(r)}${String(c)}`] = { lat: 7 + r * 0.1, lon: 80 + c * 0.1 };
      if (c > 0) edges.push([`n${String(r)}${String(c - 1)}`, `n${String(r)}${String(c)}`]);
      if (r > 0) edges.push([`n${String(r - 1)}${String(c)}`, `n${String(r)}${String(c)}`]);
    }
  }
  edges.push(['n00', 'n11']);
  return { nodes, edges };
}

function graphOf(network: RoadNetwork): RoadGraph {
  const result = createRoadGraph(network);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

const grid = graphOf(gridNetwork());
const START = 'n00';
const OTHERS = Object.keys(gridNetwork().nodes).filter((id) => id !== START);

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

function loopKm(graph: RoadGraph, start: string, order: readonly string[]): number {
  const sequence = [start, ...order, start];
  return sequence.slice(1).reduce((sum, to, i) => sum + graph.roadKm(sequence[i] ?? start, to), 0);
}

describe('distanceKm', () => {
  it('measures a degree of latitude as about 111 km', () => {
    expect(distanceKm({ lat: 7, lon: 80 }, { lat: 8, lon: 80 })).toBeCloseTo(111.32, 1);
  });

  it('is zero for the same point and symmetric otherwise', () => {
    const point = fc.record({
      lat: fc.double({ min: 5, max: 10, noNaN: true }),
      lon: fc.double({ min: 79, max: 82, noNaN: true }),
    });
    fc.assert(
      fc.property(point, point, (a, b) => {
        expect(distanceKm(a, a)).toBe(0);
        expect(distanceKm(a, b)).toBeCloseTo(distanceKm(b, a), 9);
      }),
    );
  });
});

describe('createRoadGraph', () => {
  it('refuses an empty network', () => {
    const result = createRoadGraph({ nodes: {}, edges: [] });
    expect(result.ok ? null : result.error.code).toBe('road.empty');
  });

  it('refuses a corridor to a node that does not exist', () => {
    const result = createRoadGraph({ nodes: { a: { lat: 7, lon: 80 } }, edges: [['a', 'b']] });
    expect(result.ok ? null : result.error.code).toBe('road.unknown_node');
  });

  it('refuses a network with an unreachable node', () => {
    const result = createRoadGraph({
      nodes: { a: { lat: 7, lon: 80 }, b: { lat: 7.1, lon: 80 }, c: { lat: 8, lon: 81 } },
      edges: [['a', 'b']],
    });
    expect(result.ok ? null : result.error.code).toBe('road.disconnected');
  });

  it('finds the shortest road, using the diagonal shortcut when it helps', () => {
    expect(grid.path('n00', 'n11')).toEqual(['n00', 'n11']);
    // Two equally short ways on from n11 (east then north, or north then east); either is fine.
    const viaShortcut = grid.path('n00', 'n22');
    expect(viaShortcut.slice(0, 2)).toEqual(['n00', 'n11']);
    expect(viaShortcut).toHaveLength(4);
    expect(grid.path('n03', 'n03')).toEqual(['n03']);
    expect(grid.roadKm('n00', 'n11')).toBeCloseTo(
      distanceKm({ lat: 7, lon: 80 }, { lat: 7.1, lon: 80.1 }),
      9,
    );
  });

  it('gives every path the length it reports, and the same length both ways', () => {
    fc.assert(
      fc.property(fc.constantFrom(...OTHERS, START), fc.constantFrom(...OTHERS, START), (a, b) => {
        const path = grid.path(a, b);
        expect(path[0]).toBe(a);
        expect(path.at(-1)).toBe(b);
        const walked = path.slice(1).reduce((sum, to, i) => sum + grid.roadKm(path[i] ?? a, to), 0);
        expect(walked).toBeCloseTo(grid.roadKm(a, b), 9);
        expect(grid.roadKm(a, b)).toBeCloseTo(grid.roadKm(b, a), 9);
      }),
    );
  });

  it('keeps the shorter corridor when two join the same towns', () => {
    const doubled = graphOf({
      nodes: { a: { lat: 7, lon: 80 }, b: { lat: 7.1, lon: 80 } },
      edges: [
        ['a', 'b'],
        ['b', 'a'],
      ],
    });
    expect(doubled.roadKm('a', 'b')).toBeCloseTo(
      distanceKm({ lat: 7, lon: 80 }, { lat: 7.1, lon: 80 }),
      9,
    );
  });

  it('throws for an unknown node, because callers validate first', () => {
    expect(grid.has('nowhere')).toBe(false);
    expect(() => grid.roadKm('n00', 'nowhere')).toThrow(/Unknown road node/);
    expect(() => grid.path('nowhere', 'n00')).toThrow(/Unknown road node/);
  });
});

describe('planRoundTrip', () => {
  it.each([
    [[], 'trip.no_stops'],
    [['nowhere'], 'trip.unknown_place'],
    [['n01', 'n01'], 'trip.repeated_stop'],
    [[START], 'trip.repeated_stop'],
  ])('refuses %j with %s', (stops, code) => {
    const result = planRoundTrip(grid, START, stops);
    expect(result.ok ? null : result.error.code).toBe(code);
  });

  it('refuses an unknown start and too many stops', () => {
    const unknownStart = planRoundTrip(grid, 'nowhere', ['n01']);
    expect(unknownStart.ok ? null : unknownStart.error.code).toBe('trip.unknown_place');
    const tooMany = planRoundTrip(grid, START, OTHERS.concat(['x', 'y']).slice(0, MAX_STOPS + 1));
    expect(tooMany.ok ? null : tooMany.error.code).toBe('trip.too_many_stops');
  });

  it('visits every stop once, in legs that chain from the start and back', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.constantFrom(...OTHERS), { minLength: 1, maxLength: OTHERS.length }),
        (stops) => {
          const result = planRoundTrip(grid, START, stops);
          if (!result.ok) throw new Error(result.error.message);
          const trip = result.value;
          expect([...trip.stops].sort()).toEqual([...stops].sort());
          expect(trip.legs).toHaveLength(stops.length + 1);
          const sequence = [START, ...trip.stops, START];
          trip.legs.forEach((leg, i) => {
            expect(leg[0]).toBe(sequence[i]);
            expect(leg.at(-1)).toBe(sequence[i + 1]);
          });
          expect(trip.roadKm).toBeCloseTo(loopKm(grid, START, trip.stops), 6);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('finds the shortest order exactly for small trips', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.constantFrom(...OTHERS), { minLength: 1, maxLength: 6 }),
        (stops) => {
          const result = planRoundTrip(grid, START, stops);
          if (!result.ok) throw new Error(result.error.message);
          const best = Math.min(...permutations(stops).map((order) => loopKm(grid, START, order)));
          expect(result.value.roadKm).toBeLessThanOrEqual(best + 1e-9);
        },
      ),
      { numRuns: 40 },
    );
  });

  it('uses the heuristic above the exact limit and still returns a sensible loop', () => {
    const stops = OTHERS.slice(0, MAX_EXACT_STOPS + 4);
    const result = planRoundTrip(grid, START, stops);
    if (!result.ok) throw new Error(result.error.message);
    expect([...result.value.stops].sort()).toEqual([...stops].sort());
    const naive = loopKm(grid, START, stops);
    expect(result.value.roadKm).toBeLessThanOrEqual(naive + 1e-9);
  });

  it('visits a stop on the way instead of passing it and doubling back', () => {
    const line = graphOf({
      nodes: { s: { lat: 7, lon: 80 }, b: { lat: 7.05, lon: 80.1 }, c: { lat: 7, lon: 80.2 } },
      edges: [
        ['s', 'b'],
        ['b', 'c'],
      ],
    });
    const result = planRoundTrip(line, 's', ['c', 'b']);
    expect(result.ok ? result.value.stops : null).toEqual(['b', 'c']);
  });
});
