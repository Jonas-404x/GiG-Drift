/* Drift-Sessions mit gleicher Schnittstelle für die Grafik:
   LocalSession  rechnet alles im Browser (Einzelspieler, Splitscreen)
   OnlineSession zeigt den Server-Stand, sagt das eigene Auto voraus und gleicht sanft ab

   Schnittstelle: track, meta, roster[{id,name,look,bot}], humans[id], startsAt, now(), phase, info(id),
   cars Map id -> Zustand, update(dt, controls{id:…}), reset(id), lights(id, bits).
   traffic = Verkehrsautos [{id,x,z,heading,v,flags}], leer außerhalb der Stadt.
   roster und cars können sich während der Fahrt ändern (online steigen Leute ein und aus). */
import { BOT_LOOKS } from "./car.js";
const G = window.GiGDriftGame, P = window.GiGDriftPhysics, TR = window.GiGDriftTraffic;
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
    this.state = G.init(players.map((p) => p.id), countdown, { settings: { drift: settings }, looks: Object.fromEntries(players.map((p) => [p.id, p.look])) });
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

/* net = { id, socket, serverNow(), rtt() }; room = letzter "room"-Stand mit laufender Runde */
export class OnlineSession {
  constructor(net, room) {
    this.net = net;
    this.online = true;
    this.round = room.round;
    this.meta = room.round.meta;
    this.track = G.trackOf(this.meta.track);
    this.startsAt = room.round.startsAt;
    this.humans = [net.id];
    this.phase = room.phase;
    this.cars = new Map();
    this.traffic = [];
    this.roster = [];
    this.snap = null;
    this.n = 0; // Takt des eigenen Autos seit dem Start
    this.hist = [];
    this.off = new Map();
    this.sent = 0;
    this.me = null;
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
    for (const [id, p] of Object.entries(s.data.players)) {
      const v = this.cars.get(id);
      if (!v) continue;
      const own = id === this.net.id && this.predicts(p);
      if (p.hitAt !== v.hitAt && !own) v.hit = 4;
      v.hitAt = p.hitAt;
      if (own) this.reconcile(p, s.serverNow);
      else this.shift(id, v, this.ahead(p));
    }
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
    if (this.cars.has(this.net.id)) this.gotFirst();
  }
  predicts(p) {
    return this.phase === "playing" && !!p;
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
  reconcile(p, at) {
    const N = Math.floor((at - this.startsAt) / STEP), v = this.cars.get(this.net.id);
    this.me = { ...P.newCar({}), ...p, hit: 0 };
    while (this.hist.length && this.hist[0].n <= N) this.hist.shift();
    if (!this.hist.length) this.n = Math.max(this.n, N);
    for (const h of this.hist) {
      P.stepCar(this.me, h.c, STEP / 1000, this.track, this.startsAt + h.n * STEP);
      this.bump(this.me);
    }
    this.shift(this.net.id, { x: v.x - (this.sx || 0), z: v.z - (this.sz || 0), heading: v.heading - (this.sh || 0) }, this.me);
  }
  reset() {
    this.net.socket.emit("input", { roundId: this.round.id, action: "reset" });
  }
  lights(id, value) {
    this.net.socket.emit("input", { roundId: this.round.id, action: "lights", value });
  }
  update(dt, controls) {
    if (!this.snap || !this.cars.has(this.net.id)) return;
    const id = this.net.id, p = this.snap.data.players[id], now = this.now(), c = { ...IDLE, ...controls[id] };
    for (const v of this.cars.values()) v.hit = 0;
    this.roll(dt);
    const own = this.predicts(p) && now >= this.startsAt;
    if (own) {
      const at = now + this.lead() - this.startsAt, target = Math.floor(at / STEP);
      if (target - this.n > 30) (this.n = target - 1), (this.hist.length = 0);
      this.me ??= { ...P.newCar({}), ...p };
      let hit = 0;
      while (this.n < target) {
        this.n++;
        const h = { n: this.n, c: { ...c, seq: this.n } };
        this.hist.push(h);
        P.stepCar(this.me, h.c, STEP / 1000, this.track, this.startsAt + this.n * STEP);
        hit = Math.max(hit, this.me.hit, this.bump(this.me));
      }
      if (this.hist.length > 90) this.hist.splice(0, this.hist.length - 90);
      const key = `${c.drift}${c.tilt}${Math.sign(c.throttle)}${Math.round(c.axis * 4)}`, t = performance.now();
      if (t - this.sent > 33 || (key !== this.lastKey && t - this.sent > 12)) {
        this.sent = t;
        this.lastKey = key;
        this.net.socket.emit("input", { roundId: this.round.id, kind: "controls", axis: c.axis, throttle: c.throttle, drift: c.drift, tilt: c.tilt, seq: this.n });
      }
      const v = this.cars.get(id), m = this.me, sub = Math.min(STEP, Math.max(0, at - this.n * STEP)) / 1000;
      Object.assign(v, p, m, { hit, score: p.score, chain: p.chain });
      // Zwischenbild bis zum nächsten Takt; beim Abgleich wieder abgezogen
      v.x += this.sx = m.vx * sub;
      v.z += this.sz = m.vz * sub;
      v.heading += this.sh = m.yaw * sub;
      this.ease(id, v, dt);
    } else this.sx = this.sz = this.sh = 0;
    for (const [oid, q] of Object.entries(this.snap.data.players)) {
      if (oid === id && own) continue;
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
