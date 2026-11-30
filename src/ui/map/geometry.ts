import type { LatLng } from '../../domain/journey/geo';

/** A point in map units: 100 units per degree, so one unit is about 1.1 km north to south. */
export type Point = readonly [number, number];

/** Equirectangular projection of the island into map units (north up). */
export function project(at: LatLng): Point {
  return [(at.lon - 79.5) * 100, (9.9 - at.lat) * 100];
}

const round = (value: number): string => String(Math.round(value * 10) / 10);
const pointText = ([x, y]: Point): string => `${round(x)},${round(y)}`;

function pick(points: readonly Point[], position: number, closed: boolean): Point {
  const count = points.length;
  const wrapped = closed
    ? ((position % count) + count) % count
    : Math.max(0, Math.min(count - 1, position));
  const point = points[wrapped];
  if (point === undefined) throw new RangeError('A curve needs at least two points.');
  return point;
}

/**
 * A smooth curve through every point (Catmull-Rom, written as cubic Béziers). Used for the
 * coastline and contour lines, where a little overshoot is harmless.
 */
export function smoothPath(points: readonly Point[], closed: boolean): string {
  const segments = closed ? points.length : points.length - 1;
  let d = `M${pointText(pick(points, 0, closed))}`;
  for (let i = 0; i < segments; i++) {
    const p0 = pick(points, i - 1, closed);
    const p1 = pick(points, i, closed);
    const p2 = pick(points, i + 1, closed);
    const p3 = pick(points, i + 2, closed);
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pointText(c1)} ${pointText(c2)} ${pointText(p2)}`;
  }
  return closed ? `${d}Z` : d;
}

/** Points along the same curve as `smoothPath` (for checks such as "is this inside the island?"). */
export function sampleSmooth(
  points: readonly Point[],
  closed: boolean,
  perSegment: number,
): Point[] {
  const segments = closed ? points.length : points.length - 1;
  const out: Point[] = [];
  for (let i = 0; i < segments; i++) {
    const p0 = pick(points, i - 1, closed);
    const p1 = pick(points, i, closed);
    const p2 = pick(points, i + 1, closed);
    const p3 = pick(points, i + 2, closed);
    for (let step = 0; step < perSegment; step++) {
      const t = step / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const at = (k: 0 | 1): number =>
        0.5 *
        (2 * p1[k] +
          (p2[k] - p0[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

/**
 * Chaikin corner cutting. Every new point lies on the original polyline's segments, and the ends
 * stay put, so a smoothed leg never strays further from the road than its corners do.
 */
export function cutCorners(points: readonly Point[], iterations: number): readonly Point[] {
  let current = points;
  for (let step = 0; step < iterations && current.length > 2; step++) {
    const next: Point[] = [pick(current, 0, false)];
    for (let i = 0; i < current.length - 1; i++) {
      const [ax, ay] = pick(current, i, false);
      const [bx, by] = pick(current, i + 1, false);
      next.push(
        [0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by],
        [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by],
      );
    }
    next.push(pick(current, current.length - 1, false));
    current = next;
  }
  return current;
}

/** Scales a shape about a centre point (used for the dashed depth lines offshore). */
export function scaleAbout(points: readonly Point[], centre: Point, factor: number): Point[] {
  return points.map(([x, y]) => [
    centre[0] + (x - centre[0]) * factor,
    centre[1] + (y - centre[1]) * factor,
  ]);
}

/** Illustrative contour rings around the central hills. Not survey data. */
export function hillContours(): Point[][] {
  return Array.from({ length: 6 }, (_, ring) => {
    const rx = 60 - ring * 9.5;
    const ry = rx * 1.3;
    const [cx, cy] = [122 + ring * 1.5, 288 + ring * 2];
    return Array.from({ length: 40 }, (__, step): Point => {
      const angle = (step / 40) * Math.PI * 2;
      const wobble =
        1 +
        0.13 * Math.sin(3 * angle + ring * 0.7) +
        0.07 * Math.sin(5 * angle + ring * 1.3) +
        0.05 * Math.sin(8 * angle + ring);
      return [cx + Math.cos(angle) * rx * wobble, cy + Math.sin(angle) * ry * wobble];
    });
  });
}

const edgeKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The unit vector to the left of travelling from `a` to `b` (SVG y points down, north is up). */
function leftOf([ax, ay]: Point, [bx, by]: Point): Point {
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return [(by - ay) / length, -(bx - ax) / length];
}

/** Moves the inner points of one leg off the road by each neighbouring segment's offset. */
function shiftLeg(points: readonly Point[], offsets: readonly number[]): Point[] {
  return points.map((point, k) => {
    if (k === 0 || k === points.length - 1) return point;
    const [before, after] = [pick(points, k - 1, false), pick(points, k + 1, false)];
    const [inX, inY] = leftOf(before, point);
    const [outX, outY] = leftOf(point, after);
    const [oIn, oOut] = [offsets[k - 1] ?? 0, offsets[k] ?? 0];
    return [point[0] + (inX * oIn + outX * oOut) / 2, point[1] + (inY * oIn + outY * oOut) / 2];
  });
}

/**
 * The offset for a second pass along a → b: `gap` to the left if that stays where `fits` allows
 * (on land), else to the right, else none at all (drawn on top of the first pass).
 */
function sideFor(a: Point, b: Point, gap: number, fits: (point: Point) => boolean): number {
  const [nx, ny] = leftOf(a, b);
  const sideFits = (offset: number): boolean =>
    [0.25, 0.5, 0.75].every((t) =>
      fits([a[0] + (b[0] - a[0]) * t + nx * offset, a[1] + (b[1] - a[1]) * t + ny * offset]),
    );
  return [gap, -gap].find(sideFits) ?? 0;
}

/**
 * Turns legs of node ids into points, drawing any road the trip has already driven (out to Jaffna
 * and back, say) `gap` units beside the first pass, so two lines read as "there and back" where
 * one would hide it. The second pass keeps to its left, as Sri Lanka drives on the left, unless
 * that side is in the sea (`fits` says no), when it takes the right. Leg ends stay on their stops.
 */
export function separateRepeats(
  legs: readonly (readonly string[])[],
  pointOf: (id: string) => Point,
  gap: number,
  fits: (point: Point) => boolean = () => true,
): Point[][] {
  const driven = new Set<string>();
  return legs.map((leg) => {
    const points = leg.map(pointOf);
    const offsets = leg.slice(1).map((to, i) => {
      const key = edgeKey(leg[i] ?? to, to);
      const repeat = driven.has(key);
      driven.add(key);
      return repeat ? sideFor(pick(points, i, false), pick(points, i + 1, false), gap, fits) : 0;
    });
    return shiftLeg(points, offsets);
  });
}

export interface RouteLine {
  /** SVG path data for the whole round trip. */
  readonly d: string;
  /** How far along the line (0 to 1) each leg ends, for timing the stop numbers as it draws. */
  readonly legEnds: readonly number[];
}

/** Smooths each leg on its own, so every stop sits exactly on the line, and joins them. */
export function routeLine(legs: readonly (readonly Point[])[]): RouteLine {
  const points: Point[] = [];
  const legEndIndex: number[] = [];
  legs.forEach((leg, i) => {
    const smooth = cutCorners(leg, 3);
    points.push(...(i === 0 ? smooth : smooth.slice(1)));
    legEndIndex.push(points.length - 1);
  });
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = pick(points, i - 1, false);
    const [bx, by] = pick(points, i, false);
    lengths.push((lengths[i - 1] ?? 0) + Math.hypot(bx - ax, by - ay));
  }
  const total = lengths.at(-1) ?? 0;
  return {
    d: points.length === 0 ? '' : `M${points.map(pointText).join('L')}`,
    legEnds: legEndIndex.map((index) => (total === 0 ? 1 : (lengths[index] ?? 0) / total)),
  };
}
