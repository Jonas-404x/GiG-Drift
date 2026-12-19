/* Schäden am Auto: kurze Liste von Dellen, gleich auf dem Server und im Browser.
   Eine Delle ist [x, z, Winkel, Tiefe, schmal]: Stelle am Auto in cm (x links, z vorn), Richtung, in die das Blech
   gedrückt wird, in Grad, Tiefe in mm, schmal = 1 bei Auto oder Mast und 0 bei einer Wand.
   Mehr geht nicht über die Leitung. Wie das Blech daraus aussieht, rechnet public/js/crash.js, bei allen gleich.
   Aufs Fahren haben Schäden keinen Einfluss. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GiGDriftDamage = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const MAX = 10, SOFT = 2.4, { round, hypot, abs, cos, sin, min, max, PI } = Math;
  const turn = (a) => a - 360 * round(a / 360);

  /* Stoß merken, den stärksten je Takt. rx, rz = Stelle neben der Wagenmitte, nx, nz = Richtung des Stoßes auf das Auto */
  function knock(p, v, rx, rz, nx, nz, thin) {
    if (v < SOFT || (p.knock && p.knock.v >= v)) return;
    const s = sin(p.heading), c = cos(p.heading);
    p.knock = { v, x: rx * c - rz * s, z: rx * s + rz * c, a: Math.atan2(nx * c - nz * s, nx * s + nz * c), thin };
  }
  /* Tiefe in mm aus dem Tempo des Aufpralls (m/s). Vorn und hinten ist Knautschzone, an der Seite sitzt der Rahmen gleich dahinter. */
  const limit = (a) => 190 + 230 * abs(cos((a * PI) / 180));
  const depth = (v, a) => min(limit(a), 8 + (v - SOFT) * 17 * (0.6 + 0.4 * abs(cos((a * PI) / 180))));

  /* Stoß in die Liste einarbeiten. Liefert dieselbe Liste zurück, wenn sich nichts Sichtbares ändert. */
  function add(list, k) {
    const a = round((k.a * 180) / PI), x = round(k.x * 100), z = round(k.z * 100), d = round(depth(k.v, a));
    const i = list.findIndex((e) => hypot(e[0] - x, e[1] - z) < 60 && abs(turn(e[2] - a)) < 45);
    if (i < 0) {
      if (list.length < MAX) return [...list, [x, z, a, d, k.thin ? 1 : 0]];
      const least = list.reduce((m, e, n) => (e[3] < list[m][3] ? n : m), 0);
      return list[least][3] >= d ? list : list.map((e, n) => (n === least ? [x, z, a, d, k.thin ? 1 : 0] : e));
    }
    // Noch mal dieselbe Stelle: wird tiefer, aber immer langsamer
    const e = list[i], sum = round(min(limit(e[2]), hypot(e[3], d)));
    if (sum - e[3] < 4) return list;
    const w = d / (d + e[3]), all = [...list];
    all[i] = [round(e[0] + (x - e[0]) * w), round(e[1] + (z - e[1]) * w), round(e[2] + turn(a - e[2]) * w), sum, e[4] && k.thin ? 1 : 0];
    return all;
  }
  /* 0 = heil … 1 = schrottreif */
  const wreck = (list) => min(1, (list || []).reduce((s, e) => s + max(0, e[3] - 10), 0) / 1100);
  return { MAX, SOFT, knock, add, wreck, depth };
});
