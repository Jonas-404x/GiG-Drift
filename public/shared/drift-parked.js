/* Parkende Autos in Midori City. Aus den vorgeschlagenen Stellplätzen der Karte (parkingSlots) wählt eine Zahl für alle gleich,
   wo heute jemand steht: Server und Browser kommen so ohne weitere Nachricht auf dieselben Autos, Bilder und Hindernisse.
   Die Karte selbst bleibt unberührt: with() legt die Autos nur für diese Runde über die Berührung der Strecke. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./drift-traffic.js"));
  else root.GiGDriftParked = factory(root.GiGDriftTraffic);
})(typeof globalThis !== "undefined" ? globalThis : this, function (TR) {
  "use strict";
  // Wie voll es wo ist und wie oft dort ein Tuning-Auto steht
  const LOTS = { meet: [0.85, 0.75], bay: [0.7, 0.5], market: [0.6, 0.25], wharf: [0.6, 0.35], tune: [0.75, 0.6], view: [0.5, 0.45], fuel: [0.4, 0.2], store: [0.55, 0.1], garden: [0.5, 0.1], drift: [0.5, 0.8] };
  const TUNERS = ["s15", "sx180", "ae86", "rx7", "r34"], STREET = [0, 0, 1, 1, 5, 5, 5, 2, 3];
  const PAINTS = ["#eceae4", "#1b1d21", "#8d949b", "#a3161a", "#2249a8", "#e2b21b", "#4b2a78", "#2f6b4a", "#d8641c"];
  const FLAG = 32; // steht, Licht aus
  const SIZE = { len: 4.45, w: 1.76 };

  /* Zufall aus Runde und Stellplatz: unabhängig von der Reihenfolge der Plätze */
  function dice(seed, id) {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0;
    return () => {
      h = (h + 0x6d2b79f5) >>> 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(city, seed) {
    const out = [];
    for (const s of city.parkingSlots) {
      if (!s.parkedSuggested || !LOTS[s.lot]) continue;
      const r = dice(seed, s.id), [full, tuned] = LOTS[s.lot];
      if (r() > full) continue;
      const tuner = r() < tuned ? TUNERS[Math.floor(r() * TUNERS.length)] : "", kind = STREET[Math.floor(r() * STREET.length)], K = tuner ? SIZE : TR.KINDS[kind];
      // Nie ganz genau: ein paar Zentimeter und Grad daneben, manche rückwärts eingeparkt
      const h = s.heading + (r() - 0.5) * 0.05 + (r() < 0.45 ? Math.PI : 0), slack = Math.max(0, (s.length - K.len) / 2 - 0.25), off = (r() - 0.5) * 2 * Math.min(0.35, slack);
      out.push({
        slot: s.id, lot: s.lot, x: s.position[0] + Math.sin(s.heading) * off, z: s.position[2] + Math.cos(s.heading) * off, heading: h, len: K.len, w: K.w,
        tuner, paint: PAINTS[Math.floor(r() * PAINTS.length)],
        // Dieselben Felder wie ein Verkehrsauto, damit dieselbe Zeichnung sie übernimmt
        id: ((out.length + 2000) << 6) | (kind << 3) | Math.floor(r() * 8), v: 0, flags: FLAG,
      });
    }
    return out;
  }
  /* Strecke dieser Runde: alles wie gehabt, dazu stehen die parkenden Autos fest im Weg */
  function over(track, seed) {
    const city = track.lot?.city;
    if (!city?.parkingSlots || !Number.isFinite(seed)) return track;
    const parked = pick(city, seed), cells = new Map(), CELL = 12, key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
    for (const p of parked) {
      p.sin = Math.sin(p.heading);
      p.cos = Math.cos(p.heading);
      // In alle Felder eintragen, die es berühren kann (halbe Diagonale plus Radius des Prüfkreises)
      const seen = new Set();
      for (const dx of [-3.6, 0, 3.6]) for (const dz of [-3.6, 0, 3.6]) seen.add(key(p.x + dx, p.z + dz));
      for (const k of seen) cells.has(k) ? cells.get(k).push(p) : cells.set(k, [p]);
    }
    const contact = (x, z, R, push) => {
      city.contact(x, z, R, push);
      for (const p of cells.get(key(x, z)) || []) {
        const dx = x - p.x, dz = z - p.z, f = dx * p.sin + dz * p.cos, l = dx * p.cos - dz * p.sin, hl = p.len / 2, hw = p.w / 2;
        if (Math.abs(f) >= hl + R || Math.abs(l) >= hw + R) continue;
        let nf = f - Math.max(-hl, Math.min(hl, f)), nl = l - Math.max(-hw, Math.min(hw, l)), deep;
        const d = Math.hypot(nf, nl);
        if (d >= R) continue;
        if (d > 1e-4) (deep = R - d), (nf /= d), (nl /= d);
        else if (hl - Math.abs(f) < hw - Math.abs(l)) (deep = R + hl - Math.abs(f)), (nf = Math.sign(f) || 1), (nl = 0);
        else (deep = R + hw - Math.abs(l)), (nl = Math.sign(l) || 1), (nf = 0);
        push(nf * p.sin + nl * p.cos, nf * p.cos - nl * p.sin, deep, 1);
      }
    };
    return { ...track, parked, lot: { ...track.lot, city: { ...city, contact } } };
  }
  return { pick, over, TUNERS, PAINTS, FLAG };
});
