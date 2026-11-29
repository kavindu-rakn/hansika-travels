import type { Clock } from '../../application/ports/clock';

/** The real clock. A stateless object, so sharing it across requests is safe. */
export const systemClock: Clock = {
  now: () => Date.now(),
};
