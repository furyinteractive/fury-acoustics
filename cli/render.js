import { EngineDSP, STEMS } from '../js/engine-worklet.js';
import { mixStems, softClip, encodeWav } from '../js/export.js';

function at(points, t) {
  if (typeof points === 'number') return points;
  for (let i = 1; i < points.length; i++) {
    const [end, b] = points[i], [start, a] = points[i - 1];
    if (t < end) return a + (b - a) * (t - start) / (end - start);
  }
  return points.at(-1)[1];
}

// Match the worklet's k-rate controls and 128-frame render quantum.
export function render({ params, sr = 48000, seconds, rpm, thr, ...options }) {
  const frames = Math.ceil(sr * seconds);
  const dsp = new EngineDSP(sr, { params, seed: 1, rpm: at(rpm, 0), throttle: at(thr, 0), ...options });
  const channels = Array.from({ length: STEMS.length * 2 }, () => new Float32Array(frames));
  const block = STEMS.map(() => [new Float32Array(128), new Float32Array(128)]);
  for (let i = 0; i < frames; i += 128) {
    dsp.render(block, 128, [at(rpm, i / sr)], [at(thr, i / sr)]);
    const n = Math.min(128, frames - i);
    channels.forEach((c, j) => c.set(block[j >> 1][j % 2].subarray(0, n), i));
  }
  return channels;
}

// Dry point source on the browser flyby's 300 m path, 7 m from the listener.
// Read by propagation delay so the pitch shift follows the moving source.
function flyby([left, right]) {
  const out = [new Float32Array(left.length), new Float32Array(left.length)];
  for (let i = 0; i < left.length; i++) {
    const x = 300 * i / left.length - 150;
    const distance = Math.hypot(x, 7);
    const read = i - distance * 48000 / 343;
    if (read < 0) continue;
    const j = Math.floor(read), f = read - j;
    const sample = ((left[j] + right[j]) * (1 - f) + (left[j + 1] + right[j + 1]) * f) / 2;
    const angle = (1 + x / (Math.abs(x) + 12)) * Math.PI / 4;
    const level = sample * Math.min(1.4, 10 / distance);
    out[0][i] = level * Math.cos(angle);
    out[1][i] = level * Math.sin(angle);
  }
  return out;
}

export function preview(params, save) {
  const idle = params['engine.idle'], red = params['engine.redline'], limit = params['engine.limiter'];
  const mid = idle + (red - idle) * 0.52;
  const cases = {
    idle: { seconds: 3, rpm: idle, thr: 0 },
    rev: { seconds: 4, rpm: [[0,idle],[0.5,idle],[1.4,red*0.92],[3.6,idle]], thr: [[0,0],[0.5,0],[0.55,1],[1.35,1],[1.4,0]] },
    acceleration: {
      seconds: 9, gear: 1, timeline: [{ time: 3, type: 'shift', value: 2 }, { time: 6, type: 'shift', value: 3 }],
      rpm: [[0,idle],[3,red],[3.25,mid],[6,red],[6.25,mid*1.15],[9,red]],
      thr: [[0,0],[0.25,1],[3,1],[3.01,0],[3.23,0],[3.25,1],[6,1],[6.01,0],[6.23,0],[6.25,1]],
    },
    flyby: { seconds: 6, rpm: red * 0.8, thr: 1, gear: 4 },
    cruise: { seconds: 4, rpm: mid, thr: 0.35, gear: 4 },
    lift: { seconds: 6, rpm: [[0,mid],[2,red],[3.5,mid],[6,red]], thr: [[0,1],[2,1],[2.03,0],[3.5,0],[3.55,1]], gear: 3 },
    limiter: { seconds: 3, rpm: [[0,mid],[1,limit+30]], thr: 1, gear: 2 },
  };
  const report = {};
  const showcase = [new Float32Array(18 * 48000), new Float32Array(18 * 48000)];
  let cursor = 0;
  for (const [name, scenario] of Object.entries(cases)) {
    const dry = mixStems(render({ params, ...scenario }), params);
    const mix = name === 'flyby' ? flyby(dry) : dry;
    for (const channel of mix) {
      for (let i = 0; i < 480; i++) {
        channel[i] *= i / 480;
        channel[channel.length - 1 - i] *= i / 480;
      }
    }
    let peak = 0, power = 0;
    for (const channel of mix) for (const x of channel) {
      peak = Math.max(peak, Math.abs(x));
      power += x * x;
    }
    if (!Number.isFinite(power) || !peak) throw Error(name + ' has invalid or silent audio');
    report[name] = { peakBeforeSoftClip: peak, rmsBeforeSoftClip: Math.sqrt(power / (2 * mix[0].length)) };
    if (['idle', 'acceleration', 'lift'].includes(name)) {
      mix.forEach((channel, j) => showcase[j].set(channel, cursor));
      cursor += mix[0].length;
    }
    save(name + '.wav', encodeWav(softClip(mix), 48000));
  }
  save('showcase.wav', encodeWav(softClip(showcase), 48000));
  save('levels.json', JSON.stringify(report, null, 2));
}
