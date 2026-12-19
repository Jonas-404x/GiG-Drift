/* Die Fahrt: verbindet Sitzung, Welt, Autos, Effekte, Kameras, Anzeige und Ton.
   Unabhängig vom Menü, damit GiG Games es später direkt starten kann. */
import * as THREE from "three";
import { Traffic } from "./traffic.js";
import { Parked } from "./parked.js";
import { buildWorld, makeRaceEnv, lookAt } from "./world.js";
import { Car, loadCar, loadBest, loadKit, EYES, hasStrobe } from "./car.js";
import { MOTORS } from "./motors.js";
import { Cones } from "./cones.js";
import { Effects } from "./fx.js";
import { Hud } from "./hud.js";
import { chart, Guide } from "./map.js";
import { Trail } from "./trail.js";
import { audio } from "./engine-audio.js";
import { Shop } from "./shop.js";
import { parked } from "./zone.js";
import { Bay } from "./bay.js";
import { icon } from "./icons.js";
import { Debris } from "./crash.js";
import { Photo } from "./photo.js";
import { MAPS, keyName } from "./input.js";
const P = window.GiGDriftPhysics;
const { clamp, wrap, smooth } = P;
const LAYOUT = {
  1: [[0, 0, 1, 1]],
  2: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]],
  3: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5]],
  4: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
};

const { LIGHT } = window.GiGDriftTune;

const NEUTRAL = { held: false, dx: 0, dy: 0, zoom: 0, lx: 0, ly: 0, center: false };
export const CAM_MODES = 4; // Nah, Weit, Haube, Cockpit
class ChaseCam {
  constructor(mode = 0, opt = {}) {
    this.opt = { fov: 0, dist: 0, shake: 1, look: 1, invert: false, wait: 1.4, ...opt };
    this.camera = new THREE.PerspectiveCamera(60, 1.6, 0.12, 2600);
    this.mode = mode;
    this.yaw = null;
    this.y = null;
    this.shake = 0;
    this.roll = 0;
    // Freie Kamera: Versatz gegenüber der normalen Ansicht. want = Ziel, off = weich nachgezogen
    this.want = { yaw: 0, pitch: 0, zoom: 0 };
    this.off = { yaw: 0, pitch: 0, zoom: 0 };
    this.away = 99; // Sekunden Fahrt seit dem Loslassen
    this.eye = new THREE.Vector3();
    this.walls = []; // Häuser der Strecke, setzt die Fahrt
    this.pull = 1;
    this.q = new THREE.Quaternion();
  }
  /* Maus oder rechter Stick ziehen die Kamera um das Auto. Beim Weiterfahren kehrt sie von selbst zurück. */
  free(dt, look, speed) {
    const w = this.want, o = this.off, stick = Math.abs(look.lx) + Math.abs(look.ly) > 0;
    if (look.held || stick) {
      const m = this.opt.look, up = this.opt.invert ? -1 : 1;
      w.yaw -= look.dx * 0.0052 * m + look.lx * dt * 3.4;
      w.pitch = clamp(w.pitch + (look.dy * 0.0042 * m + look.ly * dt * 1.8) * up, -0.5, 1.15);
      w.zoom = clamp(w.zoom + look.zoom * 0.0012, -0.95, 0.9);
      this.away = 0;
    } else if (speed > 3) this.away += dt;
    if (look.center) this.away = 99;
    const wait = this.opt.wait;
    if (!look.held && !stick && this.away > wait) {
      // Auf dem kürzesten Weg zurück, erst sanft, dann zügig
      const turns = Math.round(w.yaw / (Math.PI * 2)) * Math.PI * 2, k = Math.exp(-dt * (this.away > 90 ? 9 : Math.min(3.2, (this.away - wait) * 2.4)));
      w.yaw -= turns;
      o.yaw -= turns;
      for (const n in w) w[n] *= k;
    }
    const k = 1 - Math.exp(-dt * 20);
    for (const n in o) o[n] += (w[n] - o[n]) * k;
    return smooth(0.02, 0.35, Math.abs(o.yaw) + Math.abs(o.pitch) + Math.abs(o.zoom));
  }
  /* Wie viel vom Weg zur Kamera frei ist, 0…1. Tastet sich in Schritten vor, die so groß sind wie der Abstand zur nächsten Wand. */
  room(s, dx, dz, dist) {
    const near = this.walls.filter((e) => Math.abs(s.x - e[0]) < e[2] + dist + 1 && Math.abs(s.z - e[1]) < e[3] + dist + 1);
    const reach = dist + 1, turned = (this.blocks || []).filter((b) => Math.abs(s.x - b.x) + Math.abs(s.z - b.z) < (b.w + b.d + reach) * 1.45);
    if (!near.length && !turned.length) return 1;
    const block = (b, x, z) => {
      const u = Math.abs((x - b.x) * b.tx + (z - b.z) * b.tz) - b.w, v = Math.abs((z - b.z) * b.tx - (x - b.x) * b.tz) - b.d;
      return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(0, Math.max(u, v));
    };
    for (let t = 0, i = 0; i < 24; i++) {
      const x = s.x + dx * t, z = s.z + dz * t, d = Math.min(...near.map((e) => P.boxDist(e, x, z)), ...turned.map((b) => block(b, x, z))) - 0.35;
      if (d < 0.04) return Math.max(0.06, t / dist);
      t += d;
      if (t >= dist) break;
    }
    return 1;
  }
  update(s, dt, g, left, back, look = NEUTRAL, car) {
    const c = this.camera, inside = this.mode === 3 && car?.wheel && EYES[car.model.id], hood = this.mode === 2, far = this.mode === 1;
    const moving = s.speed > 4 && s.vx * Math.sin(s.heading) + s.vz * Math.cos(s.heading) > 0, dir = moving ? Math.atan2(s.vx, s.vz) : s.heading;
    // Kamera folgt vor allem der Fahrtrichtung: so steht das Auto im Drift sichtbar quer
    const want = s.heading + wrap(dir - s.heading) * (hood ? 0.25 : 0.66) * smooth(4, 12, s.speed);
    if (this.yaw === null || Math.hypot(s.x - this.px, s.z - this.pz) > 8) (this.yaw = want), (this.y = g.y);
    this.px = s.x;
    this.pz = s.z;
    this.yaw = wrap(this.yaw + wrap(want - this.yaw) * (1 - Math.exp(-dt * (hood ? 16 : 7.5))));
    this.y += (g.y - this.y) * (1 - Math.exp(-dt * 14));
    this.shake = Math.max(this.shake * Math.exp(-dt * 7), Math.min(1, s.hit * 0.11));
    // Leichte Schräglage in den Drift hinein
    this.roll += (clamp(s.slip, -0.8, 0.8) * -0.035 * smooth(6, 16, s.speed) - this.roll) * (1 - Math.exp(-dt * 4));
    const f = this.free(dt, look, s.speed), o = this.off, intro = left > 0 ? smooth(0, 1.5, left) : 0;
    const j = () => this.opt.shake * (Math.random() - 0.5) * (this.shake * 0.35 + Math.max(0, s.speed - 42) * 0.0012);
    const near = inside && !intro ? 0.05 : 0.12;
    let fov = (c.aspect < 1 ? 70 : 58) + Math.min(s.speed, 65) * 0.26 * (1 - intro) * (1 - f * 0.7) + s.boosting * 7;
    if (inside && !intro) {
      // Fahrersitz: hängt an der Karosserie, der Blick geht leicht in die Fahrtrichtung
      const e = inside, B = car.body;
      B.updateWorldMatrix(true, false);
      c.position.copy(this.eye.set(e[0], e[1], e[2]).applyMatrix4(B.matrixWorld));
      const yaw = (back ? Math.PI : 0) + o.yaw + clamp(wrap(this.yaw - s.heading), -0.55, 0.55) * 0.8, pitch = clamp(-0.1 - o.pitch, -1.2, 1);
      c.quaternion.copy(B.getWorldQuaternion(this.q)).multiply(this.q.setFromEuler(new THREE.Euler(pitch, yaw + Math.PI, 0, "YXZ")));
      fov = (c.aspect < 1 ? 78 : 66) + Math.min(s.speed, 65) * 0.12 + s.boosting * 4;
    } else if (hood && !intro && !back && f < 0.02) {
      const sh = Math.sin(s.heading), ch = Math.cos(s.heading), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      c.position.set(s.x + sh * 0.62, g.y + 1.13, s.z + ch * 0.62);
      c.lookAt(s.x + sy * 12 + j(), g.y + 0.75 + g.slope * 12 + j(), s.z + cy * 12 + j());
    } else {
      const yaw = this.yaw + intro * 1.6 + (back ? Math.PI : 0), AIM = 0.7;
      const dist = (far ? 7.4 : 5.5) + this.opt.dist + s.speed * 0.014 - s.boosting * 0.35 - intro * 0.6, h = (far ? 2.75 : 1.95) + this.opt.dist * 0.22 - intro * 0.95;
      // Dieselbe Formel für normale und freie Ansicht: Kugel um das Auto, ohne Versatz ergibt sich die normale
      const R = Math.max(2.5, Math.hypot(dist, h - AIM) * Math.exp(o.zoom)), p = clamp(Math.atan2(h - AIM, dist) + o.pitch, -0.12, 1.35), a = yaw + o.yaw, sa = Math.sin(a), ca = Math.cos(a), flat = Math.cos(p) * R;
      // Steht ein Haus im Weg, rückt die Kamera sofort davor und danach sanft wieder zurück
      const room = this.room(s, -sa, -ca, flat);
      this.pull = room < this.pull ? room : this.pull + (room - this.pull) * (1 - Math.exp(-dt * 3));
      const fl = flat * this.pull;
      c.position.set(s.x - sa * fl + j(), Math.max(g.y + 0.22, this.y + AIM + Math.sin(p) * R + (flat - fl) * 0.36 - g.slope * fl * 0.55 * Math.cos(o.yaw)) + j(), s.z - ca * fl + j());
      const L = 3.2 * (1 - intro) * (1 - f);
      c.lookAt(s.x + sa * L, this.y + 0.82 - intro * 0.25 - f * 0.2 + g.slope * L, s.z + ca * L);
      c.rotateZ(this.roll * (1 - f) * (back ? -1 : 1));
    }
    c.near = near;
    fov += this.opt.fov;
    c.fov += (fov - c.fov) * (dt ? 1 - Math.exp(-dt * 6) : 1);
    c.updateProjectionMatrix();
  }
}

const DUST = [0.5, 0.46, 0.42], SOOT = [0.12, 0.11, 0.11];
export class Race {
  /* opts: gfx, root (Element für die Anzeige), session, input, devices{id:device}, camera, base, best, help, onbest(v), oncamera(m), onload(0…1), onhold(), opt (Einstellungen, siehe options.js) */
  constructor(opts) {
    Object.assign(this, opts);
    this.cars = new Map();
    this.sounds = new Map();
    this.rev = new Map();
    this.views = [];
    this.t = 0;
    this.ready = false;
    this.guide = new Guide(this.session.track);
  }
  // Wie in der Garage: ab Mittel sehen alle lokalen Fahrer das volle Modell.
  model(e) {
    const low = this.gfx.q < 1 || !this.session.humans.includes(e.id);
    return Promise.all([loadBest(e.look.car, low, this.base), loadKit(e.look, low, this.base).catch(() => {})]).then(([m]) => m);
  }
  add(e, model) {
    const n = this.session.humans.length, me = this.session.humans.includes(e.id), car = new Car(model, e.look, me ? this.gfx.q : Math.min(this.gfx.q, 1), this.base, me ? this.env?.vehicle?.texture : null, me, this.gfx.potato);
    car.daylight = !this.world.mood.lit;
    car.strobes = this.opt?.strobes !== false;
    car.entry = e;
    this.scene.add(car.group);
    this.fx.attach(car);
    if (me && !this.gfx.potato) {
      car.addBeams(this.session.track.def.mood === "city" ? 115 : 95);
      if (this.gfx.q > 0 && hasStrobe(e.look, "bay")) this.addBay(car);
    }
    // Namen nur über Menschen, sonst wird es unübersichtlich
    if (!e.bot && (!me || n > 1) && this.opt?.names !== false) car.group.add((car.tag = nameTag(e.name)));
    this.cars.set(e.id, car);
    if (!me || n > 1) loadCar(e.look.car, "far", this.base).then((m) => car.addFar(m), () => {});
  }
  remove(id) {
    const c = this.cars.get(id);
    this.cars.delete(id);
    this.sounds.get(id)?.cs.dispose();
    this.sounds.delete(id);
    c.tag?.material.map.dispose();
    c.tag?.material.dispose();
    c.dispose();
  }
  /* Neues Aussehen für ein fahrendes Auto: Teile, Rohre, Rauch und Klang. Das Auto selbst bleibt dasselbe. */
  dress(id, look) {
    const car = this.cars.get(id);
    if (!car || car.look.car !== look.car) return;
    const was = car.look;
    car.entry.look = look;
    car.setLook(look);
    this.fx.restyle(car);
    if (this.session.humans.includes(id) && !this.gfx.potato && this.gfx.q > 0 && hasStrobe(look, "bay") && !car.bay) this.addBay(car);
    if (["exhaust", "bov", "horn"].some((k) => was[k] !== look[k])) {
      this.sounds.get(id)?.cs.dispose();
      this.sounds.delete(id);
    }
  }
  addBay(car) {
    car.bay = new THREE.PointLight(0xffffff, 0, 3.4, 1.5);
    car.bay.position.set(0, 0.86, 1.2);
    car.body.add(car.bay);
  }
  /* Werkstatt: wer in Kita Works in der Arbeitszone steht, kann umbauen */
  enterShop(v) {
    if (this.shop || !v.ready) return;
    // In der Werkstatt wird zuerst repariert
    this.session.repair(v.id);
    this.shop = new Shop(this, v);
    this.onshop?.(this.views.indexOf(v));
  }
  shoot(onclose) {
    if (!this.shop && !this.photo) this.photo = new Photo(this, this.views[0], onclose);
  }
  leaveShop() {
    const s = this.shop;
    this.shop = null;
    s?.close();
  }
  offerShop(v, s) {
    const g = this.session.track.lot?.city?.garage, on = !!g && !this.shop && !this.photo && !!this.onshop && this.session.now() >= this.session.startsAt && parked(g, s);
    if (on === !!v.ready) return;
    v.ready = on;
    if (!v.offer) {
      const b = (v.offer = document.createElement("button")), d = this.devices[v.id] || "";
      b.className = "h-offer";
      b.type = "button";
      b.innerHTML = `<i>${icon("wrench")}</i><span><small>Kita Works</small><b>Fahrzeug anpassen</b></span><kbd>${d.startsWith("pad") ? "Y" : d === "p2" ? "Enter" : "E"}</kbd>`;
      b.addEventListener("click", () => this.enterShop(v));
      v.box.append(b);
    }
    v.offer.classList.toggle("on", on);
  }
  /* Neue Schäden: Funken, Splitter und Krach an der Stelle, an der es wirklich passiert ist */
  smash(id, car, s, g, dt) {
    const me = this.session.humans.includes(id), sh = Math.sin(s.heading), ch = Math.cos(s.heading), at = (x, z) => [s.x + ch * x + sh * z, s.z - sh * x + ch * z];
    for (const { d, more } of car.crash.set(s.dents)) {
      const [x, z] = at(d[0] / 100, d[1] / 100), a = (d[2] * Math.PI) / 180 + s.heading, v = clamp(more / 90, 0.4, 3.2), big = d[3] > 150;
      this.fx.sparks(x, g.y + 0.5, z, Math.round(8 + v * 9), Math.sin(a), Math.cos(a), 2 + v);
      if (more > 45) this.debris.burst(x, g.y + 0.6, z, s.vx * 0.3 + Math.sin(a) * v, s.vz * 0.3 + Math.cos(a) * v, Math.round(6 + v * 9), [car.look.paint, "#141416", big ? "#cfdde0" : "#141416", car.look.paint, "#8b8e92"], g.y);
      for (let i = 0; i < v * 3; i++) this.fx.puff(x, g.y + 0.5, z, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, 0.5, 0.9, 0.7, DUST);
      this.sounds.get(id)?.cs.crunch?.(clamp(more / 260, 0.15, 1), big);
      if (me) this.views.find((e) => e.id === id)?.fix?.show();
    }
    // Kühler undicht: Dampf aus dem Motorraum, bei schwerem Schaden dunkler Rauch
    const hot = car.crash.front;
    if (hot > 0.2 && dt && (car.steam = (car.steam || 0) - dt) < 0) {
      car.steam = hot > 0.32 ? 0.07 : 0.16;
      const [x, z] = at((Math.random() - 0.5) * 0.7, car.model.id === "lp770" ? 1.7 : 1.45);
      this.fx.puff(x, g.y + 0.85, z, s.vx * 0.6 + (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.6, s.vz * 0.6 + (Math.random() - 0.5) * 0.4, 0.28 + hot * 0.5, 1.1 + hot * 1.6, 0.9, hot > 0.36 ? SOOT : null);
    }
  }
  /* Kleiner Hinweis nach einem Schaden: verrät die Taste und lässt sich auch antippen */
  fixer(v) {
    const d = this.devices[v.id] || "", b = document.createElement("button"), key = d.startsWith("pad") ? "Y halten" : MAPS[d]?.repair?.[0] ? keyName(MAPS[d].repair[0]) : "";
    let t = 0, on = false;
    b.className = "h-fix";
    b.type = "button";
    b.tabIndex = -1;
    b.innerHTML = `${icon("wrench")}<span>Reparieren</span>${key ? `<kbd>${key}</kbd>` : ""}`;
    b.addEventListener("click", () => this.mend(v));
    v.box.append(b);
    const set = (want) => on !== want && b.classList.toggle("on", (on = want));
    v.fix = { show: () => (t = 8), step: (dt, s) => ((t -= dt), set(t > 0 && !!s.dents?.length && !this.shop && !v.ready)) };
  }
  mend(v) {
    const s = this.session.cars.get(v.id);
    if (!s?.dents?.length) return;
    this.session.repair(v.id);
    audio.playUi("repair");
    v.hud.note("Wie neu", 1400);
  }
  // Online steigen Leute während der Fahrt ein und aus
  crew() {
    const S = this.session;
    for (const id of [...this.cars.keys()]) if (!S.cars.has(id)) this.remove(id);
    this.coming ??= new Set();
    for (const e of S.roster)
      if (this.cars.has(e.id)) {
        // Jemand kommt umgebaut aus der Werkstatt
        const car = this.cars.get(e.id);
        car.entry = e;
        if (this.worn !== S.dressed && this.shop?.id !== e.id && Object.keys(e.look).some((k) => e.look[k] !== car.look[k])) this.dress(e.id, e.look);
      } else if (!this.coming.has(e.id)) {
        this.coming.add(e.id);
        this.model(e).then((m) => !this.dead && S.cars.has(e.id) && !this.cars.has(e.id) && this.add(e, m), () => {}).finally(() => this.coming.delete(e.id));
      }
    this.worn = S.dressed;
  }
  async load() {
    const S = this.session, q = this.gfx.q, n = S.humans.length, r = this.gfx.renderer;
    await S.first;
    // Alle Modelle vorab, damit beim Losfahren nichts nachlädt
    let got = 0;
    await Promise.all(S.roster.map((e) => this.model(e).then(() => this.onload?.(0.08 + (0.52 * ++got) / S.roster.length))));
    if (this.dead) return;
    await pause();
    const scene = (this.scene = new THREE.Scene());
    this.sceneQuality = q;
    this.hour = this.opt?.time ?? -1;
    this.potato = this.gfx.potato;
    this.world = buildWorld(scene, S.track, P, q, this.hour, this.potato);
    this.light();
    this.onload?.(0.78);
    await pause();
    if (this.dead) return;
    this.fx = new Effects(scene, this.world.mood, q, this.opt?.smoke ?? 1);
    this.debris = new Debris(scene);
    if (S.track.lot?.city) {
      this.curbside = (S.track.parked || []).filter((p) => !p.tuner);
      this.lots = new Parked(scene, S.track.parked || [], q, this.potato);
      await Promise.all([(this.traffic = new Traffic(scene, q, this.potato)).load(this.base), this.lots.load(this.base).catch((e) => console.warn("Parkende Autos:", e))]);
    }
    if (S.track.lot?.city?.garage) this.bay = new Bay(scene, S.track.lot.city.garage);
    this.chart = chart(S.track, !this.potato && q > 0);
    if (n === 1) this.trail = new Trail(scene, (x, z, ti) => (this.world.H.xz ? this.world.H.xz(x, z) : this.world.H.road(P.nearest(S.track, x, z, ti).at)));
    if (this.world.cones) this.cones = new Cones(scene, this.world.cones, q > 0);
    for (const e of S.roster) this.add(e, await this.model(e));
    const rects = LAYOUT[n] || LAYOUT[4], tall = innerHeight > innerWidth;
    this.views = S.humans.map((id, i) => {
      const rect = n === 2 && tall ? [0, i * 0.5, 1, 0.5] : rects[i], cam = new ChaseCam(this.camera || 0, this.opt?.cam), box = document.createElement("div");
      cam.walls = (S.track.lot?.islands || []).filter((e) => !e[5] || ["city", "homes", "tower", "shop"].includes(e[5].kind));
      // Häuser der Stadt stehen schräg: Mitte, halbe Maße und Richtung
      cam.blocks = (S.track.lot?.city?.plots || []).filter((p) => !p.r && p.kind !== "pump").flatMap((p) => p.garage?.walls || [p]); // in die Werkstatt darf auch die Kamera, dort zählen nur die Wände
      box.className = "view";
      box.style.cssText = `left:${rect[0] * 100}%;top:${rect[1] * 100}%;width:${rect[2] * 100}%;height:${rect[3] * 100}%`;
      this.root.append(box);
      const hud = new Hud(box, S, id, { small: n > 1, name: n > 1 ? S.roster.find((e) => e.id === id).name : "", best: i ? 0 : this.best, help: this.help, opt: this.opt, chart: this.chart, guide: this.guide, onmap: () => this.onmap?.() });
      hud.onbest = (v) => (audio.playUi("lap"), i === 0 && this.onbest?.(v));
      return {
        id, cam, hud, box, rect, scene, minScale: q > 0 ? 0.8 : 0.5, camera: cam.camera, li: LIGHT.head | (S.roster.find((e) => e.id === id)?.look?.strobe ? LIGHT.strobe : 0),
        before: () => {
          const s = S.cars.get(id), y = this.ground(s).y;
          this.world.follow(s.x, y, s.z);
          for (const [cid, c] of this.cars) {
            // Geteilter Bildschirm: jede Ansicht zeichnet nur die Autos in ihrer Nähe in voller Güte
            if (n > 1) c.setFar(cid !== id && cam.camera.position.distanceTo(c.group.position) > this.reach() * 0.35);
            // Vom Fahrersitz aus soll das Licht unter dem Auto nicht durch den Boden scheinen
            if (c.neon) c.neon.visible = !!c.look.glow && !c.neonOff && !(cid === id && cam.mode === 3);
            if (!c.tag) continue;
            const d = c.group.position.distanceTo(cam.camera.position), k = clamp(d * 0.03, 0.24, 1.9);
            c.tag.visible = cid !== id && d > 6 && d < 75;
            c.tag.scale.set(k * 6, k, 1);
            c.tag.position.y = 1.62 + k * 0.6;
          }
        },
      };
    });
    this.views.forEach((v) => this.fixer(v));
    this.step(0, true);
    this.gfx.views = this.views;
    this.onload?.(0.88);
    if (r.compileAsync) await r.compileAsync(scene, this.views[0].camera).catch(() => {});
    if (this.dead) return;
    this.onload?.(0.96);
    await pause();
    if (this.dead) return;
    this.gfx.render(0); // Texturen vor dem Losfahren hochladen
    this.ready = true;
  }
  /* Spiegelbild des Himmels passend zur Uhrzeit. Im Potato-Modus spiegelt nichts. */
  light() {
    const L = this.world.mood, old = this.env;
    this.gfx.renderer.toneMappingExposure = L.exposure;
    this.env = this.gfx.potato ? null : makeRaceEnv(this.gfx.renderer, L, this.gfx.q);
    this.scene.environment = this.env?.background.texture || null;
    this.scene.environmentIntensity = L.envI;
    for (const c of this.cars.values()) {
      c.daylight = !L.lit;
      if (old?.vehicle) for (const m of Object.values(c.mats)) if (m.envMap === old.vehicle.texture) m.envMap = this.env?.vehicle?.texture || null;
    }
    old?.vehicle?.dispose();
    old?.background.dispose();
  }
  /* Uhrzeit während der Fahrt umstellen */
  setTime(hour) {
    this.wantHour = hour;
  }
  // Beim Ziehen am Regler höchstens ein paar Mal je Sekunde, der Himmel wird jedes Mal neu gemalt
  dial() {
    const hour = this.wantHour ?? this.hour, t = performance.now();
    if (hour === this.hour || t < (this.nextDial || 0)) return;
    this.nextDial = t + 110;
    this.hour = hour;
    this.world.setTime(hour);
    this.light();
    this.fx.light(this.world.mood);
  }
  /* Was man vom Verkehr hört: das nächste Auto rauscht vorbei, die nächste Hupe hupt */
  street(dt) {
    const S = this.session, e = S.cars.get(S.humans[0]);
    if (!e || !audio.ctx || !audio.ready) return;
    const cam = this.views[0].camera, sideX = cam.matrixWorld.elements[0], sideZ = cam.matrixWorld.elements[2];
    let pass = 0, pan = 0, horn = null, best = 46;
    for (const c of S.traffic) {
      const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz);
      const v = (Math.min(1, c.v / 14) * clamp(1 - d / 34, 0, 1) ** 2) || 0;
      if (v > pass) (pass = v), (pan = (dx * sideX + dz * sideZ) / (d + 4));
      if (c.flags & 16 && d < best) (best = d), (horn = { v: clamp(1 - d / 60, 0, 1) ** 1.6, pan: (dx * sideX + dz * sideZ) / (d + 4), low: ((c.id >> 3) & 7) === 4 });
    }
    audio.street(pass, pan, horn, this.views[0].cam.mode === 3);
  }
  ground(s) {
    const n = P.nearest(this.session.track, s.x, s.z, s.ti), H = this.world.H;
    if (H.xz) {
      // Offene Karte mit Höhen: unter Vorder- und Hinterachse messen
      const sh = Math.sin(s.heading) * 1.3, ch = Math.cos(s.heading) * 1.3, f = H.xz(s.x + sh, s.z + ch), r = H.xz(s.x - sh, s.z - ch);
      return { y: (f + r) / 2, slope: (f - r) / 2.6, angle: s.heading, side: n.side };
    }
    return { y: H.road(n.at), slope: H.slope(n.at), angle: n.angle, side: n.side };
  }
  sound(id, s, c, dt, dist) {
    // Rückwärts ist das Bremspedal das Gas: der Motor zieht dann genauso wie vorwärts
    const S = this.session, me = S.humans.includes(id), along = s.vx * Math.sin(s.heading) + s.vz * Math.cos(s.heading), back = c.throttle < 0 && along < 0.5 && (s.brake || 0) < 0.1, thr = back ? -c.throttle : Math.max(0, c.throttle);
    // Vor dem Start darf man schon am Gas spielen
    if (S.now() < S.startsAt) {
      const was = this.rev.get(id) || 1000;
      s.rpm = was + (1000 + thr * 6000 - was) * Math.min(1, dt * 5);
      this.rev.set(id, s.rpm);
    }
    if (!audio.ctx || !audio.ready) return;
    let e = this.sounds.get(id);
    if (!e) {
      if (!me && (dist > 50 || this.sounds.size > S.humans.length + 2)) return;
      const model = this.cars.get(id).entry.look.car, { type, pitch } = MOTORS[model] || MOTORS.s15;
      e = { cs: audio.createCarSound({ car: model, look: this.cars.get(id).entry.look, type, pitch: pitch * (me ? 1 : 0.96 + (s.slot % 5) * 0.02) }, { volume: 0 }), shift: s.shiftAt };
      this.sounds.set(id, e);
    }
    if (!me && dist > 90) {
      // Platz für einen näheren Gegner machen
      e.cs.dispose();
      return void this.sounds.delete(id);
    }
    e.cs.setVolume(me ? (S.humans.length > 1 ? 0.65 : 1) : clamp(1 - dist / 55, 0, 1) ** 2 * 0.5);
    const car = this.cars.get(id), view = me && S.humans.length < 2 ? this.views[0] : null, li = s.li ?? 1, M = MOTORS[car.entry.look.car] || MOTORS.s15, { idle } = M, red = P.CARS[s.car].redline;
    e.cs.horn(li & LIGHT.horn && (me || dist < 60));
    if (me && car.ticked) e.cs.relay(car.wasLit);
    const brake = along > -0.5 ? Math.max(s.brake || 0, 0) : 0;
    e.cs.update({
      brake, lock: brake > 0.8 && s.speed > 9 && Math.abs(s.slip) < 0.5, reverse: along < -0.5, slide: s.speed * Math.abs(Math.sin(s.slip)),
      // Die Physik dreht im Stand etwas höher als ein echter Leerlauf: unten auf die echte Drehzahl ziehen
      rpm: s.rpm < 2000 ? idle + (Math.max(0, s.rpm - 1350) / 650) * (2000 - idle) : s.rpm, idleRpm: idle, maxRpm: red, throttle: thr, speed: s.speed,
      slip: clamp((Math.abs(s.slip) - 0.1) * 1.7 * Math.min(1, s.speed / 9) + (s.speed < 8 && s.wheel > 8 ? 0.8 : 0), 0, 1),
      burn: s.speed < 8 && s.wheel > 8 ? Math.min(1, (s.wheel - s.speed) / 14) : 0, inside: view?.cam.mode === 3,
      surface: s.off > 0.5 ? 2 : 0, impact: s.hit * 2, shift: s.shiftAt !== e.shift, limiter: s.rpm > red * 0.987, scrape: s.hit > 0.2 ? Math.min(1, s.speed / 25) : 0,
    }, dt);
    e.shift = s.shiftAt;
  }
  /* Ab dieser Entfernung reicht ein Auto mit weniger Einzelheiten */
  reach() {
    return this.potato ? 13 : [20, 30, 45][this.gfx.q];
  }
  step(dt, first) {
    const S = this.session, controls = {}, mouse = this.input.takeLook();
    // Im Splitscreen gehört die Maus der Ansicht, in der geklickt wurde
    const mx = mouse.x / innerWidth, my = mouse.y / innerHeight, under = this.views.find((v) => mx >= v.rect[0] && mx < v.rect[0] + v.rect[2] && my >= v.rect[1] && my < v.rect[1] + v.rect[3]);
    for (const v of this.views) {
      const c = (controls[v.id] = this.input.read(this.devices[v.id] || "none", dt));
      v.back = c.back;
      v.look = { ...NEUTRAL, ...(v === under ? mouse : null), lx: c.lx, ly: c.ly, center: c.center };
      if (S.paused) continue;
      if (c.act && v.ready) {
        this.enterShop(v);
        c.reset = c.sw.right = false;
      }
      if (this.shop || this.photo) {
        // Solange geschraubt oder fotografiert wird, stehen alle Autos dieses PCs mit angezogener Handbremse
        Object.assign(c, { axis: 0, throttle: 0, tilt: 0, drift: true, reset: false, cam: false, horn: false, sw: {} });
        v.look = NEUTRAL;
        v.back = false;
      }
      if (c.reset && S.now() >= S.startsAt) S.reset(v.id);
      if (c.repair && !this.shop && !this.photo) this.mend(v);
      const was = v.told ?? LIGHT.head, w = c.sw;
      if (w.light) v.li ^= LIGHT.head;
      if (w.high) v.li = (v.li ^ LIGHT.high) | LIGHT.head;
      if (!(v.li & LIGHT.head)) v.li &= ~LIGHT.high;
      // Blinker schließen sich aus, Warnblinker heißt beide
      const both = LIGHT.left | LIGHT.right, turn = v.li & both;
      if (w.left) v.li = (v.li & ~both) | (turn === LIGHT.left ? 0 : LIGHT.left);
      if (w.right) v.li = (v.li & ~both) | (turn === LIGHT.right ? 0 : LIGHT.right);
      if (w.hazard) v.li = turn === both ? v.li & ~both : v.li | both;
      if (w.strobe) v.li ^= LIGHT.strobe;
      if (w.dark) v.li ^= LIGHT.dark;
      v.li = c.horn ? v.li | LIGHT.horn : v.li & ~LIGHT.horn;
      if (v.li !== was) S.lights?.(v.id, (v.told = v.li));
      if (c.cam) {
        v.cam.mode = (v.cam.mode + 1) % CAM_MODES;
        // Ohne modellierten Innenraum (RX-7, einfache Grafik) gibt es kein Cockpit
        if (v.cam.mode === 3 && !EYES[this.cars.get(v.id)?.model.id]) v.cam.mode = 0;
        this.oncamera?.(v.cam.mode);
      }
    }
    if (S.paused) return;
    this.t += dt;
    S.update(dt, controls);
    this.crew();
    const now = S.now(), list = [], H = this.world.H;
    for (const [id, car] of this.cars) {
      const s = S.cars.get(id), g = this.ground(s);
      s.side = g.side;
      // Eigene Schalter sofort zeigen, nicht erst nach der Antwort des Servers
      const own = this.views.find((v) => v.id === id);
      if (own) (s.li = own.li), (car.seen = own.cam.mode === 3), (car.hand = !!controls[id]?.drift);
      this.smash(id, car, s, g, dt);
      car.update(s, dt, g);
      list.push({ id, s, g, car, look: car.entry.look, c: controls[id] || { throttle: s.brake > 0.1 ? -s.brake : s.ax > 0.6 ? 1 : 0.3 } });
    }
    if (!first)
      for (const { id, s, c, car } of list) {
        this.fx.car(car, s, dt, H.xz || ((x, z) => H.road(P.nearest(S.track, x, z, s.ti).at)), Math.max(0, c.throttle), now);
        this.sound(id, s, c, dt, Math.min(...S.humans.map((h) => Math.hypot(S.cars.get(h).x - s.x, S.cars.get(h).z - s.z))));
      }
    this.fx.update(dt);
    this.debris.update(dt);
    for (const v of this.views) {
      const e = list.find((l) => l.id === v.id);
      if (!e) continue;
      this.offerShop(v, e.s);
      v.fix.step(dt, e.s);
      v.cam.update(e.s, dt, e.g, (S.startsAt - now) / 1000, v.back, v.look, e.car);
      if (dt && (Math.abs(e.s.slip) > 0.2 && e.s.speed > 6 || e.s.hit > 2 || (e.s.brake > 0.9 && e.s.wheel > 7 && e.s.speed < 4)) && (v.rum = (v.rum || 0) - dt) < 0) (v.rum = 0.1), this.input.rumble(this.devices[v.id] || "none", e.s.hit > 2 ? 0.9 : 0.08, e.s.hit > 2 ? 0.8 : 0.18 + Math.abs(e.s.slip) * 0.25);
      v.hud.update(dt, e.s, list, v.camera, (o) => {
        const c = v.camera.position, dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || 1;
        return v.cam.room(c, dx / d, dz / d, d) >= 1;
      });
      if (this.guide.goal) {
        const w = this.guide.follow(v.id, e.s);
        if (v === this.views[0]) this.trail?.update(w, e.s, this.opt?.path !== false, this.world.mood.lit);
        if (w.left < 16) this.guide.set(null), v.hud.note("Ziel erreicht", 2200);
      } else if (v === this.views[0]) this.trail?.update(null);
      if (dt && v === this.views[0] && now >= S.startsAt) this.onstat?.(dt, e.s, e.look.car, S.info(v.id)?.score || 0);
    }
    for (const v of this.views) v.cam.camera.far = this.potato ? 420 : 2600;
    // Andere Autos ab einer gewissen Entfernung einfacher zeichnen; kleiner Puffer, damit nichts hin und her springt
    if (this.views.length === 1) for (const c of this.cars.values()) c.setFar(this.views[0].camera.position.distanceTo(c.group.position) > this.reach() + (c.isFar ? -2 : 2));
    this.cones?.update(dt, list.map((l) => l.s));
    this.bay?.update(dt, Math.min(...S.humans.map((h) => Math.hypot(S.cars.get(h).x - this.bay.at.x, S.cars.get(h).z - this.bay.at.z))), this.views.some((v) => v.ready), !!this.shop);
    if (this.traffic) {
      const cams = this.views.map((v) => v.camera);
      this.traffic.update(dt, this.curbside.length ? [...S.traffic, ...this.curbside] : S.traffic, cams, H.xz, this.world.mood.lit);
      this.lots.update(cams, H.xz);
      if (!first) this.street(dt);
    }
    this.world.update(this.t, this.views[0].camera);
  }
  // Nur die Darstellung wechseln. Physik, Session, Kamera und Punkte bleiben bestehen.
  async refreshQuality() {
    const {q}=this.gfx, S=this.session, request=Symbol();
    this.qualityRequest=request;
    const drivers=S.humans.map(id=>this.cars.get(id)).filter(Boolean);
    const models=await Promise.all(drivers.map(c=>this.model(c.entry)));
    if (this.dead || request!==this.qualityRequest || (this.sceneQuality===q && this.potato===this.gfx.potato)) return;
    const spud=this.gfx.potato!==this.potato, changeDetail=spud || (this.sceneQuality===0)!==(q===0);
    this.potato=this.gfx.potato;
    this.world.dispose();
    if (this.traffic) {
      this.traffic.dispose();
      (this.traffic = new Traffic(this.scene, q, this.potato)).load(this.base).catch(() => {});
      this.lots.dispose();
      (this.lots = new Parked(this.scene, S.track.parked || [], q, this.potato)).load(this.base).catch(() => {});
    }
    this.world=buildWorld(this.scene,S.track,P,q,this.hour,this.potato);
    if(changeDetail) this.light();
    this.world.update(this.t,this.views[0].camera);
    for(const v of this.views) v.minScale=q > 0 ? .8 : .5;
    if(changeDetail) {
      const all=spud ? [...this.cars.values()] : drivers, got=spud ? await Promise.all(all.map(c=>this.model(c.entry))) : models;
      if (this.dead) return;
      all.forEach((car,i)=>{
        const id=car.entry.id,s=S.cars.get(id);
        if(!s || this.cars.get(id)!==car) return;
        this.remove(id);
        this.add(car.entry,got[i]);
        this.cars.get(id).update(s,0,this.ground(s));
      });
    }
    this.sceneQuality=q;
  }
  /* Einstellungen während der Fahrt ändern */
  setOpt(opt) {
    this.opt = opt;
    for (const v of this.views) {
      Object.assign(v.cam.opt, opt.cam);
      v.hud.setOpt(opt.hud);
    }
    for (const c of this.cars.values()) c.strobes = opt.strobes;
    this.setTime(opt.time);
  }
  /* Anhalten und weiterfahren: die Zeit läuft weich aus und wieder an */
  hold(on) {
    this.held = on;
    if (!on) this.session.paused = false;
  }
  frame(dt) {
    if (!this.ready) return;
    this.dial();
    this.pace = clamp((this.pace ?? 1) + (this.held ? -dt / 0.75 : dt / 0.6), 0, 1);
    if (this.held && !this.pace && !this.session.paused) {
      this.session.paused = true;
      this.onhold?.();
    }
    this.step(dt * smooth(0, 1, this.pace));
    this.shop?.frame(dt);
    this.photo?.frame(dt);
    this.adjust(dt);
    this.gfx.render(dt);
  }
  /* Das Auge gewöhnt sich an die helle Werkstatt: drinnen etwas weniger Belichtung, sonst überstrahlt der Lack */
  adjust(dt) {
    const h = (this.hall ??= this.session.track.lot?.city?.plots.find((p) => p.garage) || false);
    if (!h) return;
    const s = this.session.cars.get(this.shop?.id || this.session.humans[0]), dx = s.x - h.x, dz = s.z - h.z;
    const within = (this.shop || this.views.length === 1) && Math.abs(dx * h.tx + dz * h.tz) < h.w && Math.abs(dz * h.tx - dx * h.tz) < h.d, was = this.dimmed ?? 1;
    this.dimmed = was + ((within ? 0.6 : 1) - was) * (1 - Math.exp(-dt * 3));
    this.gfx.renderer.toneMappingExposure = this.world.mood.exposure * this.dimmed;
  }
  dispose() {
    this.dead = true;
    this.ready = false;
    this.leaveShop();
    this.photo?.close();
    this.gfx.views = [];
    for (const id of [...this.cars.keys()]) this.remove(id);
    for (const v of this.views) (v.hud.dispose(), v.box.remove());
    this.fx?.dispose();
    this.cones?.dispose();
    this.debris?.dispose();
    this.bay?.dispose();
    this.traffic?.dispose();
    this.lots?.dispose();
    this.trail?.dispose();
    this.world?.dispose();
    this.env?.vehicle?.dispose();
    this.env?.background.dispose();
    this.session.dispose();
  }
}

// Kurz Luft lassen, damit der Ladebalken weiterläuft
const pause = () => new Promise((ok) => setTimeout(ok, 0));

/* Name über dem Auto: klein, dunkel hinterlegt, auf jede Entfernung gleich gut lesbar */
function nameTag(name) {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 128;
  const g = c.getContext("2d");
  g.font = `600 62px "IBM Plex Sans",sans-serif`;
  const w = Math.min(740, g.measureText(name).width + 64);
  g.fillStyle = "rgba(20,12,10,.62)";
  g.beginPath();
  g.roundRect(384 - w / 2, 16, w, 96, 34);
  g.fill();
  g.fillStyle = "#f6ead9";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(name, 384, 67, 690);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false }));
  s.scale.set(1.8, 0.3, 1);
  s.position.y = 1.8;
  s.renderOrder = 6;
  return s;
}
