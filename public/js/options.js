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
    ["map", "Minimap", "toggle"],
    ["path", "Route auf der Straße", "toggle"],
    ["mates", "Pfeil zu Mitfahrern", "toggle"],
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
  size: 1, map: true, path: true, mates: true, tacho: true, score: true, names: true, mph: false,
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
  hud: { size: o.size, map: o.map, mates: o.mates, tacho: o.tacho, score: o.score, mph: o.mph },
  time: o.time, smoke: o.smoke, strobes: o.strobes, names: o.names, path: o.path,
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
  // Verkehr
  ["Kiri '10", "DanielZhabotinsky", "none-7fd6e15785fa4aa9bfd6e31eb7c97ba6"],
  ["Kiri '86", "DanielZhabotinsky", "none-5c17c582ef9549798f694b660feea42a"],
  ["Milano '95", "DanielZhabotinsky", "none-122a22d210234596ad23623588d0d166"],
  ["Compact '07", "DanielZhabotinsky", "none-25c6874d173a4f6ca63e150bbd505686"],
  ["LCT 3000 '07", "DanielZhabotinsky", "none-3be03b6a43aa41898c9ca806b8787052"],
  ["Mitsubishi Minicab 2005", "own.guest", "none-0203f5e1bda44380914a2280e4d99689"],
  // Felgen
  ["TE37v MarkII", "Gaby4545", "none-044c3aaceecc46689daf3b52a6cd0fb1"],
  ["Work Equip 03 Wheel", "Juff22", "none-014a2475020b4d44b2fa8461d7a26c1a"],
  ["Work Meister S1 3P Wheel", "alexanderlyreo", "none-7205c04f3cb24a7dbdaf6a304fb31f21"],
  ["BBS LM", "Lexyc16", "none-93fbcf56ebab4be99f00b8b1246b6010"],
  ["Enkei Nt03+m Wheels", "flathat3d", "none-6d31c56557b945a5abd4015884461dc4"],
  ["Spoon SW388", "TinoD2", "none-069b86d4b4a2492e92eb3349805479f9"],
  ["Mugen M7", "TinoD2", "none-3efc6a0cb9cc44d9adf24e226991a261"],
  ["BBS RS16", "TinoD2", "none-4e50d45e5ff04d00927a50c150e088c1"],
  ["Enkei Riverge", "jonver87", "none-e6a0a56973f54bcbad02188ae6fe70f9"],
  ["[Free] Racing Car Wheel #01", "rprispil", "none-1fb3d9967a514050aa20cf36d20cbba1"],
];
