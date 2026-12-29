import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PRESETS, presetParams } from '../js/presets.js';
import { exportPack } from '../js/export.js';
import { render, preview } from './render.js';
import { controls, validate, furyGrid } from './car.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = x => JSON.stringify(x, null, 2) + '\n';

function writer(dir) {
  return (file, data) => {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  };
}

function template(car, manifest) {
  const { idle, limiter } = manifest.rpm;
  const rows = manifest.loops.filter(x => x.type === 'on').map(x =>
    '    { 0, 0 }, -- ' + x.rpm + ' RPM, on then off');
  return [
    '-- Replace every zero with an uploaded asset ID before registration.',
    '-- For a car without a valve, Fury still needs a valid silent blowoff asset.',
    'return {', '  name = ' + JSON.stringify(car.name) + ',',
    '  idle = ' + idle + ', step = 500, limiter = ' + limiter + ',',
    '  idleAsset = 0, limiterAsset = 0,',
    '  loops = {', ...rows, '  },',
    '  blowoff = 0, crackle = 0,',
    '  bangs = { 0, 0, 0 }, backfires = { 0, 0, 0 },', '}', '',
  ].join('\n');
}

async function main() {
  const { positionals: [cmd, id, ...extra], values } = parseArgs({
    allowPositionals: true, options: { base: { type: 'string' }, target: { type: 'string' } },
  });
  if (cmd === 'parameters') return console.log(json(controls));
  if (cmd === 'presets') {
    for (const [key, p] of Object.entries(PRESETS)) console.log(key, '-', p.car, '/', p.engine);
    return;
  }
  if (!['create', 'validate', 'preview', 'export'].includes(cmd) || extra.length)
    throw Error('Use presets | parameters | create ID --base PRESET | validate ID | preview ID | export ID --target fury');
  if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw Error('Use a lowercase car ID, e.g. audi-s1');
  if (values.target && (cmd !== 'export' || values.target !== 'fury')) throw Error('Only export --target fury is supported');
  if (values.base && cmd !== 'create') throw Error('--base is for create');
  const dir = join(root, 'cars', id);
  const file = join(dir, 'preset.json');
  if (cmd === 'create') {
    const base = values.base || id;
    if (!Object.hasOwn(PRESETS, base)) throw Error('Choose --base from the presets command');
    const car = { name: PRESETS[base].car, base, params: presetParams(base) };
    validate(car);
    mkdirSync(join(root, 'cars'), { recursive: true });
    mkdirSync(dir);
    writeFileSync(file, json(car));
    writeFileSync(join(dir, 'research.md'), '# ' + car.name + '\n\nBase preset: ' + base + '\n\n## Sources and specifications\n\n## Listening notes and assumptions\n');
    return console.log(file);
  }
  const car = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  validate(car);
  if (cmd === 'validate') return console.log('Valid:', car.name);
  if (cmd === 'preview') {
    const out = join(dir, 'previews');
    preview(car.params, writer(out));
    return console.log(out);
  }

  // A fresh folder prevents stale one-shots or RPM rows surviving a new tune.
  const out = join(root, 'exports', id, new Date().toISOString().replace(/[:.]/g, '-'));
  const save = writer(out);
  const { manifest } = await exportPack(car.params, {
    render, presetId: id, rpmGrid: furyGrid(car.params), stems: false, drivingShots: false,
    sink: { add(file, data) {
      if (file !== 'manifest.json') save(file, data);
    } },
  });
  Object.assign(manifest, { car: car.name, base: car.base, engine: null, step: 500,
    playback: 'Fury LoopMix: equal-power RPM and load fades. Use actual RPM / recorded RPM for pitch.' });
  save('EngineSound.luau', template(car, manifest));
  save('manifest.json', json(manifest));
  console.log(manifest.loops.length, 'loops and', manifest.oneShots.length, 'effects in', out);
}

main().catch(e => { console.error(e.message); process.exitCode = 1; });
