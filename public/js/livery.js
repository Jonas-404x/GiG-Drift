/* Designs für die Autos: gezeichnete Folien mit erfundenen Tuning-Marken.
   Eine Textur je Auto mit drei Streifen: linke Seite, rechte Seite, Draufsicht. Gezeichnet wird in Metern am Auto,
   im Shader entscheidet die Richtung des Blechs, welcher Streifen gilt. Durchsichtig = Wagenfarbe. */
import * as THREE from "three";

const JP = `"Yu Gothic UI","Yu Gothic","Hiragino Sans","Noto Sans JP",Meiryo,sans-serif`;
const PLEX = `"IBM Plex Sans",sans-serif`, BOLD = `"Arial Black","Archivo Black",Impact,${PLEX}`, MONO = `"IBM Plex Mono",monospace`;
/* Länge und Höhe, die ein Streifen abdeckt */
const LEN = 4.8, HIGH = 1.5, WIDE = 1.8, SIZE = 2048, PX = SIZE / LEN, ROW = Math.round(HIGH * PX);

/* ---------- Marken ---------- */
// [Name, Zeile darunter, Schrift, Form, Grund, Schrift, schräg]
const BRANDS = [
  ["KAZEMI", "", `900 100px ${BOLD}`, "slab", "#e3231b", "#fff", 0.2],
  ["TOGEWORKS", "峠 SUSPENSION", `900 100px ${BOLD}`, "plain", "#fff", "#111", 0.14],
  ["NITROKU", "", `900 100px ${BOLD}`, "pill", "#ffd21a", "#14110f", 0.18],
  ["ZENKO", "TURBO SYSTEMS", `700 100px ${PLEX}`, "bar", "#fff", "#1238a8", 0],
  ["MUKADE", "TIRES", `900 100px ${BOLD}`, "slab", "#111", "#ffd21a", 0.22],
  ["RYUSEI", "流星 WHEELS", `900 100px ${BOLD}`, "plain", "#fff", "#e3231b", 0],
  ["GRIPPA", "", `900 100px ${BOLD}`, "frame", "#0b7a3d", "#fff", 0],
  ["YORU GARAGE", "夜 TOKYO NIGHT", `700 100px ${PLEX}`, "slab", "#171327", "#ff5fb2", 0],
  ["SHIFTO", "", `900 100px ${BOLD}`, "pill", "#1560d8", "#fff", 0.2],
  ["NEKO PIPE", "猫 EXHAUST", `900 100px ${BOLD}`, "frame", "#fff", "#111", 0],
  ["FUGU FUEL", "", `900 100px ${BOLD}`, "slab", "#ff7a14", "#fff", 0.16],
  ["TSUBAME", "燕 BRAKES", `900 100px ${BOLD}`, "bar", "#fff", "#e3231b", 0.18],
  ["BOOSTA", "", `900 100px ${BOLD}`, "plain", "#fff", "#1560d8", 0.24],
  ["TANUKI", "COILOVER 狸", `900 100px ${BOLD}`, "pill", "#3a2417", "#ffcf8a", 0],
  ["SLIDEKING", "", `900 100px ${BOLD}`, "slab", "#c8f31d", "#111", 0.22],
  ["GIG-DRIFT", "夜走り", `900 100px ${BOLD}`, "slab", "#e8452a", "#fff4e6", 0.2],
];
const ROUND = [["極", "#e3231b", "#fff"], ["走", "#111", "#ffd21a"], ["夜", "#171327", "#ff5fb2"], ["風", "#fff", "#1238a8"], ["鬼", "#ffd21a", "#111"], ["龍", "#0b7a3d", "#fff"]];
/* Feste Folge statt Zufall: dasselbe Auto sieht bei allen gleich aus */
const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/* Marke mittig bei (x, y), h = Höhe in Metern. g rechnet in Metern, y nach oben. Liefert die Breite. */
function brand(g, i, x, y, h, rot = 0, mono) {
  const [name, sub, font, form, bg, ink, skew] = BRANDS[i % BRANDS.length];
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const s = h / 150;
  g.scale(s, -s);
  g.font = font;
  g.textBaseline = "middle";
  g.textAlign = "center";
  const w = g.measureText(name).width, H = sub ? 150 : 120, W = w + (form === "plain" ? 0 : 62), box = form !== "plain" && !mono;
  g.transform(1, 0, -skew, 1, 0, 0);
  if (box) {
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(-W / 2, -H / 2, W, H, form === "pill" ? H / 2 : form === "frame" ? 16 : 5);
    g.fill();
    if (form === "frame") {
      g.lineWidth = 8;
      g.strokeStyle = ink;
      g.beginPath();
      g.roundRect(-W / 2 + 12, -H / 2 + 12, W - 24, H - 24, 9);
      g.stroke();
    }
    if (form === "bar") {
      g.fillStyle = ink;
      g.fillRect(-W / 2, H / 2 - 16, W, 16);
    }
  }
  const base = sub ? -20 : 6;
  if (!box) {
    // Ohne Grund: Kontur, damit die Schrift auf jeder Farbe steht
    g.lineWidth = 20;
    g.lineJoin = "round";
    g.strokeStyle = mono ? "transparent" : bg;
    g.strokeText(name, 0, base);
  }
  g.fillStyle = mono || ink;
  g.fillText(name, 0, base);
  if (sub) {
    g.font = `700 31px ${JP}`;
    if ("letterSpacing" in g) g.letterSpacing = "5px";
    if (!box && !mono) {
      g.lineWidth = 12;
      g.strokeText(sub, 0, 46);
    }
    g.fillText(sub, 0, form === "bar" && box ? 40 : 46);
    if ("letterSpacing" in g) g.letterSpacing = "0px";
  }
  g.restore();
  return W * s;
}
const widthOf = (g, i, h) => {
  const b = BRANDS[i % BRANDS.length];
  g.font = b[2];
  return ((g.measureText(b[0]).width + (b[3] === "plain" ? 0 : 62)) * h) / 150;
};
function seal(g, i, x, y, r, rot = 0) {
  const [t, bg, ink] = ROUND[i % ROUND.length];
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(r / 100, -r / 100);
  g.fillStyle = bg;
  g.beginPath();
  g.arc(0, 0, 100, 0, 7);
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = 7;
  g.beginPath();
  g.arc(0, 0, 86, 0, 7);
  g.stroke();
  g.fillStyle = ink;
  g.font = `900 112px ${JP}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(t, 0, 6);
  g.restore();
}
/* Schrift in Metern, aufrecht lesbar */
function word(g, t, x, y, h, { font = `900 100px ${BOLD}`, fill = "#fff", line, rot = 0, skew = 0, alpha = 1, max } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.font = font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const s = h / 100, k = max ? Math.min(1, max / (g.measureText(t).width * s)) : 1;
  g.scale(s * k, -s);
  g.transform(1, 0, -skew, 1, 0, 0);
  g.globalAlpha = alpha;
  if (line) {
    g.lineJoin = "round";
    g.lineWidth = 16;
    g.strokeStyle = line;
    g.strokeText(t, 0, 0);
  }
  g.fillStyle = fill;
  g.fillText(t, 0, 0);
  g.restore();
}
const poly = (g, fill, ...p) => {
  g.fillStyle = fill;
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
};
/* Pinselstrich mit ausgefransten Enden, von (x0, y0) nach (x1, y1) */
function brush(g, rnd, fill, x0, y0, x1, y1, w) {
  g.save();
  g.translate(x0, y0);
  g.rotate(Math.atan2(y1 - y0, x1 - x0));
  const L = Math.hypot(x1 - x0, y1 - y0), n = 26;
  g.fillStyle = fill;
  for (let i = 0; i < n; i++) {
    const y = ((i + 0.5) / n - 0.5) * w, edge = Math.abs(i / n - 0.5) * 2, a = rnd() * 0.16 * L * (0.4 + edge), b = L - rnd() * 0.3 * L * (0.35 + edge);
    g.beginPath();
    g.roundRect(a, y - (w / n) * 0.62, b - a, (w / n) * 1.24, w / n / 2);
    g.fill();
  }
  g.restore();
}
function petal(g, x, y, r, rot, fill) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-r * 0.75, r * 0.35, -r * 0.55, r * 1.05, -r * 0.16, r);
  g.lineTo(0, r * 0.82);
  g.lineTo(r * 0.16, r);
  g.bezierCurveTo(r * 0.55, r * 1.05, r * 0.75, r * 0.35, 0, 0);
  g.fill();
  g.restore();
}
function blossom(g, x, y, r, rot, fill, core) {
  for (let i = 0; i < 5; i++) petal(g, x, y, r, rot + (i * Math.PI * 2) / 5, fill);
  g.strokeStyle = core;
  g.lineWidth = r * 0.05;
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5, q = r * (i % 2 ? 0.44 : 0.32);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    g.stroke();
  }
  g.fillStyle = core;
  g.beginPath();
  g.arc(x, y, r * 0.11, 0, 7);
  g.fill();
}
const rays = (g, fill, x, y, n, R, from = 0) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * Math.PI * 2, b = a + Math.PI / n;
    poly(g, fill, [x, y], [x + Math.cos(a) * R, y + Math.sin(a) * R], [x + Math.cos(b) * R, y + Math.sin(b) * R]);
  }
};
const checker = (g, fill, x0, y0, nx, ny, s) => {
  g.fillStyle = fill;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j) % 2) g.fillRect(x0 + i * s, y0 + j * s, s * 1.01, s * 1.01);
};
/* Wellenmuster Seigaiha */
function waves(g, a, b, x0, y0, x1, y1, r) {
  for (let j = 0, y = y1; y > y0 - r; j++, y -= r * 0.5)
    for (let x = x0 - (j % 2) * r; x < x1 + r; x += r * 2)
      for (let k = 0; k < 4; k++) {
        g.fillStyle = k % 2 ? b : a;
        g.beginPath();
        g.arc(x, y, r * (1 - k * 0.25), 0, Math.PI);
        g.fill();
      }
}

/* Streuung von Aufklebern über eine Fläche, dicht wie eine Werkzeugkiste */
function bomb(g, seed, x0, y0, x1, y1, size) {
  const rnd = dice(seed);
  for (let y = y0, j = 0; y < y1 + size; y += size * 0.62, j++)
    for (let x = x0 + rnd() * size - size; x < x1 + size; ) {
      const i = Math.floor(rnd() * BRANDS.length), h = size * (0.6 + rnd() * 0.55), r = (rnd() - 0.5) * 0.5, round = rnd() < 0.22;
      const s = stamp(i, round), k = h / STAMP;
      g.save();
      g.translate(x, y);
      g.rotate(r);
      g.scale(k, -k);
      g.drawImage(s.c, -s.W / 2, -s.H / 2, s.W, s.H);
      g.restore();
      x += round ? h * 0.95 : s.w * k * 0.78;
    }
}
/* Aufkleber auf Vorrat: jede Marke wird einmal gezeichnet und dann nur noch gestempelt. Hunderte Schriftzüge einzeln
   zu setzen hielt das Bild eine Sekunde lang an. */
const STAMP = 0.2, stamps = new Map();
function stamp(i, round) {
  const key = i + (round ? "r" : "");
  if (stamps.has(key)) return stamps.get(key);
  const c = document.createElement("canvas"), g = c.getContext("2d"), h = STAMP, w = round ? h * 1.04 : widthOf(g, i, h), W = w * 1.12 + 0.04, H = h * 1.15;
  c.width = Math.ceil(W * PX);
  c.height = Math.ceil(H * PX);
  g.setTransform(PX, 0, 0, -PX, c.width / 2, c.height / 2);
  if (round) seal(g, i, 0, 0, h * 0.52);
  else {
    // Ohne Grund geht eine Marke im Gewühl unter
    if (BRANDS[i][3] === "plain") poly(g, "#15120f", [-w * 0.55, -h * 0.5], [w * 0.55, -h * 0.5], [w * 0.55, h * 0.5], [-w * 0.55, h * 0.5]);
    brand(g, i, 0, 0, h);
  }
  const e = { c, w, W, H };
  // Erst merken, wenn die Schriften wirklich da sind
  if (document.fonts?.status !== "loading") stamps.set(key, e);
  return e;
}

/* ---------- Designs ---------- */
/* Zeichnen bekommt: g in Metern, K = {f, r: Radmitten, R: Radradius, d: Türmitte, A, B: Farben, n: Startnummer, rnd}.
   side: x = Länge (vorn positiv), y = Höhe; beide Seiten gespiegelt, Schrift bleibt lesbar (siehe T).
   top: x = Länge, y = Breite (links positiv). Schrift liest man auf der Haube von vorn (UP), auf dem Heck von hinten (AFT). */
const UP = Math.PI / 2, AFT = -Math.PI / 2;
const plateNo = (g, T, n, x, y, r, ink = "#111", bg = "#fff", rot = 0) => {
  if (!n) return;
  g.fillStyle = bg;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = r * 0.07;
  g.beginPath();
  g.arc(x, y, r * 0.9, 0, 7);
  g.stroke();
  T(() => word(g, n, 0, -r * 0.04, r * 1.15, { fill: ink, rot, max: r * 1.5 }), x, y);
};
/* Markenreihe unten am Schweller und über den Radläufen: gehört zu jedem Design */
function sponsors(g, T, K, o = {}) {
  const a = K.r + K.R + 0.12, b = K.f - K.R - 0.12, list = o.list || [0, 4, 8, 2, 14, 10], h = o.h || 0.085;
  let w = 0;
  const pick = [];
  for (const i of list) {
    const q = widthOf(g, i, h) + 0.045;
    if (w + q > b - a) break;
    pick.push([i, q]);
    w += q;
  }
  const gap = (b - a - w) / Math.max(1, pick.length);
  let x = b;
  for (const [i, q] of pick) {
    T(() => brand(g, i, 0, 0, h, 0, o.mono), x - (q + gap) / 2, o.y || 0.33);
    x -= q + gap;
  }
  T(() => brand(g, o.fender ?? 1, 0, 0, 0.1, 0, o.mono), K.f + 0.02, K.R * 2 + 0.115);
  T(() => brand(g, o.quarter ?? 5, 0, 0, 0.11, 0, o.mono), K.r - 0.04, K.R * 2 + 0.16);
  T(() => brand(g, o.nose ?? 6, 0, 0, 0.085, 0, o.mono), K.f + K.R + 0.23, 0.47);
  T(() => brand(g, o.tail ?? 11, 0, 0, 0.085, 0, o.mono), K.r - K.R - 0.24, 0.5);
}
const hood = (g, K, list, y = 0.46) => list.forEach((i, k) => brand(g, i, 1.62 - Math.floor(k / 2) * 0.17, k % 2 ? -y : y, 0.1, UP));

const ART = {
  // Nur Aufkleber auf der Wagenfarbe
  sticker: {
    side(g, T, K) {
      sponsors(g, T, K, { h: 0.095 });
      T(() => brand(g, 15, 0, 0, 0.17), K.d, 0.6);
      T(() => seal(g, 1, 0, 0, 0.085), K.d - 0.52, 0.72);
      T(() => seal(g, 0, 0, 0, 0.07), K.d + 0.5, 0.48);
      plateNo(g, T, K.n, K.d - 0.42, 0.47, 0.11);
    },
    top(g, K) {
      hood(g, K, [0, 3, 8, 12, 2, 9]);
      brand(g, 15, 1.15, 0, 0.2, UP);
      brand(g, 14, -1.78, 0, 0.12, AFT);
    },
  },
  // Pinselstriche quer über die Seite
  kaze: {
    side(g, T, K) {
      brush(g, K.rnd, K.B, K.r - 0.95, 0.98, K.f - 0.25, 0.32, 0.5);
      brush(g, K.rnd, K.A, K.r - 0.9, 0.86, K.f + 0.1, 0.2, 0.36);
      brush(g, K.rnd, K.A, K.r - 0.3, 1.1, K.f + 0.65, 0.62, 0.1);
      T(() => word(g, "疾風", 0, 0, 0.4, { font: `900 100px ${JP}`, fill: "#fff", line: "#14100e" }), K.d, 0.62);
      sponsors(g, T, K);
    },
    top(g, K) {
      brush(g, K.rnd, K.B, -2.3, 0.5, 2.2, -0.3, 0.5);
      brush(g, K.rnd, K.A, -2.3, 0.35, 2.3, -0.5, 0.34);
      word(g, "風", 1.2, 0, 0.62, { font: `900 100px ${JP}`, fill: "#fff", line: "#14100e", rot: UP });
      hood(g, K, [0, 3, 8, 12], 0.5);
      word(g, K.n, -0.45, 0, 0.5, { fill: "#fff", line: "#14100e", rot: UP });
    },
  },
  // Aufgehende Sonne
  nippon: {
    side(g, T, K) {
      rays(g, K.A, K.r + 0.1, 0.42, 15, 6, 0.12);
      g.fillStyle = K.B;
      g.beginPath();
      g.arc(K.r + 0.1, 0.42, 0.62, 0, 7);
      g.fill();
      g.fillStyle = K.A;
      g.beginPath();
      g.arc(K.r + 0.1, 0.42, 0.55, 0, 7);
      g.fill();
      plateNo(g, T, K.n, K.d + 0.12, 0.6, 0.2);
      sponsors(g, T, K, { list: [4, 0, 8, 2, 12] });
    },
    top(g, K) {
      rays(g, K.A, 0.95, 0, 15, 6, 0.1);
      g.fillStyle = K.B;
      g.beginPath();
      g.arc(0.95, 0, 0.45, 0, 7);
      g.fill();
      g.fillStyle = K.A;
      g.beginPath();
      g.arc(0.95, 0, 0.39, 0, 7);
      g.fill();
      word(g, "走", 0.95, 0, 0.3, { font: `900 100px ${JP}`, fill: "#fff", rot: UP });
      hood(g, K, [4, 0], 0.48);
      brand(g, 15, -1.8, 0, 0.13, AFT);
    },
  },
  // Kirschblüten
  sakura: {
    side(g, T, K) {
      const l = g.createLinearGradient(K.r - 0.8, 0, K.f + 0.3, 0);
      l.addColorStop(0, K.A);
      l.addColorStop(0.45, K.A);
      l.addColorStop(1, K.A + "00");
      g.fillStyle = l;
      g.beginPath();
      g.moveTo(-2.4, 0);
      g.lineTo(-2.4, 1.5);
      g.bezierCurveTo(K.d, 1.3, K.d + 0.2, 0.55, K.f + 0.5, 0.2);
      g.lineTo(K.f, 0);
      g.fill();
      g.strokeStyle = "#3a1d1c";
      g.lineCap = "round";
      for (const [w, ...p] of [[0.035, -2.3, 0.6, K.r + 0.5, 1.05, K.d - 0.2, 0.5, K.f - 0.3, 0.75], [0.018, K.r + 0.35, 0.83, K.d - 0.3, 0.95, K.d, 0.85, K.d + 0.35, 0.95], [0.018, K.r + 0.7, 0.75, K.d - 0.3, 0.5, K.d, 0.4, K.d + 0.2, 0.36]]) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.bezierCurveTo(...p.slice(2));
        g.stroke();
      }
      for (let i = 0; i < 34; i++) {
        const t = K.rnd(), x = -2.2 + t * (K.f + 2), y = 0.72 + Math.sin(t * 7) * 0.12 + (K.rnd() - 0.5) * 0.5;
        blossom(g, x, y, 0.055 + K.rnd() * 0.06, K.rnd() * 6, i % 3 ? "#ffe3ec" : K.B, "#d8487a");
      }
      for (let i = 0; i < 40; i++) petal(g, K.rnd() * 4.2 - 1.9, 0.2 + K.rnd() * 0.8, 0.03 + K.rnd() * 0.02, K.rnd() * 6, i % 2 ? "#ffd0de" : K.B);
      T(() => word(g, "夜桜", 0, 0, 0.3, { font: `900 100px ${JP}`, fill: "#fff", line: "#7c1f44" }), K.f - K.R - 0.42, 0.56);
      sponsors(g, T, K, { list: [7, 8, 12, 3], quarter: 7, fender: 5 });
    },
    top(g, K) {
      const l = g.createLinearGradient(-2.3, 0, 1.6, 0);
      l.addColorStop(0, K.A);
      l.addColorStop(1, K.A + "00");
      g.fillStyle = l;
      g.fillRect(-2.4, -0.9, 4.2, 1.8);
      for (let i = 0; i < 46; i++) blossom(g, -2.2 + K.rnd() * 3.8, (K.rnd() - 0.5) * 1.5, 0.05 + K.rnd() * 0.07, K.rnd() * 6, i % 3 ? "#ffe3ec" : K.B, "#d8487a");
      for (let i = 0; i < 50; i++) petal(g, -2 + K.rnd() * 4.1, (K.rnd() - 0.5) * 1.6, 0.03, K.rnd() * 6, "#ffd0de");
      word(g, "桜", 1.2, 0, 0.5, { font: `900 100px ${JP}`, fill: "#fff", line: "#7c1f44", rot: UP });
    },
  },
  // Schräge Blöcke wie ein Werksteam
  team: {
    side(g, T, K) {
      const s = (x, w, c) => poly(g, c, [x, 0], [x + w, 0], [x + w - 0.75, 1.5], [x - 0.75, 1.5]);
      s(-3, 3 + K.d + 0.35, K.A);
      s(K.d + 0.4, 0.09, K.B);
      s(K.d + 0.55, 0.06, K.B);
      s(K.d + 0.66, 0.035, K.A);
      g.save();
      g.beginPath();
      g.rect(-2.4, 0, K.r + 2.4 + 0.2, 1.5);
      g.clip();
      checker(g, K.B, -2.5, 0.2, 14, 8, 0.11);
      g.restore();
      plateNo(g, T, K.n, K.d - 0.12, 0.6, 0.215);
      T(() => brand(g, 15, 0, 0, 0.14), K.d + 0.62, 0.8);
      sponsors(g, T, K, { list: [2, 0, 10, 8, 4, 14] });
    },
    top(g, K) {
      g.fillStyle = K.A;
      g.fillRect(-2.4, -0.9, 2.9, 1.8);
      poly(g, K.A, [0.5, -0.9], [0.5, 0.9], [0.9, 0.9], [2.1, 0], [0.9, -0.9]);
      for (const [x, w] of [[0.12, 0.1], [0.3, 0.05]]) poly(g, K.B, [0.9 + x, 0.9], [0.9 + x + w, 0.9], [2.1 + x + w, 0], [0.9 + x + w, -0.9], [0.9 + x, -0.9], [2.1 + x, 0]);
      checker(g, K.B, -2.4, -0.88, 5, 16, 0.11);
      plateNo(g, (f, x, y) => (g.save(), g.translate(x, y), f(), g.restore()), K.n, -0.45, 0, 0.3, "#111", "#fff", UP);
      brand(g, 15, 1.2, 0, 0.18, UP);
      hood(g, K, [2, 0, 10, 8], 0.55);
    },
  },
  // Wellen
  nami: {
    side(g, T, K) {
      g.save();
      g.beginPath();
      g.moveTo(-2.4, 0);
      g.lineTo(-2.4, 0.95);
      g.bezierCurveTo(K.r + 0.4, 1.05, K.d - 0.2, 0.3, K.d + 0.5, 0.5);
      g.bezierCurveTo(K.f - 0.2, 0.7, K.f, 0.4, 2.4, 0.42);
      g.lineTo(2.4, 0);
      g.clip();
      waves(g, K.A, K.B, -2.5, 0, 2.5, 1.1, 0.16);
      g.restore();
      T(() => word(g, "波乗り", 0, 0, 0.21, { font: `900 100px ${JP}`, fill: "#fff", line: "#0a1a33" }), K.d + 0.22, 0.72);
      sponsors(g, T, K, { list: [8, 12, 3, 5], quarter: 12, tail: 9 });
    },
    top(g, K) {
      g.save();
      g.beginPath();
      g.moveTo(-2.4, -0.9);
      g.lineTo(-2.4, 0.9);
      g.lineTo(0.9, 0.9);
      g.bezierCurveTo(1.6, 0.4, 0.8, -0.2, 2.1, -0.9);
      g.clip();
      waves(g, K.A, K.B, -2.5, -1, 2.4, 1, 0.2);
      g.restore();
      word(g, "波", 1.35, 0.28, 0.4, { font: `900 100px ${JP}`, fill: "#fff", line: "#0a1a33", rot: UP });
      hood(g, K, [8, 12], 0.5);
    },
  },
  // Nachtlinien: Streifen aus Licht mit Schrift
  shuto: {
    side(g, T, K) {
      poly(g, "#100e16", [-2.4, 0], [2.4, 0], [2.4, 0.36], [K.f - 0.35, 0.44], [K.d, 0.62], [K.r, 0.8], [-2.4, 0.84]);
      const line = (o, w, c) => {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(2.4, 0.36 + o);
        for (const [x, y] of [[K.f - 0.35, 0.44], [K.d, 0.62], [K.r, 0.8], [-2.4, 0.84]]) g.lineTo(x, y + o);
        g.stroke();
      };
      line(0.02, 0.035, K.A);
      line(-0.045, 0.02, K.B);
      line(-0.085, 0.01, K.A);
      T(() => word(g, "首都高", 0, 0, 0.26, { font: `900 100px ${JP}`, fill: K.A }), K.d - 0.32, 0.46);
      T(() => word(g, "MIDNIGHT RUN", 0, 0, 0.05, { font: `700 100px ${MONO}`, fill: K.B }), K.d + 0.42, 0.4);
      sponsors(g, T, K, { mono: "#fff", list: [0, 8, 4, 12], y: 0.27, h: 0.07 });
    },
    top(g, K) {
      for (const [y, w, c] of [[0.3, 0.2, "#100e16"], [0.3, 0.025, K.A], [0.36, 0.012, K.B], [0.24, 0.012, K.B]]) {
        g.fillStyle = c;
        g.fillRect(-2.4, y - w / 2, 4.8, w);
      }
      word(g, "夜", 1.25, -0.25, 0.42, { font: `900 100px ${JP}`, fill: K.A, line: "#100e16", rot: UP });
      hood(g, K, [7], 0.5);
      word(g, K.n, -0.45, -0.2, 0.42, { fill: K.A, line: "#100e16", rot: UP });
    },
  },
  // Alles voll
  bomb: {
    side(g, T, K, right) {
      g.fillStyle = "#15120f";
      g.fillRect(-2.4, 0, 4.8, 1.5);
      // Gespiegelt gezeichnete Schrift wäre unlesbar: die rechte Seite bekommt ihre eigene Streuung
      T(() => bomb(g, right ? 4711 : 815, -2.5, 0.05, 2.5, 1.45, 0.16), 0, 0);
      plateNo(g, T, K.n, K.d, 0.6, 0.2);
    },
    top(g) {
      g.fillStyle = "#15120f";
      g.fillRect(-2.4, -0.9, 4.8, 1.8);
      g.save();
      g.rotate(UP);
      bomb(g, 1234, -1, -2.5, 1, 2.5, 0.17);
      g.restore();
    },
  },
};

/* Ecken einer Flamme, von vorn nach hinten züngelnd */
function flame(g, fill, x, y, s, rnd, n = 6) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x, y - 0.45 * s);
  g.lineTo(x, y + 0.45 * s);
  for (let i = 0; i < n; i++) {
    const a = y + (0.45 - (i / n) * 0.9) * s, b = y + (0.45 - ((i + 1) / n) * 0.9) * s, L = (0.75 + rnd() * 0.75) * s * (1.5 - Math.abs(i / (n - 1) - 0.5));
    g.bezierCurveTo(x - L * 0.45, a + 0.05 * s, x - L * 0.6, a - 0.1 * s, x - L, (a + b) / 2 + 0.09 * s);
    g.bezierCurveTo(x - L * 0.62, b, x - L * 0.3, b - 0.05 * s, x - 0.22 * s, b);
  }
  g.fill();
}
/* Tarnflecken: harte, eckige Felder in drei Tönen */
function camo(g, rnd, colors, x0, y0, x1, y1, s) {
  for (const c of colors)
    for (let i = 0; i < ((x1 - x0) * (y1 - y0)) / (s * s * 1.1); i++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), n = 7, p = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, q = s * (0.35 + rnd() * 0.65);
        p.push([x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q * 0.7]);
      }
      poly(g, c, ...p);
    }
}
Object.assign(ART, {
  // Zweifarbig wie am Bergpass: unten dunkel, oben hell
  panda: {
    side(g, T, K) {
      g.fillStyle = K.A;
      g.fillRect(-2.4, 0, 4.8, 0.5);
      g.fillStyle = K.B;
      g.fillRect(-2.4, 0.515, 4.8, 0.012);
      T(() => word(g, "峠スペシャル", 0, 0, 0.12, { font: `900 100px ${JP}`, fill: K.B }), K.d, 0.4);
      if (K.n) T(() => word(g, K.n, 0, 0, 0.11, { fill: K.B, skew: 0.15 }), K.r - K.R - 0.22, 0.42);
    },
    top(g, K) {
      g.fillStyle = K.A;
      g.fillRect(0.75, -0.62, 1.3, 1.24);
    },
  },
  // Zwei breite Streifen von vorn bis hinten
  streifen: {
    side(g, T, K) {
      g.fillStyle = K.A;
      g.fillRect(-2.4, 0.22, 4.8, 0.1);
      g.fillStyle = K.B;
      g.fillRect(-2.4, 0.2, 4.8, 0.012);
      g.fillRect(-2.4, 0.33, 4.8, 0.012);
      plateNo(g, T, K.n, K.d, 0.62, 0.2);
    },
    top(g, K) {
      for (const y of [-0.21, 0.21]) {
        g.fillStyle = K.A;
        g.fillRect(-2.4, y - 0.13, 4.8, 0.26);
        g.fillStyle = K.B;
        g.fillRect(-2.4, y + (y > 0 ? 0.15 : -0.165), 4.8, 0.015);
      }
    },
  },
  flammen: {
    side(g, T, K) {
      flame(g, K.B, 2.45, 0.52, 1.5, dice(5), 7);
      flame(g, K.A, 2.45, 0.5, 1.28, dice(5), 7);
      plateNo(g, T, K.n, K.d - 0.35, 0.62, 0.17);
    },
    top(g, K) {
      flame(g, K.B, 2.4, 0, 1.9, dice(8), 8);
      flame(g, K.A, 2.4, 0, 1.66, dice(8), 8);
    },
  },
  camo: {
    side(g, T, K, right) {
      g.fillStyle = K.A;
      g.fillRect(-2.4, 0, 4.8, 1.5);
      camo(g, dice(right ? 31 : 17), [K.B, "#15140f", K.A], -2.5, 0, 2.5, 1.5, 0.26);
      plateNo(g, T, K.n, K.d, 0.62, 0.19);
    },
    top(g, K) {
      g.fillStyle = K.A;
      g.fillRect(-2.4, -0.9, 4.8, 1.8);
      camo(g, dice(23), [K.B, "#15140f", K.A], -2.5, -1, 2.5, 1, 0.28);
    },
  },
});

/* Standardfarben je Design, wenn nichts eingestellt ist */
export const LIV_COLORS = { sticker: ["#e8452a", "#ffffff"], kaze: ["#e8452a", "#15120f"], nippon: ["#e8452a", "#ffd9a0"], sakura: ["#e65c93", "#ff9dc0"], team: ["#1238a8", "#ffd21a"], nami: ["#1c5cc4", "#f2f6fb"], shuto: ["#ff5fb2", "#33d6ff"], bomb: ["#e8452a", "#ffffff"], panda: ["#141416", "#e8e4da"], streifen: ["#f2f2ee", "#e8452a"], flammen: ["#ff7a18", "#ffd21a"], camo: ["#5d6340", "#8f8a62"] };

export const colorsOf = (l) => {
  const D = LIV_COLORS[l.liv] || LIV_COLORS.kaze;
  return [l.livA || D[0], l.livB || D[1]];
};
const keyOf = (l, info, size) => [l.liv, ...colorsOf(l), l.livN, info.length, size].join("|");

const live = new Map();
/* Textur holen und wieder abgeben: gleiche Designs teilen sich eine */
export function livery(l, info, size = SIZE) {
  const key = keyOf(l, info, size);
  let e = live.get(key);
  if (!e) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    paint(c.getContext("2d"), l, info, size / SIZE);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    live.set(key, (e = { t, key, n: 0 }));
  }
  e.n++;
  // Zuletzt gebrauchte stehen hinten
  live.delete(key);
  live.set(key, e);
  return e;
}
/* Abgelegte Designs bleiben kurz liegen: beim Durchsehen muss nichts doppelt gezeichnet werden. Nur die ältesten gehen. */
const SPARE = 3;
export function dropLivery(e) {
  if (!e) return;
  e.n--;
  const idle = [...live.values()].filter((x) => x.n <= 0);
  for (const x of idle.slice(0, Math.max(0, idle.length - SPARE))) live.delete(x.key), x.t.dispose(), (x.t.image.width = x.t.image.height = 0);
}

function paint(g, l, info, k) {
  const W = info.wheels, art = ART[l.liv], [A, B] = colorsOf(l);
  if (!art) return;
  const K = { f: W.f.z, r: W.r.z, R: Math.max(W.f.r, W.r.r), A, B, n: l.livN };
  K.d = (K.f + K.r) / 2 - 0.12;
  g.scale(k, k);
  for (const right of [false, true]) {
    g.save();
    g.beginPath();
    g.rect(0, right ? ROW : 0, SIZE, ROW);
    g.clip();
    // Linke Seite: vorn ist links im Bild. Rechte Seite gespiegelt
    g.translate(SIZE / 2, (right ? 2 : 1) * ROW);
    g.scale(right ? PX : -PX, -PX);
    const T = (f, x, y) => {
      g.save();
      g.translate(x, y);
      if (!right) g.scale(-1, 1);
      f();
      g.restore();
    };
    K.rnd = dice(77);
    art.side(g, T, K, right);
    g.restore();
  }
  g.save();
  g.beginPath();
  g.rect(0, ROW * 2, SIZE, SIZE - ROW * 2);
  g.clip();
  g.translate(SIZE / 2, ROW * 2 + (SIZE - ROW * 2) / 2);
  g.scale(PX, -PX);
  K.rnd = dice(99);
  art.top(g, K);
  g.restore();
}

/* Lack so erweitern, dass er das Design trägt. U = { uLiv: {value: Textur}, uLivOn: {value: 0|1} } */
const HALF = ((SIZE - ROW * 2) / SIZE).toFixed(5), STRIP = (ROW / SIZE).toFixed(5);
export function wrapPaint(m, U) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aOff; varying vec3 vLP,vLN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLP=position+aOff; vLN=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uLiv; varying vec3 vLP,vLN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        { vec3 n=abs(normalize(vLN)); bool side=n.x>.5&&n.x>n.z*.8;
          float y=clamp(vLP.y/${HIGH.toFixed(2)},.004,.996), z=vLP.z/${LEN.toFixed(2)};
          // Beide Lagen immer lesen: Ableitungen bleiben auch an der Kante zwischen ihnen gültig
          vec2 a=vLP.x>0.?vec2(.5-z,1.-${STRIP}*(1.-y)):vec2(.5+z,1.-${STRIP}*(2.-y));
          vec2 b=vec2(.5+z,${HALF}*(.5+clamp(vLP.x/${((SIZE - ROW * 2) / PX).toFixed(4)},-.498,.498)));
          vec4 c=side?textureGrad(uLiv,a,dFdx(a),dFdy(a)):textureGrad(uLiv,b,dFdx(b),dFdy(b));
          diffuseColor.rgb=mix(diffuseColor.rgb,c.rgb,c.a); }`);
  };
  m.customProgramCacheKey = () => "livery1";
}
export function unwrapPaint(m) {
  m.onBeforeCompile = () => {};
  m.customProgramCacheKey = () => "";
}
