/*
 * GIG-DRIFT – Autoklang (Web Audio)
 * Motor:  motor-worklet.js rechnet die Druckstöße der Zylinder, eine Faltung mit der Aufnahme eines echten Auspuffs
 *         macht daraus den Klang, danach Übersteuerung und Klangfarbe je Auto (motors.js).
 * Reifen: Schleifen aus echten Aufnahmen (public/audio), Lautstärke und Tonhöhe folgen dem Rutschen.
 * Dazu Wind, Untergrund, Kerbs, Aufprall, Hupe.
 * Ohne AudioWorklet (etwa beim Testen über eine lokale IP-Adresse) springt ein einfacher Motorklang ein.
 */
import { MOTORS, Boost } from "./motors.js";

/**
 * Motorcharakter je Typ.
 *  order: Zündungen pro Arbeitsspiel (= Zylinder/2) – Hauptharmonische
 *  half:  Anteil „unrunder“ Zwischenharmonischer (Rauheit, z. B. Boxer/V6)
 *  tilt:  Abfall der Obertöne (größer = dunkler)
 *  formant/fq/fg: Resonanz des Auspuffs (Hz, Güte, dB) – macht den „Schrei“ oder das „Brummen“
 *  body:  Tiefton-Resonanz (Hz)  · open: maximale Helligkeit (Tiefpass-Hz bei Volllast/Höchstdrehzahl)
 *  intake: Lautstärke der Ansaugschicht · rasp: Rauschrauheit · turbo: Lader vorhanden · pops: Schubknallen
 */
const CHARACTER = {
  // Japanischer Vierzylinder-Turbo: rau, dröhnend, lauter Lader
  i4turbo: { order: 2, half: 0.3, tilt: 0.95, formant: 1150, fq: 1.6, fg: 5, body: 120, open: 3600, intake: 0.45, rasp: 0.09, turbo: 1.8, pops: 1 },
  // Saugender Vierzylinder (AE86): heller, ansauggeräuschlastig, ohne Lader
  i4: { order: 2, half: 0.22, tilt: 0.9, formant: 1500, fq: 1.8, fg: 5, body: 135, open: 3900, intake: 0.6, rasp: 0.06, turbo: 0, pops: 0.6 },
  // Zweischeiben-Wankel (RX-7): schnarrend und gleichmäßig, lauter Lader
  rotary: { order: 2, half: 0.5, tilt: 0.75, formant: 980, fq: 2.4, fg: 6, body: 105, open: 3700, intake: 0.3, rasp: 0.12, turbo: 1.4, pops: 1 },
  // Italienischer V6-Turbo: hoch, sägend-singend – „kleiner V12“
  v6turbo: { order: 3, half: 0.22, tilt: 0.7, formant: 1850, fq: 2.2, fg: 7, body: 140, open: 4800, intake: 0.35, rasp: 0.05, turbo: 1, pops: 0.6 },
  // Bayerischer Reihensechser-Turbo: rund, satt, tiefer
  i6turbo: { order: 3, half: 0.06, tilt: 1.25, formant: 820, fq: 1.4, fg: 4, body: 110, open: 2600, intake: 0.2, rasp: 0.03, turbo: 1, pops: 0.4 },
  // Flachbau-V8-Turbo (Hyper): kernig, druckvoll
  v8turbo: { order: 4, half: 0.14, tilt: 1.05, formant: 1100, fq: 1.6, fg: 4, body: 95, open: 3200, intake: 0.3, rasp: 0.06, turbo: 1, pops: 0.8 },
  // Saugender V10: heller Kreischer mit Knallen
  v10: { order: 5, half: 0.1, tilt: 0.85, formant: 2100, fq: 2.4, fg: 5.5, body: 160, open: 4400, intake: 0.45, rasp: 0.05, turbo: 0, pops: 1 },
  // Boxer-Sechser: metallisch, mechanisch, rau
  flat6: { order: 3, half: 0.35, tilt: 1.0, formant: 1300, fq: 3, fg: 5, body: 130, open: 3600, intake: 0.5, rasp: 0.08, turbo: 0, pops: 0.7 },
  // V12: seidig, singend
  v12: { order: 6, half: 0.04, tilt: 0.9, formant: 2400, fq: 1.8, fg: 4, body: 150, open: 4200, intake: 0.3, rasp: 0.02, turbo: 0, pops: 0.3 }
};

/** Aufnahmen. Schleifen sind vorn und hinten gepolstert, weil MP3 Stille anhängt: gespielt wird [von, bis] in Sekunden */
const LOOPS = { quietschen: [0.14, 7.74], burnout: [0.14, 2.19], blockiert: [0.14, 2.19] };
const PIPES = ["auspuff-offen", "auspuff-voll", "auspuff-hart"];

/** Umbauten, die man hört: freier Auspuff klingt offener und lauter, der Lader bläst je nach Ventil anders ab */
function tuned(M, l) {
  if (!l) return M;
  const o = { ...M };
  if (l.exhaust) {
    const k = l.exhaust === "exhaust_cannon" ? 1 : 0.6;
    Object.assign(o, { level: M.level * (1 + 0.16 * k), drive: M.drive * (1 + 0.14 * k), bass: M.bass + 2.5 * k, pops: M.pops * (1 + 0.25 * k) });
  }
  if (M.turbo && l.bov) Object.assign(o, { flutter: l.bov === "vent" ? 0 : Math.max(0.9, Math.min(1.1, M.flutter)), vent: l.bov === "flutter" ? 0 : 1 });
  return o;
}
const HORN = { "": [415, 523], deep: [155, 196, 233], high: [620, 784], chord: [349, 440, 523], train: [233, 277, 349, 415] };
/** Wellenform eines Arbeitsspiels: Harmonische n·f_Zyklus, betont bei Vielfachen der Zündfolge */
const waveCache = new Map();
function engineWave(c, ch, layer) {
  const key = `${ch.order}|${ch.half}|${ch.tilt}|${layer}`;
  if (waveCache.has(key)) return waveCache.get(key);
  const N = 64, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
  for (let n = 1; n <= N; n++) {
    const onOrder = n % ch.order === 0;
    const m = n / ch.order;
    let amp = onOrder ? Math.pow(m, -ch.tilt) : ch.half * Math.pow(n / ch.order + 0.5, -ch.tilt - 0.3);
    if (layer === 'intake') amp *= onOrder ? Math.min(1, m / 2) : 0.4; // Ansaugung: weniger Grundton, mehr Mitten
    // feste, pseudozufällige Phasen → keine scharfe Impulsspitze (weniger Klirren)
    const ph = (n * 2.399963 + ch.order) % (Math.PI * 2);
    re[n] = amp * Math.cos(ph); im[n] = amp * Math.sin(ph);
  }
  const w = c.createPeriodicWave(re, im);
  waveCache.set(key, w);
  return w;
}

/* Kennlinie der Übersteuerung: Eingang -1…1 steht für -DRIVE…DRIVE */
const DRIVE = 6, CLIP = Float32Array.from({ length: 2048 }, (_, i) => Math.tanh(((i / 2047) * 2 - 1) * DRIVE));
function satCurve(k = 2.2) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
  return c;
}

export class AudioSystem {
  constructor() { this._ctx = null; this.master = null; this.noise = null; this.cars = new Set(); this.mix = { engine: 1, effects: 1, tyres: 1, ui: 1 }; this.ready = false; this.loops = {}; this.pipes = null; this.irs = new Map(); }
  /** Lautstärke-Gruppen (aus den Einstellungen); gilt auch für bereits laufende Autos */
  setMix(m) {
    Object.assign(this.mix, m);
    for (const cs of this.cars) if (cs.setMix) cs.setMix(this.mix.engine, this.mix.effects, this.mix.tyres);
  }
  get ctx() { return this._ctx; }

  init() {
    if (!this._ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this._ctx = new AC();
      const c = this._ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.35;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      // Höhenbremse: alles über ~4 kHz sanft absenken, über 9 kHz weg → nichts sticht in den Ohren
      const shelf = c.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 5000; shelf.gain.value = -4;
      const top = c.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 12500; top.Q.value = 0.5;
      this.master.connect(shelf).connect(top).connect(comp).connect(this.veil = c.createGain()).connect(c.destination);
      // Raum: kurzer, dumpfer Nachhall von Asphalt und Wänden
      const ir = c.createBuffer(2, c.sampleRate * 0.8, c.sampleRate);
      for (let k = 0; k < 2; k++) {
        const b = ir.getChannelData(k);
        let low = 0;
        for (let i = 0; i < b.length; i++) {
          const t = i / c.sampleRate;
          low += ((Math.random() * 2 - 1) - low) * (0.5 * Math.exp(-t * 4) + 0.06);
          b[i] = t < 0.011 + k * 0.004 ? 0 : low * Math.exp(-t * 8);
        }
      }
      this.room = c.createConvolver(); this.room.buffer = ir;
      const wet = c.createGain(); wet.gain.value = 0.55;
      this.room.connect(wet).connect(shelf);
      this.master.connect(this.room);
      const load = async (file) => {
        const r = await fetch(new URL("../audio/" + file, import.meta.url));
        if (!r.ok) throw new Error(file);
        return c.decodeAudioData(await r.arrayBuffer());
      };
      const jobs = [
        ...Object.keys(LOOPS).map((n) => load(n + ".mp3").then((b) => (this.loops[n] = b))),
        Promise.all(PIPES.map((n) => load(n + ".wav"))).then((b) => (this.pipes = b)),
      ];
      if (c.audioWorklet) jobs.push(c.audioWorklet.addModule(new URL("./motor-worklet.js", import.meta.url)).then(() => { this.worklet = true; }));
      Promise.allSettled(jobs).then(() => { this.ready = true; });
      // Rauschpuffer (2 s)
      const len = c.sampleRate * 2;
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this._ctx.state === 'suspended') this._ctx.resume();
  }

  /** Auspuff eines Autos: gemischte Aufnahmen, auf gleiche Energie gebracht */
  exhaust(M) {
    if (!this.pipes) return null;
    const key = M.ir.join();
    if (!this.irs.has(key)) {
      const out = this._ctx.createBuffer(1, Math.max(...this.pipes.map((b) => b.length)), this._ctx.sampleRate), d = out.getChannelData(0);
      this.pipes.forEach((b, k) => {
        const s = b.getChannelData(0);
        let e = 0;
        for (const v of s) e += v * v;
        e = M.ir[k] / Math.sqrt(e);
        for (let i = 0; i < s.length; i++) d[i] += s[i] * e;
      });
      let e = 0;
      for (const v of d) e += v * v;
      e = 1 / Math.sqrt(e);
      for (let i = 0; i < d.length; i++) d[i] *= e;
      this.irs.set(key, out);
    }
    return this.irs.get(key);
  }

  setMasterVolume(v) {
    if (!this._ctx) return;
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), this._ctx.currentTime, 0.05);
  }
  /** Alles weich aus- und einblenden, unabhängig von der eingestellten Lautstärke */
  fade(v, time = 0.4) {
    if (!this._ctx) return;
    const g = this.veil.gain, t = this._ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + time);
  }
  suspend() { if (this._ctx) this._ctx.suspend(); }
  resume() { if (this._ctx) this._ctx.resume(); }

  createCarSound(spec, opts = {}) {
    if (!this._ctx || !this.ready) return null;
    const cs = new CarSound(this, spec, opts);
    this.cars.add(cs);
    return cs;
  }

  /** Straßenverkehr: pass 0…1 Rollgeräusch des nächsten Autos, horn {v, pan, low} oder null */
  street(pass, pan, horn, inside) {
    const c = this._ctx;
    if (!c) return;
    const t = c.currentTime, mix = this.mix.effects * (inside ? 0.45 : 1);
    if (!this.road) {
      const src = c.createBufferSource(), low = c.createBiquadFilter(), hum = c.createOscillator(), hg = c.createGain(), hl = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
      src.buffer = this.noise; src.loop = true;
      low.type = 'lowpass'; low.frequency.value = 620; low.Q.value = 0.3;
      hum.type = 'sawtooth'; hum.frequency.value = 58; hl.type = 'lowpass'; hl.frequency.value = 210; hg.gain.value = 0.35;
      src.connect(low).connect(g); hum.connect(hl).connect(hg).connect(g);
      g.gain.value = 0; g.connect(p).connect(this.master);
      src.start(); hum.start();
      this.road = { g, p, low, hum };
    }
    const R = this.road;
    R.g.gain.setTargetAtTime(pass * 0.32 * mix, t, 0.09);
    R.p.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, pan)), t, 0.08);
    R.low.frequency.setTargetAtTime(380 + pass * 900, t, 0.1);
    R.hum.frequency.setTargetAtTime(46 + pass * 34, t, 0.12);
    if (horn && !this.toot) {
      const g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner();
      f.type = 'bandpass'; f.frequency.value = horn.low ? 620 : 1250; f.Q.value = 0.5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * horn.v * mix, t + 0.02);
      p.pan.value = Math.max(-0.9, Math.min(0.9, horn.pan));
      const o = (horn.low ? [233, 294] : [392, 494]).map((hz) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(); return o; });
      f.connect(g).connect(p).connect(this.master);
      this.toot = { g, o };
    } else if (!horn && this.toot) {
      this.toot.g.gain.setTargetAtTime(0, t, 0.03);
      for (const o of this.toot.o) o.stop(t + 0.25);
      this.toot = null;
    }
  }

  playUi(type) {
    const c = this._ctx; if (!c) return;
    const t = c.currentTime;
    const beep = (f, start, dur, vol = 0.25, wave = 'sine') => {
      vol *= this.mix.ui; if (vol <= 0.0009) return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = wave; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + start);
      g.gain.linearRampToValueAtTime(vol, t + start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + start + dur);
      o.connect(g).connect(this.master);
      o.start(t + start); o.stop(t + start + dur + 0.05);
    };
    if (type === 'click') beep(1800, 0, 0.04, 0.06, 'triangle');
    else if (type === 'countdown') beep(600, 0, 0.25, 0.3);
    else if (type === 'go') beep(1200, 0, 0.7, 0.35);
    else if (type === 'repair') { beep(520, 0, 0.07, 0.16, 'square'); beep(520, 0.1, 0.07, 0.16, 'square'); beep(1040, 0.22, 0.35, 0.16); }
    else if (type === 'lap') { beep(880, 0, 0.18, 0.2); beep(1320, 0.12, 0.3, 0.2); }
    else if (type === 'finish') { beep(660, 0, 0.25, 0.22); beep(880, 0.15, 0.25, 0.22); beep(1320, 0.3, 0.6, 0.25); }
  }
}

export class CarSound {
  constructor(sys, spec = {}, opts = {}) {
    this.sys = sys;
    const c = sys.ctx;
    this.c = c;
    this.spec = { cyl: 6, type: 'v6turbo', pitch: 1, ...spec };
    this.ch = CHARACTER[this.spec.type] || CHARACTER.v6turbo;
    this.nodes = [];
    const keep = (n) => { this.nodes.push(n); return n; };

    this.out = keep(c.createGain()); this.out.gain.value = opts.volume ?? 1;
    this.pan = keep(c.createStereoPanner()); this.pan.pan.value = opts.pan ?? 0;
    this.out.connect(this.pan).connect(sys.master);
    // Mischpult: Motor (inkl. Turbo, Fehlzündungen) und Effekte (Reifen, Wind, Kerbs, Stöße) getrennt regelbar
    this.engMix = keep(c.createGain()); this.engMix.gain.value = sys.mix.engine;
    this.fxMix = keep(c.createGain()); this.fxMix.gain.value = sys.mix.effects;
    this.tyMix = keep(c.createGain()); this.tyMix.gain.value = sys.mix.tyres;
    // Im Cockpit kommt alles von draußen gedämpft an
    this.wall = keep(c.createBiquadFilter()); this.wall.type = 'lowpass'; this.wall.frequency.value = 20000; this.wall.Q.value = 0.4;
    for (const g of [this.engMix, this.fxMix, this.tyMix]) g.connect(this.wall);
    this.wall.connect(this.out);
    this.M = sys.worklet && MOTORS[this.spec.car];
    if (this.M) this.M = tuned(this.M, this.spec.look);
    if (this.M) {
      this.boost = new Boost();
      const M = this.M, biq = (type, f, gain = 0, Q = 0.7) => { const b = keep(c.createBiquadFilter()); b.type = type; b.frequency.value = f; b.gain.value = gain; b.Q.value = Q; return b; };
      this.motor = keep(new AudioWorkletNode(c, "motor", { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: M }));
      const ir = sys.exhaust(M);
      let x = this.motor;
      if (ir) {
        const conv = keep(c.createConvolver());
        conv.normalize = false;
        conv.buffer = ir;
        x.connect(conv, 0);
        x = conv;
      }
      this.drive = keep(c.createGain()); this.drive.gain.value = M.drive / DRIVE;
      const clip = keep(c.createWaveShaper()); clip.curve = CLIP; clip.oversample = "2x";
      this.exGain = keep(c.createGain()); this.exGain.gain.value = 0.62 * M.level;
      x.connect(biq("lowshelf", 140, M.bass)).connect(this.drive).connect(clip).connect(biq("peaking", M.mid[0], M.mid[1], 1.1)).connect(biq("lowpass", M.top, 0)).connect(this.exGain).connect(this.engMix);
      const side = keep(c.createGain()); side.gain.value = 0.75;
      this.motor.connect(side, 1).connect(this.engMix);
      this.prevThrottle = 0; this.t = 0;
    } else this.simple(sys, c, keep);
    this.common(sys, c, keep);
  }

  /** Ersatzklang aus Wellenformen */
  simple(sys, c, keep) {

    // ---- Motor: zwei Schichten mit eigener Wellenform
    const ch = this.ch;
    this.engGain = keep(c.createGain()); this.engGain.gain.value = 0;
    this.limGain = keep(c.createGain()); this.limGain.gain.value = 1;
    this.drive = keep(c.createGain()); this.drive.gain.value = 0.5;       // Last → leichte Sättigung
    const shaper = keep(c.createWaveShaper()); shaper.curve = satCurve(1.25); shaper.oversample = '2x';
    this.lp = keep(c.createBiquadFilter()); this.lp.type = 'lowpass'; this.lp.frequency.value = 800; this.lp.Q.value = 0.5;
    this.lp2 = keep(c.createBiquadFilter()); this.lp2.type = 'lowpass'; this.lp2.frequency.value = 1600; this.lp2.Q.value = 0.5;
    this.peak = keep(c.createBiquadFilter()); this.peak.type = 'peaking'; this.peak.frequency.value = ch.formant; this.peak.Q.value = ch.fq; this.peak.gain.value = ch.fg;
    const body = keep(c.createBiquadFilter()); body.type = 'peaking'; body.frequency.value = ch.body; body.Q.value = 1; body.gain.value = 4;
    const hp = keep(c.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 35;
    this.oscA = keep(c.createOscillator()); this.oscA.setPeriodicWave(engineWave(c, ch, 'exhaust'));
    this.oscB = keep(c.createOscillator()); this.oscB.setPeriodicWave(engineWave(c, ch, 'intake'));
    this.oscB.detune.value = 4;
    const gA = keep(c.createGain()); gA.gain.value = 0.8;
    this.gB = keep(c.createGain()); this.gB.gain.value = ch.intake * 0.5;
    const intakeBp = keep(c.createBiquadFilter()); intakeBp.type = 'bandpass'; intakeBp.frequency.value = ch.formant * 0.7; intakeBp.Q.value = 0.8;
    this.oscA.connect(gA).connect(this.drive);
    this.oscB.connect(intakeBp).connect(this.gB).connect(this.drive);
    this.drive.connect(shaper).connect(hp).connect(this.lp).connect(this.lp2).connect(body).connect(this.peak).connect(this.limGain).connect(this.engGain).connect(this.engMix);
    // Unruhe: leichtes Zittern der Drehzahl (Verbrennung ist nie ganz gleichmäßig)
    const jit = keep(c.createBufferSource()); jit.buffer = sys.noise; jit.loop = true; jit.playbackRate.value = 0.05;
    const jitLp = keep(c.createBiquadFilter()); jitLp.type = 'lowpass'; jitLp.frequency.value = 25;
    const jitG = keep(c.createGain()); jitG.gain.value = 6; // Cent
    jit.connect(jitLp).connect(jitG); jitG.connect(this.oscA.detune); jitG.connect(this.oscB.detune);
    jit.start();
    this.oscA.start(); this.oscB.start();
    // ---- Turbo: leises Säuseln statt Pfeifton
    if (ch.turbo) {
      this.turbo = keep(c.createOscillator()); this.turbo.type = 'sine'; this.turbo.frequency.value = 1500;
      this.turboGain = keep(c.createGain()); this.turboGain.gain.value = 0;
      this.turbo.connect(this.turboGain).connect(this.engMix); this.turbo.start();
    }

    this.raspN = null;
    this.prevThrottle = 0; this.prevRpm = 0; this.t = 0; this.limPhase = 0; this.popTimer = 0;
  }

  common(sys, c, keep) {
    // ---- Rauschquellen
    const noiseSrc = (filterType, freq, q, bus = this.fxMix) => {
      const src = keep(c.createBufferSource()); src.buffer = sys.noise; src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = keep(c.createBiquadFilter()); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = keep(c.createGain()); g.gain.value = 0;
      src.connect(f).connect(g).connect(bus);
      src.start(0, Math.random() * 1.5);
      return { f, g };
    };
    if (!this.M) {
      this.rasp = noiseSrc('bandpass', this.ch.formant, 1.2, this.engMix);
    }
    // ---- Reifen: zwei versetzte Stimmen quietschen, dazu durchdrehende und blockierte Räder
    const loop = (name, rate, at = 0) => {
      const b = sys.loops[name];
      if (!b) return null;
      const src = keep(c.createBufferSource()), g = keep(c.createGain()), [from, to] = LOOPS[name];
      src.buffer = b; src.loop = true; src.loopStart = from; src.loopEnd = to; src.playbackRate.value = rate;
      g.gain.value = 0;
      src.connect(g).connect(this.tyMix);
      src.start(0, from + (to - from) * at);
      return { rate, p: src.playbackRate, g };
    };
    const at = Math.random() * 0.5;
    this.ty = { a: loop("quietschen", 0.98, at), b: loop("quietschen", 0.8, at + 0.45), burn: loop("burnout", 0.9, at), lock: loop("blockiert", 1, at) };
    this.grip = { slip: 0, burn: 0, lock: 0 };
    this.pads = noiseSrc('lowpass', 240, 0.6);
    this.rumble = noiseSrc('lowpass', 260, 0.8);
    this.wind = noiseSrc('lowpass', 600, 0.5);
    this.scrapeN = noiseSrc('bandpass', 2600, 3);
    this.pops = noiseSrc('bandpass', 320, 2.5, this.engMix);

    // ---- Kerb-Rumpeln
    this.curbOsc = keep(c.createOscillator()); this.curbOsc.type = 'square'; this.curbOsc.frequency.value = 45;
    this.curbGain = keep(c.createGain()); this.curbGain.gain.value = 0;
    const curbLp = keep(c.createBiquadFilter()); curbLp.type = 'lowpass'; curbLp.frequency.value = 180;
    this.curbOsc.connect(curbLp).connect(this.curbGain).connect(this.fxMix); this.curbOsc.start();
  }

  set(param, value, tc = 0.03) {
    if (!Number.isFinite(value)) return;
    param.setTargetAtTime(value, this.c.currentTime, tc);
  }

  update(st = {}, dt = 0.016) {
    if (!this.c) return;
    const rpm = st.rpm ?? 1000, idle = st.idleRpm ?? 900, maxRpm = st.maxRpm ?? 8000;
    const thr = Math.max(0, Math.min(1, st.throttle ?? 0));
    const load = Math.max(0, Math.min(1, st.load ?? thr));
    const speed = Math.abs(st.speed ?? 0);
    const slip = Math.max(0, Math.min(1, st.slip ?? 0));
    const surface = st.surface ?? 0;
    this.t += dt;
    if (this.M) this.power(st, dt, rpm, thr, load, slip);
    else this.driveSimple(st, dt, rpm, idle, maxRpm, thr, load, speed, slip, surface);
    this.rubber(st, dt, speed, slip, surface);
    this.around(st, speed, surface);
    this.prevThrottle = thr;
  }

  /** Motor aus dem Worklet */
  power(st, dt, rpm, thr, load) {
    const M = this.M, r = (rpm - M.idle) / (M.max - M.idle), bov = M.turbo ? this.boost.step(dt, rpm, thr, M, st.shift) : 0;
    /* Schubknallen: nur wenn der Auspuff heiß ist, also nach längerem Vollgas bei hoher Drehzahl, und auch dann nicht jedes Mal.
       Dazwischen blubbert nur der Motor selbst. */
    let pop = 0;
    this.heat = Math.max(0, Math.min(1, (this.heat || 0) + dt * (thr > 0.7 && r > 0.45 ? 0.5 : -0.22)));
    const hot = this.heat * this.heat * Math.min(1, M.pops);
    if (st.shift && r > 0.6 && Math.random() < 0.3 * hot) pop = 1;
    if (this.prevThrottle > 0.5 && thr < 0.2 && r > 0.5 && Math.random() < 0.55 * hot) pop += 1 + Math.round(Math.random() * 2);
    if (thr < 0.08 && r > 0.45 && Math.random() < dt * 0.45 * hot) pop += 1;
    // Beim Schalten reißt der Schub kurz ab
    this.gap = st.shift ? 0.09 : Math.max(0, (this.gap || 0) - dt);
    const k = this.gap > 0 ? 0.1 : 1;
    this.motor.port.postMessage({ rpm, thr: thr * k, load: Math.max(load * k, 0), boost: this.boost.v, lim: st.limiter ? 1 : 0, run: st.off ? 0 : 1, inside: st.inside ? 1 : 0, speed: Math.abs(st.speed ?? 0), reverse: st.reverse ? 1 : 0, bov, pop });
    this.set(this.drive.gain, (M.drive * (0.85 + 0.3 * load)) / DRIVE, 0.05);
    this.set(this.wall.frequency, st.inside ? 2600 : 20000, 0.08);
  }

  /** Reifen und Bremsen. Gummi greift schnell und lässt langsamer los, deshalb zwei Zeiten */
  rubber(st, dt, speed, slip, surface) {
    const dry = surface === 2 || surface === 3 ? 0 : 1, G = this.grip, T = this.ty,
      to = { slip: dry * Math.max(0, slip - 0.1) / 0.9, burn: dry * (st.burn ?? 0), lock: dry * (st.lock ? 1 : 0) };
    for (const k in G) G[k] += (to[k] - G[k]) * (1 - Math.exp(-dt * (to[k] > G[k] ? 14 : 6)));
    const s = G.slip, fast = Math.min(1, speed / 30), rate = 0.86 + s * 0.2 + fast * 0.08,
      v = Math.pow(s, 0.8) * (1 - G.burn * 0.7) * (1 - G.lock * 0.5);
    const put = (l, gain, p) => { if (l) this.set(l.g.gain, gain * 1.7, 0.03), this.set(l.p, l.rate * p, 0.06); };
    put(T.a, v * 0.95, rate);
    put(T.b, v * s * 0.6, rate * (0.97 + 0.06 * fast));
    put(T.burn, G.burn * 0.9, 0.82 + G.burn * 0.22);
    put(T.lock, G.lock * 0.75, 0.88 + fast * 0.16);
    // Bremse: nur ein leises, tiefes Schaben der Beläge
    this.set(this.pads.g.gain, Math.min(1, st.brake ?? 0) * Math.min(1, speed / 10) * 0.07, 0.06);
  }

  driveSimple(st, dt, rpm, idle, maxRpm, thr, load, speed, slip, surface) {
    const r = Math.max(0, Math.min(1.1, (rpm - idle) / (maxRpm - idle)));
    const ch = this.ch;
    // Grundfrequenz = ein Arbeitsspiel (2 Umdrehungen); die Wellenform enthält die Zündharmonischen
    const fc = Math.max(4, rpm / 120 * this.spec.pitch);
    this.set(this.oscA.frequency, fc, 0.012);
    this.set(this.oscB.frequency, fc, 0.012);
    this.set(this.drive.gain, 0.45 + load * 0.55, 0.05);
    // Helligkeit: im Leerlauf dumpf, unter Last und hoher Drehzahl offen – aber nie über ch.open
    const open = 260 + (ch.open - 260) * Math.min(1, 0.15 + r * 0.55 + load * 0.3 * (0.3 + r));
    this.set(this.lp.frequency, open, 0.05);
    this.set(this.lp2.frequency, open * 1.6, 0.05);
    this.set(this.peak.gain, ch.fg * (0.4 + 0.6 * Math.min(1, r * 1.2)), 0.08);
    this.set(this.gB.gain, ch.intake * (0.25 + 0.5 * load) * (0.4 + r), 0.06);
    let eg = 0.13 + load * 0.15 + r * 0.05;
    if (thr < 0.1) eg = 0.09 + 0.16 * r;
    if (st.shift) { this.engGain.gain.cancelScheduledValues(this.c.currentTime); this.engGain.gain.setValueAtTime(eg * 0.35, this.c.currentTime); }
    this.set(this.engGain.gain, st.off ? 0 : eg, 0.05);
    this.set(this.rasp.f.frequency, ch.formant * (0.6 + r * 0.5), 0.05);
    this.set(this.rasp.g.gain, ch.rasp * (0.2 + load) * (0.3 + r) * 0.5, 0.06);

    // Begrenzer: schnelles Stottern
    if (st.limiter) { this.limPhase += dt * 22; this.set(this.limGain.gain, (Math.sin(this.limPhase * Math.PI * 2) > 0 ? 1 : 0.4), 0.004); }
    else this.set(this.limGain.gain, 1, 0.01);

    // Turbo
    if (this.turbo) {
      this.set(this.turbo.frequency, 900 + rpm * 0.28, 0.08);
      this.set(this.turboGain.gain, 0.0035 * ch.turbo * thr * r * r, 0.1);
      if (this.prevThrottle > 0.6 && thr < 0.2 && r > 0.4) this.flutter(0.05 * ch.turbo); // Abblasen
    }
    // Schubknallen (tieffrequent, kein Knacken)
    this.popTimer -= dt;
    if (ch.pops && thr < 0.1 && r > 0.45 && this.popTimer <= 0 && Math.random() < dt * 7 * r * ch.pops) {
      this.burst(this.pops, 160 + Math.random() * 160, 0.06 + Math.random() * 0.05, 0.07 * ch.pops);
      this.popTimer = 0.05 + Math.random() * 0.06;
    }

    this.prevRpm = rpm;
  }

  /** Fahrtwind, Untergrund, Schleifen, Stöße */
  around(st, speed, surface) {
    const onTarmac = surface === 0 || surface === 1 || surface === 4;
    this.set(this.rumble.g.gain, onTarmac ? 0 : Math.min(0.28, speed / 40 * 0.28), 0.08);
    // Wind
    this.set(this.wind.f.frequency, 400 + Math.min(1100, speed * 14), 0.1);
    this.set(this.wind.g.gain, Math.min(0.1, Math.pow(speed / 80, 2) * 0.1), 0.1);
    // Kerbs
    this.set(this.curbOsc.frequency, 35 + speed * 0.6, 0.05);
    this.set(this.curbGain.gain, surface === 1 ? Math.min(0.16, speed / 30 * 0.16) : 0, 0.03);
    // Schleifen
    this.set(this.scrapeN.g.gain, (st.scrape ?? 0) * 0.08, 0.03);
    // Aufprall
    if ((st.impact ?? 0) > 2) this.thump(Math.min(1, st.impact / 25));

  }

  /** Abblasgeräusch: kurzes, langsamer werdendes Flattern */
  flutter(vol) {
    const c = this.c, t = c.currentTime, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.sys.noise; f.type = 'bandpass'; f.frequency.value = 2100; f.Q.value = 1.4;
    g.gain.setValueAtTime(0, t);
    let at = t;
    for (let i = 0; i < 6; i++) {
      g.gain.linearRampToValueAtTime(vol * (1 - i * 0.14), at + 0.008);
      at += 0.034 + i * 0.006;
      g.gain.linearRampToValueAtTime(0.001, at);
    }
    src.connect(f).connect(g).connect(this.engMix);
    src.start(t, Math.random()); src.stop(at + 0.05);
  }

  burst(n, freq, dur, vol) {
    const t = this.c.currentTime;
    n.f.frequency.setValueAtTime(freq, t);
    n.g.gain.cancelScheduledValues(t);
    n.g.gain.setValueAtTime(vol, t);
    n.g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  }

  thump(strength) {
    const c = this.c, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    g.gain.setValueAtTime(0.6 * strength, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
    o.connect(g).connect(this.fxMix); o.start(t); o.stop(t + 0.35);
    const src = c.createBufferSource(); src.buffer = this.sys.noise;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g2 = c.createGain(); g2.gain.setValueAtTime(0.5 * strength, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
    src.connect(f).connect(g2).connect(this.fxMix); src.start(t, Math.random()); src.stop(t + 0.3);
  }

  /** Blech knautscht: dumpfer Schlag, Knirschen in kurzen Schüben, bei schweren Treffern splittert Glas */
  crunch(k, glass) {
    const c = this.c, t = c.currentTime;
    this.thump(0.5 + k * 0.5);
    const hit = (at, freq, q, vol, len, type = 'bandpass') => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.sys.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0006, at + len);
      s.connect(f).connect(g).connect(this.fxMix); s.start(at, Math.random()); s.stop(at + len + 0.02);
    };
    for (let i = 0, at = t; i < 5 + k * 9; i++) { hit(at, 340 + Math.random() * 1500, 2.2, 0.75 * k * (1 - i / 18), 0.05 + Math.random() * 0.09); at += 0.012 + Math.random() * 0.035; }
    if (glass) for (let i = 0, at = t + 0.05; i < 16; i++) { hit(at, 3600 + Math.random() * 5200, 11, 0.34 * k * (1 - i / 20), 0.05 + Math.random() * 0.12); at += 0.008 + Math.random() * 0.045; }
  }

  setVolume(v) { this.set(this.out.gain, Math.max(0, v), 0.05); }
  setMix(engine, effects, tyres = effects) { this.set(this.tyMix.gain, Math.max(0, tyres), 0.05); this.set(this.engMix.gain, Math.max(0, engine), 0.05); this.set(this.fxMix.gain, Math.max(0, effects), 0.05); }
  setPan(p) { this.set(this.pan.pan, Math.max(-1, Math.min(1, p)), 0.05); }

  /** Zweiklanghupe, solange on */
  horn(on) {
    if (!!on === !!this.beep) return;
    const c = this.c, t = c.currentTime;
    if (!on) {
      this.beep.g.gain.setTargetAtTime(0, t, 0.025);
      for (const o of this.beep.o) o.stop(t + 0.2);
      this.beep = null;
      return;
    }
    const g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = this.spec.look?.horn === 'deep' ? 700 : 1500; f.Q.value = 0.55;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.34, t + 0.02);
    const o = (HORN[this.spec.look?.horn] || HORN[""]).map((hz) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(); return o; });
    f.connect(g).connect(this.fxMix);
    this.beep = { g, o };
  }
  /** Blinkerrelais */
  relay(up) {
    const c = this.c, t = c.currentTime, o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    o.buffer = this.sys.noise; f.type = 'bandpass'; f.frequency.value = up ? 2600 : 1900; f.Q.value = 3;
    g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    o.connect(f).connect(g).connect(this.fxMix); o.start(t, Math.random()); o.stop(t + 0.05);
  }

  dispose() {
    this.horn(false);
    this.motor?.port.postMessage({ dead: true });
    for (const n of this.nodes) {
      try { if (n.stop) n.stop(); } catch { /* bereits gestoppt */ }
      try { n.disconnect(); } catch { /* ignorieren */ }
    }
    this.nodes = [];
    this.sys.cars.delete(this);
  }
}

export const audio = new AudioSystem();
