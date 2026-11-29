import { domainError, type DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';
import type { RoadGraph } from './road-graph';

/** Above this many stops the order is found heuristically (nearest neighbour, then 2-opt). */
export const MAX_EXACT_STOPS = 8;
/** A visitor's sketch never needs more stops than this. */
export const MAX_STOPS = 16;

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

function pairs(sequence: readonly string[]): (readonly [string, string])[] {
  const out: (readonly [string, string])[] = [];
  for (let i = 1; i < sequence.length; i++) {
    const from = sequence[i - 1];
    const to = sequence[i];
    if (from !== undefined && to !== undefined) out.push([from, to]);
  }
  return out;
}

function loopCost(start: string, order: readonly string[], cost: Cost): number {
  return pairs([start, ...order, start]).reduce((sum, [from, to]) => sum + cost(from, to), 0);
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

/** Depth-first search with pruning: exact, and fast enough up to MAX_EXACT_STOPS. */
function exactOrder(start: string, stops: readonly string[], cost: Cost): readonly string[] {
  let best: readonly string[] = stops;
  let bestCost = loopCost(start, stops, cost);
  const used = stops.map(() => false);
  const path: string[] = [];
  const visit = (from: string, soFar: number): void => {
    if (soFar >= bestCost) return;
    if (path.length === stops.length) {
      const total = soFar + cost(from, start);
      if (total < bestCost) [best, bestCost] = [[...path], total];
      return;
    }
    stops.forEach((stop, i) => {
      if (used[i] === true) return;
      used[i] = true;
      path.push(stop);
      visit(stop, soFar + cost(from, stop));
      path.pop();
      used[i] = false;
    });
  };
  visit(start, 0);
  return best;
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

/** Reverses stretches of the order while that makes the loop shorter (removes crossings). */
function twoOpt(start: string, initial: readonly string[], cost: Cost): readonly string[] {
  let best = [...initial];
  let bestCost = loopCost(start, best, cost);
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const candidateCost = loopCost(start, candidate, cost);
        if (candidateCost < bestCost - 1e-9)
          [best, bestCost, improved] = [candidate, candidateCost, true];
      }
    }
  }
  return best;
}

/**
 * If a leg's road passes through a stop that is only visited later, visit it on the way instead.
 * This never lengthens the trip (dropping the later detour can only save distance), and it stops
 * plans like "Kandy, Ella, then back to Nuwara Eliya" when Nuwara Eliya is on the road to Ella.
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
 * Plans a round trip from `start` (the airport, say) through every stop, in the order that is
 * shortest by road: exact for up to MAX_EXACT_STOPS stops, a good heuristic above that. Stops that
 * lie on the road to another stop are visited on the way.
 */
export function planRoundTrip(
  graph: RoadGraph,
  start: string,
  stops: readonly string[],
): Result<RoundTrip, RoundTripError> {
  const invalid = validate(graph, start, stops);
  if (invalid !== undefined) return err(invalid);
  const cost: Cost = (from, to) => graph.roadKm(from, to);
  const shortest =
    stops.length <= MAX_EXACT_STOPS
      ? exactOrder(start, stops, cost)
      : twoOpt(start, nearestNeighbour(start, stops, cost), cost);
  const order = visitStopsOnTheWay(graph, start, shortest);
  const hops = pairs([start, ...order, start]);
  return ok({
    start,
    stops: order,
    legs: hops.map(([from, to]) => graph.path(from, to)),
    roadKm: hops.reduce((sum, [from, to]) => sum + graph.roadKm(from, to), 0),
  });
}
