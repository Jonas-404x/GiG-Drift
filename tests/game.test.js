"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const G = require("../public/shared/drift-game.js"), { KeyDriver, P, DT } = require("./driver.js");

/* Fährt eine Session und zählt mit. human(p, g) liefert die Eingaben des Menschen "a". */
function session(drift, secs, human) {
  const g = G.init(human ? ["a"] : [], 0, { settings: { drift } }), r = { connected: new Set(human ? ["a"] : []), controls: {} }, o = {};
  let now = 0;
  for (let i = 0; i < secs * 60; i++) {
    now += 1000 / 60;
    if (human) r.controls.a = human(g.players.a, g, i / 60);
    G.tick(g, DT, now, r);
    for (const [id, p] of Object.entries(g.players)) {
      const s = (o[id] ??= { drift: 0, walls: 0, spins: 0, spun: false, last: -99 });
      if (Math.abs(p.slip) > 0.2 && p.speed > 7) s.drift += DT;
      if (p.hit > 3 && i - s.last > 30) (s.walls++, (s.last = i));
      const spun = Math.abs(p.slip) > 1.4 && p.speed > 4;
      if (spun && !s.spun) s.spins++;
      s.spun = spun;
    }
  }
  return { g, o };
}
// In der Stadt fahren keine Bots, sondern Verkehr (traffic.test.js)
for (const track of Object.keys(P.TRACKS).filter((t) => !P.TRACKS[t].lot?.city))
  test("Bots driften sauber über die Strecke: " + track, (t) => {
    const secs = 90;
    for (const level of [0, 1, 2]) {
      const { g, o } = session({ track, bots: 7, level }, secs), l = Object.values(o), sum = (k) => l.reduce((a, e) => a + e[k], 0);
      const resets = Object.values(g.players).reduce((a, p) => a + p.resets, 0), share = sum("drift") / (secs * 7);
      t.diagnostic(JSON.stringify({ level, drift: +share.toFixed(2), walls: sum("walls"), spins: sum("spins"), resets }));
      assert.ok(resets <= 2, "kaum festgefahren");
      assert.ok(sum("walls") <= 14, "höchstens zwei Wandkontakte je Bot");
      if (level) assert.ok(share > 0.22, "Bots driften wirklich");
    }
  });
for (const track of Object.keys(P.TRACKS))
  test("Mensch an der Tastatur kann driften: " + track, (t) => {
    // Entscheidet wie ein Bot, sieht alles 150 ms zu spät und kennt nur Taste an oder aus. Drei Linien, es zählt der Schnitt
    const sum = { drift: 0, score: 0, spins: 0, walls: 0 }, LINES = [1, 3, 5];
    for (const line of LINES) {
    const keys = new KeyDriver(), queue = [];
    const { g, o } = session({ track, bots: 0, traffic: 0 }, 90, (p, g) => {
      const c = G.botControls(g, "bot:" + line, p);
      queue.push({ key: c.axis > 0.22 ? 1 : c.axis < -0.22 ? -1 : 0, gas: c.throttle > 0.5 ? 1 : c.throttle < -0.5 ? -1 : 0, hand: c.drift });
      const q = queue.length > 9 ? queue.shift() : queue[0];
      return { axis: keys.raw(q.key), throttle: q.gas, drift: q.hand, tilt: 0, seq: 0 };
    });
    for (const k in sum) sum[k] += (k === "score" ? G.score(g, "a") : o.a[k]) / LINES.length;
    }
    t.diagnostic(JSON.stringify(sum));
    assert.ok(sum.drift > 15 && sum.score > 4000, "Drifts gelingen und geben Punkte");
    assert.ok(sum.spins <= 3 && sum.walls <= 8, "und bleiben beherrschbar");
  });
test("Einsteigen und Aussteigen mitten in der Session", () => {
  const { g } = session({ track: "yard", bots: 7 }, 5, () => ({ throttle: 1, axis: 0 }));
  assert.equal(Object.keys(g.players).length, 8);
  assert.equal(G.join(g, "b", 5000), true);
  assert.equal(Object.keys(g.players).length, 8, "ein Bot macht Platz");
  assert.equal(new Set(Object.values(g.players).map((p) => p.slot)).size, 8);
  G.leave(g, "a");
  assert.ok(!G.view(g).players.a && G.view(g).players.b);
  const full = G.init(["1", "2", "3", "4", "5", "6", "7", "8"], 0);
  assert.equal(G.join(full, "9", 0), false);
});
test("Zurücksetzen nur alle 1,5 s", () => {
  const { g } = session({ track: "wangan" }, 2, () => ({ throttle: 1, axis: 0 }));
  assert.equal(G.input(g, "a", { action: "reset" }, 9000), true);
  assert.equal(G.input(g, "a", { action: "reset" }, 9500), false);
  assert.equal(G.input(g, "a", { action: "quatsch" }, 99999), false);
});
test("Ungültige Einstellungen werden begrenzt", () => {
  const g = G.init(["a", "b"], 0, { settings: { drift: { track: "x", bots: 99, level: -4 } } });
  assert.equal(g.track.id, "wangan");
  assert.equal(g.level, 0);
  assert.equal(Object.keys(g.players).length, 8);
});

test("Bots rammen einen langsamen oder stehenden Menschen nicht", () => {
  const hit = P.collide;
  for (const track of ["wangan", "touge"])
    for (const park of [false, true]) {
      const g = G.init(["a"], 0, { settings: { drift: { track, bots: 6, level: 1 } } }), a = g.players.a, r = { connected: new Set(["a"]), controls: {} };
      let hard = 0;
      P.collide = (x, y) => {
        const v = hit(x, y);
        // Der Start im Pulk zählt nicht
        if (v > 8 && (x === a || y === a) && now > 12000) hard++;
        return v;
      };
      let now = 0;
      try {
        for (let i = 0; i < 60 * 60; i++) {
          now += 1000 / 60;
          const c = G.botControls({ ...g, players: {} }, "bot:2", a);
          if (park && i > 240) c.throttle = a.speed > 1 ? -1 : 0;
          else if (a.speed > 11) c.throttle = Math.min(c.throttle, 0);
          r.controls.a = { ...c, seq: 0 };
          G.tick(g, DT, now, r);
        }
      } finally {
        P.collide = hit;
      }
      assert.ok(hard <= 1, `${track} ${park ? "geparkt" : "langsam"}: ${hard} harte Stöße`);
    }
});
test("Tandem: dicht nebeneinander driften zählt mehr, allein oder entgegen nicht", () => {
  const G = require("../public/shared/drift-game.js");
  const run = (gap, flip) => {
    const g = G.init(["a", "b"], 0, { settings: { drift: { track: "yard", bots: 0, damage: false } }, looks: {} }), r = { connected: new Set(["a", "b"]), controls: {} }, c = { axis: 0.2, throttle: 1, drift: false, tilt: 0 };
    r.controls = { a: c, b: c };
    const put = (id, x, s) => Object.assign(g.players[id], { x, z: -20 * s, heading: 0.6 + (s < 0 ? Math.PI : 0), vx: 0, vz: 16 * s, wheel: 18, speed: 16, slip: 0.6 });
    put("a", 0, 1);
    put("b", gap, flip ? -1 : 1);
    let duo = 1;
    for (let i = 1; i < 25; i++) G.tick(g, 1 / 60, 5000 + i * 16, r), (duo = Math.max(duo, g.players.a.duo));
    return [duo, g.players.a.chain];
  };
  const near = run(4), far = run(40), against = run(4, true);
  assert.equal(near[0], 3);
  assert.equal(far[0], 1);
  assert.equal(against[0], 1);
  assert.ok(near[1] > far[1] * 2, near[1] + " " + far[1]);
});
