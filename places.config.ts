/**
 * The places visitors can pick on the home page map, in the order the list shows them (ADR-0025).
 * Like brand.config.ts, this is owner content: the private fork edits this file, not the code.
 *
 * To offer a place, add a line; to stop offering one, delete its line.
 * - `id` names a town on the road sketch in src/ui/map/roads.ts, which also gives the pin's
 *   position. A town that is not there yet needs a node and a corridor added to that file first.
 * - `name` is what visitors see.
 * - `label` is the side of the pin the name is written on, so names do not collide.
 *
 * `pnpm test` checks the list: every id is on the road sketch, no name runs off the map or into
 * another one, and no route between two places crosses the sea. Visitors' enquiries are checked
 * against these ids too, so a removed place can no longer be sent.
 *
 * PLACEHOLDER: the owner confirms which places the agency offers. The admin will edit this list
 * from Phase 2 (AGENTS.md §6), choosing from the towns on the road sketch.
 */

/** Which side of its pin a place name is written on. */
export type LabelSide = 'left' | 'right' | 'below';

export interface OfferedPlace {
  readonly id: string;
  readonly name: string;
  readonly label: LabelSide;
}

export const offeredPlaces: readonly OfferedPlace[] = [
  { id: 'jaffna', name: 'Jaffna', label: 'right' },
  { id: 'anuradhapura', name: 'Anuradhapura', label: 'left' },
  { id: 'trincomalee', name: 'Trincomalee', label: 'right' },
  { id: 'sigiriya', name: 'Sigiriya', label: 'left' },
  { id: 'polonnaruwa', name: 'Polonnaruwa', label: 'right' },
  { id: 'kandy', name: 'Kandy', label: 'left' },
  { id: 'nuwara', name: 'Nuwara Eliya', label: 'left' },
  { id: 'ella', name: 'Ella', label: 'right' },
  { id: 'arugam', name: 'Arugam Bay', label: 'right' },
  { id: 'yala', name: 'Yala', label: 'right' },
  { id: 'galle', name: 'Galle', label: 'left' },
  { id: 'mirissa', name: 'Mirissa', label: 'below' },
  { id: 'colombo', name: 'Colombo', label: 'left' },
];
