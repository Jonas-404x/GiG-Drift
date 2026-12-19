/* Karte von oben, Minimap und Routen. Das Bild wird beim Laden aus den Streckendaten gezeichnet (Straßen, Häuser, Bäume,
   Küste, Höhen). Ändert sich die Strecke, stimmt die Karte deshalb von selbst; es gibt kein Foto, das man neu machen müsste.
   Norden (+z) ist oben, +x liegt links, genau wie beim Blick nach vorn bei heading 0. */
import { icon } from "./icons.js";

const C = {
  sea: "#17262d", shallow: "#203841", sand: "#6d5c47", land: "#39312a", park: "#3d4a33", tree: "#56683f", treeTop: "#6f8350",
  walk: "#574b41", casing: "#1d1512", drive: "#8d7d6d", lot: "#6a5c50", line: "#8f7f6e",
  roof: { house: "#8a5f4c", office: "#7d8487", block: "#857466", izakaya: "#a0573d", shed: "#6f6a64", store: "#a08a70", tuning: "#b3573c", fuel: "#b3573c", meet: "#a08a70", dock: "#7a7068", view: "#8a5f4c", market: "#a08a70" },
};
const ROAD = { main: "#f3e3cb", ave: "#f3e3cb", bay: "#f7cf8e", round: "#f3e3cb", pass: "#e3b98c", port: "#cbb9a4", local: "#cdbca7", alley: "#a79785" };
const KIND = { tuning: ["#e8452a", "W"], fuel: ["#d9822b", "T"], meet: ["#3f7fb5", "P"], market: ["#3f7fb5", "P"], dock: ["#4f7a86", "D"], view: ["#5d8a4d", "A"], store: ["#b0673c", "S"] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const far = (m) => (m < 950 ? Math.round(m / 10) * 10 + " m" : (m / 1000).toFixed(1).replace(".", ",") + " km");

/* ---------- Bild ---------- */
const charts = new Map();
/* Liefert { canvas, k (Pixel je Meter), to(x, z), back(px, py), track }; einmal je Strecke und Auflösung */
export function chart(track, fine = true) {
  const city = track.lot?.city, key = track.id + fine;
  if (charts.has(key)) return charts.get(key);
  charts.clear();
  const pts = city ? city.shore.map(([x, z]) => ({ x, z })) : track.lot ? [{ x: -track.lot.w, z: -track.lot.l }, { x: track.lot.w, z: track.lot.l }] : track.pts;
  const pad = city ? 90 : track.lot ? 14 : 60, x0 = Math.min(...pts.map((p) => p.x)) - pad, x1 = Math.max(...pts.map((p) => p.x)) + pad, z0 = Math.min(...pts.map((p) => p.z)) - pad, z1 = Math.max(...pts.map((p) => p.z)) + pad;
  const k = Math.min(track.lot && !city ? 8 : 4, (fine ? 3600 : 1700) / Math.max(x1 - x0, z1 - z0)), c = document.createElement("canvas");
  c.width = Math.ceil((x1 - x0) * k);
  c.height = Math.ceil((z1 - z0) * k);
  const g = c.getContext("2d"), to = (x, z) => [(x1 - x) * k, (z1 - z) * k];
  const out = { canvas: c, k, to, back: (px, py) => [x1 - px / k, z1 - py / k], track, box: [x0, z0, x1, z1] };
  g.lineJoin = g.lineCap = "round";
  const line = (l, close) => {
    g.beginPath();
    l.forEach(([x, z], i) => g[i ? "lineTo" : "moveTo"](...to(x, z)));
    if (close) g.closePath();
  };
  const stroke = (w, col) => ((g.lineWidth = w * k), (g.strokeStyle = col), g.stroke());
  if (city) drawCity(g, city, { to, k, line, stroke, box: out.box, W: c.width, H: c.height });
  else if (track.lot) drawYard(g, track.lot, { to, k, line, stroke, W: c.width, H: c.height });
  else {
    const l = track.pts.map((p) => [p.x, p.z]), town = track.def.mood === "city";
    g.fillStyle = town ? "#2c2725" : C.park;
    g.fillRect(0, 0, c.width, c.height);
    if (!town) trees(g, to, k, l, track.width, c);
    line(l, true);
    stroke(track.width + track.verge * 2 + 5, C.casing);
    stroke(track.width + track.verge * 2, C.walk);
    stroke(track.width, ROAD.main);
    g.setLineDash([4 * k, 5 * k]);
    stroke(0.35, "#a5937f");
    g.setLineDash([]);
  }
  charts.set(key, out);
  return out;
}
function trees(g, to, k, road, width, c) {
  // Wald neben der Passstraße, mit Abstand zur Fahrbahn
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647, px = road.map((p) => to(...p));
  for (let i = 0; i < 2600; i++) {
    const x = r() * c.width, y = r() * c.height, q = (1.6 + r() * 1.8) * k;
    if (px.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 < ((width + 8) * k) ** 2)) continue;
    g.fillStyle = r() > 0.5 ? C.tree : "#4b5b3a";
    g.beginPath();
    g.arc(x, y, q, 0, 7);
    g.fill();
  }
}
function drawYard(g, lot, { to, k, line, stroke, W, H }) {
  g.fillStyle = "#2c2725";
  g.fillRect(0, 0, W, H);
  line([[-lot.w, -lot.l], [lot.w, -lot.l], [lot.w, lot.l], [-lot.w, lot.l]], true);
  g.fillStyle = "#c9b8a3";
  g.fill();
  stroke(1, C.casing);
  for (const [x, z, a, b] of lot.islands) {
    line([[x - a, z - b], [x + a, z - b], [x + a, z + b], [x - a, z + b]], true);
    g.fillStyle = "#85705f";
    g.fill();
    stroke(0.5, C.casing);
  }
  for (const [x, z, r] of lot.rounds || []) {
    g.beginPath();
    g.arc(...to(x, z), Math.max(r, 1.2) * k, 0, 7);
    g.fillStyle = r > 2 ? C.tree : "#85705f";
    g.fill();
    stroke(0.5, C.casing);
  }
}
function drawCity(g, city, { to, k, line, stroke, box: [x0, z0, x1, z1], W, H }) {
  g.fillStyle = C.sea;
  g.fillRect(0, 0, W, H);
  line(city.shore, true);
  stroke(46, C.shallow);
  stroke(13, C.sand);
  g.fillStyle = C.land;
  g.fill();
  // Berge: Licht von Nordwest auf dem Höhenfeld, klein gerechnet und weich hochgezogen
  const n = 190, m = Math.round((n * H) / W), hc = document.createElement("canvas"), dx = (x1 - x0) / n, dz = (z1 - z0) / m;
  hc.width = n;
  hc.height = m;
  const hg = hc.getContext("2d"), im = hg.createImageData(n, m);
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const x = x1 - (i + 0.5) * dx, z = z1 - (j + 0.5) * dz, e = city.elevation(x, z), sx = (city.elevation(x + 8, z) - city.elevation(x - 8, z)) / 16, sz = (city.elevation(x, z + 8) - city.elevation(x, z - 8)) / 16, at = (j * n + i) * 4;
      const lit = clamp((-sx - sz) * 2.2, -1, 1), wood = clamp((e - 16) / 22, 0, 1);
      im.data.set(lit > 0 ? [235, 215, 180] : [12, 8, 8], at);
      im.data[at + 3] = Math.abs(lit) * 95;
      if (wood && Math.abs(lit) < 0.2) im.data.set([78, 96, 58, wood * 90], at);
    }
  hg.putImageData(im, 0, 0);
  g.save();
  g.clip();
  g.imageSmoothingQuality = "high";
  g.drawImage(hc, 0, 0, W, H);
  g.restore();
  // Parks
  for (const p of city.plots) {
    if (p.kind !== "garden") continue;
    g.beginPath();
    g.arc(...to(p.x, p.z), (p.r || p.w) * k, 0, 7);
    g.fillStyle = C.park;
    g.fill();
  }
  const order = ["alley", "local", "port", "pass", "ave", "main", "bay"], streets = [...city.streets].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  // Gehwege und Ränder zuerst, dann die Parkplätze, zuletzt die Fahrbahnen
  for (const s of streets) line(s.points), stroke(s.width + s.walk * 2 + 2.4, C.casing);
  for (const s of streets) line(s.points), stroke(s.width + s.walk * 2, C.walk);
  for (const p of city.lots) {
    line([[p.x - p.w, p.z - p.d], [p.x + p.w, p.z - p.d], [p.x + p.w, p.z + p.d], [p.x - p.w, p.z + p.d]], true);
    stroke(2, C.casing);
    g.fillStyle = C.lot;
    g.fill();
    // Stellplätze am Rand
    g.beginPath();
    for (const side of [-1, 1])
      for (let x = -p.w + 6; x <= p.w - 6; x += 3) g.moveTo(...to(p.x + x, p.z + side * (p.d - 1.5))), g.lineTo(...to(p.x + x, p.z + side * (p.d - 6.5)));
    stroke(0.28, "#a8988a");
  }
  for (const d of city.drives) line(d.points), stroke(d.width + 1.4, C.casing), stroke(d.width, C.drive);
  for (const s of streets) line(s.points), stroke(s.width, ROAD[s.type] || ROAD.local);
  for (const id in city.round) {
    // Kreisverkehr: Mittelinsel
    const c = city.nodes[id], [R] = [city.round[id]].flat();
    g.beginPath();
    g.arc(...to(c[0], c[1]), Math.max(4, (Array.isArray(city.round[id]) ? city.round[id][1] : R * 0.55) - 7) * k, 0, 7);
    g.fillStyle = C.park;
    g.fill();
    stroke(0.8, C.casing);
  }
  g.lineCap = "butt";
  for (const s of streets)
    if (["main", "ave", "bay"].includes(s.type)) {
      line(s.points);
      g.setLineDash(s.type === "main" ? [5 * k, 5 * k] : []);
      stroke(0.5, "#b79f80");
    }
  g.setLineDash([]);
  g.lineCap = "round";
  // Häuser mit Schatten, je höher desto länger
  const shape = (p, o) => line([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ((u *= p.w), (v *= p.d), [p.x + p.tx * u - p.tz * v - o, p.z + p.tz * u + p.tx * v - o])), true);
  const houses = city.plots.filter((p) => !p.r && p.kind !== "pump");
  g.fillStyle = "rgba(10,6,5,.42)";
  for (const p of houses) shape(p, 1.2 + Math.min(9, (p.floors || 1) * 0.85)), g.fill();
  for (const p of houses) {
    shape(p, 0);
    g.fillStyle = C.roof[p.kind] || C.roof.block;
    g.fill();
    stroke(0.5, "rgba(20,12,10,.65)");
    // First oder Dachaufbau
    const u = p.kind === "house" || p.kind === "izakaya" ? [p.w * 0.94, 0.14] : [p.w * 0.45, p.d * 0.4];
    shape({ ...p, w: u[0], d: u[1] }, 0);
    g.fillStyle = "rgba(255,232,205,.17)";
    g.fill();
  }
  for (const [r, col, o] of [[2.6, "rgba(10,6,5,.35)", 0.9], [2.3, C.tree, 0], [1.2, C.treeTop, -0.5]]) {
    g.fillStyle = col;
    g.beginPath();
    for (const p of city.props) {
      if (p.kind !== "tree") continue;
      const [x, y] = to(p.x - o, p.z - o);
      g.moveTo(x + r * k, y);
      g.arc(x, y, r * k, 0, 7);
    }
    g.fill();
  }
}

/* ---------- Routen ---------- */
const nets = new Map();
/* Alle Straßenpunkte als Netz; gleichnamige Enden fallen zusammen, Einfahrten hängen am nächsten Straßenpunkt */
function roadNet(track) {
  if (nets.has(track.id)) return nets.get(track.id);
  const N = [], link = (a, b) => {
    const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z);
    N[a].to.push([b, d]);
    N[b].to.push([a, d]);
  }, add = (x, z) => N.push({ x, z, to: [] }) - 1, city = track.lot?.city, ends = {};
  if (city) {
    for (const s of city.streets) {
      const ids = s.points.map(([x, z], i) => {
        const name = i ? (i === s.points.length - 1 ? s.b : "") : s.a;
        return name ? (ends[name] ??= add(...city.nodes[name])) : add(x, z);
      });
      for (let i = 1; i < ids.length; i++) if (ids[i] !== ids[i - 1]) link(ids[i - 1], ids[i]);
    }
    for (const d of city.drives) {
      const from = close(N, ...d.points[0]), ids = d.points.map(([x, z]) => add(x, z));
      link(from, ids[0]);
      for (let i = 1; i < ids.length; i++) link(ids[i - 1], ids[i]);
    }
  } else if (!track.lot) {
    track.pts.forEach((p) => add(p.x, p.z));
    N.forEach((_, i) => link(i, (i + 1) % N.length));
  }
  nets.set(track.id, N);
  return N;
}
function close(N, x, z) {
  let best = 1e12, at = 0;
  N.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) (best = d), (at = i);
  });
  return at;
}
/* Kürzester Weg als Punkte [{x, z}]; auf dem offenen Hafenplatz einfach geradeaus */
export function findRoute(track, from, goal) {
  const N = roadNet(track), a = { x: from.x, z: from.z }, b = { x: goal.x, z: goal.z };
  if (!N.length) return [a, b];
  const s = close(N, a.x, a.z), e = close(N, b.x, b.z), cost = new Float64Array(N.length).fill(Infinity), prev = new Int32Array(N.length).fill(-1), heap = [[0, s]];
  cost[s] = 0;
  const push = (v) => {
    let i = heap.push(v) - 1;
    while (i && heap[(i - 1) >> 1][0] > v[0]) (heap[i] = heap[(i - 1) >> 1]), (i = (i - 1) >> 1);
    heap[i] = v;
  }, pop = () => {
    const top = heap[0], v = heap.pop();
    if (!heap.length) return top;
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (heap[c][0] >= v[0]) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = v;
    return top;
  };
  while (heap.length) {
    const [d, i] = pop();
    if (i === e) break;
    if (d > cost[i]) continue;
    for (const [j, l] of N[i].to) if (d + l < cost[j]) (cost[j] = d + l), (prev[j] = i), push([d + l, j]);
  }
  if (s !== e && prev[e] < 0) return [a, b];
  const l = [];
  for (let i = e; i >= 0; i = prev[i]) l.push({ x: N[i].x, z: N[i].z });
  return [a, ...l.reverse(), b];
}
/* Ziel für alle Ansichten, Weg je Fahrer. follow() kürzt den gefahrenen Teil und sucht neu, wenn man abbiegt */
export class Guide {
  constructor(track) {
    this.track = track;
    this.goal = null;
    this.ways = new Map();
  }
  set(goal) {
    this.goal = goal;
    this.ways.clear();
  }
  follow(id, s) {
    if (!this.goal) return null;
    let w = this.ways.get(id);
    if (!w) this.ways.set(id, (w = { pts: findRoute(this.track, s, this.goal), at: 0, t: 0, left: 0 }));
    let best = 1e9, at = w.at, spot = null;
    for (let i = w.at; i < Math.min(w.pts.length - 1, w.at + 60); i++) {
      const a = w.pts[i], b = w.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((s.x - a.x) * dx + (s.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(s.x - x, s.z - z);
      if (d < best - 0.01) (best = d), (at = i), (spot = { x, z });
    }
    if (best > 24 && performance.now() > w.t) {
      this.ways.set(id, (w = { pts: findRoute(this.track, s, this.goal), at: 0, t: performance.now() + 1200, left: 0 }));
      spot = w.pts[0];
    } else w.at = at;
    w.ahead = [spot || w.pts[w.at], ...w.pts.slice(w.at + 1)];
    w.left = w.ahead.reduce((d, p, i) => (i ? d + Math.hypot(p.x - w.ahead[i - 1].x, p.z - w.ahead[i - 1].z) : 0), 0);
    return w;
  }
}

/* ---------- Zeichnen ---------- */
const arrow = (g, r, col) => {
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.74, r * 0.82);
  g.lineTo(0, r * 0.42);
  g.lineTo(-r * 0.74, r * 0.82);
  g.closePath();
  g.lineJoin = "round";
  g.lineWidth = r * 0.46;
  g.strokeStyle = "#140c0a";
  g.stroke();
  g.fillStyle = col;
  g.fill();
};
function way(g, l, at, w) {
  if (!l || l.length < 2) return;
  g.beginPath();
  l.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...at(p.x, p.z)));
  g.lineJoin = g.lineCap = "round";
  g.lineWidth = w * 1.75;
  g.strokeStyle = "rgba(20,12,10,.85)";
  g.stroke();
  g.lineWidth = w;
  g.strokeStyle = "#ff5a2a";
  g.stroke();
}
function pin(g, x, y, r) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.arc(0, -r * 1.55, r, Math.PI * 0.82, Math.PI * 0.18);
  g.lineTo(0, 0);
  g.closePath();
  g.lineWidth = r * 0.5;
  g.lineJoin = "round";
  g.strokeStyle = "#140c0a";
  g.stroke();
  g.fillStyle = "#ff5a2a";
  g.fill();
  g.beginPath();
  g.arc(0, -r * 1.55, r * 0.4, 0, 7);
  g.fillStyle = "#f6ead9";
  g.fill();
  g.restore();
}
export const bright = (hex) => {
  // Dunkle Lacke wären auf der Karte unsichtbar
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255], l = Math.max(...c);
  return `rgb(${c.map((v) => Math.round(l < 120 ? v + 120 - l * 0.4 : v)).join()})`;
};
/* Minimap: dreht sich mit, das eigene Auto sitzt unterhalb der Mitte. people = [{ s, me, color }], cars = Verkehr */
export function drawMini(g, W, H, map, s, people, cars, w, speed) {
  const r = W / 300, view = 150 + clamp(speed, 0, 60) * 2.4, k = W / view, cx = W / 2, cy = H * 0.66, sh = Math.sin(s.heading), ch = Math.cos(s.heading);
  // Norden oben heißt x nach links; dann so drehen, dass die Fahrtrichtung oben liegt
  const at = (x, z) => {
    const dx = x - s.x, dz = z - s.z;
    return [cx - (dx * ch - dz * sh) * k, cy - (dx * sh + dz * ch) * k];
  };
  g.fillStyle = map.track.lot?.city ? C.sea : "#2c2725";
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(cx, cy);
  g.rotate(s.heading);
  g.scale(k / map.k, k / map.k);
  const [px, py] = map.to(s.x, s.z);
  g.drawImage(map.canvas, -px, -py);
  g.restore();
  way(g, w?.ahead, at, 6.5 * r);
  g.fillStyle = "#140c0a";
  for (const c of cars) {
    const [x, y] = at(c.x, c.z);
    if (x < 0 || y < 0 || x > W || y > H) continue;
    g.beginPath();
    g.arc(x, y, 3.6 * r, 0, 7);
    g.fill();
  }
  const edge = (p) => [clamp(p[0], 12 * r, W - 12 * r), clamp(p[1], 12 * r, H - 12 * r)];
  if (w) pin(g, ...edge(at(w.pts[w.pts.length - 1].x, w.pts[w.pts.length - 1].z)), 8 * r);
  for (const p of people) {
    if (p.me) continue;
    const q = at(p.s.x, p.s.z), e = edge(q);
    if (p.bot && (e[0] !== q[0] || e[1] !== q[1])) continue;
    g.save();
    g.translate(...e);
    g.rotate(s.heading - p.s.heading);
    arrow(g, 9 * r, bright(p.color));
    g.restore();
  }
  g.save();
  g.translate(cx, cy);
  arrow(g, 13 * r, "#fff6ec");
  g.restore();
  // Nordpfeil am Rand
  const a = s.heading, R = Math.min(W, H) / 2 - 13 * r, nx = clamp(cx + Math.sin(a) * W, 14 * r, W - 14 * r), ny = clamp(H / 2 - Math.cos(a) * R, 14 * r, H - 14 * r);
  g.font = `700 ${13 * r}px "IBM Plex Sans",sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 4 * r;
  g.strokeStyle = "rgba(20,12,10,.85)";
  g.strokeText("N", nx, ny);
  g.fillStyle = "#f6ead9";
  g.fillText("N", nx, ny);
}

/* ---------- Große Karte ---------- */
export class BigMap {
  /* race = laufende Fahrt, onclose() */
  constructor(race, onclose) {
    Object.assign(this, { race, onclose });
    this.map = race.chart;
    const el = (this.el = document.createElement("div"));
    el.id = "bigmap";
    el.innerHTML = `<canvas aria-label="Karte"></canvas>
      <div class="bm-head"><h1>${race.session.track.def.name}</h1><p class="bm-info" role="status"></p></div>
      <button class="bm-x" data-bm="close" aria-label="Karte schließen">${icon("close")}</button>
      <div class="bm-foot"><button data-bm="clear" hidden>Route löschen</button><button data-bm="me">Zu mir</button></div>
      <div class="bm-zoom"><button data-bm="in" aria-label="Näher">${icon("plus")}</button><button data-bm="out" aria-label="Weiter weg">${icon("minus")}</button></div>`;
    document.body.append(el);
    this.c = el.querySelector("canvas");
    this.ac = new AbortController();
    const o = { signal: this.ac.signal }, c = this.c, fingers = new Map();
    let moved = 0, gap = 0;
    const me = this.me();
    this.at = { x: me?.x || 0, z: me?.z || 0 };
    this.fit();
    this.k = Math.max(this.min, Math.min(this.W, this.H) / (this.map.track.lot?.city ? 760 : 420));
    this.goalK = this.k;
    this.hold();
    c.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      c.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 1) moved = 0;
      gap = 0;
    }, o);
    c.addEventListener("pointermove", (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const now = [e.clientX, e.clientY];
      fingers.set(e.pointerId, now);
      moved += Math.hypot(now[0] - was[0], now[1] - was[1]);
      if (fingers.size > 1) {
        const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gap) this.zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, true);
        gap = d;
        moved = 99;
        return;
      }
      if (moved < 6) return;
      this.at.x += (now[0] - was[0]) / this.k;
      this.at.z += (now[1] - was[1]) / this.k;
      this.hold();
      c.classList.add("drag");
    }, o);
    for (const n of ["pointerup", "pointercancel"])
      c.addEventListener(n, (e) => {
        if (!fingers.delete(e.pointerId)) return;
        c.classList.remove("drag");
        gap = 0;
        if (n === "pointerup" && moved < 6) this.pick(e.clientX, e.clientY);
      }, o);
    c.addEventListener("wheel", (e) => (e.preventDefault(), this.zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0016), e.clientX, e.clientY)), { ...o, passive: false });
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-bm]")?.dataset.bm;
      if (b === "close") this.onclose();
      if (b === "clear") race.guide.set(null);
      if (b === "in" || b === "out") this.zoom(b === "in" ? 1.6 : 1 / 1.6, innerWidth / 2, innerHeight / 2);
      if (b === "me") {
        const m = this.me();
        if (m) this.glide = { x: m.x, z: m.z };
      }
    }, o);
    el.querySelector(".bm-x").focus({ preventScroll: true });
    this.last = performance.now();
    const tick = (t) => {
      if (this.dead) return;
      this.raf = requestAnimationFrame(tick);
      this.draw(Math.min(0.1, (t - this.last) / 1000));
      this.last = t;
    };
    this.raf = requestAnimationFrame(tick);
  }
  me() {
    const S = this.race.session;
    return S.cars.get(S.humans[0]);
  }
  fit() {
    const r = Math.min(2, devicePixelRatio || 1), W = this.c.clientWidth || innerWidth, H = this.c.clientHeight || innerHeight, [x0, z0, x1, z1] = this.map.box;
    if (this.c.width !== Math.round(W * r) || this.c.height !== Math.round(H * r)) (this.c.width = Math.round(W * r)), (this.c.height = Math.round(H * r));
    Object.assign(this, { r, W, H, min: Math.min(W / (x1 - x0), H / (z1 - z0)), max: Math.max(6, this.map.k * 2) });
  }
  // Der Ausschnitt bleibt auf der Karte
  hold() {
    const [x0, z0, x1, z1] = this.map.box, hx = Math.min((x1 - x0) / 2, this.W / this.k / 2), hz = Math.min((z1 - z0) / 2, this.H / this.k / 2);
    this.at.x = clamp(this.at.x, x0 + hx, x1 - hx);
    this.at.z = clamp(this.at.z, z0 + hz, z1 - hz);
  }
  zoom(f, x, y, now) {
    this.goalK = clamp((now ? this.k : this.goalK) * f, this.min, this.max);
    this.focus = [x, y];
    if (now) this.scale(this.goalK);
  }
  scale(k) {
    const [x, y] = this.focus, [wx, wz] = this.world(x, y);
    this.k = k;
    this.at.x = wx + (x - this.W / 2) / k;
    this.at.z = wz + (y - this.H / 2) / k;
    this.hold();
  }
  world(x, y) {
    return [this.at.x - (x - this.W / 2) / this.k, this.at.z - (y - this.H / 2) / this.k];
  }
  spot(x, z) {
    return [this.W / 2 - (x - this.at.x) * this.k, this.H / 2 - (z - this.at.z) * this.k];
  }
  pick(x, y) {
    // Nah an einem Ort oder Mitfahrer gilt dieser
    const near = this.places().map((p) => [Math.hypot(...this.spot(p.x, p.z).map((v, i) => v - [x, y][i])), p]).sort((a, b) => a[0] - b[0])[0];
    if (near && near[0] < 26) return this.race.guide.set({ x: near[1].x, z: near[1].z, name: near[1].name });
    const [wx, wz] = this.world(x, y), N = roadNet(this.map.track);
    if (!N.length) return this.race.guide.set({ x: wx, z: wz });
    const p = N[close(N, wx, wz)];
    this.race.guide.set({ x: p.x, z: p.z });
  }
  places() {
    return this.map.track.lot?.city?.lots || [];
  }
  draw(dt) {
    this.fit();
    const g = this.c.getContext("2d"), { W, H, r, map } = this, S = this.race.session, city = map.track.lot?.city;
    if (Math.abs(this.goalK / this.k - 1) > 0.002) this.scale(this.k * (this.goalK / this.k) ** (1 - Math.exp(-dt * 14)));
    if (this.glide) {
      const f = 1 - Math.exp(-dt * 9);
      this.at.x += (this.glide.x - this.at.x) * f;
      this.at.z += (this.glide.z - this.at.z) * f;
      if (Math.hypot(this.glide.x - this.at.x, this.glide.z - this.at.z) < 1) this.glide = null;
      this.hold();
    }
    const k = this.k, at = (x, z) => this.spot(x, z);
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = city ? C.sea : "#2c2725";
    g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = "high";
    const [ox, oy] = at(map.box[2], map.box[3]);
    g.drawImage(map.canvas, ox, oy, (map.canvas.width / map.k) * k, (map.canvas.height / map.k) * k);
    const mine = this.race.views.map((v) => v.id), w = this.race.guide.goal && mine[0] && S.cars.get(mine[0]) ? this.race.guide.follow(mine[0], S.cars.get(mine[0])) : null;
    way(g, w?.ahead, at, clamp(k * 5, 4, 9));
    const text = (t, x, y, size, col, weight = 600) => {
      g.font = `${weight} ${size}px "IBM Plex Sans",sans-serif`;
      g.lineJoin = "round";
      g.lineWidth = size * 0.3;
      g.strokeStyle = "rgba(20,12,10,.88)";
      g.strokeText(t, x, y);
      g.fillStyle = col;
      g.fillText(t, x, y);
    };
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (city) {
      const taken = [], room = (x, y, a, b) => {
        if (taken.some((q) => Math.abs(q[0] - x) < q[2] + a && Math.abs(q[1] - y) < q[3] + b)) return false;
        taken.push([x, y, a, b]);
        return true;
      };
      const big = clamp(13 + k * 2, 13, 18);
      // Orte mit Zeichen
      for (const p of city.lots) {
        const [x, y] = at(p.x, p.z), [col, sign] = KIND[p.kind] || KIND.meet;
        if (x < -80 || y < -40 || x > W + 80 || y > H + 40) continue;
        g.beginPath();
        g.roundRect(x - 12, y - 12, 24, 24, 7);
        g.fillStyle = col;
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = "#140c0a";
        g.stroke();
        g.fillStyle = "#fff6ec";
        g.font = `700 14px "IBM Plex Sans",sans-serif`;
        g.fillText(sign, x, y + 0.5);
        taken.push([x, y, 13, 13]);
        g.font = `600 13px "IBM Plex Sans",sans-serif`;
        if (room(x, y + 23, g.measureText(p.name).width / 2, 8)) text(p.name, x, y + 23, 13, "#f6ead9");
      }
      // Viertel
      for (const id in city.names) {
        const [x, y] = at(...city.nodes[id]), t = city.names[id];
        g.font = `700 ${big}px "IBM Plex Sans",sans-serif`;
        if (room(x, y, g.measureText(t).width / 2 + 4, big * 0.7)) text(t, x, y, big, "#ffd9b0", 700);
      }
      // Straßennamen laufen mit der Straße
      if (k > 0.62) {
        const done = new Map();
        for (const s of city.streets) {
          const n = s.points.length, a = s.points[Math.floor(n * 0.42)], b = s.points[Math.min(n - 1, Math.floor(n * 0.42) + 3)], m = s.points[Math.floor(n * 0.5)];
          if (!s.name || (k < 1.3 && ["local", "alley"].includes(s.type))) continue;
          const [x, y] = at(...m), [ax, ay] = at(...a), [bx, by] = at(...b), size = clamp(s.width * k * 0.62, 10, 14);
          if (x < 0 || y < 0 || x > W || y > H || done.get(s.name)?.some((q) => Math.hypot(q[0] - x, q[1] - y) < 420)) continue;
          g.font = `600 ${size}px "IBM Plex Sans",sans-serif`;
          const half = g.measureText(s.name).width / 2;
          if (Math.hypot(...[0, 1].map((i) => s.points[0][i] - s.points[n - 1][i])) * k < half * 2.3 || !room(x, y, half * 0.8, half * 0.5)) continue;
          done.set(s.name, [...(done.get(s.name) || []), [x, y]]);
          let rot = Math.atan2(by - ay, bx - ax);
          if (Math.abs(rot) > Math.PI / 2) rot += Math.PI;
          g.save();
          g.translate(x, y);
          g.rotate(rot);
          text(s.name, 0, 0, size, "#f6ead9");
          g.restore();
        }
      }
    }
    // Verkehr und Fahrer
    g.fillStyle = "#140c0a";
    for (const c of S.traffic || []) {
      const [x, y] = at(c.x, c.z);
      g.beginPath();
      g.arc(x, y, clamp(k * 1.6, 2, 5), 0, 7);
      g.fill();
    }
    if (w) pin(g, ...at(this.race.guide.goal.x, this.race.guide.goal.z), 11);
    for (const e of S.roster) {
      const s = S.cars.get(e.id);
      if (!s) continue;
      const own = mine.includes(e.id), [x, y] = at(s.x, s.z);
      g.save();
      g.translate(x, y);
      g.rotate(-s.heading);
      arrow(g, own ? 15 : 12, own && mine.length < 2 ? "#fff6ec" : bright(e.look.paint));
      g.restore();
      if (!e.bot && (!own || mine.length > 1)) text(e.name, x, y - 24, 13, "#fff6ec");
    }
    const info = w ? `${this.race.guide.goal.name || "Ziel"}, noch ${far(w.left)}` : "Auf die Karte klicken, um ein Ziel zu setzen", q = this.el.querySelector(".bm-info");
    if (q.textContent !== info) q.textContent = info;
    this.el.querySelector("[data-bm=clear]").hidden = !w;
  }
  close() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ac.abort();
    this.el.classList.add("out");
    setTimeout(() => this.el.remove(), 180);
  }
}
