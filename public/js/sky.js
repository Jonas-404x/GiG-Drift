/* Tageszeit: welche Farben Himmel, Sonne, Dunst und Schatten um eine bestimmte Uhrzeit haben.
   Ohne Uhrzeit gilt die Stimmung der Strecke (MOODS), mit Uhrzeit wird zwischen Stützpunkten gemischt. */
import * as THREE from "three";

export const MOODS = {
  city: { fog: 0x161029, density: 0.0034, top: "#05040d", mid: "#1b1440", low: "#7a2c64", glow: "#ff6a8a", sun: 0x9db4ff, sunI: 1.1, hemi: [0x5a5fa8, 0x1a1420, 1.15], ground: 0x17151c, exposure: 1.05, envI: 0.85, night: 1, lit: 1, hour: 22, dir: [-0.45, 0.9, 0.35] },
  mountain: { fog: 0x6f5a7e, density: 0.0021, top: "#22305f", mid: "#8a6a9c", low: "#f7a878", glow: "#ffd9a0", sun: 0xffc59a, sunI: 2.6, hemi: [0x98a3d8, 0x3a3b2c, 1.5], ground: 0x3c4a2e, exposure: 1.0, envI: 0.75, night: 0, lit: 1, hour: 18.5, dir: [0.62, 0.42, 0.66] },
  dusk: { fog: 0xa08a96, density: 0.0012, top: "#1d2f63", mid: "#6a6ea6", low: "#f3a67c", glow: "#ffd79a", sun: 0xffb47c, sunI: 3, hemi: [0xb4c0ea, 0x5a4a44, 1.7], ground: 0x55565a, exposure: 1.0, envI: 0.85, night: 0, lit: 1, hour: 18.5, dir: [0.62, 0.42, 0.66] },
};
export const TIMES = [[-1, "Strecke"], [7, "Morgen"], [13, "Mittag"], [18.5, "Abend"], [22, "Nacht"]];

// amb = wie hell alles ist, was sein Licht schon aufgemalt hat (Berge in der Ferne, Meer)
const NIGHT = { top: "#03050f", mid: "#0c1230", low: "#2a2450", glow: "#5a4272", fog: "#151527", sun: "#9db4ff", sunI: 0.95, sky: "#5663a6", earth: "#1c1a26", hemiI: 1.05, envI: 0.75, exposure: 1.06, lit: 1, night: 1, amb: 0.2, haze: 1.5, cloud: "#5a5c8c" };
const DAWN = { top: "#1b2c5c", mid: "#6c6a9c", low: "#f0a08c", glow: "#ffd0a4", fog: "#8d7f94", sun: "#ffb48a", sunI: 1.7, sky: "#a4aede", earth: "#4a4248", hemiI: 1.4, envI: 0.75, exposure: 1, lit: 0.9, night: 0.12, amb: 0.75, haze: 1.5, cloud: "#ffb4a0" };
const MORNING = { top: "#2f68b4", mid: "#86aed8", low: "#f3dcc0", glow: "#fff0d2", fog: "#b9c3cf", sun: "#ffe0b4", sunI: 3.3, sky: "#c4d8f4", earth: "#6a6258", hemiI: 1.8, envI: 0.9, exposure: 0.96, lit: 0, night: 0, amb: 1.12, haze: 1.15, cloud: "#ffffff" };
const NOON = { top: "#1f5cb0", mid: "#5f9bd8", low: "#c2dcec", glow: "#e2eef2", fog: "#b4cbdb", sun: "#fff6e6", sunI: 4, sky: "#cfe2fb", earth: "#77746a", hemiI: 2, envI: 0.95, exposure: 0.92, lit: 0, night: 0, amb: 1.25, haze: 0.8, cloud: "#ffffff" };
const GOLD = { top: "#2c4c92", mid: "#8c93bf", low: "#f9c48c", glow: "#ffe6b0", fog: "#b8a398", sun: "#ffc98a", sunI: 3.5, sky: "#bccbee", earth: "#64564a", hemiI: 1.75, envI: 0.88, exposure: 0.98, lit: 0.25, night: 0, amb: 1.08, haze: 1.1, cloud: "#ffd6b0" };
const DUSK = { top: "#1d2f63", mid: "#6a6ea6", low: "#f3a67c", glow: "#ffd79a", fog: "#a08a96", sun: "#ffb47c", sunI: 3, sky: "#b4c0ea", earth: "#5a4a44", hemiI: 1.7, envI: 0.85, exposure: 1, lit: 1, night: 0, amb: 1, haze: 1, cloud: "#ffbea0" };
const BLUE = { top: "#0b1437", mid: "#2c2f68", low: "#b0607a", glow: "#f09a7c", fog: "#453c5c", sun: "#b3a4e0", sunI: 1.2, sky: "#7c84c8", earth: "#332c3c", hemiI: 1.35, envI: 0.8, exposure: 1.03, lit: 1, night: 0.6, amb: 0.5, haze: 1.3, cloud: "#a0608c" };
const KEYS = [[0, NIGHT], [5, NIGHT], [6.2, DAWN], [7.2, MORNING], [10.5, NOON], [15, NOON], [17.4, GOLD], [18.5, DUSK], [19.6, BLUE], [21, NIGHT], [24, NIGHT]];

const A = new THREE.Color(), B = new THREE.Color();
export function lookAt(mood, hour = -1) {
  const M = MOODS[mood];
  if (!(hour >= 0)) return { ...M, amb: 1, plain: true };
  const h = hour % 24, i = KEYS.findIndex((k, n) => h <= KEYS[n + 1][0]), [h0, a] = KEYS[i], [h1, b] = KEYS[i + 1], raw = (h - h0) / (h1 - h0), t = raw * raw * (3 - 2 * raw), o = { hour: h };
  for (const k in a) o[k] = typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * t : "#" + A.set(a[k]).lerp(B.set(b[k]), t).getHexString();
  // Sonne zieht von Ost nach West, nachts steht der Mond; nie ganz flach, sonst liegt alles im Schatten
  const w = ((h - 6) / 13) * Math.PI, day = h > 6 && h < 19, up = day ? Math.max(0.3, Math.sin(w)) : 0.9;
  const d = new THREE.Vector3(day ? -Math.cos(w) * 0.85 : -0.45, up, day ? 0.5 : 0.35).normalize();
  // Laternen gehen nicht stufenlos an: früh am Abend und spät am Morgen springen sie um
  o.lit = o.lit > 0.45 ? 1 : 0;
  return { ...o, density: M.density * o.haze, hemi: [o.sky, o.earth, o.hemiI], ground: new THREE.Color(M.ground).multiplyScalar(0.5 + o.amb * 0.6).getHex(), dir: d.toArray() };
}
