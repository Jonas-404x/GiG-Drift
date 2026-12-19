/* Motoren der Autos für motor-worklet.js. Zündwinkel als Anteil eines Arbeitsspiels (720°).
   inertia = Schwungmasse, header = Krümmerlängen in ms (ungleich lang klingt rau), pipe = Laufzeit im Rohr, ring = Reflexion,
   lope/miss = unrunder Leerlauf, flutter = Flattern beim Gaswegnehmen, vent = Abblasventil, pops = Fehlzündungen.
   Hinter der Faltung: ir = Mischung der Auspuffaufnahmen (offen, voll, hart), drive = Übersteuerung, bass/mid/top = Klangfarbe.
   type und pitch gelten nur für den einfachen Ersatzklang ohne AudioWorklet. */
const base = {
  inertia: 1, rise: 0.016, open: 0.3, rough: 0.14, rasp: 0.5, ring: 0.5, pipe: 8.6, gain: 1, pops: 1,
  intake: 0.05, intakeHz: 240, valve: 0.03, turbo: 1, whistle: 6200, flutter: 1, vent: 0, lope: 1, miss: 0.04, idle: 950, max: 7600, spool: 1,
  ir: [0.7, 0.5, 0.3], drive: 2.2, bass: 4, mid: [900, 3], top: 6500, level: 1,
};
const even = (n) => Array.from({ length: n }, (_, i) => i / n), SIX = [0, 1, 0, 1, 0, 1];
export const MOTORS = {
  // SR20DET mit großem Einzellader: rau, metallisch, lautes Flattern
  s15: { ...base, order: even(4), gains: [1, 0.84, 0.93, 0.78], header: [1.4, 2.1, 1.8, 2.6], pipe: 8.9, lope: 1.25, miss: 0.06, mid: [820, 4], type: "i4turbo", pitch: 1 },
  // Derselbe Grundmotor, freier Auspuff: heller, höher, kürzeres Flattern
  sx180: { ...base, inertia: 1.08, max: 7400, order: even(4), gains: [1, 0.76, 0.9, 0.86], header: [1.2, 2.4, 1.6, 2.2], pipe: 7.3, rasp: 0.62, flutter: 1.22, whistle: 7000, ir: [0.9, 0.25, 0.4], bass: 3, mid: [1050, 4], top: 7500, type: "i4turbo", pitch: 0.95 },
  // 4A-GE mit Einzeldrosselklappen: kein Lader, dafür brüllende Ansaugung und giftiges Drehen
  ae86: { ...base, inertia: 0.72, order: even(4), gains: [1, 0.95, 0.97, 0.92], header: [1.1, 1.3, 1.2, 1.4], pipe: 6.2, ring: 0.58, rise: 0.014, intake: 0.17, intakeHz: 330, rasp: 0.4, turbo: 0, lope: 1.5, miss: 0.05, valve: 0.04, max: 8000, pops: 0.8, ir: [0.8, 0.2, 0.5], bass: 1, mid: [1400, 5], top: 8000, type: "i4", pitch: 1.1 },
  // 13B-Wankel mit scharfen Kanälen: „brap brap“ im Stand, sägend unter Last, zischendes Abblasventil
  rx7: { ...base, inertia: 0.86, max: 8200, order: even(4), gains: [1, 0.7, 1, 0.7], header: [1, 1.5, 1, 1.5], pipe: 9.6, ring: 0.66, rise: 0.01, open: 0.42, rasp: 0.72, drive: 3, valve: 0.015, flutter: 0.72, vent: 0.8, lope: 2.3, miss: 0.3, whistle: 6800, pops: 1.25, ir: [1, 0.2, 0.6], bass: 3, mid: [1150, 5], top: 8500, type: "rotary", pitch: 1 },
  // RB26DETT: sechs Zylinder, zwei Bänke, zwei Lader. Voll und singend, kurzes Zischen
  r34: { ...base, inertia: 1.4, max: 8000, order: even(6), bank: SIX, gains: [1, 0.92, 0.95, 0.97, 0.9, 0.94], header: [1.5, 1.9, 1.7, 2.1, 1.6, 2], pipe: 9.8, ring: 0.44, rasp: 0.36, rough: 0.09, lope: 0.7, miss: 0.01, flutter: 1.1, vent: 0.45, whistle: 7600, intake: 0.07, ir: [0.6, 0.7, 0.25], bass: 5, mid: [700, 4], type: "i6turbo", pitch: 1.05 },
  // S54: Reihensechser-Sauger mit Einzeldrosseln, metallisches Röhren bis 8000
  m3: { ...base, inertia: 0.94, order: even(6), bank: SIX, gains: [1, 0.95, 0.97, 0.94, 0.98, 0.93], header: [1.2, 1.5, 1.35, 1.6, 1.25, 1.55], pipe: 8.2, rise: 0.014, rasp: 0.5, rough: 0.07, intake: 0.15, intakeHz: 300, turbo: 0, lope: 0.6, miss: 0.005, idle: 900, max: 8000, pops: 0.8, ir: [0.9, 0.3, 0.5], bass: 2, mid: [1500, 5], top: 8000, type: "i6turbo", pitch: 1 },
  // Saugender V12: zwei Bänke, zwölf dichte Zündungen, schreit oben hell und klar
  lp770: { ...base, inertia: 0.7, order: even(12), bank: [...SIX, ...SIX], gains: [1, 0.88, 0.96, 0.91, 1.02, 0.94, 0.89, 1, 0.95, 0.86, 0.98, 0.92], header: [0.85, 1.65, 1.12, 2.05, 0.98, 1.48, 1.32, 1.87, 0.91, 1.58, 1.21, 2.18], pipe: 6.1, ring: 0.52, rise: 0.008, open: 0.16, rasp: 0.3, rough: 0.1, intake: 0.08, intakeHz: 410, turbo: 0, lope: 0.4, miss: 0, idle: 1050, max: 8600, pops: 1.1, ir: [1, 0.2, 0.7], bass: 1, mid: [1900, 6], top: 10000, type: "v12", pitch: 1 },
};

/* Ladedruck: braucht Drehzahl und Gas, baut träge auf und fällt schnell. Liefert auch den Moment des Abblasens:
   beim Lupfen und beim Schalten unter Druck. thr hält das Gas kurz im Gedächtnis, damit auch ein langsam losgelassener Trigger zählt. */
export class Boost {
  constructor() {
    this.v = 0;
    this.thr = 0;
    this.wait = 0;
  }
  step(dt, rpm, thr, M, shift) {
    const r = Math.min(1, Math.max(0, (rpm - 2300) / 2600)), want = r * thr * thr;
    const before = this.v;
    this.v += (want - this.v) * (1 - Math.exp(-dt * (want > this.v ? 2.6 * M.spool : 5.5)));
    this.wait -= dt;
    const lift = before > 0.22 && this.wait < 0 && ((this.thr > 0.45 && thr < 0.3) || shift) ? 0.45 + 0.55 * before : 0;
    if (lift) (this.wait = 0.4), (this.v *= 0.55);
    this.thr += (thr - this.thr) * (1 - Math.exp(-dt * (thr > this.thr ? 30 : 9)));
    return lift;
  }
}
