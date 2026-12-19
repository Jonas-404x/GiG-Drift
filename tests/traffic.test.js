const test = require("node:test"), assert = require("node:assert/strict");
const P = require("../public/shared/drift-physics.js"), TR = require("../public/shared/drift-traffic.js"), G = require("../public/shared/drift-game.js");
const city = P.makeTrack("city").lot.city, net = TR.build();
const lane = (id) => net.segs.find((s) => s.id === id);
/* Stehendes Auto eines Fahrers auf einer Spur */
const at = (id, s) => {
  const c = TR.pose({ id: 64, prev: -1, seg: lane(id).i, next: lane(id).out[0], then: -1, s, ox: 0, oz: 0, oh: 0 });
  return { x: c.x, z: c.z, heading: c.heading, vx: 0, vz: 0, slip: 0, yaw: 0 };
};
/* Ein einzelnes Auto, niemand kommt dazu */
const alone = (id, s, v) => {
  const T = TR.create(city, 1, 3), c = TR.place(T, lane(id).i, s, 0);
  c.v = v;
  T.filled = true;
  return { T, c, step: (people) => ((T.n = (T.n % 29) + 1), TR.step(T, 1 / 60, people)) };
};
const discs = (c) => {
  const K = TR.kindOf(c), f = [Math.sin(c.heading), Math.cos(c.heading)];
  return [-1, 0, 1].map((i) => [c.x + f[0] * i * (K.len / 2 - K.w / 2), c.z + f[1] * i * (K.len / 2 - K.w / 2), K.w / 2]);
};
const overlap = (a, b) => discs(a).some((p) => discs(b).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < p[2] + q[2] - 0.25));

test("Netz passt zur Karte und hängt lückenlos zusammen", () => {
  assert.equal(net.version, city.version);
  for (const t of net.segs) {
    if (t.lane) {
      assert(t.out.length, t.id);
      continue;
    }
    const a = net.segs[t.from], b = net.segs[t.to], n = a.x.length - 1, m = t.x.length - 1;
    assert(Math.hypot(a.x[n] - t.x[0], a.z[n] - t.z[0]) < 0.1 && Math.hypot(b.x[0] - t.x[m], b.z[0] - t.z[m]) < 0.1, "Verbindung " + t.i);
  }
});

for (const start of ["O-P+0", "M-L+0"])
  test("Zehn Minuten dichter Verkehr um " + start + ": keine Unfälle, es läuft", { concurrency: true }, () => {
    const T = TR.create(city, 3, 5), me = at(start, 40);
    // Der Fahrer steht über der Straße und hält niemanden auf
    const people = [{ ...me, x: me.x + Math.cos(me.heading) * 30, z: me.z - Math.sin(me.heading) * 30 }];
    let crash = 0, n = 0, still = 0, stuck = 0, off = 0, last = new Map(), turn = 0;
    const bad = new Map();
    for (let i = 0; i < 60 * 600; i++) {
      TR.step(T, 1 / 60, people);
      for (const c of T.cars) {
        if (last.has(c.id)) turn = Math.max(turn, Math.abs(P.wrap(c.heading - last.get(c.id))) * 60);
        last.set(c.id, c.heading);
      }
      if (i % 20) continue;
      for (const l of T.held.values()) for (const a of l) for (const b of l) assert(a === b || !TR.blocks(a, b.t) || !TR.blocks(b, a.t) , "zwei in derselben Kreuzung");
      T.cars.forEach((c, k) => {
        n++;
        if (c.wait > 12) still++;
        if (c.wait > 60) stuck++;
        if (city.field(c.x, c.z).d > -0.4) off++;
        for (let j = k + 1; j < T.cars.length; j++)
          if (Math.hypot(c.x - T.cars[j].x, c.z - T.cars[j].z) < 7 && overlap(c, T.cars[j])) {
            const key = [c.seg, T.cars[j].seg].map((e) => net.segs[e].id || "t" + net.segs[e].at).join("/");
            crash++;
            bad.set(key, (bad.get(key) || 0) + 1);
          }
      });
    }
    assert(T.cars.length > 20, "Autos: " + T.cars.length);
    assert.equal(off, 0, "neben der Straße");
    assert(crash / n < 0.001, `Überschneidungen ${crash} von ${n}: ${[...bad].sort((a, b) => b[1] - a[1]).slice(0, 8).join(" ")}`);
    // Warten wie an einer Ampel ist in Ordnung, festhängen nicht
    assert(still / n < 0.2 && stuck / n < 0.01, `zu viele stehen: ${((still / n) * 100).toFixed(1)} %, fest ${((stuck / n) * 100).toFixed(1)} %`);
    assert(turn < 2.4, "springt um die Kurve: " + turn.toFixed(1) + " rad/s");
  });

test("Verkehr hält hinter einem stehenden Fahrer, fährt dann vorbei und rammt ihn nie", () => {
  for (const [id, from, park, done] of [["O-P+0", 30, 95, 110], ["M-L+0", 30, 95, 110], ["R-H+0", 12, 58, 70]]) {
    const me = at(id, park), { c, step } = alone(id, from, 10), seg = c.seg;
    let near = 99;
    for (let i = 0; i < 60 * 25 && c.seg === seg && c.s < done + 5; i++) {
      step([me]);
      const q = { ...me };
      TR.touch(q, c, false);
      assert(q.x === me.x && q.z === me.z, id + " rammt bei " + c.s.toFixed(1));
      near = Math.min(near, Math.hypot(c.x - me.x, c.z - me.z));
    }
    assert(near > 1.7, id + " Abstand " + near);
    assert(c.seg !== seg || c.s > done, id + " kommt nicht vorbei: " + c.s.toFixed(1));
  }
});

test("Angefahrenes Auto rutscht, steht mit Warnblinker und findet zurück auf die Spur", () => {
  const { c, step } = alone("O-P+0", 60, 10), p = at("O-P+0", 60), l = [Math.cos(p.heading), -Math.sin(p.heading)];
  Object.assign(p, { x: p.x - l[0] * 1.7, z: p.z - l[1] * 1.7, vx: l[0] * 9, vz: l[1] * 9 });
  assert(TR.touch(p, c, true) > 5);
  assert(Math.hypot(p.vx, p.vz) < 7, "Fahrer verliert Tempo");
  let hazard = false, most = 0;
  for (let i = 0; i < 60 * 16; i++) {
    step([{ x: 9999, z: 9999, heading: 0, vx: 0, vz: 0 }]);
    hazard ||= !!(c.flags & TR.FLAG.hazard);
    most = Math.max(most, Math.hypot(c.ox, c.oz));
  }
  assert(hazard && most > 0.5, "Versatz " + most);
  assert(Math.hypot(c.ox, c.oz) < 0.4 && Math.abs(c.oh) < 0.12 && c.v > 4, JSON.stringify([c.ox, c.oz, c.oh, c.v]));
});

test("In der Stadt Verkehr statt Bots, anderswo umgekehrt; Aufwand und Paket bleiben klein", () => {
  const a = G.init(["x"], 0, { settings: { drift: { track: "city", bots: 5, traffic: 2 } } }), b = G.init(["x"], 0, { settings: { drift: { track: "wangan", bots: 3, traffic: 2 } } });
  assert.equal(Object.keys(a.players).length, 1);
  assert(a.traffic && !b.traffic);
  assert.equal(Object.keys(b.players).length, 4);
  const r = { connected: new Set(["x"]), controls: {} }, t = process.hrtime.bigint();
  for (let i = 1; i < 1200; i++) G.tick(a, 1 / 60, i * 16.7, r);
  const ms = Number(process.hrtime.bigint() - t) / 1e6 / 1200, bytes = JSON.stringify(G.view(a).traffic).length;
  assert(a.traffic.cars.length > 8);
  assert(ms < 2.5, "Takt " + ms.toFixed(2) + " ms");
  assert(bytes < 2500, "Paket " + bytes);
});
