/* Route auf der Fahrbahn: ein schmaler Streifen aus Pfeilspitzen vor dem Auto, der nach vorn ausläuft */
import * as THREE from "three";
import { hover } from "./hover.js";
import { canvasTex } from "./world.js";
const N = 80, STEP = 2, HALF = 0.6, LANE = 2.1; // LANE: links der Mitte, dort wird gefahren
export class Trail {
  constructor(scene, height) {
    this.height = height;
    const geo = (this.geo = new THREE.BufferGeometry()), idx = [];
    this.pos = new Float32Array(N * 6);
    this.col = new Float32Array(N * 8);
    this.uv = new Float32Array(N * 4);
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    geo.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    geo.setIndex(idx);
    this.map = canvasTex(64, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath();
      [[6, 92], [32, 40], [58, 92], [58, 118], [32, 68], [6, 118]].forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y));
      g.closePath();
      g.fillStyle = "#fff";
      g.fill();
    });
    this.map.wrapT = THREE.RepeatWrapping;
    this.mat = hover(new THREE.MeshBasicMaterial({ map: this.map, color: 0xff6a3a, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, fog: false }), 0.35);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /* w = Weg aus Guide.follow, s = Auto */
  update(w, s, on, lit) {
    this.mesh.visible = !!w && on;
    if (!this.mesh.visible) return;
    this.mat.color.set(0xff6a3a).multiplyScalar(lit ? 1.1 : 2.2);
    const p = w.ahead, { pos, col, uv } = this;
    // Das Muster hängt am Reststück bis zum Ziel, so bleibt es auf der Straße stehen
    let i = 0, along = 0, n = 0, d = w.left % STEP, lx = 0, lz = 0;
    for (; n < N && i < p.length - 1; ) {
      const a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (d > along + l || l < 1e-3) {
        along += l;
        i++;
        continue;
      }
      const t = (d - along) / l, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      let ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
      if (n) (ux = lx * 0.6 + ux * 0.4), (uz = lz * 0.6 + uz * 0.4);
      const q = Math.hypot(ux, uz) || 1;
      (ux /= q), (uz /= q), (lx = ux), (lz = uz);
      const y = this.height(x + uz * LANE, z - ux * LANE, s.ti) + 0.05, fade = Math.min(1, Math.max(0, (d - 7) / 10)) * Math.min(1, Math.max(0, (N * STEP - d - 6) / 70));
      for (const side of [0, 1]) {
        const o = LANE + (side ? -HALF : HALF), k = (n * 2 + side) * 3;
        pos[k] = x + uz * o;
        pos[k + 1] = y;
        pos[k + 2] = z - ux * o;
        col.set([1, 1, 1, fade * 0.9], (n * 2 + side) * 4);
        uv.set([side, -(w.left - d) / 4], (n * 2 + side) * 2);
      }
      n++;
      d += STEP;
    }
    this.geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (const k of ["position", "color", "uv"]) this.geo.attributes[k].needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
    this.map.dispose();
  }
}
