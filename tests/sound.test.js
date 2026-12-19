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
  const block = new Float32Array(128), extra = new Float32Array(128), outputs = [[block], [extra]];
  const count = Math.ceil(SR * seconds / 128), skip = Math.ceil(SR * 0.35 / 128);
  const samples = new Float32Array((count - skip) * 128);
  let peak = 0, sum = 0, side = 0, index = 0;
  for (let b = 0; b < count; b++) {
    assert.equal(p.process([], outputs), true);
    for (let i = 0; i < block.length; i++) {
      const v = block[i];
      assert.ok(Number.isFinite(v), `${name}: nicht endlich`);
      peak = Math.max(peak, Math.abs(v));
      assert.ok(Math.abs(extra[i]) <= 0.98, `${name}: Nebengeräusch übersteuert`);
      if (b >= skip) { samples[index++] = v; sum += v * v; side += extra[i] ** 2; }
    }
  }
  assert.ok(peak <= 6, `${name}: Spitze ${peak}`);
  return { rms: Math.sqrt(sum / samples.length), side: Math.sqrt(side / samples.length), peak, samples };
}

const db = (a, b) => 20 * Math.log10(a / b);

test('Motor: Leerlauf gut hörbar, im Schub nie weg, unter Last am lautesten', () => {
  for (const [id, m] of Object.entries(MOTORS)) {
    const rpm = m.idle + 0.7 * (m.max - m.idle);
    const idle = render('motor', m, { rpm: m.idle, run: 1 }, 1.4), full = render('motor', m, { rpm, thr: 1, load: 1, run: 1 }), coast = render('motor', m, { rpm, run: 1 }, 1.4);
    const i = db(idle.rms, full.rms), c = db(coast.rms, full.rms);
    console.log(`${id}: Leerlauf ${i.toFixed(1)} dB, Schub ${c.toFixed(1)} dB unter Volllast`);
    assert.ok(i > -19 && i < -5, `${id}: Leerlauf ${i}`);
    assert.ok(c > -15 && c < -4, `${id}: Schub ${c}`);
    const stress = render('motor', m, { rpm: m.max, thr: 1, load: 1, boost: 1, pop: 8, bov: 1, lim: 1, reverse: 1, speed: 40, run: 1 }, 0.55);
  }
});

test('Fehlzündungen sitzen im Motorklang, das Flattern des Laders hebt sich ab', () => {
  for (const [id, m] of Object.entries(MOTORS)) {
    const state = { rpm: m.idle + 0.7 * (m.max - m.idle), run: 1 }, play = (extra) => {
      const p = new processors.motor({ processorOptions: m });
      render('motor', m, state, 0.5, p);
      return render('motor', m, { ...state, ...extra }, 0.85, p);
    };
    const full = render('motor', m, { ...state, thr: 1, load: 1 }), calm = play({}), pops = play({ pop: 4 }), blow = play({ bov: 1 });
    console.log(`${id}: Knall ${db(pops.peak, full.peak).toFixed(1)} dB gegen Volllast, Flattern ${db(blow.side, calm.side).toFixed(1)} dB über Schub`);
    assert.ok(pops.peak < full.peak * 1.25, `${id}: Knall ${pops.peak} gegen ${full.peak}`);
    if (m.turbo) assert.ok(blow.side > calm.side * 4, `${id}: Flattern geht unter`);
    else assert.ok(blow.side < calm.side * 1.5, `${id}: Sauger hat keinen Lader`);
  }
});

test('Lader: bläst beim Lupfen und beim Schalten ab, ohne Druck nicht', async () => {
  const { Boost } = await import(pathToFileURL(path.join(dir, 'motors.mjs')).href), M = MOTORS.s15;
  const spool = () => { const b = new Boost(); for (let i = 0; i < 90; i++) b.step(1 / 60, 6000, 1, M); return b; };
  assert.ok(spool().step(1 / 60, 6000, 0, M) > 0.7);
  assert.ok(spool().step(1 / 60, 6000, 1, M, true) > 0.7);
  let b = spool(), hits = 0;
  for (let i = 0; i < 60; i++) hits += b.step(1 / 60, 6000, Math.max(0, 1 - i / 15), M) > 0; // Trigger über 0,25 s losgelassen
  assert.equal(hits, 1);
  assert.equal(new Boost().step(1 / 60, 6000, 0, M, true), 0);
});

test('Rückwärts klingt der Motor wie vorwärts', () => {
  for (const id of ['ae86', 's15']) {
    const state = { rpm: 3500, thr: 1, load: 1, run: 1, speed: 6 };
    const a = render('motor', MOTORS[id], state), b = render('motor', MOTORS[id], { ...state, reverse: 1 });
    assert.deepEqual(a.samples, b.samples, 'der Auspuff bleibt gleich');
    assert.ok(b.side < a.side + 0.03, 'das Getriebe singt nur leise mit');
  }
});

test('Aufnahmen liegen bereit', async () => {
  const src = await fs.readFile(path.join(__dirname, '../public/js/engine-audio.js'), 'utf8');
  const names = [...src.match(/const LOOPS = \{([^;]*)\};/)[1].matchAll(/(\w+): \[/g)].map((m) => m[1] + '.mp3')
    .concat([...src.match(/const PIPES = \[([^;]*)\];/)[1].matchAll(/"([\w-]+)"/g)].map((m) => m[1] + '.wav'));
  assert.equal(names.length, 6);
  for (const n of names) assert.ok((await fs.stat(path.join(__dirname, '../public/audio', n))).size > 10000, n);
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

test('Worklet: Rechenzeit pro Auto unter acht Prozent', () => {
  const outputs = [[new Float32Array(128)], [new Float32Array(128)]];
  for (const [id, m] of Object.entries(MOTORS)) {
    const motor = new processors.motor({ processorOptions: m });
    motor.seed = 1234567;
    motor.port.onmessage({ data: { rpm: m.max, thr: 1, load: 1, run: 1, boost: 1, reverse: 1, speed: 20 } });
    for (let i = 0; i < 400; i++) motor.process(null, outputs);
    const start = performance.now(), blocks = 1000;
    for (let i = 0; i < blocks; i++) motor.process(null, outputs);
    const percent = (performance.now() - start) / (blocks * 128 / SR * 1000) * 100;
    assert.ok(percent < 8, `${id}: ${percent.toFixed(2)} %`);
  }
});
