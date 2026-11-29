import { smoothPath, type Point } from '../map/geometry';

/**
 * Building blocks for the code-drawn scenes (AGENTS.md §2.7: original illustration, drawn in code).
 * A scene is plain data; SvgScene.astro turns it into SVG at build time, so no script ships.
 */

export interface SceneShape {
  /** Path data. Ignored when `use` is set. */
  readonly d?: string;
  /** Draws a copy of a scene symbol instead of `d`. */
  readonly use?: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly opacity?: number;
  readonly evenOdd?: boolean;
  readonly round?: boolean;
  readonly dash?: string;
  /** Id of one of the scene's clip paths. */
  readonly clip?: string;
  readonly transform?: string;
}

export interface Scene {
  /** Prefix for every id inside the SVG, so several scenes can share a page. */
  readonly id: string;
  readonly gradient: { readonly from: string; readonly to: string; readonly toOffset: number };
  readonly symbols: readonly { readonly id: string; readonly d: string }[];
  readonly clips: readonly { readonly id: string; readonly d: string }[];
  readonly shapes: readonly SceneShape[];
}

/** Small deterministic random numbers (mulberry32), so every build draws the same scene. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A two-colour ramp: 0 is the dark colour, 1 the light one. */
export function ramp(dark: string, light: string): (t: number) => string {
  const channels = (hex: string): number[] =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = channels(dark);
  const b = channels(light);
  return (t) =>
    `#${a
      .map((value, i) =>
        Math.round(value + ((b[i] ?? value) - value) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
}

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

/** A rolling ridge line across the scene, filled down to `base`. */
export function ridge(
  y: number,
  height: number,
  seed: number,
  width: number,
  base: number,
  points: number,
): string {
  const random = seeded(seed);
  const line: Point[] = Array.from({ length: points + 1 }, (_, i) => [
    (width * i) / points,
    y - random() * height,
  ]);
  return `${smoothPath(line, false)} L${String(width)},${String(base)} L0,${String(base)} Z`;
}

/** A row of rounded bumps (tree canopy, tea bushes), filled down to `base`. */
export function canopy(
  y: number,
  seed: number,
  step: number,
  from: number,
  to: number,
  base: number,
): string {
  const random = seeded(seed);
  let d = `M${r1(from)},${r1(base)} L${r1(from)},${r1(y)}`;
  for (let x = from; x < to - 0.5;) {
    const next = Math.min(x + step * (0.65 + random() * 0.7), to);
    const nextY = y + (random() - 0.5) * step * 0.35;
    const rx = (next - x) * (0.52 + random() * 0.2);
    d += ` A${r1(rx)},${r1(rx * (0.75 + random() * 0.45))} 0 0 1 ${r1(next)},${r1(nextY)}`;
    x = next;
  }
  return `${d} L${r1(to)},${r1(base)} Z`;
}

export const rect = (x: number, y: number, width: number, height: number): string =>
  `M${r1(x)} ${r1(y)}h${r1(width)}v${r1(height)}h${r1(-width)}Z`;

export const circle = (cx: number, cy: number, r: number): string =>
  `M${r1(cx - r)} ${r1(cy)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0Z`;

export const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${r1(cx - rx)} ${r1(cy)}a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(2 * rx)} 0a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(-2 * rx)} 0Z`;
