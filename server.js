"use strict";
/* GIG-DRIFT: kleiner Server im Ablauf von GiG Games (Socket.IO, Server rechnet, Browser schickt nur Eingaben).
   Ereignisse heißen wie bei GiG: room, state, input, settings, start, clock. */
const path = require("path"), http = require("http"), crypto = require("crypto");
const express = require("express"), { Server } = require("socket.io");
const GAME = require("./public/shared/drift-game.js"), P = require("./public/shared/drift-physics.js"), TUNE = require("./public/shared/drift-tune.js");

const STEP = 1000 / 60, SNAP = 1000 / 20, COUNTDOWN = 2500, MAX = 8, ROOMS = 20;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const clamp = P.clamp;
const text = (s, n) => (typeof s === "string" ? s.replace(/[\u0000-\u001f<>&"'`]/g, "").trim().slice(0, n) : "");
const color = (c, d) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : d);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

function cleanLook(l, prev) {
  l = obj(l);
  const car = typeof l.car === "string" && Object.hasOwn(P.CARS, l.car) ? l.car : prev.car;
  return {
    ...TUNE.clean(l, car, car === prev.car ? prev : undefined),
    car,
    paint: color(l.paint, prev.paint),
    rim: color(l.rim, prev.rim),
  };
}
const LOOK = { car: "s15", paint: "#eceae4", rim: "#dfe3e8" };
function cleanSettings(s, prev, humans) {
  s = obj(s);
  const num = (v, a, b, d) => (Number.isInteger(v) ? clamp(v, a, b) : d);
  return {
    track: typeof s.track === "string" && Object.hasOwn(P.TRACKS, s.track) ? s.track : prev.track,
    bots: clamp(num(s.bots, 0, 7, prev.bots), 0, MAX - humans),
    level: num(s.level, 0, 2, prev.level),
    traffic: num(s.traffic, 0, 3, prev.traffic),
    collisions: typeof s.collisions === "boolean" ? s.collisions : prev.collisions,
    damage: typeof s.damage === "boolean" ? s.damage : prev.damage,
  };
}

function createServer() {
  const app = express(), server = http.createServer(app), io = new Server(server, { maxHttpBufferSize: 64 * 1024, perMessageDeflate: false });
  const PUB = path.join(__dirname, "public"), THREE = path.join(__dirname, "node_modules/three");
  app.disable("x-powered-by");
  // Auf Render steht ein Proxy davor: sonst teilen sich alle Besucher eine Adresse. Ohne Proxy wäre die Angabe fälschbar.
  if (process.env.RENDER) app.set("trust proxy", 1);
  require("./account-proxy").mountAccounts(app);
  app.get("/health", (q, r) => r.json({ ok: true }));
  app.use("/vendor/three/build", express.static(path.join(THREE, "build"), { maxAge: "1d" }));
  app.use("/vendor/three/addons", express.static(path.join(THREE, "examples/jsm"), { maxAge: "1d" }));
  // Schriften ändern sich nie. Der Rest, auch die Modelle, wird bei jedem Besuch auf Neuigkeiten geprüft (ETag, sonst 304)
  app.use("/fonts", express.static(path.join(PUB, "fonts"), { maxAge: "1d" }));
  // Modelle tragen ihre Prüfsumme in der Adresse (shared/drift-files.js): die dürfen für immer im Zwischenspeicher bleiben
  app.use("/models", express.static(path.join(PUB, "models"), { setHeaders: (r) => r.req.query.v && r.setHeader("Cache-Control", "public, max-age=31536000, immutable") }));
  app.use(express.static(PUB));

  const rooms = new Map();
  const roomView = (room) => ({
    code: room.code, hostId: room.hostId, phase: room.phase, settings: room.settings,
    players: [...room.players.values()],
    round: room.round && { id: room.round.id, startsAt: room.round.startsAt, roster: room.round.roster, meta: room.round.meta },
  });
  const push = (room) => io.to(room.code).emit("room", roomView(room));
  const snapshot = (room, now) => io.to(room.code).volatile.emit("state", { roundId: room.round.id, serverNow: now, phase: room.phase, data: GAME.view(room.round.state) });

  /* Zu zweit oder zu viert an einem PC: eine Verbindung trägt mehrere Fahrer. Der erste heißt wie die Verbindung, die übrigen #2 bis #4. */
  const seat = (id, n) => (n ? id + "#" + (n + 1) : id);
  const crew = (room, id) => [0, 1, 2, 3].map((n) => seat(id, n)).filter((k) => room.players.has(k));
  const IDLE = () => ({ axis: 0, throttle: 0, drift: false, tilt: 0, seq: 0 });
  const entry = ({ id, name, look }) => ({ id, name, look });
  const axes = (d) => {
    const ax = (n) => (typeof n === "number" && Number.isFinite(n) ? clamp(n, -1, 1) : 0);
    return { axis: ax(d.axis), throttle: ax(d.throttle), tilt: ax(d.tilt), drift: d.drift === true };
  };
  function drop(room, id) {
    room.players.delete(id);
    const r = room.round;
    if (!r) return;
    GAME.leave(r.state, id);
    r.connected.delete(id);
    delete r.controls[id];
    r.roster = r.roster.filter((p) => p.id !== id);
  }
  // Neues Aussehen gilt auch in der laufenden Runde. Das Auto selbst wechselt erst in der nächsten, seine Physik läuft ja schon
  function dress(room, id, look) {
    const p = room.players.get(id), e = room.round?.roster.find((q) => q.id === id);
    p.look = cleanLook(look, p.look);
    if (e && e.look.car === p.look.car) e.look = p.look;
  }
  // Zurück in die Lobby: der Host beendet die Session für alle
  function stop(room) {
    room.phase = "lobby";
    room.round = null;
    push(room);
  }
  // Wer einer laufenden Session beitritt, fährt sofort mit
  function board(room, p, now) {
    const r = room.round;
    if (!r || !GAME.join(r.state, p.id, now, p.look)) return;
    r.roster.push(entry(p));
    r.connected.add(p.id);
    r.controls[p.id] = IDLE();
  }
  function start(room, now) {
    const roster = [...room.players.values()].map(entry);
    const startsAt = now + COUNTDOWN,
      state = GAME.init(roster.map((p) => p.id), startsAt, { settings: { drift: room.settings }, looks: Object.fromEntries(roster.map((p) => [p.id, p.look])) });
    room.round = {
      id: crypto.randomUUID(), startsAt, roster, state, meta: GAME.meta(state),
      connected: new Set(roster.map((p) => p.id)), controls: Object.fromEntries(roster.map((p) => [p.id, IDLE()])), clock: startsAt,
    };
    room.phase = "countdown";
    push(room);
    snapshot(room, now);
  }
  let lastSnap = 0;
  const timer = setInterval(() => {
    const now = Date.now(), snap = now - lastSnap >= SNAP - 4;
    if (snap) lastSnap = now;
    for (const room of rooms.values()) {
      const r = room.round;
      if (!r || (room.phase !== "countdown" && room.phase !== "playing")) continue;
      if (room.phase === "countdown" && now >= r.startsAt) (room.phase = "playing"), push(room);
      if (room.phase === "playing") {
        if (now - r.clock > 400) r.clock = now - 400; // nach Aussetzern nicht ewig aufholen
        // Keine Eingabe mehr (Tab im Hintergrund, Leitung hängt): Pedale und Lenkung loslassen, wie bei GiG
        for (const c of Object.values(r.controls)) if (now - (c.at || 0) > 450) Object.assign(c, { axis: 0, throttle: 0, tilt: 0, drift: false });
        try {
          while (r.clock + STEP <= now) GAME.tick(r.state, STEP / 1000, (r.clock += STEP), r);
        } catch (e) {
          console.error("Session abgebrochen:", e);
          stop(room);
          continue;
        }
      }
      if (snap) snapshot(room, now);
    }
  }, 1000 / 120);

  io.on("connection", (socket) => {
    let code = null, budget = 0, since = 0;
    const getRoom = () => rooms.get(code);
    const on = (event, fn) =>
      socket.on(event, (data, ack) => {
        const reply = typeof ack === "function" ? ack : () => {}, now = Date.now();
        if (now - since > 1000) (since = now), (budget = 0);
        if (++budget > 120) return reply({ ok: false, error: "Zu viele Anfragen." });
        try {
          reply(fn(obj(data), now) || { ok: true });
        } catch (e) {
          console.error(event, e);
          reply({ ok: false, error: "Das hat nicht geklappt." });
        }
      });
    const fail = (error) => ({ ok: false, error });
    let authenticating = false, lastAuth = 0;
    socket.on("account:login", async (d, ack) => {
      if (typeof ack !== "function") return;
      if (getRoom() || authenticating) return ack(fail("Bitte zuerst die Lobby verlassen."));
      if (Date.now() - lastAuth < 1500) return ack(fail("Bitte kurz warten."));
      lastAuth = Date.now(); authenticating = true;
      socket.data.account = null;
      try {
        const p = await require("./account-proxy").verifyPlayer(d?.token);
        if (getRoom() || !socket.connected) return ack(fail("Anmeldung unterbrochen."));
        socket.data.account = p; ack({ ok: true });
      } catch (e) { ack(fail(e.message || "Kontodienst nicht erreichbar.")); }
      finally { authenticating = false; }
    });
    on("account:logout", () => { if (getRoom() || authenticating) return fail("Bitte zuerst die Lobby verlassen."); socket.data.account = null; });
    function leave() {
      const room = getRoom();
      code = null;
      if (!room) return;
      socket.leave(room.code);
      for (const id of crew(room, socket.id)) drop(room, id);
      if (!room.players.size) return void rooms.delete(room.code);
      if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
      push(room);
    }
    const guests = (d) => (Array.isArray(d.mates) ? d.mates.slice(0, 3).map(obj) : []);
    // Mitfahrer am selben PC heißen nach dem, dem die Verbindung gehört
    function sit(room, n, look) {
      const id = seat(socket.id, n);
      room.players.set(id, { id, name: room.players.get(socket.id).name + " " + (n + 1), gig: false, look: cleanLook(look, LOOK), with: socket.id });
    }
    function enter(room, d, now) {
      code = room.code;
      socket.join(code);
      room.players.set(socket.id, { id: socket.id, name: socket.data.account?.username || text(d.name, 14) || "Fahrer", gig: !!socket.data.account, look: cleanLook(d.look, LOOK) });
      guests(d).forEach((g, i) => sit(room, i + 1, g.look));
      room.settings = cleanSettings({}, room.settings, room.players.size);
      for (const id of crew(room, socket.id)) board(room, room.players.get(id), now);
      push(room);
      return { ok: true, code, id: socket.id };
    }
    on("clock", (d, now) => ({ ok: true, now }));
    on("create", (d, now) => {
      if (rooms.size >= ROOMS) return fail("Gerade sind zu viele Lobbys offen. Versuch es gleich nochmal.");
      leave();
      let c;
      do c = Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
      while (rooms.has(c));
      const room = { code: c, hostId: socket.id, phase: "lobby", settings: cleanSettings(d.settings, { track: "city", bots: 3, level: 1, traffic: 2, collisions: true, damage: true }, 1), players: new Map(), round: null };
      rooms.set(c, room);
      return enter(room, d, now);
    });
    on("join", (d, now) => {
      const room = rooms.get(text(d.code, 8).toUpperCase());
      if (!room) return fail("Diese Lobby gibt es nicht.");
      if (room.players.has(socket.id)) return { ok: true, code, id: socket.id };
      const free = MAX - room.players.size;
      if (!free) return fail("Die Lobby ist voll.");
      if (guests(d).length >= free) return fail(free === 1 ? "In der Lobby ist nur noch ein Platz frei." : `In der Lobby sind nur noch ${free} Plätze frei.`);
      leave();
      return enter(room, d, now);
    });
    on("leave", () => leave());
    /* Name, Aussehen und Mitfahrer am selben PC. mates = Liste der Gäste; ihre Zahl ändert sich nur in der Lobby. */
    on("me", (d) => {
      const room = getRoom(), p = room?.players.get(socket.id);
      if (!p) return fail("Keine Lobby.");
      if (d.name !== undefined && !socket.data.account) p.name = text(d.name, 14) || p.name;
      if (d.look) dress(room, socket.id, d.look);
      let full = false;
      if (Array.isArray(d.mates)) {
        const list = guests(d);
        for (let n = 1; n < 4; n++) {
          const id = seat(socket.id, n), g = list[n - 1], here = room.players.has(id);
          if (here && g) g.look && dress(room, id, g.look);
          else if (room.phase !== "lobby") continue;
          else if (here) drop(room, id);
          else if (g) room.players.size < MAX ? sit(room, n, g.look) : (full = true);
        }
        room.settings = cleanSettings({}, room.settings, room.players.size);
      }
      for (const id of crew(room, socket.id).slice(1)) room.players.get(id).name = p.name + " " + id.split("#")[1];
      push(room);
      if (full) return fail("Die Lobby ist voll.");
    });
    on("settings", (d) => {
      const room = getRoom();
      if (!room || room.hostId !== socket.id || room.phase !== "lobby") return fail("Nur der Host kann das ändern, und nur in der Lobby.");
      room.settings = cleanSettings(d.drift, room.settings, room.players.size);
      push(room);
    });
    on("start", (d, now) => {
      const room = getRoom();
      if (!room || room.hostId !== socket.id) return fail("Nur der Host startet.");
      if (room.phase !== "lobby") return fail("Die Session läuft schon.");
      start(room, now);
    });
    on("stop", () => {
      const room = getRoom();
      if (!room || room.hostId !== socket.id) return fail("Nur der Host beendet die Session.");
      if (room.round) stop(room);
    });
    on("input", (d, now) => {
      const room = getRoom(), r = room?.round;
      if (!r || room.phase !== "playing" || d.roundId !== r.id || !r.connected.has(socket.id)) return { ok: false };
      if (d.kind === "controls") {
        // Alle Fahrer dieser Verbindung in einem Paket: gleicher Takt, gleiche Nummer
        const seq = Number.isSafeInteger(d.seq) ? Math.max(0, d.seq) : 0;
        [d, ...guests(d)].forEach((c, n) => {
          const id = seat(socket.id, n);
          if (r.connected.has(id)) Object.assign(r.controls[id], axes(c), { seq, at: now });
        });
        return { ok: true };
      }
      const id = seat(socket.id, [1, 2, 3].includes(d.n) ? d.n : 0);
      return { ok: r.connected.has(id) && GAME.input(r.state, id, d, now, r) === true };
    });
    socket.on("disconnect", leave);
  });
  return { app, server, io, rooms, close: () => new Promise((done) => (clearInterval(timer), io.close(done))) };
}
module.exports = { createServer };
if (require.main === module) {
  const port = Number(process.env.PORT) || 8095;
  createServer().server.listen(port, "0.0.0.0", () => console.log("GIG-DRIFT läuft auf http://localhost:" + port));
}
