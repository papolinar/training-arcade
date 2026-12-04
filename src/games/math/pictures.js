/**
 * Pictures as inline SVG strings built only from our own integers. Colours
 * come from classes in style.css (theme tokens), never from here.
 *
 * - × : equal groups (circles of dots) or an array (rows of dots)
 * - ÷ : cookies in a pile beside empty plates, or dealt onto the plates
 * - ± to 20: ten-frames; ± past 20: base-ten blocks
 */
const TEN_FRAME_LIMIT = 20;

const svg = (w, h, body, label) =>
  `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
const circle = (cls, x, y, r) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
const text = (x, y, value, cls = 'm-label') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="middle">${value}</text>`;

/** Dot positions for 1–5 dots inside a group circle (centre 0,0), dice-like. */
const GROUP_DOTS = {
  1: [[0, 0]],
  2: [[-14, 0], [14, 0]],
  3: [[0, -15], [-15, 11], [15, 11]],
  4: [[-14, -14], [14, -14], [-14, 14], [14, 14]],
  5: [[-17, -17], [17, -17], [0, 0], [-17, 17], [17, 17]],
};

/** × as equal groups: `groups` circles with `size` dots; `count` adds skip-count labels. */
export function groupsPicture(groups, size, { count = false } = {}) {
  const cell = 110;
  const h = count ? 140 : 110;
  let body = '';
  for (let g = 0; g < groups; g++) {
    const cx = g * cell + cell / 2;
    body += circle('m-group', cx, 55, 48);
    for (const [dx, dy] of GROUP_DOTS[size]) body += circle('m-dot', cx + dx, 55 + dy, 10);
    if (count) body += text(cx, 134, size * (g + 1));
  }
  return svg(groups * cell, h, body, `${groups} groups of ${size}`);
}

/** × as an array: `rows` rows of `cols` dots; `count` adds running totals at each row's end. */
export function arrayPicture(rows, cols, { count = false } = {}) {
  const step = 36;
  const labelW = count ? 56 : 0;
  const w = cols * step + 12 + labelW;
  const h = rows * step + 12;
  let body = `<rect class="m-tray" x="2" y="2" width="${cols * step + 8}" height="${h - 4}" rx="10"/>`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) body += circle('m-dot', 24 + c * step, 24 + r * step, 12);
    if (count) body += text(cols * step + 12 + labelW / 2, 32 + r * step, cols * (r + 1));
  }
  return svg(w, h, body, `${rows} rows of ${cols}`);
}

/** Cookie positions in a grid of up to 4 per row, centred on (cx, top). */
function cookieGrid(n, cx, top, per = 4, step = 26) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / per);
    const inRow = Math.min(per, n - row * per);
    const col = i % per;
    out.push([cx + (col - (inRow - 1) / 2) * step, top + row * step]);
  }
  return out;
}

const cookie = ([x, y]) => `<g class="m-cookie"><circle cx="${x}" cy="${y}" r="11"/><circle class="m-chip" cx="${x - 3}" cy="${y - 3}" r="2.2"/><circle class="m-chip" cx="${x + 4}" cy="${y + 2}" r="2.2"/></g>`;

/** ÷ as sharing: `total` cookies and `plates` plates; `dealt` puts the same number on each plate. */
export function sharePicture(total, plates, { dealt = false } = {}) {
  const each = total / plates;
  const plateW = 120;
  const perPlateRows = Math.ceil(each / 4);
  const plateH = Math.max(56, perPlateRows * 26 + 24);
  const w = Math.max(plates * (plateW + 10), 10 * 26 + 20);
  const pileRows = dealt ? 0 : Math.ceil(total / 10);
  const pileH = pileRows * 26 + (pileRows ? 16 : 0);
  const h = pileH + plateH + 34;
  let body = '';
  if (!dealt) for (const pos of cookieGrid(total, w / 2, 20, 10)) body += cookie(pos);
  const left = (w - plates * (plateW + 10)) / 2 + 5;
  for (let p = 0; p < plates; p++) {
    const cx = left + p * (plateW + 10) + plateW / 2;
    const top = pileH + 6;
    body += `<rect class="m-plate" x="${cx - plateW / 2}" y="${top}" width="${plateW}" height="${plateH}" rx="${plateH / 2.4}"/>`;
    if (dealt) {
      for (const pos of cookieGrid(each, cx, top + 24)) body += cookie(pos);
      body += text(cx, top + plateH + 26, each);
    }
  }
  return svg(w, h, body, dealt ? `${total} shared onto ${plates} plates: ${each} each` : `${total} cookies and ${plates} plates`);
}

/**
 * Ten-frame cells for a ± problem. Kinds: 'a' first number, 'b' added part,
 * 'cross' taken away, 'gap' the missing part to find.
 */
export function tenFrameCells(p) {
  const cells = (n, kind) => Array(n).fill(kind);
  if (p.op === 'add') {
    if (p.hide === 'c') return [...cells(p.a, 'a'), ...cells(p.b, 'b')];
    const known = p.hide === 'a' ? p.b : p.a;
    return [...cells(known, 'a'), ...cells(p.c - known, 'gap')];
  }
  if (p.hide === 'b') return [...cells(p.c, 'a'), ...cells(p.a - p.c, 'gap')];
  return [...cells(p.c, 'a'), ...cells(p.b, 'cross')];
}

/** ± to 20 on one or two ten-frames (2 rows of 5 each). */
export function tenFramePicture(p) {
  const cells = tenFrameCells(p);
  const frames = Math.max(1, Math.ceil(cells.length / 10));
  const cell = 40;
  const frameW = cell * 5 + 8;
  const gap = 16;
  const w = frames * frameW + (frames - 1) * gap;
  const h = cell * 2 + 8;
  let body = '';
  for (let f = 0; f < frames; f++) {
    const x0 = f * (frameW + gap);
    body += `<rect class="m-frame" x="${x0 + 2}" y="2" width="${frameW - 4}" height="${h - 4}" rx="6"/>`;
    for (let i = 0; i < 10; i++) {
      const x = x0 + 4 + (i % 5) * cell;
      const y = 4 + Math.floor(i / 5) * cell;
      body += `<rect class="m-cell" x="${x}" y="${y}" width="${cell}" height="${cell}"/>`;
      const kind = cells[f * 10 + i];
      if (!kind) continue;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      if (kind === 'gap') body += circle('m-gap', cx, cy, 13);
      else body += circle(kind === 'b' ? 'm-dot-b' : 'm-dot', cx, cy, 14);
      if (kind === 'cross') body += `<path class="m-cross" d="M${cx - 12} ${cy - 12}L${cx + 12} ${cy + 12}M${cx + 12} ${cy - 12}L${cx - 12} ${cy + 12}"/>`;
    }
  }
  return svg(w, h, body, 'ten-frame');
}

/** One number as base-ten blocks: rods of ten and single cubes. Returns [svg body, width]. */
function blocks(n, x0, kind) {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const rodW = 16;
  const unit = 14;
  let body = '';
  for (let t = 0; t < tens; t++) {
    const x = x0 + t * (rodW + 6);
    body += `<rect class="m-rod ${kind}" x="${x}" y="10" width="${rodW}" height="${unit * 10}" rx="2"/>`;
    for (let k = 1; k < 10; k++) body += `<path class="m-seam" d="M${x} ${10 + k * unit}h${rodW}"/>`;
  }
  const onesX = x0 + tens * (rodW + 6) + (tens ? 6 : 0);
  for (let o = 0; o < ones; o++) {
    const x = onesX + Math.floor(o / 5) * (unit + 4);
    const y = 10 + unit * 10 - (o % 5 + 1) * (unit + 4) + 4;
    body += `<rect class="m-cube ${kind}" x="${x}" y="${y}" width="${unit}" height="${unit}" rx="2"/>`;
  }
  const width = tens * (rodW + 6) + (tens ? 6 : 0) + (ones ? Math.ceil(ones / 5) * (unit + 4) : 0);
  return [body, Math.max(width, unit)];
}

/** ± past 20 as base-ten blocks for both numbers, each labelled (missing-number problems stay within 20). */
export function baseTenPicture(p) {
  const known = [p.a, p.b];
  const sign = p.op === 'add' ? '+' : '−';
  let x = 8;
  let body = '';
  const [first, w1] = blocks(known[0], x, 'm-first');
  body += first + text(x + w1 / 2, 182, known[0]);
  x += w1 + 20;
  body += text(x + 14, 92, sign, 'm-sign');
  x += 48;
  const [second, w2] = blocks(known[1], x, 'm-second');
  body += second + text(x + w2 / 2, 182, known[1]);
  return svg(x + w2 + 8, 192, body, `base-ten blocks for ${known[0]} and ${known[1]}`);
}

/** Hint picture for any problem. `dealt` deals ÷ cookies, labels count ×. */
export function hintPicture(p) {
  if (p.op === 'mul') return productPicture(p, { count: true });
  if (p.op === 'div') return sharePicture(p.a, p.b, { dealt: true });
  return Math.max(p.a, p.b, p.c) <= TEN_FRAME_LIMIT ? tenFramePicture(p) : baseTenPicture(p);
}

/** The picture always shown for × and ÷ (null for ±). */
export function problemPicture(p) {
  if (p.op === 'mul') return productPicture(p, { count: false });
  if (p.op === 'div') return sharePicture(p.a, p.b, { dealt: false });
  return null;
}

function productPicture(p, opts) {
  return p.layout === 'array' ? arrayPicture(p.a, p.b, opts) : groupsPicture(p.a, p.b, opts);
}

/** Which hint a problem gets, for the button label and tests. */
export function hintKind(p) {
  if (p.op === 'mul') return 'count';
  if (p.op === 'div') return 'deal';
  return Math.max(p.a, p.b, p.c) <= TEN_FRAME_LIMIT ? 'ten-frame' : 'base-ten';
}
