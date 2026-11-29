import { smoothPath, type Point } from '../map/geometry';
import {
  canopy,
  circle,
  ellipse,
  ramp,
  rect,
  ridge,
  seeded,
  type Scene,
  type SceneShape,
} from './scene-kit';

/**
 * Photo stand-ins for the hero slideshow, drawn in the layered "hill-country train" style approved
 * in round two (docs/DESIGN.md). PLACEHOLDER: each one gives way to a credited free-licence photo.
 * All scenes use a 600 x 400 canvas.
 */

const LEFT_HILL: Point[] = [
  [-20, 40],
  [50, 58],
  [130, 98],
  [200, 162],
  [244, 214],
  [288, 300],
  [318, 420],
];
const RIGHT_HILL: Point[] = [
  [470, 420],
  [494, 262],
  [520, 214],
  [560, 190],
  [620, 178],
];

function viaduct(colour: (t: number) => string): SceneShape[] {
  const [x0, x1, arches, pier, spring] = [232, 516, 7, 4.6, 252];
  const span = (x1 - x0) / arches;
  let d = `M${String(x0)},214 H${String(x1)} V400 H${String(x0)} Z`;
  for (let i = 0; i < arches; i++) {
    const a = x0 + i * span + pier;
    const b = x0 + (i + 1) * span - pier;
    const r = (b - a) / 2;
    d += ` M${a.toFixed(1)},400 V${String(spring)} A${r.toFixed(1)},${r.toFixed(1)} 0 0 1 ${b.toFixed(1)},${String(spring)} V400 Z`;
  }
  return [
    { d, fill: colour(0.1), evenOdd: true },
    { d: `M${String(x0)} 214.8 H${String(x1)}`, stroke: colour(0.5), strokeWidth: 1.5 },
  ];
}

function train(colour: (t: number) => string): SceneShape[] {
  const body = colour(0.18);
  const lit = colour(0.95);
  const shapes: SceneShape[] = [
    { d: 'M262 214 V204 Q262 196.5 270 196.5 H304 V214 Z', fill: body },
    { d: rect(266, 200, 8, 5), fill: lit },
  ];
  for (const [a, b] of [
    [308, 354],
    [358, 404],
    [408, 454],
    [458, 504],
  ] as const) {
    shapes.push({ d: rect(a, 197, b - a, 17), fill: body });
    let windows = '';
    for (let x = a + 5; x < b - 6; x += 8) windows += rect(x, 201, 4.6, 4.2);
    shapes.push(
      { d: windows, fill: lit },
      { d: `M${String(a)} 208.5 H${String(b)}`, stroke: colour(0.5), strokeWidth: 1 },
    );
  }
  return shapes;
}

/** Rows of tea bushes: dotted copies of a hill's top edge, clipped to the hill. */
function teaRows(
  symbol: string,
  clip: string,
  colour: string,
  rows: number,
  dx: number,
  dy: number,
): SceneShape[] {
  return Array.from({ length: rows }, (_, i) => ({
    use: symbol,
    clip,
    stroke: colour,
    strokeWidth: 5,
    round: true,
    dash: '0.1 9',
    transform: `translate(${(dx * (i + 1)).toFixed(1)} ${String(dy * (i + 1))})`,
  }));
}

/** The hill-country line: a train crossing an arched viaduct between tea-covered hills. */
export function trainScene(): Scene {
  const blue = ramp('#102A40', '#D9E8EF');
  const left = smoothPath(LEFT_HILL, false);
  const right = smoothPath(RIGHT_HILL, false);
  return {
    id: 'scene-train',
    gradient: { from: '#9DBDD0', to: '#D9E8EF', toOffset: 0.75 },
    symbols: [
      { id: 'left-top', d: left },
      { id: 'right-top', d: right },
    ],
    clips: [
      { id: 'left-hill', d: `${left} L-20,420 Z` },
      { id: 'right-hill', d: `${right} L620,420 Z` },
    ],
    shapes: [
      { d: circle(452, 104, 30), fill: blue(1), opacity: 0.9 },
      { d: ridge(176, 36, 5, 600, 400, 8), fill: blue(0.74) },
      { d: ridge(198, 14, 8, 600, 400, 7), fill: blue(0.62) },
      { d: ellipse(420, 206, 320, 16), fill: blue(0.96), opacity: 0.7 },
      { d: ridge(318, 22, 12, 600, 400, 6), fill: blue(0.45) },
      ...viaduct(blue),
      ...train(blue),
      { d: `${right} L620,420 Z`, fill: blue(0.3) },
      ...teaRows('right-top', 'right-hill', blue(0.17), 18, -1.2, 11),
      { d: `${left} L-20,420 Z`, fill: blue(0.24) },
      ...teaRows('left-top', 'left-hill', blue(0.12), 30, 0.8, 12),
      { d: left, stroke: blue(0.55), strokeWidth: 2.2 },
      { d: canopy(366, 31, 30, -10, 610, 410), fill: blue(0.12) },
      { d: canopy(388, 37, 26, -10, 610, 410), fill: blue(0.03) },
    ],
  };
}

function waves(colour: (t: number) => string): SceneShape[] {
  const random = seeded(19);
  let ripples = '';
  for (let k = 0; k < 90; k++) {
    const depth = random();
    const y = 222 + depth * depth * 175;
    ripples += `M${(random() * 640 - 20).toFixed(1)} ${y.toFixed(1)}h${(12 + depth * 70).toFixed(1)}`;
  }
  let glitter = '';
  for (let k = 0; k < 18; k++) {
    const spread = 8 + k * 3;
    glitter += `M${(430 + (random() - 0.5) * spread * 2 - spread / 2).toFixed(1)} ${(224 + k * 8 + random() * 4).toFixed(1)}h${String(spread)}`;
  }
  return [
    { d: ripples, stroke: colour(0.66), strokeWidth: 2, round: true, opacity: 0.7 },
    { d: glitter, stroke: colour(0.97), strokeWidth: 2, round: true, opacity: 0.7 },
  ];
}

/** One stilt fisherman: pole, crossbar, seated figure and rod. */
function fisherman(x: number, scale: number, rodTip: number, ink: string): SceneShape[] {
  const at = `translate(${String(x)} 262) scale(${String(scale)})`;
  return [
    {
      d: `${rect(-1.8, 4, 3.6, 170)}${rect(-13, 30, 26, 3.2)}${circle(0, -16, 6.2)}M-5 -9 Q3 -8 5 8 L6 30 L-4 30 Q-7 10 -5 -9 Z`,
      fill: ink,
      transform: at,
    },
    {
      d: 'M5 29 L15 35 L13 54 M3 2 L15 9',
      stroke: ink,
      strokeWidth: 3,
      round: true,
      transform: at,
    },
    {
      d: `M14 9 L${String(rodTip)} -44 L${String(rodTip + 3)} 34`,
      stroke: ink,
      strokeWidth: 1.2,
      round: true,
      transform: at,
    },
  ];
}

/** Stilt fishing on the south coast at sunset, with a palm leaning into the frame. */
export function coastScene(): Scene {
  const teal = ramp('#0E2F33', '#D3EAE5');
  const ink = teal(0.06);
  const fronds = [
    [24, 74, 40, 40],
    [6, 128, 36, 100],
    [58, 156, 60, 128],
    [152, 74, 130, 56],
    [186, 126, 160, 92],
    [120, 26, 110, 52],
    [48, 30, 70, 54],
  ] as const;
  return {
    id: 'scene-coast',
    gradient: { from: '#A8C1BE', to: '#CDE4E0', toOffset: 0.55 },
    symbols: [],
    clips: [],
    shapes: [
      { d: circle(430, 190, 34), fill: teal(1) },
      { d: rect(0, 214, 600, 186), fill: teal(0.5) },
      { d: rect(0, 210, 600, 7), fill: teal(0.82), opacity: 0.7 },
      ...waves(teal),
      ...fisherman(178, 0.82, 72, ink),
      ...fisherman(262, 0.92, 66, ink),
      ...fisherman(350, 0.78, 72, ink),
      ...fisherman(512, 1.05, 66, ink),
      { d: 'M-20 400 Q 90 352 230 372 Q 300 382 330 400 Z', fill: teal(0.84) },
      { d: 'M-34 410 C 6 300 38 182 92 98 L 101 104 C 52 188 26 302 -4 410 Z', fill: ink },
      {
        d: fronds
          .map(([x, y, cx, cy]) => `M96 100 Q${String(cx)} ${String(cy)} ${String(x)} ${String(y)}`)
          .join(''),
        stroke: ink,
        strokeWidth: 7,
        round: true,
      },
    ],
  };
}

/** Sigiriya rock at first light above layers of forest. */
export function sigiriyaScene(): Scene {
  const warm = ramp('#3A1A12', '#F7DFBA');
  return {
    id: 'scene-sigiriya',
    gradient: { from: '#AF947A', to: '#F3DBB7', toOffset: 0.7 },
    symbols: [],
    clips: [],
    shapes: [
      { d: circle(164, 196, 38), fill: warm(1) },
      { d: ridge(250, 30, 21, 600, 400, 8), fill: warm(0.74) },
      { d: ellipse(300, 268, 360, 14), fill: warm(0.92), opacity: 0.7 },
      {
        d: 'M236 300 C250 250 258 180 266 132 C270 116 284 106 304 105 L368 105 C386 106 394 116 397 132 C405 180 414 250 428 300 Z',
        fill: warm(0.26),
      },
      {
        d: 'M352 105 L368 105 C386 106 394 116 397 132 C405 180 414 250 428 300 L396 300 C388 250 382 180 376 134 C373 118 366 108 352 105 Z',
        fill: warm(0.12),
        opacity: 0.85,
      },
      { d: canopy(108, 7, 10, 270, 394, 114), fill: warm(0.14) },
      { d: canopy(300, 3, 26, -10, 610, 410), fill: warm(0.4) },
      { d: canopy(326, 11, 30, -10, 610, 410), fill: warm(0.28) },
      { d: canopy(352, 19, 34, -10, 610, 410), fill: warm(0.16) },
      { d: canopy(378, 23, 38, -10, 610, 410), fill: warm(0.06) },
      {
        d: 'M120 112 q6 -6 12 0 q6 -6 12 0 M150 134 q4 -4 8 0 q4 -4 8 0 M96 140 q4 -4 8 0 q4 -4 8 0',
        stroke: warm(0.2),
        strokeWidth: 2,
        round: true,
      },
    ],
  };
}
