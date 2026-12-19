const test = require("node:test"), assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const { createServer } = require("../server.js");
const T = require("../public/shared/drift-tune.js"), G = require("../public/shared/drift-game.js");
const rpc = (s, e, d) => new Promise((ok, no) => s.timeout(3000).emit(e, d, (err, r) => (err ? no(err) : ok(r))));
const until = (s, e, f) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error("Zeit um: " + e)), 12000);
  const h = (v) => f(v) && (clearTimeout(t), s.off(e, h), ok(v));
  s.on(e, h);
});

test("Tuning: Grenzen, unbekannte Teile, fremde Autos", () => {
  const l = T.clean({ wheel: "__proto__", lift: -99, track: NaN, camF: 50, camR: null, wing: "wing_gt", front: "../x", finish: "carbon", glow: "#12345G", strobe: "all", plate: "jp", pNum: "12a3456", pArea: "x", pText: "<b>ab 1" }, "s15");
  assert.equal(l.wheel, "orig");
  assert.equal(l.lift, T.RANGE.lift[0]);
  assert.equal(l.track, 0);
  assert.equal(l.camF, T.RANGE.camF[1]);
  assert.equal(l.camR, null);
  assert.equal(l.wing, "wing_gt");
  assert.equal(l.front, "");
  assert.equal(l.glow, "");
  assert.equal(l.pNum, "1234");
  assert.equal(l.pArea, "品川");
  assert.equal(l.pText, "BAB 1");
  assert.equal(l.strobe, "head,bay,grill");
  assert.equal(T.clean({ strobe: "grill,head,quatsch" }, "s15").strobe, "head,grill");
  assert.equal(T.clean({ strobe: "" }, "s15", { strobe: "bay" }).strobe, "");
  assert.deepEqual([T.clean({ glowZ: "" }, "rx7").glowZ, T.clean({ glowP: "x", glowS: 99 }, "rx7").glowP, T.clean({ glowS: 99 }, "rx7").glowS], [T.BASE.glowZ, "still", 3]);
  // Teile gibt es vorerst nur für den S15, Felgen und Fahrwerk für alle
  const r = T.clean({ wing: "wing_gt", strobe: "all", plate: "jp", wheel: "ae86", lift: -2 }, "rx7");
  assert.deepEqual([r.wing, r.strobe, r.plate, r.wheel, r.lift], ["", "head", "orig", "ae86", -2]);
  // Leeres Aussehen (etwa aus GiG Games) ist der Serienzustand
  assert.deepEqual(T.clean({}, "s15"), T.BASE);
});

test("Lichtschalter: nur ganze Zahlen im Bereich", () => {
  const g = G.init(["a"], 0, { settings: { drift: { track: "yard", bots: 0 } }, looks: {} });
  for (const v of [-1, 128, 1.5, "3", null, undefined]) assert.notEqual(G.input(g, "a", { action: "lights", value: v }, 1), true);
  assert.equal(G.input(g, "a", { action: "lights", value: T.LIGHT.head | T.LIGHT.strobe }, 1), true);
  assert.equal(G.view(g).players.a.li, 17);
});

test("Online kommen Tuning und Licht bei den anderen an", async (t) => {
  const srv = createServer();
  await new Promise((r) => srv.server.listen(0, r));
  const url = "http://localhost:" + srv.server.address().port, a = io(url), b = io(url);
  t.after(async () => { a.close(); b.close(); await srv.close(); });
  const look = { car: "s15", wheel: "r34", lift: -3.5, camF: 8, wing: "wing_gt", strobe: "head", plate: "jp", pNum: "15" };
  const { code } = await rpc(a, "create", { look, settings: { bots: 0 } });
  await rpc(b, "join", { code });
  const play = until(b, "room", (r) => r.phase === "playing");
  await rpc(a, "start", {});
  const r = await play, got = r.round.roster.find((p) => p.id === a.id).look;
  for (const k in look) assert.equal(got[k], look[k], k);
  const lit = until(b, "state", (s) => s.data.players[a.id].li === 21);
  assert.equal((await rpc(a, "input", { roundId: r.round.id, action: "lights", value: 21 })).ok, true);
  await lit;
  // Autowechsel nimmt die Teile des alten Autos nicht mit
  const swap = until(b, "room", (q) => q.players.find((p) => p.id === a.id).look.car === "rx7");
  await rpc(a, "me", { look: { car: "rx7" } });
  assert.equal((await swap).players.find((p) => p.id === a.id).look.wing, "");
});

test("R34: Haube und Anbauteile, aber kein Blitzer im Motorraum", () => {
  const l = T.clean({ hood: "carbon", wing: "wing_gt", rear: "diffuser", coat: "pearl", strobe: "all" }, "r34");
  assert.deepEqual([l.hood, l.wing, l.rear, l.coat, l.strobe], ["carbon", "wing_gt", "", "pearl", "head,grill"]);
  assert.equal(T.clean({ hood: "gold", coat: "gold" }, "r34").hood, "");
  assert.equal(T.clean({ hood: "carbon" }, "m3").hood, "");
});
