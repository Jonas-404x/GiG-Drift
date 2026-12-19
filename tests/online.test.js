"use strict";
/* Online-Fahrgefühl: echte OnlineSession gegen echten Server, mit künstlicher Leitung (80 ms je Richtung, ±15 ms Schwankung).
   Geprüft wird, wie stark der Server das vorausberechnete eigene Auto korrigieren muss. */
const test = require("node:test"), assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const { createServer } = require("../server.js");
const G = require("../public/shared/drift-game.js"), P = require("../public/shared/drift-physics.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("Vorhersage bleibt bei 160 ms Ping nah am Server", { timeout: 60000 }, async (t) => {
  globalThis.window = { GiGDriftGame: G, GiGDriftPhysics: P, GiGDriftTune: require("../public/shared/drift-tune.js"), GiGDriftParked: require("../public/shared/drift-parked.js") };
  const { OnlineSession } = await import("../public/js/session.js");
  const srv = createServer();
  await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
  t.after(() => srv.close());
  const real = io("http://127.0.0.1:" + srv.server.address().port, { transports: ["websocket"] });
  t.after(() => real.close());
  await new Promise((r) => real.on("connect", r));
  // Reihenfolge bleibt wie bei TCP erhalten
  const pipe = () => {
    let at = 0;
    return (fn) => {
      at = Math.max(at + 0.01, performance.now() + 80 + (Math.random() - 0.5) * 30);
      setTimeout(fn, at - performance.now());
    };
  };
  const up = pipe(), down = pipe(), subs = {};
  let room = null;
  real.on("state", (s) => down(() => subs.state?.(s)));
  real.on("room", (r) => (room = r));
  const net = { id: real.id, serverNow: () => Date.now(), rtt: () => 160, socket: { on: (e, f) => (subs[e] = f), off: () => {}, emit: (e, d) => up(() => real.emit(e, d)) } };
  real.emit("create", { name: "A", settings: { track: "touge", bots: 0, level: 1 } });
  while (!room) await wait(10);
  real.emit("start");
  while (!room.round) await wait(10);
  const S = new OnlineSession(net, room), err = [], jump = [];
  const shift = S.shift.bind(S);
  S.shift = (id, v, e) => {
    if (S.now() > S.startsAt + 1500) err.push(Math.hypot(v.x - e.x, v.z - e.z));
    shift(id, v, e);
  };
  let way = 0, last = performance.now(), prev = null, me;
  while (S.now() < S.startsAt + 16000) {
    await wait(8);
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    me = S.cars.get(net.id);
    const c = me && S.now() > S.startsAt ? G.botControls({ track: S.track, level: 2 }, "bot:1", Object.assign(me, { reverseFor: 0 })) : { axis: 0, throttle: 0, drift: false, tilt: 0 };
    S.update(dt, { [net.id]: c });
    me = S.cars.get(net.id);
    if (prev && S.now() > S.startsAt + 1500) jump.push(Math.abs(Math.hypot(me.x - prev.x, me.z - prev.z) - me.speed * dt));
    if (me) way += me.speed * dt;
    prev = me && { x: me.x, z: me.z };
  }
  const q = (a, f) => a.sort((x, y) => x - y)[Math.floor(a.length * f)];
  const out = { korrektur50: q(err, 0.5), korrektur95: q(err, 0.95), ruckler95: q(jump, 0.95), ruckler99: q(jump, 0.99), strecke: way };
  t.diagnostic(JSON.stringify(out));
  assert.ok(out.strecke > 200, "Auto fährt auf dem Server");
  assert.ok(out.korrektur50 < 0.25, "typische Korrektur unter 25 cm");
  assert.ok(out.korrektur95 < 0.9, "auch schlimme Korrekturen unter 90 cm");
  assert.ok(out.ruckler95 < 0.08, "sichtbare Bewegung läuft gleichmäßig");
});

test("Splitscreen online: beide eigenen Autos werden vorausberechnet", { timeout: 40000 }, async (t) => {
  globalThis.window = { GiGDriftGame: G, GiGDriftPhysics: P, GiGDriftTune: require("../public/shared/drift-tune.js"), GiGDriftTraffic: require("../public/shared/drift-traffic.js"), GiGDriftParked: require("../public/shared/drift-parked.js") };
  const { OnlineSession } = await import("../public/js/session.js");
  const srv = createServer();
  await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
  t.after(() => srv.close());
  const real = io("http://127.0.0.1:" + srv.server.address().port, { transports: ["websocket"] });
  t.after(() => real.close());
  await new Promise((r) => real.on("connect", r));
  let room = null;
  real.on("room", (r) => (room = r));
  const later = (fn) => setTimeout(fn, 50), subs = {};
  real.on("state", (s) => later(() => subs.state?.(s)));
  const net = { id: real.id, serverNow: () => Date.now(), rtt: () => 100, socket: { on: (e, f) => (subs[e] = f), off: () => {}, emit: (e, d) => later(() => real.emit(e, d)) } };
  real.emit("create", { name: "A", mates: [{ look: { car: "rx7" } }], settings: { track: "wangan", bots: 0 } });
  while (!room) await wait(10);
  real.emit("start");
  while (!room.round) await wait(10);
  const S = new OnlineSession(net, room), two = net.id + "#2", err = { [net.id]: [], [two]: [] };
  assert.deepEqual(S.humans, [net.id, two]);
  const shift = S.shift.bind(S);
  S.shift = (id, v, e) => {
    if (S.now() > S.startsAt + 1500) err[id]?.push(Math.hypot(v.x - e.x, v.z - e.z));
    shift(id, v, e);
  };
  let last = performance.now();
  while (S.now() < S.startsAt + 7000) {
    await wait(8);
    const now = performance.now(), dt = (now - last) / 1000, on = S.now() > S.startsAt;
    last = now;
    const c = {};
    for (const id of S.humans) {
      const me = S.cars.get(id);
      c[id] = me && on ? G.botControls({ track: S.track, level: id === two ? 0 : 2, players: {} }, "bot:" + (id === two ? 3 : 1), Object.assign(me, { reverseFor: 0 })) : {};
    }
    S.update(dt, c);
  }
  for (const id of S.humans) {
    const e = err[id].sort((a, b) => a - b);
    t.diagnostic(`${id === two ? "Gast" : "Erster"}: Mitte ${e[e.length >> 1].toFixed(3)} m, v ${S.cars.get(id).speed.toFixed(1)}`);
    assert.ok(S.cars.get(id).speed > 8, "fährt");
    assert.ok(e[e.length >> 1] < 0.25, "typische Korrektur unter 25 cm");
  }
});
