/**
 * Draws a picture onto the page layers and builds the scoring masks.
 * Pictures are in page units (0–1000); `side` is the page size in CSS px.
 */
import { RASTER_SCALE, rasterize, strokePath } from '../../core/draw/raster.js';
import { PAGE } from './shapes.js';
import { crayonById } from './content.js';
import { buildGrid } from './habits.js';

const DOT_RADIUS = { 1: 20, 2: 17, 3: 14 };
const DOT_RING = 3;
const ALPHA_ON = 110;

function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

/** Runs `draw` with the context scaled from page units to CSS px. */
function inUnits(ctx, side, draw) {
  ctx.save();
  ctx.scale(side / PAGE, side / PAGE);
  draw();
  ctx.restore();
}

/** Clips to the page outside `polygons` (each clip narrows the last). */
function clipOutside(ctx, polygons) {
  for (const points of polygons) {
    ctx.beginPath();
    ctx.rect(-PAGE, -PAGE, PAGE * 3, PAGE * 3);
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.clip('evenodd');
  }
}

/** Outlines as seen: a region's line is hidden where a later region covers it. Marks go on top. */
function strokeOutlines(ctx, picture, extra, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = picture.outline + extra * 2;
  picture.regions.forEach((region, i) => {
    ctx.save();
    clipOutside(ctx, picture.regions.slice(i + 1).map((later) => later.points));
    polygon(ctx, region.points);
    ctx.stroke();
    ctx.restore();
  });
  for (const mark of picture.marks) {
    if (mark.dot) {
      ctx.beginPath();
      ctx.arc(mark.dot[0], mark.dot[1], mark.dot[2] + extra, 0, Math.PI * 2);
      ctx.fill();
    } else {
      strokePath(ctx, mark.line.map(([x, y]) => ({ x, y })), { width: mark.width + extra * 2, color });
    }
  }
}

/** Paper with the suggested-colour dots (under the ink). */
export function drawPaper(ctx, { picture, side, colors }) {
  ctx.clearRect(0, 0, side, side);
  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, side, side);
  const radius = DOT_RADIUS[picture.level] ?? DOT_RADIUS[1];
  inUnits(ctx, side, () => {
    for (const region of picture.regions) {
      ctx.beginPath();
      ctx.arc(region.dot[0], region.dot[1], radius, 0, Math.PI * 2);
      ctx.fillStyle = crayonById(region.color).hex;
      ctx.fill();
      ctx.lineWidth = DOT_RING;
      ctx.strokeStyle = colors.ink;
      ctx.stroke();
    }
  });
}

/** Outlines and marks (over the ink, so lines stay crisp). */
export function drawOutline(ctx, { picture, side, colors }) {
  ctx.clearRect(0, 0, side, side);
  inUnits(ctx, side, () => strokeOutlines(ctx, picture, 0, colors.ink));
}

/** Visible colouring area (regions minus outlines and marks) and the same widened by `band` units. */
export function targetMasks(picture, side, band) {
  const target = rasterize(side, side, (ctx) => inUnits(ctx, side, () => {
    ctx.fillStyle = 'black';
    for (const region of picture.regions) {
      polygon(ctx, region.points);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'destination-out';
    strokeOutlines(ctx, picture, 0, 'black');
  }));
  const targetBand = rasterize(side, side, (ctx) => inUnits(ctx, side, () => {
    ctx.fillStyle = 'black';
    for (const region of picture.regions) {
      polygon(ctx, region.points);
      ctx.fill();
    }
    strokeOutlines(ctx, picture, band, 'black');
  }));
  return { target, targetBand };
}

/**
 * Solid ink as drawn (no grain or pressure): pencil strokes add, eraser strokes cut.
 * @param {import('../../core/draw/surface.js').Stroke[]} strokes CSS px
 */
export function inkMask(strokes, side) {
  const k = side / PAGE;
  return rasterize(side, side, (ctx) => {
    for (const stroke of strokes) {
      ctx.globalCompositeOperation = stroke.style.tool === 'eraser' ? 'destination-out' : 'source-over';
      strokePath(ctx, stroke.points, { width: stroke.style.width * k, color: 'black' });
    }
  });
}

/** True when any mask pixel is on. */
export function anyOn(mask) {
  for (let a = 3; a < mask.length; a += 4) if (mask[a] > ALPHA_ON) return true;
  return false;
}

/**
 * Label grid at the scoring scale: which region each cell shows, and the
 * distance to the nearest border (see habits.buildGrid).
 */
export function labelGrid(picture, side) {
  const w = Math.max(1, Math.ceil(side * RASTER_SCALE));
  const labels = new Uint8Array(w * w);
  picture.regions.forEach((region, i) => {
    const mask = rasterize(side, side, (ctx) => inUnits(ctx, side, () => {
      ctx.fillStyle = 'black';
      polygon(ctx, region.points);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      for (const later of picture.regions.slice(i + 1)) {
        polygon(ctx, later.points);
        ctx.fill();
      }
      strokeOutlines(ctx, picture, 0, 'black');
    }));
    for (let p = 0, a = 3; p < labels.length; p++, a += 4) if (mask[a] > ALPHA_ON) labels[p] = i + 1;
  });
  return buildGrid(labels, w, w, PAGE / (side * RASTER_SCALE), picture.regions.length);
}

/** Dashed rings around white gaps (page units → CSS px). */
export function drawGapRings(ctx, { gaps, side, color }) {
  inUnits(ctx, side, () => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.setLineDash([18, 12]);
    for (const gap of gaps) {
      ctx.beginPath();
      ctx.arc(gap.x, gap.y, gap.r + 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}
