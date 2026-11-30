import { domainError, type DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';
import type { RoadGraph } from './road-graph';

/** Up to this many stops the order is exact (Held–Karp, about 2^n·n² steps); above, a heuristic. */
export const MAX_EXACT_STOPS = 13;
/** A visitor's sketch never needs more stops than this. */
export const MAX_STOPS = 16;
/**
 * How much the drive back to the airport counts, against the same drive earlier in the trip.
 * Guests fly home that day, so we would rather the trip ends near the airport (ADR-0025). At 1.5,
 * finishing a 300 km drive away weighs as much as 150 km of extra driving elsewhere, so the chosen
 * trip never costs more effort than the easiest one by more than half that one's last leg.
 */
export const LAST_LEG_WEIGHT = 1.5;

/** A round trip from a start node through every stop and back again. */
export interface RoundTrip {
  readonly start: string;
  /** The stops in visiting order. The start is not repeated here. */
  readonly stops: readonly string[];
  /** Node ids for each leg, ends included: start → first stop, …, last stop → start. */
  readonly legs: readonly (readonly string[])[];
  /** Total distance along the corridors, in km. */
  readonly roadKm: number;
}

export type RoundTripError = DomainError<
  'trip.unknown_place' | 'trip.no_stops' | 'trip.too_many_stops' | 'trip.repeated_stop'
>;

type Cost = (from: string, to: string) => number;
/** Looked up by position: stops are 0 … n-1 and the start is n. */
interface Tables {
  /** Driving effort from one position to another. */
  readonly effort: (from: number, to: number) => number;
  /** Bit mask of the stops the road between two positions passes through. */
  readonly passes: (from: number, to: number) => number;
}

function pairs(sequence: readonly string[]): (readonly [string, string])[] {
  const out: (readonly [string, string])[] = [];
  for (let i = 1; i < sequence.length; i++) {
    const from = sequence[i - 1];
    const to = sequence[i];
    if (from !== undefined && to !== undefined) out.push([from, to]);
  }
  return out;
}

/** What an order costs: the effort of every leg, and the drive back to the start a little more. */
function tripCost(start: string, order: readonly string[], cost: Cost): number {
  const driven = pairs([start, ...order, start]).reduce(
    (sum, [from, to]) => sum + cost(from, to),
    0,
  );
  return driven + (LAST_LEG_WEIGHT - 1) * cost(order.at(-1) ?? start, start);
}

function validate(
  graph: RoadGraph,
  start: string,
  stops: readonly string[],
): RoundTripError | undefined {
  if (stops.length === 0)
    return domainError('trip.no_stops', 'A round trip needs at least one stop.');
  if (stops.length > MAX_STOPS) {
    return domainError(
      'trip.too_many_stops',
      `A round trip has at most ${String(MAX_STOPS)} stops.`,
    );
  }
  const unknown = [start, ...stops].find((id) => !graph.has(id));
  if (unknown !== undefined)
    return domainError('trip.unknown_place', `"${unknown}" is not on the map.`);
  if (new Set([start, ...stops]).size !== stops.length + 1) {
    return domainError('trip.repeated_stop', 'Each stop appears once, and never as the start.');
  }
  return undefined;
}

/** Looks every distance and route up once, so the exact search is arithmetic on numbers. */
function tablesFor(graph: RoadGraph, start: string, stops: readonly string[]): Tables {
  const ids = [...stops, start];
  const size = ids.length;
  const position = new Map(stops.map((id, i) => [id, i]));
  const effort = new Float64Array(size * size);
  const passes = new Int32Array(size * size);
  ids.forEach((from, i) => {
    ids.forEach((to, j) => {
      effort[i * size + j] = graph.effort(from, to);
      passes[i * size + j] = graph
        .path(from, to)
        .slice(1, -1)
        .reduce((mask, node) => mask | (1 << (position.get(node) ?? 31)), 0);
    });
  });
  return {
    effort: (from, to) => effort[from * size + to] ?? Infinity,
    // Bit 31 marks a passed node that is not a stop; it is masked out here.
    passes: (from, to) => (passes[from * size + to] ?? 0) & 0x7fffffff,
  };
}

const has = (mask: number, stop: number): boolean => (mask & (1 << stop)) !== 0;

/**
 * Extends every cheapest partial route through `mask` by one more stop, unless the road there
 * passes a stop not yet visited: nobody drives past a place to come back for it later (so plans
 * like "Kandy, Ella, then back to Nuwara Eliya" never come up when Nuwara Eliya is on the way).
 */
function extend(mask: number, n: number, t: Tables, best: Float64Array, prior: Int8Array): void {
  for (let last = 0; last < n; last++) {
    const soFar = best[mask * n + last] ?? Infinity;
    if (soFar === Infinity || !has(mask, last)) continue;
    for (let next = 0; next < n; next++) {
      if (has(mask, next) || (t.passes(last, next) & ~mask) !== 0) continue;
      const cell = (mask | (1 << next)) * n + next;
      const through = soFar + t.effort(last, next);
      if (through < (best[cell] ?? Infinity)) {
        best[cell] = through;
        prior[cell] = last;
      }
    }
  }
}

/** The last stop that makes the whole loop cheapest, counting the weighted drive back; -1 if none. */
function cheapestEnding(full: number, n: number, t: Tables, best: Float64Array): number {
  let chosen = -1;
  let lowest = Infinity;
  for (let last = 0; last < n; last++) {
    const total = (best[full * n + last] ?? Infinity) + LAST_LEG_WEIGHT * t.effort(last, n);
    if (total < lowest - 1e-9) [chosen, lowest] = [last, total];
  }
  return chosen;
}

function walkBack(full: number, last: number, n: number, prior: Int8Array): number[] {
  const order: number[] = [];
  let mask = full;
  for (let at = last; at !== -1;) {
    order.push(at);
    const before = prior[mask * n + at] ?? -1;
    mask &= ~(1 << at);
    at = before;
  }
  return order.reverse();
}

/**
 * Held–Karp dynamic programming: `best[mask·n + last]` is the least effort from the start through
 * exactly the stops in `mask`, ending at `last`. Exact among orders that never drive past a stop
 * to come back for it, and quick up to MAX_EXACT_STOPS. Undefined if no such order exists.
 */
function exactOrder(
  graph: RoadGraph,
  start: string,
  stops: readonly string[],
): readonly string[] | undefined {
  const n = stops.length;
  const t = tablesFor(graph, start, stops);
  const full = (1 << n) - 1;
  const best = new Float64Array((full + 1) * n).fill(Infinity);
  const prior = new Int8Array((full + 1) * n).fill(-1);
  for (let stop = 0; stop < n; stop++) {
    if (t.passes(n, stop) === 0) best[(1 << stop) * n + stop] = t.effort(n, stop);
  }
  for (let mask = 1; mask <= full; mask++) extend(mask, n, t, best, prior);
  const last = cheapestEnding(full, n, t, best);
  if (last === -1) return undefined;
  return walkBack(full, last, n, prior).map((at) => stops[at] ?? start);
}

function nearestNeighbour(start: string, stops: readonly string[], cost: Cost): string[] {
  const rest = [...stops];
  const order: string[] = [];
  for (let at = start; rest.length > 0;) {
    const from = at;
    const closest = rest.reduce(
      (best, stop, i) => (cost(from, stop) < cost(from, rest[best] ?? stop) ? i : best),
      0,
    );
    const [chosen] = rest.splice(closest, 1);
    if (chosen === undefined) break;
    order.push(chosen);
    at = chosen;
  }
  return order;
}

/** Reverses stretches of the order while that makes the trip cheaper (removes crossings). */
function twoOpt(start: string, initial: readonly string[], cost: Cost): readonly string[] {
  let best = [...initial];
  let bestCost = tripCost(start, best, cost);
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const candidateCost = tripCost(start, candidate, cost);
        if (candidateCost < bestCost - 1e-9)
          [best, bestCost, improved] = [candidate, candidateCost, true];
      }
    }
  }
  return best;
}

/**
 * Above MAX_EXACT_STOPS: nearest neighbour, then 2-opt, then stops on the way are visited on the
 * way. That last step can move the final stop, so the loop is tried both ways round.
 */
function heuristicOrder(
  graph: RoadGraph,
  start: string,
  stops: readonly string[],
): readonly string[] {
  const cost: Cost = (from, to) => graph.effort(from, to);
  const planned = twoOpt(start, nearestNeighbour(start, stops, cost), cost);
  const [order = planned] = [planned, [...planned].reverse()]
    .map((candidate) => visitStopsOnTheWay(graph, start, candidate))
    .sort((a, b) => tripCost(start, a, cost) - tripCost(start, b, cost));
  return order;
}

/**
 * If a leg's road passes through a stop that is only visited later, visit it on the way instead.
 * This stops plans like "Kandy, Ella, then back to Nuwara Eliya" when Nuwara Eliya is on the road
 * to Ella: nobody drives past a place to come back for it later.
 */
function visitStopsOnTheWay(
  graph: RoadGraph,
  start: string,
  initial: readonly string[],
): readonly string[] {
  let order = [...initial];
  for (let moved = true; moved;) {
    moved = false;
    for (let i = 0; i < order.length && !moved; i++) {
      const from = i === 0 ? start : order[i - 1];
      const to = order[i];
      if (from === undefined || to === undefined) break;
      const passed = graph
        .path(from, to)
        .slice(1, -1)
        .find((node) => order.indexOf(node) > i);
      if (passed !== undefined) {
        order = order.filter((stop) => stop !== passed);
        order.splice(i, 0, passed);
        moved = true;
      }
    }
  }
  return order;
}

/**
 * Plans a round trip from `start` (the airport) through every stop: the order with the least
 * driving effort (kilometres weighted by each road's pace), except that the drive back to the
 * airport counts a little extra (LAST_LEG_WEIGHT), so the trip ends near it when that costs little. Exact up to MAX_EXACT_STOPS stops, a good heuristic above.
 * Stops that lie on the road to another stop are visited on the way.
 */
export function planRoundTrip(
  graph: RoadGraph,
  start: string,
  stops: readonly string[],
): Result<RoundTrip, RoundTripError> {
  const invalid = validate(graph, start, stops);
  if (invalid !== undefined) return err(invalid);
  const order =
    (stops.length <= MAX_EXACT_STOPS ? exactOrder(graph, start, stops) : undefined) ??
    heuristicOrder(graph, start, stops);
  const hops = pairs([start, ...order, start]);
  return ok({
    start,
    stops: order,
    legs: hops.map(([from, to]) => graph.path(from, to)),
    roadKm: hops.reduce((sum, [from, to]) => sum + graph.roadKm(from, to), 0),
  });
}
