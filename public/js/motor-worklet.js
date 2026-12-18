/* Klang aus der Physik statt aus Tonleitern, läuft im Audio-Thread.
   motor:  Jeder Zylinder stößt beim Öffnen des Auslasses einen Druckstoß aus. Die Stöße laufen durch Krümmer,
           Sammler und Rohr (Verzögerungen mit Reflexion am offenen Ende) und werden erst am Endrohr zu Schall.
           Dazu Ansaugung, Ventiltrieb, Lader mit Pfeifen, Abblasen und Flattern, Fehlzündungen, Begrenzer.
   reifen: Haften und Rutschen im schnellen Wechsel: kreischender Grundton mit Obertönen plus Schleifrauschen. */
const TAU = Math.PI * 2;

class Delay {
  constructor(n) {
    this.b = new Float32Array(n);
    this.i = 0;
  }
  push(v) {
    this.b[this.i] = v;
    if (++this.i === this.b.length) this.i = 0;
  }
  /* Für später ablegen (d Takte) und den fälligen Wert holen: so hat jeder Zylinder seine eigene Krümmerlänge */
  add(v, d) {
    this.b[(this.i + Math.floor(d)) % this.b.length] += v;
  }
  take() {
    const v = this.b[this.i];
    this.b[this.i] = 0;
    if (++this.i === this.b.length) this.i = 0;
    return v;
  }
  get(d) {
    const n = this.b.length, k = Math.floor(d), f = d - k;
    let a = this.i - 1 - k;
    if (a < 0) a += n;
    let b = a - 1;
    if (b < 0) b += n;
    return this.b[a] * (1 - f) + this.b[b] * f;
  }
}
/* Zustandsfilter: liefert Tief- und Bandpass zugleich */
class Svf {
  constructor() {
    this.l = this.b = 0;
  }
  run(x, f, q) {
    const g = Math.min(0.9, 2 * Math.sin((Math.PI * f) / sampleRate));
    this.l += g * this.b;
    const h = x - this.l - q * this.b;
    this.b += g * h;
    return this.b;
  }
}

class Motor extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const c = (this.c = o.processorOptions), sr = sampleRate;
    this.s = { rpm: c.idle, thr: 0, load: 0, boost: 0, lim: 0, run: 0, inside: 0 }; // geglättet
    this.t = { ...this.s }; // Ziel
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.bov) this.blow(d.bov);
      if (d.pop) this.bangs += d.pop;
      if (d.dead) this.dead = true;
      for (const k in this.t) if (d[k] !== undefined) this.t[k] = d[k];
    };
    this.ph = 0;
    this.n = c.order.length;
    this.cyl = c.order.map((at, i) => ({ at, gain: c.gains[i % c.gains.length], bank: c.bank?.[i] || 0, del: c.header[i % c.header.length] * 0.001 * sr, amp: 1, x: 1 }));
    this.banks = [0, 1].map(() => ({ d: new Delay(4096), pipe: new Delay(8192), muff: new Delay(2048), lp: 0, lp2: 0, hp: 0, last: 0 }));
    this.intake = new Svf();
    this.intake2 = new Svf();
    this.growl = new Svf();
    this.hiss = new Svf();
    this.flut = new Svf();
    this.tick = new Svf();
    this.tone = [0, 0];
    this.w = [0, 0.3];
    this.idleLfo = 0;
    this.bangs = 0;
    this.bang = 0;
    this.bangNext = 0;
    this.f = { on: 0, t: 0, ph: 0, env: 0 };
    this.cut = 0;
    this.seed = 1 + Math.floor(Math.random() * 1e6);
    this.dc = this.dcx = this.tb1 = this.tb2 = this.out3 = 0;
  }
  rnd() {
    // Schneller Zufall ohne Funktionsaufrufe nach außen
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x | 0;
    return (x >>> 0) / 4294967296;
  }
  blow(v) {
    Object.assign(this.f, { on: v, t: 0, ph: 0, env: 1 });
  }
  process(_, outputs) {
    if (this.dead) return false;
    const out = outputs[0][0], N = out.length, c = this.c, S = this.s, T = this.t, sr = sampleRate, k = 1 - Math.exp(-1 / (sr * 0.018));
    for (let i = 0; i < N; i++) {
      for (const n in S) S[n] += (T[n] - S[n]) * k;
      const on = S.run;
      if (on < 0.002 && T.run === 0) {
        out[i] = 0;
        continue;
      }
      // Leerlauf: die Drehzahl schwankt leicht, scharfe Nocken laufen unrund
      const low = Math.max(0, 1 - (S.rpm - c.idle) / 900) * (1 - S.thr);
      this.idleLfo += (this.rnd() - 0.5) * 0.02 - this.idleLfo * 0.0004;
      const rpm = Math.max(60, S.rpm * (1 + low * this.idleLfo * 0.22 * c.lope)), step = rpm / 120 / sr;
      this.ph += step;
      if (this.ph >= 1) this.ph -= 1;
      const hard = 0.22 + 0.78 * S.load, r = Math.min(1, Math.max(0, (rpm - c.idle) / (c.max - c.idle)));
      const noise = this.rnd() * 2 - 1;
      // Turbulenz im Abgas ist kein Zischen, sondern dumpfes Rauschen
      this.tb1 += (noise - this.tb1) * 0.2;
      this.tb2 += (this.tb1 - this.tb2) * 0.2;
      const turb = this.tb2 * 3.2, rise = c.rise * (0.4 + 0.6 * r);
      let suck = 0, valve = 0;
      // Begrenzer: Zündung fällt in schnellen Schüben aus
      if (S.lim > 0.5) {
        this.cut += 1 / sr;
        if (this.cut > 0.085) (this.cut = 0), (this.bangs += this.rnd() < 0.75 ? 1 : 0);
      } else this.cut = 0;
      const dead = S.lim > 0.5 && this.cut > 0.035;
      for (const z of this.cyl) {
        let x = this.ph - z.at;
        if (x < 0) x += 1;
        if (x < z.x) {
          // Neues Arbeitsspiel: keine Verbrennung gleicht der anderen, im Leerlauf setzt auch mal eine fast aus
          const miss = low > 0.3 && this.rnd() < c.miss ? 0.12 : 1, over = S.thr < 0.05 && r > 0.25 && this.rnd() < 0.3 ? 0.25 : 1;
          z.amp = dead ? 0.06 : miss * over * (1 + (this.rnd() - 0.5) * (c.rough + low * c.lope * 0.7));
        }
        z.x = x;
        if (x < c.open) {
          const a = x / rise, p = a * Math.exp(1 - a), h = Math.sin((Math.PI * x) / c.open), flow = p * hard + 0.2 * h * h * (0.4 + 0.6 * r);
          this.banks[z.bank].d.add(z.gain * z.amp * (flow + flow * turb * c.rasp * (0.25 + 0.75 * S.load)), z.del);
        }
        // Ansaugtakt eine halbe Umdrehung versetzt
        let y = x - 0.5;
        if (y > 0 && y < 0.25) suck += Math.sin((Math.PI * y) / 0.25) * (1 + noise * 0.5);
        if (x < 0.012 || (x > 0.5 && x < 0.512)) valve += 1;
      }
      // Fehlzündungen im heißen Rohr
      if (this.bangs > 0 && this.bangNext-- <= 0) {
        this.bangs = Math.min(8, this.bangs) - 1;
        this.bang = 1 + this.rnd() * 1.4;
        this.bangNext = sr * (0.035 + this.rnd() * 0.08);
      }
      let ex = 0;
      for (let b = 0; b < (c.bank ? 2 : 1); b++) {
        const K = this.banks[b];
        let m = K.d.take() * 1.1;
        if (this.bang > 0.001) m += this.bang * (0.5 + turb * 0.9) * 1.5;
        // Rohr: am offenen Ende kommt der Stoß umgekehrt und dumpfer zurück
        const back = K.pipe.get((c.pipe + b * 0.35) * 0.001 * sr);
        K.lp += (back - K.lp) * 0.42;
        const p = m - K.lp * c.ring;
        K.pipe.push(p);
        const mf = K.muff.get(c.muffle * 0.001 * sr), q = p + mf * 0.34;
        K.muff.push(q);
        // Schall am Endrohr ist die Änderung des Drucks
        const d = q - K.last * 0.965;
        K.last = q;
        // Offen unter Last, dumpf im Leerlauf
        const cut = 1 - Math.exp((-c.bright * (0.34 + 0.3 * r + 0.42 * S.load) * TAU) / sr);
        K.lp2 += (d - K.lp2) * cut;
        K.hp += (K.lp2 - K.hp) * Math.min(0.9, cut * 1.7);
        ex += K.hp;
      }
      this.bang *= 0.9975;
      const body = this.growl.run(ex, c.body * (1 + r * 0.35), 0.55);
      let v = ex * 0.85 + body * c.growl;
      // Ohne Last ist der Druck viel kleiner; das Ohr empfindet den Unterschied geringer, also anheben
      v *= 1 + (1 - S.load) * (2.4 + 6 * (1 - r));
      v = Math.tanh(v * (1.1 + S.load * c.drive)) * 0.75;
      // Verzerrung nur bis etwa 5 kHz, darüber bleibt es weich
      this.out3 += (v - this.out3) * 0.48;
      v = this.out3;
      // Ansaugung: hohles Röhren, bei offenen Drosselklappen laut
      const air = this.intake.run(suck * S.thr, c.intakeHz * (0.8 + r * 0.7), 0.32) + this.intake2.run(suck * S.thr, c.intakeHz * 2.6, 0.5) * 0.4;
      v += air * c.intake * (0.5 + r) * (1 + S.inside * 0.8);
      // Ventiltrieb und Einspritzung hört man vor allem im Stand
      v += this.tick.run(valve * noise, 3800, 0.7) * c.valve * (0.25 + 0.75 * low);
      if (c.turbo) {
        // Verdichter: zwei eng stehende Pfeiftöne, darunter Rauschen der Luft
        const w = S.boost, hz = 1900 + w * c.whistle;
        this.w[0] += (hz / sr) * TAU;
        this.w[1] += ((hz * 1.493) / sr) * TAU;
        if (this.w[0] > TAU) this.w[0] -= TAU;
        if (this.w[1] > TAU) this.w[1] -= TAU;
        const load = w * w * (0.35 + 0.65 * S.thr);
        v += (Math.sin(this.w[0] + noise * 0.25) * 0.6 + Math.sin(this.w[1]) * 0.25) * load * 0.034 * c.turbo;
        v += this.hiss.run(noise, 2600 + w * 2600, 0.6) * load * 0.05 * c.turbo;
        const F = this.f;
        if (F.on > 0.01) {
          F.t += 1 / sr;
          if (c.flutter > 0) {
            // Luft schlägt durch das Verdichterrad zurück: stu-tu-tu-tu, wird langsamer und leiser
            const rate = (34 - 24 * Math.min(1, F.t / 0.75)) * c.flutter;
            F.ph += rate / sr;
            if (F.ph >= 1) (F.ph -= 1), (F.env = 1);
            F.env *= 1 - 26 / sr;
            const e = Math.max(0, F.env - 0.1) * Math.exp(-F.t * 3.1) * F.on;
            v += this.flut.run(noise * 1.4 + Math.sin(F.env * 34) * 0.5, 900 + 1500 * F.env, 0.35) * e * 0.42;
          }
          if (c.vent > 0) {
            const e = Math.min(1, F.t * 90) * Math.exp(-F.t * 7.5) * F.on;
            v += this.hiss.run(noise, 2300 + 2600 * Math.exp(-F.t * 5), 0.5) * e * 0.3 * c.vent;
          }
          if (F.t > 1.5) F.on = 0;
        }
      }
      // Gleichanteil weg
      this.dc = v - this.dcx + 0.9965 * this.dc;
      this.dcx = v;
      out[i] = this.dc * on * c.level;
    }
    return true;
  }
}
registerProcessor("motor", Motor);

class Reifen extends AudioWorkletProcessor {
  constructor() {
    super();
    this.s = { squeal: 0, scrub: 0, pitch: 1, harsh: 0 };
    this.t = { ...this.s };
    this.port.onmessage = (e) => {
      if (e.data.dead) this.dead = true;
      Object.assign(this.t, e.data);
    };
    this.v = [1, 1.127, 0.79].map((k, i) => ({ k, ph: i / 3, wob: 0, fast: 0, amp: 0, f: [new Svf(), new Svf(), new Svf()] }));
    this.n1 = new Svf();
    this.n2 = new Svf();
    this.lump = 0;
  }
  process(_, outputs) {
    if (this.dead) return false;
    const out = outputs[0][0], S = this.s, T = this.t, sr = sampleRate, k = 1 - Math.exp(-1 / (sr * 0.045));
    if (S.squeal + S.scrub + T.squeal + T.scrub < 0.002) return out.fill(0), true;
    for (let i = 0; i < out.length; i++) {
      for (const n in S) S[n] += (T[n] - S[n]) * k;
      const noise = Math.random() * 2 - 1;
      this.lump += (noise - this.lump) * 0.0011;
      let v = 0;
      for (const o of this.v) {
        // Tonhöhe wandert langsam und zittert schnell, so klingt es nach Gummi statt nach Pfeife
        o.wob += (Math.random() - 0.5) * 0.0042 - o.wob * 0.00011;
        o.fast += (noise - o.fast) * 0.05;
        o.amp += (Math.random() - 0.5) * 0.011 - o.amp * 0.0005;
        const hz = 690 * o.k * S.pitch * (1 + o.wob * 0.7 + o.fast * (0.22 + S.harsh * 0.5));
        o.ph += hz / sr;
        if (o.ph >= 1) o.ph -= 1;
        // Haften (langsam hoch), Losreißen (schnell zurück)
        const p = o.ph, saw = p < 0.82 ? p / 0.41 - 1 : 1 - (p - 0.82) / 0.09, e = Math.max(0, 1 + o.amp * 2.2) * (1 + noise * 0.6);
        const x = saw * e;
        v += o.f[0].run(x, hz, 0.5) * 0.3 + o.f[1].run(x, 1850 * S.pitch, 0.22) * 0.75 + o.f[2].run(x, 3100, 0.35) * 0.5;
      }
      const rub = this.n1.run(noise, 900 + S.harsh * 500, 0.9) * (0.75 + this.lump * 14) + this.n2.run(noise, 210, 0.8) * 1.6;
      out[i] = Math.tanh(v * 0.5 * S.squeal) * 0.5 + rub * S.scrub * 0.3;
    }
    return true;
  }
}
registerProcessor("reifen", Reifen);
