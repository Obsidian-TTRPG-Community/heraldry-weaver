import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitTones, colourLuminance } from '../src/engine/importCharge';
import { variationFromSvg, registerVariationAsset, clearVariationAssets } from '../src/engine/assets';
import { counterchangeable } from '../src/engine/counterchange';
import { toBlazon as blazon } from '../src/engine/blazon';
import { renderSvg } from '../src/engine/render';
import { hexOf } from '../src/engine/tinctures';

// Three tones: dark ground, mid shading, light pattern.
const TILE = '<svg viewBox="0 0 40 40"><rect width="40" height="40" fill="#1e3d1e"/>' +
  '<rect x="0" y="0" width="8" height="8" fill="#2b5c2b"/><circle cx="20" cy="20" r="12" fill="none" stroke="#f0f0f0"/></svg>';

const field = (extra: object = {}) => ({ mode: 'variation', variation: 'tile8', tinctures: ['azure', 'or'], ...extra }) as any;
const spec = (f: object) => ({ shield: 'heater', field: f, charges: [] }) as any;

test('colourLuminance reads hex, short hex, rgb() and names', () => {
  assert.equal(colourLuminance('#000'), 0);
  assert.equal(colourLuminance('white'), 1);
  assert.ok(Math.abs(colourLuminance('rgb(255, 255, 255)') - 1) < 1e-9);
  assert.ok(Number.isNaN(colourLuminance('currentColor')));
});

test('splitTones cuts at the widest luminance gap, first colour in the first group', () => {
  assert.deepEqual(splitTones(['#1e3d1e', '#2b5c2b', '#f0f0f0']), [['#1e3d1e', '#2b5c2b'], ['#f0f0f0']]);
  // first-painted colour decides which group is "first", even when it's light
  assert.deepEqual(splitTones(['#ffffff', '#000000', '#eeeeee']), [['#ffffff', '#eeeeee'], ['#000000']]);
  assert.deepEqual(splitTones(['#123456']), [[], ['#123456']]);
  assert.deepEqual(splitTones([]), [[], []]);
});

test('issue #8: by default an imported tile keeps its own colours', () => {
  clearVariationAssets();
  registerVariationAsset(variationFromSvg('tile8', TILE));
  const svg = renderSvg(spec(field()), { uid: 't' });
  assert.match(svg, /fill="#1e3d1e"/);
  assert.match(svg, /stroke="#f0f0f0"/);
  assert.equal(blazon(spec(field())).startsWith('tile8'), true);
  assert.equal(counterchangeable(field()), false);
});

test('issue #8: keepColour false paints any number of tones in the two tinctures', () => {
  clearVariationAssets();
  registerVariationAsset(variationFromSvg('tile8', TILE));
  const f = field({ keepColour: false });
  const svg = renderSvg(spec(f), { uid: 't' });
  const az = hexOf('azure'), or = hexOf('or');
  assert.doesNotMatch(svg, /#1e3d1e|#2b5c2b|#f0f0f0/);
  assert.equal((svg.match(new RegExp(`fill="${az}"`, 'g')) ?? []).length >= 3, true); // 2 dark tones + ground
  assert.match(svg, new RegExp(`stroke="${or}"`));
  assert.match(blazon(spec(f)), /^tile8 azure and or/i);
  assert.equal(counterchangeable(f), true);
});

test('issue #8: recolour map applies to a tile kept in its own colours', () => {
  clearVariationAssets();
  registerVariationAsset(variationFromSvg('tile8', TILE));
  const svg = renderSvg(spec(field({ keepColour: true, colourMap: { '#f0f0f0': '#ff00aa' } })), { uid: 't' });
  assert.match(svg, /stroke="#ff00aa"/);
  assert.match(svg, /fill="#1e3d1e"/);
});

test('issue #8: a counterchanged charge on a tinctured tile gets a swapped pattern of its own', () => {
  clearVariationAssets();
  registerVariationAsset(variationFromSvg('tile8', TILE));
  const svg = renderSvg({
    shield: 'heater', field: field({ keepColour: false }),
    charges: [{ charge: 'mullet', tincture: 'argent', count: 1, arrangement: 'one', counterchanged: true }],
  } as any, { uid: 't' });
  const ids = [...svg.matchAll(/<pattern id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);
  clearVariationAssets();
});
