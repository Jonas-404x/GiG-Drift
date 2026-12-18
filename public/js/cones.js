/* Pylonen: nur Optik, jeder Rechner rechnet seine eigenen. Sie fliegen beim Anfahren weg und stellen sich später wieder auf. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const H = 0.7;
export class Cones {
  constructor(scene, spots, cast) {
    const color = (g, c) => {
      const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c);
      for (let i = 0; i < n; i++) k.toArray(a, i * 3);
      return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    };
    const part = (r0, r1, y0, y1, c) => color(new THREE.CylinderGeometry(r1, r0, y1 - y0, 14, 1).translate(0, (y0 + y1) / 2 - H * 0.35, 0), c);
    const geo = mergeGeometries([
      color(new THREE.BoxGeometry(0.4, 0.045, 0.4).translate(0, 0.022 - H * 0.35, 0), "#17151a"),
      part(0.155, 0.122, 0.045, 0.22, "#ff4a12"), part(0.122, 0.092, 0.22, 0.37, "#f4f1ea"), part(0.092, 0.066, 0.37, 0.5, "#ff4a12"), part(0.066, 0.046, 0.5, 0.6, "#f4f1ea"), part(0.046, 0.03, 0.6, H, "#ff4a12"),
    ]);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), spots.length);
    this.mesh.castShadow = cast;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.list = spots.map(([x, z]) => ({ home: [x, z], p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), on: false, rest: 0 }));
    this.m = new THREE.Matrix4();
    this.one = new THREE.Vector3(1, 1, 1);
    this.dq = new THREE.Quaternion();
    this.list.forEach((c, i) => this.stand(c, i));
  }
  stand(c, i) {
    c.p.set(c.home[0], H * 0.35, c.home[1]);
    c.q.identity();
    c.on = false;
    this.place(c, i);
  }
  place(c, i) {
    this.mesh.setMatrixAt(i, this.m.compose(c.p, c.q, this.one));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /* cars: Physik-Zustände */
  update(dt, cars) {
    this.list.forEach((c, i) => {
      let near = false;
      for (const s of cars) {
        const dx = c.p.x - s.x, dz = c.p.z - s.z;
        if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
        near = true;
        const sh = Math.sin(s.heading), ch = Math.cos(s.heading), l = dx * ch - dz * sh, f = dx * sh + dz * ch;
        if (Math.abs(l) > 1.02 || Math.abs(f) > 2.3 || c.p.y > 1.2 || s.speed < 0.6) continue;
        // Geschwindigkeit des Blechs an der Stelle, dazu ein Stoß nach außen
        const vx = s.vx + s.yaw * dz, vz = s.vz - s.yaw * dx, out = Math.sign(l || 1) * (1.02 - Math.abs(l)) * 3;
        c.v.set(vx * 1.12 + ch * out + (Math.random() - 0.5) * 2, Math.min(5.5, 1 + s.speed * 0.16) * (0.7 + Math.random() * 0.6), vz * 1.12 - sh * out + (Math.random() - 0.5) * 2);
        c.w.set(vz, (Math.random() - 0.5) * 6, -vx).multiplyScalar(0.9);
        c.p.y = Math.max(c.p.y, 0.3);
        c.on = true;
        c.rest = 0;
      }
      if (!c.on) return;
      if (c.rest > 0) {
        c.rest += dt;
        if (c.rest > 9 && !near) this.stand(c, i);
        return;
      }
      c.v.y -= 12 * dt;
      c.p.addScaledVector(c.v, dt);
      const a = c.w.length() * dt;
      if (a > 1e-5) c.q.premultiply(this.dq.setFromAxisAngle(c.w.clone().normalize(), a)).normalize();
      // Liegend ist die Pylone nur noch so hoch wie ihr Fuß breit
      if (c.p.y < 0.17) {
        c.p.y = 0.17;
        c.v.y = c.v.y < -1.2 ? -c.v.y * 0.35 : 0;
        const k = Math.exp(-dt * 3.2);
        c.v.x *= k;
        c.v.z *= k;
        c.w.multiplyScalar(Math.exp(-dt * 4));
        if (c.v.lengthSq() < 0.05) {
          c.rest = 0.001;
          // Auf die Seite legen, Richtung bleibt
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.q), flat = new THREE.Vector3(up.x, 0.1, up.z);
          if (flat.lengthSq() < 0.05) flat.set(1, 0.1, 0);
          c.q.premultiply(this.dq.setFromUnitVectors(up, flat.normalize()));
        }
      }
      this.place(c, i);
    });
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
