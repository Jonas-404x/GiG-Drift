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
    this.s = { rpm: c.idle, thr: 0, load: 0, boost: 0, lim: 0, run: 0, inside: 0, speed: 0, reverse: 0 }; // geglättet
    this.t = { ...this.s }; // Ziel
    this.port.onmessage = (e) => {
      const d = e.data;
      if (Number.isFinite(d.bov) && d.bov > 0) this.blow(Math.min(1, d.bov));
      if (Number.isFinite(d.pop) && d.pop > 0) this.bangs = Math.min(8, this.bangs + d.pop);
      if (d.dead) this.dead = true;
      for (const k in this.t) if (Number.isFinite(d[k])) this.t[k] = Math.max(0, Math.min(k === 'rpm' ? c.max * 1.1 : k === 'speed' ? 120 : 1, d[k]));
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
    this.coast = this.revPh = this.revWob = this.pump = 0;
    this.final = this.bangEnv = 0;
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
    this.f.on = v; this.f.t = this.f.ph = 0; this.f.env = 1;
  }
  process(_, outputs) {
    if (this.dead) return false;
    const out = outputs[0][0], N = out.length, c = this.c, S = this.s, T = this.t, sr = sampleRate, k = 1 - Math.exp(-1 / (sr * 0.018)), ck = 1 - Math.exp(-1 / (sr * 0.045));
    for (let i = 0; i < N; i++) {
      S.rpm += (T.rpm - S.rpm) * k;
      S.thr += (T.thr - S.thr) * k;
      S.load += (T.load - S.load) * k;
      S.boost += (T.boost - S.boost) * k;
      S.lim += (T.lim - S.lim) * k;
      S.run += (T.run - S.run) * k;
      S.inside += (T.inside - S.inside) * k;
      S.speed += (T.speed - S.speed) * k;
      S.reverse += (T.reverse - S.reverse) * k;
      // Rund 100 ms zwischen Verbrennung und Pumpen, auch bei hoher Bremslast.
      this.coast += ((T.thr < 0.045 && S.rpm > c.idle * 1.25 ? 1 : 0) - this.coast) * ck;
      const on = S.run;
      if (on < 0.002 && T.run === 0) {
        this.final *= 0.98;
        out[i] = this.final;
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
      for (let j = 0; j < this.cyl.length; j++) {
        const z = this.cyl[j];
        let x = this.ph - z.at;
        if (x < 0) x += 1;
        if (x < z.x) {
          // Neues Arbeitsspiel: keine Verbrennung gleicht der anderen, im Leerlauf setzt auch mal eine fast aus
          const miss = low > 0.3 && this.rnd() < c.miss ? 0.12 : 1;
          z.amp = dead ? 0.06 : miss * (1 + (this.rnd() - 0.5) * (c.rough + low * c.lope * 0.7));
        }
        z.x = x;
        if (x < c.open) {
          const a = x / rise, p = a * Math.exp(1 - a), h = Math.sin((Math.PI * x) / c.open), flow = p * hard + 0.2 * h * h * (0.4 + 0.6 * r);
          this.banks[z.bank].d.add(z.gain * z.amp * (1 - this.coast) * (flow + flow * turb * c.rasp * (0.25 + 0.75 * S.load)), z.del);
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
      this.bangEnv += (this.bang - this.bangEnv) * (1 - Math.exp(-1 / (sr * 0.002)));
      let ex = 0;
      for (let b = 0; b < (c.bank ? 2 : 1); b++) {
        const K = this.banks[b];
        let m = K.d.take() * 1.1;
        if (this.bangEnv > 0.001) m += this.bangEnv * (0.5 + turb * 0.9) * 1.5;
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
      // Leerlauf bleibt leise; keine Aufholverstärkung bei geschlossener Drossel.
      v = Math.tanh(v * (2.4 + S.load * c.drive)) * (0.25 + 0.5 * S.load);
      // Verzerrung nur bis etwa 5 kHz, darüber bleibt es weich
      this.out3 += (v - this.out3) * 0.48;
      v = this.out3;
      // Ansaugung: hohles Röhren, bei offenen Drosselklappen laut
      const air = this.intake.run(suck * S.thr, c.intakeHz * (0.8 + r * 0.7), 0.32) + this.intake2.run(suck * S.thr, c.intakeHz * 2.6, 0.5) * 0.4;
      v += air * c.intake * (0.5 + r) * (1 + S.inside * 0.8);
      // Ventiltrieb und Einspritzung hört man vor allem im Stand
      v += this.tick.run(valve * noise, 3800, 0.7) * c.valve * (0.25 + 0.75 * low);
      // Verdichtung ohne Zündung: Zündordnung, dumpfe Pulse und unruhiges Blubbern.
      const fire = this.ph * TAU * this.n;
      const pumping = Math.sin(fire + 0.18 * Math.sin(this.ph * TAU * 2)) + 0.38 * Math.sin(2 * fire + 0.6) + turb * 0.55;
      this.pump += (pumping - this.pump) * Math.min(0.8, (450 + r * 900) * TAU / sr);
      v += this.pump * this.coast * (0.045 + 0.28 * r) * (c.coastLevel ?? 0.22);
      if (this.coast > 0.8 && this.rnd() < r * 0.65 / sr) this.bangs = Math.max(this.bangs, 1);
      // V12: sechste Kurbelwellenordnung mit versetzten Bankanteilen.
      if (c.type === 'v12') v += (1 - this.coast) * (0.02 + S.load * 0.13) * (Math.sin(fire + 0.12 * Math.sin(this.ph * TAU)) + r * 0.5 * Math.sin(fire * 2 + 0.7) + r * 0.28 * Math.sin(fire * 3 + 1.3));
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
      // Gerade Verzahnung: Zahneingriff folgt der Fahrgeschwindigkeit.
      this.revWob = (this.revWob + 4.7 / sr) % 1;
      this.revPh = (this.revPh + S.speed * 55 * (1 + 0.003 * Math.sin(this.revWob * TAU)) / sr) % 1;
      v += S.reverse * Math.min(1, S.speed * S.speed / 4) * (0.024 + 0.065 * S.thr) * (Math.sin(this.revPh * TAU) + 0.35 * Math.sin(this.revPh * TAU * 2) + 0.16 * Math.sin(this.revPh * TAU * 3));
      // Gleichanteil weg, weiche Spitzenbegrenzung.
      this.dc = v - this.dcx + 0.9965 * this.dc;
      this.dcx = v;
      this.final += (0.98 * Math.tanh(this.dc * on * c.level / 0.98) - this.final) * 0.32;
      out[i] = this.final;
    }
    return true;
  }
}
registerProcessor("motor", Motor);

class Reifen extends AudioWorkletProcessor {
  constructor() {
    super();
    this.s = { squeal: 0, scrub: 0, pitch: 1, harsh: 0, slip: 0, slide: 0, speed: 0, brake: 0, lock: 0 };
    this.t = { ...this.s };
    this.port.onmessage = (e) => {
      if (e.data.dead) this.dead = true;
      for (const n in this.t) if (Number.isFinite(e.data[n])) this.t[n] = Math.max(0, Math.min(n === 'speed' ? 120 : n === 'slide' ? 25 : n === 'pitch' ? 2 : 1, e.data[n]));
    };
    this.lump = 0;
    this.ph = this.lockPh = this.brakePh = this.wob = this.low = this.high = 0;
  }
  process(_, outputs) {
    if (this.dead) return false;
    const out = outputs[0][0], S = this.s, T = this.t, sr = sampleRate, k = 1 - Math.exp(-1 / (sr * 0.045));
    for (let i = 0; i < out.length; i++) {
      S.squeal += (T.squeal - S.squeal) * k;
      S.scrub += (T.scrub - S.scrub) * k;
      S.pitch += (T.pitch - S.pitch) * k;
      S.harsh += (T.harsh - S.harsh) * k;
      S.slip += (T.slip - S.slip) * k;
      S.slide += (T.slide - S.slide) * k;
      S.speed += (T.speed - S.speed) * k;
      S.brake += (T.brake - S.brake) * k;
      S.lock += (T.lock - S.lock) * k;
      const noise = Math.random() * 2 - 1;
      this.lump += (noise - this.lump) * 0.0011;
      // Schlupf bestimmt Ton und Rauheit, Tempo nur die Bewegung am Boden.
      const slip = Math.min(1, Math.max(S.slip, S.slide / 25, S.squeal));
      const moving = Math.min(1, S.speed / 2 + S.squeal);
      const hz = 300 + 540 * slip + 80 * S.harsh + Math.min(50, S.speed);
      this.wob = (this.wob + (5 + slip * 8) / sr) % 1;
      this.ph = (this.ph + hz * (1 + 0.018 * Math.sin(this.wob * TAU) + this.lump * slip * 2) / sr) % 1;
      this.low += (noise - this.low) * 0.035;
      this.high += (noise - this.high) * (0.06 + slip * 0.45);
      const p = this.ph * TAU;
      const chirp = 0.55 + 0.45 * Math.sin(this.wob * TAU);
      const tone = Math.sin(p) + slip * 0.55 * Math.sin(p * 2 + 0.4) + slip * slip * 0.35 * Math.sin(p * 3);
      let v = moving * (tone * slip * (0.025 + slip * 0.23) * (chirp * (1 - slip) + slip) + this.high * slip * slip * 0.8 + this.low * S.scrub * 0.1);
      // Beläge schaben tief; kurz vor Stillstand singen sie dezent.
      const motion = Math.min(1, S.speed / 0.7);
      v += this.low * S.brake * Math.min(1, S.speed / 8) * 0.22;
      const squeak = Math.max(0, (S.brake - 0.35) / 0.65) * Math.max(0, 1 - S.speed / 12) * motion;
      this.brakePh = (this.brakePh + (1750 + 650 * S.brake + 25 * Math.sin(this.wob * TAU)) / sr) % 1;
      v += Math.sin(this.brakePh * TAU) * squeak * 0.028;
      // Blockierte Räder: schmaler und höher als seitliches Rutschen.
      this.lockPh = (this.lockPh + (1000 + 180 * Math.min(1, S.speed / 30) + 22 * Math.sin(this.wob * TAU)) / sr) % 1;
      v += S.lock * motion * (0.32 * Math.sin(this.lockPh * TAU) + 0.12 * this.high);
      out[i] = 0.98 * Math.tanh(v / 0.98);
    }
    return true;
  }
}
registerProcessor("reifen", Reifen);
