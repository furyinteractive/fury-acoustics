import { DEFAULTS, SCHEMA, STEMS, PRESETS, presetParams } from '../js/presets.js';

export const controls = Object.fromEntries(Object.entries(DEFAULTS).map(([key, value]) =>
  [key, { default: value, type: typeof value, group: 'Advanced' }]));
for (const section of SCHEMA) for (const group of section.groups) {
  for (const { k, ...metadata } of group.controls) {
    Object.assign(controls[k], metadata, { group: section.title + ' / ' + group.title });
  }
}
for (const stem of STEMS) Object.assign(controls['mix.' + stem],
  { group: 'Mixer', type: 'range', min: -30, max: 6, step: 0.5, unit: 'dB' });

export function validate({ name, base, params }) {
  if (typeof name !== 'string' || !name.trim() || /[\x00-\x1f]/.test(name)) throw Error('Invalid car name');
  if (base !== 'custom' && !Object.hasOwn(PRESETS, base)) throw Error('Unknown base preset: ' + base);
  const original = presetParams(base);
  if (!params || typeof params !== 'object') throw Error('Expected a params object');
  for (const k of Object.keys(params)) if (!Object.hasOwn(controls, k)) throw Error('Unknown parameter: ' + k);
  for (const [k, c] of Object.entries(controls)) {
    const v = params[k];
    if (typeof v !== typeof c.default || (typeof v === 'number' && !Number.isFinite(v)))
      throw Error(k + ' must be a ' + typeof c.default);
    if (c.options && !c.options.some(([x]) => x === v)) throw Error('Invalid choice for ' + k);
    // A few factory presets exceed the UI range (diesel compression, short headers).
    if ((v < c.min || v > c.max) && v !== original[k]) throw Error(k + ' outside ' + c.min + '..' + c.max);
  }
  const n = params['engine.cylinders'];
  const order = params['engine.firingOrder'].trim().split(/[-,\s]+/).map(Number);
  if (order.length !== n || new Set(order).size !== n || order.some(i => !Number.isInteger(i) || i < 1 || i > n))
    throw Error('engine.firingOrder must list each cylinder once');
  const { 'engine.idle': idle, 'engine.redline': red, 'engine.limiter': lim } = params;
  if (![idle, red, lim].every(Number.isInteger) || idle + 500 > red || red > lim)
    throw Error('Use whole RPM with idle + 500 <= redline <= limiter');
}

export function furyGrid(p) {
  const grid = [];
  // LoopMix and EngineAudio both derive the pitch reference as idle + index * step.
  const top = Math.min(p['engine.redline'], p['engine.limiter'] - 1);
  for (let rpm = p['engine.idle'] + 500; rpm <= top; rpm += 500) grid.push(rpm);
  if (!grid.length) throw Error('Need one load pair below the limiter');
  return grid;
}
