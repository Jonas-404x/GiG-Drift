/* Echte Instrumente im Innenraum: eine gezeichnete Tafel genau vor den Höhlen des Modells.
   Zeigt Drehzahl, Tempo, Gang, Tank und Temperatur aus der Fahrphysik, beleuchtet mit dem Lichtschalter.
   Maße in Metern im Auto: at = Mitte der Tafel, tilt = Neigung nach hinten, off = Abstand vor dem Modell.
   dials = [rechts der Mitte, über der Mitte, Radius, Art, Endwert]. */
import * as THREE from "three";
const P = window.GiGDriftPhysics, { clamp, smooth } = P, { LIGHT } = window.GiGDriftTune;
const FONT = (px, w = 600) => `${w} ${px}px "IBM Plex Sans",sans-serif`, TAU = Math.PI * 2;

export const DASH = {
  // Helle Zifferblätter: Tempo, große Drehzahl in der Mitte, rechts Tank und Temperatur
  s15: { at: [-0.35, 0.645, 0.5135], tilt: 0.221, size: [0.3, 0.12], off: 0.006, style: { face: ["#c9cac6", "#a9aba8"], ink: "#17181a", lit: "#ffb46a", red: "#c8201a", needle: "#e0281c" }, dials: [[-0.1, -0.002, 0.039, "kmh", 280], [0, 0.009, 0.048, "rpm", 9], [0.102, -0.008, 0.039, "duo"]] },
  // Schwarze Tafel über die ganze Breite
  sx180: { at: [0.346, 0.668, 0.5255], tilt: 0.302, size: [0.365, 0.1], off: 0.005, back: "#0b0c0d", style: { face: null, ink: "#e9e7e0", lit: "#ffd9a0", red: "#e02a1e", needle: "#ff5a22" }, dials: [[-0.148, -0.006, 0.024, "fuel"], [-0.06, 0, 0.043, "kmh", 260], [0.06, 0, 0.043, "rpm", 9], [0.148, -0.006, 0.024, "temp"]] },
  // Digitalcockpit des AE86
  ae86: { at: [-0.373, 0.8, 0.5565], tilt: 0.149, size: [0.318, 0.118], off: 0.006, back: "#04080a", draw: vfd },
  r34: { at: [-0.322, 0.862, 0.5385], tilt: 0.337, size: [0.29, 0.112], off: 0.006, back: "#0b0c0d", style: { face: ["#f1efe9", "#d4d2cb"], ink: "#16171a", lit: "#ffe9c8", red: "#d3211a", needle: "#e0231a" }, dials: [[-0.121, -0.012, 0.021, "fuel"], [-0.049, 0.002, 0.043, "kmh", 320], [0.049, 0.002, 0.043, "rpm", 10], [0.121, -0.012, 0.021, "temp"]] },
  // E46: Tank, Tempo, Drehzahl mit rotem Feld, Temperatur; nachts bernsteinfarben
  m3: { at: [0.336, 0.9305, 0.6315], tilt: 0.241, size: [0.206, 0.066], off: 0.004, back: "#0a0a0b", style: { face: ["#141416", "#0c0c0e"], ink: "#f2efe8", lit: "#ff8a2a", red: "#ff2a1a", needle: "#ff3a1c", ring: "#8f9094" }, dials: [[-0.079, -0.005, 0.0185, "fuel"], [-0.0295, 0.001, 0.0285, "kmh", 280], [0.0295, 0.001, 0.0285, "rpm", 9], [0.079, -0.005, 0.0185, "temp"]] },
  // Vollfarbige Anzeige mit Drehzahlbogen, Gang in der Mitte
  lp770: { at: [0.3516, 0.77, 0.4005], tilt: 0.11, size: [0.345, 0.156], off: 0.004, shape: [[0.14, 0], [0.86, 0], [1, 0.44], [0.9, 1], [0.1, 1], [0, 0.44]], back: "#05070a", draw: tft },
};

/* Skala: Winkel im Uhrzeigersinn, 0 = rechts; unten bleibt ein Sechstel frei */
const A0 = (TAU * 135) / 360, SWEEP = (TAU * 270) / 360;
function scale(g, r, st, ink, { max, step, sub, red, text }) {
  g.strokeStyle = g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const n = Math.round((max / step) * sub);
  for (let i = 0; i <= n; i++) {
    const v = (i / sub) * step, a = A0 + (v / max) * SWEEP, big = i % sub === 0, c = Math.cos(a), s = Math.sin(a), hot = red && v >= red - 1e-6;
    g.strokeStyle = hot ? st.red : ink;
    g.lineWidth = r * (big ? 0.032 : 0.014);
    g.beginPath();
    g.moveTo(c * r * 0.93, s * r * 0.93);
    g.lineTo(c * r * (big ? 0.8 : 0.86), s * r * (big ? 0.8 : 0.86));
    g.stroke();
    if (!big) continue;
    g.fillStyle = hot ? st.red : ink;
    g.font = FONT(r * (max > 20 ? 0.145 : 0.2));
    g.fillText(text ? text[i / sub] : Math.round(v), c * r * 0.63, s * r * 0.63);
  }
  if (red) {
    g.strokeStyle = st.red;
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.arc(0, 0, r * 0.955, A0 + (red / max) * SWEEP, A0 + SWEEP);
    g.stroke();
  }
}
/* Kleines Instrument: kurzer Bogen oben, zwei Beschriftungen */
const B0 = (TAU * 205) / 360, BS = (TAU * 130) / 360;
function small(g, r, st, ink, [lo, hi], hot) {
  for (let i = 0; i <= 8; i++) {
    const a = B0 + (i / 8) * BS, c = Math.cos(a), s = Math.sin(a), big = i % 4 === 0;
    g.strokeStyle = hot === "lo" ? (i < 2 ? st.red : ink) : i > 6 ? st.red : ink;
    g.lineWidth = r * (big ? 0.05 : 0.025);
    g.beginPath();
    g.moveTo(c * r * 0.86, s * r * 0.86);
    g.lineTo(c * r * (big ? 0.66 : 0.74), s * r * (big ? 0.66 : 0.74));
    g.stroke();
  }
  g.fillStyle = ink;
  g.font = FONT(r * 0.24);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(lo, -r * 0.62, r * 0.32);
  g.fillText(hi, r * 0.62, r * 0.32);
}
function needle(g, r, a, color, len = 0.84) {
  g.save();
  g.rotate(a);
  g.shadowColor = "rgba(0,0,0,.55)";
  g.shadowBlur = r * 0.06;
  g.shadowOffsetY = r * 0.03;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-r * 0.2, -r * 0.03);
  g.lineTo(r * len, -r * 0.012);
  g.lineTo(r * len, r * 0.012);
  g.lineTo(-r * 0.2, r * 0.03);
  g.fill();
  g.restore();
  const h = g.createRadialGradient(-r * 0.04, -r * 0.04, 0, 0, 0, r * 0.14);
  h.addColorStop(0, "#3a3a3e");
  h.addColorStop(1, "#0a0a0b");
  g.fillStyle = h;
  g.beginPath();
  g.arc(0, 0, r * 0.13, 0, TAU);
  g.fill();
}
const GEAR = (v) => (v.gear < 0 ? "R" : v.gear ? String(v.gear) : "N");

/* Feste Teile einer analogen Tafel; lit 0 = Tageslicht, 1 = von hinten beleuchtet */
function face(g, D, W, H, px, lit) {
  const st = D.style, ink = lit && !st.face?.[0].match(/^#[c-f]/) ? st.lit : st.ink;
  if (D.back) {
    const b = g.createLinearGradient(0, 0, 0, H);
    b.addColorStop(0, "#17181a");
    b.addColorStop(0.25, D.back);
    g.fillStyle = b;
    g.fillRect(0, 0, W, H);
  }
  for (const [u, v, rad, kind, max] of D.dials) {
    const r = rad * px;
    g.save();
    g.translate(W / 2 + u * px, H / 2 - v * px);
    if (st.face) {
      const f = g.createRadialGradient(0, -r * 0.2, r * 0.1, 0, 0, r);
      // Helle Blätter leuchten nachts warm durch, dunkle bleiben dunkel
      const warm = lit && st.ink < "#8" ? st.lit : null;
      f.addColorStop(0, warm ? "#fff3df" : st.face[0]);
      f.addColorStop(1, warm || st.face[1]);
      g.fillStyle = f;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
    }
    if (st.ring) {
      g.strokeStyle = st.ring;
      g.lineWidth = r * 0.035;
      g.beginPath();
      g.arc(0, 0, r * 0.985, 0, TAU);
      g.stroke();
    }
    if (kind === "kmh") scale(g, r, st, ink, { max, step: 20, sub: 2 });
    if (kind === "rpm") scale(g, r, st, ink, { max, step: 1, sub: 4, red: D.red });
    g.fillStyle = ink;
    g.textAlign = "center";
    if (kind === "kmh" || kind === "rpm") (g.font = FONT(r * 0.11, 500)), g.fillText(kind === "kmh" ? "km/h" : "×1000/min", 0, -r * 0.3);
    if (kind === "fuel") small(g, r, st, ink, ["E", "F"], "lo");
    if (kind === "temp") small(g, r, st, ink, ["C", "H"]);
    if (kind === "duo") for (const [dy, l] of [[-0.32, ["E", "F"]], [0.5, ["C", "H"]]]) (g.save(), g.translate(0, dy * r), small(g, r * 0.62, st, ink, l, dy < 0 ? "lo" : ""), g.restore());
    g.restore();
  }
}
function hands(g, D, W, H, px, v, lit) {
  const st = D.style, ink = lit && st.ink > "#8" ? st.lit : st.ink;
  for (const [u, w, rad, kind, max] of D.dials) {
    const r = rad * px, at = (val, top) => A0 + clamp(val / top, 0, 1.03) * SWEEP, low = (f) => B0 + clamp(f, 0, 1) * BS;
    g.save();
    g.translate(W / 2 + u * px, H / 2 - w * px);
    if (kind === "kmh" || kind === "rpm") {
      // Kleines Fenster unten: Kilometer bzw. Gang
      g.fillStyle = "#1a1410";
      g.beginPath();
      g.roundRect(-r * 0.3, r * 0.5, r * 0.6, r * 0.26, r * 0.04);
      g.fill();
      g.fillStyle = v.on ? "#ffa04a" : "#3a2a1c";
      g.font = `600 ${r * 0.2}px "IBM Plex Mono",monospace`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(kind === "kmh" ? String(Math.floor(v.km)).padStart(5, "0") : GEAR(v), 0, r * 0.64);
      needle(g, r, kind === "kmh" ? at(v.kmh, max) : at(v.rpm / 1000, max), st.needle);
    }
    if (kind === "fuel") needle(g, r, low(v.fuel), st.needle, 0.76);
    if (kind === "temp") needle(g, r, low(v.temp), st.needle, 0.76);
    if (kind === "duo") for (const [dy, f] of [[-0.32, v.fuel], [0.5, v.temp]]) (g.save(), g.translate(0, dy * r), needle(g, r * 0.62, low(f), st.needle, 0.76), g.restore());
    g.restore();
  }
  // Kontrollleuchten zwischen den großen Uhren
  const big = D.dials.filter((d) => d[3] === "kmh" || d[3] === "rpm"), mx = W / 2 + ((big[0][0] + big[1][0]) / 2) * px, r = big[0][2] * px, y = H / 2 - (big[0][1] + big[0][2] * 0.86) * px;
  lamps(g, mx, y, r * 0.17, v);
}
/* Blinkerpfeile, Fernlicht, Handbremse */
function lamps(g, x, y, s, v) {
  const arrow = (dir, on) => {
    if (!on) return;
    g.fillStyle = "#27e06a";
    g.beginPath();
    g.moveTo(x + dir * s * 2.1, y);
    g.lineTo(x + dir * s * 1.1, y - s * 0.75);
    g.lineTo(x + dir * s * 1.1, y + s * 0.75);
    g.fill();
  };
  arrow(-1, v.left);
  arrow(1, v.right);
  if (v.high) {
    g.fillStyle = "#4f8dff";
    g.beginPath();
    g.arc(x, y, s * 0.42, 0, TAU);
    g.fill();
  }
  if (v.hand) {
    g.fillStyle = "#ff3322";
    g.beginPath();
    g.arc(x, y + s * 1.5, s * 0.5, 0, TAU);
    g.fill();
    g.fillStyle = "#fff";
    g.font = FONT(s * 0.8, 700);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("P", x, y + s * 1.55);
  }
}

/* Sieben Segmente wie auf Leuchtröhren-Anzeigen; unbenutzte Segmente bleiben ganz schwach sichtbar */
const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", " ": "", N: "abcef", R: "abcefg" };
function digit(g, ch, x, y, h, on, off) {
  const w = h * 0.54, t = h * 0.115, k = 0.1, seg = { a: [k, 0, 1 - k, 0], g: [k, 0.5, 1 - k, 0.5], d: [k, 1, 1 - k, 1], f: [0, k / 2, 0, 0.5 - k / 2], b: [1, k / 2, 1, 0.5 - k / 2], e: [0, 0.5 + k / 2, 0, 1 - k / 2], c: [1, 0.5 + k / 2, 1, 1 - k / 2] };
  g.lineWidth = t;
  g.lineCap = "round";
  for (const n in seg) {
    const [a, b, c, d] = seg[n];
    g.strokeStyle = SEG[ch]?.includes(n) ? on : off;
    g.beginPath();
    g.moveTo(x + a * w + (1 - b) * h * 0.1, y + b * h);
    g.lineTo(x + c * w + (1 - d) * h * 0.1, y + d * h);
    g.stroke();
  }
}
function vfd(g, W, H, v, D) {
  const C = "#4dffc3", dim = "rgba(77,255,195,.07)", red = "#ff4a2c", on = v.on, n = 40, top = D.red * 1000 * 1.1;
  // Drehzahl als ansteigende Balken über die Breite, wie im Original
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n, hot = f * top >= D.red * 1000, lit = on && v.rpm >= (i / n) * top + 60, x = W * (0.05 + 0.9 * (i / n)), h = H * (0.09 + 0.26 * smooth(0, 0.75, f));
    g.fillStyle = lit ? (hot ? red : C) : hot ? "rgba(255,74,44,.12)" : dim;
    g.fillRect(x, H * 0.42 - h, (W * 0.9) / n - W * 0.006, h);
  }
  g.fillStyle = on ? C : "rgba(77,255,195,.2)";
  g.font = `600 ${H * 0.07}px "IBM Plex Mono",monospace`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let r = 0; r <= D.red; r += 2) g.fillText(r, W * (0.05 + (0.9 * r * 1000) / top), H * 0.49);
  const s = String(Math.round(v.kmh)).padStart(3, " ");
  for (let i = 0; i < 3; i++) digit(g, on ? s[i] : " ", W * (0.33 + i * 0.1), H * 0.58, H * 0.32, C, dim);
  g.fillStyle = on ? C : dim;
  g.font = FONT(H * 0.075);
  g.textAlign = "left";
  g.fillText("km/h", W * 0.645, H * 0.87);
  digit(g, on ? GEAR(v) : " ", W * 0.8, H * 0.62, H * 0.24, "#ffb13c", "rgba(255,177,60,.07)");
  // Tank und Temperatur als Balken
  for (const [y, t, f] of [[0.64, "F", v.fuel], [0.8, "H", v.temp]]) {
    g.fillStyle = on ? C : dim;
    g.font = FONT(H * 0.075);
    g.fillText(t, W * 0.05, H * (y + 0.03));
    for (let i = 0; i < 8; i++) (g.fillStyle = on && i / 8 < f ? C : dim), g.fillRect(W * (0.085 + i * 0.022), H * y, W * 0.016, H * 0.065);
  }
  lamps(g, W * 0.73, H * 0.63, H * 0.05, v);
}
function tft(g, W, H, v, D) {
  const on = v.on, top = 10, f = clamp(v.rpm / 1000 / top, 0, 1), cx = W / 2, cy = H * 0.7, r = H * 0.58, a0 = Math.PI * 1.06, sw = Math.PI * 0.88, hot = v.rpm > D.red * 1000 * 0.94;
  if (!on) return;
  const bg = g.createRadialGradient(cx, cy * 0.8, 0, cx, cy * 0.8, W * 0.55);
  bg.addColorStop(0, hot ? "#3a0d08" : "#14202a");
  bg.addColorStop(1, "#05070a");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const at = (t) => a0 + t * sw, X = 1.5; // Bogen in die Breite gezogen
  const arc = (a, b, rr, w, c) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = "butt";
    g.beginPath();
    g.ellipse(cx, cy, rr * X, rr, 0, a, b);
    g.stroke();
  };
  arc(at(0), at(1), r, H * 0.085, "rgba(255,255,255,.08)");
  arc(at(D.red / top), at(1), r, H * 0.085, "rgba(255,44,24,.38)");
  arc(at(0), at(f), r, H * 0.085, hot ? "#ff3320" : "#ffc21a");
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 0; i <= top; i++) {
    const a = at(i / top), c = Math.cos(a) * X, s = Math.sin(a);
    g.strokeStyle = "#05070a";
    g.lineWidth = W * 0.005;
    g.beginPath();
    g.moveTo(cx + c * r * 0.93, cy + s * r * 0.93);
    g.lineTo(cx + c * r * 1.07, cy + s * r * 1.07);
    g.stroke();
    g.fillStyle = i >= D.red ? "#ff4a34" : "#e8edf2";
    g.font = FONT(H * 0.075);
    g.fillText(i, cx + c * r * 0.83, cy + s * r * 0.83);
  }
  g.fillStyle = "#fff";
  g.font = `italic ${FONT(H * 0.27, 700)}`;
  g.fillText(GEAR(v), cx, H * 0.43);
  g.font = FONT(H * 0.14, 700);
  g.fillText(Math.round(v.kmh), cx, H * 0.645);
  g.fillStyle = "#9fb0bd";
  g.font = FONT(H * 0.055, 500);
  g.fillText("km/h", cx, H * 0.74);
  // Links Tank, rechts Öltemperatur
  for (const [x, t, k, c] of [[0.115, "Tank", v.fuel, "#e8edf2"], [0.885, "Öl", v.temp, "#e8edf2"]]) {
    g.fillStyle = "rgba(255,255,255,.1)";
    g.fillRect(W * x - W * 0.035, H * 0.62, W * 0.07, H * 0.035);
    g.fillStyle = c;
    g.fillRect(W * x - W * 0.035, H * 0.62, W * 0.07 * k, H * 0.035);
    g.fillStyle = "#9fb0bd";
    g.fillText(t === "Öl" ? Math.round(40 + v.temp * 120) + " °C" : "Tank", W * x, H * 0.56);
  }
  lamps(g, cx, H * 0.25, H * 0.05, v);
}

export class Dash {
  constructor(car, id) {
    const D = (this.D = { ...DASH[id], red: P.CARS[id].redline / 1000 }), [w, h] = D.size, W = (this.W = 1024), H = (this.H = Math.round((W * h) / w));
    this.px = W / w;
    this.car = car;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    this.g = c.getContext("2d");
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat);
    // Die Fläche schaut zum Fahrer (−z) und lehnt sich nach vorn weg
    this.mesh.rotation.set(-D.tilt, Math.PI, 0, "YXZ");
    this.mesh.position.set(D.at[0], D.at[1] + Math.sin(D.tilt) * D.off, D.at[2] - Math.cos(D.tilt) * D.off);
    this.mesh.renderOrder = 1;
    car.body.add(this.mesh);
    this.v = { rpm: 0, kmh: 0, gear: 0, fuel: 0, temp: 0, km: 48213 + Math.random() * 3e4 };
    this.vel = { rpm: 0, kmh: 0 };
    this.lit = 0;
    this.faces = [];
    this.draw();
  }
  /* s = { rpm, speed (m/s), gear, li, hand, on }; seen = jemand sitzt im Auto */
  step(s, dt, seen) {
    const v = this.v, li = s.li || 0;
    v.on = s.on;
    // Zeiger sind träge: kritisch gedämpfte Feder, die Drehzahl schneller als das Tempo
    for (const [k, want, w] of [["rpm", s.on ? s.rpm : 0, 26], ["kmh", s.speed * 3.6, 16]]) {
      const e = Math.exp(-w * dt), x = v[k] - want, c = this.vel[k] + w * x;
      v[k] = Math.max(0, want + (x + c * dt) * e);
      this.vel[k] = (this.vel[k] - w * c * dt) * e;
    }
    const lag = 1 - Math.exp(-dt * 2.2);
    v.fuel += ((s.on ? 0.72 : 0) - v.fuel) * lag;
    v.temp += ((s.on ? 0.46 : 0) - v.temp) * lag;
    v.km += (s.speed * dt) / 1000;
    const u = this.car.lampU.uTurn.value;
    Object.assign(v, { gear: s.gear, left: u.x > 0.4, right: u.y > 0.4, high: !!(li & LIGHT.high), hand: s.hand });
    this.lit += ((li & LIGHT.head && s.on !== undefined ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 5));
    if (seen) this.draw();
  }
  draw() {
    const { g, W, H, D, v } = this, night = this.lit > 0.5 ? 1 : 0;
    g.clearRect(0, 0, W, H);
    g.save();
    if (D.shape) {
      g.beginPath();
      for (const [x, y] of D.shape) g.lineTo(x * W, y * H);
      g.clip();
    }
    if (D.draw) {
      g.fillStyle = D.back;
      g.fillRect(0, 0, W, H);
      D.draw(g, W, H, v, D);
    } else {
      // Zifferblätter nur einmal je Beleuchtung zeichnen
      if (!this.faces[night]) {
        const c = (this.faces[night] = document.createElement("canvas"));
        c.width = W;
        c.height = H;
        face(c.getContext("2d"), D, W, H, this.px, night);
      }
      g.drawImage(this.faces[night], 0, 0);
      hands(g, D, W, H, this.px, v, night);
    }
    g.restore();
    this.tex.needsUpdate = true;
    // Ohne Licht sieht man nur, was in den Innenraum fällt; Bildschirme leuchten immer selbst
    this.mat.color.setScalar(D.draw ? (v.on ? 1 : 0.35) : 0.2 + 0.75 * this.lit);
  }
  dispose() {
    this.tex.dispose();
    this.mat.dispose();
    this.mesh.geometry.dispose();
  }
}
