/* Kulisse hinter dem Auto in Menü und Garage: Abendhimmel über der Bucht, Fuji, Stadt, Masten, Lampions und Kirschblüten.
   Das Panorama steht fest im Raum, nur die Sonne dreht in garage.js mit der Kamera mit: so entsteht Tiefe. */
import * as THREE from "three";
import { canvasTex } from "./world.js";

const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function panorama(g, W, H) {
  const r = rand(77), k = H / 1024, base = H * 0.8, px = (v) => v * k;
  const sky = g.createLinearGradient(0, 0, 0, base);
  for (const [t, c] of [[0, "#140c0a"], [0.35, "#26110f"], [0.62, "#4b1a18"], [0.82, "#7f2c1e"], [1, "#b4482a"]]) sky.addColorStop(t, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i++) {
    const y = r() ** 1.6 * base * 0.62;
    g.fillStyle = `rgba(255,232,205,${0.12 + r() * 0.5 * (1 - y / base)})`;
    g.fillRect(r() * W, y, px(1.2 + r() * 1.6), px(1.2 + r() * 1.6));
  }
  // Wolkenbänder: flache, nach unten scharfe Streifen wie im Holzschnitt
  for (let i = 0; i < 17; i++) {
    const x = r() * W, y = base * (0.4 + r() * 0.42), w = px(240 + r() * 520), h = px(9 + r() * 17);
    g.fillStyle = `rgba(${i % 2 ? "255,150,96" : "60,20,20"},${0.1 + r() * 0.16})`;
    for (let j = 0; j < 3; j++) (g.beginPath(), g.roundRect(x + px(j * 46 - 40), y + j * h * 0.8, w * (1 - j * 0.24), h, h), g.fill());
  }
  const ridge = (y0, amp, step, col, seed) => {
    const q = rand(seed), n = Math.round(W / step), v = Array.from({ length: n }, () => q());
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, H);
    for (let i = 0; i <= n; i++) g.lineTo((i / n) * W, y0 - amp * (0.35 * v[i % n] + 0.65 * (0.5 + 0.5 * Math.sin((i / n) * Math.PI * 2 * 5 + seed))));
    g.lineTo(W, H);
    g.fill();
  };
  // Fuji zweimal, damit er beim Drehen öfter zu sehen ist
  for (const [cx, s] of [[0.3, 1], [0.82, 0.8]]) {
    const x = cx * W, h = px(350) * s, w = px(620) * s, top = base - h;
    const side = (d) => (g.bezierCurveTo(x + d * w * 0.16, top + h * 0.34, x + d * w * 0.42, base - h * 0.13, x + d * w, base));
    g.fillStyle = "#3a1719";
    g.beginPath();
    g.moveTo(x - w * 0.055, top);
    side(-1);
    g.lineTo(x + w, base);
    g.bezierCurveTo(x + w * 0.42, base - h * 0.13, x + w * 0.16, top + h * 0.34, x + w * 0.055, top);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "#e9c3a6";
    g.beginPath();
    g.moveTo(x - w * 0.2, top);
    const teeth = [0.34, 0.2, 0.39, 0.24, 0.42, 0.19, 0.36, 0.25, 0.33];
    teeth.forEach((t, i) => g.lineTo(x - w * 0.2 + (w * 0.4 * i) / 8, top + h * t));
    g.lineTo(x + w * 0.2, top);
    g.fill();
    g.restore();
  }
  ridge(base + px(6), px(96), px(64), "#2d1214", 3);
  // Stadt: zwei Reihen Häuser mit Fenstern
  for (const [col, lo, hi, dense, win] of [["#26100f", 50, 190, 46, 0.3], ["#1b0c0b", 24, 120, 38, 0.42]])
    for (let x = 0; x < W; ) {
      const w = px(dense * (0.6 + r() * 1.1)), h = px(lo + (hi - lo) * r() ** 2.2), y = base - h + px(20);
      g.fillStyle = col;
      g.fillRect(x, y, w + 1, H - y);
      if (r() < 0.3) g.fillRect(x + w * 0.45, y - px(22), px(3), px(24));
      for (let wy = y + px(9); wy < base + px(14); wy += px(11))
        for (let wx = x + px(6); wx < x + w - px(7); wx += px(9))
          if (r() < win) {
            g.fillStyle = r() < 0.12 ? "rgba(120,225,225,.75)" : `rgba(255,${180 + r() * 50},${110 + r() * 60},${0.35 + r() * 0.55})`;
            g.fillRect(wx, wy, px(4), px(5));
          }
      x += w + (r() < 0.2 ? px(14) : 0);
    }
  // Leuchtschilder, Pagode, Torbogen, Turm
  const signs = [["#ff5a3c", "酒"], ["#39d0c8", "薬"], ["#ffb13c", "麺"], ["#ff5a3c", "湯"], ["#ff7fae", "夜"]];
  for (let i = 0; i < 11; i++) {
    const [c, t] = signs[i % 5], x = ((i + 0.3 + r() * 0.5) / 11) * W, y = base - px(30 + r() * 70), w = px(24), h = px(54);
    g.fillStyle = c;
    g.shadowColor = c;
    g.shadowBlur = px(26);
    g.beginPath();
    g.roundRect(x, y, w, h, px(5));
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = "#1b0c0b";
    g.font = `800 ${px(21)}px "Yu Gothic UI","Hiragino Sans","Noto Sans JP",sans-serif`;
    g.textAlign = "center";
    g.fillText(t, x + w / 2, y + px(34));
  }
  g.fillStyle = "#140908";
  for (const cx of [0.12, 0.63]) {
    const x = cx * W;
    for (let f = 0; f < 5; f++) {
      const w = px(118 - f * 15), y = base - px(22 + f * 43);
      g.fillRect(x - w * 0.31, y - px(28), w * 0.62, px(44));
      g.beginPath();
      g.moveTo(x - w * 0.66, y - px(19));
      g.quadraticCurveTo(x - w * 0.36, y - px(30), x - w * 0.27, y - px(44));
      g.lineTo(x + w * 0.27, y - px(44));
      g.quadraticCurveTo(x + w * 0.36, y - px(30), x + w * 0.66, y - px(19));
      g.fill();
    }
    g.fillRect(x - px(2.5), base - px(290), px(5), px(60));
  }
  g.strokeStyle = "#e8552f";
  for (const cx of [0.46, 0.97]) {
    const x = cx * W, h = px(330), at = (t) => px(52) * (1 - t) ** 1.9 + px(3);
    g.lineWidth = px(3);
    for (const d of [-1, 1]) {
      g.beginPath();
      for (let t = 0; t <= 1; t += 0.05) g.lineTo(x + d * at(t), base - h * t);
      g.stroke();
    }
    g.lineWidth = px(1.6);
    for (let t = 0; t < 0.94; t += 0.06) (g.beginPath(), g.moveTo(x - at(t), base - h * t), g.lineTo(x + at(t + 0.06), base - h * (t + 0.06)), g.moveTo(x + at(t), base - h * t), g.lineTo(x - at(t + 0.06), base - h * (t + 0.06)), g.stroke());
    g.fillStyle = "#ff7a4a";
    for (const t of [0.34, 0.66]) g.fillRect(x - at(t) - px(6), base - h * t, at(t) * 2 + px(12), px(9));
  }
  ridge(H * 0.865, px(16), px(40), "#120908", 9);
  // Strommasten mit durchhängenden Leitungen
  const n = 12, pole = (i) => ((i + 0.5) / n) * W, py = base - px(262);
  g.strokeStyle = g.fillStyle = "#0f0706";
  for (let i = 0; i < n; i++) {
    const x = pole(i);
    g.fillRect(x - px(4), py - px(16), px(8), H);
    g.fillRect(x - px(34), py, px(68), px(6));
    g.fillRect(x - px(26), py + px(26), px(52), px(5));
    g.fillRect(x + px(7), py + px(52), px(19), px(31));
    for (const [o, y] of [[-30, 0], [30, 0], [0, -14], [-22, 26]]) {
      g.lineWidth = px(1.7);
      g.beginPath();
      g.moveTo(x + px(o), py + px(y));
      g.quadraticCurveTo(x + W / n / 2 + px(o), py + px(y + 44), x + W / n + px(o), py + px(y));
      g.stroke();
    }
  }
  // Unten weich in den Hallenboden
  const fade = g.createLinearGradient(0, H * 0.82, 0, H);
  fade.addColorStop(0, "rgba(20,12,10,0)");
  fade.addColorStop(0.85, "rgba(20,12,10,1)");
  g.fillStyle = fade;
  g.fillRect(0, H * 0.82, W, H);
}

export class Backdrop {
  constructor(q) {
    this.group = new THREE.Group();
    const R = 17, high = 11.4, W = q > 0 ? 8192 : 4096, t = canvasTex(W, W / 8, panorama, { aniso: 4 });
    t.generateMipmaps = q > 0;
    if (!q) t.minFilter = THREE.LinearFilter;
    // Von innen gesehen stünde das Bild spiegelverkehrt, die Schilder wären nicht lesbar
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = -1;
    this.sky = new THREE.Mesh(new THREE.CylinderGeometry(R, R, high, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
    this.sky.position.y = high / 2 - 1.5;
    this.sky.renderOrder = -2;
    this.group.add(this.sky);
    // Lampions an einer Leine rundum
    const N = 20, RL = 6.4, lamp = new THREE.SphereGeometry(0.19, 16, 10).scale(1, 1.18, 1), glow = canvasTex(8, 64, (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h);
      for (const [s, c] of [[0, "#2a0d08"], [0.09, "#2a0d08"], [0.1, "#ff6a34"], [0.5, "#ffc27a"], [0.9, "#ff5a28"], [0.91, "#2a0d08"], [1, "#2a0d08"]]) l.addColorStop(s, c);
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(120,24,8,.35)";
      for (let y = 8; y < h - 6; y += 6) g.fillRect(0, y, w, 1);
    });
    this.lamps = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial({ map: glow, color: 0xffd9c0, fog: false }), N);
    this.at = Array.from({ length: N }, (_, i) => {
      const a = ((i + 0.5) / N) * Math.PI * 2, sag = Math.abs(Math.sin((i + 0.5) * Math.PI * 0.2));
      return [Math.sin(a) * RL, 3.42 - sag * 0.34, Math.cos(a) * RL, a];
    });
    const line = [];
    for (let i = 0; i <= 200; i++) {
      const u = (i / 200) * N, a = (i / 200) * Math.PI * 2;
      line.push(new THREE.Vector3(Math.sin(a) * RL, 3.66 - Math.abs(Math.sin(u * Math.PI * 0.2)) * 0.34, Math.cos(a) * RL));
    }
    this.wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), new THREE.LineBasicMaterial({ color: 0x1a0d0a, fog: false }));
    this.group.add(this.lamps, this.wire);
    // Kirschblüten
    const P = (this.n = q > 0 ? 90 : 36), r = rand(5);
    this.leaf = Array.from({ length: P }, () => [r() * 12 - 6, r() * 4.5, r() * 12 - 6, r() * 6.3, 0.16 + r() * 0.2, 0.7 + r() * 0.8]);
    const petal = new THREE.Shape();
    petal.moveTo(0, -0.035);
    petal.bezierCurveTo(0.034, -0.016, 0.026, 0.03, 0.006, 0.034);
    petal.lineTo(0, 0.026);
    petal.lineTo(-0.006, 0.034);
    petal.bezierCurveTo(-0.026, 0.03, -0.034, -0.016, 0, -0.035);
    this.petals = new THREE.InstancedMesh(new THREE.ShapeGeometry(petal, 4), new THREE.MeshBasicMaterial({ color: 0xffb3a8, side: THREE.DoubleSide, fog: false }), P);
    this.petals.frustumCulled = this.lamps.frustumCulled = false;
    this.group.add(this.petals);
    this.o = new THREE.Object3D();
    this.step(0, 0);
  }
  step(t, dt) {
    const o = this.o;
    o.scale.setScalar(1);
    this.at.forEach(([x, y, z, a], i) => {
      o.position.set(x, y, z);
      o.rotation.set(Math.sin(t * 0.9 + i) * 0.05, a, Math.sin(t * 1.1 + i * 1.7) * 0.07);
      o.updateMatrix();
      this.lamps.setMatrixAt(i, o.matrix);
    });
    this.leaf.forEach((l, i) => {
      l[1] -= l[4] * dt;
      l[0] += (0.22 + Math.sin(t * 0.7 + l[3]) * 0.2) * dt;
      l[2] += Math.cos(t * 0.5 + l[3]) * 0.16 * dt;
      if (l[1] < 0.02) (l[1] = 4.4), (l[0] = l[0] > 5 ? l[0] - 11 : l[0]);
      o.position.set(l[0], l[1], l[2]);
      o.rotation.set(t * l[5] + l[3], t * 0.6 * l[5], l[3] + t * 0.4);
      // Nichts fällt durchs Auto
      o.scale.setScalar(Math.abs(l[0]) < 1.05 && Math.abs(l[2]) < 2.4 && l[1] < 1.35 ? 0 : 1);
      o.updateMatrix();
      this.petals.setMatrixAt(i, o.matrix);
    });
    this.lamps.instanceMatrix.needsUpdate = this.petals.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    for (const m of [this.sky, this.lamps, this.wire, this.petals]) (m.geometry.dispose(), m.material.map?.dispose(), m.material.dispose(), m.dispose?.());
  }
}
