/* GIG-DRIFT: was sich an einem Auto einstellen lässt. Dieselbe Prüfung im Browser und auf dem Server,
   damit online nur gültige Werte bei den anderen ankommen. Fehlt ein Feld, gilt der Serienzustand. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GiGDriftTune = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  // Felgen: erst die der Autos, dann die Zubehörfelgen
  const CARS = ["s15", "sx180", "ae86", "rx7", "r34", "m3", "lp770"];
  const RIMS = [["sechs", "Sechsspeiche"], ["tief5", "Fünfstern tief"], ["gitter", "Kreuzspeiche"], ["netz", "Netz tief"], ["stern", "Achtstern"], ["fuenf", "Fünfstern"], ["renn7", "Siebenloch"], ["zehn", "Zehnspeiche"], ["zwanzig", "Zwölfspeiche"], ["retro4", "Vierstern"]];
  // Designs (Folien): gezeichnet in livery.js
  const LIV = [["", "Ohne"], ["sticker", "Nur Aufkleber"], ["kaze", "Sturm"], ["nippon", "Sonne"], ["sakura", "Nachtkirsche"], ["team", "Werksteam"], ["nami", "Welle"], ["shuto", "Nachtlinie"], ["bomb", "Stickerbombe"], ["panda", "Panda"], ["streifen", "Rennstreifen"], ["flammen", "Flammen"], ["camo", "Tarnmuster"]];
  const WHEELS = ["orig", ...CARS, ...RIMS.map((e) => e[0])];
  /* Anbauteile je Auto: Feld -> [Name, [[Wert, Name], …]], der erste Wert ist immer „nichts verändert“.
     Die Formen stecken in models/<auto>_parts.glb, gebaut von blender/car_parts.py */
  const NONE = ["", "Ohne"], STOCK = ["", "Serie"], LIDS = [["", "Wagenfarbe"], ["carbon", "Carbon"]];
  const kit = ({ hood, trunk, low = true, louver = true, stock, arch, exhaust }) => ({
    ...(hood && { hood: ["Motorhaube", LIDS] }),
    ...(trunk && { trunk: ["Heckklappe", LIDS] }),
    ...(low && { front: ["Frontlippe", [NONE, ["front_lip", "Lippe"], ["front_race", "Splitter"]]] }),
    canards: ["Canards", [NONE, ["canards", "Doppelt"]]],
    ...(low && { flare: ["Verbreiterung", [NONE, ["flares", "Genietet"]]] }),
    side: ["Seitenschweller", [NONE, ["side_blade", "Klinge"]]],
    roof: ["Dach", [NONE, ["roof_scoop", "Lufthutze"], ["roof_rack", "Dachkorb"]]],
    ...(louver && { louver: ["Heckscheibe", [NONE, ["louver", "Lamellen"]]] }),
    wing: ["Heckflügel", [...(stock ? [STOCK, ["none", "Ohne"]] : [NONE]), ...(low ? [["wing_duck", "Entenbürzel"]] : []), ...(arch ? [["wing_arch", "Bogen"]] : []), ["wing_gt", "GT-Flügel"], ["wing_swan", "Schwanenhals"]]],
    ...(low && { rear: ["Diffusor", [NONE, ["diffuser", "Finnen"]]] }),
    ...(exhaust && { exhaust: ["Auspuff", [STOCK, ...(exhaust > 1 ? [["exhaust_twin", "Doppelrohr"]] : []), ["exhaust_cannon", "Kanone"]]] }),
    tow: ["Abschlepphaken", [NONE, ["tow_hook", "Ring"]]],
    banner: ["Scheibenstreifen", [NONE, ["走り屋", "走り屋"], ["夜走り", "夜走り"], ["ドリフト", "ドリフト"], ["極", "極"], ["峠", "峠"], ["GIG-DRIFT", "GIG-DRIFT"]]],
  });
  const PARTS = {
    s15: kit({ arch: true, exhaust: 2 }),
    sx180: kit({ hood: true, trunk: true, stock: true, exhaust: 2 }),
    ae86: kit({ trunk: true, exhaust: 2 }),
    rx7: kit({ trunk: true, louver: false, stock: true, exhaust: 2 }),
    // Im Original mit Carbonhaube, Splitter und Flügel: hier Serie, alles zum Selberanbauen
    r34: kit({ hood: true, exhaust: 1 }),
    m3: kit({ hood: true, trunk: true, exhaust: 2 }),
    lp770: kit({ low: false, louver: false, stock: true }),
  };
  const TURBO = ["s15", "sx180", "rx7", "r34"];
  /* Einstellungen, die es an jedem Auto gibt. Der leere Wert ist immer die Serie. */
  const MORE = {
    rimF: ["Oberfläche", [["", "Glänzend"], ["matt", "Matt"], ["chrome", "Chrom"]]],
    letter: ["Reifenflanke", [["", "Schwarz"], ["white", "Schrift weiß"], ["yellow", "Schrift gelb"], ["red", "Schrift rot"], ["ring", "Weißwand"], ["redline", "Roter Ring"]]],
    tint: ["Scheiben", [["", "Klar"], ["light", "Leicht getönt"], ["dark", "Dunkel"], ["limo", "Schwarz"], ["blue", "Blau"], ["gold", "Gold verspiegelt"], ["neo", "Chamäleon"]]],
    steer: ["Lenkrad", [["", "Serie"], ["dish", "Tiefe Schüssel"], ["wood", "Holzkranz"], ["race", "Abgeflacht"], ["drift", "Wildleder"], ["spoke4", "Vierspeiche"]]],
    lightC: ["Scheinwerfer", [["", "Weiß"], ["warm", "Halogen"], ["yellow", "Gelb"], ["ice", "Eisblau"], ["violet", "Violett"], ["green", "Grün"]]],
    tail: ["Rückleuchten", [["", "Serie"], ["smoke", "Abgedunkelt"], ["black", "Schwarz"]]],
    bov: ["Lader", [["", "Serie"], ["flutter", "Stututu"], ["vent", "Abblasventil"], ["both", "Beides"]]],
    horn: ["Hupe", [["", "Serie"], ["deep", "Lastwagen"], ["high", "Hell"], ["chord", "Dreiklang"], ["train", "Zug"]]],
    flame: ["Auspuffflamme", [["", "Natur"], ["blue", "Blau"], ["green", "Grün"], ["violet", "Violett"], ["pink", "Pink"], ["off", "Aus"]]],
  };
  // Freie Farben, leer = Serie. lip = Felgenrand, calC = Bremssattel, steerC = Lenkradkranz, smoke = Reifenqualm
  const TINTS = ["lip", "calC", "steerC", "smoke"];
  // Licht unter dem Auto: Ablauf und welche Seiten leuchten
  const GLOWP = [["still", "Dauerlicht"], ["pulse", "Atmen"], ["run", "Lauflicht"], ["cycle", "Farbwechsel"], ["split", "Zweifarbig"], ["rainbow", "Regenbogen"], ["rev", "Drehzahl"], ["flash", "Blitz"]];
  const GLOWZ = [["front", "Vorne"], ["side", "Seiten"], ["rear", "Hinten"]];
  const FINISH = [["paint", "Wagenfarbe"], ["carbon", "Carbon"], ["black", "Schwarz"], ["own", "Eigene Farbe"]];
  // Lackarten gibt es nur mit Konto, siehe PERKS in account.js
  const COATS = [["", "Glanz"], ["satin", "Seidenmatt"], ["pearl", "Perlglanz"], ["chrome", "Chrom"]];
  const STROBE = [["", "Ohne"], ["head", "Scheinwerfer"], ["bay", "Motorraum"], ["grill", "Grill"]];
  const PATTERN = [["wig", "Wechsel"], ["twin", "Doppelblitz"], ["storm", "Gewitter"]];
  const PLATES = [["orig", "Original"], ["jp", "Japan weiß"], ["kei", "Japan gelb"], ["biz", "Japan grün"], ["black", "Japan schwarz"], ["eu", "Deutschland"]];
  const AREAS = ["品川", "横浜", "湾岸", "足立", "群馬", "名古屋", "大阪", "京都", "神戸", "福岡", "札幌", "沖縄"];
  const KANA = [..."さすせそたちつてとなにぬねのはひふほまみむめもやゆよらりるろ"];
  const HAS_PLATE = CARS;
  // Grenzen: Höhe und Spur in cm, Sturz in Grad. null = wie im Modell
  const RANGE = { lift: [-4, 6], track: [0, 4], camF: [0, 12], camR: [0, 10], glowS: [0.5, 3], glowI: [0.5, 2] };
  const BASE = {
    coat: "", liv: "", livA: "", livB: "", livN: "86", wheel: "orig", lift: 0, track: 0, camF: null, camR: null,
    hood: "", trunk: "", front: "", canards: "", flare: "", side: "", roof: "", louver: "", wing: "", rear: "", exhaust: "", tow: "", banner: "", bannerC: "#e8452a", finish: "paint", partC: "#c81e14",
    rimF: "", letter: "", tint: "", steer: "", lightC: "", tail: "", bov: "", horn: "", flame: "", lip: "", calC: "", steerC: "", smoke: "",
    glow: "", glow2: "#2a5cff", glowP: "still", glowS: 1, glowI: 1, glowZ: "front,side,rear", strobe: "", strobeC: "#ffffff", strobeP: "wig",
    plate: "orig", pArea: "品川", pClass: "330", pKana: "さ", pNum: "8686", pText: "GIG D 15",
  };
  const pick = (v, list, d) => (typeof v === "string" && list.includes(v) ? v : d);
  const hex = (v, d) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
  const num = (v, [a, b], d) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(a, Math.min(b, v)) * 2) / 2 : d);
  // Mehrfachauswahl als Text in fester Reihenfolge, zum Beispiel "head,grill"
  const multi = (v, list, d) => {
    if (typeof v !== "string") return d;
    const has = v.split(","), o = list.filter((k) => k && has.includes(k)).join();
    return o || (v ? d : "");
  };
  /* Blitzer, die es an diesem Auto gibt: Motorraum und Grill brauchen die Bauteile dazu */
  const strobeOf = (car) => STROBE.filter((e) => e[0] && (e[0] === "head" || (e[0] === "bay" ? car === "s15" : PARTS[car])));
  const keys = (l) => l.map((e) => e[0]);
  const chars = (v, re, n, d) => (typeof v === "string" ? v.toUpperCase().replace(re, "").slice(0, n) : d);
  /* Liefert alle Tuning-Felder; unbekannte oder ungültige Werte fallen auf prev zurück */
  function clean(l, car, prev) {
    const p = { ...BASE, ...prev }, o = { ...BASE }, kit = PARTS[car]; // prev = bisheriges Aussehen desselben Autos
    o.coat = pick(l.coat, keys(COATS), p.coat);
    o.wheel = pick(l.wheel, WHEELS, p.wheel);
    o.liv = pick(l.liv, keys(LIV), p.liv);
    // Leer heißt: Farben, die zum Design gehören
    for (const k of ["livA", "livB"]) o[k] = l[k] === "" ? "" : hex(l[k], p[k]);
    o.livN = chars(l.livN, /[^0-9]/g, 3, p.livN);
    for (const k of ["lift", "track"]) o[k] = num(l[k], RANGE[k], p[k]);
    for (const k of ["camF", "camR"]) o[k] = l[k] === null ? null : num(l[k], RANGE[k], p[k]);
    if (kit) {
      for (const k in kit) o[k] = pick(l[k], keys(kit[k][1]), p[k]);
      o.finish = pick(l.finish, keys(FINISH), p.finish);
      o.bannerC = hex(l.bannerC, p.bannerC);
      o.partC = hex(l.partC, p.partC);
    }
    for (const k in MORE) if (k !== "bov" || TURBO.includes(car)) o[k] = pick(l[k], keys(MORE[k][1]), p[k]);
    for (const k of TINTS) o[k] = l[k] === "" ? "" : hex(l[k], p[k]);
    o.glow = l.glow === "" ? "" : hex(l.glow, p.glow);
    o.glow2 = hex(l.glow2, p.glow2);
    o.glowP = pick(l.glowP, keys(GLOWP), p.glowP);
    o.glowZ = multi(l.glowZ, keys(GLOWZ), p.glowZ) || BASE.glowZ;
    for (const k of ["glowS", "glowI"]) o[k] = num(l[k], RANGE[k], p[k]);
    // "all" gab es in einer älteren Fassung
    const lamps = keys(strobeOf(car));
    o.strobe = multi(l.strobe === "all" ? lamps.join() : l.strobe, lamps, multi(p.strobe, lamps, ""));
    o.strobeC = hex(l.strobeC, p.strobeC);
    o.strobeP = pick(l.strobeP, keys(PATTERN), p.strobeP);
    if (HAS_PLATE.includes(car)) {
      o.plate = pick(l.plate, keys(PLATES), p.plate);
      o.pArea = pick(l.pArea, AREAS, p.pArea);
      o.pKana = pick(l.pKana, KANA, p.pKana);
      o.pClass = chars(l.pClass, /[^0-9]/g, 3, p.pClass);
      o.pNum = chars(l.pNum, /[^0-9]/g, 4, p.pNum);
      o.pText = chars(l.pText, /[^A-Z0-9ÄÖÜ -]/g, 10, p.pText);
    }
    return o;
  }
  /* Schalter am Auto als Bits: Abblendlicht, Fernlicht, Blinker links und rechts, Blitzer, Unterboden aus, Hupe */
  const LIGHT = { head: 1, high: 2, left: 4, right: 8, strobe: 16, dark: 32, horn: 64 };
  return { CARS, RIMS, LIV, WHEELS, PARTS, MORE, TURBO, TINTS, FINISH, COATS, STROBE, strobeOf, GLOWP, GLOWZ, PATTERN, PLATES, AREAS, KANA, HAS_PLATE, RANGE, BASE, LIGHT, clean };
});
