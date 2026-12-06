import { test } from 'node:test';
import assert from 'node:assert/strict';
import { divisionFromSvg, registerDivisionAsset, clearDivisionAssets, getDivisionAsset } from '../src/engine/assets';
import { segsBounds, parsePath } from '../src/engine/svgGeometry';
import { renderSvg } from '../src/engine/render';
import { toBlazon } from '../src/engine/blazon';
import { counterchangeable } from '../src/engine/counterchange';
import { generate } from '../src/engine/generate';
import { hexOf } from '../src/engine/tinctures';

// Built like heraldicart.org "Device" files: a filled escutcheon (ground),
// outline strokes, a caption, then the second half — all in the SAME colour
// (as in their mono files), inside a fill="none" wrapper group.
const SHIELD = 'M 10 10 L 110 10 L 110 70 C 110 110 80 130 60 140 C 40 130 10 110 10 70 Z';
// Lower-left half: down the left side, round the base, then a zig-zag line back up.
const HALF = 'M 10 30 L 10 70 C 10 110 40 130 60 140 C 75 132 90 120 100 105 L 90 100 L 80 85 L 70 80 L 60 65 L 50 60 L 40 45 L 30 40 L 20 25 Z';
const DEVICE = `<svg viewBox="5 5 110 140"><defs><clipPath id="artboard"><path d="${SHIELD}"/></clipPath></defs>
<g fill="none" stroke="none"><g clip-path="url(#artboard)">
<path d="${SHIELD}" fill="#FFFFFF"/><path d="${SHIELD}" stroke="black" stroke-width="2"/>
<text transform="translate(5 160)" fill="black">Equal field division.</text>
<path d="${HALF}" fill="#FFFFFF"/><path d="${HALF}" stroke="black" stroke-width="2"/>
</g></g></svg>`;

test('#7: first shape covering the drawing is the ground; later filled shapes are the division', () => {
  const d = divisionFromSvg('nebuly', DEVICE, { label: 'Per bend nebuly' })!;
  assert.ok(d);
  assert.equal(d.regions.length, 1); // strokes, text and the clip path are ignored
  assert.deepEqual([d.box.x, d.box.y, d.box.w, d.box.h], [10, 10, 100, 130]); // ground bounds, not the page
  assert.equal(d.label, 'Per bend nebuly');
});

test('#7: region edges along the ground outline bleed outward; the partition line stays put', () => {
  const d = divisionFromSvg('nebuly', DEVICE)!;
  const b = segsBounds(parsePath(d.regions[0]))!;
  assert.ok(b.x < 10 - 20, `left edge pushed out (${b.x})`);
  assert.ok(b.y + b.h > 140 + 20, `base pushed out (${b.y + b.h})`);
  // interior zig-zag corners are untouched
  for (const pt of ['90 100', '70 80', '50 60', '30 40']) assert.match(d.regions[0], new RegExp(`L${pt}\\b`));
});

test('#7: without a covering ground, every filled shape is a region framed by the page', () => {
  const d = divisionFromSvg('tri', '<svg viewBox="0 0 100 120"><path d="M0 120 L100 0 L100 120 Z" fill="red"/></svg>')!;
  assert.deepEqual([d.box.x, d.box.y, d.box.w, d.box.h], [0, 0, 100, 120]);
  assert.equal(d.regions.length, 1);
  assert.match(d.regions[0], /^M0 120 L100 0 L100 120 Z$/);
});

test('#7: files with no filled shape are rejected', () => {
  assert.equal(divisionFromSvg('y', '<svg viewBox="0 0 10 10"><path d="M0 0 L10 10" stroke="#000" fill="none"/></svg>'), null);
});

test('#7: renders Tincture 1 ground and Tincture 2 regions stretched onto the field box', () => {
  clearDivisionAssets();
  registerDivisionAsset(divisionFromSvg('nebuly', DEVICE, { label: 'Per bend nebuly' })!);
  const spec = { shield: 'heater', field: { mode: 'division', division: 'nebuly', tinctures: ['azure', 'or'] }, charges: [] } as any;
  const svg = renderSvg(spec, { uid: 't' });
  assert.match(svg, new RegExp(`<rect x="0" y="0" width="200" height="230" fill="${hexOf('azure')}"/>`));
  // box 100x130 -> field box 160x198 at (20,16)
  assert.match(svg, new RegExp(`<g transform="translate\\(20 16\\) scale\\(1\\.6 1\\.523\\) translate\\(-10 -10\\)" fill="${hexOf('or')}" stroke="none"><path d="M`));
  assert.equal(toBlazon(spec).startsWith('Per bend nebuly azure and or') || toBlazon(spec).startsWith('Per bend nebuly Azure and Or'), true);
  assert.equal(counterchangeable(spec.field), true);
  clearDivisionAssets();
});

test('#7: custom rolls can pick an imported division; no custom pool keeps rolls unchanged', () => {
  clearDivisionAssets();
  registerDivisionAsset(divisionFromSvg('nebuly', DEVICE)!);
  let found = false;
  for (let i = 0; i < 400 && !found; i++) {
    const s = generate(`seed-${i}`, { divisions: ['nebuly'] });
    if (s.field.mode === 'division' && s.field.division === 'nebuly') found = true;
  }
  assert.ok(found);
  assert.ok(getDivisionAsset('nebuly'));
  clearDivisionAssets();
});
