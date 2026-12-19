const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { performance } = require('node:perf_hooks');

const SR = 48000, processors = {};
let MOTORS, Bench, dir;
before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gig-sound-'));
  global.sampleRate = SR;
  global.AudioWorkletProcessor = class { constructor() { this.port = {}; } };
  global.registerProcessor = (name, processor) => { processors[name] = processor; };
  for (const name of ['motors', 'motor-worklet']) {
    const target = path.join(dir, `${name}.mjs`);
    await fs.copyFile(path.join(__dirname, '../public/js', `${name}.js`), target);
    const module = await import(pathToFileURL(target).href);
    if (name === 'motors') MOTORS = module.MOTORS;
  }
  const bench = (await fs.readFile(path.join(__dirname, '../public/js/bench.js'), 'utf8'))
    .replace('import { audio } from "./engine-audio.js";', 'const audio = {};')
    .replace('"./motors.js"', '"./motors.mjs"');
  await fs.writeFile(path.join(dir, 'bench.mjs'), bench);
  ({ Bench } = await import(pathToFileURL(path.join(dir, 'bench.mjs')).href));
});
after(async () => {
  delete global.sampleRate;
  delete global.AudioWorkletProcessor;
  delete global.registerProcessor;
  if (dir) await fs.rm(dir, { recursive: true, force: true });
});

// Fester Zufall für wiederholbare Messungen, keine Sounddateien.
function render(name, config, state, seconds = 0.8, processor) {
  const p = processor || new processors[name]({ processorOptions: config });
  if ('seed' in p) p.seed = 1234567;
  p.port.onmessage({ data: state });
  const block = new Float32Array(128), outputs = [[block]];
  const count = Math.ceil(SR * seconds / 128), skip = Math.ceil(SR * 0.35 / 128);
  const samples = new Float32Array((count - skip) * 128);
  let peak = 0, sum = 0, maxJump = 0, last = 0, index = 0;
  const start = performance.now();
  for (let b = 0; b < count; b++) {
    assert.equal(p.process([], outputs), true);
    for (let i = 0; i < block.length; i++) {
      const v = block[i];
      assert.ok(Number.isFinite(v), `${name}: nicht endlich`);
      peak = Math.max(peak, Math.abs(v));
      maxJump = Math.max(maxJump, Math.abs(v - last)); last = v;
      if (b >= skip) { samples[index++] = v; sum += v * v; }
    }
  }
  const elapsed = performance.now() - start;
  assert.ok(peak <= 0.98, `${name}: Spitze ${peak}`);
  return { rms: Math.sqrt(sum / samples.length), peak, samples, p, maxJump, cpu: elapsed / (count * 128 / SR * 1000) * 100 };
}

// Radix-2-FFT, Hann-Fenster; Leistungsschwerpunkt und stärkster Ton.
function spectrum(samples) {
  const n = 8192, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = samples[samples.length - n + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const v = re[i]; re[i] = re[j]; re[j] = v; }
  }
  for (let len = 2; len <= n; len *= 2) {
    for (let start = 0; start < n; start += len) {
      for (let j = 0; j < len / 2; j++) {
        const a = -2 * Math.PI * j / len, c = Math.cos(a), s = Math.sin(a), x = start + j, y = x + len / 2;
        const r = re[y] * c - im[y] * s, v = re[y] * s + im[y] * c;
        re[y] = re[x] - r; im[y] = im[x] - v; re[x] += r; im[x] += v;
      }
    }
  }
  let sum = 0, weighted = 0, peak = 0, bin = 0;
  for (let i = 1; i < n / 2; i++) {
    const power = re[i] ** 2 + im[i] ** 2;
    sum += power; weighted += power * i * SR / n;
    if (power > peak) { peak = power; bin = i; }
  }
  return { centroid: weighted / sum, frequency: bin * SR / n };
}

test('Alle Motoren: Leerlauf, Schub und Volllast', () => {
  const problems = [];
  for (const [id, m] of Object.entries(MOTORS)) {
    const rpm = m.idle + 0.7 * (m.max - m.idle);
    const idle = render('motor', m, { rpm: m.idle, run: 1 });
    const full = render('motor', m, { rpm, thr: 1, load: 1, run: 1 });
    const coast = render('motor', m, { rpm, thr: 0, load: 0, run: 1 }, 0.8, full.p);
    const db = 20 * Math.log10(coast.rms / full.rms);
    console.log(`${id}: RMS ${idle.rms.toFixed(5)} / ${coast.rms.toFixed(5)} / ${full.rms.toFixed(5)}; Schub ${db.toFixed(1)} dB; Render inkl. Prüfung ${full.cpu.toFixed(1)} %`);
    assert.ok(coast.rms > idle.rms * 1.2, `${id}: Schub zu leise`);
    if (db < -9 || db > -6) problems.push(`${id}: Schub ${db.toFixed(1)} dB`);
    const stress = render('motor', m, { rpm: m.max, thr: 1, load: 1, boost: 1, pop: 8, bov: 1, lim: 1, reverse: 1, speed: 40, run: 1 }, 0.55);
    assert.ok(stress.maxJump < 0.7, `${id}: harter Sprung`);
  }
  assert.deepEqual(problems, []);
});

test('Reifen: Rutschen verändert Pegel und Spektrum; Bremsen und Blockieren hörbar', () => {
  const states = [0.08, 0.45, 1].map(slip => render('reifen', null, { slip, slide: slip * 25, speed: 18 }));
  const centers = states.map(s => spectrum(s.samples).centroid);
  console.log(`Reifen RMS ${states.map(s => s.rms.toFixed(5)).join(' / ')}; Schwerpunkt ${centers.map(Math.round).join(' / ')} Hz`);
  assert.ok(states[0].rms * 2 < states[1].rms && states[1].rms * 1.5 < states[2].rms);
  assert.ok(centers[1] > centers[0] * 1.2 && centers[2] > centers[1] * 1.2);
  const lock = render('reifen', null, { lock: 1, speed: 15 });
  assert.ok(lock.rms > 0.1);
  assert.ok(spectrum(lock.samples).frequency > 900 && spectrum(lock.samples).frequency < 1300);
  assert.ok(render('reifen', null, { brake: 0.8, speed: 25 }).rms > 0.003);
  const brake = render('reifen', null, { brake: 0.8, speed: 3 });
  assert.ok(spectrum(brake.samples).frequency > 1600 && spectrum(brake.samples).frequency < 2600);
  assert.equal(render('reifen', null, { brake: 1, lock: 1, speed: 0 }).rms, 0);
});

test('Rückwärtsgang: Zahneingriff folgt dem Tempo und der Last', () => {
  // Gleicher Motor ohne Rückwärtsgang dient als Referenz für das Getriebe allein.
  function gear(speed, thr) {
    const a = new processors.motor({ processorOptions: MOTORS.ae86 });
    const b = new processors.motor({ processorOptions: MOTORS.ae86 });
    const state = { rpm: 3000, run: 1, speed, thr, load: thr };
    const x = render('motor', MOTORS.ae86, { ...state, reverse: 1 }, 0.8, a);
    const y = render('motor', MOTORS.ae86, state, 0.8, b);
    let sum = 0;
    for (let i = 0; i < x.samples.length; i++) { x.samples[i] -= y.samples[i]; sum += x.samples[i] ** 2; }
    return { ...spectrum(x.samples), rms: Math.sqrt(sum / x.samples.length) };
  }
  const slow = gear(4, 1), fast = gear(8, 1);
  console.log(`Rückwärtsgang ${slow.frequency.toFixed(1)} / ${fast.frequency.toFixed(1)} Hz`);
  assert.ok(Math.abs(slow.frequency - 220) < 15 && Math.abs(fast.frequency - 440) < 15);
  assert.ok(gear(8, 0).rms < fast.rms && gear(0.2, 1).rms < slow.rms * 0.1);
});

test('Garage: Schwungmasse, gerader Abfall und gedämpftes Unterschwingen', () => {
  const times = {};
  for (const id of ['ae86', 'r34', 'lp770']) {
    const b = new Bench(), m = MOTORS[id];
    Object.assign(b, { M: m, on: true, gas: false, t: 2, rpm: m.max * 0.9, thr: 1, lim: 0, fall: 0, cs: { update() {} } });
    let min = Infinity, atIdle = 0;
    const trace = [];
    for (let i = 0; i < 300; i++) {
      b.frame(1 / 60); min = Math.min(min, b.rpm); trace.push(b.rpm);
      if (!atIdle && b.rpm <= m.idle) atIdle = (i + 1) / 60;
    }
    const drop1 = trace[12] - trace[18], drop2 = trace[18] - trace[24];
    console.log(`${id}: Leerlauf nach ${atIdle.toFixed(2)} s; Unterschwingen ${(m.idle - min).toFixed(0)} U/min`);
    assert.ok(Math.abs(drop1 / drop2 - 1) < 0.12);
    assert.ok(min < m.idle && min > m.idle - 200);
    assert.ok(Math.abs(b.rpm - m.idle) < 3);
    times[id] = atIdle;
  }
  assert.ok(times.r34 > times.ae86 * 1.4 && times.r34 > times.lp770 * 1.4);
});

test('Worklets: gemeinsame Rechenzeit pro Auto unter acht Prozent', () => {
  const block = new Float32Array(128), outputs = [[block]];
  for (const [id, m] of Object.entries(MOTORS)) {
    const motor = new processors.motor({ processorOptions: m }), tyres = new processors.reifen();
    motor.seed = 1234567;
    motor.port.onmessage({ data: { rpm: m.max, thr: 1, load: 1, run: 1, boost: 1, reverse: 1, speed: 20 } });
    tyres.port.onmessage({ data: { slip: 1, slide: 25, brake: 1, lock: 1, speed: 20 } });
    for (let i = 0; i < 400; i++) { motor.process(null, outputs); tyres.process(null, outputs); }
    const start = performance.now(), blocks = 1000;
    for (let i = 0; i < blocks; i++) { motor.process(null, outputs); tyres.process(null, outputs); }
    const percent = (performance.now() - start) / (blocks * 128 / SR * 1000) * 100;
    console.log(`${id}: Motor + Reifen ${percent.toFixed(2)} % eines Kerns (Offline-Messung)`);
    assert.ok(percent < 8, `${id}: ${percent.toFixed(2)} %`);
  }
});
