/* Hafenplatz: offene Fläche zum freien Driften, umgeben von Containern, Kränen und Stadt.
   Maße kommen aus track.lot, damit Grafik und Kollision zusammenpassen. */
import * as THREE from "three";
import { canvasTex, roadMaterial, FONT } from "./world.js";

const TAU = Math.PI * 2, PAD = [62, 34, 8.5]; // Donut-Feld: x, z, Radius
export function buildYard({ track, root, add, inst, std, R, M, q, towers, containers, crane, bridge }) {
  const { w: W, l: L, islands, rounds } = track.lot, big = rounds.filter((e) => e[2] > 2), small = rounds.filter((e) => e[2] <= 2), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // Asphalt: gekachelte Grundfläche, darüber eine Schicht mit Markierungen und alten Reifenspuren
  const asphalt = roadMaterial(track, "city", q);
  for (const t of [asphalt.map, asphalt.roughnessMap, asphalt.bumpMap]) t?.repeat.set((W * 2) / 14, (L * 2) / 14);
  asphalt.envMapIntensity = 0.7;
  const road = add(new THREE.PlaneGeometry(W * 2, L * 2).rotateX(-Math.PI / 2), asphalt);
  const k = q > 0 ? 16 : 8;
  const paint = canvasTex(W * 2 * k, L * 2 * k, (g) => {
    g.scale(k, k);
    g.translate(W, L);
    // Reifenspuren früherer Abende
    for (let i = 0; i < 150; i++) {
      const r = 6 + R() * 22, x = (R() - 0.5) * W * 1.8, z = (R() - 0.5) * L * 1.8, a = R() * TAU, b = 0.5 + R() * 2.4;
      g.strokeStyle = `rgba(6,6,9,${0.16 + R() * 0.3})`;
      g.lineWidth = 0.2;
      for (const o of [0, 1.5]) {
        g.beginPath();
        g.arc(x, z, r + o, a, a + b);
        g.stroke();
      }
    }
    const white = "rgba(226,222,212,.62)", yellow = "rgba(226,164,44,.75)";
    g.strokeStyle = white;
    g.lineWidth = 0.14;
    // Parkbuchten an den Längsseiten
    for (const s of [-1, 1])
      for (let z = -L + 12; z <= L - 12; z += 2.8) {
        g.beginPath();
        g.moveTo(s * (W - 0.6), z);
        g.lineTo(s * (W - 5.6), z);
        g.stroke();
      }
    const ring = (x, z, r) => (g.beginPath(), g.arc(x, z, r, 0, TAU), g.stroke());
    // Kreisel: Fahrbahnring mit Randlinien, Randsteinen und Richtungspfeilen
    for (const [x, z, r] of big) {
      const out = r + 10;
      g.strokeStyle = "rgba(10,10,14,.5)";
      g.lineWidth = out - r;
      ring(x, z, (out + r) / 2);
      // Dicker Gummiabrieb auf der Ideallinie
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = `rgba(4,4,6,${0.12 + R() * 0.2})`;
        g.lineWidth = 0.22;
        const a = R() * TAU, q = r + 3 + R() * 4.5;
        for (const o of [0, 1.5]) (g.beginPath(), g.arc(x, z, q + o, a, a + 1 + R() * 3), g.stroke());
      }
      g.lineWidth = 0.9;
      for (let i = 0, n = Math.round((r + 0.5) * 5); i < n; i++) {
        g.strokeStyle = i % 2 ? "#e9e6de" : "#d8233f";
        g.beginPath();
        g.arc(x, z, r + 0.5, (i * TAU) / n, ((i + 1) * TAU) / n);
        g.stroke();
      }
      g.strokeStyle = white;
      g.lineWidth = 0.2;
      g.setLineDash([2.4, 1.2]);
      ring(x, z, out);
      g.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(x, z);
        g.rotate((i * TAU) / 4 + 0.4);
        g.translate(r + 5.2, 0);
        g.lineWidth = 0.34;
        g.beginPath();
        g.moveTo(0, -1.7);
        g.lineTo(0, 1.5);
        g.moveTo(-0.8, 0.6);
        g.lineTo(0, 1.7);
        g.lineTo(0.8, 0.6);
        g.stroke();
        g.restore();
      }
    }
    // Große Acht um die beiden Hauptkreisel
    g.strokeStyle = yellow;
    g.lineWidth = 0.22;
    g.setLineDash([1.4, 1.4]);
    const [A, B] = big;
    g.beginPath();
    g.moveTo(A[0] - 11, A[1] - 8);
    g.bezierCurveTo(A[0] - 8, 18, B[0] + 14, 0, B[0] + 11, B[1] + 8);
    g.moveTo(A[0] + 11, A[1] - 8);
    g.bezierCurveTo(A[0] + 8, 22, B[0] - 14, 0, B[0] - 11, B[1] + 8);
    g.stroke();
    // Slalom: Schlangenlinie um die Reifenstapel
    const sl = small.map((e) => e[1]), x0 = small[0][0];
    g.beginPath();
    for (let z = sl[0] - 14; z <= sl[sl.length - 1] + 14; z += 1) {
      const x = x0 + Math.cos(((z - sl[0]) / (sl[1] - sl[0])) * Math.PI) * 6.5;
      z === sl[0] - 14 ? g.moveTo(x, z) : g.lineTo(x, z);
    }
    g.stroke();
    g.setLineDash([]);
    // Donut-Feld
    g.strokeStyle = white;
    for (const r of [3, PAD[2]]) ring(PAD[0], PAD[1], r);
    // Gelbe Sperrflächen um die Inseln
    for (const [x, z, a, b] of islands) {
      const o = 1.3;
      g.save();
      g.beginPath();
      g.rect(x - a - o, z - b - o, (a + o) * 2, (b + o) * 2);
      g.clip();
      g.strokeStyle = yellow;
      g.lineWidth = 0.4;
      for (let d = -b * 2 - 8; d < b * 2 + 8; d += 1.5) {
        g.beginPath();
        g.moveTo(x - a - o, z + d);
        g.lineTo(x + a + o, z + d + (a + o) * 2);
        g.stroke();
      }
      g.lineWidth = 0.5;
      g.strokeRect(x - a - o, z - b - o, (a + o) * 2, (b + o) * 2);
      g.restore();
    }
    g.fillStyle = "rgba(226,222,212,.5)";
    g.font = `900 11px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("埠頭", 12, 4);
    // Abrieb
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = `rgba(0,0,0,${R() * 0.7})`;
      g.fillRect((R() - 0.5) * W * 2, (R() - 0.5) * L * 2, 0.05 + R() * 0.25, 0.05 + R() * 0.25);
    }
  });
  add(new THREE.PlaneGeometry(W * 2, L * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paint, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })).position.y = 0.015;

  // Boden außen, Kaikante, Wasser im Süden
  add(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), std(M.ground, { roughness: 0.7 })).position.y = -0.06;
  add(new THREE.PlaneGeometry(2600, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1230, roughness: 0.14, metalness: 0.6 })).position.set(0, -0.02, -L - 466);
  add(new THREE.PlaneGeometry(400, 16).rotateX(-Math.PI / 2), std(0x2a2832, { roughness: 0.9 })).position.set(0, 0, -L - 8);

  // Betonelemente rundum, mit Leuchtband auf der Krone
  const wall = [];
  for (const s of [-1, 1]) {
    for (let z = -L + 1.5; z < L; z += 3) wall.push([s * (W + 0.25), z, 0]);
    for (let x = -W + 1.5; x < W; x += 3) wall.push([x, s * (L + 0.25), Math.PI / 2]);
  }
  const wt = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = "#73717c";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) (g.fillStyle = `rgba(${R() * 90},${R() * 90},${R() * 100},.16)`), g.fillRect(R() * w, R() * h, 3, 3);
    for (let i = 0; i < 8; i++) (g.fillStyle = i % 2 ? "#efece4" : "#d8233f"), g.fillRect((i * w) / 8, 0, w / 8, 20);
    g.fillStyle = "rgba(10,9,14,.8)";
    g.fillRect(0, 0, 3, h);
  });
  inst(box(0.5, 0.95, 2.96).translate(0, 0.47, 0), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.8 }), wall, ([x, z, a], d) => (d.position.set(x, 0, z), (d.rotation.y = a)), { cast: q > 1 });
  const lantern = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#ffcf8c";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(160,60,20,.25)";
    for (let y = 8; y < h; y += 16) g.fillRect(0, y, w, 3);
    g.fillStyle = "#c01f16";
    g.font = `900 120px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const x of [0.25, 0.75]) g.fillText("走", w * x, h / 2);
  });
  const glow = (c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) });
  for (const s of [-1, 1]) {
    add(box(0.06, 0.06, L * 2), glow(s > 0 ? "#ff3f8e" : "#2fc8ff", 2.2), false, false).position.set(s * (W + 0.04), 0.9, 0);
    add(box(W * 2, 0.06, 0.06), glow(s > 0 ? "#ff3f8e" : "#2fc8ff", 2.2), false, false).position.set(0, 0.9, s * (L + 0.04));
  }

  // Kreisel: Betonring in Streckenfarben, Grün in der Mitte, darauf ein Blickfang
  const kt = canvasTex(512, 64, (g, w, h) => {
    for (let i = 0; i < 16; i++) (g.fillStyle = i % 2 ? "#efece4" : "#d8233f"), g.fillRect((i * w) / 16, 0, w / 16, h);
    for (let i = 0; i < 900; i++) (g.fillStyle = `rgba(10,8,12,${R() * 0.25})`), g.fillRect(R() * w, R() * h, 4, 2);
  });
  const km = new THREE.MeshStandardMaterial({ map: kt, color: 0x9a9a9a, roughness: 0.7 }), soil = std(0x1c2a1c, { roughness: 1 }), red = std(0xc4281c, { roughness: 0.45 }), black = std(0x17151b, { roughness: 0.5 });
  big.forEach(([x, z, r], i) => {
    add(new THREE.CylinderGeometry(r - 0.12, r, 0.6, 48, 1, true), km, q > 0).position.set(x, 0.3, z);
    add(new THREE.RingGeometry(r - 0.55, r - 0.12, 48).rotateX(-Math.PI / 2), std(0x8d8a94)).position.set(x, 0.6, z);
    add(new THREE.CircleGeometry(r - 0.5, 40).rotateX(-Math.PI / 2), soil).position.set(x, 0.56, z);
    add(new THREE.TorusGeometry(r - 0.5, 0.035, 6, 64).rotateX(Math.PI / 2), glow(i % 2 ? "#2fc8ff" : "#ff3f8e", 2.4), false, false).position.set(x, 0.63, z);
    if (i < 2) {
      // Torii
      const k = i ? 0.75 : 1, put = (geo, m, px, py, pz) => add(geo, m, q > 0).position.set(x + px * k, 0.55 + py * k, z + pz * k);
      for (const s of [-1, 1]) {
        put(new THREE.CylinderGeometry(0.2 * k, 0.25 * k, 5 * k, 14), red, s * 1.9, 2.5, 0);
        put(new THREE.CylinderGeometry(0.3 * k, 0.33 * k, 0.5 * k, 14), black, s * 1.9, 0.25, 0);
      }
      put(box(4.9 * k, 0.26 * k, 0.24 * k), red, 0, 4.0, 0);
      put(box(5.9 * k, 0.34 * k, 0.4 * k), red, 0, 5.05, 0);
      put(box(6.3 * k, 0.18 * k, 0.56 * k), black, 0, 5.3, 0);
      put(box(0.5 * k, 0.8 * k, 0.2 * k), black, 0, 4.5, 0);
      if (q > 0) {
        const l = new THREE.PointLight(0xff8a5a, 26, 17, 1.5);
        l.position.set(x, 1.6, z);
        root.add(l);
      }
    } else {
      add(new THREE.CylinderGeometry(0.9, 0.9, 3.4, 24, 1, true), new THREE.MeshBasicMaterial({ map: lantern, color: new THREE.Color(1.5, 1.4, 1.2) }), false, false).position.set(x, 2.7, z);
      for (const y of [0.95, 4.45]) add(new THREE.CylinderGeometry(0.75, 0.75, 0.22, 24), black, q > 0).position.set(x, y, z);
    }
  });
  // Reifenstapel als Slalom, oben weiß, damit man sie nachts sieht
  const tyres = small.flatMap(([x, z]) => [0, 1, 2, 3].map((y) => [x, 0.14 + y * 0.27, z, y])), tg = new THREE.TorusGeometry(0.52, 0.17, 10, 26).rotateX(Math.PI / 2).scale(1.14, 0.85, 1.14);
  inst(tg, std(0xffffff, { roughness: 0.85 }), tyres, ([x, y, z], d) => d.position.set(x, y, z), { cast: q > 0, color: (e) => new THREE.Color(e[3] === 3 ? "#8f8c86" : e[3] === 2 ? "#9c1c30" : "#1a1a1d") });
  inst(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), glow("#ffb13a", 2.6), small, ([x, z], d) => d.position.set(x, 1.3, z));
  // Pylonen: Donut-Feld und Zielpunkte an den Kreiseln
  const cones = Array.from({ length: 18 }, (_, i) => [PAD[0] + Math.cos((i * TAU) / 18) * PAD[2], PAD[1] + Math.sin((i * TAU) / 18) * PAD[2]]);
  for (const [x, z, r] of big.slice(0, 2)) for (let i = 0; i < 8; i++) for (const o of [10.6, 12]) cones.push([x + Math.cos(((i + 0.5) * TAU) / 8) * (r + o), z + Math.sin(((i + 0.5) * TAU) / 8) * (r + o)]);
  for (const [x, z, r] of big.slice(2)) for (let i = 0; i < 6; i++) cones.push([x + Math.cos((i * TAU) / 6) * (r + 9), z + Math.sin((i * TAU) / 6) * (r + 9)]);

  // Container: auf den Inseln und gestapelt hinter der Mauer (40 Fuß: 2,44 × 2,6 × 12,2 m)
  const c = [];
  for (const [x, z, a, b] of islands.filter((e) => e[2] < 4))
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (let y = 0; y < (i * j > 0 ? 2 : 1); y++) c.push([x + i * (a / 2), y, z + j * (b / 2), R(), 0]);
  const hall = { x: W + 15, z: 14, w: 24, d: 52, h: 11 };
  for (const s of [-1, 1])
    for (let row = 0; row < 3; row++)
      for (let z = -L + 8; z < L; z += 12.7) {
        const x = s * (W + 2.4 + row * 2.7);
        if (s > 0 && Math.abs(z - hall.z) < hall.d / 2 + 7) continue;
        const n = R() < 0.1 ? 0 : 1 + Math.floor(R() * (1.6 + row));
        for (let y = 0; y < n; y++) c.push([x, y, z + (R() - 0.5) * 0.3, R(), 0]);
      }
  for (let row = 0; row < 3; row++)
    for (let x = -W; x < W; x += 12.7) {
      const n = R() < 0.1 ? 0 : 1 + Math.floor(R() * (1.6 + row));
      for (let y = 0; y < n; y++) c.push([x, y, L + 2.4 + row * 2.7, R(), Math.PI / 2]);
    }
  containers(c);

  // Lagerhalle mit leuchtenden Toren
  const front = canvasTex(1024, 220, (g, w, h) => {
    g.fillStyle = "#1c1a24";
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) (g.fillStyle = "rgba(255,255,255,.035)"), g.fillRect(x, 0, 5, h);
    for (let i = 0; i < 5; i++) {
      const x = 46 + i * 196, on = i !== 1 && i !== 4;
      g.fillStyle = on ? "#ffd9a0" : "#35323f";
      g.fillRect(x, 96, 148, 124);
      g.fillStyle = on ? "rgba(90,50,30,.5)" : "rgba(0,0,0,.35)";
      for (let y = 100; y < 220; y += 10) if (!on || y < 130) g.fillRect(x, y, 148, 3);
      if (on) for (let b = 0; b < 4; b++) (g.fillStyle = "rgba(46,28,22,.75)"), g.fillRect(x + 8 + R() * 110, 160 + R() * 20, 18 + R() * 20, 60);
    }
    g.fillStyle = "#ff4f7a";
    g.font = `900 54px ${FONT}`;
    g.textBaseline = "middle";
    g.fillText("港湾倉庫 第三", 50, 48);
    g.fillStyle = "#35d6ff";
    g.textAlign = "right";
    g.fillText("深夜営業", w - 50, 48);
  });
  const dark = std(0x1c1a24), fm = new THREE.MeshStandardMaterial({ map: front, emissive: 0xffffff, emissiveMap: front, emissiveIntensity: 0.9, roughness: 0.7 });
  add(box(hall.w, hall.h, hall.d), [dark, fm, dark, dark, dark, dark]).position.set(hall.x, hall.h / 2, hall.z);

  // Kiosk auf der großen Insel: Automaten rundum, Neon auf dem Dach
  const hut = islands.find((e) => e[2] >= 4);
  if (hut) {
    const [x, z, a, b] = hut;
    add(box(a * 2 - 1.6, 3.1, b * 2 - 1.6), std(0x3a3340, { roughness: 0.6 }), q > 0).position.set(x, 1.55, z);
    add(box(a * 2, 0.3, b * 2), std(0x1d1a22), q > 0).position.set(x, 3.2, z);
    const vt = canvasTex(256, 128, (g, w, h) => {
      ["#d62f35", "#f1efe8", "#2b63c9", "#f1efe8"].forEach((col, i) => {
        const o = (i * w) / 4;
        g.fillStyle = col;
        g.fillRect(o + 1, 0, w / 4 - 2, h);
        g.fillStyle = "#eaf6ff";
        g.fillRect(o + 6, 10, w / 4 - 12, 62);
        for (let y = 0; y < 3; y++) for (let n = 0; n < 6; n++) (g.fillStyle = `hsl(${R() * 360} 75% 50%)`), g.fillRect(o + 9 + n * 8, 15 + y * 20, 5, 13);
        g.fillStyle = "#17151b";
        g.fillRect(o + 10, 98, w / 4 - 20, 16);
      });
    });
    const vm = new THREE.MeshStandardMaterial({ map: vt, emissive: 0xffffff, emissiveMap: vt, emissiveIntensity: 1.1, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const v = add(new THREE.PlaneGeometry(4.4, 1.95), vm, false, false);
      v.position.set(x + s * (a - 0.79), 1, z + 2);
      v.rotation.y = (s * Math.PI) / 2;
    }
    const st = canvasTex(1024, 200, (g, w, h) => {
      g.fillStyle = "#0b0912";
      g.fillRect(0, 0, w, h);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `900 140px ${FONT}`;
      g.fillStyle = "#ffb13a";
      g.fillText("ラーメン", w / 2, h / 2 + 4);
      g.strokeStyle = "#ff4b3a";
      g.lineWidth = 8;
      g.strokeRect(10, 10, w - 20, h - 20);
    });
    const sm = new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(1.5, 1.5, 1.5) });
    add(box(0.3, 1.8, 9), [sm, sm, dark, dark, dark, dark], false, false).position.set(x, 4.4, z);
  }

  // Flutlichtmasten: Lichtkegel als Textur, zwei davon als echtes Licht auf den Autos
  const masts = [];
  for (const s of [-1, 1]) for (const z of [-64, 0, 64]) masts.push([s * (W + 1.2), z, s]);
  const steel = std(0x2c2a35, { metalness: 0.6 });
  inst(new THREE.CylinderGeometry(0.14, 0.24, 15, 8).translate(0, 7.5, 0), steel, masts, ([x, z], d) => d.position.set(x, 0, z));
  inst(box(0.35, 1.5, 4.6), glow("#ffe3b8", 3.4), masts, ([x, z, s], d) => (d.position.set(x - s * 0.3, 14.6, z), (d.rotation.z = -s * 0.5)));
  const pool = canvasTex(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [t, a] of [[0, 0.15], [0.35, 0.09], [0.7, 0.03], [1, 0]]) r.addColorStop(t, `rgba(255,208,150,${a})`);
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
  inst(new THREE.PlaneGeometry(64, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }), masts, ([x, z, s], d) => d.position.set(x - s * 27, 0.03, z)).receiveShadow = false;
  if (q > 0)
    for (const s of [-1, 1]) {
      const l = new THREE.SpotLight(0xffdfb4, 130, 0, 1.15, 0.8, 1.15);
      l.position.set(s * (W + 1), 16, s * 30);
      l.target.position.set(-s * 8, 0, -s * 12);
      root.add(l, l.target);
    }

  // Kräne an der Kaikante, Brücke über der Bucht, Stadt dahinter
  [-48, 6, 60].forEach((x, i) => crane(x, -L - 15, i));
  bridge(0);
  const list = [];
  for (let x = -420; x <= 420; x += 36)
    for (let z = -60; z <= 430; z += 36) {
      const px = x + (R() - 0.5) * 14, pz = z + (R() - 0.5) * 14;
      if ((Math.abs(px) < W + 46 && pz < L + 34) || R() < 0.14) continue;
      const low = Math.abs(px) < W + 90 && pz < L + 80;
      list.push({ x: px, z: pz, w: 14 + R() * 14, d: 14 + R() * 14, h: low ? 14 + R() * 24 : 26 + R() ** 2 * 100, a: 0 });
    }
  towers(list);
  return [road, cones];
}
