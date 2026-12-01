/**
 * The lined tracing sheet (from Trace Time): fits the text onto ruled rows as
 * large as the sheet allows, and draws paper, rules and the gray guide letters.
 *
 * A layout is { fs, lines: [{ t, x, top, mid, base, desc }] } in CSS px.
 */

export const sheetFont = (fontSize, family) => `400 ${fontSize}px ${family}`;

const MIN_FONT = 22;
const MAX_FONT = 320;

/**
 * Glyph metrics at 100 px, measured once per font.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} family
 */
export function measureFont(ctx, family) {
  ctx.font = sheetFont(100, family);
  const m = (s) => ctx.measureText(s);
  return {
    ascent: m('Hbdhkl').actualBoundingBoxAscent,
    xHeight: m('xvwz').actualBoundingBoxAscent,
    descent: m('gjpqy').actualBoundingBoxDescent,
  };
}

/**
 * @param {{text:string, singleGlyph:boolean, width:number, height:number,
 *          ctx:CanvasRenderingContext2D, family:string, metrics:ReturnType<typeof measureFont>}} opts
 */
export function layoutSheet({ text, singleGlyph, width, height, ctx, family, metrics }) {
  ctx.font = sheetFont(100, family);
  const widthAt100 = (t) => ctx.measureText(t).width / 100;
  const maxWidth = width - Math.max(40, width * 0.1);
  const rowFactor = (metrics.ascent + metrics.descent) / 100 + 0.42;
  const rowHeight = (fs) => rowFactor * fs;

  const build = (lines, fs) => {
    const rh = rowHeight(fs);
    const y0 = (height - lines.length * rh) / 2;
    return {
      fs,
      lines: lines.map((t, i) => {
        const top = y0 + i * rh + fs * 0.21;
        const base = top + (metrics.ascent * fs) / 100;
        return {
          t,
          x: (width - widthAt100(t) * fs) / 2,
          top,
          base,
          mid: base - (metrics.xHeight * fs) / 100,
          desc: base + (metrics.descent * fs) / 100,
        };
      }),
    };
  };
  const fits = (lines, fs) => lines.every((l) => widthAt100(l) * fs <= maxWidth) && lines.length * rowHeight(fs) <= height * 0.94;
  const largest = (linesAt) => {
    for (let fs = Math.min((height * 0.7) / rowFactor, MAX_FONT); fs > MIN_FONT; fs *= 0.95) {
      const lines = linesAt(fs);
      if (fits(lines, fs)) return build(lines, fs);
    }
    return build(linesAt(MIN_FONT), MIN_FONT);
  };

  if (!singleGlyph) return largest((fs) => wrapWords(text, (t) => widthAt100(t) * fs <= maxWidth));

  // Single glyphs ("A  A  A"): on a tall sheet, stacking the copies on more
  // rows makes them much bigger; keep whichever is clearly largest.
  const copies = text.split(/\s+/);
  let best = null;
  for (let rows = 1; rows <= copies.length; rows++) {
    const perRow = Math.ceil(copies.length / rows);
    const lines = [];
    for (let i = 0; i < copies.length; i += perRow) lines.push(copies.slice(i, i + perRow).join('  '));
    const candidate = largest(() => lines);
    if (!best || candidate.fs > best.fs * 1.08) best = candidate;
  }
  return best;
}

function wrapWords(text, fitsWidth) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (!line || fitsWidth(next)) line = next;
    else {
      out.push(line);
      line = word;
    }
  }
  out.push(line);
  return out;
}

/**
 * @param {CanvasRenderingContext2D} g
 * @param {{layout:any, width:number, height:number, family:string, colors:Record<string,string>}} opts
 */
export function drawSheet(g, { layout, width, height, family, colors }) {
  g.clearRect(0, 0, width, height);
  g.fillStyle = colors.paper;
  g.fillRect(0, 0, width, height);
  const marginX = Math.max(14, width * 0.035);
  g.strokeStyle = colors.margin;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(marginX, 0);
  g.lineTo(marginX, height);
  g.stroke();

  const rule = (y, color, lineWidth, dash) => {
    g.strokeStyle = color;
    g.lineWidth = lineWidth;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(width, y);
    g.stroke();
    g.setLineDash([]);
  };
  for (const row of layout.lines) {
    rule(row.top, colors.ruleTop, 2, []);
    rule(row.mid, colors.ruleMid, 1.6, [10, 8]);
    rule(row.base, colors.ruleBase, 3, []);
    rule(row.desc, colors.ruleDesc, 1.2, [3, 6]);
  }

  const fs = layout.fs;
  g.font = sheetFont(fs, family);
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  for (const row of layout.lines) {
    g.fillStyle = colors.guideFill;
    g.fillText(row.t, row.x, row.base);
    g.setLineDash([fs * 0.035, fs * 0.045]);
    g.lineWidth = Math.max(1.2, fs * 0.012);
    g.strokeStyle = colors.guideDash;
    g.strokeText(row.t, row.x, row.base);
    g.setLineDash([]);
  }
}

/**
 * Draws the guide text solid (optionally widened) for scoring masks.
 * @param {CanvasRenderingContext2D} x
 * @param {{layout:any, family:string, widen:number}} opts widen = extra stroke width in px
 */
export function drawLetterMask(x, { layout, family, widen }) {
  x.font = sheetFont(layout.fs, family);
  x.fillStyle = 'black';
  x.strokeStyle = 'black';
  x.lineJoin = 'round';
  for (const row of layout.lines) {
    x.fillText(row.t, row.x, row.base);
    if (widen > 0) {
      x.lineWidth = widen;
      x.strokeText(row.t, row.x, row.base);
    }
  }
}

/** Ink line width for a sheet (Trace Time). */
export const inkWidth = (layout) => Math.max(4, layout.fs * 0.075);
