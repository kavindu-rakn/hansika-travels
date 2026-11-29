import { domainError, type DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';
import { distanceKm, type LatLng } from './geo';

/** Corridors between towns and junctions, as plain data: nodes by id, and undirected edges. */
export interface RoadNetwork {
  readonly nodes: Readonly<Record<string, LatLng>>;
  readonly edges: readonly (readonly [string, string])[];
}

export type RoadGraphError = DomainError<'road.empty' | 'road.unknown_node' | 'road.disconnected'>;

/**
 * A small road network with every shortest path precomputed (Floyd–Warshall), sized for maps of a
 * few dozen nodes. Distances are kilometres along straight corridors between neighbouring nodes.
 *
 * The lines are a sketch for drawing a trip's shape, not navigation: real routes change with
 * traffic, weather and detours (docs/DESIGN.md, "Routes").
 */
export interface RoadGraph {
  has(id: string): boolean;
  /** Shortest distance in km along the corridors. Throws for an unknown id. */
  roadKm(from: string, to: string): number;
  /** Node ids along the shortest corridor route, both ends included. Throws for an unknown id. */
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
  for (const [a, b] of edges) {
    const i = tables.index.get(a);
    const j = tables.index.get(b);
    if (i === undefined || j === undefined) {
      return domainError(
        'road.unknown_node',
        `The corridor ${a}–${b} names a node that does not exist.`,
      );
    }
    const km = distanceKm(item(tables.coords, i), item(tables.coords, j));
    if (km < read(tables.dist, cell(size, i, j))) {
      tables.dist[cell(size, i, j)] = km;
      tables.dist[cell(size, j, i)] = km;
      tables.next[cell(size, i, j)] = j;
      tables.next[cell(size, j, i)] = i;
    }
  }
  return undefined;
}

/** Floyd–Warshall: after this, `dist` holds shortest distances and `next` the first hop. */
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
  return {
    has: (id) => tables.index.has(id),
    roadKm: (from, to) => read(tables.dist, cell(size, position(from), position(to))),
    path: (from, to) => {
      const target = position(to);
      const route = [from];
      for (let at = position(from); at !== target;) {
        at = read(tables.next, cell(size, at, target));
        route.push(item(tables.ids, at));
      }
      return route;
    },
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
