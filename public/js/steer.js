/* Zubehörlenkräder aus Grundformen. Sie sitzen am Gelenk des Serienlenkrads und drehen mit ihm.
   Gebaut wird in der Ebene z = 0, +z zeigt zum Fahrer. */
import * as THREE from "three";

// r = Radius, tube = Dicke des Kranzes, deep = wie weit der Kranz vor der Nabe steht, spokes = Winkel der Speichen, flat = unten abgeflacht
const KIND = {
  dish: { r: 0.17, tube: 0.0145, deep: 0.085, spokes: [0, 120, 240], rim: 0x17171a, rough: 0.62, spoke: 0xc9ccd2, holes: true },
  wood: { r: 0.178, tube: 0.0125, deep: 0.04, spokes: [30, 150, 270], rim: 0x6a3314, rough: 0.28, spoke: 0xd5d8dd, holes: true, coat: true },
  race: { r: 0.163, tube: 0.0165, deep: 0.05, spokes: [0, 180, 270], rim: 0x131316, rough: 0.9, spoke: 0x1b1b1f, flat: true, mark: true },
  drift: { r: 0.175, tube: 0.0155, deep: 0.075, spokes: [30, 150, 270], rim: 0x1a1a1e, rough: 0.96, spoke: 0x18181b, holes: true, mark: true },
  spoke4: { r: 0.18, tube: 0.0135, deep: 0.035, spokes: [12, 168, 225, 315], rim: 0x141416, rough: 0.7, spoke: 0x222226 },
};
class Ring extends THREE.Curve {
  constructor(r, flat) {
    super();
    this.r = r;
    this.flat = flat;
  }
  getPoint(t, o = new THREE.Vector3()) {
    const a = t * Math.PI * 2, x = Math.cos(a) * this.r, y = Math.sin(a) * this.r, low = -this.r * 0.76;
    return o.set(x, this.flat && y < low ? low + (y - low) * 0.12 : y, 0);
  }
}
/* axis = Drehachse des Lenkrads im Auto: sie zeigt zum Armaturenbrett, der Fahrer sitzt dahinter */
export function steerWheel(kind, color, axis) {
  const K = KIND[kind] || KIND.dish, g = new THREE.Group(), ring = new Ring(K.r, K.flat);
  const rim = new THREE.MeshPhysicalMaterial({ color: color || K.rim, roughness: K.rough, clearcoat: K.coat ? 1 : 0, clearcoatRoughness: 0.12 }), metal = new THREE.MeshStandardMaterial({ color: K.spoke, roughness: 0.3, metalness: K.spoke > 0x888888 ? 1 : 0.4, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.5 }), accent = new THREE.MeshStandardMaterial({ color: 0xe8452a, roughness: 0.5 });
  const put = (geo, mat, role) => {
    const m = new THREE.Mesh(geo, mat);
    m.userData.role = role;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  put(new THREE.TubeGeometry(ring, 72, K.tube, 12, true), rim, "interior").position.z = K.deep;
  for (const deg of K.spokes) {
    const a = THREE.MathUtils.degToRad(deg), end = ring.getPoint(deg / 360), L = Math.hypot(end.x, end.y) - 0.026, s = new THREE.Shape();
    // Speiche verjüngt sich leicht und trägt Löcher
    s.moveTo(0, -0.017);
    s.lineTo(L, -0.0115);
    s.lineTo(L, 0.0115);
    s.lineTo(0, 0.017);
    if (K.holes) for (let i = 0; i < 3; i++) {
      const h = new THREE.Path();
      h.absarc(L * (0.3 + i * 0.24), 0, 0.0078 - i * 0.0014, 0, 7);
      s.holes.push(h);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false, curveSegments: 8 });
    const m = put(geo, metal, "interior");
    m.position.set(Math.cos(a) * 0.026, Math.sin(a) * 0.026, 0.006);
    // Nach außen hin zum Fahrer hochgezogen: daher kommt die Schüssel
    m.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(K.deep - 0.006, L)));
    m.scale.x = Math.hypot(L, K.deep - 0.006) / L;
  }
  put(new THREE.CylinderGeometry(0.036, 0.042, 0.016, 32).rotateX(Math.PI / 2), dark, "interior").position.z = 0.008;
  put(new THREE.CylinderGeometry(0.024, 0.026, 0.012, 28).rotateX(Math.PI / 2), dark, "interior").position.z = 0.02;
  put(new THREE.TorusGeometry(0.0245, 0.0022, 8, 32), accent, "interior").position.z = 0.026;
  put(new THREE.CylinderGeometry(0.028, 0.034, 0.05, 24).rotateX(Math.PI / 2), dark, "interior").position.z = -0.024;
  for (let i = 0; i < 6; i++) put(new THREE.SphereGeometry(0.0032, 8, 6), metal, "interior").position.set(Math.cos((i * Math.PI) / 3) * 0.031, Math.sin((i * Math.PI) / 3) * 0.031, 0.017);
  // Farbige Marke oben: zeigt beim Driften, wo geradeaus ist
  if (K.mark) put(new THREE.TorusGeometry(K.r, K.tube * 1.04, 12, 10, 0.16).rotateZ(Math.PI / 2 - 0.08), accent, "interior").position.z = K.deep;
  // Zum Fahrer drehen: +z gegen die Fahrtrichtung, oben bleibt oben
  const z = axis.clone().normalize();
  if (z.z > 0) z.negate();
  const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
  return g;
}
