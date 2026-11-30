import { createRoadGraph, type RoadGraph } from '../../domain/journey/road-graph';
import { planRoundTrip, type RoundTrip } from '../../domain/journey/round-trip';
import { siteCopy } from '../content/site-copy';
import { project, routeLine, separateRepeats } from '../map/geometry';
import { onLand } from '../map/land';
import { AIRPORT, PLACES } from '../map/places';
import { ROAD_NETWORK } from '../map/roads';

/**
 * The trip planner (docs/DESIGN.md, "Planning a trip" and "Routes"). Visitors tick places in the
 * list or tap them on the map; the route only appears when they ask for it, and any change to
 * their picks clears it again. The list is the accessible control; map pins mirror it.
 */

const DRAW_MS = 1900;
/** Map units between the two passes of a road driven twice: the 3-unit line, plus a clear gap. */
const REPEAT_GAP = 4.6;
const copy = siteCopy.planner;
const nameOf = new Map(PLACES.map((place) => [place.id, place.name]));

interface Parts {
  readonly boxes: readonly HTMLInputElement[];
  readonly pins: readonly SVGGElement[];
  readonly line: SVGPathElement;
  readonly draw: HTMLButtonElement;
  readonly help: HTMLElement;
  readonly result: HTMLElement;
  readonly order: HTMLOListElement;
  readonly map: SVGSVGElement;
}

function findParts(root: HTMLElement): Parts | undefined {
  const line = root.querySelector<SVGPathElement>('[data-route-line]');
  const draw = root.querySelector<HTMLButtonElement>('[data-draw]');
  const help = root.querySelector<HTMLElement>('[data-draw-help]');
  const result = root.querySelector<HTMLElement>('[data-route-result]');
  const order = root.querySelector<HTMLOListElement>('[data-route-order]');
  const map = root.querySelector<SVGSVGElement>('svg.island-map');
  if (
    line === null ||
    draw === null ||
    help === null ||
    result === null ||
    order === null ||
    map === null
  )
    return undefined;
  return {
    boxes: [...root.querySelectorAll<HTMLInputElement>('input[name="place"]')],
    pins: [...root.querySelectorAll<SVGGElement>('[data-place]')],
    line,
    draw,
    help,
    result,
    order,
    map,
  };
}

function picked(parts: Parts): string[] {
  return parts.boxes.filter((box) => box.checked).map((box) => box.value);
}

function clearRoute(parts: Parts): void {
  parts.line.getAnimations().forEach((animation) => {
    animation.cancel();
  });
  parts.line.setAttribute('visibility', 'hidden');
  parts.line.style.strokeDashoffset = '1';
  for (const pin of parts.pins) {
    pin.classList.remove('is-drawn');
    const number = pin.querySelector('[data-pin-number]');
    if (number !== null) number.textContent = '';
  }
  parts.result.hidden = true;
}

function sync(parts: Parts): void {
  const chosen = new Set(picked(parts));
  for (const pin of parts.pins) pin.classList.toggle('is-on', chosen.has(pin.dataset.place ?? ''));
  parts.draw.disabled = chosen.size < 2;
  parts.help.textContent =
    chosen.size === 0
      ? copy.needTwo
      : chosen.size === 1
        ? copy.needOneMore
        : copy.picked(chosen.size);
}

/**
 * Ticks or unticks every place, then sends one change event so the route, the count and the
 * enquiry form's summary all update once. The buttons stay enabled: disabling the one that has
 * focus would drop a keyboard user's place on the page. The count is announced by `sync`.
 */
function setAll(parts: Parts, checked: boolean): void {
  for (const box of parts.boxes) box.checked = checked;
  parts.boxes[0]?.dispatchEvent(new Event('change', { bubbles: true }));
}

function listItem(text: string, number?: number): HTMLLIElement {
  const item = document.createElement('li');
  if (number === undefined) {
    item.className = 'end';
  } else {
    const badge = document.createElement('span');
    badge.className = 'n';
    badge.textContent = String(number);
    // appendChild, not append: the Workers types redeclare Element.append for HTMLRewriter.
    item.appendChild(badge);
  }
  item.appendChild(document.createTextNode(text));
  return item;
}

function showOrder(parts: Parts, trip: RoundTrip): void {
  parts.order.replaceChildren(
    listItem(copy.airport),
    ...trip.stops.map((id, i) => listItem(nameOf.get(id) ?? id, i + 1)),
    listItem(copy.backToAirport),
  );
  parts.result.hidden = false;
}

function drawRoute(parts: Parts, graph: RoadGraph): void {
  clearRoute(parts);
  const planned = planRoundTrip(graph, AIRPORT.id, picked(parts));
  if (!planned.ok) return;
  const trip = planned.value;
  const line = routeLine(
    separateRepeats(
      trip.legs,
      (id) => project(ROAD_NETWORK.nodes[id] ?? AIRPORT),
      REPEAT_GAP,
      onLand,
    ),
  );
  parts.line.setAttribute('d', line.d);
  parts.line.setAttribute('visibility', 'visible');
  const stopPins = trip.stops.map((id) => parts.pins.find((pin) => pin.dataset.place === id));
  stopPins.forEach((pin, i) => {
    const number = pin?.querySelector('[data-pin-number]');
    if (number) number.textContent = String(i + 1);
  });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    parts.line.style.strokeDashoffset = '0';
    stopPins.forEach((pin) => pin?.classList.add('is-drawn'));
  } else {
    parts.line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: DRAW_MS,
      easing: 'linear',
      fill: 'forwards',
    });
    stopPins.forEach((pin, i) =>
      window.setTimeout(() => pin?.classList.add('is-drawn'), (line.legEnds[i] ?? 1) * DRAW_MS),
    );
  }
  showOrder(parts, trip);
}

export function initTripPlanner(): void {
  const root = document.querySelector<HTMLElement>('[data-trip-planner]');
  const parts = root === null ? undefined : findParts(root);
  const graph = createRoadGraph(ROAD_NETWORK);
  if (root === null || parts === undefined || !graph.ok) return;
  root.querySelectorAll('[data-needs-script]').forEach((part) => {
    part.removeAttribute('hidden');
  });
  root.addEventListener('change', () => {
    clearRoute(parts);
    sync(parts);
  });
  // "Select all, then untick a few" is quicker than ticking ten (most round trips see most places).
  root.querySelector('[data-select-all]')?.addEventListener('click', () => {
    setAll(parts, true);
  });
  root.querySelector('[data-clear-all]')?.addEventListener('click', () => {
    setAll(parts, false);
  });
  parts.map.addEventListener('click', (event) => {
    const pin =
      event.target instanceof Element ? event.target.closest<SVGGElement>('[data-place]') : null;
    const box = parts.boxes.find((candidate) => candidate.value === pin?.dataset.place);
    if (box === undefined) return;
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  });
  parts.draw.addEventListener('click', () => {
    drawRoute(parts, graph.value);
  });
  sync(parts);
}
