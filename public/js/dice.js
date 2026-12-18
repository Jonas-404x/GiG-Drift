/* Würfel am Innenspiegel: zwei Pendel an Fäden im Bezugssystem der Karosserie.
   Beschleunigen, Bremsen, Querkräfte, Drehen und Stöße wirken als Scheinkräfte, danach schwingen sie lange aus. */
import * as THREE from "three";

const G0 = 9.81, SUB = 1 / 240, SIZE = 0.056, { clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), quat = new THREE.Quaternion();

export class Dice {
  constructor(car, M) {
    this.car = car;
    this.mat = new THREE.MeshBasicMaterial({ color: 0x8d8478 });
    this.geo = new THREE.CylinderGeometry(0.0011, 0.0011, 1, 5).translate(0, 0.5, 0);
    this.list = [["dice_a", -0.012, 0.094], ["dice_b", 0.014, 0.128]].map(([n, x, len], i) => {
      const g = new THREE.Group(), line = new THREE.Mesh(this.geo, this.mat), top = new THREE.Vector3(x, 0.949, 0.166);
      car.add(g, M[n]);
      car.body.add(g, line);
      return { g, line, top, len, p: top.clone().setY(top.y - len), v: new THREE.Vector3(), spin: i * 0.3, spinV: 0 };
    });
    this.a = new THREE.Vector3();
    this.rest = 0;
    this.pose();
  }
  kick(x, y, z) {
    for (const d of this.list) {
      d.v.add(tmp.set(x * (0.8 + Math.random() * 0.4), y, z * (0.8 + Math.random() * 0.4)));
      d.spinV += (Math.random() - 0.5) * 14;
    }
  }
  /* Fahrt: Beschleunigung aus der Änderung der Geschwindigkeit, damit auch Stöße ankommen */
  drive(s, dt) {
    if (dt <= 0) return;
    const sh = Math.sin(s.heading), ch = Math.cos(s.heading), w = this.was;
    if (w && Math.hypot(s.x - w.x, s.z - w.z) < 4) {
      const lim = (v) => clamp(v, -32, 32), ax = (s.vx - w.vx) / dt, az = (s.vz - w.vz) / dt, k = 1 - Math.exp(-dt * 26);
      this.a.x += (lim(ax * ch - az * sh) - this.a.x) * k;
      this.a.z += (lim(ax * sh + az * ch) - this.a.z) * k;
    }
    this.was = { x: s.x, z: s.z, vx: s.vx, vz: s.vz };
    this.step(dt, s.yaw || 0, this.car.body.rotation.x, this.car.body.rotation.z, s.speed);
  }
  step(dt, yaw = 0, pitch = 0, roll = 0, speed = 0) {
    this.rest = Math.min(this.rest + dt, 0.1);
    // Die Fahrbahn gibt ständig kleine Stöße weiter
    const buzz = Math.min(1, speed / 30) * 5, noise = () => (Math.random() - 0.5) * buzz;
    const gx = -this.a.x - G0 * Math.sin(roll), gz = -this.a.z + G0 * Math.sin(pitch), c = Math.cos(yaw * SUB), n = Math.sin(yaw * SUB);
    const [A, B] = this.list;
    while (this.rest >= SUB) {
      this.rest -= SUB;
      for (const { p, v } of this.list) {
        // Die Schwingung bleibt im Raum stehen, während sich das Auto darunter wegdreht
        const vx = v.x * c - v.z * n, vz = v.x * n + v.z * c;
        v.set(vx + (gx + noise()) * SUB, v.y - (G0 + noise() * 2) * SUB, vz + (gz + noise()) * SUB).multiplyScalar(1 - 0.55 * SUB);
        p.addScaledVector(v, SUB);
      }
      const gap = tmp.copy(B.p).sub(A.p), far = gap.length();
      if (far < SIZE && far > 1e-4) {
        // Würfel stoßen sich voneinander ab
        gap.multiplyScalar(1 / far);
        const push = (SIZE - far) / 2, hit = gap.dot(tmp2.copy(B.v).sub(A.v));
        A.p.addScaledVector(gap, -push);
        B.p.addScaledVector(gap, push);
        if (hit < 0) (A.v.addScaledVector(gap, hit * 0.75), B.v.addScaledVector(gap, -hit * 0.75));
      }
      for (const d of this.list) {
        // Faden: feste Länge
        const r = tmp.copy(d.p).sub(d.top);
        if (r.y > -0.012) r.y = -0.012;
        r.normalize();
        d.p.copy(d.top).addScaledVector(r, d.len);
        d.v.addScaledVector(r, -d.v.dot(r));
        d.spinV += (-d.spin * 5 - d.spinV * 0.7 - yaw * 3 + (d.v.x * r.z - d.v.z * r.x) * 6) * SUB;
        d.spin += d.spinV * SUB;
      }
    }
    this.pose();
  }
  pose() {
    for (const d of this.list) {
      d.line.position.copy(d.p);
      d.line.scale.y = d.len;
      d.line.quaternion.setFromUnitVectors(UP, tmp.copy(d.top).sub(d.p).normalize());
      d.g.position.copy(d.p);
      d.g.quaternion.copy(d.line.quaternion).multiply(quat.setFromAxisAngle(UP, d.spin));
    }
  }
  dispose() {
    this.mat.dispose();
    this.geo.dispose();
  }
}
