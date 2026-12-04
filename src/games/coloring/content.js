/**
 * Coloring content: original line-art pictures (our own simple drawings),
 * the 12-colour pencil box, and the scoring and coaching constants.
 * All sizes are page units (the square page is 1000 × 1000).
 */
import { capAbove, circle, ellipse, heart, rect, smooth, star } from './shapes.js';

/**
 * @typedef {{points: import('./shapes.js').Pt[], color: string, dot: import('./shapes.js').Pt}} Region
 *   `color` is the suggested crayon id; `dot` where its colour dot sits
 * @typedef {{line?: import('./shapes.js').Pt[], width?: number, dot?: [number, number, number]}} Mark
 *   a stem, string or eye drawn in the outline colour; not coloured in
 * @typedef {{id: string, name: string, level: number, outline: number, regions: Region[], marks: Mark[]}} Picture
 */

export const LEVELS = [1, 2, 3];
export const DEFAULT_LEVEL = 1;
export const PICTURES_PER_WORLD = { quick: 2, standard: 3, long: 5 };

/** Crayon colours are content (they are the pencils in the box), so they live here, not in themes. */
export const CRAYONS = [
  { id: 'red', name: 'Red', hex: '#e2322d' },
  { id: 'orange', name: 'Orange', hex: '#f5841f' },
  { id: 'yellow', name: 'Yellow', hex: '#f9d423' },
  { id: 'lime', name: 'Lime', hex: '#9ccc3c' },
  { id: 'green', name: 'Green', hex: '#2e9e4a' },
  { id: 'sky', name: 'Sky blue', hex: '#55b8ee' },
  { id: 'blue', name: 'Blue', hex: '#2a5bd7' },
  { id: 'purple', name: 'Purple', hex: '#8a4fc7' },
  { id: 'pink', name: 'Pink', hex: '#f27fb2' },
  { id: 'peach', name: 'Peach', hex: '#f6c39b' },
  { id: 'brown', name: 'Brown', hex: '#8b5a2b' },
  { id: 'grey', name: 'Grey', hex: '#8c939c' },
];

/** Pencil width and outline width per level. */
export const BRUSH_WIDTH = { 1: 26, 2: 20, 3: 14 };
export const ERASER_FACTOR = 1.5;
export const OUTLINE_WIDTH = { 1: 16, 2: 11, 3: 7 };

/** Pencil opacity: Apple Pencil pressure 0–1 maps to MIN..1; fingers and mouse use FIXED. */
export const OPACITY = { min: 0.25, perPressure: 1.2, fixed: 0.85 };

/** Ink this far past the outline still counts as inside, per Picky. */
export const PICKY_BAND = { easy: 12, normal: 8, hard: 4 };

export const SCORE_GOALS = { coverageGoal: 0.95, precisionGoal: 0.97 };
export const BASE_WEIGHT = 0.85;
export const HABIT_POINTS = 5;

/** Habit thresholds (guesses; tune after the iPad check). */
export const HABITS = {
  /** Edge first: the first strokes, as much ink as goes once round this share of the border, and how much must hug it. */
  edgePerimeterShare: 0.8,
  edgeNearFraction: 0.7,
  /** "Near the border" = stroke centre within half the pencil plus this many units. */
  edgeSlack: 9,
  /** Same direction: resample step, max angle spread (0 = all parallel, 1 = any way), max reversals per 100 units. */
  sampleStep: 8,
  maxSpread: 0.5,
  maxReversalsPer100: 0.8,
  /** A turn sharper than this (cosine) is a back-and-forth reversal. */
  reversalCos: -0.5,
  /** No gaps: a hole must be at least this share of its region, ignoring a strip this wide along the border. */
  gapFraction: 0.01,
  gapFringe: 6,
};

/** Live tips while colouring, once per picture each. */
export const LIVE = {
  scribbleMinLength: 800,
  scribbleReversalsPer100: 1.2,
  edgeNearFraction: 0.3,
  tipMs: 4000,
};

export const TIPS = {
  scribble: 'Try slow strokes going the same way',
  edge: 'Try tracing the edge first, then fill in',
  gaps: 'Look for white gaps and fill them in',
  coverage: 'Colour every part, right up to the lines',
  precision: 'Try to stay inside the lines',
  edgePraise: 'Great, you traced the edge first!',
  smoothPraise: 'Nice smooth strokes!',
  allPraise: 'Beautiful colouring!',
  empty: 'Colour the picture first!',
};

const r = (points, color, dot) => ({ points, color, dot });

/** Apple body shared by levels 1 and 2. */
const APPLE = smooth([[500, 290], [620, 220], [770, 260], [840, 420], [810, 620], [710, 800], [585, 865], [500, 835],
  [415, 865], [290, 800], [190, 620], [160, 420], [230, 260], [380, 220]]);
const FISH = smooth([[120, 500], [240, 340], [440, 280], [630, 330], [760, 450], [900, 300], [880, 500], [900, 700],
  [760, 550], [630, 670], [440, 720], [240, 660]]);
const BALLOON = smooth([[500, 90], [700, 160], [790, 360], [730, 580], [590, 730], [500, 770], [410, 730], [270, 580],
  [210, 360], [300, 160]]);
const ROCKET = smooth([[610, 760], [390, 760], [370, 520], [390, 260], [500, 90], [610, 260], [630, 520]]);
/** Wavy water line from x 60 to 940. */
const WAVES = Array.from({ length: 45 }, (_, i) => [60 + i * 20, 850 - 30 * Math.sin((i / 44) * Math.PI * 4)]);
const LEAF = (x, y, len, lift) => smooth([[x, y], [x + len * 0.45, y - lift - 50], [x + len, y - lift], [x + len * 0.55, y - lift + 45]], 8);
const CROWN = smooth([[500, 90], [650, 120], [790, 230], [820, 400], [740, 540], [580, 600], [420, 600], [260, 540],
  [180, 400], [210, 230], [350, 120]]);

/** @type {Picture[]} */
export const PICTURES = [
  // Level 1: one big region, thick outline.
  {
    id: 'apple-1', name: 'Apple', level: 1, outline: OUTLINE_WIDTH[1],
    regions: [r(APPLE, 'red', [500, 560])],
    marks: [{ line: [[500, 290], [510, 200], [530, 120]], width: 26 }],
  },
  {
    id: 'star-1', name: 'Star', level: 1, outline: OUTLINE_WIDTH[1],
    regions: [r(star(500, 540, 440, 190), 'yellow', [500, 560])],
    marks: [],
  },
  {
    id: 'balloon-1', name: 'Balloon', level: 1, outline: OUTLINE_WIDTH[1],
    regions: [r(BALLOON, 'sky', [500, 420])],
    marks: [{ line: [[500, 770], [470, 830], [530, 890], [495, 950]], width: 12 }],
  },
  {
    id: 'heart-1', name: 'Heart', level: 1, outline: OUTLINE_WIDTH[1],
    regions: [r(heart(500, 470, 400), 'pink', [500, 500])],
    marks: [],
  },
  {
    id: 'fish-1', name: 'Fish', level: 1, outline: OUTLINE_WIDTH[1],
    regions: [r(FISH, 'orange', [480, 560])],
    marks: [{ dot: [270, 460, 28] }],
  },

  // Level 2: 2–3 regions.
  {
    id: 'apple-2', name: 'Apple with a leaf', level: 2, outline: OUTLINE_WIDTH[2],
    regions: [
      r(APPLE, 'red', [500, 560]),
      r(rect(478, 110, 44, 190), 'brown', [500, 240]),
      r(LEAF(530, 210, 260, 60), 'green', [680, 170]),
    ],
    marks: [],
  },
  {
    id: 'house-2', name: 'House', level: 2, outline: OUTLINE_WIDTH[2],
    regions: [
      r(rect(200, 440, 600, 460), 'yellow', [330, 620]),
      r([[120, 460], [500, 110], [880, 460]], 'red', [500, 340]),
      r(rect(560, 620, 150, 280), 'brown', [635, 760]),
    ],
    marks: [],
  },
  {
    id: 'fish-2', name: 'Fish with a tail', level: 2, outline: OUTLINE_WIDTH[2],
    regions: [
      r(smooth([[700, 500], [900, 290], [870, 500], [900, 710]], 10), 'yellow', [830, 500]),
      r(ellipse(450, 500, 330, 220), 'orange', [470, 560]),
    ],
    marks: [{ dot: [260, 450, 24] }],
  },
  {
    id: 'tree-2', name: 'Tree', level: 2, outline: OUTLINE_WIDTH[2],
    regions: [
      r(rect(430, 520, 140, 400), 'brown', [500, 780]),
      r(CROWN, 'green', [500, 350]),
    ],
    marks: [],
  },
  {
    id: 'hot-air-2', name: 'Hot air balloon', level: 2, outline: OUTLINE_WIDTH[2],
    regions: [
      r(smooth([[500, 70], [720, 140], [800, 330], [700, 540], [560, 640], [440, 640], [300, 540], [200, 330], [280, 140]]), 'purple', [500, 330]),
      r(rect(410, 790, 180, 140), 'brown', [500, 860]),
    ],
    marks: [{ line: [[450, 640], [430, 790]], width: 10 }, { line: [[550, 640], [570, 790]], width: 10 }],
  },

  // Level 3: 4–6 smaller regions, thin outline.
  {
    id: 'house-3', name: 'House with a chimney', level: 3, outline: OUTLINE_WIDTH[3],
    regions: [
      r(rect(640, 150, 90, 220), 'grey', [685, 230]),
      r(rect(200, 450, 600, 450), 'yellow', [500, 500]),
      r([[130, 470], [500, 150], [870, 470]], 'red', [500, 360]),
      r(rect(440, 660, 130, 240), 'brown', [505, 780]),
      r(rect(250, 560, 140, 130), 'sky', [320, 625]),
      r(rect(620, 560, 140, 130), 'sky', [690, 625]),
    ],
    marks: [],
  },
  {
    id: 'rocket-3', name: 'Rocket', level: 3, outline: OUTLINE_WIDTH[3],
    regions: [
      r(smooth([[500, 760], [580, 860], [500, 960], [420, 860]], 8), 'yellow', [500, 860]),
      r([[380, 560], [250, 760], [380, 720]], 'orange', [335, 700]),
      r([[620, 560], [750, 760], [620, 720]], 'orange', [665, 700]),
      r(ROCKET, 'grey', [500, 640]),
      r(capAbove(ROCKET, 260), 'red', [500, 200]),
      r(circle(500, 420, 75), 'sky', [500, 420]),
    ],
    marks: [],
  },
  {
    id: 'butterfly-3', name: 'Butterfly', level: 3, outline: OUTLINE_WIDTH[3],
    regions: [
      r(smooth([[480, 450], [330, 170], [130, 160], [120, 360], [300, 480]]), 'purple', [260, 320]),
      r(smooth([[520, 450], [670, 170], [870, 160], [880, 360], [700, 480]]), 'purple', [740, 320]),
      r(smooth([[480, 520], [300, 540], [180, 720], [300, 840], [460, 700]]), 'pink', [320, 690]),
      r(smooth([[520, 520], [700, 540], [820, 720], [700, 840], [540, 700]]), 'pink', [680, 690]),
      r(ellipse(500, 520, 45, 300), 'brown', [500, 520]),
    ],
    marks: [{ line: [[490, 230], [440, 120], [400, 90]], width: 9 }, { line: [[510, 230], [560, 120], [600, 90]], width: 9 }],
  },
  {
    id: 'tree-3', name: 'Apple tree', level: 3, outline: OUTLINE_WIDTH[3],
    regions: [
      r(rect(440, 560, 120, 370), 'brown', [500, 800]),
      r(CROWN, 'green', [500, 220]),
      r(circle(330, 380, 55), 'red', [330, 380]),
      r(circle(620, 280, 55), 'red', [620, 280]),
      r(circle(620, 480, 55), 'red', [620, 480]),
    ],
    marks: [],
  },
  {
    id: 'boat-3', name: 'Sailboat', level: 3, outline: OUTLINE_WIDTH[3],
    regions: [
      r([...WAVES, [940, 950], [60, 950]], 'blue', [800, 900]),
      r([[180, 680], [820, 680], [700, 820], [300, 820]], 'brown', [500, 750]),
      r([[480, 150], [480, 640], [200, 640]], 'yellow', [400, 500]),
      r([[520, 230], [520, 640], [740, 640]], 'orange', [580, 540]),
      r([[520, 100], [650, 135], [520, 170]], 'red', [560, 135]),
    ],
    marks: [{ line: [[500, 100], [500, 680]], width: 14 }],
  },
];

export const picturesForLevel = (level) => PICTURES.filter((p) => p.level === level);
export const pictureById = (id) => PICTURES.find((p) => p.id === id) ?? null;
export const crayonById = (id) => CRAYONS.find((c) => c.id === id) ?? CRAYONS[0];
