/* Verkehr für Midori City: gewöhnliche Autos auf dem eingefrorenen Straßennetz (midori-net.js), Linksverkehr.
   Läuft im Browser und auf dem Server gleich. Ein Auto ist eine Stelle auf seiner Spur (seg, s) plus Versatz (ox, oz, oh),
   falls es ausweicht oder angefahren wurde. So bleibt es immer auf der Straße und braucht online nur ein paar Zahlen.
   Positiver seitlicher Versatz heißt nach links, also vom Gegenverkehr weg. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./midori-net.js"), require("./drift-damage.js"));
  else root.GiGDriftTraffic = factory(root.MidoriNet, root.GiGDriftDamage);
})(typeof globalThis !== "undefined" ? globalThis : this, function (NET, DMG) {
  "use strict";
  const { sin, cos, hypot, min, max, abs, sqrt, atan2, exp, sign, floor, PI } = Math;
  const clamp = (v, a, b) => max(a, min(b, v)), wrap = (a) => a - PI * 2 * Math.round(a / (PI * 2));
  // Maße aus blender/prepare_traffic.py: Länge, Breite, halber Radstand, Masse; share = Häufigkeit, big = nicht in Gassen
  const KINDS = [
    { id: "kiri10", len: 4.42, w: 1.73, base: 1.37, mass: 1.3, share: 5, acc: 2.5 },
    { id: "kiri86", len: 4.4, w: 1.79, base: 1.26, mass: 1.15, share: 4, acc: 2.1 },
    { id: "milano", len: 3.95, w: 1.66, base: 1.23, mass: 1, share: 4, acc: 2.2 },
    { id: "compact", len: 2.75, w: 1.6, base: 0.95, mass: 0.8, share: 2, acc: 2.2 },
    { id: "lct", len: 6.1, w: 2.2, base: 1.76, mass: 3.6, share: 1.6, acc: 1.4, big: true },
    { id: "kei", len: 3.39, w: 1.5, base: 1.09, mass: 0.75, share: 3, acc: 1.8 },
  ];
  const PAINTS = ["#e9e7e1", "#c9ccd0", "#8d939a", "#26282c", "#2f4a72", "#7d2320", "#c8bd9f", "#3d5a4a"];
  const FLAG = { brake: 1, left: 2, right: 4, hazard: 8, horn: 16 };
  // Autos je Fahrer im Umkreis
  const AMOUNT = [0, 18, 44, 62], CAP = 124;
  const NEAR = 290, GONE = 340;

  /* ---------- Netz ---------- */
  let net;
  function build() {
    if (net) return net;
    const make = (flat, o) => {
      const n = flat.length / 2, x = new Float64Array(n), z = new Float64Array(n), s = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        x[i] = flat[i * 2];
        z[i] = flat[i * 2 + 1];
        if (i) s[i] = s[i - 1] + hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
      }
      return Object.assign(o, { x, z, s, len: s[n - 1], out: [] });
    };
    const N = NET.lanes.length,
      segs = [
        ...NET.lanes.map(([id, index, speed, at, p], i) => make(p, { i, id, index, speed: speed / 3.6, at, lane: true })),
        ...NET.turns.map(([from, to, at, kind, rule, p], i) => make(p, { i: N + i, from, to, at, kind, rule, lane: false })),
      ];
    ease(segs);
    for (const t of segs) if (!t.lane) (t.speed = min(segs[t.from].speed, segs[t.to].speed)), segs[t.from].out.push(t.i);
    // Spitzkehren an schrägen Einmündungen schafft kein Auto: dort fährt der Verkehr anders weiter
    for (const l of segs) if (l.lane && l.out.some((i) => segs[i].r > 3.2)) l.out = l.out.filter((i) => segs[i].r > 3.2);
    const cells = {};
    for (const t of segs) if (!t.lane) (cells[t.at] ??= []).push(t);
    // Wie schnell geht jede Stelle: Seitenbeschleunigung höchstens 2,9 m/s²
    for (const p of segs) {
      p.lim = [];
      for (let s = 0; s <= p.len + 2.9; s += 3) {
        const a = point(p, max(0, s - 3)), b = point(p, min(p.len, s)), c = point(p, min(p.len, s + 3)),
          l1 = hypot(b.x - a.x, b.z - a.z), l2 = hypot(c.x - b.x, c.z - b.z);
        const k = l1 > 0.5 && l2 > 0.5 ? abs(wrap(atan2(c.x - b.x, c.z - b.z) - atan2(b.x - a.x, b.z - a.z))) / ((l1 + l2) / 2) : 0;
        p.lim.push(clamp(sqrt(2.9 / max(k, 1e-4)), 3.2, p.speed));
      }
    }
    // Welche Abbiegungen einer Kreuzung kommen sich in die Quere (auch beim Einfädeln in dieselbe Spur).
    // foe merkt sich, ab welcher Stelle die eigene Fahrt die andere nicht mehr stört
    for (const list of Object.values(cells)) {
      const P = list.map((t) => Array.from({ length: Math.ceil(t.len / 1.2) + 1 }, (_, i) => point(t, min(t.len, i * 1.2))));
      list.forEach((t) => (t.foe = new Map()));
      list.forEach((a, i) => list.forEach((b, j) => {
        if (j <= i || a.from === b.from) return;
        let ea = -1, eb = -1;
        P[i].forEach((p, m) => P[j].forEach((q, n) => {
          if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 6.8) (ea = max(ea, m * 1.2)), (eb = max(eb, n * 1.2));
        }));
        if (a.to === b.to) {
          // Wer schon auf der gemeinsamen Linie fährt, dem folgt der Nächste einfach mit Abstand
          const joined = (A, B, l) => {
            let m = A.length - 1;
            while (m > 0 && B.some((q) => hypot(A[m - 1].x - q.x, A[m - 1].z - q.z) < 1 && A[m - 1].ux * q.ux + A[m - 1].uz * q.uz > 0.9)) m--;
            return min(l, m * 1.2);
          };
          (ea = joined(P[i], P[j], a.len)), (eb = joined(P[j], P[i], b.len));
        }
        if (ea >= 0) a.foe.set(b.i, ea), b.foe.set(a.i, eb);
      }));
    }
    const homes = segs.filter((p) => p.lane && p.len > 62);
    return (net = { segs, homes, version: NET.version });
  }
  /* Im Netz treffen Spuren an Ecken teils fast im rechten Winkel aufeinander. Ein Auto kann so nicht fahren, es würde springen.
     Deshalb geben die Spuren an ihren Enden ein Stück an die Abbiegung ab, und die ganze Strecke wird zu einem runden Bogen. */
  function ease(segs) {
    const lanes = segs.filter((p) => p.lane), turns = segs.filter((p) => !p.lane), dir = (p, s) => ((s = clamp(s, 0, p.len)), point(p, s));
    for (const l of lanes) l.head = l.tail = 0;
    for (const t of turns) {
      const a = segs[t.from], b = segs[t.to], u = dir(a, a.len - 4), v = dir(b, 4), bend = abs(wrap(atan2(v.ux, v.uz) - atan2(u.ux, u.uz))), cut = bend < 0.12 ? 2 : bend < 0.6 ? 4 : 7;
      a.tail = max(a.tail, min(cut, a.len * 0.3));
      b.head = max(b.head, min(cut, b.len * 0.3));
    }
    const sub = (p, a, b) => {
      const n = max(1, Math.ceil((b - a) / 0.5));
      return Array.from({ length: n + 1 }, (_, i) => point(p, a + ((b - a) * i) / n));
    };
    const set = (p, l) => {
      p.x = Float64Array.from(l, (q) => q.x);
      p.z = Float64Array.from(l, (q) => q.z);
      p.s = new Float64Array(l.length);
      for (let i = 1; i < l.length; i++) p.s[i] = p.s[i - 1] + hypot(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1]);
      p.len = p.s[l.length - 1];
    };
    const bows = turns.map((t) => {
      const a = segs[t.from], b = segs[t.to], raw = [...sub(a, a.len - a.tail, a.len), ...sub(t, 0, t.len), ...sub(b, 0, b.head)];
      // Gleichmäßig verteilen, dann glätten; die ersten und letzten Punkte bleiben auf der Spur
      const flat = { x: [], z: [], s: [] };
      for (const q of raw) {
        const n = flat.x.length, d = n ? hypot(q.x - flat.x[n - 1], q.z - flat.z[n - 1]) : 0;
        if (n && d < 0.01) continue;
        flat.x.push(q.x), flat.z.push(q.z), flat.s.push(n ? flat.s[n - 1] + d : 0);
      }
      const len = flat.s[flat.s.length - 1], n = max(4, Math.round(len / 0.5));
      let l = Array.from({ length: n + 1 }, (_, i) => point(flat, (len * i) / n));
      for (let k = 0; k < 60; k++) l = l.map((q, i) => (i < 2 || i > n - 2 ? q : { x: (l[i - 1].x + 2 * q.x + l[i + 1].x) / 4, z: (l[i - 1].z + 2 * q.z + l[i + 1].z) / 4 }));
      return l;
    });
    for (const l of lanes) set(l, sub(l, l.head, l.len - l.tail));
    turns.forEach((t, i) => {
      set(t, bows[i]);
      // Engster Radius des Bogens
      t.r = 99;
      for (let k = 2; k < t.x.length; k++) {
        const a = atan2(t.x[k - 1] - t.x[k - 2], t.z[k - 1] - t.z[k - 2]), b = atan2(t.x[k] - t.x[k - 1], t.z[k] - t.z[k - 1]);
        t.r = min(t.r, (t.s[k] - t.s[k - 2]) / 2 / max(1e-4, abs(wrap(b - a))));
      }
    });
  }
  function point(p, s) {
    let a = 0, b = p.s.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (p.s[m] <= s) a = m;
      else b = m;
    }
    const d = p.s[b] - p.s[a] || 1, t = (s - p.s[a]) / d, ux = (p.x[b] - p.x[a]) / d, uz = (p.z[b] - p.z[a]) / d;
    return { x: p.x[a] + (p.x[b] - p.x[a]) * t, z: p.z[a] + (p.z[b] - p.z[a]) * t, ux, uz };
  }
  /* Stelle d Meter vor (oder hinter) dem Auto, über Kreuzungen hinweg. c = {prev, seg, next, then, s} */
  function along(c, d) {
    const S = build().segs;
    let p = S[c.seg], s = c.s + d;
    if (s < 0 && c.prev >= 0) (p = S[c.prev]), (s += p.len);
    else if (s > p.len && c.next >= 0) {
      s -= p.len;
      p = S[c.next];
      const then = c.then >= 0 ? c.then : p.lane ? -1 : p.to;
      if (s > p.len && then >= 0) (s -= p.len), (p = S[then]);
    }
    return point(p, s);
  }
  function limit(c, d) {
    const S = build().segs;
    let p = S[c.seg], s = c.s + d;
    if (s > p.len) (s -= p.len), (p = S[c.next]);
    if (s > p.len && c.then >= 0) (s -= p.len), (p = S[c.then]);
    return p.lim[min(p.lim.length - 1, floor(s / 3))];
  }
  const kindOf = (c) => KINDS[(c.id >> 3) & 7];
  /* Lage in der Welt: beide Achsen liegen auf der Spur, daraus folgt die Richtung */
  function pose(c, o = {}) {
    const b = kindOf(c).base, f = along(c, b), r = along(c, -b);
    o.x = (f.x + r.x) / 2 + c.ox;
    o.z = (f.z + r.z) / 2 + c.oz;
    o.path = atan2(f.x - r.x, f.z - r.z);
    o.heading = wrap(o.path + c.oh);
    return o;
  }

  /* ---------- Verkehr ---------- */
  function create(city, amount, seed = 1) {
    build();
    return { city, amount: clamp(amount | 0, 0, AMOUNT.length - 1), cars: [], held: new Map(), claims: new Map(), n: 0, ids: 0, seed: (seed * 7919 + 17) >>> 0, filled: false };
  }
  /* Neues Auto bei s auf Wegstück seg */
  function place(T, seg, s, kind, paint = 0) {
    const c = { id: (++T.ids << 6) | (kind << 3) | paint, prev: -1, seg, next: -1, then: -1, s, v: net.segs[seg].speed * 0.8, a: 0, flags: 0, temper: 1, res: null, claim: null, pass: null,
      // Versatz gesamt = angefahren (ox0, oz0, oh0) + selbst gewählter Seitenabstand lat
      ox: 0, oz: 0, oh: 0, ox0: 0, oz0: 0, oh0: 0, lx: 0, lz: 0, lat: 0, latTo: 0, yaw: 0, hug: 0,
      vx: 0, vz: 0, vh: 0, loose: 0, stall: 0, lost: 0, wait: 0, horn: 0, quiet: 0 };
    plan(T, c);
    pose(c, c);
    T.cars.push(c);
    return c;
  }
  const rnd = (T) => ((T.seed = (Math.imul(T.seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function free(T, c) {
    if (c.res) {
      const l = T.held.get(c.res.at), i = l.findIndex((e) => e.c === c);
      if (i >= 0) l.splice(i, 1);
      c.res = null;
    }
    if (T.claims.get(c.claim) === c) T.claims.delete(c.claim);
    c.claim = null;
  }
  const drop = (T, c) => {
    free(T, c);
    T.cars.splice(T.cars.indexOf(c), 1);
  };
  function plan(T, c) {
    const S = net.segs, p = S[c.seg];
    if (p.lane) {
      // Lieber geradeaus; große Autos meiden Gassen
      const list = p.out.map((i) => S[i]), w = list.map((t) => (t.kind === "s" ? 2.4 : 1) * (S[t.to].speed < 7 ? (kindOf(c).big ? 0.001 : 0.35) : 1) / (1 + 2 * T.cars.filter((o) => o.seg === t.to && o.wait > 3).length));
      let r = rnd(T) * w.reduce((a, b) => a + b, 0), i = 0;
      while (i < w.length - 1 && (r -= w[i]) > 0) i++;
      c.next = list[i].i;
      c.then = list[i].to;
    } else {
      c.next = p.to;
      c.then = -1;
    }
  }
  function spawn(T, people, me, first) {
    for (let n = 0; n < 24; n++) {
      const p = net.homes[floor(rnd(T) * net.homes.length)], s = 27 + rnd(T) * (p.len - 54), at = point(p, s);
      if (p.speed < 7 && rnd(T) < 0.7) continue;
      // Nicht dorthin, wo sich schon eine Schlange bildet
      if (T.cars.filter((c) => c.wait > 3 && c.seg === p.i).length > 1) continue;
      if (hypot(at.x - me.x, at.z - me.z) > NEAR - 15) continue;
      // Nie vor den Augen: hinter dem Fahrer ab 130 m, vor ihm erst weit weg
      let ok = true;
      for (const h of people) {
        const dx = at.x - h.x, dz = at.z - h.z, d = hypot(dx, dz), ahead = dx * sin(h.heading) + dz * cos(h.heading) > -0.2 * d;
        if (d < (first ? 45 : ahead ? 200 : 110)) ok = false;
      }
      if (!ok || T.cars.some((c) => hypot(c.x - at.x, c.z - at.z) < 19)) continue;
      let k, r;
      do {
        r = rnd(T) * 19.6;
        k = KINDS.findIndex((e) => (r -= e.share) <= 0);
      } while (k < 0 || (KINDS[k].big && p.speed < 10));
      place(T, p.i, s, k, floor(rnd(T) * PAINTS.length)).temper = 0.86 + rnd(T) * 0.24;
      return;
    }
  }
  function tend(T, people) {
    const want = AMOUNT[T.amount];
    if (!people.length) return;
    for (const c of [...T.cars]) {
      const d = min(...people.map((h) => hypot(h.x - c.x, h.z - c.z)));
      // Feststeckende und verkeilte Autos verschwinden, sobald niemand in der Nähe ist
      if (d > GONE || (c.wait > 25 && d > 110) || (c.lost > 6 && d > 70) || c.lost > 40) drop(T, c);
    }
    for (let r = T.filled ? 4 : want; r > 0; r--)
      for (const h of people) {
        if (T.cars.length >= CAP) break;
        if (T.cars.filter((c) => hypot(h.x - c.x, h.z - c.z) < NEAR).length < want) spawn(T, people, h, !T.filled);
      }
    T.filled = true;
  }

  /* Steht die Reservierung e der Abbiegung t noch im Weg? Wer die gemeinsame Stelle hinter sich hat, stört nicht mehr */
  function blocks(e, t) {
    const end = e.t.foe.get(t.i);
    if (end === undefined) return false;
    const c = e.c, s = c.seg === e.t.i ? c.s : c.seg === e.t.to ? e.t.len + c.s : -1;
    return c.stall > 0 || abs(c.lat) > 0.6 || s - kindOf(c).len / 2 < end + 0.8;
  }
  /* Darf das Auto in die Kreuzung? Reservierungen, die sich kreuzen, schließen sich aus */
  function enter(T, c, people, force) {
    const t = net.segs[c.next], K = kindOf(c);
    let list = T.held.get(t.at);
    if (!list) T.held.set(t.at, (list = []));
    for (const e of list) if (blocks(e, t)) return false;
    if (!force) {
      const claim = T.claims.get(t.at);
      if (claim && claim !== c && t.foe.has(claim.next)) return false;
      // Platz hinter der Kreuzung, sonst steht man mittendrin
      let room = Infinity, need = K.len + 2.2;
      for (const o of T.cars) if (o !== c && o.seg === t.to && o.v < 3) room = min(room, o.s - kindOf(o).len / 2);
      for (const e of list) if (e.t.to === t.to) need += kindOf(e.c).len + 2.2;
      if (need > room) return false;
      // Kreisel und Nebenstraße: wer Vorfahrt hat und gleich da ist, kommt zuerst
      if (t.rule === "y")
        for (const o of T.cars) {
          if (o === c || o.res || !net.segs[o.seg].lane || !t.foe.has(o.next)) continue;
          if (net.segs[o.next].rule === "p" && net.segs[o.seg].len - o.s < 6 + o.v * 2.2) return false;
        }
      // Fahrer, die gerade durchrutschen
      for (const h of people) {
        if (c.wait > 5 && hypot(h.vx, h.vz) < 1) continue; // parkt dort: langsam vorbei
        for (const lead of [0, 0.7]) {
          const x = h.x + h.vx * lead, z = h.z + h.vz * lead;
          for (let s = 0; s <= t.len; s += 3) {
            const p = point(t, s);
            if ((p.x - x) ** 2 + (p.z - z) ** 2 < 12) return false;
          }
        }
      }
    }
    list.push({ c, t });
    c.res = t;
    if (T.claims.get(t.at) === c) T.claims.delete(t.at);
    c.claim = null;
    return true;
  }

  const clear = (T, x, z, w) => T.city.field(x, z).d < -(w / 2 + 0.1);
  /* Überlegen, zwanzigmal pro Sekunde: Tempo, Abstand, Kreuzung, ausweichen */
  function think(T, c, people, dt) {
    const S = net.segs, K = kindOf(c), V = c.v, look = 13 + V * 2.7, p = S[c.seg];
    let v0 = 99;
    for (let d = 0; d < look; d += 4) v0 = min(v0, sqrt((limit(c, d) * c.temper) ** 2 + 4.4 * d));
    // Weg voraus in Punkten, darauf werden alle Hindernisse projiziert
    const ahead = [];
    for (let d = 0; d <= look; d += 2.5) ahead.push(along(c, d));
    const now = c.lat + c.ox0 * cos(c.path) - c.oz0 * sin(c.path);
    let acc = K.acc * (1 - (V / max(v0, 0.1)) ** 4), honk = false, blocked = null, side = 0;
    const follow = (gap, vo, s0) => {
      const want = s0 + max(0, V * 1.25 + (V * (V - vo)) / (2 * sqrt(K.acc * 3)));
      acc = min(acc, K.acc * (1 - (V / max(v0, 0.1)) ** 4 - (want / max(gap, 0.15)) ** 2));
    };
    const project = (x, z) => {
      let best = 1e9, k = 0;
      for (let i = 0; i < ahead.length; i++) {
        const d = (ahead[i].x - x) ** 2 + (ahead[i].z - z) ** 2;
        if (d < best) (best = d), (k = i);
      }
      const q = ahead[k], dx = x - q.x, dz = z - q.z;
      return { s: k * 2.5 + dx * q.ux + dz * q.uz, lat: dx * q.uz - dz * q.ux, q };
    };
    const reach = (look + 6) ** 2, lane = abs(c.latTo) > 0.05 ? c.latTo : now;
    for (const o of T.cars) {
      if (o === c || (o.x - c.x) ** 2 + (o.z - c.z) ** 2 > reach) continue;
      const e = project(o.x, o.z), still = o.stall > 0 || o.lost > 0;
      if (e.s < 0.3) continue;
      const same = cos(o.heading - atan2(e.q.ux, e.q.uz));
      // Quer- und Gegenverkehr regelt die Kreuzung; stehengebliebene Autos zählen immer
      if (same < 0.5 && !still) continue;
      const across = still && same < 0.8, wide = (K.w + (across ? kindOf(o).len : kindOf(o).w)) / 2 + 0.25;
      if (abs(e.lat - lane) > wide) continue;
      const gap = e.s - K.len / 2 - (across ? 1.2 : kindOf(o).len / 2);
      follow(gap, max(0, o.v * same), still ? 4.5 : 1.8);
      if (still && gap < 9) blocked = { e, w: wide };
    }
    for (const h of people) {
      if ((h.x - c.x) ** 2 + (h.z - c.z) ** 2 > reach) continue;
      const sp = hypot(h.vx, h.vz), drift = abs(h.slip || 0) > 0.25 && sp > 5;
      for (const lead of sp > 1.5 ? [0, 0.45, 0.9] : [0]) {
        const e = project(h.x + h.vx * lead, h.z + h.vz * lead);
        if (e.s < (lead ? 1 : 0.3)) continue;
        const vo = h.vx * e.q.ux + h.vz * e.q.uz, twist = abs(sin(h.heading - atan2(e.q.ux, e.q.uz))),
          wide = (K.w + 1.8 + twist * 2.4) / 2 + (drift ? 0.9 : 0.35), off = e.lat - lane;
        if (abs(off) < wide) {
          const gap = e.s - K.len / 2 - 2.3 + twist;
          follow(gap, sp > 1.5 ? clamp(vo, -6, 60) : 0, 5);
          if (vo < -3 && gap < V * 1.4 + 6) honk = true;
          if (sp < 1.5 && gap < 10) blocked = { e, w: wide, human: true };
          if (sp > 1.5 && off < 0.6) side = 1;
        } else if (!lead && off < 0 && abs(off) < wide + 1.4 && (vo < 2 || drift)) side = max(side, 0.7);
      }
    }
    // Kreuzung
    if (p.lane && !c.res) {
      const D = p.len - c.s - K.len / 2 - 0.4;
      // Nur wer vorn steht oder einem Durchfahrenden folgt, darf reservieren, sonst blockiert sich die Schlange selbst
      const first = () => T.cars.every((o) => o === c || o.seg !== c.seg || o.s <= c.s || o.res);
      if (D < 9 + (V * V) / 4.5 && !(first() && enter(T, c, people, D < -1.2))) {
        const at = S[c.next].at, claim = T.claims.get(at);
        follow(D, 0, 0.5);
        if (c.wait > 5 && D < 4 && (!claim || claim.wait < c.wait - 2)) (c.claim = at), T.claims.set(at, c);
      }
    }
    /* Platz machen: kommt ein Fahrer nah oder quer, rückt das Auto nach links an den Rand.
       Steht jemand im Weg, wird nach kurzem Warten langsam darum herumgefahren. */
    c.hug = side ? 0.8 : max(0, c.hug - dt);
    if (blocked && c.wait > (blocked.human ? 2.6 : 1.4) && !c.pass)
      for (const to of [blocked.e.lat + blocked.w + 0.3, blocked.e.lat - blocked.w - 0.3]) {
        if (abs(to) > 4.6) continue;
        let ok = true;
        for (let d = 2; d < 17 && ok; d += 3) {
          const q = along(c, d), x = q.x + q.uz * to, z = q.z - q.ux * to;
          ok = clear(T, x, z, K.w);
          for (const l of [T.cars, people]) for (const o of l) if (o !== c && ok && hypot(o.x - x, o.z - z) < 2.1) ok = false;
        }
        // Über die Mitte nur ohne Gegenverkehr
        if (ok && to < -1)
          for (const l of [T.cars, people])
            for (const o of l) {
              if (o === c || (l === people ? hypot(o.vx, o.vz) : o.v) < 1.5) continue;
              const q = project(o.x, o.z);
              if (q.s > 4 && q.s < 48 && cos(o.heading - c.path) < 0 && abs(q.lat - to) < 2.4) ok = false;
            }
        if (ok) {
          c.pass = { to, x: c.x, z: c.z, far: 13 + K.len };
          break;
        }
      }
    if (c.pass && hypot(c.x - c.pass.x, c.z - c.pass.z) > c.pass.far) c.pass = null;
    let to = 0;
    if (c.pass) {
      to = c.pass.to;
      acc = min(acc, (3.2 - V) * 1.6);
    } else if (c.hug) {
      const q = along(c, 3);
      to = [1.5, 1.1, 0.7, 0.35].find((t) => clear(T, q.x + q.uz * t, q.z - q.ux * t, K.w)) || 0;
    }
    c.latTo = to;
    c.a = clamp(acc, -8.5, K.acc);
    c.quiet -= dt;
    if ((honk || (blocked?.human && c.wait > 1.6)) && c.quiet <= 0) (c.horn = honk ? 0.7 : 0.35), (c.quiet = 3.5 + rnd(T) * 4);
  }

  function step(T, dt, people) {
    if (!T.amount) return;
    if (T.n % 30 === 0) tend(T, people);
    T.n++;
    const S = net.segs;
    for (const c of T.cars) {
      const K = kindOf(c);
      if (c.stall > 0 || c.loose) {
        c.a = -9;
        slide(T, c, dt);
      } else if ((T.n + (c.id >> 6)) % 3 === 0) think(T, c, people, dt * 3);
      c.v = max(0, c.v + c.a * dt);
      if (c.v < 0.05 && c.a < 0) c.v = 0;
      c.wait = c.v < 0.6 ? c.wait + dt : max(0, c.wait - dt * 4);
      c.horn = max(0, c.horn - dt);
      c.s += c.v * dt;
      if (c.s > S[c.seg].len) {
        c.s -= S[c.seg].len;
        c.prev = c.seg;
        c.seg = c.next;
        plan(T, c);
      }
      // Kreuzung freigeben, sobald das Heck draußen ist
      if (c.res && c.seg === c.res.to && c.s > K.len / 2 + 0.6) free(T, c);
      // Nach einem Schubser findet das Auto beim Weiterfahren zurück auf seine Spur
      const back = exp(-c.v * dt * 0.2), bx = c.ox0, bz = c.oz0, was = c.lat, rate = min(1.5, c.v * 0.55) * dt, lx = cos(c.path), lz = -sin(c.path);
      c.ox0 *= back;
      c.oz0 *= back;
      c.oh0 *= exp(-c.v * dt * 0.34);
      c.lat += clamp((c.latTo - c.lat) * min(1, dt * 2.5), -rate, rate);
      c.lx = lx * c.lat;
      c.lz = lz * c.lat;
      c.ox = c.ox0 + c.lx;
      c.oz = c.oz0 + c.lz;
      const aside = (c.lat - was + (c.ox0 - bx) * lx + (c.oz0 - bz) * lz) / dt;
      c.yaw += ((c.loose ? 0 : clamp(atan2(aside, max(c.v, 1.2)), -0.6, 0.6)) - c.yaw) * min(1, dt * 7);
      c.oh = c.oh0 + c.yaw;
      pose(c, c);
      const p = S[c.seg], t = p.lane ? S[c.next] : p, kind = (!p.lane || p.len - c.s < 32) && !t.lane ? t.kind : "";
      c.flags = (c.a < -1.1 || c.v < 0.3 ? FLAG.brake : 0) | (c.stall > 0 || c.lost ? FLAG.hazard : kind === "l" ? FLAG.left : kind === "r" ? FLAG.right : 0) | (c.horn > 0 ? FLAG.horn : 0);
    }
  }
  /* Angefahren: rutscht frei, bleibt mit Warnblinker stehen, fährt dann weiter */
  function slide(T, c, dt) {
    const v = hypot(c.vx, c.vz), k = v > 0 ? max(0, v - 7.5 * dt) / v : 0, K = kindOf(c);
    c.vx *= k;
    c.vz *= k;
    c.vh *= exp(-dt * 2.6);
    // Was längs der Spur rutscht, ist einfach ein Stück Weg; nur der Rest bleibt Versatz
    const ux = sin(c.path), uz = cos(c.path), f = max(0, c.vx * ux + c.vz * uz) * dt;
    c.s += f;
    c.ox0 += c.vx * dt - f * ux;
    c.oz0 += c.vz * dt - f * uz;
    c.oh0 = wrap(c.oh0 + c.vh * dt);
    for (const d of [-K.base, K.base])
      T.city.contact(c.x + sin(c.heading) * d, c.z + cos(c.heading) * d, K.w / 2, (nx, nz, push) => {
        c.ox0 += nx * push;
        c.oz0 += nz * push;
        const vn = c.vx * nx + c.vz * nz;
        if (vn < 0) (c.vx -= nx * vn * 1.2), (c.vz -= nz * vn * 1.2);
      });
    if (v > 0.3) return;
    c.loose = 0;
    c.vx = c.vz = c.vh = 0;
    c.stall -= dt;
    // Zu weit weg oder verkehrt herum: bleibt stehen, bis niemand mehr hinsieht
    if (hypot(c.ox0, c.oz0) > 6.5 || abs(c.oh0) > 1.5) (c.lost += dt), (c.stall = max(c.stall, 0.1));
  }

  /* Berührung: Auto des Fahrers (drei Kreise) gegen den Kasten des Verkehrsautos.
     both = auch das Verkehrsauto reagiert; online sagt der Browser so nur das eigene Auto voraus. */
  function touch(p, c, both) {
    const K = kindOf(c), dx0 = c.x - p.x, dz0 = c.z - p.z;
    if (dx0 * dx0 + dz0 * dz0 > 36) return 0;
    const R = 0.9, fx = sin(c.heading), fz = cos(c.heading), hl = K.len / 2, hw = K.w / 2;
    let best = null;
    for (const i of [-1.3, 0, 1.3]) {
      const x = p.x + sin(p.heading) * i - c.x, z = p.z + cos(p.heading) * i - c.z, f = x * fx + z * fz, l = x * fz - z * fx, cf = clamp(f, -hl, hl), cl = clamp(l, -hw, hw);
      let nf = f - cf, nl = l - cl, deep;
      const d = hypot(nf, nl);
      if (d >= R) continue;
      if (d > 1e-4) (deep = R - d), (nf /= d), (nl /= d);
      else if (hl - abs(f) < hw - abs(l)) (deep = R + hl - abs(f)), (nf = sign(f) || 1), (nl = 0);
      else (deep = R + hw - abs(l)), (nl = sign(l) || 1), (nf = 0);
      if (!best || deep > best.deep) best = { deep, nx: nf * fx + nl * fz, nz: nf * fz - nl * fx, i, cf, cl };
    }
    if (!best) return 0;
    const { nx, nz, deep, i } = best, M = 1.35, m = K.mass, part = m / (M + m);
    p.x += nx * deep * part;
    p.z += nz * deep * part;
    if (both) {
      const bx = nx * deep * (1 - part), bz = nz * deep * (1 - part);
      for (const [a, b] of [["ox0", "oz0"], ["ox", "oz"], ["x", "z"]]) (c[a] -= bx), (c[b] -= bz);
    }
    const loose = c.loose || c.stall > 0, cvx = loose ? c.vx : fx * c.v, cvz = loose ? c.vz : fz * c.v, vn = (p.vx - cvx) * nx + (p.vz - cvz) * nz;
    if (vn >= 0) return 0;
    DMG.knock(p, -vn * clamp(0.45 + m * 0.2, 0.6, 1), sin(p.heading) * i - nx * R, cos(p.heading) * i - nz * R, nx, nz, 1);
    const J = (-vn * 1.12 * M * m) / (M + m);
    p.vx += (nx * J) / M;
    p.vz += (nz * J) / M;
    p.yaw = clamp(p.yaw + i * (cos(p.heading) * nx - sin(p.heading) * nz) * (J / M) * 0.16, -2.6, 2.6);
    if (!both) return -vn;
    if (-vn < 1.2 && !loose) c.v *= 0.9;
    else {
      c.vx = cvx - (nx * J) / m;
      c.vz = cvz - (nz * J) / m;
      // Hebel: je weiter außen am Kasten der Stoß sitzt, desto mehr dreht er das Auto
      const rx = best.cf * fx + best.cl * fz, rz = best.cf * fz - best.cl * fx;
      c.vh = clamp(c.vh - ((rz * nx - rx * nz) * J * 0.22) / m, -3, 3);
      c.v = 0;
      c.loose = 1;
      c.pass = null;
      c.ox0 = c.ox;
      c.oz0 = c.oz;
      c.oh0 = c.oh;
      c.lat = c.latTo = c.lx = c.lz = c.yaw = 0;
      c.stall = max(c.stall, clamp(1.2 - vn * 0.22, 1.4, 4.2));
      if (vn < -3) c.horn = 0.8;
    }
    return -vn;
  }

  const r2 = (v) => Math.round(v * 100) / 100;
  /* Für die Leitung: Kennung, Wegstück davor, jetzt, danach, Stelle, Tempo, Schalter und nur bei Bedarf der Versatz */
  const pack = (T) =>
    T.cars.map((c) => {
      const a = [c.id, c.prev, c.seg, c.next, r2(c.s), r2(c.v), c.flags];
      if (abs(c.ox) + abs(c.oz) + abs(c.oh) > 0.02) a.push(r2(c.ox), r2(c.oz), r2(c.oh));
      return a;
    });
  const unpack = ([id, prev, seg, next, s, v, flags, ox = 0, oz = 0, oh = 0]) => {
    const c = { id, prev, seg, next, then: -1, s, v, flags, ox, oz, oh, loose: 0, stall: 0, vx: 0, vz: 0 };
    return pose(c, c);
  };
  /* Nur fürs Bild: dt Sekunden weiterrollen */
  function roll(c, dt) {
    const S = build().segs;
    c.s += c.v * dt;
    if (c.s > S[c.seg].len && c.next >= 0) {
      c.s -= S[c.seg].len;
      c.prev = c.seg;
      c.seg = c.next;
      c.next = S[c.seg].lane ? -1 : S[c.seg].to;
    }
    return pose(c, c);
  }
  return { KINDS, PAINTS, FLAG, AMOUNT, create, place, step, touch, pack, unpack, roll, pose, kindOf, build, along, blocks, paintOf: (c) => PAINTS[c.id & 7] };
});
