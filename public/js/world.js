/* Strecken-Grafik: Fahrbahn, Leitplanken, Stadt bzw. Bergpass, Himmel, Licht.
   Die Physik ist flach; Höhe ist nur Optik und kommt überall aus height(). */
import { addClouds, tintClouds } from "./clouds.js";
import { addGlass } from "./glass.js";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildYard } from "./yard.js";
import { cheapen } from "./cheap.js";
import { buildTown, cityHeight } from "./city.js";
import { cityGlow } from "./cityglow.js";
import { MOODS, lookAt } from "./sky.js";
export { MOODS, lookAt };

const TAU = Math.PI * 2;
export function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

export function canvasTex(w, h, draw, { repeat, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  t.anisotropy = aniso;
  return t;
}
function noise(g, w, h, n, a, rand) {
  for (let i = 0; i < n; i++) {
    const v = rand() * 255;
    g.fillStyle = `rgba(${v},${v},${v},${a})`;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
}

/* ---------- Himmel: Verlauf, Sterne, Mond/Sonne, dazu dieselbe Szene als Spiegelumgebung ---------- */
/* M = Stimmung der Strecke oder eine Tageszeit aus lookAt() */
export function skyTexture(M) {
  const R = rng(11), mood = M.night > 0.5 ? "city" : "", free = !M.plain;
  return canvasTex(2048, 1024, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h * 0.56);
    s.addColorStop(0, M.top);
    s.addColorStop(0.6, M.mid);
    s.addColorStop(0.93, M.low);
    s.addColorStop(1, M.glow);
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    if (M.night > 0.3) {
      g.globalAlpha = free ? (M.night - 0.3) / 0.7 : 1;
      for (let i = 0; i < 900; i++) {
        const y = Math.pow(R(), 1.4) * h * 0.42;
        g.fillStyle = `rgba(220,225,255,${R() * 0.75 * (1 - y / (h * 0.45))})`;
        g.fillRect(R() * w, y, R() > 0.95 ? 2 : 1, 1);
      }
      g.globalAlpha = 1;
    }
    // Wolkenbänder
    for (let i = 0; i < 70; i++) {
      const y = h * (mood === "city" ? 0.3 + R() * 0.19 : 0.16 + R() * 0.32), x = R() * w, rw = 120 + R() * 360, rh = 5 + R() * 18;
      const c = free ? new THREE.Color(M.cloud).toArray().map((v) => Math.round(Math.sqrt(v) * 255)).join() : mood === "city" ? "150,70,140" : R() > 0.5 ? "255,190,160" : "120,90,150";
      const a = 0.05 + R() * 0.10;
      for (const ox of [-w, 0, w]) {
        const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        r.addColorStop(0, `rgba(${c},${a})`);
        r.addColorStop(1, `rgba(${c},0)`);
        g.save();
        g.translate(x + ox, y);
        g.scale(rw, rh);
        g.fillStyle = r;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
    }
    // Scheibe dort, wo auch das Licht herkommt
    const [dx, dy, dz] = M.dir, u = Math.atan2(dz, -dx) / TAU, mx = free ? w * (u < 0 ? u + 1 : u) : w * 0.66, my = free ? h * Math.max(0.06, Math.acos(dy) / Math.PI) : h * (mood === "city" ? 0.25 : 0.425), halo = g.createRadialGradient(mx, my, 4, mx, my, mood === "city" ? 130 : 330);
    halo.addColorStop(0, mood === "city" ? "rgba(215,222,255,.6)" : "rgba(255,225,170,.95)");
    halo.addColorStop(1, "rgba(255,200,160,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, w, h * 0.6);
    g.fillStyle = mood === "city" ? "#f2f0ff" : "#fff3d6";
    g.beginPath();
    g.arc(mx, my, mood === "city" ? 22 : 34, 0, TAU);
    g.fill();
    g.fillStyle = "#" + new THREE.Color(M.fog).getHexString();
    g.fillRect(0, h * 0.515, w, h);
  }, { aniso: 1 });
}
/* Spiegelumgebung fürs Autolack: Himmel plus helle Leuchtbänder, damit Formen Glanzlinien bekommen */
export function makeEnv(renderer, mood, studio = false) {
  return bakeReflections(renderer,lookAt(mood),studio,false).background.texture;
}
export function makeRaceEnv(renderer,look,quality) {
  return bakeReflections(renderer,look,false,quality>0);
}
function bakeReflections(renderer,M,studio,cars) {
  const mood = M.night > 0.5 ? "city" : "day";
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  const add = (geo, color, k, p, look = true) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p);
    if (look) m.lookAt(0, 0, 0);
    s.add(m);
  };
  let sky;
  if (studio) s.background = new THREE.Color(0x0b0b10);
  else {
    sky = skyTexture(M);
    sky.mapping = THREE.EquirectangularReflectionMapping;
    s.background = sky;
    s.backgroundIntensity = mood === "city" ? 1.5 : 1.0;
  }
  if (studio || mood === "city") {
    add(new THREE.PlaneGeometry(2.2, 26), 0xffffff, studio ? 3.6 : 5, [0, 11, 0]);
    add(new THREE.PlaneGeometry(22, 1.6), studio ? 0xdfe6ff : 0xff4f9a, studio ? 2.2 : 6, [13, 4.5, 2]);
    add(new THREE.PlaneGeometry(22, 1.6), studio ? 0xffe3d0 : 0x35d6ff, studio ? 2.2 : 6, [-13, 4.5, -2]);
    add(new THREE.PlaneGeometry(9, 2.2), 0xffb36a, studio ? 1.3 : 4, [2, 3.5, 14]);
    add(new THREE.PlaneGeometry(9, 2.2), 0xc7d4ff, 3, [-2, 3.5, -14]);
  } else add(new THREE.SphereGeometry(1.5, 12, 8), 0xffd9a0, 30, [9, 3.2, 10], false);
  add(new THREE.CircleGeometry(40, 24).rotateX(Math.PI / 2), studio ? 0x0c0c10 : M.ground, studio ? 1 : 0.8, [0, -1.2, 0], false);
  // Zwei vorgefilterte Spiegelbilder aus demselben Himmel. Die Konturlichter
  // erscheinen nur im Lack, Glas und Metall, nie auf der Strecke selbst.
  const background = pm.fromScene(s, 0.015);
  let vehicle = null;
  if (cars) {
    const night = mood === "city";
    const warm = night ? 0xff81ad : 0xffd0a6, cool = night ? 0x7ae2ff : 0xd4e5ff;
    // Schattenkante gegenüber dem Himmel. Unterbricht die Reflexion beim Einlenken.
    for (let i=0; i<24; i++) {
      const a=i*TAU/24, height=2.2+1.6*Math.cos(5*a)+.48*Math.sin(9*a);
      if (i%6===3) continue;
      add(new THREE.BoxGeometry(3.1,height,2.4), night?0x171628:0x313442, 1,
        [Math.sin(a)*11,height/2-.35,Math.cos(a)*11],false);
    }
    add(new THREE.PlaneGeometry(1.45,22),0xfff9ee,night?1.8:3.1,[2.8,10,1]);
    add(new THREE.PlaneGeometry(13,.88),warm,night?2.7:3.5,[8,3,-4]);
    add(new THREE.PlaneGeometry(15,1.3),cool,night?2.3:3.25,[-8,4,2]);
    add(new THREE.PlaneGeometry(9,.62),cool,2.5,[-1,2.8,-8]);
    vehicle=pm.fromScene(s,0.008);
  }
  pm.dispose();
  sky?.dispose();
  for(const m of s.children){m.geometry.dispose();m.material.dispose()}
  return {background,vehicle};
}

/* ---------- Höhe ---------- */
export function makeHeight(track) {
  if (track.lot?.city) return cityHeight(track);
  if (track.def.mood !== "mountain") return { road: () => 0, at: () => 0, slope: () => 0 };
  const L = track.length,
    road = (at) => {
      const a = (at / L) * TAU;
      return 9 * Math.sin(a - 0.6) + 3.6 * Math.sin(a * 2 + 1.1) + 1.5 * Math.sin(a * 3 + 0.4) + 6;
    };
  const S = track.pts.filter((_, i) => i % 5 === 0).map((p) => [p.x, p.z, road(p.at)]);
  // Gelände: nahe Streckenpunkte bestimmen die Höhe, weiter weg steigt der Berg an
  const at = (x, z) => {
    let w = 0, h = 0, best = 1e9;
    for (const [px, pz, y] of S) {
      const d = (px - x) ** 2 + (pz - z) ** 2, k = 1 / (d * d + 4);
      if (d < best) best = d;
      w += k;
      h += k * y;
    }
    const d = Math.sqrt(best), far = Math.max(0, d - 11);
    const hill = Math.sin(x * 0.021 + 1) * Math.cos(z * 0.018) * 0.5 + Math.sin(x * 0.047 + z * 0.031) * 0.25 + 0.62;
    return h / w + Math.min(far * far * 0.011, far * 0.62) * hill - 0.12;
  };
  return { road, at, slope: (s) => (road(s + 2) - road(s - 2)) / 4 };
}

/* Band entlang der Strecke: rows = [[seitlicher Abstand, Höhe, v], ...] */
function ribbon(track, H, rows, { uScale = 0.1, from = 0, to = track.count, flat } = {}) {
  const n = to - from, R = rows.length, pos = new Float32Array((n + 1) * R * 3), uv = new Float32Array((n + 1) * R * 2), idx = [];
  for (let i = 0; i <= n; i++) {
    const p = track.pts[(from + i) % track.count], c = Math.cos(p.angle), s = Math.sin(p.angle), y = H.road(p.at);
    rows.forEach(([side, h, v], j) => {
      const k = i * R + j;
      pos[k * 3] = p.x + c * side;
      pos[k * 3 + 1] = y + h;
      pos[k * 3 + 2] = p.z - s * side;
      uv[k * 2] = v;
      uv[k * 2 + 1] = (from + i) * track.step * uScale;
    });
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < R - 1; j++) {
      const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (flat) g = g.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/* ---------- Fahrbahn ---------- */
export function roadMaterial(track, mood, q) {
  const R = rng(5), W = 1024, city = mood === "city", width = track.width;
  const paint = (g, w, h, line, base) => {
    const px = w / width;
    // Randlinien durchgezogen, Mitte gestrichelt (japanisch: gelbe Mittellinie am Pass)
    g.fillStyle = line;
    g.fillRect(0.45 * px, 0, 0.16 * px, h);
    g.fillRect(w - 0.61 * px, 0, 0.16 * px, h);
    if (city) for (const f of [1 / 3, 2 / 3]) for (let k = 0; k < 2; k++) g.fillRect(w * f - 0.07 * px, (h / 2) * k + h * 0.08, 0.14 * px, h * 0.24);
    else {
      if (line !== base) g.fillStyle = "#d59a2a";
      g.fillRect(w / 2 - 0.17 * px, 0, 0.11 * px, h);
      g.fillRect(w / 2 + 0.06 * px, 0, 0.11 * px, h);
    }
  };
  const map = canvasTex(W, W, (g, w, h) => {
    g.fillStyle = city ? "#24242b" : "#3b3a3f";
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 42000, 0.07, R);
    // dunkle Fahrspuren, Flicken, Risse
    for (const f of track.lot ? [] : [0.22, 0.4, 0.6, 0.78]) {
      const s = g.createLinearGradient(w * f - 50, 0, w * f + 50, 0);
      s.addColorStop(0, "rgba(0,0,0,0)");
      s.addColorStop(0.5, "rgba(0,0,0,.28)");
      s.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = s;
      g.fillRect(w * f - 50, 0, 100, h);
    }
    g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = "rgba(8,8,10,.55)";
      g.beginPath();
      let x = R() * w, y = R() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 9; k++) g.lineTo((x += (R() - 0.5) * 50), (y += (R() - 0.4) * 50));
      g.stroke();
    }
    if (!track.lot) paint(g, w, h, "#d9d7cf", "");
    g.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = "rgba(34,34,40,.5)";
      g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3);
    }
  });
  // Rauheit: Pfützen im Hafen spiegeln die Lichter
  const rough = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = city ? "rgb(0,118,0)" : "rgb(0,205,0)";
    g.fillRect(0, 0, w, h);
    if (city)
      for (let i = 0; i < 26; i++) {
        const x = R() * w, y = R() * h, r = 24 + R() * 80;
        for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
          const s = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          s.addColorStop(0, "rgba(0,26,0,.9)");
          s.addColorStop(0.7, "rgba(0,40,0,.5)");
          s.addColorStop(1, "rgba(0,90,0,0)");
          g.fillStyle = s;
          g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
    for (let i = 0; i < 14000; i++) {
      g.fillStyle = `rgba(0,${R() * 255},0,.10)`;
      g.fillRect(R() * w, R() * h, 2, 2);
    }
  }, { srgb: false });
  const bump = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 60000, 0.22, R);
  }, { srgb: false });
  for (const t of [map, rough, bump]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: city ? 0.18 : 0, bumpMap: q > 0 ? bump : null, bumpScale: city ? 0.35 : 0.8, envMapIntensity: city ? 1.25 : 0.5 });
}

/* ---------- Schilder, Neon ---------- */
const SIGNS = [
  ["ラーメン", "#ff4b3a", "#fff3d6"], ["カラオケ", "#ff4fb0", "#ffffff"], ["湾岸", "#35d6ff", "#e8fbff"], ["峠", "#ffb13a", "#fff7e0"], ["ドリフト", "#8d6bff", "#ffffff"], ["酒場", "#ff6a3a", "#ffe9c8"],
  ["タイヤ", "#3affa0", "#ecfff5"], ["深夜営業", "#ffd23a", "#2a1a00"], ["ゲーム", "#4f7bff", "#ffffff"], ["GIG", "#ff3a5e", "#ffffff"], ["薬", "#39ff8a", "#ffffff"], ["走", "#ffffff", "#ff3a5e"],
];
export const FONT = `"Yu Gothic UI","Yu Gothic","Hiragino Sans","Noto Sans JP","Meiryo",sans-serif`;
export function signAtlas() {
  // 4 x 3 Felder, jedes hochkant
  return canvasTex(1024, 1536, (g, w, h) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    const cw = w / 4, ch = h / 3;
    SIGNS.forEach(([t, bg, fg], i) => {
      const x = (i % 4) * cw, y = Math.floor(i / 4) * ch, solid = i % 3 !== 1;
      g.save();
      g.translate(x, y);
      g.fillStyle = solid ? bg : "#0d0a16";
      g.fillRect(6, 6, cw - 12, ch - 12);
      g.strokeStyle = solid ? fg : bg;
      g.lineWidth = 8;
      g.strokeRect(20, 20, cw - 40, ch - 40);
      g.fillStyle = solid ? fg : bg;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const chars = [...t], s = Math.min(170, (ch - 90) / chars.length);
      g.font = `900 ${s}px ${FONT}`;
      chars.forEach((c, k) => {
        g.save();
        g.translate(cw / 2, ch / 2 + (k - (chars.length - 1) / 2) * s);
        if (c === "ー") g.rotate(Math.PI / 2);
        g.fillText(c, 0, 0);
        g.restore();
      });
      g.restore();
    });
  });
}
function facade(seed, warm, day = false) {
  const R = rng(seed);
  return canvasTex(512, 1024, (g, W, H) => {
    g.scale(2, 2);
    const w = W / 2, h = H / 2;
    g.fillStyle = day ? ["#a39a90", "#8d939b", "#b0a596", "#9a8d86"][seed % 4] : "#14121c";
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) (g.fillStyle = day ? "rgba(255,255,255,.16)" : "#1b1824"), g.fillRect(x, 0, 4, h);
    for (let y = 6; y < h; y += 16) {
      const lit = R() < 0.8;
      for (let x = 6; x < w; x += 16) {
        const on = lit && R() < 0.42;
        const l = 30 + R() * R() * 50;
        g.fillStyle = on ? (R() < warm ? `hsl(${28 + R() * 16} 72% ${l}%)` : `hsl(${200 + R() * 30} 42% ${l}%)`) : `hsl(250 18% ${6 + R() * 5}%)`;
        // Am Tag spiegelt sich in den Scheiben der Himmel
        if (day) g.fillStyle = `hsl(208 ${18 + l * 0.2}% ${24 + l * 0.35}%)`;
        g.fillRect(x, y, 12, 8);
        if (on && R() < 0.5) {
          // Vorhänge und Sprossen brechen die Kästchen auf
          g.fillStyle = "rgba(12,9,16,.55)";
          R() < 0.5 ? g.fillRect(x, y, 3 + R() * 6, 8) : g.fillRect(x + 5.5, y, 1, 8);
        }
      }
    }
  });
}

/* ---------- Welt ---------- */
// Ohne Spiegelbild des Himmels fehlt Licht von allen Seiten: das gleicht ein stärkeres Himmelslicht aus
const POTATO_SKY = 1.75;
export function buildWorld(scene, track, P, q, hour = -1, potato = false) {
  const mood = track.def.mood, M = lookAt(mood), city = mood === "city", H = makeHeight(track), R = rng(city ? 77 : 31), W2 = track.width / 2, V = track.verge, root = new THREE.Group(), anim = [];
  scene.add(root);
  const add = (geo, mat, cast = false, recv = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = recv;
    root.add(m);
    return m;
  };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, list, place, { cast = false, color } = {}) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((e, i) => {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      place(e, dummy, i);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (color) m.setColorAt(i, color(e, i));
    });
    m.castShadow = cast;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    root.add(m);
    return m;
  };
  const at = (i, side) => {
    const p = track.pts[((i % track.count) + track.count) % track.count];
    return { x: p.x + Math.cos(p.angle) * side, z: p.z - Math.sin(p.angle) * side, a: p.angle, y: H.road(p.at), at: p.at, k: p.k };
  };
  const clear = (x, z) => Math.abs(P.nearest(track, x, z).side) > 0 && distRoad(x, z);
  function distRoad(x, z) {
    let b = 1e9;
    for (let i = 0; i < track.count; i += 3) b = Math.min(b, (track.pts[i].x - x) ** 2 + (track.pts[i].z - z) ** 2);
    return Math.sqrt(b);
  }
  void clear;

  // Himmel
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), new THREE.MeshBasicMaterial({ map: skyTexture(M), side: THREE.BackSide, fog: false, depthWrite: false }));
  const clouds = q > 0 && !potato ? addClouds(sky.material) : null;
  if (clouds) tintClouds(clouds, M), anim.push((t) => (clouds.uTime.value = t));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  root.add(sky);
  // Im Potato-Modus endet die Sicht viel früher, der Himmel muss mit hinein
  if (potato) sky.scale.setScalar(0.25);
  anim.push((t, cam) => sky.position.set(cam.position.x, 0, cam.position.z));
  scene.fog = new THREE.FogExp2(M.fog, M.density);

  // Licht
  const hemi = new THREE.HemisphereLight(...M.hemi);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(M.sun, M.sunI);
  const sunDir = new THREE.Vector3(...M.dir).normalize();
  if (q > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q > 1 ? 2048 : 1024, q > 1 ? 2048 : 1024);
    const c = sun.shadow.camera;
    c.left = c.bottom = -42;
    c.right = c.top = 42;
    c.near = 10;
    c.far = 260;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    sun.shadow.intensity = city ? 0.75 : 0.9;
  }
  root.add(sun, sun.target);
  const follow = (x, y, z) => {
    sun.target.position.set(x, y, z);
    sun.position.set(x, y, z).addScaledVector(sunDir, 120);
  };

  if (track.lot?.city) {
    const town = buildTown({ track, root, add, inst, std, R, M, q, anim, H });
    if (!potato) cityGlow({ city: track.lot.city, root, inst, anim, M });
    return finish(...town);
  }
  if (track.lot) return finish(...buildYard({ track, root, add, inst, std, R, M, q, towers, containers, crane, bridge }));

  // Fahrbahn und Rand
  const road = add(ribbon(track, H, [[-W2, 0.01, 0], [-W2 / 2, 0.03, 0.25], [0, 0.04, 0.5], [W2 / 2, 0.03, 0.75], [W2, 0.01, 1]].map((r) => [r[0], r[1], r[2]]), { uScale: 1 / track.width }), roadMaterial(track, mood, q));
  const vm = std(city ? 0x34323c : 0x5d5648, { roughness: 0.95 });
  add(ribbon(track, H, [[W2, 0.01, 0], [W2 + V + 0.5, city ? 0.06 : 0.02, 1]]), vm);
  add(ribbon(track, H, [[-W2 - V - 0.5, city ? 0.06 : 0.02, 0], [-W2, 0.01, 1]]), vm);

  // Randsteine in Kurven
  const kerbTex = canvasTex(32, 128, (g, w, h) => {
    g.fillStyle = "#e9e6de";
    g.fillRect(0, 0, w, h);
    g.fillStyle = city ? "#d8233f" : "#c8321f";
    g.fillRect(0, 0, w, h / 2);
  }, { repeat: [1, 1] });
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.6 }), kerbs = [];
  for (const s of [1, -1])
    for (let i = 0, from = -1; i <= track.count; i++) {
      const on = i < track.count && track.pts[i].k * s > 0.011;
      if (on && from < 0) from = i;
      if (!on && from >= 0) {
        if (i - from > 4) {
          const rows = s > 0 ? [[W2 - 0.15, 0.03, 0], [W2 + 0.35, 0.085, 0.5], [W2 + 0.85, 0.03, 1]] : [[-W2 - 0.85, 0.03, 0], [-W2 - 0.35, 0.085, 0.5], [-W2 + 0.15, 0.03, 1]];
          kerbs.push(ribbon(track, H, rows, { from: Math.max(0, from - 3), to: Math.min(track.count, i + 3), uScale: 0.34 }));
        }
        from = -1;
      }
    }
  if (kerbs.length) add(mergeGeometries(kerbs), kerbMat);

  // Leitplanken / Betonwand
  const wallAt = W2 + V + 0.12;
  if (city) {
    const wt = canvasTex(64, 512, (g, w, h) => {
      g.fillStyle = "#6c6a75";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 4000, 0.1, R);
      g.fillStyle = "rgba(20,18,26,.8)";
      for (const y of [0, h / 2]) g.fillRect(0, y, w, 5);
      for (let k = 0; k < 8; k++) (g.fillStyle = k % 2 ? "#f2f0ea" : "#e0243f"), g.fillRect(w * 0.80, (k * h) / 8, w * 0.2, h / 8);
    }, { repeat: [1, 1] });
    const wm = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.75, side: THREE.DoubleSide });
    for (const s of [1, -1]) add(ribbon(track, H, s > 0 ? [[wallAt, 0, 0], [wallAt + 0.12, 0.3, 0.35], [wallAt + 0.2, 0.95, 1], [wallAt + 0.5, 0.95, 1], [wallAt + 0.6, 0, 0.2]] : [[-wallAt - 0.6, 0, 0.2], [-wallAt - 0.5, 0.95, 1], [-wallAt - 0.2, 0.95, 1], [-wallAt - 0.12, 0.3, 0.35], [-wallAt, 0, 0]], { uScale: 0.125 }), wm, q > 1);
    // Leuchtband auf der Wandkrone: führt nachts durch die Kurve
    const glow = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) });
    add(ribbon(track, H, [[wallAt + 0.17, 0.86, 0], [wallAt + 0.19, 0.92, 1]]), glow("#ff3f8e"), false, false).material.side = THREE.DoubleSide;
    add(ribbon(track, H, [[-wallAt - 0.19, 0.92, 0], [-wallAt - 0.17, 0.86, 1]]), glow("#2fc8ff"), false, false).material.side = THREE.DoubleSide;
  } else {
    const gm = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 0.75, roughness: 0.42, side: THREE.DoubleSide });
    const w = [[0.06, 0.42], [0, 0.48], [0, 0.54], [0.05, 0.6], [0, 0.66], [0, 0.72], [0.06, 0.78]];
    for (const s of [1, -1]) {
      const rows = w.map(([o, h], i) => [s * (wallAt + o), h, i / 6]);
      add(ribbon(track, H, s > 0 ? rows : rows.reverse()), gm, q > 1);
    }
    const posts = [];
    for (let i = 0; i < track.count; i += 2) for (const s of [1, -1]) posts.push([at(i, s * (wallAt + 0.16)), s, i]);
    inst(new THREE.BoxGeometry(0.1, 1.1, 0.12), std(0xa9abb0, { metalness: 0.5 }), posts, ([p], d) => (d.position.set(p.x, p.y + 0.22, p.z), (d.rotation.y = p.a)));
    inst(new THREE.BoxGeometry(0.03, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb040").multiplyScalar(1.7) }), posts.filter((p) => p[2] % 8 === 0), ([p, s], d) => (d.position.set(p.x - Math.cos(p.a) * s * 0.12, p.y + 0.86, p.z + Math.sin(p.a) * s * 0.12), (d.rotation.y = p.a)));
  }

  // Kurvenpfeile
  const chevTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = "#15131b";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ffd23a";
    g.lineWidth = 22;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(40 + k * 78, 18);
      g.lineTo(84 + k * 78, 64);
      g.lineTo(40 + k * 78, 110);
      g.stroke();
    }
  });
  const chev = [];
  for (let i = 0; i < track.count; i += 6) if (Math.abs(track.pts[i].k) > 0.018) chev.push([at(i, -Math.sign(track.pts[i].k) * (wallAt + 0.9)), Math.sign(track.pts[i].k)]);
  const chevMat = new THREE.MeshStandardMaterial({ map: chevTex, emissive: 0xffffff, emissiveMap: chevTex, emissiveIntensity: city ? 0.9 : 0.35, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    const g = new THREE.PlaneGeometry(2.6, 1.1);
    if (s > 0) g.attributes.uv.array.forEach((v, i, a) => i % 2 === 0 && (a[i] = 1 - v));
    inst(g, chevMat, chev.filter((c) => c[1] === s), ([p], d) => (d.position.set(p.x, p.y + 1.75, p.z), (d.rotation.y = p.a + Math.PI)));
  }
  inst(new THREE.BoxGeometry(0.08, 1.8, 0.08), std(0x3a3a40), chev, ([p], d) => d.position.set(p.x, p.y + 0.7, p.z));

  startGate();
  if (city) buildCity();
  else buildPass();

  function startGate() {
    const p = at(0, 0), grp = new THREE.Group();
    grp.position.set(p.x, p.y, p.z);
    grp.rotation.y = p.a;
    root.add(grp);
    const line = canvasTex(512, 64, (g, w, h) => {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) (g.fillStyle = (x + y) % 2 ? "#f4f2ec" : "#111"), g.fillRect((x * w) / 16, (y * h) / 2, w / 16, h / 2);
    });
    const l = new THREE.Mesh(new THREE.PlaneGeometry(track.width - 0.8, 1.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: line, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    l.position.y = 0.055;
    l.receiveShadow = true;
    grp.add(l);
    // Startplätze
    const boxes = [];
    for (let s = 0; s < 8; s++) boxes.push(s);
    const bt = canvasTex(128, 64, (g, w, h) => {
      g.strokeStyle = "#f4f2ec";
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(6, h);
      g.lineTo(6, 6);
      g.lineTo(w - 6, 6);
      g.lineTo(w - 6, h);
      g.stroke();
    });
    const bm = new THREE.MeshBasicMaterial({ map: bt, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    inst(new THREE.PlaneGeometry(2.3, 1.2).rotateX(-Math.PI / 2), bm, boxes, (s, d) => {
      const sp = P.spawn(track, s), n = P.nearest(track, sp.x, sp.z);
      d.position.set(sp.x + Math.sin(sp.heading) * 2.1, H.road(n.at) + 0.06, sp.z + Math.cos(sp.heading) * 2.1);
      d.rotation.y = sp.heading + Math.PI;
    });
    const x = wallAt + 0.9, h = 6.6;
    if (city) {
      const steel = std(0x2a2833, { metalness: 0.6, roughness: 0.45 });
      for (const s of [-1, 1]) grp.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.5), steel), { castShadow: true }).translateX(s * x).translateY(h / 2));
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(x * 2 + 0.5, 1.9, 0.5), steel).translateY(h));
      const t = canvasTex(2048, 220, (g, w, hh) => {
        g.fillStyle = "#0a0812";
        g.fillRect(0, 0, w, hh);
        g.textBaseline = "middle";
        g.textAlign = "center";
        g.fillStyle = "#ff3f6e";
        g.font = `900 italic 150px "Archivo Black","Arial Black",${FONT}`;
        g.fillText("GIG-DRIFT", w / 2, hh / 2 + 6);
        g.fillStyle = "#35d6ff";
        g.font = `900 120px ${FONT}`;
        g.fillText("湾岸線", 300, hh / 2);
        g.fillText("夜走り", w - 300, hh / 2);
      });
      for (const s of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(x * 2, 1.6), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) }));
        b.position.set(0, h, s * 0.27);
        if (s < 0) b.rotation.y = Math.PI;
        grp.add(b);
      }
    } else {
      // Torii über der Startlinie
      const red = std(0xb8301c, { roughness: 0.55 }), blk = std(0x1b1718);
      const bx = (w, hh, d, m, px, py, rz = 0) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m);
        b.position.set(px, py, 0);
        b.rotation.z = rz;
        b.castShadow = true;
        grp.add(b);
      };
      for (const s of [-1, 1]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 7.4, 20), red);
        c.position.set(s * x, 3.7, 0);
        c.castShadow = true;
        grp.add(c);
        const f = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.8, 20), blk);
        f.position.set(s * x, 0.4, 0);
        grp.add(f);
        bx(x + 1.6, 0.5, 0.9, red, s * (x / 2 + 0.75), 7.75, s * 0.045);
        bx(x + 2.0, 0.28, 1.2, blk, s * (x / 2 + 0.9), 8.14, s * 0.06);
      }
      bx(x * 2 + 1.6, 0.46, 0.4, red, 0, 6.2);
      bx(1.5, 1.35, 0.3, blk, 0, 6.98);
      const t = canvasTex(256, 256, (g, w, hh) => {
        g.fillStyle = "#1b1718";
        g.fillRect(0, 0, w, hh);
        g.fillStyle = "#f0c766";
        g.font = `900 180px ${FONT}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("峠", w / 2, hh / 2 + 8);
      });
      for (const s of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
        b.position.set(0, 6.98, s * 0.16);
        if (s < 0) b.rotation.y = Math.PI;
        grp.add(b);
      }
    }
  }

  function buildCity() {
    const ground = add(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), std(M.ground, { roughness: 0.7 }));
    ground.position.set(150, -0.06, 50);
    // Hafenbecken im Süden
    const water = add(new THREE.PlaneGeometry(2600, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1230, roughness: 0.14, metalness: 0.6 }));
    water.position.set(150, -0.02, -620);
    // Hochhäuser
    const blocks = [], signs = [];
    for (let gx = -230; gx <= 560; gx += 34)
      for (let gz = -150; gz <= 420; gz += 34) {
        const x = gx + (R() - 0.5) * 12, z = gz + (R() - 0.5) * 12, d = distRoad(x, z);
        if (d < W2 + V + 20 || R() < 0.12) continue;
        const near = d < 60, w = 14 + R() * 12, dp = 14 + R() * 12, h = near ? 10 + R() * 26 : 24 + Math.pow(R(), 2) * 95;
        if (d < W2 + V + 4 + Math.hypot(w, dp) / 2) continue;
        const a = Math.round(R() * 3) * (Math.PI / 2);
        blocks.push({ x, z, w, d: dp, h, a, near });
        if (near && R() < 0.85) {
          // Neonschild an die Seite zur Straße
          const n = P.nearest(track, x, z), t = track.pts[n.index], ang = Math.atan2(t.x - x, t.z - z), r = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
          const ext = (Math.abs(Math.sin(r - a)) > 0.5 ? w : dp) / 2 + 0.25, sh = 4 + R() * 5;
          signs.push({ x: x + Math.sin(r) * ext, z: z + Math.cos(r) * ext, y: Math.min(h - sh / 2 - 1, 4 + sh / 2 + R() * 6), r, h: sh, i: Math.floor(R() * 12), o: (R() - 0.5) * 8 });
        }
      }
    towers(blocks);
    // Ladenzeilen im Erdgeschoss
    const shop = canvasTex(1024, 128, (g, w, h) => {
      g.fillStyle = "#0c0a12";
      g.fillRect(0, 0, w, h);
      const tone = ["#ffd9a0", "#fff0d8", "#bfe6ff", "#ffb27a", "#ffc4dd"];
      for (let k = 0; k < 8; k++) {
        const x = k * 128, c = tone[Math.floor(R() * 5)], open = R() < 0.8;
        g.fillStyle = open ? c : "#1a1722";
        g.globalAlpha = open ? 0.8 : 1;
        g.fillRect(x + 6, 46, 116, 78);
        g.globalAlpha = 1;
        g.fillStyle = "rgba(16,10,14,.72)";
        if (open) for (let i = 0; i < 9; i++) g.fillRect(x + 10 + R() * 104, 74 + R() * 30, 5 + R() * 14, 50);
        for (const sx of [6, 44, 82, 119]) (g.fillStyle = "#0c0a12"), g.fillRect(x + sx, 46, 3, 78);
        const [t, bg, fg] = SIGNS[Math.floor(R() * 12)];
        g.fillStyle = bg;
        g.fillRect(x + 4, 8, 120, 34);
        g.fillStyle = fg;
        g.font = `900 25px ${FONT}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(t, x + 64, 26, 112);
      }
    });
    shop.wrapS = THREE.RepeatWrapping;
    const sm0 = new THREE.MeshBasicMaterial({ map: shop, color: new THREE.Color(1.15, 1.15, 1.15) }), dark = std(0x16141d);
    sm0.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>
        #ifdef USE_INSTANCING
          vMapUv.x = floor(uv.x * 2.0 + .5) * .5 * (floor((abs(normal.x) > .5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz)) / 4.5 + .5) / 8.0) + floor(instanceMatrix[3].x) * .125;
        #endif`);
    };
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [sm0, sm0, dark, dark, sm0, sm0], blocks.filter((b) => b.near), (b, d) => (d.position.set(b.x, -0.05, b.z), (d.rotation.y = b.a), d.scale.set(b.w + 0.5, 4.2, b.d + 0.5)));
    // Schilder: ein Atlas, je Motiv eine Instanz-Gruppe
    const atlas = signAtlas(), sm = new THREE.MeshBasicMaterial({ map: atlas, color: new THREE.Color(1.45, 1.45, 1.45) }), back = std(0x111018);
    for (let k = 0; k < 12; k++) {
      const g = new THREE.PlaneGeometry(1, 1), u = g.attributes.uv;
      for (let v = 0; v < 4; v++) u.setXY(v, ((k % 4) + u.getX(v)) / 4, 1 - (Math.floor(k / 4) + 1 - u.getY(v)) / 3);
      const l = signs.filter((s) => s.i === k);
      inst(g, sm, l, (s, d) => (d.position.set(s.x + Math.cos(s.r) * s.o + Math.sin(s.r) * 0.3, s.y, s.z - Math.sin(s.r) * s.o + Math.cos(s.r) * 0.3), (d.rotation.y = s.r), d.scale.set(s.h * 0.5, s.h, 1)));
      inst(new THREE.BoxGeometry(1, 1, 1), back, l, (s, d) => (d.position.set(s.x + Math.cos(s.r) * s.o, s.y, s.z - Math.sin(s.r) * s.o), (d.rotation.y = s.r), d.scale.set(s.h * 0.52, s.h * 1.02, 0.5)));
    }
    // Laternen mit Lichtfleck auf der Straße
    const lamps = [];
    for (let i = 4; i < track.count; i += 13) {
      const s = (i / 13) & 1 ? 1 : -1;
      lamps.push([at(i, s * (wallAt + 0.9)), s, at(i, s * (wallAt - 3.4))]);
    }
    inst(new THREE.CylinderGeometry(0.08, 0.13, 8, 8).translate(0, 4, 0), std(0x2c2a35, { metalness: 0.6 }), lamps, ([p], d) => d.position.set(p.x, 0, p.z));
    inst(new THREE.BoxGeometry(4.4, 0.1, 0.14), std(0x2c2a35, { metalness: 0.6 }), lamps, ([p, s, e], d) => (d.position.set((p.x + e.x) / 2, 8, (p.z + e.z) / 2), (d.rotation.y = p.a)));
    inst(new THREE.BoxGeometry(1.1, 0.1, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd7a0").multiplyScalar(3.2) }), lamps, ([, , e], d) => (d.position.set(e.x, 7.93, e.z), (d.rotation.y = e.a)));
    const pool = canvasTex(128, 128, (g, w, h) => {
      const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      r.addColorStop(0, "rgba(255,205,140,.42)");
      r.addColorStop(0.5, "rgba(255,190,120,.14)");
      r.addColorStop(1, "rgba(255,180,110,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, w, h);
    });
    const pm = inst(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }), lamps, ([, , e], d) => d.position.set(e.x, 0.07, e.z));
    pm.receiveShadow = false;
    // Container am Wasser und Kräne
    const boxes = [];
    for (let k = 0; k < 90; k++) {
      const x = -60 + R() * 460, z = -150 - R() * 22;
      if (distRoad(x, z) < 24) continue;
      const n = 1 + Math.floor(R() * 3);
      for (let y = 0; y < n; y++) boxes.push([x, y, z, R()]);
    }
    containers(boxes.map((b) => [...b, Math.PI / 2]));
    for (let k = 0; k < 5; k++) crane(-40 + k * 100, -196, k);
    bridge(165);
  }

  /* Bausteine für Stadt und Hafenplatz */
  function towers(all) {
    const LOOKS = [[3, 0.75], [8, 0.35], [15, 0.6]], tex = LOOKS.map((l) => facade(...l)), roofs = all.filter((b, i) => i % 4 === 0).map((b) => [b.x, b.h, b.z]);
    tex.forEach((_, i) => {
      const list = all.filter((b, k) => k % 3 === i);
      const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wall = new THREE.MeshStandardMaterial({ map: tex[i], emissiveMap: tex[i], emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.6, userData: { wall: () => facade(...LOOKS[i], true) } }), top = std(0x16141d);
      // Fenster bleiben trotz Skalierung gleich groß
      wall.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>
          #ifdef USE_INSTANCING
            vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vec2 k = vec2((abs(normal.x) > 0.5 ? sc.z : sc.x) / 26.0, sc.y / 52.0);
            vMapUv = uv * k + vec2(instanceMatrix[3].x * 0.37, 0.0);
            vEmissiveMapUv = vMapUv;
          #endif`);
      };
      tex[i].wrapS = tex[i].wrapT = THREE.RepeatWrapping;
      inst(g, [wall, wall, top, top, wall, wall], list, (b, d) => (d.position.set(b.x, -0.1, b.z), (d.rotation.y = b.a), d.scale.set(b.w, b.h, b.d)));
    });
    inst(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff2a3a").multiplyScalar(3) }), roofs, ([x, y, z], d) => d.position.set(x, y + 1, z));
  }
  // Liste aus [x, Lage, z, Zufall, Drehung]
  function containers(list) {
    const ct = canvasTex(128, 64, (g, w, h) => {
      for (let x = 0; x < w; x += 8) (g.fillStyle = "#fff"), g.fillRect(x, 0, 5, h), (g.fillStyle = "#b5b5b5"), g.fillRect(x + 5, 0, 3, h);
    });
    const pal = ["#b23a3a", "#2f6f9f", "#2f8a6a", "#c98a2a", "#6a5a9a", "#8a8d92"].map((c) => new THREE.Color(c));
    inst(new THREE.BoxGeometry(2.44, 2.6, 12.2), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.7 }), list, ([x, y, z, , a], d) => (d.position.set(x, 1.3 + y * 2.6, z), (d.rotation.y = a)), { cast: q > 0, color: (b) => pal[Math.floor(b[3] * 6)] });
  }
  function crane(x0, z0, k) {
    const g = new THREE.Group(), m = std(k % 2 ? 0xc43a34 : 0xd9dbe0);
    const b = (w, h, d, x, y, z) => g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m).translateX(x).translateY(y).translateZ(z));
    for (const lx of [-7, 7]) for (const lz of [-6, 6]) b(1, 34, 1, lx, 17, lz);
    b(16, 2.4, 14, 0, 34, 0);
    b(2, 2, 74, 0, 37, -16);
    b(1, 18, 1, 0, 46, 0);
    g.position.set(x0, 0, z0);
    root.add(g);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff2a3a").multiplyScalar(3) }));
    l.position.set(x0, 56, z0);
    root.add(l);
  }
  function bridge(mid) {
    // Hängebrücke mit Lichterkette in der Ferne
    const bridge = [], cable = std(0x3a3750);
    for (let k = 0; k <= 120; k++) {
      const u = k / 120, x = mid - 625 + u * 1250, s = Math.abs(((u * 3) % 1) - 0.5) * 2;
      bridge.push([x, 26, -430], [x, 30 + s * s * 62, -430]);
    }
    inst(new THREE.SphereGeometry(1.1, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color("#bfe2ff").multiplyScalar(2), fog: false }), bridge, ([x, y, z], d) => d.position.set(x, y, z));
    for (const u of [0, 1, 2, 3]) add(new THREE.BoxGeometry(8, 100, 8), cable).position.set(mid - 625 + (u / 3) * 1250, 45, -430);
    add(new THREE.BoxGeometry(1260, 3, 14), cable).position.set(mid, 24, -430);
  }

  function buildPass() {
    // Gelände
    const size = 620, seg = q > 0 ? 150 : 90, g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    g.translate(55, 0, 85);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), grass = ["#4d6136", "#5d6e3c", "#3e5331"].map((v) => new THREE.Color(v)), rock = new THREE.Color("#6a6058");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = H.at(x, z), d = distRoad(x, z);
      pos.setY(i, y - (d < W2 + V + 5 ? 0.35 : 0));
      const sl = Math.abs(H.at(x + 2, z) - y) + Math.abs(H.at(x, z + 2) - y);
      c.copy(grass[(i * 7) % 3]).lerp(rock, clamp((sl - 1.5) / 1.6, 0, 0.85));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    add(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    // Böschung schließt die Straße ans Gelände an
    const bank = new THREE.MeshStandardMaterial({ color: 0x55603a, roughness: 1, side: THREE.DoubleSide });
    for (const s of [1, -1]) {
      const a = W2 + V + 0.4, rows = [[s * a, 0.01, 0], [s * (a + 2.5), -0.25, 0.5], [s * (a + 7), -2.2, 1]];
      add(ribbon(track, H, s > 0 ? rows : rows.reverse()), bank);
    }
    // Kirschbäume nah an der Straße, Zedern am Hang
    const sakura = [], cedar = [], lantern = [];
    for (let i = 0; i < track.count; i += 4) for (const s of [1, -1]) {
      if (R() < 0.62) {
        const p = at(i, s * (W2 + V + 3 + R() * 5));
        if (distRoad(p.x, p.z) > W2 + V + 2.2) sakura.push([p.x, Math.min(H.at(p.x, p.z), p.y) - 0.3, p.z, 0.85 + R() * 0.6, R() * TAU]);
      }
    }
    for (let k = 0; k < (q > 0 ? 1500 : 600); k++) {
      const x = 55 + (R() - 0.5) * 580, z = 85 + (R() - 0.5) * 580;
      if (distRoad(x, z) > W2 + V + 13) cedar.push([x, H.at(x, z) - 0.4, z, 0.75 + R() * 0.9, R() * TAU]);
    }
    const bark = std(0x3c2a26, { roughness: 1 }), put = ([x, y, z, s, r], d) => (d.position.set(x, y, z), (d.rotation.y = r), d.scale.setScalar(s));
    const trunk = mergeGeometries([new THREE.CylinderGeometry(0.1, 0.2, 2.6, 7).translate(0, 1.3, 0), new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5).rotateZ(0.7).translate(-0.55, 2.9, 0), new THREE.CylinderGeometry(0.05, 0.1, 1.9, 5).rotateZ(-0.6).rotateY(1).translate(0.4, 3, 0.2)]);
    inst(trunk, bark, sakura, put, { cast: q > 1 });
    const blossom = canvasTex(256, 256, (g2, w, h) => {
      for (let i = 0; i < 520; i++) {
        const a = R() * TAU, r = Math.sqrt(R()) * w * 0.47;
        g2.fillStyle = ["#f7b9cf", "#fbd3e0", "#ee9dbb", "#fff0f4", "#e58cae"][Math.floor(R() * 5)];
        g2.beginPath();
        g2.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 3 + R() * 6, 0, TAU);
        g2.fill();
      }
    });
    const cards = [];
    for (let k = 0; k < 11; k++) {
      const p = new THREE.PlaneGeometry(2.5, 2.1).rotateX((R() - 0.5) * 1.6).rotateY(R() * TAU).translate((R() - 0.5) * 2.6, 3.4 + (R() - 0.35) * 1.7, (R() - 0.5) * 2.6), nn = p.attributes.normal, pp = p.attributes.position;
      for (let v = 0; v < nn.count; v++) {
        const n = new THREE.Vector3(pp.getX(v), pp.getY(v) - 2.6, pp.getZ(v)).normalize();
        nn.setXYZ(v, n.x, n.y, n.z);
      }
      cards.push(p);
    }
    inst(mergeGeometries(cards), new THREE.MeshStandardMaterial({ map: blossom, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, emissive: 0xff9dbd, emissiveIntensity: 0.10 }), sakura, put, { cast: q > 1 });
    const fir = mergeGeometries([0, 1, 2, 3].map((k) => new THREE.ConeGeometry(1.75 - k * 0.36, 3.1, 7).translate(0, 3 + k * 1.75, 0)).concat(new THREE.CylinderGeometry(0.16, 0.26, 2.4, 6).translate(0, 1, 0)));
    const greens = ["#26402f", "#2f4a33", "#365138", "#20372b"].map((v) => new THREE.Color(v));
    inst(fir, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), cedar, put, { cast: false, color: (_, i) => greens[i % 4] });
    // Steinlaternen
    for (let i = 10; i < track.count; i += 26) lantern.push([at(i, ((i / 26) & 1 ? 1 : -1) * (W2 + V + 1.1))]);
    const stone = std(0x8d8a86, { roughness: 0.95 });
    inst(mergeGeometries([new THREE.CylinderGeometry(0.28, 0.34, 0.25, 6).translate(0, 0.12, 0), new THREE.CylinderGeometry(0.12, 0.14, 0.8, 6).translate(0, 0.62, 0), new THREE.CylinderGeometry(0.3, 0.2, 0.14, 6).translate(0, 1.08, 0), new THREE.ConeGeometry(0.46, 0.34, 6).translate(0, 1.64, 0)]), stone, lantern, ([p], d) => d.position.set(p.x, p.y, p.z));
    inst(new THREE.CylinderGeometry(0.17, 0.17, 0.32, 6).translate(0, 1.31, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb35a").multiplyScalar(2.4) }), lantern, ([p], d) => d.position.set(p.x, p.y, p.z));
    // Bergketten und der große Vulkan
    const peak = (x, z, r, h, snow) => {
      const gg = new THREE.ConeGeometry(r, h, 64, 14, true), a = gg.attributes.position, cc = new Float32Array(a.count * 3), base = new THREE.Color("#5b5680"), sn = new THREE.Color("#f5e9ee");
      for (let i = 0; i < a.count; i++) {
        const t = a.getY(i) / h + 0.5, an = Math.atan2(a.getZ(i), a.getX(i)), f = 1 + (Math.pow(1 - t, 2) - (1 - t)) * 0.55 + Math.sin(an * 9) * 0.02 * (1 - t);
        a.setX(i, a.getX(i) * f);
        a.setZ(i, a.getZ(i) * f);
        if (t > 0.95) a.setY(i, h * 0.45);
        c.copy(base).lerp(sn, snow ? clamp((t - 0.62 + Math.sin(an * 11) * 0.06) * 9, 0, 1) : 0);
        cc.set([c.r, c.g, c.b], i * 3);
      }
      gg.setAttribute("color", new THREE.BufferAttribute(cc, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      m.position.set(x, h / 2 - 40, z);
      m.material.userData.far = true;
      root.add(m);
    };
    peak(-300, 1180, 760, 480, true);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + 0.3;
      peak(55 + Math.cos(a) * 820, 85 + Math.sin(a) * 820, 260 + R() * 160, 120 + R() * 90, false);
    }
    // Fallende Blütenblätter um die Kamera
    if (q > 0) {
      const n = 420, B = 46, pg = new THREE.BufferGeometry(), pp = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) pp[i] = R() * B;
      pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
      const petal = canvasTex(32, 32, (g2, w) => ((g2.fillStyle = "#ffc4d8"), g2.beginPath(), g2.ellipse(w / 2, w / 2, 13, 7, 0.6, 0, TAU), g2.fill()));
      const mat = new THREE.PointsMaterial({ map: petal, size: 0.16, transparent: true, alphaTest: 0.3, depthWrite: false });
      mat.onBeforeCompile = (s) => {
        s.uniforms.uT = mat.userData.t;
        s.uniforms.uC = mat.userData.c;
        s.vertexShader = "uniform float uT;uniform vec3 uC;\n" + s.vertexShader.replace("#include <begin_vertex>", `vec3 q0=position+vec3(uT*1.3+sin(uT+position.y)*.8,-uT*1.1,uT*.6+cos(uT*.8+position.x)*.8);
          vec3 transformed=uC+mod(q0-uC,${B.toFixed(1)})-${(B / 2).toFixed(1)};`);
      };
      mat.userData = { t: { value: 0 }, c: { value: new THREE.Vector3() } };
      const pts = new THREE.Points(pg, mat);
      pts.frustumCulled = false;
      root.add(pts);
      anim.push((t, cam) => ((mat.userData.t.value = t), mat.userData.c.value.copy(cam.position)));
    }
  }

  return finish(road);

  function finish(road, cones) {
    if (potato) {
      const gone = [];
      root.traverse((o) => (o.isPointLight || o.isSpotLight || o.isPoints) && gone.push(o));
      for (const o of gone) (o.removeFromParent(), o.dispose?.());
      cheapen(root);
      hemi.intensity = M.hemi[2] * POTATO_SKY;
      scene.fog.density = Math.max(M.density, 0.0052);
    }
    let G = null;
    /* Alles, was nachts leuchtet, samt Grundwert. Einmal sammeln, danach nur noch umrechnen. */
    const gather = () => {
      const seen = new Set(), out = { glow: [], pool: [], bulb: [], far: [], lamp: [] };
      root.traverse((o) => {
        if (o.isPointLight || (o.isSpotLight && !o.userData.slot)) if (!o.userData.slot) out.lamp.push([o, o.intensity]);
        for (const m of [o.material].flat()) {
          if (!m || m === sky.material || seen.has(m)) continue;
          seen.add(m);
          if (m.userData.far) out.far.push([m, m.color.clone()]);
          else if (m.isMeshBasicMaterial && m.blending === THREE.AdditiveBlending) out.pool.push([m, m.opacity]);
          else if (m.isMeshBasicMaterial && (m.vertexColors || !m.transparent)) out.glow.push([m, m.color.clone(), m.map || m.vertexColors ? 0.62 : Math.min(1, 0.42 / Math.max(m.color.r, m.color.g, m.color.b))]);
          else if (m.emissiveMap) out.bulb.push([m, m.emissiveIntensity, m.userData.wall && m.map]);
        }
      });
      return out;
    };
    const glass = [], wet = (L) => (track.lot?.city || city ? 0.75 * (L.night || 0) + (L.lit ? 0.25 : 0) : 0);
    scene.userData.wet = wet(M);
    // Nass wird nur Asphalt: die Karte kennzeichnet ihn, auf den übrigen Strecken ist es die Fahrbahn
    scene.userData.wetMeshes = [];
    root.traverse((o) => o.isMesh && o.userData.wetSurface === true && scene.userData.wetMeshes.push(o));
    if (!scene.userData.wetMeshes.length && !track.lot?.city && road?.isMesh) scene.userData.wetMeshes.push(road);
    /* Uhrzeit umstellen, auch mitten in der Fahrt. -1 = wie die Strecke gedacht ist */
    const setTime = (hour) => {
      G ??= gather();
      const L = lookAt(mood, hour), on = L.lit;
      Object.assign(M, L);
      sky.material.map.dispose();
      sky.material.map = skyTexture(L);
      if (clouds) tintClouds(clouds, L);
      scene.userData.wet = wet(L);
      for (const g of glass) g.uDay.value = on ? 0 : 1;
      scene.fog.color.set(L.fog);
      scene.fog.density = potato ? Math.max(L.density, 0.0052) : L.density;
      hemi.color.set(L.hemi[0]);
      hemi.groundColor.set(L.hemi[1]);
      hemi.intensity = L.hemi[2] * (potato ? POTATO_SKY : 1);
      sun.color.set(L.sun);
      sun.intensity = L.sunI;
      sunDir.set(...L.dir).normalize();
      if (q > 0) sun.shadow.intensity = L.night > 0.5 ? 0.75 : 0.9;
      for (const [m, c, day] of G.glow) m.color.copy(c).multiplyScalar(on ? 1 : day);
      for (const [m, o] of G.pool) m.opacity = o * on;
      for (const [m, e, wall] of G.bulb) {
        m.emissiveIntensity = e * (on ? 1 : 0.04);
        // Hochhäuser sind für die Nacht gemalt, am Tag tragen sie hellen Putz
        if (wall) m.map = on ? wall : (m.userData.day ??= m.userData.wall());
      }
      // Ferne Berge: nachts nicht nur dunkler, sondern auch kühler
      const dark = L.plain ? 0 : L.night || 0;
      const noon = L.plain ? 0 : clamp((L.amb - 1) * 4, 0, 1); // mittags steht er blaugrau im Dunst
      for (const [m, c] of G.far) if (m.color) (m.color.copy(c).multiplyScalar(L.amb), (m.color.r *= 1 - dark * 0.45 - noon * 0.36), (m.color.g *= 1 - dark * 0.2), (m.color.b *= 1 + dark * 0.35 + noon * 0.22));
      // In der Stadt machen nachts die Laternen das Licht, nicht der Himmel
      if (track.lot?.city && !potato) hemi.intensity *= 1 - dark * 0.3;
      for (const [l, i] of G.lamp) l.intensity = i * on;
      if (M.sea) M.sea.value = L.amb;
      return L;
    };
    // Wände mit eigenem Leuchtbild haben Fenster
    if (q > 0 && !potato) root.traverse((o) => {
      const m = o.material;
      if (m?.isMeshStandardMaterial && m.emissiveMap && m.emissiveMap !== m.map && !m.userData.glass) glass.push((m.userData.glass = addGlass(m)));
    });
    if (hour >= 0) setTime(hour);
    return {
      root, H, cones, mood: M, follow, road, setTime,
      update: (t, cam) => anim.forEach((f) => f(t, cam)),
      dispose() {
        scene.remove(root);
        scene.fog = null;
        root.traverse((o) => {
          o.geometry?.dispose();
          for (const m of [o.material].flat()) {
            if (!m) continue;
            m.userData.day?.dispose?.();
            for (const k of ["map", "emissiveMap", "roughnessMap", "bumpMap"]) m[k]?.dispose();
            m.dispose();
          }
          o.dispose?.();
        });
        sun.shadow.map?.dispose();
      },
    };
  }
}
export { mix, clamp };
