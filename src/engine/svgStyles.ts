// Make imported SVG markup self-contained before it is spliced into a page.
//
// Every coat of arms is inline SVG, and inline SVG shares ONE document with
// every other SVG on the page: ids are global, and a <style> block styles the
// whole page. Editors reuse the same names in every export (Illustrator's
// `.cls-1`, Inkscape's `linearGradient1`), so two imported assets — a charge on
// a custom variation tile, say — repaint each other (#9).
//
// normaliseImport() fixes that at import time:
//   1. CSS from <style> rules and style="" attributes is resolved onto each
//      element as presentation attributes (fill="…", stroke="…"), so the
//      recolour / palette / silhouette code, which works on attributes, sees
//      the art's real colours.
//   2. Every id gets an asset-specific prefix, and every reference to it
//      (url(#…), href="#…") follows.
//   3. Any CSS rule that cannot be resolved (descendant selectors, pseudo
//      classes, @-rules) is kept but scoped under a wrapper class unique to the
//      asset, so it can only ever match that asset's own elements.

/** SVG presentation properties that may be written as attributes. */
const PRESENTATION = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity',
  'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray',
  'stroke-dashoffset', 'opacity', 'display', 'visibility', 'clip-rule', 'clip-path',
  'mask', 'stop-color', 'stop-opacity', 'color', 'paint-order', 'vector-effect',
  'mix-blend-mode', 'filter', 'marker-start', 'marker-mid', 'marker-end',
]);

interface Rule {
  /** One compound selector: optional type, classes, optional id. */
  type?: string;
  classes: string[];
  id?: string;
  spec: number;
  order: number;
  decls: [string, string][];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDecls(text: string): [string, string][] {
  const out: [string, string][] = [];
  for (const part of text.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    const v = part.slice(i + 1).replace(/!important/i, '').trim();
    if (k && v) out.push([k, v]);
  }
  return out;
}

/** A compound selector we can match without a DOM: `tag`, `.a.b`, `#id`, `tag.a#id`, `*`. */
const SIMPLE = /^(\*|[a-zA-Z][\w-]*)?((?:[.#]-?[_a-zA-Z][\w-]*)*)$/;

function parseSimple(sel: string): Omit<Rule, 'order' | 'decls'> | null {
  const m = SIMPLE.exec(sel.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const classes: string[] = [];
  let id: string | undefined;
  for (const t of m[2].match(/[.#]-?[_a-zA-Z][\w-]*/g) ?? []) {
    if (t[0] === '.') classes.push(t.slice(1));
    else if (id) return null; // two ids — never matches, leave to the browser
    else id = t.slice(1);
  }
  const type = m[1] && m[1] !== '*' ? m[1].toLowerCase() : undefined;
  return { type, classes, id, spec: (id ? 100 : 0) + classes.length * 10 + (type ? 1 : 0) };
}

function attr(attrs: string, name: string): string | undefined {
  const r = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
  return r ? (r[1] ?? r[2]) : undefined;
}

function setAttr(attrs: string, name: string, value: string): string {
  const re = new RegExp(`(\\s)${escapeRe(name)}\\s*=\\s*(?:"[^"]*"|'[^']*')`, 'i');
  const v = value.replace(/"/g, "'");
  return re.test(attrs) ? attrs.replace(re, `$1${name}="${v}"`) : `${attrs} ${name}="${v}"`;
}

function removeAttr(attrs: string, name: string): string {
  return attrs.replace(new RegExp(`\\s${escapeRe(name)}\\s*=\\s*(?:"[^"]*"|'[^']*')`, 'i'), '');
}

/** A safe CSS/XML name fragment for an asset namespace. */
export function scopeName(kind: string, id: string): string {
  return `hw-${kind}-${id.replace(/[^A-Za-z0-9_-]+/g, '-')}`;
}

/**
 * Resolve CSS onto attributes, prefix ids with `ns`, and scope leftover CSS.
 * Pure string processing (no DOM), tolerant of unusual markup: anything it
 * does not understand is left as it was, but scoped.
 */
export function normaliseImport(inner: string, ns: string): string {
  // --- collect <style> rules ---------------------------------------------------
  const rules: Rule[] = [];
  const leftovers: string[] = [];
  let order = 0;
  let body = inner.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_all, cssRaw: string) => {
    const css = cssRaw.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    // Top-level rules only; @-blocks (media, font-face…) are kept as leftovers.
    let i = 0;
    while (i < css.length) {
      const open = css.indexOf('{', i);
      if (open < 0) break;
      const sel = css.slice(i, open).trim();
      // find the matching close brace (handles one nesting level for @-rules)
      let depth = 1, j = open + 1;
      while (j < css.length && depth) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      const block = css.slice(open + 1, j - 1);
      i = j;
      if (!sel) continue;
      if (sel.startsWith('@')) { leftovers.push(`${sel}{${block}}`); continue; }
      const decls = parseDecls(block);
      const unresolved: string[] = [];
      for (const s of sel.split(',')) {
        const p = parseSimple(s);
        if (p) rules.push({ ...p, order: order++, decls });
        else unresolved.push(s.trim());
      }
      if (unresolved.length) leftovers.push(`${unresolved.join(',')}{${block}}`);
    }
    return '';
  });

  // --- id prefixing map -------------------------------------------------------------
  const ids = new Set<string>();
  for (const m of body.matchAll(/\sid\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) ids.add(m[1] ?? m[2]);
  const pid = (id: string): string => (ids.has(id) ? `${ns}-${id}` : id);
  const fixRefs = (s: string): string =>
    s.replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g, (_a, _q, id: string) => `url(#${pid(id)})`);

  // --- per-element resolution --------------------------------------------------------
  const tagRe = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[!?][^>]*>|<([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  body = body.replace(tagRe, (whole, tag: string | undefined, attrsIn: string, close: string) => {
    if (!tag) return whole;
    let attrs = attrsIn;
    const local = tag.toLowerCase().replace(/^.*:/, '');
    const cls = (attr(attrs, 'class') ?? '').split(/\s+/).filter(Boolean);
    const id = attr(attrs, 'id');

    // cascade: matching rules by (specificity, order), then the style attribute
    const winning = new Map<string, string>();
    rules
      .filter((r) =>
        (!r.type || r.type === local) &&
        (!r.id || r.id === id) &&
        r.classes.every((c) => cls.includes(c)))
      .sort((a, b) => a.spec - b.spec || a.order - b.order)
      .forEach((r) => r.decls.forEach(([k, v]) => winning.set(k, v)));
    const styleAttr = attr(attrs, 'style');
    const keep: string[] = [];
    if (styleAttr !== undefined) {
      for (const [k, v] of parseDecls(styleAttr)) winning.set(k, v);
      attrs = removeAttr(attrs, 'style');
    }
    for (const [k, v] of winning) {
      if (PRESENTATION.has(k)) attrs = setAttr(attrs, k, fixRefs(v));
      else keep.push(`${k}:${fixRefs(v)}`);
    }
    if (keep.length) attrs = `${attrs} style="${keep.join(';').replace(/"/g, "'")}"`;

    // ids and references
    if (id !== undefined) attrs = setAttr(attrs, 'id', pid(id));
    attrs = attrs.replace(/(\s(?:xlink:)?href\s*=\s*)(["'])#([^"']+)\2/gi, (_a, pre: string, q: string, ref: string) => `${pre}${q}#${pid(ref)}${q}`);
    attrs = fixRefs(attrs);
    return `<${tag}${attrs}${close}>`;
  });

  if (!leftovers.length) return body;
  // Scope what we could not resolve: every selector only matches inside this asset.
  const scoped = leftovers.map((rule) => {
    const open = rule.indexOf('{');
    const sel = rule.slice(0, open);
    const rest = fixRefs(rule.slice(open));
    if (sel.startsWith('@')) return `${sel}${rest}`;
    const scopedSel = sel
      .split(',')
      .map((s) => `.${ns} ${s.trim().replace(/^(?::root|svg)\b/, '').trim()}`.trim())
      .map((s) => s.replace(/#([_a-zA-Z][\w-]*)/g, (_a, id: string) => `#${pid(id)}`))
      .join(',');
    return `${scopedSel}${rest}`;
  });
  return `<g class="${ns}"><style>${scoped.join('')}</style>${body}</g>`;
}
