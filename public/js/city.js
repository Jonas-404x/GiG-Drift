/* Midori City: große Stadt am Abend. Straßenraster, Kreisel und Häuserblöcke kommen aus track.lot,
   damit Grafik und Kollision zusammenpassen. Höhe ist nur Optik: Gehwege, Rampen, Hochstraße. */
import { buildCoast, buildHorizon } from "./coast.js";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTex, roadMaterial, signAtlas, FONT } from "./world.js";

const TAU = Math.PI * 2, P = window.GiGDriftPhysics, { clamp, smooth } = P, WALK = 0.13;

/* ---------- Höhe ---------- */
export function cityHeight(track) {
  const { city, islands } = track.lot, { IN, X, Z, deck, ramp } = city, houses = islands.filter((e) => e[5].walk), base = [0, 0, IN, IN, 42],
    wide = (S) => S.filter((s) => s[1] === 13).map((s) => s[0]), ax = wide(X), az = wide(Z), up = (v) => deck * smooth(ramp[0], ramp[1], Math.abs(v));
  const xz = (x, z) => {
    if (x > city.OUT || z > city.OUT) return city.coast.height(x,z);
    if ((Math.abs(x) > IN - 45 || Math.abs(z) > IN - 45) && P.boxDist(base, x, z) >= 0) return deck;
    let y = 0;
    if (Math.abs(z) > ramp[0]) for (const c of ax) if (Math.abs(x - c) < 13.4) y = up(z);
    if (Math.abs(x) > ramp[0]) for (const c of az) if (Math.abs(z - c) < 13.4) y = up(x);
    if (y > WALK) return y;
    for (const e of houses) {
      const dx = Math.abs(x - e[0]) - e[2], dz = Math.abs(z - e[1]) - e[3];
      if (dx > 4.3 || dz > 4.3) continue;
      // Gehweg: je nach Seite verschieden breit
      const w = e[5].walk, side = dx > dz ? w[x > e[0] ? 1 : 0] : w[z > e[1] ? 3 : 2], d = P.boxDist(e, x, z);
      if (d < side + 0.12) y = Math.max(y, WALK * (1 - smooth(side - 0.12, side + 0.12, d)));
    }
    return y;
  };
  return { xz, road: () => 0, at: xz, slope: () => 0 };
}

/* ---------- Sammler: viele Vierecke in einem Netz ---------- */
class Quads {
  constructor(colors) {
    this.p = [];
    this.n = [];
    this.t = [];
    this.c = colors ? [] : null;
    this.i = [];
  }
  // Vier Ecken gegen den Uhrzeigersinn, uv je Ecke
  quad(a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1], col) {
    const k = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    this.p.push(...a, ...b, ...c, ...d);
    for (let e = 0; e < 4; e++) this.n.push(nx / l, ny / l, nz / l);
    this.t.push(...uv);
    if (this.c) for (let e = 0; e < 4; e++) this.c.push(col.r, col.g, col.b);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Quader ohne Boden; uv(Seite, Breite, Höhe)
  box(x, y, z, w, h, d, col, uv) {
    const [a, b, c, e, g] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h], f = (i, l) => uv?.(i, l, h);
    this.quad([a, y, e], [b, y, e], [b, g, e], [a, g, e], f(0, w), col);
    this.quad([b, y, c], [a, y, c], [a, g, c], [b, g, c], f(1, w), col);
    this.quad([b, y, e], [b, y, c], [b, g, c], [b, g, e], f(2, d), col);
    this.quad([a, y, c], [a, y, e], [a, g, e], [a, g, c], f(3, d), col);
    this.quad([a, g, e], [b, g, e], [b, g, c], [a, g, c], f(4, w), col);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.t, 2));
    if (this.c) g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}

/* ---------- Fassaden: 8 Fenster x 8 Stockwerke je Kachel (24 x 26,4 m) ---------- */
const STYLES = [
  { wall: "#c9c2b4", kind: "balcony", glass: "#2c3a48", lit: 0.34 },
  { wall: "#8a5a48", kind: "window", glass: "#27313c", lit: 0.3 },
  { wall: "#4b6274", kind: "curtain", glass: "#5d7d96", lit: 0.36 },
  { wall: "#9a9ba0", kind: "band", glass: "#34424f", lit: 0.42 },
  { wall: "#d8cbb2", kind: "window", glass: "#2b3540", lit: 0.32 },
  { wall: "#3a3d46", kind: "curtain", glass: "#3a4c60", lit: 0.4 },
  { wall: "#b7a08c", kind: "balcony", glass: "#33404a", lit: 0.36 },
];
function facade(st, R) {
  const C = 64, N = 8, S = C * N, make = (draw, srgb = true) => {
    const t = canvasTex(S, S, draw, { srgb, aniso: 8 });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const cells = Array.from({ length: N * N }, () => ({ on: R() < st.lit, warm: R() < 0.72, l: 0.55 + R() * 0.45, cur: R(), v: R() }));
  // Fensterfläche in einer Zelle
  const win = { balcony: [7, 12, 50, 38], window: [13, 14, 38, 34], curtain: [2, 3, 60, 56], band: [0, 16, 64, 30] }[st.kind];
  const map = make((g) => {
    g.fillStyle = st.wall;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 5200; i++) (g.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${R() * 0.05})`), g.fillRect(R() * S, R() * S, 2 + R() * 5, 1 + R() * 3);
    if (st.kind === "window") for (let y = 0; y < S; y += 8) (g.fillStyle = "rgba(0,0,0,.09)"), g.fillRect(0, y, S, 1);
    cells.forEach((c, i) => {
      const x = (i % N) * C, y = Math.floor(i / N) * C, [a, b, w, h] = win;
      // Glas spiegelt den Himmel: oben heller
      const s = g.createLinearGradient(0, y + b, 0, y + b + h);
      s.addColorStop(0, shade(st.glass, 1.35 + c.v * 0.25));
      s.addColorStop(1, shade(st.glass, 0.72));
      g.fillStyle = s;
      g.fillRect(x + a, y + b, w, h);
      if (c.on) (g.fillStyle = c.warm ? `rgba(255,206,140,${0.5 * c.l})` : `rgba(214,232,255,${0.45 * c.l})`), g.fillRect(x + a, y + b, w, h);
      g.fillStyle = `rgba(236,226,208,${0.25 + c.v * 0.3})`;
      if (c.cur < 0.35) g.fillRect(x + a, y + b, w * (0.18 + c.cur), h);
      else if (c.cur > 0.8) g.fillRect(x + a, y + b, w, h * (c.cur - 0.6));
      g.fillStyle = shade(st.wall, 0.55);
      if (st.kind !== "band") g.fillRect(x + a + w / 2 - 1, y + b, 2, h);
      else g.fillRect(x, y + b, 3, h);
      if (st.kind === "window") (g.fillStyle = shade(st.wall, 1.18)), g.fillRect(x + a - 3, y + b + h, w + 6, 3), (g.fillStyle = "rgba(0,0,0,.28)"), g.fillRect(x + a, y + b, w, 3);
      if (st.kind === "curtain") (g.fillStyle = shade(st.wall, 0.6)), g.fillRect(x, y, 2, C), g.fillRect(x, y, C, 3);
      if (st.kind === "balcony") {
        // Balkonbrüstung mit Schatten darüber
        g.fillStyle = "rgba(0,0,0,.42)";
        g.fillRect(x + 3, y + 8, 58, 6);
        g.fillStyle = shade(st.wall, 1.12);
        g.fillRect(x + 2, y + 42, 60, 19);
        g.fillStyle = "rgba(0,0,0,.14)";
        for (let k = 0; k < 10; k++) g.fillRect(x + 5 + k * 6, y + 44, 1, 15);
        g.fillStyle = shade(st.wall, 0.8);
        g.fillRect(x, y, 3, C);
        if (c.v > 0.72) (g.fillStyle = "#e7e7e3"), g.fillRect(x + 44, y + 30, 12, 11), (g.fillStyle = "#8d8f92"), g.fillRect(x + 47, y + 32, 6, 7);
      }
    });
  });
  const glow = make((g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, S, S);
    cells.forEach((c, i) => {
      if (!c.on) return;
      const x = (i % N) * C, y = Math.floor(i / N) * C, [a, b, w, h] = win, hh = st.kind === "balcony" ? 29 : h, s = g.createLinearGradient(0, y + b, 0, y + b + hh);
      const col = c.warm ? [255, 190, 112] : [196, 220, 255];
      s.addColorStop(0, `rgba(${col},${c.l})`);
      s.addColorStop(1, `rgba(${col},${c.l * 0.45})`);
      g.fillStyle = s;
      g.fillRect(x + a, y + b, w, hh);
      g.fillStyle = "rgba(0,0,0,.45)";
      if (c.cur < 0.35) g.fillRect(x + a, y + b, w * (0.18 + c.cur), hh);
      g.fillStyle = "#000";
      if (st.kind !== "band") g.fillRect(x + a + w / 2 - 1, y + b, 2, hh);
    });
  });
  const rough = make((g) => {
    g.fillStyle = "rgb(0,215,0)";
    g.fillRect(0, 0, S, S);
    g.fillStyle = "rgb(0,38,0)";
    cells.forEach((c, i) => g.fillRect((i % N) * C + win[0], Math.floor(i / N) * C + win[1], win[2], st.kind === "balcony" ? 29 : win[3]));
  }, false);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.25, roughnessMap: rough, roughness: 1, metalness: 0.05, envMapIntensity: 1.15 });
}
const shade = (hex, k) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

export function buildTown({ track, root, add, inst, std, R, M, q, anim, H }) {
  const lot = track.lot, { IN, OUT, X, Z, blocks, deck } = lot.city, MID = (IN + OUT) / 2, wide = (s) => s[1] === 13, glow = (c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) });
  const col = (c) => new THREE.Color(c), vmat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });

  /* ---------- Boden, Straßen, Gehwege ---------- */
  const asphalt = roadMaterial(track, "mountain", q), world = (g, k) => {
    // Textur nach Metern statt nach Fläche
    const p = g.attributes.position, u = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) (u[i * 2] = p.getX(i) / k), (u[i * 2 + 1] = p.getZ(i) / k);
    g.setAttribute("uv", new THREE.BufferAttribute(u, 2));
    return g;
  };
  asphalt.envMapIntensity = 0.6;
  const road = add(world(new THREE.PlaneGeometry(IN * 2, IN * 2).rotateX(-Math.PI / 2), 11), asphalt);
  add(new THREE.BoxGeometry(1500, 6, 1500), std(M.ground, { roughness: 1 })).position.set(-430,-3.4,-430);

  // Umriss eines Rechtecks mit runden Ecken, gegen den Uhrzeigersinn von oben
  const outline = (x0, x1, z0, z1, r, n = 8) => {
    const o = [];
    for (const [cx, cz, rr, a] of [[x1 - r[3], z1 - r[3], r[3], 0], [x0 + r[2], z1 - r[2], r[2], 1], [x0 + r[0], z0 + r[0], r[0], 2], [x1 - r[1], z0 + r[1], r[1], 3]])
      for (let i = 0; i <= n; i++) {
        const b = ((a + i / n) * Math.PI) / 2;
        o.push([cx + Math.cos(b) * rr, cz + Math.sin(b) * rr]);
      }
    return o;
  };
  const paver = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#8f8b86";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++)
      for (let x = -1; x < 8; x++) {
        const l = 50 + R() * 11;
        g.fillStyle = `hsl(${24 + R() * 12} 7% ${l}%)`;
        g.fillRect(x * 64 + (y % 2) * 32 + 1.5, y * 32 + 1.5, 61, 29);
      }
    for (let i = 0; i < 2600; i++) (g.fillStyle = `rgba(0,0,0,${R() * 0.12})`), g.fillRect(R() * w, R() * h, 2 + R() * 3, 2);
  });
  paver.wrapS = paver.wrapT = THREE.RepeatWrapping;
  const walks = new Quads(), kerbs = new Quads(true), kerb = col("#b9b6ae"), grassQ = new Quads(), slab = (Q, o, y, k) => {
    // Konvexe Fläche als Fächer aus Vierecken
    for (let i = 1; i < o.length - 1; i += 2) {
      const v = [o[0], o[i], o[i + 1], o[Math.min(i + 2, o.length - 1)]].map(([x, z]) => [x, y, z]).reverse();
      Q.quad(...v, v.flatMap((e) => [e[0] / k, e[2] / k]));
    }
  };
  // Ränder sind überall bekannt: auch der Platz bekommt einen Gehweg
  for (const b of lot.islands.filter((e) => e[5].walk)) {
    const w = b[5].walk, [x, z, a, c, r] = b, o = outline(x - a - w[0], x + a + w[1], z - c - w[2], z + c + w[3], r.map((v, i) => (w[i % 2] && w[2 + (i >> 1)] ? v + Math.min(w[i % 2], w[2 + (i >> 1)]) : v)), 10);
    slab(walks, o, WALK, 3.2);
    o.forEach((p, i) => {
      const n = o[(i + 1) % o.length];
      if (Math.hypot(n[0] - p[0], n[1] - p[1]) < 0.01) return;
      kerbs.quad([n[0], -0.02, n[1]], [p[0], -0.02, p[1]], [p[0], WALK, p[1]], [n[0], WALK, n[1]], undefined, kerb);
      // Bordstein oben
      const m = (v) => [v[0] + (x - v[0]) * (0.2 / Math.hypot(x - v[0], z - v[1])), v[1] + (z - v[1]) * (0.2 / Math.hypot(x - v[0], z - v[1]))], pi = m(p), ni = m(n);
      kerbs.quad([n[0], WALK + 0.004, n[1]], [p[0], WALK + 0.004, p[1]], [pi[0], WALK + 0.004, pi[1]], [ni[0], WALK + 0.004, ni[1]], undefined, kerb);
    });
  }
  add(walks.geo(), new THREE.MeshStandardMaterial({ map: paver, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: 1 }));
  add(kerbs.geo(), vmat());

  /* ---------- Markierungen: ein Netz aus Streifen ---------- */
  const paint = new Quads(true), white = col("#d6d3ca"), yellow = col("#d8a02c"), redP = col("#b8372c"), UP = 0.016;
  const strip = (x0, z0, x1, z1, w, c = white, y = UP) => {
    const d = Math.hypot(x1 - x0, z1 - z0), nx = ((z1 - z0) / d) * (w / 2), nz = (-(x1 - x0) / d) * (w / 2), f = typeof y === "function" ? y : () => y;
    paint.quad([x0 + nx, f(x0, z0), z0 + nz], [x0 - nx, f(x0, z0), z0 - nz], [x1 - nx, f(x1, z1), z1 - nz], [x1 + nx, f(x1, z1), z1 + nz], undefined, c);
  };
  const line = (x0, z0, x1, z1, w, c, on = 0, off = 0, y) => {
    const d = Math.hypot(x1 - x0, z1 - z0);
    if (d < 0.5) return;
    const ux = (x1 - x0) / d, uz = (z1 - z0) / d;
    for (let s = 0; s < d; s += on ? on + off : 6) {
      const e = Math.min(d, s + (on || 6));
      strip(x0 + ux * s, z0 + uz * s, x0 + ux * e, z0 + uz * e, w, c, y);
    }
  };
  const ring = (x, z, r, w, c, n, gap = 0, a0 = 0) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU, b = a0 + ((i + 1 - gap) / n) * TAU, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)], cc = typeof c === "function" ? c(i) : c;
      paint.quad([x + A[0] * (r - w), UP, z + A[1] * (r - w)], [x + B[0] * (r - w), UP, z + B[1] * (r - w)], [x + B[0] * (r + w), UP, z + B[1] * (r + w)], [x + A[0] * (r + w), UP, z + A[1] * (r + w)], undefined, cc);
    }
  };
  const lamps = [], signals = [], trees = [], poles = [], ry = (x, z) => H.xz(x, z) + 0.03;
  // Eine Straße entlang der z-Achse; flip tauscht die Achsen
  const street = (s, cross, flip) => {
    const [c, hw, w] = s, half = hw - w, big = wide(s), L = (a, t, b, u, ...o) => (flip ? line(t, a, u, b, ...o) : line(a, t, b, u, ...o));
    const bounds = [[-IN, 0], ...cross.map((e) => [e[0], e[1], wide(e)]), [IN, 0]];
    for (let i = 0; i < bounds.length - 1; i++) {
      const [a, ah, aw] = bounds[i], [b, bh, bw] = bounds[i + 1], z0 = a + ah + (ah ? (big && aw ? 25 : 9) : big ? 2 : 4), z1 = b - bh - (bh ? (big && bw ? 25 : 9) : big ? 2 : 4);
      const y = ah && bh ? UP : ry;
      if (big) {
        for (const o of [-0.16, 0.16]) L(c + o, z0, c + o, z1, 0.12, yellow, 0, 0, y);
        for (const o of [-1, 1]) L(c + o * half * 0.5, z0, c + o * half * 0.5, z1, 0.14, white, 3, 5, y);
      } else L(c, z0, c, z1, 0.13, yellow, 3, 3, y);
      for (const o of [-1, 1]) L(c + o * (half - 0.3), z0, c + o * (half - 0.3), z1, 0.13, white, 0, 0, y);
      // Zebrastreifen und Haltelinie vor jeder Kreuzung
      for (const [e, dir, h] of [[z0, -1, ah], [z1, 1, bh]]) {
        if (!h) continue;
        for (let u = -half + 0.7; u < half - 0.3; u += 0.95) L(c + u, e + dir * 1.2, c + u, e + dir * 4.6, 0.48, white);
        // Links fahren: Haltelinie nur auf der Seite, die auf die Kreuzung zufährt
        const lane = (flip ? -dir : dir) > 0 ? 1 : -1;
        // Richtungspfeile mit Schaft und Doppelspitze, schmale Abläufe am Bordstein.
        if(ah&&bh){
          const a=c+lane*half*(big?.25:.5),tip=e-dir*4;
          L(a,tip-dir*4,a,tip,.24,white);
          for(const k of [-1,1]) L(a,tip,a+k*.82,tip-dir*1.65,.26,white);
          const curb=c+lane*(half-.6),drain=col(0x26282a);
          for(let t=0;t<9;t++) L(curb-.18,e-dir*(10+t*.105),curb+.18,e-dir*(10+t*.105),.065,drain);
        }
        if (flip) strip(e, c, e, c + lane * half * 0.96, 0.4);
        else strip(c, e, c + lane * half * 0.96, e, 0.4);
      }
      // Laternen und Bäume am Gehweg, versetzt
      const inner = ah && bh;
      for (let z = z0 + 6, k = 0; z < z1 - 3; z += 13, k++) {
        const side = k % 4 < 2 ? 1 : -1, edge = half + 0.7;
        if (!inner && big && Math.abs(z) > 222) continue;
        const pt = (o, zz = z) => (flip ? [zz, c + o] : [c + o, zz]);
        if (k % 2 === 0) lamps.push([...pt(side * edge), flip ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 : Math.PI / 2, WALK]);
        else if (big) for (const o of [-1, 1]) trees.push([...pt(o * (half + 1.1)), 0.8 + R() * 0.35, R() * TAU, 0]);
      }
    }
    // Ampeln an normalen Kreuzungen
    for (const e of cross)
      if (!(big && wide(e)))
        for (const d of [-1, 1]) {
          const u = (flip ? -d : d) * (half + 0.6), t = e[0] - d * (e[1] + 4.6);
          signals.push(flip ? [t, c - u * -1, d > 0 ? Math.PI / 2 : -Math.PI / 2, big] : [c + u, t, d > 0 ? 0 : Math.PI, big]);
        }
  };
  X.forEach((s) => street(s, Z, false));
  Z.forEach((s) => street(s, X, true));
  // Kreisel: Fahrbahnring, rot-weiße Randsteine, Abrieb
  const worn = canvasTex(1024, 1024, (g, w) => {
    g.translate(w / 2, w / 2);
    g.scale(w / 56, w / 56);
    for (let i = 0; i < 90; i++) {
      const r = 11.5 + R() * 11, a = R() * TAU;
      g.strokeStyle = `rgba(8,8,10,${0.08 + R() * 0.2})`;
      g.lineWidth = 0.22;
      for (const o of [0, 1.5]) (g.beginPath(), g.arc(0, 0, r + o, a, a + 0.5 + R() * 2.4), g.stroke());
    }
  });
  for (const [x, z, r] of lot.rounds.filter((e) => e[2] > 2)) {
    ring(x, z, r + 0.6, 0.55, (i) => (i % 2 ? white : redP), 64);
    ring(x, z, r + 8.2, 0.07, white, 40, 0.45);
    ring(x, z, 24.5, 0.07, white, 90, 0.35);
    const m = add(new THREE.PlaneGeometry(56, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: worn, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), false, false);
    m.position.set(x, 0.012, z);
    m.rotation.y = R() * TAU;
    m.renderOrder = 1;
  }

  /* ---------- Hochstraße: Fahrbahn, Wände, Rampen ---------- */
  const per = [];
  {
    const r = 42, s = IN - r, N = 14;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, n = [Math.cos(a), Math.sin(a)], t = [-n[1], n[0]];
      for (let i = 0; i < 100; i++) per.push([n[0] * IN + t[0] * (-s + (i / 100) * 2 * s), n[1] * IN + t[1] * (-s + (i / 100) * 2 * s), ...n]);
      const cx = n[0] * s + t[0] * s, cz = n[1] * s + t[1] * s;
      for (let i = 0; i < N; i++) {
        const b = a + ((i / N) * Math.PI) / 2;
        per.push([cx + Math.cos(b) * r, cz + Math.sin(b) * r, Math.cos(b), Math.sin(b)]);
      }
    }
  }
  const at = (p, o) => [p[0] + p[2] * o, p[1] + p[3] * o], rampAt = ([x, z]) => X.some((s) => wide(s) && Math.abs(x - s[0]) < 12.9 && Math.abs(z) > 200) || Z.some((s) => wide(s) && Math.abs(z - s[0]) < 12.9 && Math.abs(x) > 200);
  const loop = (f) => per.forEach((p, i) => f(p, per[(i + 1) % per.length], i));
  const deckQ = new Quads(), conc = new Quads(), trim = new Quads(true), V = (p, o, y) => {
    const [x, z] = at(p, o);
    return [x, y, z];
  };
  let run = 0;
  loop((p, n, i) => {
    const l = Math.hypot(n[0] - p[0], n[1] - p[1]), u0 = run / 11, u1 = (run += l) / 11, y = deck;
    const A = V(p, -0.1, y), B = V(p, OUT - IN + 0.2, y), C = V(n, OUT - IN + 0.2, y), D = V(n, -0.1, y);
    deckQ.quad(A, D, C, B, [A, D, C, B].flatMap((e) => [e[0] / 11, e[2] / 11]));
    const wall = (o, y0, y1, w, inner) => {
      conc.quad(V(n, o, y0), V(p, o, y0), V(p, o, y1), V(n, o, y1), [u1, y0 / 4, u0, y0 / 4, u0, y1 / 4, u1, y1 / 4]);
      conc.quad(V(p, o + w, y0), V(n, o + w, y0), V(n, o + w, y1), V(p, o + w, y1), [u0, y0 / 4, u1, y0 / 4, u1, y1 / 4, u0, y1 / 4]);
      conc.quad(V(p, o, y1), V(p, o + w, y1), V(n, o + w, y1), V(n, o, y1), [u0, 0, u0, 0.1, u1, 0.1, u1, 0]);
    };
    if (!rampAt(at(p, 0)) || !rampAt(at(n, 0))) wall(-0.35, -0.3, y + 0.95, 0.35);
    const [ex,ez]=at(p,30),[fx,fz]=at(n,30);
    const exit=(ex>319.9 && Math.abs(Math.abs((ez+fz)/2)-124)<12.4) ||
               (ez>319.9 && Math.abs(Math.abs((ex+fx)/2)-124)<12.5);
    if(!exit) wall(OUT - IN, -4, y + 1.05, 0.4);
    // Fahrbahnlinien: zwei mal drei Spuren
    const pl = (o, w, c, a = 0, b = 1) => {
      const P0 = at(p, o), P1 = at(n, o), m = (t) => [P0[0] + (P1[0] - P0[0]) * t, P0[1] + (P1[1] - P0[1]) * t], s = m(a), e = m(b);
      strip(s[0], s[1], e[0], e[1], w, c, y + 0.02);
    };
    if (!rampAt(at(p, 0))) pl(0.9, 0.16, white);
    for (const o of [14.1, 15.9]) pl(o, 0.16, white);
    if (Math.abs(p[2] * p[3]) > 0.01) for (const o of [14.85, 15.15]) pl(o, 0.12, yellow);
    if(!exit) pl(29.1, 0.16, white);
    if (i % 2 === 0) for (const o of [5.3, 9.7, 20.3, 24.7]) pl(o, 0.15, white);
    // Leuchtband an der Außenwand, dahinter Lärmschutzpfosten
    if (!exit && i % 6 === 0) trim.box(...V(p, OUT - IN + 0.2, y + 1.05), 0.16, 2.2, 0.16, col("#6d7278"));
  });
  add(deckQ.geo(), asphalt, false, true);
  const ct = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#8e8c88";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) (g.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${R() * 0.07})`), g.fillRect(R() * w, R() * h, 3, 3);
    for (let i = 0; i < 26; i++) (g.fillStyle = `rgba(20,18,16,${R() * 0.12})`), g.fillRect(R() * w, 0, 3 + R() * 14, h * (0.3 + R() * 0.7));
    g.fillStyle = "rgba(0,0,0,.35)";
    for (const x of [0, w / 2]) g.fillRect(x, 0, 3, h);
    g.fillRect(0, h - 4, w, 4);
  });
  ct.wrapS = ct.wrapT = THREE.RepeatWrapping;
  const concrete = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9, side: THREE.DoubleSide });
  // Rampen mit Brüstung
  const rampQ = new Quads();
  const ramp = (c, s, flip) => {
    const N = 22, [a, b] = lot.city.ramp, pt = (o, t, y) => (flip ? [s * t, y, c + o] : [c + o, y, s * t]), up = (t) => deck * smooth(a, b, t);
    for (let i = 0; i < N; i++) {
      const t0 = a + ((b + 0.4 - a) * i) / N, t1 = a + ((b + 0.4 - a) * (i + 1)) / N, y0 = up(t0) + 0.012, y1 = up(t1) + 0.012;
      const v = [pt(-13, t0, y0), pt(13, t0, y0), pt(13, t1, y1), pt(-13, t1, y1)];
      if ((s > 0) !== flip) v.reverse();
      rampQ.quad(...v, v.flatMap((e) => [e[0] / 11, e[2] / 11]));
      for (const o of [-13, 13]) {
        const h0 = y0 + 0.95 * smooth(a, a + 8, t0), h1 = y1 + 0.95 * smooth(a, a + 8, t1), w = o > 0 ? 0.3 : -0.3;
        conc.quad(pt(o, t0, -0.1), pt(o, t1, -0.1), pt(o, t1, h1), pt(o, t0, h0), [t0 / 11, 0, t1 / 11, 0, t1 / 11, h1 / 4, t0 / 11, h0 / 4]);
        conc.quad(pt(o + w, t0, -0.1), pt(o + w, t1, -0.1), pt(o + w, t1, h1), pt(o + w, t0, h0), [t0 / 11, 0, t1 / 11, 0, t1 / 11, h1 / 4, t0 / 11, h0 / 4]);
        conc.quad(pt(o, t0, h0), pt(o, t1, h1), pt(o + w, t1, h1), pt(o + w, t0, h0), [0, 0, 1, 0, 1, 0.1, 0, 0.1]);
      }
    }
  };
  for (const s of [-1, 1]) (X.filter(wide).forEach((e) => ramp(e[0], s, false)), Z.filter(wide).forEach((e) => ramp(e[0], s, true)));
  const rampMat = asphalt.clone();
  rampMat.side = THREE.DoubleSide;
  add(rampQ.geo(), rampMat, false, true);
  // Mittelwand
  for (const e of lot.islands.filter((i) => i[5].kind === "median")) {
    const [x, z, a, b] = e, long = a > b;
    conc.box(x, deck - 0.02, z, a * 2, 0.95, b * 2, null, (i, l) => (i === 4 ? [0, 0, 0.1, 0, 0.1, 0.1, 0, 0.1] : [0, 0, l / 8, 0, l / 8, 0.3, 0, 0.3]));
    for (let u = -(long ? a : b) + 8; u < (long ? a : b); u += 34) poles.push([x + (long ? u : 0), z + (long ? 0 : u), long ? 0 : Math.PI / 2]);
  }
  // Sackgassen: Mauer mit Warntafel
  const chev = canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = "#e0a52a";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#17151a";
    for (let x = -h; x < w; x += 72) (g.beginPath(), g.moveTo(x, h), g.lineTo(x + h, 0), g.lineTo(x + h + 36, 0), g.lineTo(x + 36, h), g.fill());
  });
  const cm = new THREE.MeshStandardMaterial({ map: chev, emissive: 0xffffff, emissiveMap: chev, emissiveIntensity: 0.25, roughness: 0.5 });
  for (const [x, z, a, b] of lot.islands.filter((i) => i[5].kind === "end")) {
    conc.box(x, -0.1, z, a * 2, deck + 1, b * 2, null, (i, l) => [0, 0, l / 11, 0, l / 11, 1.7, 0, 1.7]);
    const m = add(new THREE.PlaneGeometry(8, 1.4), cm), long = a > b;
    m.position.set(x - (long ? 0 : Math.sign(x) * (a + 0.04)), 1.1, z - (long ? Math.sign(z) * (b + 0.04) : 0));
    m.rotation.y = long ? (z > 0 ? Math.PI : 0) : x > 0 ? -Math.PI / 2 : Math.PI / 2;
  }
  add(conc.geo(), concrete, q > 1);
  add(trim.geo(), vmat({ metalness: 0.4 }));
  const pm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide });
  const marks = add(paint.geo(), pm);
  marks.renderOrder = 1;

  /* ---------- Häuser ---------- */
  const styles = STYLES.map((s) => facade(s, R));
  const shops = shopTex(R), shopMat = new THREE.MeshStandardMaterial({ map: shops.map, emissiveMap: shops.glow, emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.45 });
  const roofMat = vmat({ roughness: 0.95 }), signMat = new THREE.MeshBasicMaterial({ map: signAtlas(), color: new THREE.Color(1.15, 1.15, 1.15) });
  const gray = ["#6d6a68", "#7d7a76", "#5c5d62", "#86807a"].map(col), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  class Batch {
    constructor() {
      this.f = styles.map(() => new Quads());
      this.shop = new Quads();
      this.roof = new Quads(true);
      this.sign = new Quads();
    }
    flush() {
      this.f.forEach((f, i) => f.p.length && add(f.geo(), styles[i], q > 0));
      if (this.shop.p.length) add(this.shop.geo(), shopMat);
      if (this.roof.p.length) add(this.roof.geo(), roofMat, q > 1);
      if (this.sign.p.length) add(this.sign.geo(), signMat, false, false);
    }
  }
  // Stoffdächer, Papierlaternen und Noren an den Straßenfronten. Die tiefe
  // Einkaufsgasse zwischen Chuo und der Ostallee hat ihre eigene Lichtfarbe.
  const lanterns=[], fabric=new Quads(true), bulbs=new Quads(true);
  const canopy=[0x9d302a,0x213f56,0x176459,0x953346,0xe29d4e].map(col);
  function storefront(x,z,w,d,open,style){
    const face=open.findIndex(Boolean);
    if(face<0)return;
    const alley=x>45&&x<145&&Math.abs(z+4)<22;
    const seed=Math.abs(Math.floor(x*43+z*79));
    if(!alley && seed%3!==0)return;
    const along=face<2,sgn=face%2?-1:1,span=Math.min(11,(along?w:d)-.65);
    const pos=(u,y,v)=>along?[x+u,y,z+sgn*(d/2+v)]:[x+sgn*(w/2+v),y,z+u];
    function piece(buf,u,y,v,a,b,h,c){
      buf.box(...pos(u,y,v),along?a:b,h,along?b:a,c);
    }
    const ink=canopy[(style+seed)%5],rim=col(0x28232c);
    const half=span/2;
    fabric.quad(pos(-half,3.98,.1),pos(half,3.98,.1),pos(half,3.36,1.48),pos(-half,3.36,1.48),undefined,ink);
    piece(fabric,0,3.13,1.44,span,.13,.25,ink);
    piece(fabric,0,3.33,.81,span,1.33,.055,rim);
    piece(bulbs,0,3.22,1.52,span-.15,.025,.048,col(alley?0xff6548:0xffe6a1).multiplyScalar(2.3));
    for(let i=-2;i<=2;i++){
      const u=i*.68;
      piece(fabric,u,2.1,.32,.64,.04,1.24,ink);
      piece(bulbs,u,2.76,.35,.32,.02,.038,col(0xffdcc2));
    }
    for(const dir of [-1,1]){
      const u=dir*(half-.48);
      piece(fabric,u,2.35,1,.095,.095,1.02,rim);
      lanterns.push(pos(u,2.74,1));
      for(const h of [2.28,3.12])piece(fabric,u,h,1,.32,.32,.1,rim);
    }
  }
  /* Ein Haus: Ladenzeile, Fassade, Dach mit Aufbauten. open = Seiten zur Straße [z+, z-, x+, x-] */
  const house = (B, x, z, w, d, floors, style, { shop = true, open = [1, 1, 1, 1], sign = 0.7, plain } = {}) => {
    const y0 = shop ? 4.2 : 0, h = y0 + floors * 3.3, ou = Math.floor(R() * 8) / 8, ov = Math.floor(R() * 8) / 8, F = B.f[style];
    const uv = (i, l) => (i === 4 ? [0, 0, 0.01, 0, 0.01, 0.01, 0, 0.01] : [ou + i / 4, ov, ou + i / 4 + Math.max(1, Math.round(l / 3)) / 8, ov, ou + i / 4 + Math.max(1, Math.round(l / 3)) / 8, ov + floors / 8, ou + i / 4, ov + floors / 8]);
    F.box(x, y0, z, w, floors * 3.3, d, null, uv);
    if (shop) {
      const s = Math.floor(R() * 8);
      storefront(x,z,w,d,open,style);
      B.shop.box(x, 0.05, z, w + 0.24, 4.15, d + 0.24, null, (i, l) => (i === 4 ? [0.001, 0.97, 0.002, 0.97, 0.002, 0.98, 0.001, 0.98] : [(s + i * 3) / 8, 0, (s + i * 3 + Math.max(1, Math.round(l / 4.6))) / 8, 0, (s + i * 3 + Math.max(1, Math.round(l / 4.6))) / 8, 1, (s + i * 3) / 8, 1]));
    }
    const g = gray[Math.floor(R() * 4)], r = B.roof;
    // Dachrand, Technik, Wassertank
    for (const [a, b, c, e] of [[0, d / 2 - 0.15, w, 0.3], [0, -d / 2 + 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d], [-w / 2 + 0.15, 0, 0.3, d]]) r.box(x + a, h, z + b, c, 0.8, e, g);
    r.quad([x - w / 2, h + 0.02, z + d / 2], [x + w / 2, h + 0.02, z + d / 2], [x + w / 2, h + 0.02, z - d / 2], [x - w / 2, h + 0.02, z - d / 2], undefined, g);
    if (!plain) {
      r.box(x + (R() - 0.5) * w * 0.4, h, z + (R() - 0.5) * d * 0.4, 3.4, 2.6, 3.4, g.clone().multiplyScalar(1.1));
      for (let k = 0; k < 3; k++) r.box(x + (R() - 0.5) * w * 0.7, h, z + (R() - 0.5) * d * 0.7, 1.2, 1, 0.9, col("#b9bcbe"));
    }
    // Hochkant-Leuchtschild quer zur Fassade
    if (R() < sign) {
      const sides = [0, 1, 2, 3].filter((i) => open[i]), s = sides[Math.floor(R() * sides.length)];
      if (s !== undefined) {
        const sh = Math.min(h - y0 - 1, 4 + R() * 5), sw = sh * 0.36, sy = y0 + 0.6, k = Math.floor(R() * 12), u = [k % 4, Math.floor(k / 4)], e = [(u[0] + 0.03) / 4, 1 - (u[1] + 0.99) / 3, (u[0] + 0.97) / 4, 1 - (u[1] + 0.01) / 3], T = [e[0], e[1], e[2], e[1], e[2], e[3], e[0], e[3]];
        const along = (R() - 0.5) * ((s < 2 ? w : d) - 3), n = [[0, 1], [0, -1], [1, 0], [-1, 0]][s], bx = x + n[0] * (w / 2) + (s < 2 ? along : 0), bz = z + n[1] * (d / 2) + (s < 2 ? 0 : along);
        for (const f of [-1, 1]) {
          const o = f * 0.16, A = s < 2 ? (t, y) => [bx + o, y, bz + n[1] * t] : (t, y) => [bx + n[0] * t, y, bz + o], flipU = (s < 2 ? -f * n[1] : f * n[0]) > 0, a = flipU ? 0.15 : 0.15 + sw, b = flipU ? 0.15 + sw : 0.15;
          B.sign.quad(A(a, sy), A(b, sy), A(b, sy + sh), A(a, sy + sh), T);
        }
        r.box(bx + n[0] * (sw / 2 + 0.1), sy - 0.08, bz + n[1] * (sw / 2 + 0.1), s < 2 ? 0.28 : sw + 0.25, sh + 0.16, s < 2 ? sw + 0.25 : 0.28, col("#2a2a2e"));
      }
    }
    return h;
  };
  const inside = (e, x, z, w, d) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => P.boxDist(e, x + (a * w) / 2, z + (b * d) / 2) < -0.25);
  const greens = [], lawns = [];
  let hm;
  // Reihe von Häusern an einer Blockkante
  const row = (B, e, side, depth, hf, opt) => {
    const [x, z, a, b] = e, len = (side < 2 ? a : b) * 2, inset = side < 2 ? 0 : depth + 0.6;
    for (let u = inset + 0.35; u < len - inset - 8; ) {
      const w = Math.min(len - inset - 0.35 - u, 9 + Math.floor(R() * 5) * 3), d = depth - Math.floor(R() * 2) * 2;
      if (w < 8) break;
      const t = u + w / 2, px = side < 2 ? x - a + t : x + (side === 2 ? 1 : -1) * (a - d / 2 - 0.35), pz = side < 2 ? z + (side ? -1 : 1) * (b - d / 2 - 0.35) : z - b + t, W = side < 2 ? w : d, D = side < 2 ? d : w;
      u += w + 0.25 + (R() < 0.15 ? 2 : 0);
      if (inside(e, px, pz, W, D)) house(B, px, pz, W - 0.2, D - 0.2, hf(px, pz), Math.floor(R() * styles.length), { open: [side === 0, side === 1, side === 2, side === 3], ...opt });
      else if (P.boxDist(e, px, pz) < -3) {
        // Runde Ecke: kleiner begrünter Vorplatz und Haus weiter hinten
        greens.push([px, pz]);
      }
    }
  };
  const tall = (x, z) => 3 + Math.floor(R() * 5 + 13 * Math.pow(R(), 2) * clamp(1.4 - Math.hypot(x - 60, z + 40) / 260, 0.2, 1));
  for (const e of lot.islands) {
    const k = e[5].kind, [x, z, a, b] = e, B = new Batch();
    if (k === "city") {
      const low = Math.min(a, b) < 25, dep = low ? Math.min(a, b) - 1 : 15;
      for (const s of [0, 1]) row(B, e, s, dep, tall);
      if (!low) {
        for (const s of [2, 3]) row(B, e, s, 14, tall);
        // Türme in der Blockmitte
        const iw = a * 2 - 36, id = b * 2 - 36;
        for (const s of iw > id ? [-1, 1] : [0]) if (iw > 16 && id > 14) house(B, x + (s * iw) / 4, z, Math.floor(Math.min(iw / (s ? 2 : 1) - 4, 24) / 3) * 3, Math.floor(Math.min(id - 2, 24) / 3) * 3, 12 + Math.floor(R() * 12), [2, 5, 3][Math.floor(R() * 3)], { shop: false, sign: 0 });
      }
    } else if (k === "homes") homes(e);
    else if (k === "park") lawns.push(e);
    else if (k === "tower") lawns.push(e);
    B.flush();
  }
  // Stadt jenseits der Hochstraße
  {
    const B = [new Batch(), new Batch(), new Batch(), new Batch()];
    for (let r = 372, n = 0; r < 900; r += 52)
      for (let i = 0, m = Math.round((TAU * r) / 44); i < m; i++) {
        const t = (i / m) * TAU + R() * 0.05, k = r * (1 + 0.16 * Math.pow(Math.sin(t * 2), 2)), x = Math.cos(t) * k, z = Math.sin(t) * k;
        if (x > 303 || z > 303 || Math.max(Math.abs(x), Math.abs(z)) < OUT + 26 || R() < 0.22) continue;
        if (Math.cos(t - 0.82) > 0.93 && R() < 0.75) continue; // Blick auf die Sonne bleibt frei
        house(B[Math.floor(((t % TAU) / TAU) * 4)], x, z, 15 + Math.floor(R() * 4) * 3, 15 + Math.floor(R() * 4) * 3, 4 + Math.floor(R() * 8 + 16 * Math.pow(R(), 3)), n++ % styles.length, { shop: false, sign: 0, plain: true });
      }
    B.forEach((b) => b.flush());
  }

  /* ---------- Wohnviertel: kleine Häuser mit Satteldach, Mauern, Strommasten ---------- */
  function homes(e) {
    const [x, z, a, b] = e, Q = new Quads(true), W = new Quads(), along = b > a, n = Math.floor((along ? b : a) * 2 / 13.2), two = (along ? a : b) > 15;
    const tone = ["#d9d2c4", "#c8b69c", "#a9b0b3", "#e3ddd2", "#b79f88", "#8f9a94"], tiles = ["#3c434e", "#4a3a36", "#2f3a3a", "#5b4038", "#41464c"];
    for (let i = 0; i < n; i++)
      for (const s of two ? [-1, 1] : [0]) {
        const t = -(along ? b : a) + ((i + 0.5) / n) * (along ? b : a) * 2, o = s * ((along ? a : b) - 8.2), hx = along ? x + o : x + t, hz = along ? z + t : z + o, w = along ? 10 : 9, d = along ? 9 : 10;
        if (!inside(e, hx, hz, w + 1, d + 1)) {
          if (P.boxDist(e, hx, hz) < -2) trees.push([hx, hz, 1, R() * TAU, 1]);
          continue;
        }
        if (R() < 0.08) {
          trees.push([hx, hz, 1.2, R() * TAU, 1], [hx + 3, hz - 2, 0.8, R() * TAU, 1]);
          continue;
        }
        const c = col(tone[Math.floor(R() * 6)]), h = R() < 0.8 ? 5.9 : 3.4, v = Math.floor(R() * 4) / 4, k = h > 5 ? 1 : 0.5;
        W.box(hx, 0, hz, w, h, d, null, (j) => (j === 4 ? [0, 0, 0, 0, 0, 0, 0, 0] : [(v + j * 0.25) % 1 + 0.002, 0, ((v + j * 0.25) % 1) + 0.248, 0, ((v + j * 0.25) % 1) + 0.248, k, ((v + j * 0.25) % 1) + 0.002, k]));
        // Dach
        const r = col(tiles[Math.floor(R() * 5)]), g = 0.7, H2 = h + 2.5, dir = R() < 0.5, hw = w / 2 + g, hd = d / 2 + g;
        if (dir) {
          Q.quad([hx - hw, h - 0.25, hz + hd], [hx + hw, h - 0.25, hz + hd], [hx + hw, H2, hz], [hx - hw, H2, hz], undefined, r);
          Q.quad([hx + hw, h - 0.25, hz - hd], [hx - hw, h - 0.25, hz - hd], [hx - hw, H2, hz], [hx + hw, H2, hz], undefined, r);
          for (const f of [-1, 1]) Q.quad([hx + (f * w) / 2, h - 0.02, hz + (f * d) / 2], [hx + (f * w) / 2, h - 0.02, hz - (f * d) / 2], [hx + (f * w) / 2, H2 - 0.15, hz], [hx + (f * w) / 2, H2 - 0.15, hz], undefined, col("#cfc6b6"));
        } else {
          Q.quad([hx + hw, h - 0.25, hz + hd], [hx + hw, h - 0.25, hz - hd], [hx, H2, hz - hd], [hx, H2, hz + hd], undefined, r);
          Q.quad([hx - hw, h - 0.25, hz - hd], [hx - hw, h - 0.25, hz + hd], [hx, H2, hz + hd], [hx, H2, hz - hd], undefined, r);
          for (const f of [-1, 1]) Q.quad([hx - (f * w) / 2, h - 0.02, hz + (f * d) / 2], [hx + (f * w) / 2, h - 0.02, hz + (f * d) / 2], [hx, H2 - 0.15, hz + (f * d) / 2], [hx, H2 - 0.15, hz + (f * d) / 2], undefined, col("#cfc6b6"));
        }
        if (R() < 0.6) trees.push([hx + (along ? -Math.sign(o || 1) * 6.4 : 5), hz + (along ? 4.6 : -Math.sign(o || 1) * 6.2), 0.55 + R() * 0.3, R() * TAU, 1]);
      }
    // Grundstücksmauer genau auf der Kollisionskante
    const r = e[4], o = outline(x - a, x + a, z - b, z + b, r, 5), wc = col("#aaa59b");
    o.forEach((p, i) => {
      const m = o[(i + 1) % o.length], l = Math.hypot(m[0] - p[0], m[1] - p[1]);
      if (l < 0.05) return;
      const nx = (m[1] - p[1]) / l, nz = -(m[0] - p[0]) / l, I = (v) => [v[0] - nx * 0.18, v[1] - nz * 0.18], pi = I(p), mi = I(m), T = WALK + 1.35;
      Q.quad([m[0], 0, m[1]], [p[0], 0, p[1]], [p[0], T, p[1]], [m[0], T, m[1]], undefined, wc);
      Q.quad([pi[0], 0, pi[1]], [mi[0], 0, mi[1]], [mi[0], T, mi[1]], [pi[0], T, pi[1]], undefined, wc);
      Q.quad([m[0], T, m[1]], [p[0], T, p[1]], [pi[0], T, pi[1]], [mi[0], T, mi[1]], undefined, col("#c4bfb4"));
    });
    add(Q.geo(), vmat({ side: THREE.DoubleSide }), q > 0);
    add(W.geo(), homeMat(), q > 0);
    slab(grassQ, o, WALK + 0.02, 5);
  }
  function homeMat() {
    if (hm) return hm;
    const t = homeTex(R);
    return (hm = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.glow, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.85 }));
  }
  // Strommasten und Leitungen in der Wohngasse und der Straße daneben
  {
    const list = [], wire = [];
    for (const x of [-251.9, -203.6])
      for (let z = -160, last = null; z < 168; z += 27) {
        if (Z.some((s) => Math.abs(z - s[0]) < s[1] + 2)) continue;
        list.push([x, z]);
        if (last !== null)
          for (const o of [-0.8, 0, 0.8])
            for (let k = 0; k < 6; k++) {
              const f = (t) => [x + o, 8.3 - Math.sin(Math.PI * t) * 0.8 - Math.abs(o) * 0.2, last + (z - last) * t];
              wire.push(...f(k / 6), ...f((k + 1) / 6));
            }
        last = z;
      }
    const pole = mergeGeometries([new THREE.CylinderGeometry(0.12, 0.17, 9, 8).translate(0, 4.5, 0), box(2, 0.12, 0.12).translate(0, 8.2, 0), box(1.5, 0.12, 0.12).translate(0, 7.4, 0), new THREE.CylinderGeometry(0.26, 0.26, 0.8, 10).translate(0.42, 6.6, 0)]);
    inst(pole, std(0x77726b, { roughness: 0.95 }), list, ([x, z], d) => d.position.set(x, 0, z), { cast: q > 1 });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
    root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1c1a1c })));
  }

  /* ---------- Park, Fernsehturm, Kreiselinseln ---------- */
  for (const e of lawns) {
    const [x, z, a, b, r] = e, o = outline(x - a, x + a, z - b, z + b, r, 10);
    slab(grassQ, o, WALK + 0.03, 5);
    // Niedriger Zaun auf der Kante
    const posts = [];
    o.forEach((p, i) => {
      const n = o[(i + 1) % o.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]);
      for (let s = 0; s < l; s += 1.6) posts.push([p[0] + ((n[0] - p[0]) * s) / l, p[1] + ((n[1] - p[1]) * s) / l, Math.atan2(n[0] - p[0], n[1] - p[1])]);
    });
    inst(mergeGeometries([box(0.07, 0.95, 0.07).translate(0, 0.47, 0), box(0.05, 0.06, 1.62).translate(0, 0.9, 0.8), box(0.05, 0.06, 1.62).translate(0, 0.45, 0.8)]), std(0x3d4a42, { metalness: 0.3, roughness: 0.5 }), posts, ([x, z, t], d) => (d.position.set(x, WALK, z), (d.rotation.y = t)));
    const park = e[5].kind === "park";
    for (let i = 0; i < (park ? 70 : 34); i++) {
      const px = x + (R() - 0.5) * a * 1.86, pz = z + (R() - 0.5) * b * 1.86;
      if (P.boxDist(e, px, pz) < -3 && Math.hypot(px - x, pz - z) > (park ? 17 : 24)) trees.push([px, pz, 0.85 + R() * 0.5, R() * TAU, R() < 0.35 ? 2 : 0]);
    }
    if (park) pagoda(x, z);
    else tvTower(x, z);
  }
  function pagoda(x, z) {
    const Q = new Quads(true), red = col("#a8321f"), cream = col("#e2d5bd"), tile = col("#34393f");
    for (let i = 0, y = 0.6; i < 5; i++) {
      const w = 8.4 - i * 1.05, h = 3.1 - i * 0.12;
      if (!i) Q.box(x, 0, z, 12, 0.7, 12, col("#8d8a84"));
      Q.box(x, y, z, w, h, w, cream);
      for (const a of [-1, 1]) for (const b of [-1, -0.33, 0.33, 1]) (Q.box(x + (a * w) / 2, y, z + (b * w) / 2, 0.34, h, 0.34, red), Q.box(x + (b * w) / 2, y, z + (a * w) / 2, 0.34, h, 0.34, red));
      // Geschwungenes Dach
      const o = w / 2 + 2, m = w / 2 - 0.6, y1 = y + h;
      for (let s = 0; s < 4; s++) {
        const c = Math.cos((s * Math.PI) / 2), n = Math.sin((s * Math.PI) / 2), T = (u, v, yy) => [x + u * c - v * n, yy, z + u * n + v * c];
        Q.quad(T(o, -o, y1 - 0.1), T(o, 0, y1 - 0.45), T(m, 0, y1 + 1.15), T(m, -m, y1 + 1.15), undefined, tile);
        Q.quad(T(o, 0, y1 - 0.45), T(o, o, y1 - 0.1), T(m, m, y1 + 1.15), T(m, 0, y1 + 1.15), undefined, tile);
      }
      y += h + 1.1;
      if (i === 4) Q.box(x, y, z, 0.25, 6, 0.25, col("#c9a24a"));
    }
    add(Q.geo(), vmat({ side: THREE.DoubleSide }), q > 0);
    const l = new THREE.PointLight(0xffb46a, 60, 34, 1.4);
    l.position.set(x + 8, 2.5, z - 8);
    if (q > 1) root.add(l);
  }
  function tvTower(x, z) {
    // Stahlfachwerk: vier geschwungene Beine, Streben, zwei Plattformen
    const bars = [], rad = (y) => 15 * Math.pow(1 - y / 150, 2.1) + 1.2, oran = col("#e2511f"), wht = col("#ece8df"), N = 26;
    const bar = (a, b, w, c) => bars.push([a, b, w, c]);
    for (let i = 0; i < N; i++) {
      const y0 = (i / N) * 112, y1 = ((i + 1) / N) * 112, r0 = rad(y0), r1 = rad(y1), c = Math.floor(i / 4) % 2 ? wht : oran, C = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (let k = 0; k < 4; k++) {
        const A = C[k], B = C[(k + 1) % 4], p = (S, r, y) => [x + S[0] * r, y, z + S[1] * r];
        bar(p(A, r0, y0), p(A, r1, y1), i < 12 ? 0.75 : 0.45, c);
        if (i % 2 === 0 || i > 12) bar(p(A, r1, y1), p(B, r1, y1), 0.3, c);
        bar(p(A, r0, y0), p(B, r1, y1), 0.26, c);
        bar(p(B, r0, y0), p(A, r1, y1), 0.26, c);
      }
    }
    bar([x, 110, z], [x, 148, z], 0.7, wht);
    const v = new THREE.Vector3(), u = new THREE.Vector3();
    inst(box(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: 0xff7a3a, emissiveIntensity: 0.16 }), bars, ([a, b, w], d) => {
      d.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      v.set(...b).sub(u.set(...a));
      d.scale.set(w, w, v.length());
      d.lookAt(b[0], b[1], b[2]);
    }, { cast: q > 1, color: (e) => e[3] });
    for (const [y, r, h] of [[52, 8.4, 4.2], [88, 3.6, 2.6]]) {
      add(box(r * 2, h, r * 2), std(0xe6e1d6, { roughness: 0.5 }), q > 0).position.set(x, y, z);
      add(box(r * 2 + 0.1, h * 0.42, r * 2 + 0.1), glow("#ffe2b0", 1.4), false, false).position.set(x, y + 0.2, z);
    }
    for (const y of [60, 112, 148]) add(new THREE.SphereGeometry(0.6, 8, 6), glow("#ff2a2a", 4), false, false).position.set(x, y, z);
    add(box(26, 5, 18), std(0xcfc9bd), q > 0).position.set(x, 2.5, z);
    add(box(26.2, 1.6, 18.2), glow("#ffd9a0", 1.1), false, false).position.set(x, 2, z);
  }
  const rk = canvasTex(512, 64, (g, w, h) => {
    for (let i = 0; i < 16; i++) (g.fillStyle = i % 2 ? "#e4e1d8" : "#c23a2c"), g.fillRect((i * w) / 16, 0, w / 16, h);
  });
  const rkm = new THREE.MeshStandardMaterial({ map: rk, roughness: 0.75 }), red = std(0xb8321e, { roughness: 0.5 }), blk = std(0x1b191b, { roughness: 0.6 }), bloom = [];
  lot.rounds.filter((e) => e[2] > 2).forEach(([x, z, r], i) => {
    add(new THREE.CylinderGeometry(r - 0.1, r, 0.42, 56, 1, true), rkm).position.set(x, 0.21, z);
    add(new THREE.RingGeometry(r - 0.7, r - 0.1, 56).rotateX(-Math.PI / 2), std(0xa39f97)).position.set(x, 0.42, z);
    add(new THREE.CircleGeometry(r - 0.6, 48).rotateX(-Math.PI / 2), std(0x3f5a2c, { roughness: 1 })).position.set(x, 0.4, z);
    for (let k = 0; k < 70; k++) {
      const t = R() * TAU, u = r - 1.2 - R() * 1.8;
      bloom.push([x + Math.cos(t) * u, 0.5, z + Math.sin(t) * u, R()]);
    }
    if (i % 2 === 0) {
      const put = (geo, m, px, py) => add(geo, m, q > 0).position.set(x + px, 0.4 + py, z);
      for (const s of [-1, 1]) (put(new THREE.CylinderGeometry(0.24, 0.3, 5.6, 16), red, s * 2.3, 2.8), put(new THREE.CylinderGeometry(0.36, 0.4, 0.6, 16), blk, s * 2.3, 0.3));
      (put(box(6, 0.3, 0.28), red, 0, 4.4), put(box(7, 0.4, 0.5), red, 0, 5.7), put(box(7.6, 0.2, 0.7), blk, 0, 6), put(box(0.6, 0.95, 0.24), blk, 0, 5));
    } else {
      // Brunnen
      add(new THREE.CylinderGeometry(3.2, 3.4, 0.8, 40, 1, true), std(0xb6b0a5, { side: THREE.DoubleSide }), q > 0).position.set(x, 0.8, z);
      add(new THREE.CircleGeometry(3.2, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x27536b, roughness: 0.08, metalness: 0.3 })).position.set(x, 1.05, z);
      for (const [y, w] of [[1.6, 1.5], [2.8, 0.9]]) add(new THREE.CylinderGeometry(w, w * 0.4, 0.4, 28), std(0xc2bcb0), q > 0).position.set(x, y, z);
      add(new THREE.CylinderGeometry(0.16, 0.24, 2.6, 14), std(0xc2bcb0), q > 0).position.set(x, 1.8, z);
      add(new THREE.CylinderGeometry(0.75, 1.35, 1.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xd6ecff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), false, false).position.set(x, 2.2, z);
    }
  });
  inst(new THREE.IcosahedronGeometry(0.26, 0), std(0xffffff, { roughness: 0.9, flatShading: true }), bloom, ([x, y, z], d, i) => (d.position.set(x, y, z), (d.rotation.y = i)), { color: (e) => col(["#e05a7a", "#f2c14a", "#f1ede2", "#5f7f3a", "#4c6c30"][Math.floor(e[3] * 5)]) });

  /* ---------- Platz in der Mitte ---------- */
  plaza();
  function plaza() {
    const b = blocks.find((e) => e.kind === "plaza"), { x0, x1, z0, z1 } = b, Q = new Quads(true), part = (k) => lot.islands.filter((e) => e[5].kind === k);
    // Parkbuchten
    const p2 = new Quads(true), bay = (x, z, dx, dz) => {
      const d = Math.hypot(dx, dz), nx = (dz / d) * 0.06, nz = (-dx / d) * 0.06;
      p2.quad([x + nx, UP, z + nz], [x - nx, UP, z - nz], [x + dx - nx, UP, z + dz - nz], [x + dx + nx, UP, z + dz + nz], undefined, white);
    };
    for (let z = z0 + 4; z < 2; z += 2.8) bay(x0 + 6, z, 5, 0);
    for (let x = x0 + 34; x < x1 - 2; x += 2.8) bay(x, z1 - 5.5, 0, -5);
    for (const [x, z, r] of lot.rounds.filter((e) => e[2] < 2)) {
      for (const k of [7, 13]) for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU, c = ((i + 0.6) / 48) * TAU;
        p2.quad([x + Math.cos(a) * k, UP, z + Math.sin(a) * k], [x + Math.cos(c) * k, UP, z + Math.sin(c) * k], [x + Math.cos(c) * (k + 0.16), UP, z + Math.sin(c) * (k + 0.16)], [x + Math.cos(a) * (k + 0.16), UP, z + Math.sin(a) * (k + 0.16)], undefined, yellow);
      }
      // Lichtmast mit gepolstertem Sockel
      add(new THREE.CylinderGeometry(r, r, 1.1, 28), rkm, q > 0).position.set(x, 0.55, z);
      add(new THREE.CylinderGeometry(0.12, 0.2, 12, 12), std(0x43474c, { metalness: 0.6, roughness: 0.4 }), q > 0).position.set(x, 6.5, z);
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4 + 0.4, m = add(box(1.3, 0.5, 0.2), glow("#fff0d6", 3), false, false);
        if(i<2){
          const bar=add(box(1.66,.15,.15),blk);
          bar.position.set(x,12.2,z);bar.rotation.y=-a;
        }
        m.position.set(x + Math.cos(a) * 0.8, 12.2, z + Math.sin(a) * 0.8);
        m.lookAt(x + Math.cos(a) * 8, 4, z + Math.sin(a) * 8);
      }
      if (q > 0) {
        const l = new THREE.PointLight(0xffe2b4, 240, 46, 1.5);
        l.position.set(x, 11, z);
        root.add(l);
      }
    }
    const mk = add(p2.geo(), pm);
    mk.renderOrder = 1;
    // Laden rund um die Uhr
    const [s] = part("shop"), [sx, sz, sw, sd] = s;
    const front = canvasTex(2048, 360, (g, w, h) => {
      g.fillStyle = "#f4f2ec";
      g.fillRect(0, 0, w, h);
      [["#1f8a5a", 0], ["#f4f2ec", 26], ["#e2572b", 44]].forEach(([c, y]) => ((g.fillStyle = c), g.fillRect(0, y, w, 26)));
      g.fillStyle = "#1c5f43";
      g.font = `900 74px ${FONT}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillRect(w / 2 - 330, 4, 660, 92);
      g.fillStyle = "#fff";
      g.fillText("みどりマート 24h", w / 2, 52);
      for (let i = 0; i < 12; i++) {
        const x = 30 + i * 167;
        g.fillStyle = "#fff2d4";
        g.fillRect(x, 116, 154, 236);
        for (let y = 0; y < 4; y++) for (let k = 0; k < 13; k++) (g.fillStyle = `hsl(${R() * 360} ${45 + R() * 35}% ${45 + R() * 25}%)`), g.fillRect(x + 6 + k * 11, 182 + y * 42, 9, 28);
        g.fillStyle = "rgba(255,255,255,.35)";
        g.fillRect(x, 116, 154, 50);
        g.strokeStyle = "#4c4f52";
        g.lineWidth = 5;
        g.strokeRect(x, 116, 154, 236);
      }
    });
    const fm = new THREE.MeshStandardMaterial({ map: front, emissive: 0xffffff, emissiveMap: front, emissiveIntensity: 0.85, roughness: 0.4 }), wm = std(0xd9d5cb), rm = std(0x54575a);
    add(box(sw * 2, 4.4, sd * 2), [wm, wm, rm, rm, wm, fm], q > 0).position.set(sx, 2.2, sz);
    // Tankstelle mit großem Dach
    const [gs] = part("gas"), [gx, gz, gw, gd] = gs;
    add(box(gw * 2, 4, gd * 2), [wm, wm, rm, rm, fm, wm], q > 0).position.set(gx, 2, gz);
    const pumps = part("pump"), cx = (pumps[0][0] + pumps[1][0]) / 2, cz = pumps[0][1];
    add(box(34, 0.9, 13), [0, 1, 2, 3, 4, 5].map((i) => (i === 3 ? new THREE.MeshStandardMaterial({ color: 0xf2efe6, emissive: 0xfff2da, emissiveIntensity: 0.55 }) : i === 2 ? rm : std(0xd9472b, { roughness: 0.4, emissive: 0xd9472b, emissiveIntensity: 0.35 }))), q > 0).position.set(cx, 5.6, cz);
    for (const [x, z, a, b] of pumps) {
      Q.box(x, 0, z, a * 2, 0.18, b * 2, col("#c7c3b8"));
      for (const o of [-1.6, 1.6]) (Q.box(x + o, 0.18, z, 0.9, 1.75, 0.55, col("#e9e6dd")), Q.box(x + o, 1.35, z, 0.94, 0.36, 0.6, col("#2d6db0")));
      Q.box(x, 0.18, z, 0.45, 5, 0.45, col("#b9bcc0"));
    }
    for (const [x, z, a, b] of part("green")) {
      Q.box(x, 0, z, a * 2, 0.55, b * 2, col("#a8a398"));
      Q.box(x, 0.5, z, a * 2 - 0.3, 0.35, b * 2 - 0.3, col("#3f5a2c"));
      const n = Math.max(2, Math.round(Math.max(a, b) / 2.6));
      for (let i = 0; i < n; i++) trees.push([x + (a > b ? ((i + 0.5) / n - 0.5) * a * 2 : 0), z + (a > b ? 0 : ((i + 0.5) / n - 0.5) * b * 2), 0.75, R() * TAU, 2]);
    }
    add(Q.geo(), vmat(), q > 0);
    if (q > 0) {
      const l = new THREE.PointLight(0xfff0d4, 90, 26, 1.4);
      l.position.set(cx, 4.8, cz);
      root.add(l);
    }
  }
  if (grassQ.p.length) {
    const gt = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#4a5c33";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) (g.fillStyle = `hsl(${78 + R() * 26} ${22 + R() * 20}% ${18 + R() * 20}%)`), g.fillRect(R() * w, R() * h, 1.5, 3);
    });
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
    add(grassQ.geo(), new THREE.MeshStandardMaterial({ map: gt, roughness: 1, side: THREE.DoubleSide }));
  }

  add(fabric.geo(),vmat({side:THREE.DoubleSide}),q>1);
  // Lichterketten am Eingang der Yokocho, durchhängend zwischen zwei Pfosten
  for(const x of [51,72,95,119,137]){
    const wire=col(0x302a31),p=u=>[x,5.75+.035*u*u,-4+u];
    for(const s of [-1,1])fabricPole(s);
    function fabricPole(s){
      const z=-4+6.03*s;
      bulbs.box(x,0,z,.15,7.15,.15,wire);
      bulbs.box(x-.28,6.81,z-.28,.65,.14,.65,col(0xff713b));
    }
    for(let u=-6;u<6;u++){
      bulbs.quad(p(u),p(u+1),p(u+1).map((v,i)=>i===1?v+.065:v),p(u).map((v,i)=>i===1?v+.065:v),undefined,wire);
      if(u%2)lanterns.push([x,p(u)[1]-.37,-4+u]);
    }
  }
  add(bulbs.geo(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),false,false);
  inst(new THREE.SphereGeometry(1,10,7),new THREE.MeshBasicMaterial({color:col("#ff7039").multiplyScalar(2.35)}),lanterns,([x,y,z],o)=>{
    o.position.set(x,y,z);o.scale.set(.255,.41,.255);
  });
  buildCoast({track,add,inst,q,anim,asphalt,Quads,trees,M});

  /* ---------- Bäume: Blattkarten mit nach außen zeigenden Normalen ---------- */
  for (const [x, z] of greens) trees.push([x, z, 0.8 + R() * 0.3, R() * TAU, 0]);
  {
    const leaf = (tones) => canvasTex(256, 256, (g, w, h) => {
      for (let i = 0; i < 420; i++) {
        const a = R() * TAU, r = Math.sqrt(R()) * w * 0.46;
        g.save();
        g.translate(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
        g.rotate(R() * TAU);
        g.fillStyle = tones[Math.floor(R() * tones.length)];
        g.beginPath();
        g.ellipse(0, 0, 5 + R() * 6, 3 + R() * 3, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    });
    const cards = [], n = q > 1 ? 13 : 8;
    for (let k = 0; k < n; k++) {
      const p = new THREE.PlaneGeometry(2.7, 2.3).rotateX((R() - 0.5) * 1.8).rotateY(R() * TAU).translate((R() - 0.5) * 2.4, 4.3 + (R() - 0.4) * 2.2, (R() - 0.5) * 2.4), nn = p.attributes.normal, pp = p.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < nn.count; i++) (v.set(pp.getX(i), pp.getY(i) - 3.4, pp.getZ(i)).normalize(), nn.setXYZ(i, v.x, v.y, v.z));
      cards.push(p);
    }
    const crown = mergeGeometries(cards), trunk = new THREE.CylinderGeometry(0.09, 0.17, 3.6, 8).translate(0, 1.8, 0), put = ([x, z, s, r,,y], d) => (d.position.set(x, y ?? (H.xz(x,z)-.06), z), (d.rotation.y = r), d.scale.setScalar(s)), list = q > 0 ? trees : trees.filter((_, i) => i % 2);
    inst(trunk, std(0x4a3a30, { roughness: 1 }), list, put, { cast: q > 1 });
    [["#4f7a34", "#5f8c3c", "#3f6a2c", "#7a9c48"], ["#3f5f34", "#4c6e3c", "#58783f", "#2f4c2a"], ["#f2b3c8", "#f8cedb", "#e899b6", "#fff0f4"]].forEach((tones, k) => {
      const m = new THREE.MeshStandardMaterial({ map: leaf(tones), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, emissive: k === 2 ? 0xff9dbd : 0x3a5a20, emissiveIntensity: 0.12 });
      inst(crown, m, list.filter((t) => t[4] === k), put, { cast: q > 1 });
    });
  }

  /* ---------- Laternen, Ampeln, Schilder ---------- */
  for(const e of lamps) e[3]=H.xz(e[0],e[1])-.035;
  const steel = std(0x3b4046, { metalness: 0.6, roughness: 0.45 }), warm = glow("#ffd9a0", 3.4), headAt = ([x, z, t, y]) => [x + Math.sin(t) * 2.6, y + 7.5, z + Math.cos(t) * 2.6];
  inst(mergeGeometries([new THREE.CylinderGeometry(.18,.26,.65,8).translate(0,.27,0), box(.45,.16,1.08).translate(0,7.61,2.6), new THREE.CylinderGeometry(0.07, 0.12, 7.6, 8).translate(0, 3.8, 0), box(0.1, 0.1, 2.7).translate(0, 7.6, 1.3)]), steel, lamps, ([x, z, t, y], d) => (d.position.set(x, y, z), (d.rotation.y = t)), { cast: q > 1 });
  inst(box(0.34, 0.09, 0.95), warm, lamps, (e, d) => (d.position.set(...headAt(e)), (d.rotation.y = e[2])));
  // Doppelte Maste auf der Hochstraße
  inst(mergeGeometries([new THREE.CylinderGeometry(0.08, 0.14, 9, 8).translate(0, 4.5, 0), box(0.1, 0.1, 6).translate(0, 9, 0)]), steel, poles, ([x, z, t], d) => (d.position.set(x, deck + 0.9, z), (d.rotation.y = t)));
  const heads = poles.flatMap(([x, z, t]) => [-1, 1].map((s) => [x + Math.sin(t) * 3 * s, deck + 9.8, z + Math.cos(t) * 3 * s, t]));
  inst(box(0.34, 0.09, 0.95), warm, heads, ([x, y, z, t], d) => (d.position.set(x, y, z), (d.rotation.y = t)));
  const pool = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [t, a] of [[0, 0.26], [0.45, 0.1], [1, 0]]) r.addColorStop(t, `rgba(255,200,130,${a})`);
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
  const spots = [...lamps.map((e) => [...headAt(e), 0.02]), ...heads.map(([x, , z]) => [x, 0, z, deck + 0.04])].map((e) => [e[0], e[3], e[2]]);
  const pmesh = inst(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), spots, ([x, y, z], d) => d.position.set(x, y, z));
  pmesh.receiveShadow = false;
  pmesh.renderOrder = 2;
  // Zwei echte Lichter wandern zu den Laternen, die der Kamera am nächsten sind: so streicht das Licht über den Lack
  if (q > 0) {
    const all = [...lamps.map(headAt), ...heads.map((h) => h.slice(0, 3))], L = [0, 1].map(() => new THREE.PointLight(0xffcf98, 0, 22, 1.3)), fwd = new THREE.Vector3(), slot = [null, null];
    for (const l of L) l.userData.slot = true;
    root.add(...L);
    let next = 0;
    anim.push((t, cam) => {
      if (t >= next || t < next - 1) {
        next = t + 0.12;
        cam.getWorldDirection(fwd);
        const x = cam.position.x + fwd.x * 6, z = cam.position.z + fwd.z * 6, near = all.map((p) => [(p[0] - x) ** 2 + (p[2] - z) ** 2 + (p[1] - cam.position.y - 6) ** 2 * 2, p]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((e) => e[1]);
        // Wer schon leuchtet, behält sein Licht
        for (let i = 0; i < 2; i++) if (!near.includes(slot[i])) {
          slot[i] = near.find((p) => !slot.includes(p)) || slot[i];
          if (slot[i]) (L[i].position.set(...slot[i]), (L[i].intensity = 0));
        }
      }
      for (const l of L) l.intensity += (46 * M.lit - l.intensity) * 0.12;
    });
  }
  for(const s of signals) s[4]=H.xz(s[0],s[1])-.035;
  // Ampeln: Mast mit Ausleger über der Fahrbahn; die Allee hat Grün
  inst(mergeGeometries([new THREE.CylinderGeometry(0.1, 0.14, 6.2, 10).translate(0, 3.1, 0), box(4.6, 0.12, 0.12).translate(-2.2, 6, 0)]), steel, signals, ([x, z, t,,y], d) => (d.position.set(x, y, z), (d.rotation.y = t)), { cast: q > 1 });
  const boxAt = ([x, z, t], o, b) => [x - Math.cos(t) * (3.7 + o) - Math.sin(t) * b, z + Math.sin(t) * (3.7 + o) - Math.cos(t) * b];
  inst(box(1.35, 0.46, 0.26), std(0x23262a, { roughness: 0.5 }), signals, (s, d) => {
    const [x, z] = boxAt(s, 0, 0);
    d.position.set(x, s[4] + 6, z);
    d.rotation.y = s[2];
  });
  for (const [c, o, k] of [["#29e08a", 0.42, true], ["#ff3b2c", -0.42, false]])
    inst(new THREE.CircleGeometry(0.16, 16), glow(c, 3), signals.filter((s) => s[3] === k), (s, d) => {
      const [x, z] = boxAt(s, o, 0.15);
      d.position.set(x, s[4] + 6, z);
      d.rotation.y = s[2] + Math.PI;
    });
  gantries();
  function gantries() {
    const tex = (a, b, c, g0) => canvasTex(1024, 320, (g, w, h) => {
      g.fillStyle = g0;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#f2f2ee";
      g.lineWidth = 10;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = "#f5f5f0";
      g.textBaseline = "middle";
      g.font = `700 104px ${FONT}`;
      g.fillText(a, 60, 108);
      g.font = `600 62px ${FONT}`;
      g.fillText(b, 62, 224);
      g.textAlign = "right";
      g.font = `700 76px ${FONT}`;
      g.fillText(c, w - 60, 224);
      g.beginPath();
      g.moveTo(w - 130, 150);
      g.lineTo(w - 130, 62);
      g.lineTo(w - 166, 96);
      g.moveTo(w - 130, 62);
      g.lineTo(w - 94, 96);
      g.lineWidth = 16;
      g.stroke();
    });
    const mats = [tex("都心環状線", "Midori Ring", "2 km", "#12693f"), tex("出口 中央通り", "Chuo-dori", "300 m", "#12693f")].map((t) => new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4, roughness: 0.5 }));
    const list = [[40, 0], [-160, 0], [60, 1], [-150, 1], [40, 2], [-160, 2], [60, 3], [-150, 3]];
    const frame = [];
    list.forEach(([u, side], i) => {
      const a = (side * Math.PI) / 2, n = [Math.cos(a), Math.sin(a)], t = [-n[1], n[0]], pt = (o) => [n[0] * (IN + o) + t[0] * u, n[1] * (IN + o) + t[1] * u];
      for (const o of [0.1, 29.9]) frame.push([...pt(o), deck, 0.4, 7.4, 0.4, -a]);
      frame.push([...pt(15), deck + 7, 30, 0.5, 0.4, -a]);
      for (const [o, s] of [[7.4, 1], [22.6, -1]]) {
        const m = add(new THREE.PlaneGeometry(7.6, 2.4), mats[(i + (s > 0 ? 0 : 1)) % 2], false, false), p = pt(o);
        m.position.set(p[0] + t[0] * 0.24 * s, deck + 7.5, p[1] + t[1] * 0.24 * s);
        m.lookAt(p[0] + t[0] * 9 * s, deck + 7.5, p[1] + t[1] * 9 * s);
      }
    });
    inst(box(1, 1, 1).translate(0, 0.5, 0), steel, frame, ([x, z, y, w, h, d2, t], d) => (d.position.set(x, y, z), (d.rotation.y = t), d.scale.set(w, h, d2)));
  }
  // Getränkeautomaten an Hauswänden
  {
    const vt = canvasTex(256, 256, (g, w, h) => {
      ["#d8383a", "#f1efe8", "#2b63c9", "#1f8a5a"].forEach((c, i) => {
        const o = (i * w) / 4;
        g.fillStyle = c;
        g.fillRect(o, 0, w / 4, h);
        g.fillStyle = "#eaf6ff";
        g.fillRect(o + 6, 16, w / 4 - 12, 130);
        for (let y = 0; y < 4; y++) for (let n = 0; n < 6; n++) (g.fillStyle = `hsl(${R() * 360} 70% 50%)`), g.fillRect(o + 9 + n * 8, 24 + y * 30, 5, 18);
        g.fillStyle = "#17151b";
        g.fillRect(o + 10, 206, w / 4 - 20, 26);
      });
    });
    const vm = new THREE.MeshStandardMaterial({ map: vt, emissive: 0xffffff, emissiveMap: vt, emissiveIntensity: 0.9, roughness: 0.4 }), list = [];
    for (const e of lot.islands.filter((i) => i[5].kind === "city")) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) list.push([e[0] + (R() - 0.5) * e[2] * 1.2, e[1] + s * (e[3] + 0.12), s]);
    const side = std(0xd9d6ce), g = box(4.2, 1.9, 0.7);
    inst(g, [side, side, side, side, vm, vm], list, ([x, z], d) => d.position.set(x, H.xz(x,z) + 0.94, z), { cast: false });
  }

  // Pylonen um die Kreisel und auf dem Platz; werden beim Anfahren umgeworfen
  const cones = [];
  for (const [x, z, r] of lot.rounds) for (let i = 0, n = r > 2 ? 8 : 10, o = r > 2 ? 1.6 : 5; i < n; i++) cones.push([x + Math.cos((i / n) * TAU + 0.2) * (r + o), z + Math.sin((i / n) * TAU + 0.2) * (r + o)]);
  buildHorizon({root,anim,q});
  return [road, cones];
}

/* Ladenzeile: acht Läden je 4,6 m, oben das Schild, unten Schaufenster */
function shopTex(R) {
  const names = [["ラーメン", "#c2301c", "#fff3d6"], ["書店", "#28527a", "#ffffff"], ["喫茶", "#5b3a26", "#ffe9c8"], ["薬局", "#1f8a5a", "#ffffff"], ["居酒屋", "#1d1a1c", "#ffb13a"], ["花屋", "#e9e2d2", "#b23a6a"], ["カメラ", "#e2a52a", "#1c1410"], ["タイヤ", "#2b2d33", "#ffd23a"]];
  const seed = Array.from({ length: 400 }, () => R()), W = 2048, HH = 256;
  const draw = (night) => (g) => {
    let s = 0;
    const rnd = () => seed[s++ % 400];
    g.fillStyle = night ? "#000" : "#5d5852";
    g.fillRect(0, 0, W, HH);
    names.forEach(([t, bg, fg], i) => {
      const x = i * 256, shut = i === 7, lit = ["#ffd8a0", "#fff1dc", "#ffdcae", "#eaf6ff"][i % 4];
      // Schild
      g.globalAlpha = night ? 0.75 : 1;
      g.fillStyle = bg;
      g.fillRect(x + 6, 14, 244, 62);
      g.fillStyle = fg;
      g.font = `900 46px ${FONT}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(t, x + 128, 47, 220);
      g.globalAlpha = 1;
      if (shut) {
        g.fillStyle = night ? "#000" : "#8d9196";
        g.fillRect(x + 12, 88, 232, 168);
        if (!night) for (let y = 90; y < 256; y += 9) (g.fillStyle = "rgba(0,0,0,.2)"), g.fillRect(x + 12, y, 232, 2);
        return;
      }
      const v = g.createLinearGradient(0, 88, 0, 256);
      v.addColorStop(0, lit);
      v.addColorStop(1, night ? "#6a4c2c" : "#8a6a48");
      g.fillStyle = v;
      g.globalAlpha = night ? 0.8 : 1;
      g.fillRect(x + 12, 92, 232, 152);
      g.globalAlpha = 1;
      // Regale, Ware, Leute
      for (let k = 0; k < 24; k++) (g.fillStyle = night ? "rgba(0,0,0,.4)" : `hsl(${rnd() * 360} 30% ${25 + rnd() * 30}%)`), g.fillRect(x + 16 + rnd() * 205, 160 + rnd() * 55, 8 + rnd() * 22, 24);
      for (let k = 0; k < 2; k++) {
        const px = x + 30 + rnd() * 180;
        g.fillStyle = night ? "#000" : "#2a2422";
        g.fillRect(px, 176, 17, 66);
        g.beginPath();
        g.arc(px + 8, 168, 8, 0, 7);
        g.fill();
      }
      g.fillStyle = night ? "#000" : "#34302e";
      for (const sx of [10, 84, 162, 240]) g.fillRect(x + sx, 88, 6, 168);
      g.fillRect(x + 10, 240, 236, 16);
      // Markise
      for (let k = 0; k < 12; k++) (g.fillStyle = night ? "#000" : k % 2 ? bg : "#e9e4d8"), g.fillRect(x + 8 + k * 20, 78, 20, 18);
    });
  };
  const opt = { aniso: 12 }, map = canvasTex(W, HH, draw(false), opt), glow = canvasTex(W, HH, draw(true), opt);
  map.wrapS = glow.wrapS = THREE.RepeatWrapping;
  return { map, glow };
}
/* Hauswände im Wohnviertel: vier Ansichten nebeneinander, zwei Stockwerke */
function homeTex(R) {
  const W = 2048, HH = 512, wins = [];
  const tone = ["#d8d0c0", "#b8c0c0", "#c9ae8e", "#e4dfd4"];
  for (let i = 0; i < 4; i++)
    for (const y of [70, 320]) for (const x of i % 2 ? [60, 220, 380] : [90, 320]) wins.push([i, i * 512 + x, y, i % 2 ? 84 : 120, y > 200 && x > 300 && i === 0 ? 170 : 110, R() < 0.5]);
  const map = canvasTex(W, HH, (g) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = tone[i];
      g.fillRect(i * 512, 0, 512, HH);
      for (let y = 0; y < HH; y += 13) (g.fillStyle = "rgba(0,0,0,.07)"), g.fillRect(i * 512, y, 512, 2);
      g.fillStyle = "rgba(60,44,34,.85)";
      g.fillRect(i * 512, 246, 512, 12);
      g.fillRect(i * 512, HH - 26, 512, 26);
      for (const x of [0, 500]) g.fillRect(i * 512 + x, 0, 12, HH);
    }
    for (let i = 0; i < 4000; i++) (g.fillStyle = `rgba(0,0,0,${R() * 0.05})`), g.fillRect(R() * W, R() * HH, 4, 3);
    for (const [, x, y, w, h, on] of wins) {
      g.fillStyle = "#e9e6de";
      g.fillRect(x - 6, y - 6, w + 12, h + 12);
      const s = g.createLinearGradient(0, y, 0, y + h);
      s.addColorStop(0, on ? "#ffdca4" : "#6c7f90");
      s.addColorStop(1, on ? "#c89a5e" : "#2c3844");
      g.fillStyle = s;
      g.fillRect(x, y, w, h);
      g.fillStyle = "#57524c";
      g.fillRect(x + w / 2 - 2, y, 4, h);
      g.fillStyle = "rgba(0,0,0,.3)";
      g.fillRect(x - 6, y + h + 6, w + 12, 4);
    }
    g.fillStyle = "#5a3a28";
    g.fillRect(2 * 512 + 222, 350, 86, 150);
  });
  const glow = canvasTex(W, HH, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, HH);
    for (const [, x, y, w, h, on] of wins) if (on) (g.fillStyle = "#e8a860"), g.fillRect(x, y, w, h), (g.fillStyle = "#000"), g.fillRect(x + w / 2 - 2, y, 4, h);
  });
  return { map, glow };
}
