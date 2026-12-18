/* Musik für Menü und Garage: eigener Nachtfahrt-Track (City-Pop, 102 BPM), live aus Web Audio erzeugt.
   Keine Samples, keine fremden Melodien. start/stop blenden, schedule(bis) plant Noten voraus. */
const BPM = 102, S16 = 60 / BPM / 4, BARS = 48;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// Akkorde als [Bass, Stimmen]
const A = [[41, [57, 60, 64, 67]], [40, [56, 59, 62, 67]], [45, [55, 60, 64, 71]], [43, [58, 62, 65, 69]]]; // Fmaj9, E7, Am9, Gm9
const B = [[38, [57, 60, 64, 65]], [43, [57, 59, 64, 65]], [40, [55, 59, 62, 66]], [45, [55, 60, 64, 71]]]; // Dm9, G13, Em9, Am9
const SCALE = [69, 72, 74, 76, 79, 81, 84, 86]; // a-Moll-Pentatonik
// Motive in Sechzehnteln über zwei Takte: [Schritt, Stufe, Länge]
const LEAD = [
  [[2, 4, 3], [6, 3, 2], [8, 2, 4], [14, 1, 2], [16, 2, 6], [24, 3, 2], [26, 2, 5]],
  [[2, 4, 3], [6, 5, 2], [8, 4, 4], [14, 3, 2], [16, 2, 3], [20, 1, 3], [24, 0, 7]],
  [[0, 5, 4], [6, 6, 2], [8, 5, 3], [12, 4, 3], [16, 3, 4], [22, 4, 2], [24, 2, 7]],
  [[2, 3, 2], [4, 4, 2], [6, 5, 5], [14, 4, 2], [16, 3, 3], [20, 2, 3], [24, 1, 2], [26, 0, 6]],
];
// 48 Takte: Intro, Strophe, Thema, Strophe mit Arpeggio, ruhiger Teil, Thema
const part = (bar) => (bar < 4 ? "intro" : bar < 12 ? "a" : bar < 20 ? "lead" : bar < 28 ? "arp" : bar < 32 ? "calm" : bar < 40 ? "lead2" : "arp");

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
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.attack.value = 0.012;
    comp.release.value = 0.18;
    comp.connect(this.fade);
    this.bus = g(0.62, comp);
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
    // Flächen ducken sich unter der Bassdrum weg
    this.duck = g(1, this.bus);
    this.duck.connect(g(0.35, this.hall));
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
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
      // Leichter Swing auf den geraden Sechzehnteln
      this.play(this.step, this.at + (this.step % 2 ? S16 * 0.12 : 0));
      this.step = (this.step + 1) % (BARS * 16);
      this.at += S16;
    }
  }
  play(step, t) {
    const bar = Math.floor(step / 16), s = step % 16, p = part(bar), drums = p !== "calm" && (p !== "intro" || bar >= 2);
    const prog = p === "lead2" || p === "calm" ? B : A, [root, voices] = prog[bar % 4], last = bar % 8 === 7;
    if (s === 0) this.pad(voices, t, S16 * 16.5, p === "calm" ? 0.1 : 0.05);
    if (drums) {
      if (s === 0 || s === 10 || (s === 7 && bar % 2)) this.kick(t);
      if (s === 4 || s === 12 || (last && s > 12)) this.snare(t, last && s > 12 ? 0.5 : 1);
      this.hat(t, s % 4 === 2 ? 0.16 : 0.035, (s % 4 === 2 ? 0.3 : 0.17) * (s % 2 ? 0.6 : 1));
    }
    // Bass: Grundton, Oktaven, Durchgang in den nächsten Akkord
    const next = prog[(bar + 1) % 4][0], line = { 0: [root, 3], 3: [root, 1], 6: [root + 12, 1.4], 8: [root, 2], 10: [root + 7, 1.4], 11: [root + 12, 1], 14: [next + (next > root ? -1 : 1), 1.7] }[s];
    if (line && drums) this.bass(hz(line[0]), t, line[1] * S16);
    // E-Piano: synkopierte Akkorde
    const hits = p === "calm" ? { 0: 10 } : bar % 2 ? { 0: 2.4, 5: 1.2, 10: 4 } : { 2: 1.2, 6: 3, 13: 2 };
    if (hits[s]) voices.forEach((n, i) => this.keys(hz(n), t + i * 0.006, hits[s] * S16, p === "calm" ? 0.2 : 0.15, (i - 1.5) * 0.28));
    if (p === "arp") this.pluck(hz(voices[[0, 2, 1, 3, 2, 1][step % 6]] + 12), t, s % 4 ? 0.06 : 0.09, s % 2 ? 0.5 : -0.5);
    if (p === "lead" || p === "lead2") {
      const k = Math.floor(bar / 2) % 4, m = LEAD[p === "lead2" ? [2, 3, 2, 1][k] : [0, 1, 0, 3][k]], at = (bar % 2) * 16 + s;
      for (const [w, n, d] of m) if (w === at) this.lead(hz(SCALE[n]), t, d * S16);
    }
    if (p === "calm" && s % 8 === 4) this.pluck(hz(voices[(bar + s) % 4] + 12), t, 0.12, s > 8 ? 0.4 : -0.4);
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
  kick(t) {
    const g = this.env(0.6, t, 0.002, 0.03, 0.2, this.bus), o = this.osc("sine", 150, t, t + 0.3, g), d = this.duck.gain;
    o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    d.setValueAtTime(1, t);
    d.linearRampToValueAtTime(0.45, t + 0.015);
    d.linearRampToValueAtTime(1, t + 0.26);
  }
  snare(t, v) {
    const g = this.env(0.5 * v, t, 0.001, 0.02, 0.17, this.bus);
    g.connect(this.hall);
    this.hiss(t, 0.25, this.filter("bandpass", 2100, 0.6, g));
    this.osc("triangle", 205, t, t + 0.1, this.env(0.2 * v, t, 0.001, 0.01, 0.07, this.bus)).frequency.exponentialRampToValueAtTime(150, t + 0.07);
  }
  hat(t, r, v) {
    this.hiss(t, r + 0.03, this.filter("highpass", 7200, 0.7, this.env(v, t, 0.001, 0.002, r, this.side(0.18, this.bus))));
  }
  bass(f, t, d) {
    const g = this.env(0.19, t, 0.006, Math.max(0.01, d - 0.05), 0.06, this.bus), lp = this.filter("lowpass", 240, 3, g), end = t + d + 0.1;
    lp.frequency.setValueAtTime(1900, t);
    lp.frequency.exponentialRampToValueAtTime(380, t + 0.16);
    this.osc("sawtooth", f, t, end, lp);
    this.osc("sine", f, t, end, g);
  }
  /* E-Piano: Sinus, dessen Höhe ein zweiter moduliert; heller Anschlag, weicher Ausklang */
  keys(f, t, d, v, pan) {
    const g = this.env(v, t, 0.004, 0.02, d + 0.5, this.side(pan, this.duck)), end = t + d + 0.7, c = this.osc("sine", f, t, end, g);
    for (const [ratio, depth, r] of [[1, 1.1, 0.7], [7, 0.5, 0.09]]) {
      const m = this.ctx.createGain();
      m.gain.setValueAtTime(f * depth, t);
      m.gain.exponentialRampToValueAtTime(f * 0.02, t + r);
      m.connect(c.frequency);
      this.osc("sine", f * ratio, t, end, m);
    }
  }
  pad(notes, t, d, v) {
    const lp = this.filter("lowpass", 900, 0.7, this.env(v, t, 0.35, Math.max(0.1, d - 0.75), 0.5, this.duck));
    lp.frequency.setValueAtTime(1000, t);
    lp.frequency.linearRampToValueAtTime(2600, t + d * 0.6);
    for (const n of notes) for (const c of [-7, 8]) this.osc("sawtooth", hz(n), t, t + d + 0.2, lp, c);
  }
  pluck(f, t, v, pan) {
    const g = this.env(v, t, 0.003, 0.01, 0.2, this.side(pan, this.bus));
    g.connect(this.echo);
    this.osc("triangle", f, t, t + 0.3, g);
  }
  lead(f, t, d) {
    const g = this.env(0.085, t, 0.02, Math.max(0.02, d - 0.06), 0.16, this.bus), lp = this.filter("lowpass", 3400, 1.2, g), end = t + d + 0.25, vib = this.ctx.createGain();
    g.connect(this.echo);
    g.connect(this.hall);
    vib.gain.setValueAtTime(0, t);
    vib.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(d, 0.5));
    for (const o of [this.osc("sawtooth", f, t, end, lp, -6), this.osc("square", f, t, end, lp, 5)]) {
      o.frequency.setValueAtTime(f * 0.97, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
      vib.connect(o.frequency);
    }
    this.osc("sine", 5.4, t, end, vib);
  }
}
