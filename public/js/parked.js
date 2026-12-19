/* Parkende Tuning-Autos: die Wagen aus der Garage, aber als Instanzen, damit ein voller Parkplatz kaum etwas kostet.
   Wo sie stehen, sagt shared/drift-parked.js. Gewöhnliche parkende Autos zeichnet traffic.js mit. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Car, loadCar, loadKit, defaultLook, onCar, onGround, shadowTex } from "./car.js";
const PK = window.GiGDriftParked;
/* Je Modell ein Umbau, wie er auf einem Treffen stehen könnte */
const STYLE = {
  s15: { lift: -4, camF: 4, camR: 4, wing: "wing_duck", rim: "#b98a4a" }, sx180: { lift: -4, camF: 5, camR: 3, wing: "wing_gt", rim: "#e8e6e0" }, ae86: { lift: -3, camF: 3, rim: "#1a1b1e" },
  rx7: { lift: -4, camR: 4, wing: "wing_bow", rim: "#d9a520" }, r34: { lift: -3, camF: 3, camR: 3, rim: "#2a2c30" },
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color();

/* Mittlere Farbe eines Bildes */
const mean = new Map();
function average(map) {
  const id = map.source.uuid;
  if (!mean.has(id)) {
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    c.width = c.height = 8;
    try {
      g.drawImage(map.image, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data, s = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 64 / 255;
      mean.set(id, new THREE.Color().setRGB(...s, THREE.SRGBColorSpace));
    } catch {
      mean.set(id, new THREE.Color(0x1a1a1c));
    }
  }
  return mean.get(id);
}
/* Ein fertiges Auto zu wenigen großen Teilen zusammenlegen. coarse = aus der Ferne: Bilder behalten nur die Lampen */
function bake(car, plain, coarse) {
  const sets = new Map(), Solid = plain ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  car.group.updateMatrixWorld(true);
  const inv = car.group.matrixWorld.clone().invert();
  const shown = (o) => !o || o === car.group || (o.visible && shown(o.parent));
  car.group.traverse((m) => {
    if (!m.isMesh || !shown(m) || m === car.contact || m === car.beam || Array.isArray(m.material) || !m.geometry.attributes.normal) return;
    const s = m.material, role = s === car.mats.paint ? "paint" : m.userData.role === "glass" || s.transparent ? "glass" : "";
    if (s.blending === THREE.AdditiveBlending || (s.transparent && role === "glass" && s.depthWrite === false && m.userData.role !== "glass")) return;
    const g = new THREE.BufferGeometry(), n = m.geometry.attributes.position.count;
    for (const k of ["position", "normal"]) g.setAttribute(k, m.geometry.attributes[k].clone());
    g.setAttribute("uv", m.geometry.attributes.uv ? m.geometry.attributes.uv.clone() : new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    // Alles ohne Bild wird ein einziges Teil: die Farbe wandert an die Ecken. Das spart die meisten Zeichenaufrufe.
    const solid = !role && (!s.map || (coarse && !m.geometry.userData.lamp)), tint = s.vertexColors && m.geometry.attributes.color, own = (s.color || new THREE.Color(1, 1, 1)).clone();
    if (solid && s.map) own.multiply(average(s.map));
    if (solid) {
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set(["r", "g", "b"].map((k, j) => own[k] * (tint ? tint.getComponent(i, j) : 1)), i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    }
    g.setIndex(m.geometry.index ? m.geometry.index.clone() : [...Array(n).keys()]);
    const W = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    g.applyMatrix4(W);
    // Gespiegelt eingebaute Teile (linke und rechte Bremse) zeigen sonst ihre Rückseite
    if (W.determinant() < 0) for (let i = 0, a = g.index.array; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]];
    const key = role || (solid ? "solid" : s.map.source.uuid);
    if (!sets.has(key)) {
      const mat = role === "paint" ? new Solid({ color: 0xffffff, ...(plain ? {} : { roughness: 0.28, metalness: 0.2 }) })
        : role === "glass" ? new Solid({ color: 0x0a0d10, side: THREE.DoubleSide, ...(plain ? {} : { roughness: 0.12, envMapIntensity: 0.6 }) })
        : new Solid({ map: s.map || null, color: solid ? 0xffffff : own, vertexColors: solid, alphaTest: s.alphaTest || 0, side: THREE.DoubleSide, ...(plain ? {} : { roughness: solid ? 0.55 : s.roughness ?? 0.6, metalness: solid ? 0.15 : Math.min(0.7, s.metalness ?? 0) }) });
      sets.set(key, { role, mat: onCar(mat), list: [] });
    }
    sets.get(key).list.push(g);
  });
  return [...sets.values()].map(({ role, mat, list }) => ({ role, mat, geo: mergeGeometries(list) }));
}

export class Parked {
  constructor(scene, list, q, potato) {
    this.group = new THREE.Group();
    this.list = list.filter((p) => p.tuner);
    this.q = q;
    this.potato = potato;
    this.kinds = {};
    this.owned = [];
    const geo = new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2), mat = onGround(new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.shade = this.make({ geo, mat }, this.list.length);
    this.shade.renderOrder = 1;
    this.shade.castShadow = false;
    scene.add(this.group);
  }
  make(p, n) {
    const m = new THREE.InstancedMesh(p.geo, p.mat, Math.max(1, n));
    m.frustumCulled = false;
    // Für den Schatten genügt die Karosserie
    m.castShadow = !this.potato && p.role === "paint";
    m.receiveShadow = !this.potato;
    m.count = 0;
    if (p.role === "paint") m.setColorAt(0, C.set(0xffffff));
    this.group.add(m);
    this.owned.push(p.geo, p.mat);
    return m;
  }
  async load(base) {
    for (const id of PK.TUNERS) {
      const n = this.list.filter((p) => p.tuner === id).length;
      if (!n || this.dead) continue;
      const look = { ...defaultLook(id), ...STYLE[id], car: id };
      await loadKit(look, true, base).catch(() => {});
      // Nah die leichte Fassung, weiter weg die ganz einfache
      const levels = await Promise.all((this.q > 0 && !this.potato ? [true, "far"] : ["far"]).map((l) => loadCar(id, l, base)));
      if (this.dead) return;
      const [near, far] = levels.map((m) => {
        const car = new Car(m, look, 0, base, null, false, this.potato);
        car.lamps(0, 0, 0);
        car.group.position.set(0, 0, 0);
        car.body.position.y = car.drop + look.lift / 100;
        const P = bake(car, this.potato, m.low === "far");
        car.dispose();
        return P.map((p) => this.make(p, n));
      });
      this.kinds[id] = far ? { near, far } : { near: [], far: near };
      this.at = null;
      await new Promise((ok) => setTimeout(ok, 30)); // zwischen zwei Modellen ein Bild zeichnen lassen
    }
  }
  /* Es bewegt sich nichts: neu sortiert wird nur, wenn eine Kamera ein Stück weiter ist */
  update(cams, height) {
    const at = cams.map((c) => c.position);
    if (this.at && this.hill === height && at.length === this.at.length && at.every((p, i) => p.distanceToSquared(this.at[i]) < 9)) return;
    this.at = at.map((p) => p.clone());
    const all = [this.shade, ...Object.values(this.kinds).flatMap((k) => [...k.near, ...k.far])], NEAR = [0, 13, 18][this.q], FAR = this.potato ? 90 : [110, 140, 190][this.q];
    for (const m of all) m.count = 0;
    // Genau gezeichnet werden nur die allernächsten, der Rest als einfache Fassung
    let fine = this.q > 1 ? 3 : 2;
    const dist = (p) => Math.min(...at.map((c) => Math.hypot(c.x - p.x, c.z - p.z)));
    for (const [d, p] of this.list.map((p) => [dist(p), p]).sort((a, b) => a[0] - b[0])) {
      const K = this.kinds[p.tuner];
      if (!K || d > FAR) continue;
      if (!p.mat4 || this.hill !== height) {
        const sh = Math.sin(p.heading) * 1.3, ch = Math.cos(p.heading) * 1.3, f = height(p.x + sh, p.z + ch), r = height(p.x - sh, p.z - ch), L = height(p.x + ch * 0.6, p.z - sh * 0.6), R = height(p.x - ch * 0.6, p.z + sh * 0.6);
        p.mat4 = new THREE.Matrix4().compose(V.set(p.x, (f + r) / 2, p.z), Q.setFromEuler(E.set(-Math.atan2(f - r, 2.6), p.heading, Math.atan2(L - R, 1.56), "YXZ")), ONE);
      }
      for (const m of K.near.length && d < NEAR && fine-- > 0 ? K.near : K.far) {
        m.setMatrixAt(m.count, p.mat4);
        if (m.instanceColor) m.setColorAt(m.count, C.set(p.paint));
        m.count++;
      }
      M.makeTranslation(0, 0.03, 0).premultiply(p.mat4);
      this.shade.setMatrixAt(this.shade.count++, M);
    }
    this.hill = height;
    for (const m of all) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  dispose() {
    this.dead = true;
    this.group.removeFromParent();
    this.group.traverse((m) => m.isInstancedMesh && m.dispose());
    for (const o of this.owned) o.dispose();
    for (const p of this.list) p.mat4 = null;
  }
}
