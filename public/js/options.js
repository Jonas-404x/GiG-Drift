/* Alle Einstellungen mit Standardwert und Bedienelement.
   Zeile: [Schlüssel, Name, Art, …]. Arten: toggle | range (min, max, Schritt, Anzeige) | pick ([[Wert, Name], …]) */
export const clock = (h) => (h < 0 ? "Wie die Strecke" : `${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} Uhr`);
const pct = (v) => Math.round(v * 100) + " %";
export const TABS = {
  grafik: ["Grafik", [
    ["quality", "Grafik-Preset", "pick", [["auto", "Automatisch"], ["potato", "Potato"], ["0", "Niedrig"], ["1", "Mittel"], ["2", "Hoch"]]],
    ["res", "Auflösung", "range", 0.5, 1, 0.05, pct],
    ["bloom", "Leuchten um Lichter", "toggle"],
    ["shadows", "Schatten", "toggle", "menu"],
    ["smoke", "Reifenqualm", "range", 0.2, 1, 0.1, pct, "menu"],
    ["strobes", "Blitzer anzeigen", "toggle"],
    ["fps", "Bildrate anzeigen", "toggle"],
  ]],
  zeit: ["Uhrzeit", [["time", "Uhrzeit", "time", -1, 24, 0.25, clock]]],
  sound: ["Sound", [
    ["volume", "Gesamt", "range", 0, 1, 0.05, pct],
    ["engine", "Motor und Turbo", "range", 0, 1.5, 0.05, pct],
    ["tyres", "Reifen", "range", 0, 1.5, 0.05, pct],
    ["effects", "Wind und Stöße", "range", 0, 1.5, 0.05, pct],
    ["clicks", "Menügeräusche", "range", 0, 1, 0.05, pct],
    ["music", "Musik im Menü", "range", 0, 1, 0.05, pct],
    ["drive", "Musik beim Fahren", "range", 0, 1, 0.05, pct],
  ]],
  steuerung: ["Steuerung", [
    ["steer", "Lenkung mit Tasten", "range", 0.5, 1.6, 0.1, pct],
    ["dead", "Totzone am Gamepad", "range", 0.02, 0.3, 0.01, pct],
    ["vib", "Vibration", "toggle"],
  ]],
  kamera: ["Kamera", [
    ["camera", "Ansicht", "pick", [[0, "Nah"], [1, "Weit"], [2, "Haube"], [3, "Cockpit"]]],
    ["fov", "Sichtfeld", "range", -10, 20, 1, (v) => (v > 0 ? "+" : "") + v + "°"],
    ["dist", "Abstand", "range", -1, 4, 0.25, (v) => (v > 0 ? "+" : "") + String(v).replace(".", ",") + " m"],
    ["shake", "Wackeln", "range", 0, 1.5, 0.1, pct],
    ["look", "Maus beim Fahren", "range", 0.2, 2, 0.1, pct],
    ["garage", "Maus in der Garage", "range", 0.4, 2, 0.1, pct],
    ["invert", "Hoch und runter tauschen", "toggle"],
    ["wait", "Kamera kehrt zurück nach", "range", 0.4, 6, 0.2, (v) => String(v).replace(".", ",") + " s"],
  ]],
  anzeige: ["Anzeige", [
    ["size", "Größe", "range", 0.7, 1.4, 0.05, pct],
    ["tacho", "Tacho", "toggle"],
    ["map", "Streckenkarte", "toggle"],
    ["score", "Punkte", "toggle"],
    ["names", "Namen über Autos", "toggle", "menu"],
    ["mph", "Meilen statt Kilometer", "toggle"],
  ]],
  spiel: ["Spiel", []],
};
export const DEFAULT_OPT = {
  quality: "auto", res: 1, bloom: true, shadows: true, smoke: 1, strobes: true, fps: false, time: -1,
  volume: 0.8, engine: 1, tyres: 1, effects: 1, clicks: 1, music: 0.6, drive: 0,
  steer: 1, dead: 0.09, vib: true,
  camera: 0, fov: 0, dist: 0, shake: 1, look: 1, garage: 1, invert: false, wait: 1.4,
  size: 1, map: true, tacho: true, score: true, names: true, mph: false,
};
const ROW = Object.fromEntries(Object.values(TABS).flatMap(([, l]) => l.map((r) => [r[0], r])));
/* Gespeichertes übernehmen, soweit es zur Einstellung passt */
export function readOpt(s) {
  const o = { ...DEFAULT_OPT };
  for (const k in o) {
    const v = k === "quality" && typeof s?.[k] === "number" ? String(s[k]) : s?.[k], r = ROW[k];
    if (r[2] === "toggle" ? typeof v === "boolean" : r[2] === "pick" ? r[3].some((e) => e[0] === v) : typeof v === "number" && v >= r[3] && v <= r[4]) o[k] = v;
  }
  return o;
}
export function selectQuality(options, value) {
  if (!ROW.quality[3].some(([key]) => key === value)) return;
  options.quality = value;
  // Ein früherer 50-%-Regler darf ein frisch gewähltes Preset nicht unscharf lassen.
  options.res = 1;
}
/* Form, die die Fahrt erwartet */
export const raceOpt = (o) => ({
  cam: { fov: o.fov, dist: o.dist, shake: o.shake, look: o.look, invert: o.invert, wait: o.wait },
  hud: { size: o.size, map: o.map, tacho: o.tacho, score: o.score, mph: o.mph },
  time: o.time, smoke: o.smoke, strobes: o.strobes, names: o.names,
});
/* Quellen der Modelle: CC BY verlangt die Nennung im Spiel */
export const CREDITS = [
  ["Nissan S15 Drift [FREE]", "autoNgraphic", "nissan-s15-drift-free-18348c1698f74d9db1497a791bd21a2f"],
  ["Nissan 180sx [FREE]", "autoNgraphic", "none-b37cea6e8a864a2aa602934ddb0e6ff0"],
  ["Toyota AE86 Sprinter Trueno Zenki", "Martin Trafas", "none-a5737bf3cc9b4179a6e5ebe173ff70d9"],
  ["Mazda RX-7", "wallon", "none-45cb02e634ed477a9a04bb19813443f2"],
  ["GTR-r34", "ARjun.JS", "gtr-r34-f040d64eefbb41fc9766aef2fd1f0f0a"],
  ["BMW M3 E46", "mmcworks", "none-f1b00ff37d504629b10031da32bc7497"],
  ["Lamborghini Centenario LP-770 Interior SDC", "Lambo_SC04", "none-d679af35b5694301a185c7454a700c73"],
];
