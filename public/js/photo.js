/* Fotomodus: freie Kamera um das eigene Auto, Brennweite, Neigung, Uhrzeit und Bildstimmung.
   Allein steht die Zeit still. Online läuft die Runde weiter, das eigene Auto steht so lange mit angezogener Handbremse. */
import * as THREE from "three";
import { icon } from "./icons.js";
import { clock } from "./options.js";
const { clamp } = THREE.MathUtils;
const MOODS = [["", "Normal"], ["contrast(1.12) saturate(1.22)", "Kräftig"], ["sepia(.28) saturate(1.25) contrast(1.04) brightness(1.04)", "Warm"], ["hue-rotate(-12deg) saturate(.85) contrast(1.12) brightness(.96)", "Kühl"], ["sepia(.22) contrast(.9) saturate(.82) brightness(1.07)", "Film"], ["grayscale(1) contrast(1.22)", "Schwarzweiß"]];
const KEYS = { KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] };
const FAR = 30; // so weit darf man sich vom Auto entfernen

export class Photo {
  constructor(race, v, onclose) {
    Object.assign(this, { race, v, onclose, t: 0, keys: new Set(), mood: "", roll: 0, hour: race.hour });
    const s = race.session.cars.get(v.id), c = v.camera, y = race.ground(s).y;
    this.camera = new THREE.PerspectiveCamera(c.fov, c.aspect, 0.05, c.far);
    this.from = { p: c.position.clone(), q: c.quaternion.clone(), fov: c.fov };
    this.at = new THREE.Vector3(s.x, y + 0.7, s.z); // Punkt, um den sich die Kamera dreht
    this.move = new THREE.Vector3();
    // Schräg von vorn ist der beste Anfang
    this.want = { yaw: s.heading + 0.62, pitch: 0.1, dist: 5.6, fov: 40 };
    // Steht dort eine Wand oder ein Container, beginnt das Bild auf der nächsten freien Seite
    const lot = race.session.track.lot, probe = { walls: lot?.islands || [], blocks: v.cam.blocks };
    const free = (a) => {
      const dx = Math.sin(a), dz = Math.cos(a), x = s.x + dx * 5.6, z = s.z + dz * 5.6;
      return lot && !lot.city && (Math.abs(x) > lot.w - 0.6 || Math.abs(z) > lot.l - 0.6) ? 0 : v.cam.room.call(probe, s, dx, dz, 5.8);
    };
    for (const a of [0.62, -0.62, 2.5, -2.5, 1.57, -1.57, 0, Math.PI]) if (free(s.heading + a) === 1) {
      this.want.yaw = s.heading + a;
      break;
    }
    this.now = { ...this.want };
    this.box = document.createElement("div");
    this.box.className = "shoot";
    const range = (k, label, min, max, step, v, text) => `<label class="slide"><span>${label}</span><output>${text}</output><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" style="--v:${((v - min) / (max - min)) * 100}%"></label>`;
    const hour = this.hour < 0 ? race.world.mood.hour : this.hour;
    this.box.innerHTML = `<div class="shoot-pad"></div><section aria-label="Fotomodus">
        <header><h2>Foto</h2><button data-do="close" aria-label="Fotomodus schließen">${icon("close")}</button></header>
        ${range("fov", "Zoom", 12, 85, 1, 97 - 40, "")}${range("roll", "Neigung", -45, 45, 1, 0, "0°")}${range("hour", "Uhrzeit", 0, 24, 0.25, hour, clock(hour))}
        <div class="chips" role="radiogroup" aria-label="Stimmung">${MOODS.map(([f, n], i) => `<button role="radio" aria-checked="${!i}" data-mood="${i}">${n}</button>`).join("")}</div>
        <button class="main" data-do="save">${icon("photo")}<span>Foto speichern</span></button>
        <p><kbd>Maus</kbd> drehen <kbd>W A S D</kbd> bewegen <kbd>Q E</kbd> Höhe <kbd>H</kbd> ausblenden</p>
      </section><i class="shoot-flash"></i>`;
    document.body.append(this.box);
    document.body.classList.add("shooting");
    this.canvas = race.gfx.canvas;
    this.bind();
    race.trail?.update(null);
    this.boxes = race.views.map((e) => e.box);
    race.gfx.views = [{ ...v, rect: [0, 0, 1, 1], camera: this.camera, before: () => {
      v.before();
      // Sehr nah dran: das eigene Auto immer in voller Güte, Namen stören auf dem Bild
      for (const [id, car] of race.cars) {
        car.setFar(car.group.position.distanceTo(this.camera.position) > race.reach());
        if (car.tag) car.tag.visible = false;
        if (car.neon && id === v.id) car.neon.visible = !!car.look.glow && !car.neonOff;
      }
    } }];
    this.show();
  }
  bind() {
    const o = { signal: (this.ac = new AbortController()).signal }, pad = this.box.querySelector(".shoot-pad"), at = new Map(), W = this.want;
    let pinch = 0;
    const zoom = (d) => (W.dist = clamp(W.dist * Math.exp(d), 1.3, 24));
    pad.addEventListener("pointerdown", (e) => (at.set(e.pointerId, [e.clientX, e.clientY]), pad.setPointerCapture(e.pointerId), (pinch = 0)), o);
    pad.addEventListener("pointermove", (e) => {
      const p = at.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1], k = 0.0042 * (this.now.fov / 60);
      at.set(e.pointerId, [e.clientX, e.clientY]);
      if (at.size > 1) {
        const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom((pinch - d) * 0.005);
        pinch = d;
      } else {
        W.yaw -= dx * k * 1.5;
        W.pitch = clamp(W.pitch + dy * k * 1.2, -0.5, 1.5);
      }
    }, o);
    for (const n of ["pointerup", "pointercancel"]) pad.addEventListener(n, (e) => (at.delete(e.pointerId), (pinch = 0)), o);
    pad.addEventListener("wheel", (e) => (e.preventDefault(), zoom(clamp(e.deltaY, -120, 120) * 0.0011)), { ...o, passive: false });
    this.box.addEventListener("input", (e) => this.slide(e.target), o);
    this.box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.do === "save") this.save();
      else if (b.dataset.do === "close") this.close();
      else {
        this.mood = MOODS[+b.dataset.mood][0];
        this.canvas.style.filter = this.mood;
        for (const q of this.box.querySelectorAll("[data-mood]")) q.setAttribute("aria-checked", q === b);
      }
    }, o);
    addEventListener("keydown", (e) => {
      if (e.code === "Escape") this.close();
      else if (e.code === "KeyH") this.box.classList.toggle("bare");
      else if (e.code === "Enter" && !e.target.closest?.("button")) this.save();
      else if (KEYS[e.code] && !(e.target.type === "range" && e.code.startsWith("Arrow"))) this.keys.add(e.code);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { ...o, capture: true });
    addEventListener("keyup", (e) => this.keys.delete(e.code), o);
    addEventListener("blur", () => this.keys.clear(), o);
  }
  slide(el) {
    const k = el.dataset.k, v = +el.value;
    if (k === "fov") this.want.fov = 97 - v;
    else if (k === "roll") this.roll = v;
    else this.race.setTime((this.hour = v));
    this.show();
    el.style.setProperty("--v", ((v - el.min) / (el.max - el.min)) * 100 + "%");
  }
  show() {
    const set = (k, t) => (this.box.querySelector(`[data-k="${k}"]`).previousElementSibling.textContent = t);
    // Wie bei einer echten Kamera: Brennweite auf Kleinbild gerechnet
    set("fov", Math.round(12 / Math.tan((this.want.fov * Math.PI) / 360)) + " mm");
    set("roll", this.roll + "°");
    if (this.hour >= 0) set("hour", clock(this.hour));
  }
  frame(dt) {
    const s = this.race.session.cars.get(this.v.id);
    if (!s) return this.close();
    this.t += dt;
    const N = this.now, W = this.want, k = 1 - Math.exp(-dt * 11), c = this.camera, floor = this.race.ground(s).y;
    for (const n in N) N[n] += (W[n] - N[n]) * k;
    const sy = Math.sin(N.yaw), cy = Math.cos(N.yaw), v = dt * (1 + W.dist * 0.3);
    for (const key of this.keys) {
      const [r, u, f] = KEYS[key];
      this.move.x += (-sy * f + cy * r) * v;
      this.move.z += (-cy * f - sy * r) * v;
      this.move.y = clamp(this.move.y + u * v * 0.7, -0.6, 14);
    }
    const flat = Math.hypot(this.move.x, this.move.z);
    if (flat > FAR) (this.move.x *= FAR / flat), (this.move.z *= FAR / flat);
    this.at.set(s.x + this.move.x, floor + 0.7 + this.move.y, s.z + this.move.z);
    const R = N.dist * Math.cos(N.pitch);
    c.position.set(this.at.x + sy * R, this.at.y + Math.sin(N.pitch) * N.dist, this.at.z + cy * R);
    // Nie unter die Straße; tief knapp darüber ist erlaubt und sieht am besten aus
    const H = this.race.world.H, low = (H.xz ? H.xz(c.position.x, c.position.z) : floor) + 0.14;
    c.position.y = Math.max(low, c.position.y);
    c.lookAt(this.at);
    c.rotateZ((-this.roll * Math.PI) / 180);
    const e = clamp(this.t / 0.8, 0, 1), back = 1 - e * e * (3 - 2 * e);
    if (back > 0) {
      c.position.lerp(this.from.p, back);
      c.quaternion.slerp(this.from.q, back);
    }
    c.fov = N.fov + (this.from.fov - N.fov) * back;
    c.updateProjectionMatrix();
  }
  /* Bild in hoher Auflösung zeichnen und als Datei anbieten */
  async save() {
    if (this.busy) return;
    this.busy = true;
    const { gfx } = this.race, out = document.createElement("canvas"), flash = this.box.querySelector(".shoot-flash"), was = gfx.scale;
    try {
      const want = Math.min(3, Math.max(gfx.ratio, 2560 / gfx.w)), most = gfx.renderer.capabilities.maxTextureSize / Math.max(gfx.w, gfx.h);
      gfx.scale *= Math.min(want, most) / gfx.ratio;
      gfx.resize(true);
      gfx.render(0);
      out.width = this.canvas.width;
      out.height = this.canvas.height;
      const g = out.getContext("2d");
      g.filter = this.mood || "none";
      g.drawImage(this.canvas, 0, 0);
    } finally {
      gfx.scale = was;
      gfx.resize(true);
      gfx.render(0);
    }
    flash.classList.remove("on");
    void flash.offsetWidth;
    flash.classList.add("on");
    const blob = await new Promise((ok) => out.toBlob(ok, "image/jpeg", 0.95));
    this.busy = false;
    if (!blob) return;
    this.last = { width: out.width, height: out.height, size: blob.size };
    const a = document.createElement("a"), d = new Date(), two = (n) => String(n).padStart(2, "0");
    a.href = URL.createObjectURL(blob);
    a.download = `GIG-DRIFT ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }
  close() {
    if (this.gone) return;
    this.gone = true;
    this.ac.abort();
    this.box.remove();
    this.canvas.style.filter = "";
    document.body.classList.remove("shooting");
    this.race.setTime(this.race.opt?.time ?? -1);
    this.race.gfx.views = this.race.views;
    this.race.photo = null;
    this.onclose?.();
  }
}
