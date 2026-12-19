/* Drift-Sessions mit gleicher Schnittstelle für die Grafik:
   LocalSession  rechnet alles im Browser (Einzelspieler, Splitscreen)
   OnlineSession zeigt den Server-Stand, sagt das eigene Auto voraus und gleicht sanft ab

   Schnittstelle: track, meta, roster[{id,name,look,bot}], humans[id], startsAt, now(), phase, info(id),
   cars Map id -> Zustand, update(dt, controls{id:…}), reset(id), repair(id), lights(id, bits).
   traffic = Verkehrsautos [{id,x,z,heading,v,flags}], leer außerhalb der Stadt.
   roster und cars können sich während der Fahrt ändern (online steigen Leute ein und aus). */
import { BOT_LOOKS } from "./car.js";
const G = window.GiGDriftGame, P = window.GiGDriftPhysics, TR = window.GiGDriftTraffic, PK = window.GiGDriftParked;
const STEP = 1000 / 60;
const IDLE = { axis: 0, throttle: 0, drift: false, tilt: 0, seq: 0 };

function roster(ids, people) {
  return ids.map((id) => {
    if (!G.isBot(id)) return { ...people.find((p) => p.id === id), bot: false };
    const n = Number(id.slice(4)) - 1;
    return { id, name: G.BOTS[n % G.BOTS.length], look: { ...BOT_LOOKS[n % BOT_LOOKS.length], car: G.BOT_CARS[n % G.BOT_CARS.length] }, bot: true };
  });
}

export class LocalSession {
  constructor({ settings, players, countdown = 1500 }) {
    this.online = false;
    this.clock = 0;
    this.startsAt = countdown;
    this.state = G.init(players.map((p) => p.id), countdown, { seed: Math.floor(Math.random() * 1e5), settings: { drift: settings }, looks: Object.fromEntries(players.map((p) => [p.id, p.look])) });
    this.track = this.state.track;
    this.meta = G.meta(this.state);
    this.humans = players.map((p) => p.id);
    this.roster = roster(Object.keys(this.state.players), players);
    this.r = { connected: new Set(this.humans), controls: {} };
    this.phase = "countdown";
    this.paused = false;
    this.acc = 0;
    this.cars = new Map();
    this.traffic = [];
    this.prev = new Map();
    for (const [id, p] of Object.entries(this.state.players)) this.cars.set(id, { ...p, hit: 0 });
  }
  now() {
    return this.clock + this.acc;
  }
  info(id) {
    return this.state.players[id];
  }
  reset(id) {
    G.input(this.state, id, { action: "reset" }, this.clock);
  }
  repair(id) {
    G.input(this.state, id, { action: "repair" }, this.clock);
  }
  /* Schadensmodell während der Fahrt an- und ausschalten; aus macht alle Autos heil */
  setDamage(on) {
    this.state.damage = this.meta.damage = on;
    if (!on) for (const id in this.state.players) this.repair(id);
  }
  lights(id, value) {
    G.input(this.state, id, { action: "lights", value }, this.clock);
  }
  update(dt, controls) {
    if (this.paused) return;
    this.acc = Math.min(this.acc + dt * 1000, 150);
    for (const id of this.humans) this.r.controls[id] = { ...IDLE, ...controls[id] };
    let ticks = 0;
    const list = Object.entries(this.state.players), hits = {};
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.clock += STEP;
      if (this.clock < this.startsAt) continue;
      if (this.phase === "countdown") this.phase = "playing";
      for (const [id, p] of list) this.prev.set(id, { x: p.x, z: p.z, heading: p.heading });
      G.tick(this.state, STEP / 1000, this.clock, this.r);
      ticks++;
      for (const [id, p] of list) hits[id] = Math.max(hits[id] || 0, p.hit);
    }
    const a = this.acc / STEP;
    for (const [id, p] of list) {
      const v = this.cars.get(id), q = this.prev.get(id);
      Object.assign(v, p);
      v.hit = ticks ? hits[id] : 0;
      if (q && Math.hypot(p.x - q.x, p.z - q.z) < 4) {
        v.x = q.x + (p.x - q.x) * a;
        v.z = q.z + (p.z - q.z) * a;
        v.heading = q.heading + P.wrap(p.heading - q.heading) * a;
      }
    }
    // Verkehr: bis zum nächsten Takt weiterrollen
    const T = this.state.traffic, sub = this.acc / 1000;
    if (T) this.traffic = T.cars.map((c) => ({ id: c.id, v: c.v, flags: c.flags, heading: c.heading, x: c.x + (c.loose ? c.vx : Math.sin(c.path) * c.v) * sub, z: c.z + (c.loose ? c.vz : Math.cos(c.path) * c.v) * sub }));
  }
  dispose() {}
}

/* Mehrere Fahrer an diesem PC: der erste heißt wie die Verbindung, die übrigen tragen #2 bis #4 (siehe server.js) */
const seatOf = (id) => Number(id.split("#")[1] || 1) - 1;

/* net = { id, socket, serverNow(), rtt() }; room = letzter "room"-Stand mit laufender Runde */
export class OnlineSession {
  constructor(net, room) {
    this.net = net;
    this.online = true;
    this.round = room.round;
    this.meta = room.round.meta;
    this.track = PK.over(G.trackOf(this.meta.track), this.meta.parked ?? NaN);
    this.startsAt = room.round.startsAt;
    this.humans = room.round.roster.map((e) => e.id).filter((id) => id === net.id || id.startsWith(net.id + "#")).sort((a, b) => seatOf(a) - seatOf(b));
    this.phase = room.phase;
    this.cars = new Map();
    this.traffic = [];
    this.roster = [];
    this.snap = null;
    this.n = 0; // Takt der eigenen Autos seit dem Start
    this.hist = [];
    this.off = new Map();
    this.sent = 0;
    this.me = new Map(); // id -> vorausberechnetes eigenes Auto
    this.sub = new Map(); // id -> Zwischenbild bis zum nächsten Takt
    this.lastKey = "";
    this.first = new Promise((ok) => (this.gotFirst = ok));
    this.onState = (s) => this.receive(s);
    net.socket.on("state", this.onState);
  }
  now() {
    return this.net.serverNow();
  }
  room(room) {
    if (room.round?.id !== this.round.id) return;
    this.phase = room.phase;
    this.round = room.round;
    // Wer in der Werkstatt war, sieht jetzt anders aus
    this.dressed = (this.dressed || 0) + 1;
    for (const e of this.roster) if (!e.bot) e.look = room.round.roster.find((q) => q.id === e.id)?.look || e.look;
  }
  info(id) {
    return this.snap?.data.players[id];
  }
  // Das eigene Auto läuft so weit voraus, wie die Eingabe zum Server braucht
  lead() {
    return Math.min(180, this.net.rtt() / 2 + 22);
  }
  receive(s) {
    if (s.roundId !== this.round.id || (this.snap && s.serverNow < this.snap.serverNow)) return;
    this.snap = s;
    this.phase = s.phase;
    this.crew(s.data.players);
    if (s.data.traffic) this.drive(s.data.traffic);
    const mine = this.phase === "playing" ? this.humans.filter((id) => s.data.players[id] && this.cars.has(id)) : [];
    for (const [id, p] of Object.entries(s.data.players)) {
      const v = this.cars.get(id);
      if (!v) continue;
      const own = mine.includes(id);
      if (p.hitAt !== v.hitAt && !own) v.hit = 4;
      v.hitAt = p.hitAt;
      if (!own) this.shift(id, v, this.ahead(p));
    }
    if (mine.length) this.reconcile(mine, s.data.players, s.serverNow);
  }
  /* Verkehr vom Server: auf die eigene Zeit weiterrollen, Unterschied zum gezeigten Bild weich abbauen */
  drive(list) {
    const was = new Map(this.traffic.map((c) => [c.id, c])), age = Math.max(0, Math.min(0.4, (this.now() + this.lead() - this.snap.serverNow) / 1000));
    this.traffic = list.map((a) => {
      const c = TR.roll(TR.unpack(a), age), o = was.get(c.id);
      c.dx = o ? o.x - c.x : 0;
      c.dz = o ? o.z - c.z : 0;
      c.dh = o ? P.wrap(o.heading - c.heading) : 0;
      if (Math.hypot(c.dx, c.dz) > 6) c.dx = c.dz = c.dh = 0;
      c.x += c.dx;
      c.z += c.dz;
      c.heading += c.dh;
      return c;
    });
  }
  roll(dt) {
    const k = Math.exp(-dt * 7);
    for (const c of this.traffic) {
      TR.roll(c, dt);
      c.x += c.dx *= k;
      c.z += c.dz *= k;
      c.heading += c.dh *= k;
    }
  }
  /* Das eigene Auto prallt sofort ab, nicht erst nach der Antwort des Servers */
  bump(p) {
    let hit = 0;
    for (const c of this.traffic) hit = Math.max(hit, TR.touch(p, c, false));
    return hit;
  }
  // Wer neu dabei ist, bekommt ein Auto, sobald Name und Aussehen bekannt sind; wer geht, verschwindet
  crew(players) {
    const known = Object.keys(players).filter((id) => G.isBot(id) || this.round.roster.some((e) => e.id === id));
    if (known.length !== this.cars.size || known.some((id) => !this.cars.has(id))) {
      this.roster = roster(known, this.round.roster);
      for (const id of this.cars.keys()) if (!known.includes(id)) (this.cars.delete(id), this.off.delete(id));
      for (const id of known) if (!this.cars.has(id)) this.cars.set(id, { off: 0, ...players[id], hit: 0 });
    }
    if (this.humans.every((id) => this.cars.has(id))) this.gotFirst();
  }
  /* Ein Takt für alle eigenen Autos, in derselben Reihenfolge wie auf dem Server. Liefert die Stöße je Auto. */
  advance(h) {
    const hits = {}, at = this.startsAt + h.n * STEP, list = [...this.me];
    for (const [id, m] of list) {
      P.stepCar(m, h.c[id] || IDLE, STEP / 1000, this.track, at);
      hits[id] = Math.max(m.hit, this.bump(m));
    }
    if (this.meta.collisions)
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) if (at > Math.max(list[i][1].resetAt, list[j][1].resetAt) + 1500) P.collide(list[i][1], list[j][1]);
    return hits;
  }
  // Versatz zwischen angezeigter und neuer Lage merken; er klingt dann weich ab
  shift(id, v, e) {
    const o = { x: v.x - e.x, z: v.z - e.z, h: P.wrap(v.heading - e.heading) };
    if (Math.hypot(o.x, o.z) > 7) o.x = o.z = o.h = 0;
    this.off.set(id, o);
  }
  // Gegner auf die Zeit des eigenen Autos hochrechnen, damit Berührungen dort passieren, wo man sie sieht
  ahead(p) {
    const age = this.phase === "playing" ? Math.max(0, Math.min(0.32, (this.now() + this.lead() - this.snap.serverNow) / 1000)) : 0;
    const V = Math.hypot(p.vx, p.vz), o = { x: p.x, z: p.z, heading: p.heading + p.yaw * age };
    if (V > 2) {
      const sh = Math.sin(p.heading), ch = Math.cos(p.heading), wx = p.ax * sh + p.ay * ch, wz = p.ax * ch - p.ay * sh;
      const turn = Math.max(-1.6, Math.min(1.6, (wx * p.vz - wz * p.vx) / (V * V))), dir = Math.atan2(p.vx, p.vz) + (turn * age) / 2;
      o.x += Math.sin(dir) * V * age;
      o.z += Math.cos(dir) * V * age;
    }
    return o;
  }
  reconcile(mine, players, at) {
    const N = Math.floor((at - this.startsAt) / STEP);
    this.me = new Map(mine.map((id) => [id, { ...P.newCar({}), ...players[id], hit: 0 }]));
    while (this.hist.length && this.hist[0].n <= N) this.hist.shift();
    if (!this.hist.length) this.n = Math.max(this.n, N);
    for (const h of this.hist) this.advance(h);
    for (const [id, m] of this.me) {
      const v = this.cars.get(id), s = this.sub.get(id) || { x: 0, z: 0, h: 0 };
      this.shift(id, { x: v.x - s.x, z: v.z - s.z, heading: v.heading - s.h }, m);
    }
  }
  reset(id) {
    this.net.socket.emit("input", { roundId: this.round.id, action: "reset", n: seatOf(id) });
  }
  repair(id) {
    this.net.socket.emit("input", { roundId: this.round.id, action: "repair", n: seatOf(id) });
  }
  lights(id, value) {
    this.net.socket.emit("input", { roundId: this.round.id, action: "lights", value, n: seatOf(id) });
  }
  update(dt, controls) {
    if (!this.snap || !this.humans.some((id) => this.cars.has(id))) return;
    const players = this.snap.data.players, now = this.now(), mine = this.phase === "playing" && now >= this.startsAt ? this.humans.filter((id) => players[id] && this.cars.has(id)) : [];
    for (const v of this.cars.values()) v.hit = 0;
    this.roll(dt);
    if (mine.length) {
      const at = now + this.lead() - this.startsAt, target = Math.floor(at / STEP), c = Object.fromEntries(this.humans.map((id) => [id, { ...IDLE, ...controls[id] }])), hit = {};
      if (target - this.n > 30) (this.n = target - 1), (this.hist.length = 0);
      for (const id of mine) if (!this.me.has(id)) this.me.set(id, { ...P.newCar({}), ...players[id] });
      while (this.n < target) {
        this.n++;
        const h = { n: this.n, c: Object.fromEntries(mine.map((id) => [id, { ...c[id], seq: this.n }])) };
        this.hist.push(h);
        for (const [id, v] of Object.entries(this.advance(h))) hit[id] = Math.max(hit[id] || 0, v);
      }
      if (this.hist.length > 90) this.hist.splice(0, this.hist.length - 90);
      // Alle Fahrer dieses PCs in einem Paket
      const [first, ...mates] = this.humans.map((id) => ({ axis: c[id].axis, throttle: c[id].throttle, drift: c[id].drift, tilt: c[id].tilt }));
      const key = [first, ...mates].map((e) => `${e.drift}${e.tilt}${Math.sign(e.throttle)}${Math.round(e.axis * 4)}`).join(), t = performance.now();
      if (t - this.sent > 33 || (key !== this.lastKey && t - this.sent > 12)) {
        this.sent = t;
        this.lastKey = key;
        this.net.socket.emit("input", { roundId: this.round.id, kind: "controls", ...first, seq: this.n, ...(mates.length && { mates }) });
      }
      const sub = Math.min(STEP, Math.max(0, at - this.n * STEP)) / 1000;
      for (const id of mine) {
        const v = this.cars.get(id), m = this.me.get(id), p = players[id];
        // Zwischenbild bis zum nächsten Takt; beim Abgleich wieder abgezogen
        const s = { x: m.vx * sub, z: m.vz * sub, h: m.yaw * sub };
        Object.assign(v, p, m, { hit: hit[id] || 0, score: p.score, chain: p.chain, x: m.x + s.x, z: m.z + s.z, heading: m.heading + s.h });
        this.sub.set(id, s);
        this.ease(id, v, dt);
      }
    } else this.sub.clear();
    for (const [oid, q] of Object.entries(players)) {
      if (mine.includes(oid)) continue;
      const v = this.cars.get(oid);
      if (!v) continue;
      Object.assign(v, q, this.ahead(q), { hit: q.hitAt !== v.shown && v.shown !== undefined ? 4 : 0, shown: q.hitAt });
      this.ease(oid, v, dt);
    }
  }
  ease(id, v, dt) {
    const o = this.off.get(id);
    if (!o) return;
    const k = Math.exp(-dt * 9);
    o.x *= k;
    o.z *= k;
    o.h *= k;
    v.x += o.x;
    v.z += o.z;
    v.heading += o.h;
  }
  dispose() {
    this.net.socket.off("state", this.onState);
  }
}
