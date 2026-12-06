import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseImport, scopeName } from '../src/engine/svgStyles';
import { chargeFromSvg, extractPalette, stripColours } from '../src/engine/importCharge';
import { variationFromSvg, registerVariationAsset, clearVariationAssets } from '../src/engine/assets';
import { registerCharge } from '../src/engine/charges';
import { renderSvg } from '../src/engine/render';

test('class rules from <style> become attributes, and the style block goes', () => {
  const out = normaliseImport('<defs><style>.cls-1{fill:#d4a017}.cls-2{fill:none;stroke:#fff}</style></defs><path class="cls-1" d="M0 0"/><circle class="cls-2" r="1"/>', 'ns');
  assert.doesNotMatch(out, /<style/);
  assert.match(out, /<path class="cls-1" d="M0 0" fill="#d4a017"\/>/);
  assert.match(out, /<circle class="cls-2" r="1" fill="none" stroke="#fff"\/>/);
});

test('cascade: specificity, then order, then style attribute wins', () => {
  const out = normaliseImport(
    '<style>path{fill:red}.a{fill:green}#p{fill:blue}.b{fill:yellow}</style>' +
    '<path id="p" class="a b"/><path class="a b"/><path class="a" style="fill:#123;stroke-width:2;transform-origin:center"/>',
    'ns',
  );
  assert.match(out, /<path id="ns-p" class="a b" fill="blue"\/>/); // id beats classes
  assert.match(out, /<path class="a b" fill="yellow"\/>/); // later class wins
  // style attribute beats rules; non-presentation property stays in style
  assert.match(out, /<path class="a" fill="#123" stroke-width="2" style="transform-origin:center"\/>/);
});

test('ids and every reference to them are namespaced', () => {
  const out = normaliseImport(
    '<defs><linearGradient id="g1"><stop stop-color="#fff"/></linearGradient><clipPath id="c1"><rect/></clipPath></defs>' +
    '<path style="fill:url(#g1)" clip-path="url(#c1)"/><use xlink:href="#c1"/><use href=\'#g1\'/>',
    'hw-c-x',
  );
  assert.match(out, /id="hw-c-x-g1"/);
  assert.match(out, /id="hw-c-x-c1"/);
  assert.match(out, /fill="url\(#hw-c-x-g1\)"/);
  assert.match(out, /clip-path="url\(#hw-c-x-c1\)"/);
  assert.match(out, /xlink:href="#hw-c-x-c1"/);
  assert.match(out, /href='#hw-c-x-g1'/);
  assert.doesNotMatch(out, /url\(#g1\)|url\(#c1\)/);
});

test('rules that cannot be resolved are kept but scoped to the asset', () => {
  const out = normaliseImport('<style>g .leaf{fill:green}path:hover{opacity:.5}svg rect{stroke:#000}</style><g><path class="leaf"/></g>', 'ns');
  assert.match(out, /^<g class="ns"><style>/);
  assert.match(out, /\.ns g \.leaf\{fill:green\}/);
  assert.match(out, /\.ns path:hover\{opacity:\.5\}/);
  assert.match(out, /\.ns rect\{stroke:#000\}/);
});

test('markup with no CSS and no ids passes through unchanged', () => {
  const plain = '<path d="M0 0 L10 10" fill="#abc"/><g transform="scale(2)"><circle r="3"/></g>';
  assert.equal(normaliseImport(plain, 'ns'), plain);
});

test('Inkscape style="" colours now reach the palette and recolouring', () => {
  const def = chargeFromSvg('ink', '<svg viewBox="0 0 10 10"><path style="fill:#e6e6e6;stroke:#000000;stroke-width:0.5" d="M0 0 H10 V10 Z"/></svg>');
  assert.deepEqual(def.palette, ['#e6e6e6', '#000000']);
  const recoloured = def.render('#ff0000');
  assert.doesNotMatch(recoloured, /#e6e6e6/); // stripped, so the tincture applies
  assert.match(recoloured, /fill="#ff0000"/);
});

test('gradient fills are not offered as palette colours', () => {
  assert.deepEqual(extractPalette('<path fill="url(#g)"/><path fill="#abc"/>'), ['#abc']);
  assert.equal(stripColours('<path fill="url(#g)"/>'), '<path/>');
});

test('issue #9: a charge on a custom variation tile keeps its own styling', () => {
  // Both files exported Illustrator-style, with the same class names.
  const tile = '<svg viewBox="0 0 40 40"><defs><style>.cls-1{fill:#2b5c2b}.cls-2{fill:none;stroke:#fff}</style></defs>' +
    '<rect class="cls-1" width="40" height="40"/><circle class="cls-2" cx="20" cy="20" r="12"/></svg>';
  const charge = '<svg viewBox="0 0 100 100"><defs><style>.cls-1{fill:#d4a017}.cls-2{fill:#8b0000}</style></defs>' +
    '<path class="cls-1" d="M50 5 L95 95 L5 95 Z"/><circle class="cls-2" cx="50" cy="65" r="12"/></svg>';
  clearVariationAssets();
  registerVariationAsset(variationFromSvg('tile9', tile));
  registerCharge(chargeFromSvg('tri9', charge, { recolor: false }));
  const svg = renderSvg({
    shield: 'heater',
    field: { mode: 'variation', variation: 'tile9', tinctures: ['vert', 'argent'] },
    charges: [{ charge: 'tri9', tincture: 'or', count: 1, arrangement: 'one', keepColour: true }],
  } as any, { uid: 't' });
  // No global class rules survive to leak between the two assets...
  assert.doesNotMatch(svg, /\.cls-[12]\{/);
  // ...and each keeps its own colours.
  assert.match(svg, /<rect class="cls-1" width="40" height="40" fill="#2b5c2b"\/>/);
  assert.match(svg, /<path class="cls-1" d="M50 5 L95 95 L5 95 Z" fill="#d4a017"\/>/);
  clearVariationAssets();
});

test('scopeName makes a safe, kind-specific namespace', () => {
  assert.equal(scopeName('c', 'Beasts/Hydra passant 3'), 'hw-c-Beasts-Hydra-passant-3');
  assert.notEqual(scopeName('c', 'lion'), scopeName('o', 'lion'));
});
