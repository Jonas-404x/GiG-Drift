/* Zeichnet den Stadtverkehr. Alle Autos eines Modells teilen sich ihre Teile (InstancedMesh), nah mit drehenden Rädern,
   weiter weg als einfache Fassung. Woher die Autos kommen, steht in shared/drift-traffic.js. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hover } from "./hover.js";
import { canvasTex } from "./world.js";
import { drawPlate } from "./decals.js";
import { loadModel, onCar, onGround, beamTex, shadowTex, BEAM_W, BEAM_L } from "./car.js";
const TR = window.GiGDriftTraffic, F = TR.FLAG;
const MAX = 220, STILL = window.GiGDriftParked.FLAG; // Verkehr und parkende Autos zusammen
/* Aus blender/prepare_traffic.py: Radradius, Achsen [x, y, z] vorn und hinten, Lampe */
const SIZE = {
  kiri10: { r: 0.303, axle: [[0.711, 0.303, 1.445], [0.711, 0.303, -1.3]], eye: 2.12 },
  kiri86: { r: 0.282, axle: [[0.718, 0.282, 1.352], [0.717, 0.282, -1.165]], eye: 2.14 },
  milano: { r: 0.28, axle: [[0.729, 0.281, 1.137], [0.729, 0.281, -1.322]], eye: 1.84 },
  compact: { r: 0.277, axle: [[0.63, 0.277, 0.955], [0.686, 0.277, -0.939]], eye: 1.36 },
  lct: { r: 0.354, axle: [[0.918, 0.354, 2.016], [0.835, 0.354, -1.497]], eye: 2.94 },
  kei: { r: 0.285, axle: [[0.631, 0.285, 1.319], [0.593, 0.285, -0.861]], eye: 1.67 },
};

/* Kennzeichen: Lage vorn und hinten [x, y, z] */
const PLATES = {
  kiri10: [[0, 0.41, 2.23], [0, 0.78, -2.145]],
  kiri86: [[0.35, 0.47, 2.2], [0, 0.68, -2.15]],
  milano: [[0, 0.42, 1.955], [0, 0.77, -1.885]],
  compact: [[0, 0.36, 1.39], [0, 0.77, -1.31]],
  lct: [[0, 0.42, 3.04], [0, 0.57, -2.8]],
  kei: [[0, 0.4, 1.71], [0, 0.56, -1.7]],
};
/* 64 Schilder auf einer Textur: 40 weiße für Privatwagen, 16 gelbe für Kei-Cars, 8 grüne für Lieferwagen */
function plateMaterial(plain) {
  const map = canvasTex(2048, 1024, (g) => {
    for (let i = 0; i < 64; i++) {
      const r = (k, n) => Math.floor((Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) * n);
      const num = [r(1, 9) + 1, r(2, 10), r(3, 10), r(4, 10)].join("");
      g.save();
      g.translate((i % 8) * 256, (i >> 3) * 128);
      g.scale(256 / 660, 128 / 330);
      drawPlate(g, 660, 330, {
        plate: i < 40 ? "jp" : i < 56 ? "kei" : "biz",
        pArea: ["品川", "横浜", "練馬", "足立", "川崎", "湘南", "多摩", "相模"][r(5, 8)], pClass: i < 40 ? 300 + r(6, 99) : i < 56 ? 480 + r(6, 19) : 100 + r(6, 99),
        pKana: "さすせそたちつてとなにぬねのはひふほまみむめもやゆよらりるろ"[r(7, 31)], pNum: num,
      });
      g.restore();
    }
  });
  map.anisotropy = 8;
  const m = new (plain ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ map, ...(plain ? {} : { roughness: 0.5 }) });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aNo;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv=(uv+vec2(mod(aNo,8.),7.-floor(aNo/8.)))/8.;");
  };
  m.customProgramCacheKey = () => "traffic-plate";
  return onCar(m);
}

/* Lampen je Auto über das Attribut aLit: x Fahrlicht, y Rücklicht mit Bremse, z Blinker links, w rechts */
function lampMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.25 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aLit; varying vec4 vLit; varying vec2 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt=position.xz; vLit=aLit;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vLit; varying vec2 vAt;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { vec3 c=diffuseColor.rgb; float l=max(c.r,max(c.g,c.b)), warm=max(0.,c.r-c.b), red=max(0.,c.r-max(c.g,c.b)), turn=vAt.x>0.?vLit.z:vLit.w;
        totalEmissiveRadiance+=vAt.y<0. ? vec3(1.,.04,.02)*vLit.y*(red+l*.12) : vec3(.9,.94,1.)*vLit.x*(.12+l*l);
        totalEmissiveRadiance+=vec3(1.,.32,.02)*turn*(warm*1.6+l*.35)*smoothstep(.35,.6,abs(vAt.x)); }`);
  };
  m.customProgramCacheKey = () => "traffic-lamp";
  return m;
}

/* Den Modellen fehlen Innenseiten: durch Fensterrahmen, Fugen und Mulden sah man quer durchs Auto.
   Rückseiten werden deshalb mitgezeichnet, als dunkles Gummi ohne Glanz. */
function closed(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.side = THREE.DoubleSide;
  m.shadowSide = THREE.BackSide;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "if(!gl_FrontFacing) outgoingLight=vec3(.0035,.0035,.004);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => key + "closed";
  return m;
}
/* Aus der Datei werden je Fassung (near, far, wheel) wenige große Teile: gleiche Rolle, gleiche Textur */
function parts(gltf, plain) {
  const sets = { near: new Map(), far: new Map(), wheel: new Map() };
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material.name, role = name.split("_")[0], lod = /^(near|far|wheel)/.exec(o.name || o.parent.name)?.[0] || /^(near|far|wheel)/.exec(o.parent?.name)?.[0];
    // Die mitgelieferten EU-Schilder weichen den japanischen
    if (!lod || /numberplate/i.test(name)) return;
    const g = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "uv"]) if (o.geometry.attributes[k]) g.setAttribute(k, o.geometry.attributes[k].clone());
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.setIndex(o.geometry.index);
    g.applyMatrix4(o.matrixWorld);
    const key = role + (o.material.map?.source.uuid || o.material.color.getHexString());
    if (!sets[lod].has(key)) sets[lod].set(key, { role, src: o.material, list: [] });
    sets[lod].get(key).list.push(g);
  });
  const mats = new Map(), Solid = plain ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const material = (key, { role, src }) => {
    if (!mats.has(key)) {
      const map = src.map;
      let m;
      if (role === "lamp") m = lampMaterial(map);
      else if (role === "paint") m = plain ? new Solid({ color: 0xffffff }) : new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.12 });
      else if (role === "glass") m = new Solid({ color: 0x080b0e, ...(plain ? {} : { roughness: 0.14, metalness: 0, envMapIntensity: 0.55 }) });
      else m = new Solid({ map, color: src.color, ...(plain ? {} : { roughness: role === "rim" ? 0.5 : 0.62 }) });
      if (role === "rim") m.color.multiplyScalar(0.44); // sonst strahlen helle Felgen im Dunkeln
      mats.set(key, onCar(role === "rim" || role === "glass" ? Object.assign(m, { side: THREE.DoubleSide }) : closed(m)));
    }
    return mats.get(key);
  };
  const out = {};
  for (const lod in sets) out[lod] = [...sets[lod]].map(([key, e]) => ({ role: e.role, geo: mergeGeometries(e.list.map((g) => (g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()])))), mat: material(key, e) }));
  out.mats = [...mats.values()];
  return out;
}

const M = new THREE.Matrix4(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
export class Traffic {
  constructor(scene, q, potato) {
    this.group = new THREE.Group();
    this.q = q;
    this.potato = potato;
    this.t = 0;
    this.kinds = [];
    this.spin = new Map();
    this.owned = [];
    const flat = (geo, mat, order) => {
      const m = new THREE.InstancedMesh(geo, onGround(hover(mat, order === 2 ? 0.7 : 0.12)), MAX);
      m.frustumCulled = false;
      m.renderOrder = order;
      m.count = 0;
      this.group.add(m);
      this.owned.push(geo, mat);
      return m;
    };
    this.shade = flat(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 1);
    this.beams = flat(new THREE.PlaneGeometry(BEAM_W, BEAM_L, 4, 8).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 }), 2);
    const pg = new THREE.PlaneGeometry(0.34, 0.17), pm = plateMaterial(potato);
    this.plates = new THREE.InstancedMesh(pg, pm, MAX * 2);
    this.plates.frustumCulled = false;
    this.plates.count = 0;
    pg.setAttribute("aNo", (this.plates.no = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 1)));
    this.group.add(this.plates);
    this.owned.push(pg, pm, pm.map);
    scene.add(this.group);
  }
  async load(base = "models/") {
    const got = await Promise.all(TR.KINDS.map((k) => loadModel(base + "traffic/" + k.id + ".glb")));
    if (this.dead) return;
    this.kinds = got.map((g, i) => {
      const id = TR.KINDS[i].id, P = parts(g, this.potato), all = [];
      const make = (p, n) => {
        const geo = p.geo, m = new THREE.InstancedMesh(geo, p.mat, n);
        m.frustumCulled = false;
        m.castShadow = !this.potato && p.role !== "glass";
        m.receiveShadow = !this.potato;
        m.count = 0;
        if (p.role === "lamp") geo.setAttribute("aLit", (m.lit = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)));
        if (p.role === "paint") m.setColorAt(0, C.set(0xffffff));
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(m);
        this.owned.push(geo);
        all.push(m);
        return m;
      };
      this.owned.push(...P.mats);
      return { id, ...SIZE[id], near: P.near.map((p) => make(p, MAX)), far: P.far.map((p) => make(p, MAX)), wheel: P.wheel.map((p) => make(p, MAX * 4)), all };
    });
  }
  /* list = Autos aus der Session, cams = Kameras, height(x, z), lit = Nacht */
  update(dt, list, cams, height, lit) {
    this.t += dt;
    for (const k of this.kinds) for (const m of k.all) m.count = 0;
    this.shade.count = this.beams.count = this.plates.count = 0;
    if (!this.kinds.length) return;
    const near = this.potato ? 0 : [30, 45, 70][this.q], far = this.potato ? 170 : 330, blink = this.t % 0.72 < 0.38 ? 1 : 0;
    for (const c of list) {
      let d = 1e9, seen = false;
      for (const cam of cams) {
        const dx = c.x - cam.position.x, dz = c.z - cam.position.z, l = Math.hypot(dx, dz);
        d = Math.min(d, l);
        cam.getWorldDirection(V);
        if (l < 22 || dx * V.x + dz * V.z > l * 0.2) seen = true;
      }
      const still = c.flags & STILL, on = lit && !still;
      if (!seen || d > (still ? (this.potato ? 100 : [120, 150, 190][this.q]) : far)) continue;
      const i = (c.id >> 3) & 7, K = this.kinds[i], S = TR.KINDS[i], sh = Math.sin(c.heading), ch = Math.cos(c.heading);
      // Wer parkt, steht immer auf demselben Boden
      if (still && c.hill !== height) (c.hill = height), (c.yf = height(c.x + sh * S.base, c.z + ch * S.base)), (c.yr = height(c.x - sh * S.base, c.z - ch * S.base));
      const yf = still ? c.yf : height(c.x + sh * S.base, c.z + ch * S.base), yr = still ? c.yr : d < 160 ? height(c.x - sh * S.base, c.z - ch * S.base) : yf;
      // Nickt beim Bremsen leicht nach vorn
      let w = this.spin.get(c.id);
      if (!w) this.spin.set(c.id, (w = { a: 0, dip: 0, turn: 0, h: c.heading }));
      w.at = this.t;
      w.a = (w.a + (Math.min(c.v, 24) / K.r) * dt) % 6.2832;
      w.dip += ((c.flags & F.brake && c.v > 1 ? 0.016 : 0) - w.dip) * Math.min(1, dt * 6);
      if (dt > 0 && c.v > 0.5) w.turn += (Math.max(-0.5, Math.min(0.5, (Math.atan2(Math.sin(c.heading - w.h), Math.cos(c.heading - w.h)) / dt / c.v) * S.base * 2)) - w.turn) * Math.min(1, dt * 8);
      w.h = c.heading;
      const tilt = -Math.atan2(yf - yr, S.base * 2);
      Q.setFromEuler(E.set(tilt, c.heading, 0, "YXZ"));
      B.compose(V.set(c.x, (yf + yr) / 2, c.z), Q, ONE);
      M.multiplyMatrices(B, new THREE.Matrix4().makeRotationX(w.dip));
      const warn = c.flags & F.hazard, left = warn || c.flags & F.left ? blink : 0, right = warn || c.flags & F.right ? blink : 0;
      const isNear = d < (still ? near * 0.4 : near);
      for (const m of isNear ? K.near : K.far) {
        const n = m.count++;
        m.setMatrixAt(n, isNear ? M : B);
        if (m.instanceColor) m.setColorAt(n, C.set(TR.paintOf(c)));
        if (m.lit) m.lit.setXYZW(n, on ? 5 : still ? 0.02 : 0.15, (on ? 1.6 : 0) + (c.flags & F.brake ? 7 : 0), left * 6, right * 6);
      }
      if (isNear)
        for (let a = 0; a < 4; a++) {
          const [x, y, z] = K.axle[a >> 1], side = a & 1 ? -1 : 1;
          // Rechts gedreht eingebaut: dort läuft das Rad andersherum
          Q.setFromEuler(E.set(w.a * side, (side < 0 ? Math.PI : 0) + (a < 2 ? w.turn : 0), 0, "YXZ"));
          M.compose(V.set(x * side, y, z), Q, ONE).premultiply(B);
          for (const m of K.wheel) m.setMatrixAt(m.count++, M);
        }
      if (d < 90)
        PLATES[K.id].forEach((p, back) => {
          const n = this.plates.count++, no = c.id >> 6;
          M.makeRotationY(back ? Math.PI : 0).setPosition(p[0], p[1], p[2]).premultiply(B);
          this.plates.setMatrixAt(n, M);
          this.plates.no.setX(n, i === 5 ? 40 + (no % 16) : i === 4 ? 56 + (no % 8) : no % 40);
        });
      if (d < 130) {
        M.makeScale(S.w * 1.62, 1, S.len * 1.28).premultiply(B);
        M.elements[13] += 0.03;
        this.shade.setMatrixAt(this.shade.count++, M);
        if (on) {
          M.makeTranslation(0, 0.07, K.eye + BEAM_L / 2).premultiply(B);
          this.beams.setMatrixAt(this.beams.count++, M);
        }
      }
    }
    for (const m of [this.shade, this.beams, this.plates, ...this.kinds.flatMap((k) => k.all)]) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (m.lit) m.lit.needsUpdate = true;
      if (m.no) m.no.needsUpdate = true;
    }
    if (this.spin.size > 300) for (const [id, w] of this.spin) if (this.t - w.at > 5) this.spin.delete(id);
  }
  dispose() {
    this.dead = true;
    this.group.removeFromParent();
    for (const k of this.kinds) for (const m of k.all) m.dispose();
    this.shade.dispose();
    this.beams.dispose();
    this.plates.dispose();
    for (const o of this.owned) o.dispose();
  }
}
