const test = require('node:test');
const assert = require('node:assert/strict');
const { PRESETS, presetParams } = require('../js/presets.js');
const { validate, furyGrid } = require('../cli/car.js');
const { render } = require('../cli/render.js');
const { exportPack } = require('../js/export.js');
const audi = require('../cars/audi-sport-quattro-s1/preset.json');

test('all built-in cars validate and the Audi example preserves the factory preset', () => {
  for (const [base, p] of Object.entries(PRESETS))
    validate({ name: p.car, base, params: presetParams(base) });
  assert.deepEqual(audi.params, presetParams('audi-sport-quattro-s1'));
});

test('invalid choices, ranges, keys and firing orders fail before rendering', () => {
  for (const patch of [{ typo: 2 }, { 'turbo.enabled': 'yes' }, { 'engine.idle': 0 },
    { 'engine.layout': 'I99' }, { 'engine.firingOrder': '1-2-3-4-4' }, { 'engine.limiter': 6000 }])
    assert.throws(() => validate({ ...audi, params: { ...audi.params, ...patch } }));
});

test('Fury pitch references advance from idle and avoid limiter cuts', () => {
  assert.deepEqual(furyGrid(audi.params), Array.from({ length: 14 }, (_, i) => 1500 + 500 * i));
  assert.equal(furyGrid(presetParams('nissan-skyline-r34'))[0], 1450);
  const lfa = presetParams('lexus-lfa');
  assert.equal(furyGrid(lfa).at(-1), 9000);
  assert.equal(furyGrid({ ...lfa, 'engine.limiter': 9000 }).at(-1), 8500);
});

test('Node renders deterministic blocks and the shared pack writer produces PCM loop markers', async () => {
  const opts = { params: audi.params, seconds: 0.03, rpm: 3200, thr: 1 };
  assert.deepEqual(render(opts), render(opts));
  const files = new Map();
  const { manifest } = await exportPack(audi.params, {
    render, rpmGrid: [1500], loopSeconds: 0.5, stems: false, oneShots: false,
    sink: { add: (name, data) => files.set(name, data) },
  });
  assert.deepEqual(manifest.loops.map(x => x.type), ['idle', 'on', 'off', 'limiter']);
  for (const row of manifest.loops) {
    const wav = Buffer.from(files.get(row.file));
    assert.equal(wav.readUInt32LE(24), 48000);
    assert.equal(wav.readUInt32LE(40), row.lengthSamples * 4);
    assert.equal(wav.toString('ascii', wav.length - 68, wav.length - 64), 'smpl');
    assert.ok(wav.subarray(44, -68).some(Boolean));
  }
});
