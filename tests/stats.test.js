"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { mountAccounts } = require("../account-proxy");

test("Fahrstatistik: jedes Gerät zählt einmal, Gastfahrten kommen beim Anmelden dazu", async (t) => {
  const box = new Map();
  global.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) };
  t.after(() => delete global.localStorage);
  const { Stats, sum, later, levelOf, needFor, span, km } = await import("../public/js/stats.js");
  const S = new Stats(), drive = { speed: 20, slip: 0.5 };
  S.round();
  for (let i = 0; i < 100; i++) S.tick(0.1, drive, "s15", "city", i * 10);
  assert.equal(Math.round(S.mine.t), 10);
  assert.equal(Math.round(S.mine.d), 200);
  assert.equal(Math.round(S.mine.z), 10);
  assert.equal(S.mine.p, 990);
  S.use("konto", { andersger1: { t: 50, d: 10, cars: { m3: { t: 50, d: 10, z: 0 } } } });
  assert.equal(S.total().t, 50);
  S.adoptGuest();
  S.adoptGuest();
  assert.equal(Math.round(S.total().t), 60);
  assert.equal(Math.round(S.total().cars.s15.t), 10);
  // Der Server kennt den Stand dieses Geräts schon: nichts doppelt
  S.use("konto", { andersger1: { t: 50 }, [S.dev]: S.patch() });
  assert.equal(Math.round(S.total().t), 60);
  // Stehen bleiben sammelt höchstens eine Minute
  const before = S.mine.t;
  for (let i = 0; i < 200; i++) S.tick(1, { speed: 0, slip: 0 }, "s15", "city", 0);
  assert.ok(S.mine.t - before <= 61);
  assert.equal(later({ t: 5 }, { t: 3 }).t, 5);
  assert.equal(sum([{ t: 5, top: 9 }, { t: 3, top: 4 }]).top, 9);
  assert.equal(levelOf(0).level, 1);
  assert.equal(levelOf(needFor(7)).level, 7);
  assert.equal(levelOf(needFor(7) - 1).level, 6);
  assert.equal(span(3720), "1 Std 2 Min");
  assert.equal(km(1500), "1,5 km");
});

test("Uhrzeit: nachts Laternen an, mittags aus, um Mitternacht kein Sprung", async () => {
  const { lookAt, MOODS } = await import("../public/js/sky.js");
  for (const mood in MOODS) {
    assert.equal(lookAt(mood).plain, true);
    assert.equal(lookAt(mood, 23).lit, 1);
    assert.equal(lookAt(mood, 13).lit, 0);
    assert.ok(lookAt(mood, 13).sunI > lookAt(mood, 23).sunI * 2);
    assert.deepEqual(lookAt(mood, 0).top, lookAt(mood, 24).top);
    for (let h = 0; h <= 24; h += 0.25) {
      const L = lookAt(mood, h);
      assert.ok(Number.isFinite(L.sunI + L.lit + L.density + L.exposure), `${mood} ${h}`);
      assert.match(L.top, /^#[0-9a-f]{6}$/);
    }
  }
});

test("Kontodienst: schläft der Server, kommt 503 statt eines Absturzes", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = express();
  mountAccounts(app, { base: "https://example.test", fetcher: async () => { throw Error("schläft"); } });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  t.after(() => server.close());
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/account/drift`, { headers: { Authorization: "Bearer x" } });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).ok, false);
});

const box = (t) => {
  const m = new Map();
  global.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  t.after(() => delete global.localStorage);
  return m;
};
test("Zwei offene Tabs bringen dieselben Gastfahrten nur einmal ins Konto", async (t) => {
  box(t);
  const { Stats } = await import("../public/js/stats.js"), drive = { speed: 20, slip: 0 };
  const A = new Stats();
  for (let i = 0; i < 100; i++) A.tick(0.1, drive, "s15", "city", 0);
  A.save();
  const B = new Stats();
  assert.equal(Math.round(B.mine.t), 10);
  A.use("konto", {});
  A.adoptGuest();
  B.use("konto", {});
  B.adoptGuest();
  assert.equal(Math.round(A.total().t), 10);
  assert.equal(Math.round(B.total().t), 10);
  // Nach dem Abmelden beginnt eine neue Gastzählung, die wieder zählt
  B.use("", null);
  assert.equal(B.mine.t, 0);
  for (let i = 0; i < 50; i++) B.tick(0.1, drive, "m3", "city", 0);
  B.use("konto", {});
  B.adoptGuest();
  assert.equal(Math.round(B.total().t), 15);
});

test("Läuft beim Kontowechsel noch ein Upload, landet er nie im neuen Konto", async (t) => {
  const m = box(t);
  global.window = {};
  t.after(() => delete global.window);
  const { DriftAccount } = await import("../public/js/account.js");
  const a = Object.assign(Object.create(DriftAccount.prototype), { profile: { uid: "A" }, user: {}, state: "ok", fails: 0, pending: { looks: { s15: { paint: "#aaaaaa" } } }, dialog: { querySelector: () => null }, notify() {} });
  let done;
  const sent = [];
  a.request = (p, method, patch) => (sent.push(patch), new Promise((ok) => (done = ok)));
  const run = a.flush();
  a.profile = { uid: "B" };
  a.queue({ car: "m3", looks: {} }, 99);
  assert.deepEqual(JSON.parse(m.get("gig-drift-outbox:B")), { car: "m3", looks: {}, best: {} });
  done({});
  await run;
  assert.deepEqual(a.pending.looks, {}); // B wartet noch auf seinen eigenen Upload
  clearTimeout(a.timer);
  assert.equal(sent.length, 1);
});
