/* Fahrstatistik. Jedes Gerät führt seine eigenen, nur wachsenden Zähler; die Summe aller Geräte ist der Stand des Kontos.
   Deshalb darf ein Speichern beliebig oft wiederholt werden, ohne dass etwas doppelt zählt. */
const NUM = ["t", "d", "z", "p", "n"]; // Sekunden, Meter, Sekunden im Drift, Punkte, Runden
const blank = () => ({ t: 0, d: 0, z: 0, p: 0, n: 0, top: 0, cars: {}, tracks: {} });
const n0 = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const round = (v) => Math.round(v * 10) / 10;

/* Zähler zweier Stände desselben Geräts: der größere gilt */
export function later(a = {}, b = {}) {
  const o = blank();
  for (const k of [...NUM, "top"]) o[k] = Math.max(n0(a[k]), n0(b[k]));
  for (const id of new Set([...Object.keys(a.cars || {}), ...Object.keys(b.cars || {})])) o.cars[id] = Object.fromEntries(["t", "d", "z"].map((k) => [k, Math.max(n0(a.cars?.[id]?.[k]), n0(b.cars?.[id]?.[k]))]));
  for (const id of new Set([...Object.keys(a.tracks || {}), ...Object.keys(b.tracks || {})])) o.tracks[id] = Math.max(n0(a.tracks?.[id]), n0(b.tracks?.[id]));
  return o;
}
/* Zähler verschiedener Geräte: zusammenzählen */
export function sum(list) {
  const o = blank();
  for (const a of list) {
    for (const k of NUM) o[k] += n0(a[k]);
    o.top = Math.max(o.top, n0(a.top));
    for (const [id, c] of Object.entries(a.cars || {})) for (const k of ["t", "d", "z"]) (o.cars[id] ??= { t: 0, d: 0, z: 0 })[k] += n0(c[k]);
    for (const [id, t] of Object.entries(a.tracks || {})) o.tracks[id] = (o.tracks[id] || 0) + n0(t);
  }
  return o;
}

/* Fahrerstufe aus gesammelten Driftpunkten: am Anfang schnell, später länger */
export const needFor = (level) => Math.round(15000 * Math.pow(level - 1, 1.9));
export function levelOf(points) {
  let level = 1;
  while (level < 99 && points >= needFor(level + 1)) level++;
  const from = needFor(level), to = needFor(level + 1);
  return { level, part: Math.min(1, (points - from) / (to - from)), left: Math.max(0, to - points), title: TITLES.findLast((t) => level >= t[0])[1] };
}
export const TITLES = [[1, "Anfänger"], [3, "Straßenfahrer"], [6, "Nachtfahrer"], [10, "Passjäger"], [16, "Driftmeister"], [25, "Legende"]];

const KEY = "gig-drift-stats:";
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch { /* privater Modus */ }
};

const key = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join("");

export class Stats {
  constructor() {
    this.dev = read(KEY + "dev");
    if (!/^[a-z0-9]{10}$/.test(this.dev || "")) write(KEY + "dev", (this.dev = key()));
    this.use("", null);
  }
  /* Zu einem Konto (oder "" für Gast) wechseln. cloud = Stand aller Geräte vom Server */
  use(uid, cloud) {
    this.save();
    this.uid = uid;
    this.others = { ...(uid && read(KEY + uid + ":all")), ...cloud };
    let own = read(KEY + (uid || "guest"));
    if (!uid) {
      // Gastfahrten tragen eine Kennung, damit ein zweiter offener Tab sie nicht noch einmal einbringt
      if (!own || this.taken(own.id)) own = null;
      this.batch = own?.id || key();
    }
    this.mine = later(this.others[this.dev], own || {});
    delete this.others[this.dev];
    this.score = null;
    if (cloud) write(KEY + uid + ":all", this.others);
  }
  taken(id) {
    return !!id && (read(KEY + "taken") || []).includes(id);
  }
  /* Was vor der Anmeldung gefahren wurde, zählt fürs Konto mit, genau einmal */
  adoptGuest() {
    const g = read(KEY + "guest");
    if (!this.uid || !g || this.taken(g.id)) return;
    write(KEY + "taken", [...(read(KEY + "taken") || []), g.id].slice(-40));
    this.mine = sum([this.mine, g]);
    try {
      localStorage.removeItem(KEY + "guest");
    } catch { /* privater Modus */ }
    this.save();
  }
  get guestTime() {
    return this.uid ? 0 : this.mine.t;
  }
  total() {
    return sum([...Object.values(this.others), this.mine]);
  }
  round() {
    this.mine.n++;
    this.score = null;
  }
  /* Je Bild der eigenen Fahrt. Stehen zählt nur kurz mit, damit ein vergessener Tab keine Spielzeit sammelt. */
  tick(dt, s, car, track, score) {
    this.still = s.speed > 1 ? 0 : (this.still || 0) + dt;
    if (this.score !== null && score > this.score) this.mine.p += score - this.score;
    this.score = score;
    if (this.still > 60) return;
    const M = this.mine, C = (M.cars[car] ??= { t: 0, d: 0, z: 0 }), d = s.speed * dt, z = Math.abs(s.slip) > 0.19 && s.speed > 7 ? dt : 0;
    M.t += dt, C.t += dt;
    M.d += d, C.d += d;
    M.z += z, C.z += z;
    M.top = Math.max(M.top, Math.min(130, s.speed));
    M.tracks[track] = (M.tracks[track] || 0) + dt;
  }
  save() {
    if (!this.mine?.t) return;
    if (this.uid) return write(KEY + this.uid, this.mine);
    if (!this.taken(this.batch)) return write(KEY + "guest", { ...this.mine, id: this.batch });
    // In einem anderen Tab schon ins Konto übernommen: hier neu anfangen
    this.mine = blank();
    this.batch = key();
  }
  /* Für den Server: nur die Zähler dieses Geräts */
  patch() {
    const M = this.mine, flat = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "object" ? flat(v) : round(v)]));
    return { dev: this.dev, ...flat(M) };
  }
}

export const span = (s) => {
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? `${h.toLocaleString("de-DE")} Std ${m % 60} Min` : m ? `${m} Min` : `${Math.floor(s)} Sek`;
};
export const km = (m) => (m / 1000).toLocaleString("de-DE", { maximumFractionDigits: m < 1e5 ? 1 : 0 }) + " km";
