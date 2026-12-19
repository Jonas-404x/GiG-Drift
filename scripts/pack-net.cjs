/* Macht aus dem eingefrorenen Verkehrsnetz (tests/midori/midori-traffic.json) die schlanke Fassung für Spiel und Server:
   node scripts/pack-net.cjs. Punkte auf Geraden fallen weg (höchstens 3 cm Abweichung), Höhen kommen aus der Karte. */
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const n = require("../tests/midori/midori-traffic.json");
function thin(p) {
  const keep = new Set([0, p.length - 1]);
  (function cut(a, b) {
    const ux = p[b][0] - p[a][0], uz = p[b][2] - p[a][2], l = Math.hypot(ux, uz) || 1;
    let far = 0.03, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - p[a][0]) * uz - (p[i][2] - p[a][2]) * ux) / l;
      if (d > far) (far = d), (at = i);
    }
    if (at > 0) keep.add(at), cut(a, at), cut(at, b);
  })(0, p.length - 1);
  return [...keep].sort((a, b) => a - b).flatMap((i) => [p[i][0], p[i][2]].map((v) => +v.toFixed(2)));
}
const L = new Map(n.lanes.map((l, i) => [l.id, i]));
const out = {
  version: n.version,
  // [Straße, Spur von innen, km/h, Ziel-Kreuzung, Punkte]
  lanes: n.lanes.map((l) => [l.id, l.index, l.speed, l.to, thin(l.points)]),
  // [von, nach, Kreuzung, Art, Vorfahrt, Punkte]
  turns: n.turns.map((t) => [L.get(t.from), L.get(t.to), t.at, t.kind[0], t.rule[0], thin(t.points)]),
};
fs.writeFileSync(path.join(root, "public/shared/midori-net.js"), `/* Erzeugt von scripts/pack-net.cjs aus tests/midori/midori-traffic.json. Nicht von Hand ändern. */\n(function (r) { if (typeof module === "object" && module.exports) module.exports = r; else globalThis.MidoriNet = r; })(${JSON.stringify(out)});\n`);
