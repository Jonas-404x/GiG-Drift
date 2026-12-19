/* Musik für Menü und Garage: eigener Drift-Phonk (156 BPM, fis-Moll, japanische Hirajoshi-Tonleiter), live aus Web Audio erzeugt.
   Verzerrte Kuhglocke, 808-Bass, harte Bassdrum, dazu Koto. Keine Samples, keine fremden Melodien.
   start/stop blenden, schedule(bis) plant Noten voraus. */
const BPM = 156, S16 = 60 / BPM / 4, BARS = 64;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// Grundtöne je zwei Takte: Fis, Fis, D, Cis
const ROOTS = [30, 30, 26, 25];
const CHORDS = { 30: [54, 57, 61, 68], 26: [54, 57, 62, 64], 25: [53, 56, 61, 63] };
const SCALE = [66, 68, 69, 73, 74, 78, 80, 81, 85, 86]; // Hirajoshi auf Fis
// Kuhglocke, je zwei Takte: [Sechzehntel, Stufe, betont]
const BELL = [
  [[0, 5, 1], [3, 5], [6, 7, 1], [8, 6], [11, 5, 1], [14, 3], [16, 4, 1], [19, 4], [22, 5, 1], [24, 3], [27, 4, 1], [30, 2]],
  [[0, 5, 1], [3, 5], [6, 7, 1], [8, 6], [11, 5, 1], [14, 8], [16, 7, 1], [18, 6], [20, 5], [22, 4, 1], [24, 3], [26, 4], [28, 3, 1], [30, 1]],
  [[0, 4, 1], [3, 4], [6, 6, 1], [8, 5], [11, 4, 1], [14, 5], [16, 4, 1], [19, 3], [22, 4, 1], [24, 5], [27, 6, 1], [30, 5]],
  [[0, 3, 1], [3, 3], [6, 5, 1], [8, 4], [11, 3, 1], [14, 4], [16, 3, 1], [18, 4], [19, 5], [22, 6, 1], [24, 5], [26, 4], [28, 3, 1], [29, 3], [30, 3], [31, 3]],
];
// Koto im ruhigen Teil, je zwei Takte
const KOTO = [
  [[0, 5], [4, 7], [6, 6], [8, 5], [14, 3], [16, 4], [22, 3], [24, 2], [26, 3]],
  [[0, 5], [2, 6], [4, 7], [8, 9], [12, 8], [16, 7], [20, 6], [24, 5]],
  [[0, 4], [4, 5], [6, 6], [8, 4], [16, 5], [20, 4], [22, 3], [24, 4]],
  [[0, 3], [3, 4], [6, 3], [8, 1], [12, 2], [16, 3], [18, 3], [20, 3], [22, 3], [24, 3], [25, 3], [26, 3], [27, 3]],
];
// Bass und Melodie betonen dasselbe Muster: 3-3-2
const PUSH = { 0: 2.8, 3: 2.6, 6: 1.8, 8: 2.8, 11: 2.6, 14: 1.8 };
// Glocke allein, Aufbau, Drop, ruhiger Teil mit Koto, Aufbau, Drop mit Gegenstimme
const part = (bar) => (bar < 4 ? "intro" : bar < 8 ? "build" : bar < 24 ? "drop" : bar < 32 ? "calm" : bar < 36 ? "build" : bar < 56 ? "drop2" : bar < 60 ? "calm" : "build");
const curve = (k) => Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(k * (i / 1024 - 1)) / Math.tanh(k));

export class Music {
  constructor(ctx, out = ctx.destination) {
    this.ctx = ctx;
    const g = (v, to) => {
      const n = ctx.createGain();
      n.gain.value = v;
      if (to) n.connect(to);
      return n;
    };
    this.volume = g(1, out);
    this.fade = g(0, this.volume);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 4;
    comp.attack.value = 0.006;
    comp.release.value = 0.12;
    comp.connect(g(0.5, this.fade));
    const shape = (k, to) => {
      const w = ctx.createWaveShaper();
      w.curve = curve(k);
      w.oversample = "2x";
      w.connect(to);
      return w;
    };
    // Alles läuft zusammen in eine weiche Sättigung, das macht den Druck
    const air = ctx.createBiquadFilter();
    air.type = "highshelf";
    air.frequency.value = 3200;
    air.gain.value = 7;
    this.bus = g(0.5, shape(1.6, air));
    air.connect(comp);
    // Im Aufbau wird die Musik dumpf und öffnet sich zum Drop
    this.sweep = ctx.createBiquadFilter();
    this.sweep.type = "lowpass";
    this.sweep.frequency.value = 18000;
    this.sweep.connect(this.bus);
    // Hall aus abklingendem Rauschen, punktiertes Echo
    const len = Math.floor(ctx.sampleRate * 1.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    const hall = ctx.createConvolver();
    hall.buffer = ir;
    hall.connect(g(0.5, this.bus));
    this.hall = g(1, hall);
    const echo = ctx.createDelay(1), fb = g(0.36), tone = ctx.createBiquadFilter();
    echo.delayTime.value = S16 * 3;
    tone.frequency.value = 3400;
    echo.connect(tone).connect(fb).connect(echo);
    tone.connect(g(0.5, this.bus));
    this.echo = g(1, echo);
    // Bass, Glocke und Flächen ducken sich unter der Bassdrum weg
    this.duck = g(1, this.sweep);
    const low = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), thin = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 1500;
    low.connect(this.duck);
    const tame = g(0.36, low);
    this.sub = g(1.5, shape(4.2, tame));
    thin.type = "highpass";
    thin.frequency.value = 420;
    body.type = "peaking";
    body.frequency.value = 1250;
    body.gain.value = 5;
    thin.connect(body).connect(this.duck);
    thin.connect(g(0.16, this.hall));
    thin.connect(g(0.13, this.echo));
    this.bell = g(1, shape(3.4, thin));
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    this.step = 0;
    this.at = null;
  }
  fadeTo(v, seconds) {
    const t = this.ctx.currentTime, f = this.fade.gain;
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.linearRampToValueAtTime(v, t + seconds);
  }
  start(seconds = 1.6) {
    if (this.on) return;
    this.on = true;
    this.fadeTo(1, seconds);
    this.timer ??= setInterval(() => this.tick(), 60);
    this.tick();
  }
  stop(seconds = 0.9) {
    if (!this.on) return;
    this.on = false;
    this.fadeTo(0, seconds);
    this.end = this.ctx.currentTime + seconds;
  }
  tick() {
    const t = this.ctx.currentTime;
    if (!this.on && t > this.end) {
      clearInterval(this.timer);
      this.timer = this.at = null;
      return;
    }
    // Nach einer Pause (Tab im Hintergrund) neu ansetzen statt alles nachzuholen
    if (this.at !== null && this.at < t - 0.05) this.at = t + 0.05;
    this.schedule(t + 0.3);
  }
  schedule(until) {
    this.at ??= this.ctx.currentTime + 0.06;
    while (this.at < until) {
      this.play(this.step, this.at);
      this.step = (this.step + 1) % (BARS * 16);
      this.at += S16;
    }
  }
  play(step, t) {
    const bar = Math.floor(step / 16), s = step % 16, p = part(bar), drop = p.startsWith("drop"), pair = (bar >> 1) % 4, two = (bar % 2) * 16 + s, root = ROOTS[pair];
    const next = part((bar + 1) % BARS), first = s === 0 && part((bar + BARS - 1) % BARS) !== p, turn = bar % 8 === 7;
    if (first) {
      const f = this.sweep.frequency;
      f.cancelScheduledValues(t);
      if (p === "build") (f.setValueAtTime(700, t), f.exponentialRampToValueAtTime(15000, t + S16 * 62));
      else f.setValueAtTime(p === "intro" ? 2600 : 18000, t);
      if (drop) this.crash(t);
    }
    // Kuhglocke
    if (p !== "calm") for (const [w, n, hard] of BELL[pair]) if (w === two) this.cow(hz(SCALE[n]), t, hard ? 1 : 0.66, p === "intro" ? 0.6 : 1);
    if (p === "drop2" && bar >= 44) for (const [w, n, hard] of BELL[pair]) if (w === two && hard) this.cow(hz(SCALE[n] + 12), t + S16 * 0.02, 0.4, 0.5);
    if (drop) {
      const hole = turn && s > 11; // kurz Luft vor dem nächsten Teil
      if (s % 4 === 0 && !hole) this.kick(t, 1);
      if (bar % 4 === 3 && s === 14) this.kick(t, 0.7);
      if (s === 4 || s === 12) this.clap(t, 1);
      if (turn && s >= 12) this.clap(t, 0.35 + (s - 12) * 0.14);
      if (PUSH[s] && !hole) this.bass(hz(root + (bar % 2 && s === 14 ? 12 : 0)), t, PUSH[s] * S16, s === 8 && bar % 4 === 3 ? hz(root + 7) : 0);
      if (s % 4 === 2) this.hat(t, 0.13, 0.26);
      this.hat(t, 0.03, s % 2 ? 0.09 : 0.14);
      if (bar % 2 && s >= 13) this.hat(t + S16 / 2, 0.02, 0.1);
      if (bar % 4 === 1 && s === 10) this.voice(t, hz(root + 24), 0.24, 0.3);
      if (bar % 4 === 3 && (s === 6 || s === 8)) this.voice(t, hz(root + 24), 0.2, 0.14);
      if (p === "drop2" && s === 0 && bar % 2 === 0) this.pad(CHORDS[root], t, S16 * 32, 0.045);
    } else if (p === "build") {
      // Wirbel, der immer dichter wird, und ein Rauschen, das hochzieht
      const k = bar % 4, every = [4, 4, 2, 1][k];
      if (s % every === 0 && !(k === 3 && s > 13)) this.clap(t, 0.2 + k * 0.12 + s * 0.008);
      if (s % 4 === 0 && k < 3) this.kick(t, 0.75);
      if (first) this.rise(t, S16 * 16 * 4 - S16 * 2);
      if (k === 3 && s === 14) this.voice(t, hz(54), 0.3, 0.2);
    } else if (p === "calm") {
      if (s === 0 && bar % 2 === 0) (this.pad(CHORDS[root], t, S16 * 32, 0.085), this.bass(hz(root + 12), t, S16 * 14, 0, 0.35));
      for (const [w, n] of KOTO[pair]) if (w === two) this.koto(hz(SCALE[n]), t, 0.3, w % 8 ? 0.28 : -0.28);
      if (s === 8) this.clap(t, 0.4);
      if (s % 4 === 2) this.hat(t, 0.04, 0.09);
    }
    if (next.startsWith("drop") && p === "build" && s === 12) this.hush(t, S16 * 4);
  }

  /* ---------- Bausteine ---------- */
  env(peak, t, a, hold, r, to) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
    g.connect(to);
    return g;
  }
  osc(type, f, t, end, to, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(end);
    return o;
  }
  filter(type, f, Q, to) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = Q;
    b.connect(to);
    return b;
  }
  side(v, to) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = v;
    p.connect(to);
    return p;
  }
  hiss(t, d, to) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    n.start(t, Math.random() * 0.5, d);
    n.connect(to);
  }

  /* ---------- Instrumente ---------- */
  kick(t, v) {
    const g = this.env(0.78 * v, t, 0.001, 0.035, 0.15, this.bus), o = this.osc("sine", 210, t, t + 0.3, g), d = this.duck.gain;
    o.frequency.exponentialRampToValueAtTime(62, t + 0.045);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.2);
    this.hiss(t, 0.02, this.filter("bandpass", 3400, 0.8, this.env(0.5 * v, t, 0.0005, 0.002, 0.012, this.bus)));
    d.setValueAtTime(1, t);
    d.linearRampToValueAtTime(0.28, t + 0.008);
    d.linearRampToValueAtTime(1, t + 0.17);
  }
  clap(t, v) {
    const g = this.env(0.95 * v, t, 0.001, 0.012, 0.15, this.bus), f = this.filter("bandpass", 2100, 0.5, g);
    g.connect(this.hall);
    for (const d of [0, 0.011, 0.021]) this.hiss(t + d, 0.2, f);
    this.osc("triangle", 235, t, t + 0.12, this.env(0.34 * v, t, 0.001, 0.01, 0.08, this.bus)).frequency.exponentialRampToValueAtTime(160, t + 0.06);
  }
  hat(t, r, v) {
    this.hiss(t, r + 0.03, this.filter("highpass", 7600, 0.7, this.env(v * 1.9, t, 0.001, 0.002, r, this.side(0.16, this.sweep))));
  }
  crash(t) {
    const g = this.env(0.34, t, 0.002, 0.05, 1.5, this.bus);
    g.connect(this.hall);
    this.hiss(t, 1.7, this.filter("highpass", 4200, 0.5, g));
  }
  rise(t, d) {
    const g = this.ctx.createGain(), f = this.filter("bandpass", 500, 1.4, g);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + d);
    g.gain.linearRampToValueAtTime(0, t + d + 0.03);
    g.connect(this.bus);
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(7500, t + d);
    for (let x = 0; x < d; x += 1.9) this.hiss(t + x, Math.min(1.95, d - x), f);
  }
  // Stille vor dem Einschlag
  hush(t, d) {
    const g = this.duck.gain;
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(0.12, t + d * 0.6);
    g.setValueAtTime(1, t + d);
  }
  /* 808: Sinus mit kurzem Anschlag nach oben, stark verzerrt; to = Ton, zu dem er rutscht */
  bass(f, t, d, to = 0, v = 1) {
    const g = this.env(0.62 * v, t, 0.004, Math.max(0.01, d - 0.05), 0.05, this.sub), o = this.osc("sine", f * 2.1, t, t + d + 0.1, g);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
    if (to) (o.frequency.setValueAtTime(f, t + d * 0.55), o.frequency.exponentialRampToValueAtTime(to, t + d));
    this.osc("triangle", f * 2, t, t + d + 0.1, this.env(0.12 * v, t, 0.004, Math.max(0.01, d - 0.05), 0.05, this.sub));
  }
  /* Kuhglocke: zwei verstimmte Rechtecke, harter Anschlag, schneller Ausklang */
  cow(f, t, v, len) {
    const g = this.ctx.createGain(), end = t + 0.42 * len + 0.05;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.42 * v, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.14 * v, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, end - 0.02);
    g.connect(this.bell);
    const b = this.filter("bandpass", Math.min(5200, f * 2.6), 0.9, g);
    this.osc("square", f, t, end, b);
    this.osc("square", f * 1.4983, t, end, b, 6);
  }
  /* Gerufener Einwurf: Sägezahn durch drei Vokalfilter, tief gepitcht */
  voice(t, f, v, d) {
    const g = this.env(v, t, 0.012, d, 0.12, this.bus), end = t + d + 0.2, src = this.ctx.createGain();
    g.connect(this.hall);
    for (const [hzs, q, a] of [[620, 7, 1], [1080, 9, 0.6], [2500, 10, 0.25]]) {
      const w = this.ctx.createGain();
      w.gain.value = a * 2.2;
      w.connect(g);
      src.connect(this.filter("bandpass", hzs, q, w));
    }
    for (const c of [-9, 8]) this.osc("sawtooth", f, t, end, src, c).frequency.exponentialRampToValueAtTime(f * 0.86, end);
  }
  koto(f, t, v, pan) {
    const g = this.env(v, t, 0.002, 0.01, 0.75, this.side(pan, this.sweep)), lp = this.filter("lowpass", 5200, 1, g), end = t + 0.85;
    g.connect(this.echo);
    g.connect(this.hall);
    lp.frequency.setValueAtTime(6800, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    // Die Saite wird beim Zupfen kurz gezogen
    for (const [w, k] of [["sawtooth", 1], ["triangle", 2.004]]) this.osc(w, f * k * 1.018, t, end, lp).frequency.exponentialRampToValueAtTime(f * k, t + 0.04);
  }
  pad(notes, t, d, v) {
    const lp = this.filter("lowpass", 900, 0.7, this.env(v, t, 0.25, Math.max(0.1, d - 0.7), 0.45, this.duck));
    lp.frequency.setValueAtTime(800, t);
    lp.frequency.linearRampToValueAtTime(2600, t + d * 0.7);
    lp.connect(this.hall);
    for (const n of notes) for (const c of [-8, 9]) this.osc("sawtooth", hz(n), t, t + d + 0.2, lp, c);
  }
}
