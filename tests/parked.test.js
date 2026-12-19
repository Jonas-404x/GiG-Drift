"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const G = require("../public/shared/drift-game.js"), P = require("../public/shared/drift-physics.js"), PK = require("../public/shared/drift-parked.js"), TR = require("../public/shared/drift-traffic.js");
const track = G.trackOf("city"), city = track.lot.city;

test("Parkende Autos: gleiche Zahl, gleiche Plätze; andere Runde, andere Autos", () => {
  const a = PK.pick(city, 4711), b = PK.pick(city, 4711), c = PK.pick(city, 4712), key = (l) => l.map((p) => p.slot + p.tuner + p.paint + p.id).join();
  assert.equal(key(a), key(b));
  assert.notEqual(key(a), key(c));
  assert.ok(a.length > 90 && a.length < 200, "Anzahl " + a.length);
  const slots = new Map(city.parkingSlots.map((s) => [s.id, s]));
  assert.equal(new Set(a.map((p) => p.slot)).size, a.length, "kein Platz doppelt");
  for (const lot of ["meet", "bay", "market", "wharf", "tune"]) assert.ok(new Set(a.filter((p) => p.lot === lot).map((p) => p.tuner || TR.kindOf(p).id)).size > 2, lot + " ist gemischt");
  for (const p of a) {
    const s = slots.get(p.slot);
    assert.ok(s.parkedSuggested);
    assert.ok(Math.hypot(p.x - s.position[0], p.z - s.position[2]) < 0.4);
    // Ragt nicht über den Platz hinaus: Fahrgassen bleiben frei
    for (const f of [-p.len / 2, p.len / 2])
      for (const l of [-p.w / 2, p.w / 2]) {
        const x = p.x + Math.sin(p.heading) * f + Math.cos(p.heading) * l - s.position[0], z = p.z + Math.cos(p.heading) * f - Math.sin(p.heading) * l - s.position[2];
        assert.ok(Math.abs(x * Math.sin(s.heading) + z * Math.cos(s.heading)) <= s.length / 2 + 0.06 && Math.abs(x * Math.cos(s.heading) - z * Math.sin(s.heading)) <= s.width / 2, p.slot);
      }
  }
});

test("Server und Browser rechnen mit denselben Hindernissen, die Karte bleibt unberührt", () => {
  const before = city.contact, g = G.init(["a"], 123456, { settings: { drift: { track: "city", traffic: 0 } }, looks: {} }), there = PK.over(G.trackOf("city"), G.meta(g).parked);
  assert.equal(city.contact, before);
  assert.equal(track.parked, undefined);
  assert.deepEqual(there.parked.map((p) => p.slot), g.track.parked.map((p) => p.slot));
  const hits = (t, x, z) => { let n = 0; t.lot.city.contact(x, z, 0.5, () => n++); return n; };
  const taken = new Set(g.track.parked.map((p) => p.slot));
  for (const p of g.track.parked) assert.ok(hits(g.track, p.x, p.z) && hits(there, p.x, p.z), p.slot);
  for (const s of city.parkingSlots) if (!taken.has(s.id)) assert.equal(hits(g.track, s.position[0], s.position[2]), hits(track, s.position[0], s.position[2]), "unsichtbares Hindernis auf " + s.id);
  assert.equal(G.init(["a"], 1, { settings: { drift: { track: "touge" } }, looks: {} }).track, G.trackOf("touge"));
});

test("Gegen ein parkendes Auto fahren: man bleibt davor stehen", () => {
  const g = G.init(["a"], 0, { seed: 99, settings: { drift: { track: "city", traffic: 0 } }, looks: {} });
  let tried = 0;
  for (const q of g.track.parked.slice(0, 40)) {
    const s = city.parkingSlots.find((e) => e.id === q.slot), d = 6.2, car = P.newCar({ x: s.position[0] - Math.sin(s.heading) * d, z: s.position[2] - Math.cos(s.heading) * d, heading: s.heading });
    let free = true;
    for (const o of [-1.3, 0, 1.3]) g.track.lot.city.contact(car.x + Math.sin(car.heading) * o, car.z + Math.cos(car.heading) * o, 0.95, () => (free = false));
    if (!free) continue;
    tried++;
    let hit = 0;
    for (let i = 0; i < 180; i++) P.stepCar(car, { axis: 0, throttle: 0.5, drift: false, tilt: 0 }, 1 / 60, g.track, i * 16.7), (hit = Math.max(hit, car.hit));
    const dx = car.x - q.x, dz = car.z - q.z;
    assert.ok(hit > 0.5, "Stoß an " + q.slot);
    assert.ok(Math.hypot(dx, dz) > 1.5, "nicht hindurch: " + q.slot);
    assert.ok(Number.isFinite(car.x + car.z + car.vx));
  }
  assert.ok(tried > 15, "geprüft: " + tried);
});

test("Werkstatt: nur wer ganz in der Zone steht, bekommt das Angebot", async () => {
  const { parked } = await import("../public/js/zone.js"), z = city.garage.zone, at = (o) => ({ x: z.center[0], z: z.center[1], heading: z.heading, speed: 0, ...o });
  assert.equal(parked(city.garage, at({})), true);
  assert.equal(parked(city.garage, at({ heading: z.heading + Math.PI })), true, "auch rückwärts");
  assert.equal(parked(city.garage, at({ speed: 2 })), false);
  assert.equal(parked(city.garage, at({ x: z.center[0] + 2 })), false);
  assert.equal(parked(city.garage, at({ z: z.center[1] + 2 })), false);
  // Einfahrt und Arbeitszone sind frei von parkenden Autos, egal bei welcher Zahl
  for (let seed = 0; seed < 60; seed++) for (const p of PK.pick(city, seed)) assert.ok(Math.abs(p.z - 198) > 6 || Math.abs(p.x - 210) > 22, p.slot);
});

test("Pier 7: die Driftfläche in der Mitte bleibt frei", () => {
  const lot = city.lots.find((l) => l.id === "drift"), along = lot.shop?.tx === 0 ? 0 : 1, depth = along ? lot.d : lot.w;
  for (let seed = 0; seed < 60; seed++)
    for (const p of PK.pick(city, seed)) if (p.lot === "drift") assert.ok(Math.abs(along ? p.z - lot.z : p.x - lot.x) > depth - 16 - p.len / 2, p.slot);
});
