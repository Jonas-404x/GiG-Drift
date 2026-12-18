/* Motoren der Autos für motor-worklet.js. Zündwinkel als Anteil eines Arbeitsspiels (720°).
   header = Krümmerlängen in ms (ungleich lang klingt rau), pipe/muffle = Laufzeit im Rohr und Topf, ring = Reflexion,
   lope/miss = unrunder Leerlauf, flutter = Flattern beim Gaswegnehmen, vent = Abblasventil.
   type und pitch gelten nur für den einfachen Ersatzklang ohne AudioWorklet. */
const base = {
  rise: 0.02, open: 0.3, rough: 0.14, rasp: 0.5, ring: 0.5, pipe: 8.6, muffle: 2.9, bright: 3000, body: 150, growl: 0.8, drive: 1.6,
  intake: 0.05, intakeHz: 240, valve: 0.03, turbo: 1, whistle: 6200, flutter: 1, vent: 0, lope: 1, miss: 0.04, idle: 950, max: 7600, level: 1.45, spool: 1,
};
const even = (n) => Array.from({ length: n }, (_, i) => i / n);
export const MOTORS = {
  // SR20DET mit großem Einzellader: rau, metallisch, lautes Flattern
  s15: { ...base, order: even(4), gains: [1, 0.84, 0.93, 0.78], header: [1.4, 2.1, 1.8, 2.6], pipe: 8.9, body: 145, bright: 3100, flutter: 1, lope: 1.25, miss: 0.06, type: "i4turbo", pitch: 1 },
  // Derselbe Grundmotor, freier Auspuff: heller, höher, kürzeres Flattern
  sx180: { ...base, max: 7400, order: even(4), gains: [1, 0.76, 0.9, 0.86], header: [1.2, 2.4, 1.6, 2.2], pipe: 7.3, muffle: 2.2, body: 172, bright: 3600, rasp: 0.62, flutter: 1.22, whistle: 7000, type: "i4turbo", pitch: 0.95 },
  // 4A-GE mit Einzeldrosselklappen: kein Lader, dafür brüllende Ansaugung und giftiges Drehen
  ae86: { ...base, order: even(4), gains: [1, 0.95, 0.97, 0.92], header: [1.1, 1.3, 1.2, 1.4], pipe: 6.2, muffle: 1.9, ring: 0.58, rise: 0.017, body: 205, bright: 3900, intake: 0.15, intakeHz: 330, rasp: 0.4, turbo: 0, lope: 1.5, miss: 0.05, valve: 0.04, max: 8000, type: "i4", pitch: 1.1 },
  // 13B-Wankel mit scharfen Kanälen: „brap brap“ im Stand, sägend unter Last, zischendes Abblasventil
  rx7: { ...base, max: 8200, order: even(4), gains: [1, 0.7, 1, 0.7], header: [1, 1.5, 1, 1.5], pipe: 9.6, muffle: 2.4, ring: 0.66, rise: 0.012, open: 0.42, body: 128, growl: 1.15, bright: 3500, rasp: 0.72, drive: 2.3, valve: 0.015, flutter: 0.72, vent: 0.8, lope: 2.3, miss: 0.3, whistle: 6800, type: "rotary", pitch: 1 },
  // RB26DETT: sechs Zylinder, zwei Bänke, zwei Lader. Voll und singend, kurzes Zischen
  r34: { ...base, max: 8000, order: even(6), bank: [0, 1, 0, 1, 0, 1], gains: [1, 0.92, 0.95, 0.97, 0.9, 0.94], header: [1.5, 1.9, 1.7, 2.1, 1.6, 2], pipe: 9.8, muffle: 3.3, ring: 0.44, body: 162, growl: 0.95, bright: 2900, rasp: 0.34, rough: 0.09, lope: 0.7, miss: 0.01, flutter: 1.1, vent: 0.45, whistle: 7600, intake: 0.07, type: "i6turbo", pitch: 1.05 },
  // S54: Reihensechser-Sauger mit Einzeldrosseln, metallisches Röhren bis 8000
  m3: { ...base, order: even(6), bank: [0, 1, 0, 1, 0, 1], gains: [1, 0.95, 0.97, 0.94, 0.98, 0.93], header: [1.2, 1.5, 1.35, 1.6, 1.25, 1.55], pipe: 8.2, muffle: 2.6, ring: 0.5, rise: 0.018, body: 178, growl: 0.9, bright: 3500, rasp: 0.5, rough: 0.07, intake: 0.13, intakeHz: 300, turbo: 0, lope: 0.6, miss: 0.005, idle: 900, max: 8000, type: "i6turbo", pitch: 1 },
  // Saugender V12: zwei Bänke, zwölf dichte Zündungen, schreit oben hell und klar
  lp770: { ...base, order: even(12), bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], gains: [1, 0.97, 0.98, 0.95], header: [1, 1.15, 1.08, 1.2, 1.04, 1.12], pipe: 6.6, muffle: 1.9, ring: 0.46, rise: 0.013, open: 0.26, body: 215, growl: 0.75, bright: 4300, rasp: 0.36, rough: 0.05, intake: 0.1, intakeHz: 380, turbo: 0, lope: 0.4, miss: 0, idle: 1050, max: 8600, level: 1.15, type: "v12", pitch: 1 },
};

/* Ladedruck: braucht Drehzahl und Gas, baut träge auf und fällt schnell. Liefert auch den Moment des Abblasens. */
export class Boost {
  constructor() {
    this.v = 0;
    this.thr = 0;
    this.wait = 0;
  }
  step(dt, rpm, thr, M) {
    const r = Math.min(1, Math.max(0, (rpm - 2300) / 2600)), want = r * thr * thr;
    const before = this.v;
    this.v += (want - this.v) * (1 - Math.exp(-dt * (want > this.v ? 2.6 * M.spool : 5.5)));
    this.wait -= dt;
    const lift = this.thr > 0.5 && thr < 0.25 && before > 0.3 && this.wait < 0 ? before : 0;
    if (lift) this.wait = 0.35;
    this.thr += (thr - this.thr) * (1 - Math.exp(-dt * 30));
    return lift;
  }
}
