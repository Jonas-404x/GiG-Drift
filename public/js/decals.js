/* Gezeichnete Texturen fürs Tuning: Kennzeichen, Scheibenstreifen, Carbon, Titan, Unterbodenlicht */
import * as THREE from "three";
import { canvasTex } from "./world.js";

const JP = `"Yu Gothic UI","Yu Gothic","Hiragino Sans","Noto Sans JP",Meiryo,sans-serif`;
const once = (f) => {
  let t;
  return () => (t ??= f());
};
/* Text in eine feste Breite setzen, damit lange Orte und kurze Nummern gleich sauber sitzen */
function fit(g, text, x, y, w, font) {
  g.font = font;
  g.save();
  g.translate(x, y);
  g.scale(Math.min(1, w / g.measureText(text).width), 1);
  g.fillText(text, 0, 0);
  g.restore();
}
const STYLE = { jp: ["#f3f3ee", "#12512f"], kei: ["#f2c416", "#15130f"], biz: ["#14603a", "#f3f3ee"], black: ["#131316", "#f0c21c"] };
export function plateTex(l) {
  if (l.plate === "eu")
    return canvasTex(1000, 220, (g, w, h) => {
      g.fillStyle = "#f6f6f3";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#1a3f9c";
      g.fillRect(0, 0, 88, h);
      g.fillStyle = "#f4cf1f";
      for (let i = 0; i < 12; i++) {
        g.beginPath();
        g.arc(48 + Math.cos((i * Math.PI) / 6) * 25, 70 + Math.sin((i * Math.PI) / 6) * 25, 4, 0, 7);
        g.fill();
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#fff";
      g.font = `700 62px "IBM Plex Sans",sans-serif`;
      g.fillText("D", 48, 160);
      g.strokeStyle = "#16161a";
      g.lineWidth = 9;
      g.beginPath();
      g.roundRect(6, 6, w - 12, h - 12, 22);
      g.stroke();
      g.fillStyle = "#16161a";
      fit(g, l.pText || " ", 545, 118, 840, `600 172px "IBM Plex Mono",monospace`);
    });
  return canvasTex(660, 330, (g, w, h) => {
    const [bg, ink] = STYLE[l.plate] || STYLE.jp;
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(0,0,0,.28)";
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(8, 8, w - 16, h - 16, 20);
    g.stroke();
    g.fillStyle = "rgba(60,60,64,.75)";
    for (const x of [130, 530]) {
      g.beginPath();
      g.arc(x, 48, 13, 0, 7);
      g.fill();
    }
    g.fillStyle = ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, `${l.pArea} ${l.pClass}`, w / 2, 70, 330, `700 76px ${JP}`);
    fit(g, l.pKana, 62, 212, 76, `700 74px ${JP}`);
    // Wie in Japan: rechtsbündig, fehlende Stellen als Punkt, Strich nur bei vier Ziffern
    const n = l.pNum.replace(/^0+/, ""), s = n.padStart(4, "·");
    g.font = `600 178px "IBM Plex Sans",sans-serif`;
    [172, 290, 438, 556].forEach((x, i) => g.fillText(s[i], x, 216));
    if (n.length === 4) g.fillRect(345, 206, 38, 15);
  });
}
export const bannerTex = (text, color) => {
  const t = canvasTex(1536, 128, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    const c = new THREE.Color(color), light = c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.35;
    g.fillStyle = light ? "#15100e" : "#f8f1e6";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `900 100px ${JP}`;
    if ("letterSpacing" in g) g.letterSpacing = "34px";
    g.fillText(text, w / 2 + 17, h / 2 + 4);
  });
  // Die Abwicklung der Scheibe steht auf dem Kopf: Schrift um 180° drehen
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(-1, -1);
  t.anisotropy = 8;
  return t;
};
export const carbonTex = once(() => {
  // Köper: jeder Faden läuft über zwei und unter zwei
  const t = canvasTex(64, 64, (g) => {
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const over = (x + y) % 4 < 2, l = over ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8);
        for (const [p, c] of over ? [[0, "#17181b"], [0.5, "#44464c"], [1, "#17181b"]] : [[0, "#0c0d0f"], [0.5, "#232529"], [1, "#0c0d0f"]]) l.addColorStop(p, c);
        g.fillStyle = l;
        g.fillRect(x * 8, y * 8, 8, 8);
      }
  }, { repeat: [42, 42] });
  t.anisotropy = 8;
  return t;
});
export const titanTex = once(() => canvasTex(64, 512, (g, w, h) => {
  const l = g.createLinearGradient(0, 0, 0, h);
  for (const [p, c] of [[0, "#c9ccd1"], [0.45, "#cfcac0"], [0.62, "#d9a441"], [0.74, "#b5527e"], [0.85, "#4a4fc0"], [0.94, "#3f9fd8"], [1, "#9cc7d8"]]) l.addColorStop(p, c);
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
}));
export const glowTex = once(() => canvasTex(256, 448, (g, w, h) => {
  g.filter = "blur(26px)";
  g.strokeStyle = "rgba(255,255,255,.95)";
  g.lineWidth = 34;
  g.beginPath();
  g.roundRect(66, 70, w - 132, h - 140, 26);
  g.stroke();
  g.fillStyle = "rgba(255,255,255,.35)";
  g.fill();
  // Zum Rand hin ganz auslaufen lassen, sonst sieht man die Fläche als Rechteck
  g.filter = "none";
  g.globalCompositeOperation = "destination-in";
  for (const [x, y, n] of [[w, 0, w], [0, h, h]]) {
    const l = g.createLinearGradient(0, 0, x, y);
    for (let i = 0; i <= 16; i++) {
      const d = Math.min(i, 16 - i) / 16, e = Math.min(1, (d * n) / 84);
      l.addColorStop(i / 16, `rgba(0,0,0,${e * e * (3 - 2 * e)})`);
    }
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
  }
}));
