const test = require("node:test"), assert = require("node:assert/strict");
const G = require("../public/shared/drift-game.js"), P = require("../public/shared/drift-physics.js"), D = require("../public/shared/drift-damage.js");
const start = (damage, track = "yard") => G.init(["a"], 0, { seed: 5, settings: { drift: { track, bots: 0, traffic: 0, damage } }, looks: { a: { car: "s15" } } });
const idle = { connected: new Set(["a"]), controls: { a: { axis: 0, throttle: 0, drift: false, tilt: 0, seq: 1 } } };
/* Auf dem Platz geradewegs in den Außenrand, dir = Blickrichtung des Autos gegenüber der Fahrt */
function crash(g, v, dir = 0) {
  const p = g.players.a, w = g.track.lot.w;
  Object.assign(p, { x: w - 2.8, z: 0, heading: Math.PI / 2 + dir, vx: v, vz: 0, yaw: 0, steer: 0 });
  for (let i = 1; i < 60; i++) G.tick(g, 1 / 60, 5000 + i * 16, idle);
  return p.dents;
}
test("Schäden: vorn, hinten und seitlich an der richtigen Stelle, je schneller desto tiefer", () => {
  const front = crash(start(), 14)[0], rear = crash(start(), 14, Math.PI)[0], soft = crash(start(), 6)[0];
  assert.ok(front[1] > 150 && Math.abs(front[2]) > 160, "vorn: " + front);
  assert.ok(rear[1] < -150 && Math.abs(rear[2]) < 20, "hinten: " + rear);
  assert.ok(front[3] > soft[3] + 80, front[3] + " " + soft[3]);
  // Das Auto schaut nach -z, die Wand steht bei +x: das ist rechts vom Fahrer aus gesehen negativ
  const side = crash(start(), 12, Math.PI / 2)[0];
  assert.ok(Math.abs(side[0]) > 70 && Math.abs(Math.abs(side[2]) - 90) < 15, "Seite: " + side);
});
test("Schäden: sanftes Anlehnen bleibt ohne Folgen, aus heißt aus, Liste bleibt kurz", () => {
  assert.equal(crash(start(), 1.5).length, 0);
  assert.equal(crash(start(false), 20).length, 0);
  let l = [];
  for (let i = 0; i < 400; i++) l = D.add(l, { v: 3 + (i % 20), x: Math.sin(i * 2.4) * 0.9, z: Math.cos(i * 1.7) * 2.2, a: i, thin: i % 2 });
  assert.equal(l.length, D.MAX);
  assert.ok(l.every((e) => e.every(Number.isInteger) && e[3] <= 420));
  assert.equal(D.wreck([]), 0);
  assert.ok(D.wreck(l) <= 1);
});
test("Schäden: reparieren macht heil, zurücksetzen nicht; der Server schickt sie nur bei Bedarf", () => {
  const g = start();
  crash(g, 15);
  assert.ok(G.view(g).players.a.dents.length);
  assert.equal(G.input(g, "a", { action: "reset" }, 99999), true);
  assert.ok(g.players.a.dents.length);
  let sent = 0;
  for (let i = 0; i < 200; i++) if (G.view(g).players.a.dents) sent++;
  assert.ok(sent > 8 && sent < 30, sent + " von 200");
  assert.equal(G.input(g, "a", { action: "repair" }, 99999), true);
  assert.deepEqual(G.view(g).players.a.dents, []);
});
test("Schäden: Schäden ändern nichts am Fahren", () => {
  const run = (damage) => {
    const g = start(damage);
    crash(g, 15);
    for (let i = 0; i < 200; i++) G.tick(g, 1 / 60, 9000 + i * 16, { ...idle, controls: { a: { axis: 0.3, throttle: 1, drift: false, tilt: 0, seq: 1 } } });
    return [g.players.a.x, g.players.a.z, g.players.a.heading];
  };
  assert.deepEqual(run(true), run(false));
});
