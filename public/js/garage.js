/* Garage und Menühintergrund: das eigene Auto zum Ansehen. Drehen, heranzoomen, Klappen öffnen, einsteigen. */
import * as THREE from "three";
import { canvasTex, makeEnv } from "./world.js";
import { Backdrop } from "./backdrop.js";
import { Car, loadCar, loadHandy, loadKit, loadPiece, defaultLook, EYES, hasStrobe, BAY_FLASH } from "./car.js";
import { recall, keep } from "./pics.js";
import { steerWheel } from "./steer.js";

const { LIGHT } = window.GiGDriftTune;

/* Die Sonne: ein großes Leuchtschild, das fest am Platz steht. Man fährt mit der Kamera daran vorbei,
   von hinten sieht man Rahmen und Streben. */
function sunSign(q) {
  const g = new THREE.Group(), R = 7.4;
  const face = canvasTex(1024, 1024, (c, w, h) => {
    const l = c.createLinearGradient(0, 0, 0, h);
    l.addColorStop(0, "#f2683c");
    l.addColorStop(0.55, "#dd3b22");
    l.addColorStop(1, "#8e1d14");
    c.fillStyle = l;
    c.fillRect(0, 0, w, h);
    // Lamellen, die nach unten breiter werden
    c.fillStyle = "rgba(60,8,5,.9)";
    for (let i = 0, y = h * 0.6; i < 7; i++, y += h * 0.062) c.fillRect(0, y, w, 5 + i * 5);
    c.fillStyle = "rgba(90,14,8,.42)";
    c.font = `900 560px "Yu Gothic UI","Yu Gothic","Hiragino Sans","Noto Sans JP","Meiryo",sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("走", w / 2, h * 0.36);
  });
  const glow = new THREE.MeshBasicMaterial({ map: face, fog: false, toneMapped: false }), dark = new THREE.MeshStandardMaterial({ color: 0x1a100d, roughness: 0.7, metalness: 0.4, fog: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 96), glow), back = new THREE.Mesh(new THREE.CircleGeometry(R, 64).rotateY(Math.PI), dark), rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.5, 96, 1, true).rotateX(Math.PI / 2), dark);
  back.position.z = -0.42;
  rim.position.z = -0.2;
  const tube = new THREE.Mesh(new THREE.TorusGeometry(R + 0.12, 0.055, 8, q ? 140 : 72), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a52).multiplyScalar(2.2), fog: false }));
  tube.position.z = 0.1;
  g.add(disc, back, rim, tube);
  for (const x of [-4.6, 4.6]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7, 0.22), dark);
    p.position.set(x, -5, -0.75);
    g.add(p);
  }
  // Steht der Ansicht gegenüber, mit der die Garage aufgeht
  const a = 0.78;
  g.position.set(-Math.sin(a) * 17, 5.2, -Math.cos(a) * 17);
  g.rotation.y = a;
  return g;
}

/* Kamerafahrten: yaw 0 = von vorn, Mitte (x, y, z) am Auto */
export const SHOTS = {
  home: { yaw: 0.52, pitch: 0.09, dist: 7.6, x: 0, y: 0.62, z: 0 },
  race: { yaw: 0.62, pitch: 0.12, dist: 8.2, x: 0, y: 0.7, z: 0 },
  pick: { yaw: 0.62, pitch: 0.1, dist: 7.4, x: 0, y: 0.6, z: 0 },
  garage: { yaw: 0.85, pitch: 0.14, dist: 7.8, x: 0, y: 0.6, z: 0 },
  rim: { yaw: 1.2, pitch: 0.07, dist: 4, x: 0.6, y: 0.4, z: 1 },
  stance: { yaw: 0.42, pitch: 0.03, dist: 6.2, x: 0, y: 0.5, z: 0.4 },
  front: { yaw: 0.6, pitch: 0.1, dist: 4.5, x: 0.1, y: 0.38, z: 1.7 },
  canards: { yaw: 0.8, pitch: 0.08, dist: 3.4, x: 0.5, y: 0.4, z: 1.8 },
  side: { yaw: 1.28, pitch: 0.1, dist: 5.6, x: 0.5, y: 0.4, z: 0 },
  wing: { yaw: 2.45, pitch: 0.2, dist: 5.2, x: 0, y: 0.85, z: -1.6 },
  rear: { yaw: 2.75, pitch: 0.06, dist: 3.9, x: 0, y: 0.36, z: -2 },
  exhaust: { yaw: 2.72, pitch: 0.08, dist: 3, x: 0.25, y: 0.3, z: -2.1 },
  tow: { yaw: 0.42, pitch: 0.12, dist: 3.4, x: 0.1, y: 0.4, z: 2 },
  banner: { yaw: 0.28, pitch: 0.22, dist: 4.4, x: 0, y: 1, z: 0.6 },
  flare: { yaw: 1.05, pitch: 0.12, dist: 5, x: 0.4, y: 0.45, z: 0.5 },
  roof: { yaw: 0.75, pitch: 0.34, dist: 5.4, x: 0, y: 1.1, z: -0.1 },
  louver: { yaw: 2.6, pitch: 0.5, dist: 4.6, x: 0, y: 1, z: -1.2 },
  hood: { yaw: 0.45, pitch: 0.42, dist: 5, x: 0, y: 0.7, z: 1.2 },
  trunk: { yaw: 2.65, pitch: 0.4, dist: 4.8, x: 0, y: 0.8, z: -1.6 },
  effect: { yaw: 2.5, pitch: 0.12, dist: 7, x: 0, y: 0.6, z: -0.6 },
  light: { yaw: 0.5, pitch: 0.1, dist: 6, x: 0, y: 0.5, z: 0.8 },
  plate: { yaw: 2.98, pitch: 0.1, dist: 2.7, x: 0, y: 0.45, z: -2.1 },
};
/* Nahaufnahmen für die Vorschaubilder. wheel = Mitte liegt auf dem Vorderrad */
const CLOSE = {
  tint: { yaw: 1.2, pitch: 0.16, dist: 3.9, x: 0, y: 1.02, z: -0.3 },
  tail: { yaw: 2.6, pitch: 0.1, dist: 3.4, x: 0.25, y: 0.62, z: -1.9 },
  tyre: { yaw: 1.3, pitch: 0.05, dist: 2.2, x: 0.7, y: 0.31, z: 0, wheel: true },
  hood: { ...SHOTS.hood, dist: 4.6 }, trunk: { ...SHOTS.trunk, dist: 4.6 }, plate: { ...SHOTS.plate, dist: 2.5 }, stance: { ...SHOTS.stance, yaw: 1.05, dist: 7.6, x: 0, y: 0.55, z: 0 },
  wing: { ...SHOTS.wing, dist: 4.4 }, front: { ...SHOTS.front, dist: 4.2 }, side: { ...SHOTS.side, dist: 5 }, roof: { ...SHOTS.roof, dist: 4.8 }, rear: { ...SHOTS.rear, dist: 4.6 }, canards: { ...SHOTS.canards, dist: 4 }, louver: { ...SHOTS.louver, dist: 5.4 },
};
const NEAR = 2.3, FAR = 10, { clamp } = THREE.MathUtils, FOV = 34;

export class Garage {
  constructor(gfx, look) {
    this.gfx = gfx;
    this.look = look;
    this.shot = "home";
    this.move = { yaw: 0, pitch: 0, zoom: 0 }; // Verschiebung gegenüber der Grundeinstellung
    this.vel = { yaw: 0, pitch: 0 }; // Nachlauf in Bogenmaß pro Sekunde
    this.sens = 1;
    this.focus = ""; // Kamera auf ein Teil, sonst gilt shot
    this.li = 0; // Schalterstellung wie beim Fahren
    this.dim = 0; // Saallicht 0…1, wird beim Autowechsel abgedunkelt
    this.h = 0.06;
    this.hv = 0;
    this.todo = [];
    this.pics = new Map();
    this.zoomed = 0;
    this.inside = false;
    this.in = 0;
    this.head = { yaw: 0, pitch: -0.24 };
    this.opened = {};
    this.lights = false;
    this.idle = 0;
    this.t = 0;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x140c0a);
    s.fog = new THREE.Fog(0x140c0a, 11, 30);
    s.environment = this.env = makeEnv(gfx.renderer, "city", true);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
      color: 0x2a1a15, roughness: 0.62, metalness: 0.1,
      roughnessMap: canvasTex(512, 512, (g, w, h) => {
        g.fillStyle = "#d0d0d0";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 5000; i++) {
          g.fillStyle = `rgba(${Math.random() * 255},${Math.random() * 255},0,.07)`;
          g.fillRect(Math.random() * w, Math.random() * h, 20 * Math.random(), 2);
        }
      }, { repeat: [8, 8], srgb: false }),
    }));
    floor.receiveShadow = true;
    s.add(floor);
    s.add((this.back = new Backdrop(gfx.q)).group);
    s.add((this.sign = sunSign(gfx.q)));
    const key = (this.key = new THREE.SpotLight(0xfff0e0, 30, 24, 0.62, 0.8, 1.6));
    key.position.set(3.5, 7, 3);
    key.castShadow = gfx.q > 0;
    key.shadow.mapSize.set(2048, 2048);
    // The light and parked car do not move with the menu camera. Reuse its shadow map.
    key.shadow.autoUpdate = false;
    key.shadow.needsUpdate = true;
    this.shadowUntil = 2;
    key.shadow.camera.near = 3;
    key.shadow.camera.far = 14;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    const rim = (this.rimLight = new THREE.SpotLight(0xff7a4a, 18, 24, 0.7, 0.9, 1.6));
    rim.position.set(-5, 4, -5);
    s.add(key, key.target, rim, rim.target, (this.sky = new THREE.HemisphereLight(0xffe2cc, 0x2a1510, 0.4)));
    // Innenraumlicht geht mit den Türen an, die Lampe im Motorraum mit der Haube
    this.cabin = new THREE.PointLight(0xffe6c8, 0, 3.2, 1);
    this.cabin.position.set(0, 0.95, -0.55);
    this.bay = new THREE.PointLight(0xfff2e0, 0, 2.4, 1.6);
    this.bay.position.set(0, 1.35, 1.1);
    s.add(this.cabin, this.bay);
    this.camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.04, 200);
    this.view = { scene: s, camera: this.camera, rect: [0, 0, 1, 1] };
    this.cur = { ...SHOTS.home };
    this.ready = this.load();
    this.bind(gfx.canvas);
  }
  /* Auto laden. Das alte bleibt im gedimmten Licht stehen, bis das neue fertig ist; getauscht wird im Dunkeln. */
  async load() {
    const id = this.look.car, seq = (this.seq = (this.seq || 0) + 1), low = this.gfx.q < 1, late = () => this.dead || seq !== this.seq;
    this.loading = true;
    this.swap = null;
    this.onload?.(0);
    let err;
    // Lässt sich die volle Fassung nicht laden oder nicht zusammenbauen, kommt die nächst einfachere dran
    for (const level of low ? [true, "far"] : [false, true, "far"])
      try {
        const [m] = await Promise.all([loadCar(id, level, undefined, (e) => !late() && e.lengthComputable && this.onload?.(Math.min(0.9, e.loaded / e.total))), loadKit(this.look, low).catch(() => {})]);
        if (late()) return;
        if (this.car?.model === m) {
          this.loading = false;
          this.onload?.(1);
          return void this.car.setLook(this.look);
        }
        // Getauscht wird im Dunkeln, siehe frame()
        if (this.car) await new Promise((ok) => (this.swap = ok));
        this.swap = null;
        if (late()) return;
        return this.place(m);
      } catch (e) {
        console.error("Garage:", id, level, e);
        if (late()) return;
        err ??= e;
      }
    this.loading = false;
    this.onload?.(1);
    throw err;
  }
  /* Neues Auto hinstellen. Erst wenn es fertig gebaut ist, geht das alte weg: nie steht die Garage leer. */
  place(m) {
    const make = (look) => new Car(m, look, this.gfx.q, undefined, null, true, this.gfx.potato);
    let c;
    try {
      c = make(this.look);
    } catch (e) {
      console.error("Tuning lässt sich nicht anbauen:", e);
      c = make(defaultLook(this.look.car));
    }
    this.loading = false;
    this.car?.dispose();
    this.car = c;
    c.lazy = 2.6; // in Ruhe sieht man die Lampen hochglimmen
    c.lamps(0, 0, this.lights ? 1 : 0);
    c.turn(0.38);
    for (const n in this.opened) c.open(n, this.opened[n]);
    c.moveFlaps(9);
    this.scene.add(c.group);
    this.shadowUntil = this.t + 2;
    this.h = c.look.lift / 100 + 0.05;
    this.hv = 0;
    this.onload?.(1);
    this.oncar?.();
  }
  /* Kamera zu einem Teil fahren, auf dem kürzesten Weg */
  aim(name) {
    if (this.focus === name) return;
    this.focus = name;
    this.sit(false);
    const S = SHOTS[name] || SHOTS[this.shot], now = this.cur.yaw + this.move.yaw;
    this.cur.yaw = S.yaw + Math.atan2(Math.sin(now - S.yaw), Math.cos(now - S.yaw));
    this.cur.pitch += this.move.pitch;
    this.cur.dist += this.zoomed;
    this.move.yaw = this.move.pitch = this.move.zoom = this.zoomed = this.vel.yaw = this.vel.pitch = 0;
    this.idle = 0;
  }
  base() {
    return SHOTS[this.focus] || SHOTS[this.shot] || SHOTS.home;
  }
  get free() {
    return this.shot === "garage" || this.shot === "pick";
  }
  /* Kleine Vorschaubilder, gezeichnet mit demselben Auto-Lack. want = [[Schlüssel, Art, Name], …].
     Reihenfolge: aus dem Speicher, vom Gerät, sonst neu gezeichnet. */
  async thumbs(want, done) {
    this.todo = [];
    this.want = want;
    const has = await Promise.all(want.map(async ([key]) => {
      if (!this.pics.has(key)) {
        const url = await recall(key).catch(() => {});
        if (url) this.pics.set(key, url);
      }
      const url = this.pics.get(key);
      if (url && this.want === want) done(key, url);
      return !!url;
    }));
    const car = this.car, late = () => this.dead || this.want !== want;
    if (!car || late()) return;
    // Alle fehlenden Modelle zugleich holen, gezeichnet wird in der Reihenfolge, in der sie ankommen
    await Promise.all(want.map(async ([key, kind, id, shot], i) => {
      if (has[i]) return;
      try {
        if (kind === "car") {
          const [m] = await Promise.all([loadHandy(id.car), loadKit(id, true).catch(() => {})]);
          if (!late()) this.todo.push({ key, kind, id, P: m, done });
          return;
        }
        if (kind === "view") {
          await loadKit(id, !!car.model.low).catch(() => {});
          if (!late() && this.car === car) this.todo.push({ key, kind, id, shot, P: car.model, car, done });
          return;
        }
        if (kind === "steer") return void this.todo.push({ key, kind, id, P: car.model, car, done });
        const P = kind === "wheel" ? (id === "orig" || id === car.model.id ? { parts: car.wheels[0].own } : await loadPiece(kind, id, !!car.model.low)) : await loadPiece("part", car.model.id, false);
        if (!late() && this.car === car) this.todo.push({ key, kind, id, P, car, done });
      } catch { /* ohne Bild bleibt der Name */ }
    }));
  }
  /* Kamera so stellen, dass der ganze Kasten im Bild ist: Ecken messen, Mitte und Abstand danach richten */
  frameBox(box, dir, margin) {
    const L = this.lens, c = box.getCenter(new THREE.Vector3()), T = Math.tan(THREE.MathUtils.degToRad(L.fov / 2)) / margin, fwd = dir.clone().negate();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
    const P = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    let d = 4;
    for (let n = 0; n < 6; n++) {
      d = Math.max(...P.map((p) => {
        const v = p.clone().sub(c);
        return Math.max(Math.abs(v.dot(up)) / T, Math.abs(v.dot(right)) / (T * L.aspect)) - v.dot(fwd);
      }));
      // Nahe Ecken wirken größer: den Blickpunkt in die Mitte der abgebildeten Fläche schieben
      const X = P.map((p) => { const v = p.clone().sub(c), z = d + v.dot(fwd); return [v.dot(right) / z, v.dot(up) / z]; });
      const mid = (k) => (Math.max(...X.map((e) => e[k])) + Math.min(...X.map((e) => e[k]))) / 2;
      c.addScaledVector(right, mid(0) * d).addScaledVector(up, mid(1) * d);
    }
    L.position.copy(c).addScaledVector(dir, d);
    L.lookAt(c);
  }
  /* Während der Fahrt (Werkstatt) läuft frame() nicht: Autowechsel ohne Abblenden durchwinken und Vorschaubilder weiterzeichnen */
  behind(dt) {
    this.t += dt;
    if (this.swap) this.swap(), (this.swap = null);
    if (this.todo.length && this.t >= (this.nextSnap || 0)) this.snap(), (this.nextSnap = this.t + 0.075);
  }
  /* Ein Auto nur für Aufnahmen: es wird für jedes Bild umgezogen statt jedes Mal neu gebaut */
  extra(model, look) {
    const l = { ...look, glow: "", strobe: "" };
    if (this.double?.model !== model) {
      this.double?.dispose();
      const c = (this.double = new Car(model, { ...l, liv: "" }, 1, undefined, null, false));
      c.foilPx = 512;
      c.contact.visible = c.beam.visible = false;
      if (model.low === "far") c.body.traverse((m) => m.userData.role === "glass" && (m.material = c.mats.dark ??= new THREE.MeshStandardMaterial({ color: 0x0b0e10, roughness: 0.12 })));
    }
    this.double.setLook(l);
    return this.double;
  }
  snap() {
    const t = this.todo.shift();
    if (!t || (t.car && t.car !== this.car)) return;
    const whole = t.kind === "car", view = t.kind === "view", W = whole ? 384 : 264, H = whole ? 216 : 182, r = this.gfx.renderer, pr = r.getPixelRatio(), sharp = 2;
    if (!this.studio) {
      const s = (this.studio = new THREE.Scene()), l = new THREE.DirectionalLight(0xfff2e2, 2.6), b = new THREE.DirectionalLight(0xff8a5a, 1.6);
      s.environment = this.env;
      s.environmentIntensity = 0.9;
      l.position.set(2, 3, 2);
      b.position.set(-3, 1, -2);
      s.add(l, b);
      this.lens = new THREE.PerspectiveCamera(26, W / H, 0.05, 60);
    }
    let g, box;
    this.lens.aspect = W / H;
    this.lens.updateProjectionMatrix();
    const place = (dir, b, margin) => this.frameBox(b, dir.normalize(), margin);
    if (whole || view) {
      const one = this.extra(t.P, t.id);
      one.turn(view && CLOSE[t.shot].wheel ? 0 : 0.32);
      one.dt = 1;
      one.lamps(0, 0, 1);
      g = one.group;
      g.updateMatrixWorld(true);
      if (view) {
        const S = CLOSE[t.shot] || CLOSE.front, c = Math.cos(S.pitch), at = new THREE.Vector3(S.x, S.y, S.wheel ? t.P.info.wheels.f.z : S.z);
        this.lens.position.set(Math.sin(S.yaw) * c, Math.sin(S.pitch), Math.cos(S.yaw) * c).multiplyScalar(S.dist).add(at);
        this.lens.lookAt(at);
      } else {
        box = new THREE.Box3();
        for (const o of [one.body, ...one.wheels.map((w) => w.hub)]) box.expandByObject(o);
        place(new THREE.Vector3(1, 0.3, 0.86), box, 1.08);
      }
    } else if (t.kind === "steer") {
      g = new THREE.Group();
      if (t.id.steer) g.add(steerWheel(t.id.steer, t.id.steerC, this.car.wheelAxis));
      else this.car.add(g, t.P.parts.steer);
      if (!g.children.length) return;
      const a = this.car.wheelAxis.clone();
      if (a.z > 0) a.negate();
      place(a.add(new THREE.Vector3(0.28, 0.12, 0)), new THREE.Box3().setFromObject(g), 0.9);
    } else {
      if (t.kind === "wheel") this.car.add((g = new THREE.Group()), t.P.parts);
      else g = this.car.part(t.id, t.P);
      if (!g.children.length) return;
      const back = /^(wing|diffuser|exhaust|louver)/.test(t.id);
      place(t.kind === "wheel" ? new THREE.Vector3(1, 0.12, 0.42) : /^side/.test(t.id) ? new THREE.Vector3(1, 0.3, 0.5) : new THREE.Vector3(0.62, 0.36, back ? -1 : 1), new THREE.Box3().setFromObject(g), t.kind === "wheel" ? 0.9 : 1.06);
    }
    this.studio.add(g);
    // Doppelt so groß gezeichnet und beim Kopieren verkleinert: saubere Kanten auch ohne Kantenglättung
    const G = r.domElement, k = Math.min(sharp, G.width / W, G.height / H), w = (W * k) / pr, h = (H * k) / pr, tone = r.toneMappingExposure;
    r.setRenderTarget(null);
    r.toneMappingExposure = 1;
    r.setScissorTest(true);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setClearColor(t.kind === "steer" ? 0x6a4c40 : 0x2b1a15, 1);
    this.studio.environmentIntensity = t.kind === "steer" || t.shot === "tint" ? 2 : 0.9;
    r.clear();
    r.render(this.studio, this.lens);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.gfx.w, this.gfx.h);
    r.setScissor(0, 0, this.gfx.w, this.gfx.h);
    r.toneMappingExposure = tone;
    const c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = W;
    c.height = H;
    x.imageSmoothingQuality = "high";
    x.drawImage(G, 0, G.height - Math.floor(H * k), Math.floor(W * k), Math.floor(H * k), 0, 0, W, H);
    this.studio.remove(g);
    if (t.kind === "steer" && t.id.steer) g.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
    const url = c.toDataURL("image/webp", 0.86);
    if (this.pics.size > 400) this.pics.clear();
    this.pics.set(t.key, url);
    keep(t.key, url).catch(() => {});
    t.done(t.key, url);
  }
  bind(c) {
    this.ac = new AbortController();
    const o = { signal: this.ac.signal }, at = new Map();
    let pinch = 0;
    c.addEventListener("pointerdown", (e) => {
      if (!this.on) return;
      at.set(e.pointerId, [e.clientX, e.clientY]);
      c.setPointerCapture(e.pointerId);
      pinch = 0;
      this.held = true;
      this.vel.yaw = this.vel.pitch = 0;
    }, o);
    c.addEventListener("pointermove", (e) => {
      const p = at.get(e.pointerId);
      if (!p || !this.on) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      at.set(e.pointerId, [e.clientX, e.clientY]);
      this.idle = 0;
      if (at.size > 1) {
        const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoom((pinch - d) * 0.012);
        pinch = d;
      } else if (this.inside) {
        // Wie der eigene Kopf: Maus nach rechts schaut nach rechts, nach unten schaut nach unten
        this.head.yaw = clamp(this.head.yaw - dx * 0.0017 * this.sens, -2.4, 2.4);
        this.head.pitch = clamp(this.head.pitch - dy * 0.0014 * this.sens, -1, 0.7);
      } else {
        // Das Auto folgt der Maus: so viel Winkel, wie der Zeiger auf dem Blech zurücklegt
        const dist = this.cur.dist + this.zoomed, k = clamp((2 * dist * Math.tan((FOV * Math.PI) / 360)) / this.gfx.h / 1.7, 0.0012, 0.0045) * this.sens;
        const yaw = -dx * k, pitch = this.free ? dy * k * 0.8 : 0, now = performance.now(), dt = clamp((now - (this.movedAt || 0)) / 1000, 0.004, 0.1);
        this.movedAt = now;
        this.turn(yaw, pitch);
        // Tempo des Zeigers für den kurzen Nachlauf, über einige Bewegungen gemittelt
        const a = 1 - Math.exp(-dt * 30);
        this.vel.yaw += (clamp(yaw / dt, -2.5, 2.5) - this.vel.yaw) * a;
        this.vel.pitch += (clamp(pitch / dt, -1.5, 1.5) - this.vel.pitch) * a;
      }
    }, o);
    for (const n of ["pointerup", "pointercancel"]) c.addEventListener(n, (e) => {
      if (!at.delete(e.pointerId)) return;
      pinch = 0;
      this.held = at.size > 0;
      // Zeiger stand vor dem Loslassen still: kein Nachlauf
      if (performance.now() - (this.movedAt || 0) > 60) this.vel.yaw = this.vel.pitch = 0;
    }, o);
    c.addEventListener("wheel", (e) => {
      if (!this.on || !this.free || this.inside) return;
      e.preventDefault();
      this.zoom(clamp(e.deltaY, -120, 120) * 0.006);
    }, { ...o, passive: false });
  }
  turn(yaw, pitch) {
    const m = this.move;
    m.yaw += yaw;
    if (pitch) m.pitch = clamp(m.pitch + pitch, 0.02 - this.cur.pitch, 1.25 - this.cur.pitch);
  }
  zoom(d) {
    if (!this.free) return;
    this.idle = 0;
    const D = this.base().dist;
    this.move.zoom = clamp(this.move.zoom + d, Math.min(0, NEAR - D), FAR - D);
  }
  has(name) {
    return !!this.car?.flaps[name];
  }
  open(names, on) {
    this.shadowUntil = this.t + 2;
    for (const n of names) {
      this.opened[n] = on;
      this.car?.open(n, on);
    }
  }
  light(on) {
    this.lights = on;
  }
  sit(on) {
    this.inside = on;
    this.head = { yaw: 0, pitch: -0.24 };
  }
  /* Verlässt man die Garage, geht alles wieder zu */
  close() {
    this.sit(false);
    this.aim("");
    this.li = 0;
    this.open(Object.keys(this.opened), false);
    this.light(false);
  }
  setLook(l) {
    const other = l.car !== this.look.car;
    this.look = { ...l };
    this.shadowUntil = this.t + 2;
    if (!EYES[l.car]) this.sit(false);
    if (other) return (this.ready = this.load());
    if (this.car?.model.id === l.car) this.car.setLook(l);
    return this.ready;
  }
  show(on) {
    this.on = on;
    if (on) {
      this.gfx.views = [this.view];
      this.gfx.renderer.toneMappingExposure = 1;
    }
  }
  frame(dt) {
    this.t += dt;
    this.idle += dt;
    const v = this.vel, m = this.move;
    if (!this.held && (v.yaw || v.pitch)) {
      this.turn(v.yaw * dt, v.pitch * dt);
      for (const k in v) if (Math.abs((v[k] *= Math.exp(-dt * 9))) < 0.004) v[k] = 0;
    }
    /* Ruhe: das Auto pendelt. Im Menü immer um die Dreiviertel-Ansicht, in der Garage um den Blick, den man gewählt hat */
    if (this.held || this.inside || (this.shot === "garage" && this.idle < 4)) this.rest = null;
    else {
      const menu = this.shot !== "garage", R = (this.rest ??= { yaw: m.yaw, t: 0 });
      R.t += dt;
      if (menu && this.idle > 2.5) {
        const off = Math.atan2(Math.sin(R.yaw), Math.cos(R.yaw)), k = 1 - Math.exp(-dt * 1.1);
        R.yaw -= off * k;
        m.pitch -= m.pitch * k;
      }
      m.yaw = R.yaw + Math.sin(R.t * 0.3) * (menu ? 0.17 : 0.1);
    }
    // Saallicht: beim Laden gedimmt, zum Tausch kurz aus, dann wieder an
    this.dim += ((this.swap ? 0 : this.loading ? 0.3 : 1) - this.dim) * (1 - Math.exp(-dt * (this.swap ? 16 : 5)));
    if (this.swap && this.dim < 0.05) this.swap(), (this.swap = null);
    this.key.intensity = 30 * this.dim;
    this.rimLight.intensity = 18 * (0.25 + 0.75 * this.dim);
    this.sky.intensity = 0.4 * this.dim;
    this.scene.environmentIntensity = 0.04 + 0.51 * this.dim;
    this.back.step(this.t, dt);
    const car = this.car;
    if (car) {
      car.moveFlaps(dt);
      car.rpm = this.rpm || 0;
      car.signals(this.li, dt);
      car.lamps(0, 0, this.li & LIGHT.high ? 2 : this.lights ? 1 : 0);
      car.shine();
      car.dash?.step({ rpm: this.revs || 0, speed: 0, gear: 0, li: this.lights ? this.li | LIGHT.head : this.li, on: !!this.revs, hand: !!this.revs }, dt, this.in > 0.02);
      // Neue Höhe: das Auto federt sichtbar ein, die Würfel schwingen mit
      const want = car.look.lift / 100, n = Math.min(dt, 0.05);
      this.hv += ((want - this.h) * 120 - this.hv * 11) * n;
      this.h += this.hv * n;
      car.body.position.y = car.drop + this.h + (this.buzz || 0) * (Math.random() - 0.5) * 0.0016;
      if (car.dice) {
        if (Math.abs(this.hv) > 0.12 && Math.random() < dt * 8) car.dice.kick(this.hv * 0.5, 0, 0.2);
        car.dice.step(Math.min(dt, 0.05));
      }
    }
    const S = this.base(), k = 1 - Math.exp(-dt * 3.2);
    for (const n in S) this.cur[n] += (S[n] - this.cur[n]) * k;
    this.zoomed += (m.zoom - this.zoomed) * (1 - Math.exp(-dt * 9));
    this.in += (this.inside - this.in) * (1 - Math.exp(-dt * 6));
    const flap = (n) => this.car?.flaps[n]?.now || 0;
    this.cabin.intensity = 0.55 * Math.max(flap("door_l"), flap("door_r"), this.in);
    this.bay.intensity = 0.8 * flap("hood") + (car && hasStrobe(car.look, "bay") ? Math.max(...car.flash) * BAY_FLASH : 0);
    this.bay.color.set(car && Math.max(...car.flash) ? car.look.strobeC : 0xfff2e0);

    const c = this.camera, w = this.gfx.w, h = this.gfx.h, wide = w > 820 && w > h;
    const yaw = this.cur.yaw + m.yaw, pitch = clamp(this.cur.pitch + m.pitch, 0.02, 1.25), near = this.focus ? 0 : clamp(-this.zoomed / (SHOTS.garage.dist - NEAR), 0, 1);
    const dist = (this.cur.dist + this.zoomed) * (wide ? Math.max(1, 1.55 / (w / h)) : Math.max(1 + 0.45 * (1 - near), 0.95 / (w / h)));
    // Nah dran wandert der Blickpunkt auf die Seite, die man ansieht: so kommt man an Felgen und Front heran
    const tx = this.cur.x + Math.sin(yaw) * 0.55 * near, tz = this.cur.z + Math.cos(yaw) * 1.55 * near, ty = this.cur.y, cp = Math.cos(pitch);
    const pos = new THREE.Vector3(tx + Math.sin(yaw) * cp * dist, Math.max(0.12, ty + Math.sin(pitch) * dist - 0.1), tz + Math.cos(yaw) * cp * dist), aim = new THREE.Vector3(tx, ty, tz);
    if (this.in > 0.002) {
      const eye = new THREE.Vector3(...(EYES[this.look.car] || EYES.s15)), H = this.head, hc = Math.cos(H.pitch);
      pos.lerp(eye, this.in);
      aim.lerp(new THREE.Vector3(Math.sin(H.yaw) * hc, Math.sin(H.pitch), Math.cos(H.yaw) * hc).multiplyScalar(2).add(eye), this.in);
    }
    c.position.copy(pos);
    c.lookAt(aim);
    c.fov = FOV + 32 * this.in;
    // Platz für das Menü: links auf breiten, unten auf schmalen Bildschirmen
    if (this.viewW !== w || this.viewH !== h) {
      this.viewW = w; this.viewH = h;
      if (wide) c.setViewOffset(w, h, -w * 0.16, 0, w, h);
      else c.setViewOffset(w, h, 0, h * 0.27, w, h);
    } else if (Math.abs(c.fov - (this.lastFov || 0)) > 0.001) c.updateProjectionMatrix();
    this.lastFov = c.fov;
    if (this.todo.length && this.t >= (this.nextSnap || 0)) { this.snap(); this.nextSnap = this.t + 0.075; }
    const stamp = car ? [car.body.position.y, ...Object.values(car.flaps).map(f => f.now)].map(v => Math.round(v * 2000)).join(",") : "";
    if (this.t < this.shadowUntil || stamp !== this.shadowStamp || this.revs) this.key.shadow.needsUpdate = true;
    this.shadowStamp = stamp;
    this.gfx.render(dt);
  }
  dispose() {
    this.dead = true;
    this.ac.abort();
    this.car?.dispose();
    this.double?.dispose();
    this.key.shadow.dispose();
    this.scene.traverse(o => { if (!o.isMesh) return; o.geometry?.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { m.map?.dispose(); m.roughnessMap?.dispose(); m.dispose(); } });
    this.env.dispose();
    this.back.lamps.dispose();
    this.back.petals.dispose();
  }
}
