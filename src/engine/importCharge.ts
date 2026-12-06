import type { ChargeDef } from './charges';
import { svgBox } from './svgGeometry';
import { normaliseImport, scopeName } from './svgStyles';

// Convert an arbitrary SVG string into a ChargeDef that fits the canonical
// 100x100 charge box. Pure and testable; the plugin layer reads files and feeds
// their contents here.

function round(v: number): number {
  return Number(v.toFixed(3));
}

/** Root user-space box (viewBox, else width/height in px, else 100x100). */
export function parseViewBox(svg: string): { x: number; y: number; w: number; h: number } {
  return svgBox(svg);
}

export function innerOf(svg: string): string {
  const m = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/i);
  return (m ? m[1] : svg).trim();
}

/** Remove explicit fill/stroke colours (keeping `none`) so a group fill applies. */
export function stripColours(inner: string): string {
  return inner.replace(/\s(fill|stroke)\s*=\s*"(?!none")[^"]*"/gi, '');
}

/** Distinct fill/stroke colours used in the markup (lower-cased, sans none). */
export function extractPalette(inner: string): string[] {
  const set = new Set<string>();
  const re = /\b(?:fill|stroke)\s*=\s*"([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner))) {
    const v = m[1].trim().toLowerCase();
    if (v && v !== 'none' && v !== 'transparent' && !v.startsWith('url(')) set.add(v);
  }
  return [...set];
}

const NAMED: Record<string, string> = {
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff',
  yellow: '#ffff00', gray: '#808080', grey: '#808080', silver: '#c0c0c0', gold: '#ffd700',
  navy: '#000080', maroon: '#800000', purple: '#800080', orange: '#ffa500',
};

/** Relative luminance (0 dark .. 1 light) of a CSS colour, or NaN if unknown. */
export function colourLuminance(colour: string): number {
  let c = colour.trim().toLowerCase();
  c = NAMED[c] ?? c;
  let r: number, g: number, b: number;
  const hex = /^#([0-9a-f]{3,8})$/.exec(c);
  const rgb = /^rgba?\(\s*([\d.]+)%?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/.exec(c);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((x) => x + x).join('');
    if (h.length < 6) return NaN;
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
  } else if (rgb) {
    const pct = c.includes('%');
    [r, g, b] = [rgb[1], rgb[2], rgb[3]].map((v) => (pct ? (Number(v) * 255) / 100 : Number(v)));
  } else {
    return NaN;
  }
  const lin = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Split a palette into two tone groups at the widest gap in luminance, so a
 * tile of any number of colours can be painted in a variation's two
 * tinctures. Returns [first, second] where `first` holds palette[0] (the
 * first colour painted, usually the tile's background). Colours of unknown
 * luminance join the first group. A one-colour palette yields [[], [it]] —
 * the art is the pattern and the first tincture is the ground behind it.
 */
export function splitTones(palette: string[]): [string[], string[]] {
  if (palette.length === 0) return [[], []];
  if (palette.length === 1) return [[], [palette[0]]];
  const known = palette.filter((c) => !Number.isNaN(colourLuminance(c)));
  const sorted = [...known].sort((a, b) => colourLuminance(a) - colourLuminance(b));
  let cut = 1, gap = -1;
  for (let i = 1; i < sorted.length; i++) {
    const d = colourLuminance(sorted[i]) - colourLuminance(sorted[i - 1]);
    if (d > gap) { gap = d; cut = i; }
  }
  const dark = new Set(sorted.slice(0, cut));
  const light = new Set(sorted.slice(cut));
  const firstIsDark = dark.has(palette[0]);
  const firstGroup = firstIsDark ? dark : light;
  const a = palette.filter((c) => firstGroup.has(c) || !known.includes(c));
  const b = palette.filter((c) => !a.includes(c));
  return [a, b];
}

/** Replace specific fill/stroke colours per `map` (keys lower-cased); others kept. */
export function applyColourMap(inner: string, map: Record<string, string>): string {
  return inner.replace(/\b(fill|stroke)(\s*=\s*)"([^"]+)"/gi, (full, attr, eq, val) => {
    const mapped = map[String(val).trim().toLowerCase()];
    return mapped ? `${attr}${eq}"${mapped}"` : full;
  });
}

export interface ImportOptions {
  /** Recolour the charge to the chosen tincture (treat as a silhouette). */
  recolor?: boolean;
  label?: string;
  /** Explicit plural for blazon (defaults to label + "s"). */
  plural?: string;
  article?: 'a' | 'an';
  /** Picker grouping label (e.g. the source subfolder path). */
  category?: string;
  /** Namespace for the art's ids and CSS (defaults to one derived from the id). */
  scope?: string;
}

export function chargeFromSvg(
  id: string,
  svg: string,
  opts: ImportOptions = {},
): ChargeDef {
  const { x, y, w, h } = parseViewBox(svg);
  // Self-contained markup: CSS resolved to attributes, ids namespaced (#9).
  const inner = normaliseImport(innerOf(svg), opts.scope ?? scopeName('c', id));
  const defaultRecolor = opts.recolor ?? true;
  const max = Math.max(w, h) || 100;
  const scale = 100 / max;
  // Centre the viewBox in the 100x100 box, honouring a non-zero origin.
  const tx = (100 - w * scale) / 2 - x * scale;
  const ty = (100 - h * scale) / 2 - y * scale;
  const transform = `translate(${round(tx)},${round(ty)}) scale(${round(scale)})`;
  const label = opts.label ?? id;

  return {
    id,
    singular: label,
    plural: opts.plural ?? `${label}s`,
    article: opts.article ?? 'a',
    category: opts.category,
    palette: extractPalette(inner),
    render: (fill: string, ropts?: { keepColour?: boolean; colourMap?: Record<string, string> }) => {
      // Per-instance keepColour wins; otherwise fall back to the import default
      // (i.e. the global "recolour imported charges" setting at load time).
      const keep = ropts?.keepColour ?? !defaultRecolor;
      let body: string;
      if (!keep) {
        body = `<g fill="${fill}" stroke="${fill}">${stripColours(inner)}</g>`;
      } else if (ropts?.colourMap && Object.keys(ropts.colourMap).length) {
        body = applyColourMap(inner, ropts.colourMap); // remap chosen colours, keep the rest
      } else {
        body = inner;
      }
      return `<g transform="${transform}">${body}</g>`;
    },
  };
}
