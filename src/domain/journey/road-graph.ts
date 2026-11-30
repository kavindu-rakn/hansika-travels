import { domainError, type DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';
import { distanceKm, type LatLng } from './geo';

/**
 * How quickly a corridor drives, as a rough multiplier on its length (ADR-0025). Expressways take
 * about half the time per kilometre of a main road; winding hill roads take noticeably longer.
 * Only used to choose between routes, never shown as a time: real drives vary too much.
 */
export type Pace = 'expressway' | 'main' | 'hill';

export const PACE_FACTOR: Readonly<Record<Pace, number>> = {
  expressway: 0.5,
  main: 1,
  hill: 1.6,
};

/** A corridor between two nodes, on a main road unless it says otherwise. */
type Corridor = readonly [string, string] | readonly [string, string, Pace];

/** Corridors between towns and junctions, as plain data: nodes by id, and undirected edges. */
export interface RoadNetwork {
  readonly nodes: Readonly<Record<string, LatLng>>;
  readonly edges: readonly Corridor[];
}

export type RoadGraphError = DomainError<'road.empty' | 'road.unknown_node' | 'road.disconnected'>;

/**
 * A small road network with every quickest path precomputed (Floyd–Warshall), sized for maps of a
 * few dozen nodes. A corridor's length is the straight line between its two nodes; its effort is
 * that length times its pace, so an expressway detour can beat a shorter winding road.
 *
 * The lines are a sketch for drawing a trip's shape, not navigation: real routes change with
 * traffic, weather and detours (docs/DESIGN.md, "Routes").
 */
export interface RoadGraph {
  has(id: string): boolean;
  /** Rough driving effort along the quickest route: kilometres weighted by pace. Throws for an unknown id. */
  effort(from: string, to: string): number;
  /** Kilometres along the quickest route (the one `path` returns). Throws for an unknown id. */
  roadKm(from: string, to: string): number;
  /** Node ids along the quickest corridor route, both ends included. Throws for an unknown id. */
  path(from: string, to: string): readonly string[];
}

interface Tables {
  readonly ids: readonly string[];
  readonly index: ReadonlyMap<string, number>;
  readonly coords: readonly LatLng[];
  readonly dist: Float64Array;
  readonly next: Int32Array;
}

const cell = (size: number, from: number, to: number): number => from * size + to;

function read(table: Float64Array | Int32Array, position: number): number {
  const value = table[position];
  if (value === undefined)
    throw new RangeError(`Road table position ${String(position)} is out of range.`);
  return value;
}

function item<T>(list: readonly T[], position: number): T {
  const value = list[position];
  if (value === undefined)
    throw new RangeError(`Road node position ${String(position)} is out of range.`);
  return value;
}

function createTables(network: RoadNetwork): Tables {
  const entries = Object.entries(network.nodes);
  const size = entries.length;
  const dist = new Float64Array(size * size).fill(Infinity);
  const next = new Int32Array(size * size).fill(-1);
  for (let i = 0; i < size; i++) {
    dist[cell(size, i, i)] = 0;
    next[cell(size, i, i)] = i;
  }
  return {
    ids: entries.map(([id]) => id),
    index: new Map(entries.map(([id], position) => [id, position])),
    coords: entries.map(([, coords]) => coords),
    dist,
    next,
  };
}

function addEdges(tables: Tables, edges: RoadNetwork['edges']): RoadGraphError | undefined {
  const size = tables.ids.length;
  for (const [a, b, pace = 'main'] of edges) {
    const i = tables.index.get(a);
    const j = tables.index.get(b);
    if (i === undefined || j === undefined) {
      return domainError(
        'road.unknown_node',
        `The corridor ${a}–${b} names a node that does not exist.`,
      );
    }
    const effort = distanceKm(item(tables.coords, i), item(tables.coords, j)) * PACE_FACTOR[pace];
    if (effort < read(tables.dist, cell(size, i, j))) {
      tables.dist[cell(size, i, j)] = effort;
      tables.dist[cell(size, j, i)] = effort;
      tables.next[cell(size, i, j)] = j;
      tables.next[cell(size, j, i)] = i;
    }
  }
  return undefined;
}

/** Floyd–Warshall: after this, `dist` holds the least effort and `next` the first hop. */
function relax(tables: Tables): void {
  const size = tables.ids.length;
  for (let k = 0; k < size; k++) {
    for (let i = 0; i < size; i++) {
      const viaStart = read(tables.dist, cell(size, i, k));
      if (viaStart === Infinity) continue;
      for (let j = 0; j < size; j++) {
        const through = viaStart + read(tables.dist, cell(size, k, j));
        if (through < read(tables.dist, cell(size, i, j))) {
          tables.dist[cell(size, i, j)] = through;
          tables.next[cell(size, i, j)] = read(tables.next, cell(size, i, k));
        }
      }
    }
  }
}

function firstUnreachable(tables: Tables): string | undefined {
  const size = tables.ids.length;
  return tables.ids.find((_, j) => read(tables.dist, cell(size, 0, j)) === Infinity);
}

function graphFrom(tables: Tables): RoadGraph {
  const size = tables.ids.length;
  const position = (id: string): number => {
    const found = tables.index.get(id);
    if (found === undefined) throw new RangeError(`Unknown road node "${id}".`);
    return found;
  };
  const path = (from: string, to: string): readonly string[] => {
    const target = position(to);
    const route = [from];
    for (let at = position(from); at !== target;) {
      at = read(tables.next, cell(size, at, target));
      route.push(item(tables.ids, at));
    }
    return route;
  };
  const coords = (id: string): LatLng => item(tables.coords, position(id));
  return {
    has: (id) => tables.index.has(id),
    effort: (from, to) => read(tables.dist, cell(size, position(from), position(to))),
    roadKm: (from, to) => {
      const route = path(from, to);
      return route
        .slice(1)
        .reduce((sum, id, i) => sum + distanceKm(coords(route[i] ?? id), coords(id)), 0);
    },
    path,
  };
}

/** Builds the graph, refusing empty networks, corridors to unknown nodes and disconnected parts. */
export function createRoadGraph(network: RoadNetwork): Result<RoadGraph, RoadGraphError> {
  if (Object.keys(network.nodes).length === 0) {
    return err(domainError('road.empty', 'A road network needs at least one node.'));
  }
  const tables = createTables(network);
  const edgeError = addEdges(tables, network.edges);
  if (edgeError !== undefined) return err(edgeError);
  relax(tables);
  const unreachable = firstUnreachable(tables);
  if (unreachable !== undefined) {
    return err(domainError('road.disconnected', `No corridor reaches "${unreachable}".`));
  }
  return ok(graphFrom(tables));
}
