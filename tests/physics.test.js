const test = require("node:test"), assert = require("node:assert");
const P = require("../public/shared/drift-physics.js");
const { KeyDriver, pad } = require("./driver.js");
const FLAT = pad();
function drive(start, secs, input, each) {
  const p = P.newCar(start);
  for (let i = 0, now = 0; i < secs * 60; i++) {
    now += 1000 / 60;
    P.stepCar(p, input(i / 60, p), 1 / 60, FLAT, now);
    each && each(p, i / 60);
  }
  return p;
}
const at = (k) => ({ vz: k / 3.6, wheel: k / 3.6, gear: 3 });

test("Beschleunigung und Spitze liegen im Rahmen", () => {
  let t100 = 0;
  const p = drive({}, 30, () => ({ throttle: 1 }), (q, t) => !t100 && q.speed > 27.8 && (t100 = t));
  assert(t100 > 2.8 && t100 < 5, "0-100 " + t100);
  assert(p.speed * 3.6 > 205 && p.speed * 3.6 < 250, "Spitze " + p.speed * 3.6);
  assert(Math.abs(p.x) < 0.5, "fährt geradeaus");
});
// Handbremse kurz ziehen, danach entscheidet die Lenkung. Liefert den Winkelverlauf.
function slide(kmh, secs, steer) {
  const o = [];
  drive(at(kmh), secs, (t, p) => ({ throttle: 1, axis: t < 0.5 ? -1 : steer(p, t), drift: t > 0.15 && t < 0.5 }), (p, t) => o.push([t, p.slip]));
  return o;
}
for (const kmh of [50, 70, 100])
  test(`Drift bei ${kmh} km/h: nur mit Gegenlenken haltbar`, () => {
    const d = new KeyDriver(), held = slide(kmh, 9, (p) => d.steer(p, 0.65)).filter(([t]) => t > 2);
    assert(Math.min(...held.map((e) => e[1])) > 0.3 && Math.max(...held.map((e) => e[1])) < 1.1, "mit Gegenlenken bleibt der Winkel");
    for (const [name, axis] of [["eine Taste halten", -1], ["nicht lenken", 0]])
      assert(Math.max(...slide(kmh, 7, () => axis).map((e) => Math.abs(e[1]))) > 1.4, name + " endet im Dreher");
  });
test("Zu viel Gegenlenken pendelt in den Drift zur anderen Seite", () => {
  const o = slide(90, 6, (p, t) => (t < 1.2 ? 0.2 : 1));
  assert(Math.max(...o.map((e) => e[1])) > 0.35 && Math.min(...o.map((e) => e[1])) < -0.35);
});
test("Ohne Handbremse und mit wenig Gas bleibt das Heck stabil", () => {
  let max = 0;
  drive(at(110), 4, () => ({ throttle: 0.4, axis: 1 }), (p) => (max = Math.max(max, Math.abs(p.slip))));
  assert(max < 0.16, "Schlupf " + max);
});
test("Links und rechts sind gespiegelt", () => {
  const a = drive(at(80), 5, (t) => ({ throttle: 1, axis: Math.sin(t * 2), drift: t > 1 && t < 1.3 }));
  const b = drive(at(80), 5, (t) => ({ throttle: 1, axis: -Math.sin(t * 2), drift: t > 1 && t < 1.3 }));
  assert(Math.abs(a.x + b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6);
});
test("Wilde Eingaben bleiben endlich und auf der Strecke", () => {
  for (const id of Object.keys(P.TRACKS)) {
    const t = P.makeTrack(id), p = P.spawn(t, 0);
    let seed = 7, now = 0, c = {};
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60 * 120; i++) {
      now += 1000 / 60;
      if (i % 20 === 0) c = { axis: rnd() * 2 - 1, throttle: rnd() * 1.6 - 0.6, drift: rnd() > 0.7, tilt: rnd() > 0.8 ? 1 : 0 };
      P.stepCar(p, c, 1 / 60, t, now);
      if (t.lot) {
        assert(Number.isFinite(p.x + p.yaw + p.wheel) && Math.abs(p.x) < t.lot.w && Math.abs(p.z) < t.lot.l, id + " bei " + i);
        continue;
      }
      const n = P.nearest(t, p.x, p.z);
      assert(Number.isFinite(p.x + p.yaw + p.wheel) && Math.abs(n.side) < t.width / 2 + t.verge + 0.6, id + " bei " + i);
    }
  }
});
test("Strecken: keine Überschneidung, Kurven fahrbar", () => {
  for (const id of Object.keys(P.TRACKS)) {
    const t = P.makeTrack(id);
    if (t.lot) {
      for (const q of t.pts) {
        assert(Math.abs(q.x) < t.lot.w - 6 && Math.abs(q.z) < t.lot.l - 6, "Bot-Runde bleibt auf dem Platz");
        for (const e of t.lot.islands) assert(P.boxDist(e, q.x, q.z) > 8, `Abstand zu den Inseln bei ${q.x.toFixed()}, ${q.z.toFixed()}: ${P.boxDist(e, q.x, q.z).toFixed(1)}`);
        for (const [x, z, r] of t.lot.rounds) assert(Math.hypot(q.x - x, q.z - z) - r > 3.5, "Abstand zu den Kreiseln");
      }
      continue;
    }
    assert(1 / Math.max(...t.pts.map((q) => Math.abs(q.k))) > t.width / 2 + t.verge + 6, id);
  }
});
test("Burnout: Gas und Bremse zugleich halten das Auto, das Heck dreht durch", () => {
  const still = drive({}, 3, () => ({ throttle: 1, tilt: -1 }));
  assert(still.speed < 0.6 && still.wheel > 14 && still.rpm > 7000, `Tempo ${still.speed}, Rad ${still.wheel}`);
  assert(Math.abs(still.yaw) < 0.05, "ohne Lenkung bleibt es gerade");
  const left = drive({}, 3, () => ({ throttle: 1, tilt: -1, axis: -1 })), right = drive({}, 3, () => ({ throttle: 1, tilt: -1, axis: 1 }));
  assert(left.yaw > 1 && Math.abs(left.yaw + right.yaw) < 1e-6, "mit Lenkung schwenkt das Heck herum");
  assert(drive({}, 5, (t) => (t < 2 ? { throttle: 1, tilt: -1 } : { throttle: 1 })).speed > 15, "danach fährt es normal los");
});
test("Donut: geht ohne Ruck und ohne Gegendrehung aus der Fahrt hervor", () => {
  for (const car of P.CAR_IDS || Object.keys(P.CARS))
    for (const axis of [-1, 1]) {
      let last = null, jerk = 0, wrong = 0;
      const p = drive({ ...at(50), car }, 5, () => ({ throttle: 1, tilt: -1, axis }), (q) => {
        if (last !== null) jerk = Math.max(jerk, Math.abs(q.yaw - last) * 60);
        last = q.yaw;
        wrong = Math.max(wrong, q.yaw * axis);
      });
      assert(p.yaw * -axis > 1.5, car + " dreht: " + p.yaw);
      assert(wrong < 0.1, car + " dreht erst falsch herum: " + wrong);
      assert(jerk < 6, car + " ruckt: " + jerk);
    }
});
test("Handbremse würgt den Motor nicht ab", () => {
  let min = 1e9;
  drive({ ...at(80), rpm: 5000 }, 1.6, (t) => ({ throttle: 1, axis: t < 0.8 ? -1 : 0.5, drift: t > 0.4 && t < 1.1 }), (p, t) => t > 0.5 && t < 1.1 && (min = Math.min(min, p.rpm)));
  assert(min > 4000, "Drehzahl fällt auf " + min);
  const idle = drive({ ...at(80), rpm: 5000 }, 0.5, () => ({ throttle: 0, drift: true }));
  assert(idle.rpm > 2500, "auch ohne Gas nicht schlagartig " + idle.rpm);
});
test("Kreisel und Reifenstapel sind fest", () => {
  const t = P.makeTrack("yard");
  for (const [x, z, r] of t.lot.rounds) {
    const p = P.newCar({ x: x - r - 12, z, heading: Math.PI / 2, vx: 18, wheel: 18, gear: 2 });
    let near = 99, hit = 0;
    for (let i = 0; i < 120; i++) {
      P.stepCar(p, { throttle: 1 }, 1 / 60, t, i * 16.7);
      near = Math.min(near, Math.hypot(p.x - x, p.z - z));
      hit = Math.max(hit, p.hit);
    }
    assert(hit > 3 && near > r + 0.8, `${x},${z}: ${near}`);
  }
});
test("Autodaten: Räder rund gelagert, Lenkrad vorhanden", () => {
  for (const id of Object.keys(P.CARS)) {
    const I = require(`../public/models/${id}.json`);
    for (const k of ["f", "r"]) assert(Number.isFinite(I.wheels[k].camber) && I.wheels[k].y >= I.wheels[k].r * 0.98, id);
    assert(I.steer.length === 3 && I.pivots.steer, id);
  }
});
