// Imported divisions of the field (#7): any partition line — nebuly, embattled,
// dovetailed — drawn as artwork and painted in the field's two tinctures.
//
// The file's colours are ignored; SHAPE ORDER decides the tinctures, because
// common sources draw both halves in the same colour (heraldicart.org's mono
// "Device" files fill both white). The rule:
//   - If the first of several filled shapes covers the whole drawing it is
//     the GROUND (Tincture 1) and its bounds frame the division; otherwise the
//     page frames it.
//   - Every other filled shape paints Tincture 2.
//   - Strokes, text and unfilled shapes are ignored (outlines and captions).
//
// Sources draw on their own escutcheon, whose outline rarely matches ours, so
// a Tincture 2 region would stop short of our shield's edge and leave a
// sliver of Tincture 1. To prevent that, region edges that run along the
// ground's outline are pushed outward ("bleed"); the shield clip trims them.

import {
  svgBox, shapeList, segsBounds, segsToD,
  type Box, type Seg,
} from './svgGeometry';
import { innerOf } from './importCharge';
import { normaliseImport, scopeName } from './svgStyles';

export interface ImportedDivision {
  id: string;
  label: string;
  category?: string;
  /** The box (ground bounds, else page) stretched onto the field box. */
  box: Box;
  /** Tincture 2 regions, one absolute path each, in the art's user space. */
  regions: string[];
}

type Pt = [number, number];

function isFilled(fill: string): boolean {
  return fill !== 'none' && fill !== 'transparent' && fill !== '';
}

function cubicAt(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

/** The outline as a dense polyline (list of segments). */
function polyline(segs: Seg[]): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  let cur: Pt = [0, 0], start: Pt = [0, 0];
  for (const s of segs) {
    if (s.c === 'Z') { out.push([cur, start]); cur = start; continue; }
    if (s.c !== 'C') {
      const e: Pt = [s.p[0], s.p[1]];
      if (s.c === 'M') cur = start = e;
      else { out.push([cur, e]); cur = e; }
      continue;
    }
    const p1: Pt = [s.p[0], s.p[1]], p2: Pt = [s.p[2], s.p[3]], p3: Pt = [s.p[4], s.p[5]];
    let prev = cur;
    for (let k = 1; k <= 24; k++) {
      const q = cubicAt(cur, p1, p2, p3, k / 24);
      out.push([prev, q]);
      prev = q;
    }
    cur = p3;
  }
  return out;
}

function distToPoly(p: Pt, poly: [Pt, Pt][]): number {
  let best = Infinity;
  for (const [a, b] of poly) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
    const ex = a[0] + t * dx - p[0], ey = a[1] + t * dy - p[1];
    const d = ex * ex + ey * ey;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/**
 * Push every segment of `segs` that runs along `ground`'s outline (both ends
 * and its midpoint within `eps`) radially outward from `centre` by `push`.
 * A pushed endpoint drags the neighbouring segment's end with it, so a
 * partition line that meets the outline simply continues outward.
 */
export function bleed(segs: Seg[], ground: Seg[], centre: Pt, push: number, eps: number): Seg[] {
  const poly = polyline(ground);
  const on = (p: Pt): boolean => distToPoly(p, poly) <= eps;
  const out: Seg[] = segs.map((s) => (s.c === 'Z' ? s : { ...s, p: [...s.p] } as Seg));
  const move = (arr: number[], i: number): void => {
    const dx = arr[i] - centre[0], dy = arr[i + 1] - centre[1];
    const len = Math.hypot(dx, dy) || 1;
    arr[i] += (dx / len) * push;
    arr[i + 1] += (dy / len) * push;
  };
  // Which point indices to push: [segment index, coordinate offset].
  const pushSet = new Set<string>();
  const mark = (k: number, off: number): void => { pushSet.add(`${k}:${off}`); };

  let cur: Pt = [0, 0], start: Pt = [0, 0];
  let curRef: [number, number] = [-1, 0]; // which seg/offset holds the current point
  let startRef: [number, number] = [-1, 0];
  segs.forEach((s, k) => {
    if (s.c === 'M') {
      cur = start = [s.p[0], s.p[1]];
      curRef = startRef = [k, 0];
      return;
    }
    let end: Pt, mid: Pt;
    if (s.c === 'Z') {
      end = start;
      mid = [(cur[0] + end[0]) / 2, (cur[1] + end[1]) / 2];
    } else if (s.c !== 'C') {
      end = [s.p[0], s.p[1]];
      mid = [(cur[0] + end[0]) / 2, (cur[1] + end[1]) / 2];
    } else {
      end = [s.p[4], s.p[5]];
      mid = cubicAt(cur, [s.p[0], s.p[1]], [s.p[2], s.p[3]], end, 0.5);
    }
    if (on(cur) && on(end) && on(mid)) {
      if (curRef[0] >= 0) mark(curRef[0], curRef[1]);
      if (s.c === 'Z') {
        mark(startRef[0], startRef[1]);
      } else if (s.c !== 'C') {
        mark(k, 0);
      } else {
        mark(k, 0); mark(k, 2); mark(k, 4);
      }
    }
    if (s.c === 'Z') { cur = start; curRef = startRef; }
    else { cur = end; curRef = [k, s.c === 'C' ? 4 : 0]; }
  });
  for (const key of pushSet) {
    const [k, off] = key.split(':').map(Number);
    const s = out[k];
    if (s.c !== 'Z') move(s.p as unknown as number[], off);
  }
  return out;
}

export function divisionFromSvg(
  id: string,
  svg: string,
  opts: { label?: string; category?: string } = {},
): ImportedDivision | null {
  const inner = normaliseImport(innerOf(svg), scopeName('d', id));
  const shapes = shapeList(inner)
    .filter((s) => isFilled(s.fill))
    .map((s) => ({ ...s, b: segsBounds(s.segs) }))
    .filter((s): s is typeof s & { b: Box } => s.b !== null);
  if (!shapes.length) return null;

  const all = segsBounds(shapes.flatMap((s) => s.segs))!;
  const first = shapes[0];
  // A lone shape is always a region; a ground needs something on top of it.
  const isGround = shapes.length > 1 && first.b.w >= 0.9 * all.w && first.b.h >= 0.9 * all.h;

  let box: Box;
  let regions: Seg[][];
  if (isGround) {
    box = first.b;
    const centre: Pt = [box.x + box.w / 2, box.y + box.h / 2];
    const size = Math.max(box.w, box.h);
    regions = shapes.slice(1).map((s) => bleed(s.segs, first.segs, centre, 0.35 * size, 0.01 * size));
  } else {
    box = svgBox(svg);
    regions = shapes.map((s) => s.segs);
  }
  return {
    id,
    label: opts.label ?? id,
    category: opts.category,
    box,
    regions: regions.map(segsToD).filter(Boolean),
  };
}
