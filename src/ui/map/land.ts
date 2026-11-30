import { project, sampleSmooth, type Point } from './geometry';
import { COASTLINE } from './island';

/** The coastline exactly as the map draws it (the same smoothing), sampled finely. */
const OUTLINE: readonly Point[] = sampleSmooth(COASTLINE.map(project), true, 40);

/** Whether a point, in map units, is on the island as drawn (even–odd ray casting). */
export function onLand([x, y]: Point): boolean {
  let inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, yi] = OUTLINE[i] ?? [0, 0];
    const [xj, yj] = OUTLINE[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
