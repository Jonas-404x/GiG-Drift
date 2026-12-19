/* Serienflügel und Endrohre stecken im Modell mit im Blech. Hier werden sie beim Laden herausgelöst: zusammenhängende Stücke,
   die ganz im angegebenen Kasten liegen, bilden ein eigenes Teil. So lassen sie sich abbauen oder ersetzen. */
import * as THREE from "three";

// [Teil, Wurzel im Modell, Werkstoff oder null, Test auf den Kasten des Stücks (Koordinaten am Auto)]
const RULES = {
  sx180: [["wing", "trunk", null, (b) => b.max.z < -1.88 && b.max.y > 0.9], ["exhaust", "body", /exhaust/, (b) => b.max.z < -1.2 && b.max.y < 0.5]],
  rx7: [["wing", "trunk", null, (b) => b.max.z < -1.5 && b.max.y > 0.98], ["exhaust", "body", null, pipes([-0.525, 0.26, -2.03], 0.14)]],
  lp770: [["wing", "body", null, (b) => b.max.z < -2.07 && b.max.y > 0.88]],
  ae86: [["exhaust", "body", null, pipes([0.465, 0.24, -2.03], 0.1)]],
  m3: [["exhaust", "body", null, pipes([0.287, 0.275, -2.185], 0.13)]],
};
/* Stücke rund um die Mündung, links wie rechts, die kürzer als ein halbes Auto sind */
function pipes([x, y, z], r) {
  return (b) => {
    const side = Math.sign(x), s = Math.sign(b.min.x + b.max.x) || 1, cx = ((b.min.x + b.max.x) / 2) * s * Math.abs(side);
    if (side < 0 && s > 0) return false;
    return Math.abs(cx - Math.abs(x)) < r && b.max.x - b.min.x < r * 2.4 && b.min.y > y - r && b.max.y < y + r && b.min.z < z + 0.12 && b.min.z > z - 0.12 && b.max.z < z + 1.2;
  };
}
/* Dreiecke zu zusammenhängenden Stücken verbinden. Gleiche Lage zählt als derselbe Punkt, auch wenn Normalen ihn teilen */
function pieces(g) {
  const p = g.attributes.position, n = p.count, up = new Int32Array(n), seen = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`, j = seen.get(k);
    up[i] = j ?? i;
    if (j === undefined) seen.set(k, i);
  }
  const root = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const ix = g.index, m = ix ? ix.count : n, at = (i) => (ix ? ix.getX(i) : i);
  for (let i = 0; i < m; i += 3) {
    const a = root(at(i));
    up[root(at(i + 1))] = a;
    up[root(at(i + 2))] = root(a);
  }
  const boxes = new Map();
  for (let i = 0; i < n; i++) {
    const r = root(i);
    if (!boxes.has(r)) boxes.set(r, new THREE.Box3());
    boxes.get(r).expandByPoint(v.fromBufferAttribute(p, i));
  }
  return { boxes, root, m, at };
}
/* parts = [[Werkstoff, Geometrie, Material?], …] einer Wurzel. Nimmt die Stücke heraus und liefert [[Teil, parts], …] */
export function splitStock(id, name, parts, [ox, oy, oz] = [0, 0, 0]) {
  const out = [], shift = new THREE.Vector3(ox, oy, oz);
  for (const [part, where, mat, test] of RULES[id] || []) {
    if (where !== name && name !== "body") continue;
    const taken = [];
    for (const p of [...parts]) {
      const g = p[1];
      if (mat && !mat.test(p[0])) continue;
      g.computeBoundingBox();
      const { boxes, root, m, at } = pieces(g), hit = new Set();
      for (const [r, b] of boxes) if (test(b.translate(shift))) hit.add(r);
      if (!hit.size) continue;
      const a = [], b = [];
      for (let i = 0; i < m; i += 3) (hit.has(root(at(i))) ? a : b).push(at(i), at(i + 1), at(i + 2));
      const own = g.clone();
      own.setIndex(a);
      own.userData = g.userData;
      taken.push([p[0], own, ...p.slice(2)]);
      if (b.length) g.setIndex(b);
      else parts.splice(parts.indexOf(p), 1);
    }
    if (taken.length) out.push([part, taken]);
  }
  return out;
}
