/* Kita Works: die Werkstatt in Midori City. Man bleibt in der echten Welt und beim selben Auto, nur die Kamera fährt herum.
   Nach außen dieselben Griffe wie die Garage (setLook, aim, sit, open …), damit dieselbe Oberfläche beide bedient. */
import * as THREE from "three";
import { SHOTS } from "./garage.js";
import { EYES } from "./car.js";
const { LIGHT } = window.GiGDriftTune, { clamp } = THREE.MathUtils;
const NEAR = 2.3, FAR = 8.5, FOV = 40;

/* Steht das Auto ganz in der Arbeitszone und praktisch still? box = halbe Maße des Autos [Breite, Länge] */
export function parked(garage, s, box = [0.95, 2.3]) {
  const z = garage.zone, dx = s.x - z.center[0], dz = s.z - z.center[1];
  if (Math.abs(dx) + Math.abs(dz) > 12 || s.speed > 5 / 3.6) return false;
  const cross = [Math.cos(z.heading), -Math.sin(z.heading)], long = [Math.sin(z.heading), Math.cos(z.heading)], sh = Math.sin(s.heading), ch = Math.cos(s.heading);
  for (const u of [-box[0], box[0]])
    for (const v of [-box[1], box[1]]) {
      const x = dx + ch * u + sh * v, y = dz - sh * u + ch * v;
      if (Math.abs(x * cross[0] + y * cross[1]) > z.halfWidth || Math.abs(x * long[0] + y * long[1]) > z.halfLength) return false;
    }
  return true;
}

export class Shop {
  constructor(race, view) {
    this.race = race;
    this.view = view;
    this.id = view.id;
    this.hall = race.session.track.lot.city.plots.find((p) => p.garage);
    this.floor = race.session.track.lot.city.garage.floor;
    this.was = view.li;
    this.cur = { ...SHOTS.garage };
    this.move = { yaw: 0, pitch: 0, zoom: 0 };
    this.head = { yaw: 0, pitch: -0.24 };
    this.opened = {};
    this.focus = "";
    this.inside = false;
    this.in = this.t = 0;
    this.sens = race.opt?.garage || 1;
    this.camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.05, 2600);
    // Beginnt dort, wo die Fahrkamera stand, und schwenkt weich herum
    this.from = { p: view.camera.position.clone(), q: view.camera.quaternion.clone(), fov: view.camera.fov };
    race.gfx.views = [{ scene: race.scene, camera: this.camera, rect: [0, 0, 1, 1], minScale: view.minScale, before: () => {
      for (const [id, c] of race.cars) {
        if (race.views.length > 1) c.setFar(id !== this.id && this.camera.position.distanceTo(c.group.position) > race.reach() * 0.35);
        if (c.tag) c.tag.visible = false;
      }
    } }];
    for (const v of race.views) v.box.style.visibility = "hidden";
    this.bind(race.gfx.canvas);
  }
  get car() {
    return this.race.cars.get(this.id);
  }
  get look() {
    return this.car.look;
  }
  get li() {
    return this.view.li;
  }
  set li(v) {
    this.view.li = v;
  }
  get lights() {
    return !!(this.li & LIGHT.head);
  }
  light(on) {
    this.li = on ? this.li | LIGHT.head : this.li & ~(LIGHT.head | LIGHT.high);
  }
  has(name) {
    return !!this.car?.flaps[name];
  }
  open(names, on) {
    for (const n of names) (this.opened[n] = on), this.car?.open(n, on);
  }
  sit(on) {
    this.inside = on;
    this.head = { yaw: 0, pitch: -0.24 };
  }
  aim(name) {
    if (this.focus === name) return;
    this.focus = name;
    this.sit(false);
    const S = SHOTS[name] || SHOTS.garage, now = this.cur.yaw + this.move.yaw;
    this.cur.yaw = S.yaw + Math.atan2(Math.sin(now - S.yaw), Math.cos(now - S.yaw));
    this.cur.pitch += this.move.pitch;
    this.cur.dist += this.move.zoom;
    this.move = { yaw: 0, pitch: 0, zoom: 0 };
  }
  async setLook(l) {
    this.race.dress(this.id, l);
  }
  bind(c) {
    this.ac = new AbortController();
    const o = { signal: this.ac.signal }, at = new Map();
    let pinch = 0;
    const zoom = (d) => {
      const D = (SHOTS[this.focus] || SHOTS.garage).dist;
      this.move.zoom = clamp(this.move.zoom + d, Math.min(0, NEAR - D), FAR - D);
    };
    c.addEventListener("pointerdown", (e) => (at.set(e.pointerId, [e.clientX, e.clientY]), c.setPointerCapture(e.pointerId), (pinch = 0)), o);
    c.addEventListener("pointermove", (e) => {
      const p = at.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1], k = 0.0034 * this.sens;
      at.set(e.pointerId, [e.clientX, e.clientY]);
      if (at.size > 1) {
        const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom((pinch - d) * 0.012);
        pinch = d;
      } else if (this.inside) {
        this.head.yaw = clamp(this.head.yaw - dx * k * 0.5, -2.4, 2.4);
        this.head.pitch = clamp(this.head.pitch - dy * k * 0.4, -1, 0.7);
      } else {
        this.move.yaw -= dx * k;
        this.move.pitch = clamp(this.move.pitch + dy * k * 0.8, 0.02 - this.cur.pitch, 1.1 - this.cur.pitch);
      }
    }, o);
    for (const n of ["pointerup", "pointercancel"]) c.addEventListener(n, (e) => (at.delete(e.pointerId), (pinch = 0)), o);
    c.addEventListener("wheel", (e) => (e.preventDefault(), this.inside || zoom(clamp(e.deltaY, -120, 120) * 0.006)), { ...o, passive: false });
  }
  frame(dt) {
    const car = this.car;
    if (!car) return;
    this.t += dt;
    car.moveFlaps(dt);
    const S = SHOTS[this.focus] || SHOTS.garage, k = 1 - Math.exp(-dt * 3.2), m = this.move, c = this.camera, { w, h } = this.race.gfx, wide = w > 820 && w > h;
    for (const n in S) this.cur[n] += (S[n] - this.cur[n]) * k;
    this.in += (this.inside - this.in) * (1 - Math.exp(-dt * 6));
    const C = this.cur, yaw = C.yaw + m.yaw, pitch = clamp(C.pitch + m.pitch, 0.02, 1.1), dist = (C.dist + m.zoom) * (wide ? Math.max(0.86, 1.4 / (w / h)) : 1.2), cp = Math.cos(pitch);
    car.group.updateWorldMatrix(true, false);
    const M = car.group.matrixWorld, pos = new THREE.Vector3(C.x + Math.sin(yaw) * cp * dist, C.y + Math.sin(pitch) * dist, C.z + Math.cos(yaw) * cp * dist).applyMatrix4(M), aim = new THREE.Vector3(C.x, C.y, C.z).applyMatrix4(M);
    // In der Halle bleiben: nicht durch Wände, Dach oder Boden
    const b = this.hall, dx = pos.x - b.x, dz = pos.z - b.z, u = clamp(dx * b.tx + dz * b.tz, 0.75 - b.w, b.w - 0.75), v = clamp(dz * b.tx - dx * b.tz, 0.75 - b.d, b.d - 0.55);
    pos.set(b.x + b.tx * u - b.tz * v, clamp(pos.y, this.floor + 0.2, this.floor + 4.3), b.z + b.tz * u + b.tx * v);
    if (this.in > 0.002) {
      const eye = new THREE.Vector3(...(EYES[this.look.car] || EYES.s15)), H = this.head, hc = Math.cos(H.pitch);
      const to = new THREE.Vector3(Math.sin(H.yaw) * hc, Math.sin(H.pitch), Math.cos(H.yaw) * hc).multiplyScalar(2).add(eye).applyMatrix4(car.body.matrixWorld);
      pos.lerp(eye.applyMatrix4(car.body.matrixWorld), this.in);
      aim.lerp(to, this.in);
    }
    c.position.copy(pos);
    c.lookAt(aim);
    let fov = FOV + 28 * this.in;
    // Einfahrt: in einer Sekunde vom Platz hinter dem Auto herüber
    const e = clamp(this.t / 1, 0, 1), s = 1 - e * e * (3 - 2 * e);
    if (s > 0) {
      c.position.lerp(this.from.p, s);
      c.quaternion.slerp(this.from.q, s);
      fov += (this.from.fov - fov) * s;
    }
    c.fov = fov;
    if (wide) c.setViewOffset(w, h, -w * 0.16 * (1 - s), 0, w, h);
    else c.setViewOffset(w, h, 0, h * 0.27 * (1 - s), w, h);
  }
  /* Alles wieder zu, Schalter wie vorher, zurück zur Fahrkamera */
  close() {
    const car = this.car, { LIGHT: L } = window.GiGDriftTune;
    this.ac.abort();
    if (car) {
      for (const n in this.opened) car.open(n, false);
      car.moveFlaps(9);
      this.li = (this.was & ~L.strobe) | (car.look.strobe ? this.was & L.strobe || L.strobe : 0);
    }
    for (const v of this.race.views) v.box.style.visibility = "";
    this.race.gfx.views = this.race.views;
  }
}
