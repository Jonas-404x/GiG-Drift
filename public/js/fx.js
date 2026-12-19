/* Effekte: Reifenqualm, Gummispuren, Funken, Auspuffflammen. Alles in festen Puffern, ohne Müll pro Bild. */
import * as THREE from "three";
import { canvasTex } from "./world.js";
import { onGround } from "./car.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MARK_LEN = 1.35; // Länge eines Musterdurchlaufs in Metern
/* Abdruck eines breiten Reifens: Längsrippen mit Rillen, Schulterblöcke, dazu Schlieren und Körnung vom Asphalt */
const treadTex = () => {
  const t = canvasTex(128, 512, (g, w, h) => {
    const img = g.createImageData(w, h), d = img.data, hash = (x, y) => Math.abs((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1);
    // Streifenrauschen: längs gestreckt, an der Naht geschlossen
    const line = Array.from({ length: w }, (_, x) => 0.76 + 0.24 * hash(x, 1)), wave = (x, y) => 0.5 + 0.5 * Math.sin((y / h) * Math.PI * 2 * (1 + (x % 5)) + x * 1.7);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1), e = Math.abs(u - 0.5) * 2;
        let a = 1.02;
        for (const c of [0.27, 0.43, 0.57, 0.73]) a *= 1 - 0.86 * Math.max(0, 1 - Math.abs(u - c) / 0.026); // Rillen
        if (e > 0.6) {
          // Schulter: schräge Querrillen, außen am dunkelsten, weil dort die Last liegt
          const v = (y / h) * 22 + e * 1.3, f = v - Math.floor(v);
          a *= f < 0.2 ? 0.34 : 1.3;
        } else {
          const v = (y / h) * 22 + u * 2.2, f = v - Math.floor(v);
          if (f < 0.09) a *= 0.6;
        }
        a *= line[x] * (0.72 + 0.28 * wave(x, y));
        a *= 0.72 + 0.45 * hash(x, y + 7); // Körnung
        if (hash(x >> 1, y >> 1) > 0.93) a *= 0.25; // Steinchen, die keinen Gummi abbekommen
        a *= Math.min(1, (1 - e) * 11);
        d.set([255, 255, 255, Math.min(255, a * 255)], (y * w + x) * 4);
      }
    g.putImageData(img, 0, 0);
  }, { repeat: [1, 1], aniso: 16 });
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
};
/* Vier Rauchwolken aus Rauschen. Alpha = Dichte, Rot = Helligkeit bei Licht von oben */
const puffTex = () => {
  const N = 256, hash = (x, y, s) => Math.abs((Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453) % 1), ease = (t) => t * t * (3 - 2 * t);
  const value = (x, y, s) => {
    const X = Math.floor(x), Y = Math.floor(y), u = ease(x - X), v = ease(y - Y), a = hash(X, Y, s), b = hash(X + 1, Y, s), c = hash(X, Y + 1, s), d = hash(X + 1, Y + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const t = canvasTex(N, N, (g) => {
    const img = g.createImageData(N, N), h = N / 2;
    for (let c = 0; c < 4; c++) {
      const D = new Float32Array(h * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < h; x++) {
          const u = (x / h) * 2 - 1, v = (y / h) * 2 - 1;
          let n = 0;
          for (let o = 0, f = 2.6, a = 0.5; o < 4; o++, f *= 2.1, a *= 0.5) n += value((u + 3) * f, (v + 3) * f, c * 9 + o) * a;
          D[y * h + x] = clamp((1.02 - Math.hypot(u, v) * 1.12 - (1 - n * 1.06) * 0.95) * 2.1, 0, 1) * clamp((1 - Math.hypot(u, v)) * 5, 0, 1);
        }
      for (let y = 0; y < h; y++)
        for (let x = 0; x < h; x++) {
          const d = D[y * h + x];
          // Dichte auf dem Weg nach oben zum Licht
          let s = 0;
          for (let k = 1; k <= 7; k++) s += y - k * 4 >= 0 ? D[(y - k * 4) * h + x] : 0;
          const l = clamp(1 - s * 0.17, 0, 1) * 255, i = ((y + (c > 1 ? h : 0)) * N + x + (c % 2 ? h : 0)) * 4;
          img.data.set([l, l, l, ease(d) * 255], i);
        }
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
  return t;
};
/* Mündungen der Auspuffrohre im Auto (x nach links, y hoch, z nach vorn), am Modell ausgemessen */
const PIPES = {
  s15: [[0.415, 0.175, -2.15]],
  "s15.exhaust_twin": [[0.335, 0.162, -2.2], [0.465, 0.162, -2.2]],
  "s15.exhaust_cannon": [[0.41, 0.175, -2.22]],
  sx180: [[0.49, 0.155, -2.23]],
  ae86: [[0.465, 0.24, -2.03]],
  rx7: [[-0.48, 0.26, -2.03], [-0.57, 0.26, -2.03]],
  r34: [[0.45, 0.345, -2.26], [0.345, 0.345, -2.26]],
  "r34.exhaust_cannon": [[0.4, 0.34, -2.32]],
  m3: [[0.33, 0.275, -2.185], [0.243, 0.275, -2.185], [-0.243, 0.275, -2.185], [-0.33, 0.275, -2.185]],
  lp770: [[0.135, 0.325, -2.24], [0, 0.36, -2.295], [-0.135, 0.325, -2.24]],
};
/* Zubehörrohre der übrigen Autos: jedes Rohrpaar wird zu einer Mündung in der Mitte, beim Doppelrohr wieder zu zweien */
const ALONE = (list, kind) => [1, -1].flatMap((side) => {
  const l = list.filter((p) => Math.sign(p[0]) === side);
  if (!l.length) return [];
  const x = l.reduce((a, p) => a + p[0], 0) / l.length, [, y, z] = l[0];
  return kind === "exhaust_twin" ? [[x - 0.06, y, z - 0.1], [x + 0.06, y, z - 0.1]] : [[x, y, z - 0.12]];
});
const FLAME = { blue: [0.7, 1.6, 6], green: [0.8, 5, 0.9], violet: [3.2, 0.8, 6], pink: [6, 0.8, 3.2], off: "off" };
/* Farbe des Qualms: kräftig, aber nie schwarz, sonst sieht es nach Motorschaden aus */
const rauch = (hex) => {
  const c = new THREE.Color(hex), m = Math.max(c.r, c.g, c.b, 0.001);
  return [c.r, c.g, c.b].map((v) => 0.1 + 1.15 * (v / m) * Math.max(0.45, Math.sqrt(m)));
};
export class Effects {
  constructor(scene, mood, q, smokiness = 1) {
    this.scene = scene;
    this.max = q > 1 ? 2400 : q > 0 ? 1000 : 260;
    this.rate = (q > 1 ? 1.5 : q > 0 ? 0.8 : 0.35) * smokiness;
    // Weniger Wolken müssen dichter sein, damit der Drift gleich viel Qualm macht
    this.dense = q > 1 ? 0.5 : q > 0 ? 0.62 : 0.8;
    this.group = new THREE.Group();
    scene.add(this.group);
    const n = this.max;
    this.p = { x: new Float32Array(n * 3), v: new Float32Array(n * 3), life: new Float32Array(n), age: new Float32Array(n).fill(9), size: new Float32Array(n), tint: new Float32Array(n), c: new Float32Array(n * 3).fill(1) };
    this.head = 0;
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    g.setAttribute("uv", quad.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(this.p.x, 3).setUsage(THREE.DynamicDrawUsage);
    this.aDat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPos", this.aPos);
    g.setAttribute("iDat", this.aDat);
    this.aCol = new THREE.InstancedBufferAttribute(this.p.c, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iCol", this.aCol);
    g.instanceCount = n;
    const puff = puffTex();
    this.smokeMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puff }, tint: { value: new THREE.Color() } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 iPos; attribute vec4 iDat; attribute vec3 iCol; varying vec3 vC; varying vec2 vUv; varying float vA; varying float vT;
        void main(){ vec4 c=viewMatrix*vec4(iPos,1.); float s=sin(iDat.z),k=cos(iDat.z); vec2 q=mat2(k,-s,s,k)*position.xy*iDat.x;
          // Vier verschiedene Wolken im Bild, jede Wolke behält ihre
          vec2 cell=vec2(mod(float(gl_InstanceID),2.),mod(floor(float(gl_InstanceID)/2.),2.)); vUv=(uv+cell)*.5; vA=iDat.y*smoothstep(2.5,11.,-c.z); vT=iDat.w; vC=iCol; c.xy+=q; 
          // Tiefe etwas zur Kamera ziehen: keine harte Schnittkante am Boden
          vec4 n=c; n.z+=iDat.x*.55; vec4 a=projectionMatrix*c,b=projectionMatrix*n; a.z=b.w>.2?b.z/b.w*a.w:a.z;
          gl_Position=iDat.y<=0.?vec4(2.,2.,2.,1.):a; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec3 vC; varying vec2 vUv; varying float vA; varying float vT;
        void main(){ vec4 t=texture2D(map,vUv); float a=t.a*vA; if(a<.004) discard;
          // Oben hell, unten im eigenen Schatten
          gl_FragColor=vec4(tint*vC*vT*mix(.42,1.12,t.r),a); }`,
    });
    this.light(mood);
    const m = new THREE.Mesh(g, this.smokeMat);
    m.frustumCulled = false;
    m.renderOrder = 5;
    this.group.add(m);

    // Gummispuren: Ringpuffer aus Vierecken
    const MARKS = (this.marks = q > 1 ? 26000 : q > 0 ? 13000 : 6000), mg = new THREE.BufferGeometry(), idx = new Uint32Array(MARKS * 6);
    this.mPos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.mCol = new THREE.BufferAttribute(new Float32Array(MARKS * 16), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MARKS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    mg.setAttribute("position", this.mPos);
    mg.setAttribute("color", this.mCol);
    this.mUv = new THREE.BufferAttribute(new Float32Array(MARKS * 8), 2).setUsage(THREE.DynamicDrawUsage);
    mg.setAttribute("uv", this.mUv);
    mg.setIndex(new THREE.BufferAttribute(idx, 1));
    const marks = new THREE.Mesh(mg, onGround(new THREE.MeshBasicMaterial({ map: (this.tread = treadTex()), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
    // Die ältesten Spuren verblassen, bevor der Ringpuffer sie überschreibt
    this.uHead = { value: 0 };
    marks.material.onBeforeCompile = (s) => {
      s.uniforms.uHead = this.uHead;
      s.vertexShader = s.vertexShader.replace("void main() {", "uniform float uHead;\nvoid main() {").replace("#include <color_vertex>", `#include <color_vertex>\n vColor.a *= 1. - smoothstep(.75, .99, mod(uHead - floor(float(gl_VertexID) / 4.) + ${MARKS}., ${MARKS}.) / ${MARKS}.);`);
    };
    marks.frustumCulled = false;
    // Immer nach Bodenmarkierungen und Lichtflecken zeichnen: sonst wechselt die Reihenfolge je nach Blickwinkel
    marks.renderOrder = 3;
    this.group.add(marks);
    this.mHead = 0;

    // Funken als kurze Striche
    this.sN = 160;
    this.s = Array.from({ length: this.sN }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
    this.sHead = 0;
    const sg = new THREE.BufferGeometry();
    this.sPos = new THREE.BufferAttribute(new Float32Array(this.sN * 6), 3).setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute("position", this.sPos);
    const sparks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: new THREE.Color("#ffb050").multiplyScalar(4) }));
    sparks.frustumCulled = false;
    this.group.add(sparks);

    // Flammen
    const fl = canvasTex(64, 128, (c, w, h) => {
      const l = c.createRadialGradient(w / 2, h * 0.7, 2, w / 2, h * 0.6, h * 0.5);
      l.addColorStop(0, "rgba(255,255,255,1)");
      l.addColorStop(0.25, "rgba(150,190,255,.9)");
      l.addColorStop(0.55, "rgba(255,130,40,.5)");
      l.addColorStop(1, "rgba(255,70,10,0)");
      c.fillStyle = l;
      c.beginPath();
      c.ellipse(w / 2, h * 0.55, w * 0.3, h * 0.44, 0, 0, 7);
      c.fill();
    });
    this.flameMat = new THREE.MeshBasicMaterial({ map: fl, color: new THREE.Color(3, 3, 3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const f1 = new THREE.PlaneGeometry(0.26, 0.8).rotateX(-Math.PI / 2).translate(0, 0, -0.22);
    this.flames = {};
    this.flameGeo = [f1, f1.clone().rotateZ(Math.PI / 2)];
  }
  /* Qualm nimmt die Helligkeit der Umgebung an */
  light(L) {
    const n = L.night, f = L.plain ? 1 : 0.85 + 0.2 * Math.min(1, L.amb);
    this.smokeMat.uniforms.tint.value.setRGB((0.86 - 0.44 * n) * f, (0.8 - 0.4 * n) * f, (0.8 - 0.28 * n) * f);
  }
  /* Aussehen hat sich geändert: Rohre, Flammen- und Rauchfarbe neu setzen */
  restyle(car) {
    const was = car.fx;
    if (!was) return;
    was.flame.removeFromParent();
    this.attach(car);
    Object.assign(car.fx, { last: was.last, shift: was.shift, thr: was.thr });
  }
  attach(car) {
    const f = new THREE.Group(), id = car.model.id, pipes = PIPES[id + "." + car.look.exhaust] || (car.look.exhaust && PIPES[id] ? ALONE(PIPES[id], car.look.exhaust) : PIPES[id]) || [[0, 0.3, -car.model.info.length / 2]];
    const tone = FLAME[car.look.flame], mat = tone && tone !== "off" ? (this.flames[car.look.flame] ??= Object.assign(this.flameMat.clone(), { color: new THREE.Color(...tone) })) : this.flameMat;
    for (const p of pipes) {
      const one = new THREE.Group();
      for (const g of this.flameGeo) one.add(new THREE.Mesh(g, mat));
      one.position.set(...p);
      // Enge Rohre, kleine Flammen
      one.userData.k = pipes.length > 1 ? 0.72 : 1;
      f.add(one);
    }
    f.visible = false;
    car.body.add(f);
    car.fx = { flame: f, until: 0, acc: 0, last: [null, null, null, null], thr: 0, mute: tone === "off", smoke: car.look.smoke ? rauch(car.look.smoke) : null };
  }
  puff(x, y, z, vx, vy, vz, size, life, tint, color) {
    const p = this.p, i = this.head;
    this.head = (i + 1) % this.max;
    p.x.set([x, y, z], i * 3);
    p.v.set([vx, vy, vz], i * 3);
    p.life[i] = life;
    p.age[i] = 0;
    p.size[i] = size;
    p.tint[i] = tint;
    if (color) p.c.set(color, i * 3);
    else p.c.fill(1, i * 3, i * 3 + 3);
    this.aCol.needsUpdate = true;
  }
  sparks(x, y, z, n, nx, nz, v) {
    for (let k = 0; k < n; k++) {
      const s = this.s[this.sHead];
      this.sHead = (this.sHead + 1) % this.sN;
      Object.assign(s, { t: 0, x, y, z, vx: nx * v + (Math.random() - 0.5) * 7, vy: 1 + Math.random() * 4, vz: nz * v + (Math.random() - 0.5) * 7 });
    }
  }
  /* Ein Stück Gummispur. Das Muster läuft über die gefahrene Strecke, Anfang und Ende laufen weich aus. */
  mark(last, i, on, x, yAt, z, w, a) {
    const o = last[i];
    if (!on) {
      if (o?.q) this.quad(o, o.q.map((v, n) => (n % 3 === 1 ? v : v + (n % 3 ? o.dz : o.dx) * 0.22)), o.v + 0.22 / MARK_LEN, 0);
      return void (last[i] = null);
    }
    if (!o) return void (last[i] = { x, z, v: Math.random() });
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
    if (d > 4) last[i] = { x, z, v: 0 };
    else if (d > 0.5) {
      const y = yAt(x, z) + 0.05, nx = (-dz / d) * w, nz = (dx / d) * w, q = [x + nx, y, z + nz, x - nx, y, z - nz];
      o.q ||= [o.x + nx, y, o.z + nz, o.x - nx, y, o.z - nz];
      // Deckkraft schwankt leicht, weil der Reifen beim Rutschen springt
      const alpha = ((o.a ?? 0) * 0.45 + a * 0.55) * (0.86 + Math.random() * 0.2), v = o.v + d / MARK_LEN;
      this.quad(o, q, v, alpha);
      last[i] = { x, z, q, a: alpha, v, dx: dx / d, dz: dz / d };
    }
  }
  quad(o, q, v, a) {
    const m = this.mHead, b = o.a ?? 0;
    this.mHead = this.uHead.value = (m + 1) % this.marks;
    this.mPos.array.set(o.q, m * 12);
    this.mPos.array.set(q, m * 12 + 6);
    this.mUv.array.set([0, o.v, 1, o.v, 0, v, 1, v], m * 8);
    for (let c = 0; c < 4; c++) this.mCol.array.set([0.004, 0.004, 0.005, c < 2 ? b : a], m * 16 + c * 4);
    for (const [t, n] of [[this.mPos, 12], [this.mUv, 8], [this.mCol, 16]]) {
      t.addUpdateRange(m * n, n);
      t.needsUpdate = true;
    }
  }
  /* Pro Auto und Bild: s = Zustand, ground = Höhe an der Stelle */
  car(car, s, dt, yAt, throttle, now) {
    const f = car.fx, sh = Math.sin(s.heading), ch = Math.cos(s.heading), vr = Math.abs(s.slip) * Math.min(1, s.speed / 9);
    const burn = s.speed < 8 && s.wheel > 7 ? Math.min(1, (s.wheel - s.speed) / 9) : 0;
    const k = Math.max(0, Math.min(1, (vr - 0.13) * 2.1)) + burn * 1.5 + (s.off > 0.4 ? 0.25 * Math.min(1, s.speed / 15) : 0);
    f.acc = Math.min(8, f.acc + k * dt * 62 * this.rate);
    const W = car.model.info.wheels, wide = Math.min(1, Math.abs(Math.sin(s.slip)) * 1.3);
    // Vorderräder zeichnen nur beim Blockieren und bei viel Winkel mit
    for (let i = 0; i < 4; i++) {
      const w = i < 2 ? W.r : W.f, side = i % 2 ? -1 : 1, lx = w.x * side, x = s.x + ch * lx + sh * w.z, z = s.z - sh * lx + ch * w.z;
      const lock = s.brake > 0.8 && s.speed > 9, on = i < 2 ? vr > 0.11 || burn > 0.2 || lock : lock || (vr > 0.36 && s.speed > 8);
      this.mark(f.last, i, on, x, yAt, z, 0.095 + wide * 0.045 + (i < 2 ? burn * 0.02 : 0), i < 2 ? Math.min(0.95, 0.34 + k * 0.62) : lock ? 0.6 : 0.3);
    }
    [1, -1].forEach((side) => {
      const x = s.x + ch * W.r.x * side + sh * W.r.z, z = s.z - sh * W.r.x * side + ch * W.r.z, y = yAt(x, z);
      // Der Reifen wirft den Qualm nach hinten; dichte kleine Wolken am Gummi, die sich ausdehnen
      const spin = clamp(s.wheel - s.vx * sh - s.vz * ch, 0, 14) * 0.16;
      while (f.acc >= 1) {
        f.acc -= 1;
        const j = () => Math.random() - 0.5, back = Math.random() * dt;
        this.puff(x - s.vx * back + j() * 0.3, y + 0.12 + Math.random() * 0.2, z - s.vz * back + j() * 0.3, s.vx * 0.3 - sh * spin + j() * 1.3, 0.35 + Math.random() * 0.8, s.vz * 0.3 - ch * spin + j() * 1.3, 0.45 + Math.random() * 0.45 + k * 0.35, 1.3 + Math.random() * 1.5 + k * 0.8, 0.86 + Math.random() * 0.2, f.smoke);
        if (Math.random() < 0.5) break;
      }
    });
    // Flamme beim Gaslupfen und mit Nitro
    if (f.thr > 0.6 && throttle < 0.2 && s.rpm > 4800) f.until = now + 130;
    if (s.shiftAt !== f.shift) {
      if (f.shift !== undefined && s.rpm > 5200 && Math.random() < 0.6) f.until = now + 90;
      f.shift = s.shiftAt;
    }
    f.thr = throttle;
    const on = !f.mute && (s.boosting > 0.25 || now < f.until);
    f.flame.visible = on;
    // Jede Flamme wächst aus ihrem eigenen Rohr heraus
    if (on) for (const p of f.flame.children) p.scale.set(0.8 + Math.random() * 0.5, 0.8 + Math.random() * 0.5, (s.boosting > 0.25 ? 1.3 : 0.8) + Math.random() * 0.6).multiplyScalar(p.userData.k);
    if (s.hit > 2.5) {
      const n = Math.sign((s.side || 0)) || 1;
      this.sparks(s.x + ch * 0.9 * n, yAt(s.x, s.z) + 0.45, s.z - sh * 0.9 * n, Math.min(14, s.hit * 1.5) | 0, s.vx * 0.05, s.vz * 0.05, 6);
    }
  }
  update(dt) {
    const p = this.p, D = this.aDat.array;
    for (let i = 0; i < this.max; i++) {
      const a = (p.age[i] += dt), t = a / p.life[i];
      if (t >= 1 || !p.life[i]) {
        D[i * 4 + 1] = 0;
        continue;
      }
      const d = Math.exp(-dt * 1.7), w = i * 2.399 + p.age[i] * 1.6;
      // Langsame Wirbel, warme Luft steigt
      p.v[i * 3] += Math.sin(w) * 0.9 * dt;
      p.v[i * 3 + 1] += 0.75 * dt;
      p.v[i * 3 + 2] += Math.cos(w * 1.13) * 0.9 * dt;
      for (let k = 0; k < 3; k++) {
        p.v[i * 3 + k] *= d;
        p.x[i * 3 + k] += p.v[i * 3 + k] * dt;
      }
      D[i * 4] = p.size[i] * (1 + 4.6 * Math.sqrt(t));
      D[i * 4 + 1] = this.dense * Math.min(1, t * 14) * Math.pow(1 - t, 1.7);
      D[i * 4 + 2] = Math.sin(i * 1.7) * 0.6 + (i % 2 ? 0.5 : -0.5) * t;
      D[i * 4 + 3] = p.tint[i];
    }
    this.aPos.needsUpdate = this.aDat.needsUpdate = true;
    const S = this.sPos.array;
    this.s.forEach((s, i) => {
      s.t += dt;
      if (s.t > 0.5) return S.fill(0, i * 6, i * 6 + 6);
      s.vy -= 14 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      S.set([s.x, s.y, s.z, s.x - s.vx * 0.035, s.y - s.vy * 0.035, s.z - s.vz * 0.035], i * 6);
    });
    this.sPos.needsUpdate = true;
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
    this.smokeMat.uniforms.map.value.dispose();
    this.tread.dispose();
    this.flameMat.map.dispose();
    this.flameMat.dispose();
    for (const m of Object.values(this.flames)) m.dispose();
    this.flameGeo.forEach((g) => g.dispose());
  }
}
