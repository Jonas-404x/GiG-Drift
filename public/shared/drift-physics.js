/* GIG-DRIFT: gemeinsame, deterministische Fahrphysik und Strecken.
   Meter, Sekunden, Radiant. Keine Grafik-Abhängigkeit: läuft in Node (require) und im Browser (window.GiGDriftPhysics).

   Achsen: vorwärts = (sin h, cos h) in (x, z). Links = (cos h, -sin h). heading wächst nach links.
   Eingabe: axis -1 links … +1 rechts, throttle -1 Bremse … +1 Gas, drift = Handbremse, tilt > 0.5 = Nitro, tilt < -0.5 = Burnout (Gas und Bremse zugleich). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GiGDriftPhysics = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const G = 9.81;

  /* ------------------------------------------------------------ Autos */
  /* Grundwerte = S15 im Drift-Umbau. Jedes Auto bringt eigenes Gewicht, Radstand, Getriebe, Drehzahlgrenze und
     Drehmomentverlauf mit, angelehnt an die echten Daten. Reifen und Kraft sind so gewählt, dass alle driften können:
     leichte, schwache Autos brauchen Schwung, starke lassen sich mit dem Gas lenken. */
  const BASE = {
    mass: 1240,
    izz: 1750,
    a: 1.2, // Schwerpunkt bis Vorderachse
    b: 1.325, // Schwerpunkt bis Hinterachse
    cgh: 0.44,
    radius: 0.32,
    gears: [3.4, 2.1, 1.5, 1.15, 0.92, 0.76],
    final: 4.1,
    torque: 430, // Nm im Grund; am Scheitel das 1,3-Fache
    low: 0.55, // Anteil des Drehmoments von unten heraus: klein = Turboloch
    peak: 0.52, // Drehzahl (Anteil der Grenze), ab der alles anliegt
    awd: 0, // Anteil der Antriebskraft an der Vorderachse
    agile: 1, // wie willig das Heck dem Gas folgt
    idle: 950,
    redline: 7600,
    wheelMass: 70, // wirksame Trägheit des Antriebs an der Hinterachse
    drag: 0.95,
    roll: 130,
    muF: 1.32,
    muR: 1.24,
    brake: 15500,
    lock: 0.62, // Lenkeinschlag aus Spielereingabe
    maxSteer: 0.95, // Anschlag mit Drift-Lenkwinkelkit
    half: { w: 0.9, l: 2.2 },
  };
  const CARS = {
    s15: { ...BASE, id: "s15", name: "Nissan Silvia S15", sub: "SR20DET · Widebody", rims: "Silvia" },
    // Wie der S15, weniger Ladedruck und fünf lange Gänge: gutmütig
    sx180: { ...BASE, mass: 1210, izz: 1690, a: 1.18, b: 1.295, torque: 385, low: 0.6, peak: 0.48, redline: 7400, gears: [3.32, 1.9, 1.31, 1, 0.8], final: 4.08, muF: 1.3, muR: 1.19, id: "sx180", name: "Nissan 180SX", sub: "SR20DET · Heckflügel", rims: "180SX" },
    // Leicht, schmal bereift, Saugmotor mit Drehzahl: lebt vom Schwung, reagiert am schnellsten
    ae86: { ...BASE, mass: 960, izz: 1230, a: 1.13, b: 1.27, cgh: 0.47, radius: 0.3, torque: 262, low: 0.62, peak: 0.66, redline: 8000, idle: 1050, gears: [3.59, 2.02, 1.384, 1, 0.86], final: 4.78, wheelMass: 52, drag: 0.86, roll: 100, brake: 11500, muF: 1.25, muR: 1.1, agile: 1.12, half: { w: 0.84, l: 2.1 }, id: "ae86", name: "Toyota AE86 Trueno", sub: "4A-GE · Klappscheinwerfer", rims: "Trueno" },
    // Wankel hinter der Vorderachse, 50:50, kurzer Radstand: dreht hoch und lenkt spitz ein
    rx7: { ...BASE, mass: 1270, izz: 1600, a: 1.2, b: 1.225, cgh: 0.42, torque: 425, low: 0.4, peak: 0.6, redline: 8200, idle: 1000, gears: [3.48, 2.02, 1.39, 1, 0.76], final: 4.3, muF: 1.35, muR: 1.25, agile: 1.12, half: { w: 0.9, l: 2.14 }, id: "rx7", name: "Mazda RX-7", sub: "13B-REW · Wankel", rims: "RX-7" },
    // Schwer, lang, RB26 mit Allrad: zieht sich aus dem Winkel, träge und stabil, viel Schub am Ausgang
    r34: { ...BASE, mass: 1540, izz: 2350, a: 1.2, b: 1.465, cgh: 0.46, torque: 600, low: 0.45, peak: 0.58, redline: 8000, gears: [3.83, 2.36, 1.69, 1.31, 1, 0.79], final: 3.55, wheelMass: 80, drag: 1, roll: 160, brake: 19000, muF: 1.34, muR: 1.26, awd: 0.16, agile: 0.9, half: { w: 0.92, l: 2.3 }, id: "r34", name: "Nissan Skyline R34", sub: "RB26DETT", rims: "Skyline" },
    // Saugender Reihensechser mit Schub von unten, ausgewogen und lang: sauber zu dosieren
    m3: { ...BASE, mass: 1480, izz: 2120, a: 1.36, b: 1.37, cgh: 0.45, torque: 500, low: 0.78, peak: 0.58, redline: 8000, idle: 900, gears: [4.23, 2.53, 1.67, 1.23, 1, 0.83], final: 3.62, wheelMass: 76, roll: 150, brake: 18500, muF: 1.36, muR: 1.27, agile: 0.96, half: { w: 0.91, l: 2.24 }, id: "m3", name: "BMW M3 E46", sub: "S54 · Reihensechser", rims: "M3" },
    // V12 im Heck, Allrad, breite Reifen: spät im Drift, dann viel Schwung im Heck
    lp770: { ...BASE, mass: 1620, izz: 2400, a: 1.42, b: 1.28, cgh: 0.37, radius: 0.34, torque: 600, low: 0.72, peak: 0.6, redline: 8600, idle: 1050, gears: [3.91, 2.44, 1.81, 1.46, 1.19, 0.97, 0.84], final: 3.5, wheelMass: 88, drag: 0.9, roll: 170, brake: 23000, muF: 1.46, muR: 1.3, awd: 0.2, agile: 1.05, half: { w: 1.02, l: 2.42 }, id: "lp770", name: "Lamborghini Centenario", sub: "V12 · Allrad", rims: "Centenario" },
  };

  /* ------------------------------------------------------------ Strecken */
  /* Große Stadt: Straßenraster mit breiten Alleen, Kreiseln und einer Hochstraße rundherum.
     Straßen als [Mitte, halbe Breite zwischen den Häusern, Gehweg]; die breiten sind Alleen mit Rampe zur Hochstraße.
     Alles Feste sind Rechtecke [x, z, halbe Breite, halbe Länge, Eckradien, Eigenschaften]. */
  // Mittellinien und Fahrbahnbreiten außerhalb des Rings. Negative Distanz = befahrbar.
  // Das gleiche Feld schneidet die Straßenmesh-Kanten aus und begrenzt das Auto.
  function midoriCoast() {
    const routes = [], zones = [], bins = new Map(), cell = 48;
    function put(shape) {
      const [x,z,u,v,r] = shape;
      for(let a=Math.floor((Math.min(x,u)-r-32)/cell);a<=Math.floor((Math.max(x,u)+r+32)/cell);a++)
        for(let b=Math.floor((Math.min(z,v)-r-32)/cell);b<=Math.floor((Math.max(z,v)+r+32)/cell);b++){
          const key=a*1000+b;
          if(!bins.has(key)) bins.set(key,[]);
          bins.get(key).push(shape);
        }
    }
    function route(name,width,points) {
      const nodes=[];
      for(let i=0;i<points.length-1;i++){
        const a=points[i-1]||points[i],b=points[i],c=points[i+1],d=points[i+2]||c;
        const n=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/4);
        for(let j=0;j<n;j++){
          const t=j/n;
          nodes.push([0,1].map(k=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))));
        }
      }
      nodes.push(points.at(-1));
      for(let i=1;i<nodes.length;i++) put([...nodes[i-1],...nodes[i],width]);
      routes.push({name,width,nodes});
    }
    route("Hinode Pass",10.5,[[304,-124],[361,-124],[437,-163],[494,-250],[584,-281],[670,-242],[687,-193],[649,-160],[548,-170],[504,-133],[533,-86],[655,-70],[739,-9],[742,49],[684,79],[583,31],[511,45],[453,112],[378,124],[304,124]]);
    route("Skyline",9,[[437,-163],[441,-97],[411,-40],[449,17],[453,112]]);
    route("Minato",12,[[124,304],[124,374],[185,446],[179,523],[130,585],[42,599],[-44,559],[-117,563],[-214,602],[-289,568],[-304,487],[-257,418],[-165,394],[-124,359],[-124,304]]);
    route("Pier 7",11,[[-257,418],[-164,477],[-74,487],[3,436],[82,448],[185,446]]);
    route("Kaikyo Bridge",12,[[378,124],[397,201],[441,288],[424,369],[362,408],[265,405],[185,446]]);
    route("Lookout",9,[[533,-86],[502,-38],[449,17]]);
    for(const [x,z,r,name] of [[-164,477,61,"Pier 7"],[82,448,53,"Minato"],[649,-160,40,"Hinode"],[441,288,38,"Kaikyo"]]){
      zones.push({x,z,r,name}); put([x,z,x,z,r]);
    }
    const distance=(x,z)=>{
      let best=32;
      const list=bins.get(Math.floor(x/cell)*1000+Math.floor(z/cell));
      if(list) for(let i=0;i<list.length;i++){
        const s=list[i],dx=x-s[0],dz=z-s[1],vx=s[2]-s[0],vz=s[3]-s[1];
        const t=clamp((dx*vx+dz*vz)/(vx*vx+vz*vz||1),0,1);
        const u=dx-vx*t,v=dz-vz*t;
        best=Math.min(best,Math.sqrt(u*u+v*v)-s[4]);
      }
      return best;
    };
    const height=(x,z)=>6+smooth(384,670,x)*32*(1-smooth(88,260,z));
    const edges=[[-164,457,5],[-164,497,5],[82,448,9],[649,-160,6],[441,288,5]];
    return {routes,zones,distance,height,edges};
  }
  function buildCity() {
    const IN = 290, OUT = 320, ave = (c) => [c, 13, 4], st = (c) => [c, 9.5, 3.2],
      X = [st(-196), ave(-84), st(36), ave(156)], Z = [ave(-180), st(-62), ave(58), st(178)],
      gaps = (S) => [...S, null].map((e, i) => [i ? S[i - 1][0] + S[i - 1][1] : -IN, e ? e[0] - e[1] : IN]),
      GX = gaps(X), GZ = gaps(Z), islands = [], blocks = [], wide = (s) => s && s[1] === 13;
    const put = (x0, x1, z0, z1, r, o) => islands.push([(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, r, o]);
    GX.forEach(([x0, x1], i) =>
      GZ.forEach(([z0, z1], j) => {
        // Ecken: außen weiter Bogen der Hochstraße, an Kreiseln weit ausgerundet, sonst Bordsteinradius
        const corner = (sx, sz) => {
          const a = X[sx > 0 ? i : i - 1], b = Z[sz > 0 ? j : j - 1];
          return !a && !b ? 42 : !a || !b ? 5 : wide(a) && wide(b) ? 24 : 14;
        };
        const r = [corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)],
          // Gehwegbreite je Seite: links, rechts, unten, oben
          walk = [X[i - 1], X[i], Z[j - 1], Z[j]].map((s) => (s ? s[2] : 0)), o = { i, j, r, walk, x0, x1, z0, z1 };
        blocks.push(o);
        if (i === 2 && j === 2) return void (o.kind = "plaza");
        o.kind = i === 0 && j > 0 && j < 4 ? "homes" : i === 1 && j === 4 ? "homes" : i === 3 && j === 3 ? "park" : i === 3 && j === 1 ? "tower" : "city";
        const B = (a, b, c, d, rr, w) => put(a, b, c, d, rr, { kind: o.kind, i, j, walk: w });
        const [w0, w1, w2, w3] = walk;
        if (i === 0 && o.kind === "homes") {
          // Wohngasse mitten durch den Block
          B(x0, -253, z0, z1, [r[0], 4, r[2], 4], [w0, 1, w2, w3]);
          B(-241, x1, z0, z1, [4, r[1], 4, r[3]], [1, w1, w2, w3]);
        } else if (i === 3 && j === 2) {
          // Neongasse
          B(x0, x1, z0, -10, [r[0], r[1], 4, 4], [w0, w1, w2, 1]);
          B(x0, x1, 2, z1, [4, 4, r[2], r[3]], [w0, w1, 1, w3]);
        } else B(x0, x1, z0, z1, r, walk);
      }));
    // Platz in der Mitte: Laden, Tankstelle und Baumkübel
    const part = (x, z, w, l, kind) => islands.push([x, z, w, l, 0.6, { kind }]);
    part(-50, 34, 13, 7, "shop");
    part(6, -43, 9, 5.5, "gas");
    for (const x of [-5, 17]) part(x, -22, 3.2, 0.7, "pump");
    for (const x of [-8, 10]) part(x, 41.5, 5, 1.2, "green");
    part(-68, -20, 1.2, 12, "green");
    // Nebenstraßen enden an der Mauer der Hochstraße
    for (const [c, h] of [...X, null].filter((s) => s && !wide(s))) for (const s of [-1, 1]) put(c - h, c + h, s * IN - 1.5, s * IN + 1.5, 0, { kind: "end" });
    for (const [c, h] of Z.filter((s) => !wide(s))) for (const s of [-1, 1]) put(s * IN - 1.5, s * IN + 1.5, c - h, c + h, 0, { kind: "end" });
    // Mittelwand der Hochstraße, offen an den Rampen
    const mid = (IN + OUT) / 2;
    for (const s of [-1, 1]) {
      for (const [a, b] of (s>0 ? [[-236,-140],[-56,108],[184,236]] : [[-236, -112], [-56, 128], [184, 236]])) put(a, b, s * mid - 0.35, s * mid + 0.35, 0.3, { kind: "median" });
      for (const [a, b] of (s>0 ? [[-236,-208],[-108,30],[86,108],[140,236]] : [[-236, -208], [-152, 30], [86, 236]])) put(s * mid - 0.35, s * mid + 0.35, a, b, 0.3, { kind: "median" });
    }
    const rounds = [];
    for (const x of X.filter(wide)) for (const z of Z.filter(wide)) rounds.push([x[0], z[0], 9]);
    // Lichtmasten auf dem Platz, um die man Donuts fährt
    rounds.push([-28, -12, 0.9], [4, 12, 0.9]);
    return { w: OUT, l: OUT, r: 72, islands, rounds, city: { coast: midoriCoast(), IN, OUT, X, Z, blocks, deck: 6, ramp: [220, 290] } };
  }

  const TRACKS = {
    city: {
      id: "city",
      name: "Midori City",
      kanji: "街",
      mood: "dusk",
      width: 10,
      verge: 1,
      size: "Offene Stadt",
      description: "Vom Neonviertel über den Stadtring zum Hinode-Pass, zur Hafenbrücke und an die Docks.",
      lot: buildCity(),
      points: [
        [-84, -90], [-84, -62], [-84, 0], [-80, 32], [-67, 50], [-67, 66], [-80, 84], [-85, 112], [-88, 147], [-79, 169], [-57, 178], [-10, 177], [36, 178],
        [90, 177], [129, 178], [151, 169], [160, 147], [157, 112], [152, 84], [139, 66], [139, 50], [152, 32], [156, 0], [156, -62],
        [157, -118], [154, -151], [138.5, -171], [104, -180.5], [36, -180], [-32, -180.5], [-66.5, -171], [-82, -151], [-85, -120],
      ],
    },
    yard: {
      id: "yard",
      name: "Hafenplatz",
      kanji: "埠頭",
      mood: "city",
      width: 14,
      verge: 1.5,
      size: "Offener Platz",
      description: "Offener Platz zwischen Containern. Kreisel, Slalom, Donuts, freies Driften.",
      // Offene Fläche: halbe Breite und Länge, Inseln [x, z, halbe Breite, halbe Länge], Kreisel und Reifenstapel [x, z, Radius]
      lot: {
        w: 78, l: 108,
        islands: [[-13, 30, 2.6, 12.4], [-13, -28, 2.6, 12.4], [42, 2, 5, 6.2]],
        rounds: [[22, 47, 5], [22, -47, 4], [60, 72, 3.2], [60, -72, 3.2], [-60, -66, 0.8], [-60, -44, 0.8], [-60, -22, 0.8], [-60, 0, 0.8], [-60, 22, 0.8], [-60, 44, 0.8], [-60, 66, 0.8]],
      },
      // Nur die Runde der Bots und die Startaufstellung, für Menschen unsichtbar
      points: [[-40, -52], [-41, 0], [-38, 50], [-18, 72], [14, 72], [36, 54], [36, 30], [16, 14], [15, -14], [35, -32], [38, -56], [16, -76], [-20, -74]],
    },
    wangan: {
      id: "wangan",
      name: "Neon Bay",
      kanji: "湾岸",
      mood: "city",
      width: 15,
      verge: 1.6,
      description: "Nachtrunde am Hafen. Breite, schnelle Driftkurven und eine enge Kehre.",
      points: [
        [0, 0], [0, 70], [2, 140], [18, 196], [62, 226], [112, 214], [140, 176],
        [176, 150], [222, 158], [262, 190], [312, 196], [346, 160], [342, 112], [300, 86],
        [246, 84], [206, 62], [204, 22], [236, -8], [282, -22], [306, -60], [290, -104],
        [244, -122], [190, -112], [146, -84], [104, -82], [72, -108], [40, -126], [12, -106], [0, -60],
      ],
    },
    touge: {
      id: "touge",
      name: "Kitsune-Pass",
      kanji: "峠",
      mood: "mountain",
      width: 11.5,
      verge: 1.3,
      description: "Bergstraße in der Dämmerung. Serpentinen, Kirschblüten, Leitplanken.",
      points: [
        [0, 0], [4, 56], [-8, 108], [-44, 140], [-92, 146], [-126, 176], [-118, 222], [-74, 240],
        [-22, 228], [30, 220], [72, 244], [118, 270], [166, 258], [184, 214], [160, 176], [114, 164],
        [84, 134], [98, 94], [146, 84], [196, 92], [238, 72], [246, 26], [214, -6], [164, -8],
        [122, -30], [116, -76], [84, -112], [38, -106], [8, -62],
      ],
    },
  };

  function makeTrack(id) {
    const def = TRACKS[id] || TRACKS.wangan,
      P = def.points,
      n = P.length,
      raw = [];
    // Zentripetale Catmull-Rom-Kurve: keine Schlaufen an ungleichen Abständen
    for (let i = 0; i < n; i++) {
      const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const t01 = Math.sqrt(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])),
        t12 = Math.sqrt(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])),
        t23 = Math.sqrt(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]));
      const m = (k) => {
        const m1 = p2[k] - p1[k] + t12 * ((p1[k] - p0[k]) / t01 - (p2[k] - p0[k]) / (t01 + t12));
        const m2 = p2[k] - p1[k] + t12 * ((p3[k] - p2[k]) / t23 - (p3[k] - p1[k]) / (t12 + t23));
        return [2 * (p1[k] - p2[k]) + m1 + m2, -3 * (p1[k] - p2[k]) - 2 * m1 - m2, m1, p1[k]];
      };
      const cx = m(0), cz = m(1);
      for (let s = 0; s < 40; s++) {
        const t = s / 40;
        raw.push([((cx[0] * t + cx[1]) * t + cx[2]) * t + cx[3], ((cz[0] * t + cz[1]) * t + cz[2]) * t + cz[3]]);
      }
    }
    // Gleichmäßig auf ~2 m abtasten
    const cum = [0];
    for (let i = 1; i <= raw.length; i++) {
      const a = raw[i - 1], b = raw[i % raw.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const length = cum[raw.length],
      count = Math.round(length / 2),
      step = length / count,
      pts = [];
    for (let i = 0, j = 0; i < count; i++) {
      const at = i * step;
      while (cum[j + 1] < at) j++;
      const f = (at - cum[j]) / (cum[j + 1] - cum[j] || 1),
        a = raw[j % raw.length], b = raw[(j + 1) % raw.length];
      pts.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, at });
    }
    for (let i = 0; i < count; i++) {
      const a = pts[(i + count - 1) % count], b = pts[(i + 1) % count];
      pts[i].angle = Math.atan2(b.x - a.x, b.z - a.z);
    }
    for (let i = 0; i < count; i++) {
      let k = 0;
      for (let j = -3; j < 3; j++) k += wrap(pts[(i + j + 1 + count) % count].angle - pts[(i + j + count) % count].angle);
      pts[i].k = k / (6 * step); // + = Linkskurve
    }
    const track = { id: def.id, def, lot: def.lot || null, width: def.width, verge: def.verge, length, step, count, pts };
    racingLine(track);
    track.checkpoints = Array.from({ length: 12 }, (_, i) => Math.round((i * count) / 12) % count);
    return track;
  }

  // Ideallinie für Bots: Elastikband innerhalb der Fahrbahn, danach Tempo-Profil
  function racingLine(track) {
    const { pts, count: n, width, step } = track,
      lim = width / 2 - 2.1,
      off = new Float64Array(n),
      nx = pts.map((p) => Math.cos(p.angle)),
      nz = pts.map((p) => -Math.sin(p.angle));
    for (let gap = 16; gap >= 1; gap >>= 1)
      for (let it = 0; it < 220; it++)
        for (let i = 0; i < n; i++) {
          const a = (i + n - gap) % n, b = (i + gap) % n,
            mx = (pts[a].x + nx[a] * off[a] + pts[b].x + nx[b] * off[b]) / 2 - pts[i].x,
            mz = (pts[a].z + nz[a] * off[a] + pts[b].z + nz[b] * off[b]) / 2 - pts[i].z;
          off[i] += (clamp(mx * nx[i] + mz * nz[i], -lim, lim) - off[i]) * 0.5;
        }
    const L = pts.map((p, i) => ({ x: p.x + nx[i] * off[i], z: p.z + nz[i] * off[i], off: off[i] }));
    for (let i = 0; i < n; i++) {
      const a = L[(i + n - 4) % n], b = L[i], c = L[(i + 4) % n];
      const t = Math.abs(wrap(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)));
      const k = t / (0.5 * (Math.hypot(c.x - b.x, c.z - b.z) + Math.hypot(b.x - a.x, b.z - a.z)) || 1);
      L[i].v = Math.min(70, Math.sqrt(10.5 / Math.max(k, 1e-4)));
    }
    for (let pass = 0; pass < 2; pass++)
      for (let i = n - 1; i >= 0; i--) {
        const nxt = L[(i + 1) % n].v;
        L[i].v = Math.min(L[i].v, Math.sqrt(nxt * nxt + 2 * 8.5 * step));
      }
    track.line = L;
  }

  /* Nächster Punkt der Mittellinie. hint = letzter Index: dann nur die Umgebung absuchen. */
  function nearest(track, x, z, hint) {
    const { pts, count: n } = track;
    let best = 0, bd = Infinity;
    const test = (i) => {
      const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2;
      if (d < bd) (bd = d), (best = i);
    };
    if (hint != null) for (let k = -12; k <= 12; k++) test((hint + k + n) % n);
    if (hint == null || bd > 30 * 30) {
      bd = Infinity;
      for (let i = 0; i < n; i++) test(i);
    }
    const p = pts[best],
      along = (x - p.x) * Math.sin(p.angle) + (z - p.z) * Math.cos(p.angle),
      side = (x - p.x) * Math.cos(p.angle) - (z - p.z) * Math.sin(p.angle),
      q = pts[(best + (along >= 0 ? 1 : n - 1)) % n],
      f = clamp(Math.abs(along) / track.step, 0, 1);
    let at = p.at + along;
    if (at < 0) at += track.length;
    if (at >= track.length) at -= track.length;
    return { index: best, side, at, angle: p.angle + wrap(q.angle - p.angle) * f * 0.5, k: p.k };
  }

  function spawn(track, slot, car = "s15") {
     // In Midori beginnt die Aufstellung auf Höhe der Tankstelle vor dem ersten Kreisel.
    const back = 9 + slot * 7.5 - (track.lot?.city ? 75 : 0),
      i = (Math.round(-back / track.step) + track.count * 4) % track.count,
      p = track.pts[i],
      side = (slot % 2 ? -1 : 1) * track.width * 0.21;
    return newCar({ car, x: p.x + Math.cos(p.angle) * side, z: p.z - Math.sin(p.angle) * side, heading: p.angle, ti: i });
  }
  function newCar(o) {
    return Object.assign({
      car: "s15", x: 0, z: 0, heading: 0, vx: 0, vz: 0, yaw: 0, steer: 0, wheel: 0, gear: 1, shiftAt: 0, rpm: 950,
      ax: 0, ay: 0, speed: 0, slip: 0, drifting: 0, spin: 0, off: 0, brake: 0, nitro: 0.35, boosting: 0, hit: 0, ti: 0, topSpeed: 0, loose: 0, link: 0, side: 0,
    }, o);
  }

  /* ------------------------------------------------------------ Reifen
     Normierte Kraft über Schlupf: steiler Anstieg, weiches Maximum, flacher Abfall.
     Der flache Abfall ist der Grund, warum sich ein Drift halten lässt. */
  const tyre = (s, B, C) => Math.sin(C * Math.atan(B * s));

  function engineTorque(C, rpm) {
    const x = rpm / C.redline;
    if (x > 1.02) return 0;
    return C.torque * (C.low + (1.3 - C.low) * smooth(0.12, C.peak, x) - 0.34 * smooth(Math.max(0.72, C.peak + 0.08), 1.02, x));
  }

  /* Kennwerte fürs Menü, aus den Fahrdaten gerechnet: Leistung in PS, Gewicht, Antrieb */
  function facts(id) {
    const C = CARS[id];
    let ps = 0;
    for (let n = 2000; n <= C.redline; n += 100) ps = Math.max(ps, (engineTorque(C, n) * n) / 7023.5);
    return { ps: Math.round(ps / 5) * 5, kg: C.mass, rpm: C.redline, drive: C.awd ? "Allrad" : "Heck" };
  }

  // Abstimmung des Driftgefühls
  const TUNE = { caster: 0.55, driftLock: 0.5, pull: 1.6, damp: 4.4, keep: 0.95, power: 1, link: 4.5, linkFade: 0.6, linkSame: 0.1, linkLate: 0.7 };

  function stepCar(p, c, dt, track, now, opt) {
    const C = CARS[p.car] || CARS.s15,
      T = TUNE,
      N = 4,
      h = dt / N,
      L = C.a + C.b,
      throttleIn = clamp(c.throttle || 0, -1, 1),
      axis = clamp(c.axis || 0, -1, 1),
      hand = !!c.drift,
      burn = (c.tilt || 0) < -0.5 && throttleIn > 0.3,
      assist = opt && opt.assist != null ? opt.assist : 1,
      boost = opt && opt.catchup ? opt.catchup : 0;
    const road = nearest(track, p.x, p.z, p.ti);
    p.ti = road.index;
    const edge = track.width / 2;
    p.off = track.lot ? 0 : smooth(edge + 0.1, edge + 1.2, Math.abs(road.side));
    const grip = 1 - 0.28 * p.off;

    const nitro = (c.tilt || 0) > 0.5 && p.nitro > 0.01 && throttleIn > 0.1;
    p.boosting += ((nitro ? 1 : 0) - p.boosting) * Math.min(1, dt * 8);
    if (nitro) p.nitro = Math.max(0, p.nitro - dt * 0.3);

    for (let k = 0; k < N; k++) {
      const sh = Math.sin(p.heading), ch = Math.cos(p.heading);
      const u = p.vx * sh + p.vz * ch,
        v = p.vx * ch - p.vz * sh,
        V = Math.hypot(u, v),
        dir = u >= -0.5 ? 1 : -1;
      const ua = Math.max(Math.abs(u), 2.2);
      // beta > 0: Nase zeigt weiter links als die Fahrtrichtung
      const beta = V > 3 && u > -2 ? -Math.atan2(v, Math.max(u, 0.01)) : 0;
      const drift = smooth(0.14, 0.34, Math.abs(beta)) * smooth(5, 10, V);

      /* Lenkung: Der Nachlauf dreht die Vorderräder im Drift nur ein Stück in Fahrtrichtung.
         Den Rest muss der Spieler selbst gegenlenken, sonst dreht sich das Auto ein. */
      const front = clamp(Math.atan2(v + C.a * p.yaw, ua), -0.9, 0.9) * smooth(3, 8, V) * (dir > 0 ? 1 : 0),
        lock = C.lock * (1 - 0.72 * smooth(8, 48, V)) * (1 - drift) + T.driftLock * (1 + 0.6 * (1 - smooth(11, 20, V))) * drift,
        want = clamp(-axis * lock + front * (0.2 + (T.caster - 0.2) * drift), -C.maxSteer, C.maxSteer),
        rate = 5.2 + 4 * drift;
      p.steer += clamp(want - p.steer, -rate * h, rate * h);

      /* Pedale */
      const reversing = throttleIn < -0.05 && u < 1.2;
      const gas = reversing ? 0 : Math.max(0, throttleIn);
      let brk = reversing ? 0 : Math.max(0, -throttleIn);
      if (throttleIn > 0.05 && u < -0.6) brk = throttleIn;
      if (burn) brk = 1; // Vorderräder fest, Hinterräder frei

      /* Drifts verbinden: nach einem Drift bleibt das Heck kurz bereit. Wer in dieser Zeit voll einlenkt und am Gas
         bleibt, kommt ohne Handbremse in den nächsten Drift, zur anderen Seite leichter als zur selben.
         Wer ruhig lenkt oder vom Gas geht, hat sofort wieder normalen Griff. */
      if (drift > 0.5) (p.link = 1), (p.side = Math.sign(beta));
      else p.link = Math.max(0, p.link - h * T.linkFade);
      const intent = smooth(T.linkLate, 0.98, Math.abs(axis)) * smooth(0.45, 0.8, gas),
        swing = smooth(0, 0.3, p.link) * intent * (1 - drift) * smooth(7, 11, V) * (axis * p.side > 0 ? 1 : T.linkSame);
      p.loose = Math.max(drift > 0.5 ? 1 : p.loose - h * (1.3 + 2.2 * (1 - intent) * (1 - drift)), swing, 0);
      const slide = Math.max(1 - smooth(11, 17, V), p.loose);

      /* Achslasten mit Gewichtsverlagerung */
      const W = C.mass * G,
        shift = clamp((C.mass * p.ax * C.cgh) / L, -W * 0.2, W * 0.2),
        down = 0.55 * V * V,
        Ff = W * (C.b / L) - shift + down * 0.45,
        Fr = W * (C.a / L) + shift + down * 0.55;

      /* Antrieb: Motor, Getriebe, Hinterrad-Umfangsgeschwindigkeit als eigener Zustand */
      const ratio = C.gears[p.gear - 1] * C.final,
        wrpm = (Math.abs(p.wheel) / C.radius) * ratio * 9.5493;
      const er = Math.max(C.idle, wrpm, (gas > 0.1 || reversing) && V < 9 ? C.redline * 0.474 * Math.abs(throttleIn) : 0);
      // Handbremse heißt auskuppeln: der Motor dreht frei weiter, statt mit den Rädern stehen zu bleiben
      const free = Math.min(C.redline * 0.97, Math.max(C.idle, (ua * ratio * 9.5493) / C.radius, gas * C.redline * 0.842)),
        turn = (hand ? 15000 : 24000) * h;
      p.rpm += clamp((hand ? free : er) - p.rpm, -turn, turn);
      const shifting = now - p.shiftAt < 110;
      let drive = 0;
      if (!shifting) drive = (engineTorque(C, er) * gas * ratio * 0.9) / C.radius;
      if (wrpm > C.redline) drive *= 0;
      drive *= 1 + 0.32 * p.boosting + 0.12 * boost;
      if (gas < 0.05 && wrpm > C.idle * 1.2) drive -= 0.6 * C.torque * ratio * 0.16 * Math.sign(p.wheel);
      if (reversing) drive = u > -9 ? -4.2 * C.mass * -throttleIn : 0;
      // Allrad: ein Teil der Kraft zieht über die Vorderräder
      const pullF = drive > 0 && !hand && !burn ? Math.min(drive * C.awd, C.muF * Ff * 0.55) : 0;
      drive -= pullF;

      /* Hinterachse: kombinierter Schlupf längs und quer */
      // Anfahr-Hilfe: geradeaus nur so viel Schlupf, wie die Reifen in Vortrieb umsetzen
      if (drive > 0 && !hand && !burn) {
        const calm = (1 - drift) * (1 - smooth(0.5, 0.95, Math.abs(axis)) * smooth(0.75, 1, gas) * slide);
        const s = (p.wheel - u) / Math.max(ua, 3.5);
        drive *= 1 - calm * smooth(0.1, 0.28, s) * 0.96;
      }
      const vr = v - C.b * p.yaw,
        // Haftet das Heck noch, hält es deutlich mehr: Driften passiert mit Absicht, nicht aus Versehen
        grippy = (1 - smooth(0.1, 0.24, Math.abs(beta))) * (hand ? 0 : 1 - 0.9 * Math.min(1, p.loose * 1.5) * smooth(0.2, 0.6, gas)),
        muR = C.muR * grip * (hand ? 0.82 : burn ? 0.6 : 1 + 0.3 * grippy),
        den = Math.max(ua, 3.5);
      const bt = (burn ? 0 : Math.min(brk * C.brake * 0.36, muR * Fr * 0.82)) + (hand ? 16000 : 0);
      const sy = -vr / den;
      let sx = (p.wheel - u) / den;
      const s0 = Math.hypot(sx, sy) + 1e-6;
      const f0 = muR * Fr * tyre(s0, 9.5, 1.42);
      // implizit in der Raddrehzahl, sonst schwingt sie bei kleinem Tempo
      const kw = f0 / s0 / den;
      let nw = (p.wheel + (h * (drive + kw * u)) / C.wheelMass) / (1 + (h * kw) / C.wheelMass);
      const dB = (h * bt) / C.wheelMass;
      nw = Math.abs(nw) <= dB ? 0 : nw + (nw > 0 ? -dB : dB);
      p.wheel = nw;
      sx = (p.wheel - u) / den;
      const s1 = Math.hypot(sx, sy) + 1e-6,
        f1 = muR * Fr * tyre(s1, 9.5, 1.42);
      let Rx = (f1 * sx) / s1,
        Ry = (f1 * sy) / s1;

      /* Vorderachse */
      const muF = C.muF * grip,
        vf = v + C.a * p.yaw,
        cs = Math.cos(p.steer), ss = Math.sin(p.steer),
        wu = u * cs + vf * ss,
        wv = vf * cs - u * ss,
        af = -wv / Math.max(Math.abs(wu), 2.6);
      const Fbx = -Math.sign(wu) * Math.min(brk * C.brake * 0.64, muF * Ff * 0.96) * Math.min(1, Math.abs(wu) / 0.6);
      const left = Math.sqrt(Math.max(0.12, 1 - (Fbx / (muF * Ff)) ** 2));
      const Fy = muF * Ff * tyre(af, 8.5, 1.36) * left;
      const Fx_ = (Fbx + pullF) * cs - Fy * ss,
        Fy_ = (Fbx + pullF) * ss + Fy * cs;

      /* Widerstände */
      let X = Rx + Fx_ - C.drag * V * u - C.roll * Math.sign(u) * Math.min(1, Math.abs(u)) - p.off * 190 * u;
      let Y = Ry + Fy_ - C.drag * V * v - p.off * 190 * v;
      if (p.boosting > 0.05) X += 2.1 * C.mass * p.boosting;

      /* Drift-Hilfe: hält Tempo, führt den Winkel. Reine Arcade-Schicht über der Reifenphysik. */
      let M = C.a * Fy_ - C.b * Ry;
      if (V > 4) {
        const tx = u / V, ty = v / V;
        const along = X * tx + Y * ty;
        if (along < 0 && gas > 0.2) {
          // Zu quer heißt Tempo verlieren: ab etwa 55° hilft nichts mehr
          const help = -along * T.keep * (1 - smooth(0.95, 1.4, Math.abs(beta))) * drift * gas * assist;
          X += help * tx;
          Y += help * ty;
        }
        // Der Bogen wird im Drift etwas enger, als die Reifen allein hergeben: so passen die Kurven zur Strecke
        const sb = Math.sign(beta),
          pull = C.mass * T.pull * drift * Math.min(1, Math.abs(beta) / 0.5) * assist * smooth(6, 16, V) * (1 - 0.5 * p.off);
        X += -ty * pull * sb;
        Y += tx * pull * sb;
        const lat = (-ty * X + tx * Y) / C.mass,
          path = lat / V;
        // Gas drückt das Heck weiter herum, Lupfen nimmt Winkel weg
        M += sb * C.izz * T.power * C.agile * drift * gas * (1 - smooth(1.1, 1.5, Math.abs(beta)));
        // Nur Dämpfung, kein Zielwinkel: Drehungen kommen träge genug, um sie mit Tasten zu fangen
        M -= C.izz * T.damp * drift * assist * (p.yaw - path);
        // Griff-Bereich: Gierrate an das koppeln, was die Reifen seitlich hergeben
        // Powerslide nur aus dem Gas heraus gibt es in langsamen Kehren; schneller braucht es die Handbremse
        const rmax = (C.muF * grip * G) / V;
        if (!hand && Math.abs(p.yaw) > rmax) M -= C.izz * 9 * (1 - drift) * (p.yaw - Math.sign(p.yaw) * rmax) * (1 - Math.max(0.5 * smooth(0.8, 1, gas) * smooth(0.85, 1, Math.abs(axis)) * slide, 0.9 * p.loose));
        // Schwung zur anderen Seite: schiebt das Heck an, bis der nächste Drift von selbst läuft
        if (swing > 0) M -= C.izz * T.link * swing * axis * assist * (1 - smooth(1.2, 2.2, Math.abs(p.yaw)));
        // Pendeln dämpfen
        M -= C.izz * 1.1 * (1 - drift) * smooth(10, 30, V) * (p.yaw - path) * assist;
      }
      if (burn) {
        // Burnout: das Auto steht auf den Vorderrädern, mit Lenkung schwenkt das Heck um sie herum
        const still = 1 - smooth(2.5, 7, V);
        X -= C.mass * u * 5 * still;
        Y -= C.mass * (v + C.a * p.yaw) * 8 * still;
        M += C.izz * (-axis * 2.1 - p.yaw) * 6 * still - C.izz * 1.5 * p.yaw * (1 - still);
      } else if (V < 2.5) {
        // Im Stand keine Seitwärts-Rutscherei
        Y -= C.mass * v * 8;
        M -= C.izz * p.yaw * 5 * (1 - V / 2.5);
      }

      const ax = X / C.mass, ay = Y / C.mass;
      p.ax += (ax - p.ax) * Math.min(1, h * 9);
      p.ay += (ay - p.ay) * Math.min(1, h * 9);
      p.vx += (ax * sh + ay * ch) * h;
      p.vz += (ax * ch - ay * sh) * h;
      p.yaw = clamp(p.yaw + (M / C.izz) * h, -4.2, 4.2);
      p.heading = wrap(p.heading + p.yaw * h);
      if (V < 0.35 && Math.abs(throttleIn) < 0.05) {
        p.vx *= 0.9;
        p.vz *= 0.9;
        p.yaw *= 0.9;
      }
      p.x += p.vx * h;
      p.z += p.vz * h;
      p.slip = beta;
      p.drifting = drift;
      p.spin = clamp(Math.abs(p.wheel - u) / Math.max(6, V) , 0, 1.5);
      p.brake = brk;

      /* Automatik */
      if (u > 0.5 && now - p.shiftAt > 320) {
        const r = (w, g) => (w / C.radius) * C.gears[g - 1] * C.final * 9.5493;
        if (wrpm > C.redline * 0.965 && p.gear < C.gears.length && r(u, p.gear) > C.redline * 0.5) (p.gear++), (p.shiftAt = now);
        else if (p.gear > 1 && r(Math.max(p.wheel, u), p.gear - 1) < C.redline * (gas > 0.5 ? 0.74 : 0.55)) (p.gear--), (p.shiftAt = now);
      } else if (u <= 0.5) p.gear = 1;
    }
    p.speed = Math.hypot(p.vx, p.vz);
    p.topSpeed = Math.max(p.topSpeed, p.speed);
    (track.lot ? lotWalls : walls)(p, C, track);
    if (!Number.isFinite(p.x + p.z + p.heading + p.vx + p.vz + p.yaw)) Object.assign(p, spawn(track, 0, p.car));
  }

  /* Stoß an einem Punkt relativ zum Schwerpunkt; (nx, nz) zeigt von der Wand weg */
  function bounce(p, C, rx, rz, nx, nz) {
    const pvx = p.vx + p.yaw * rz, pvz = p.vz - p.yaw * rx,
      vn = pvx * nx + pvz * nz;
    if (vn >= 0) return 0;
    // Moment um die Hochachse (heading wächst von +z nach +x)
    const arm = rz * nx - rx * nz,
      j = (-(1.22) * vn) / (1 / C.mass + (arm * arm) / C.izz);
    const tx = -nz, tz = nx, vt = pvx * tx + pvz * tz,
      jt = clamp(-vt * C.mass * 0.5, -0.1 * j, 0.1 * j);
    p.vx += (j * nx + jt * tx) / C.mass;
    p.vz += (j * nz + jt * tz) / C.mass;
    p.yaw = clamp(p.yaw + ((j * arm) / C.izz) * 0.45, -2.2, 2.2);
    return -vn;
  }
  /* Leitplanken: vier Ecken gegen den Fahrbahnrand prüfen */
  function walls(p, C, track) {
    const lim = track.width / 2 + track.verge;
    let hit = 0;
    for (let i = 0; i < 4; i++) {
      const lx = (i & 1 ? 1 : -1) * C.half.w, lz = (i & 2 ? 1 : -1) * C.half.l,
        sh = Math.sin(p.heading), ch = Math.cos(p.heading),
        rx = lx * ch + lz * sh, rz = -lx * sh + lz * ch,
        r = nearest(track, p.x + rx, p.z + rz, p.ti),
        over = Math.abs(r.side) - lim;
      if (over <= 0) continue;
      const s = Math.sign(r.side),
        nx = -Math.cos(r.angle) * s, nz = Math.sin(r.angle) * s; // zeigt zur Straße
      p.x += nx * over;
      p.z += nz * over;
      hit = Math.max(hit, bounce(p, C, rx, rz, nx, nz));
    }
    p.hit = hit;
  }
  /* Offener Platz: drei Kreise am Auto gegen Außenrand und Inseln */
  // Eckradius eines Rechtecks im Viertel, in dem (x, z) liegt: eine Zahl oder [links unten, rechts unten, links oben, rechts oben]
  const radius = (e, x, z) => (typeof e[4] === "object" ? e[4][(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)] : e[4] || 0);
  // Abstand zu einem Rechteck mit runden Ecken, innen negativ
  function boxDist(e, px, pz) {
    const x = px - e[0], z = pz - e[1], r = radius(e, x, z), qx = Math.abs(x) - e[2] + r, qz = Math.abs(z) - e[3] + r;
    return Math.hypot(Math.max(0, qx), Math.max(0, qz)) + Math.min(0, Math.max(qx, qz)) - r;
  }
  function lotWalls(p, C, track) {
    const { w, l, r: rc = 0, islands, rounds = [] } = track.lot, R = 0.92;
    let hit = 0;
    for (const o of [-1.28, 0, 1.28]) {
      const rx = Math.sin(p.heading) * o, rz = Math.cos(p.heading) * o;
      const push = (nx, nz, over) => {
        p.x += nx * over;
        p.z += nz * over;
        hit = Math.max(hit, bounce(p, C, rx - nx * R, rz - nz * R, nx, nz));
      };
      for (const [ix, iz, r] of rounds) {
        const x = p.x + rx - ix, z = p.z + rz - iz, d = Math.hypot(x, z) || 1e-4;
        if (d < r + R) push(x / d, z / d, r + R - d);
      }
      const coast = track.lot.city?.coast, px=p.x+rx, pz=p.z+rz;
      if(coast && (px>w-5 || pz>l-5)){
        // Vereinigung von Kern und Küstenstraßen: keine unsichtbare Wand an der Ausfahrt.
        const border=(x,z)=>Math.min(boxDist([0,0,w,l,rc],x,z),coast.distance(x,z));
        const d=border(px,pz);
        if(d>-R){
          const dx=border(px-.04,pz)-border(px+.04,pz),dz=border(px,pz-.04)-border(px,pz+.04),n=Math.hypot(dx,dz);
          if(n>1e-7) push(dx/n,dz/n,d+R);
        }
        for(const [x,z,r] of coast.edges){
          const dx=px-x,dz=pz-z,len=Math.hypot(dx,dz);
          if(len<r+R)push(len?dx/len:1,len?dz/len:0,r+R-len);
        }
      } else {
        // Außenrand, auf Wunsch mit runden Ecken
        const cx = Math.abs(p.x + rx) - w + rc, cz = Math.abs(p.z + rz) - l + rc;
        if (rc && cx > 0 && cz > 0) {
          const d = Math.hypot(cx, cz);
          if (d > rc - R) push((-Math.sign(p.x) * cx) / d, (-Math.sign(p.z) * cz) / d, d - rc + R);
          // In der Ecke gibt es keine geraden Wände
        }
        const ox = Math.abs(p.x + rx) + R - w, oz = Math.abs(p.z + rz) + R - l;
        if (ox > 0) push(-Math.sign(p.x), 0, ox);
        if (oz > 0) push(0, -Math.sign(p.z), oz);
      }
      for (const e of islands) {
        const [ix, iz, iw, il] = e, x = p.x + rx - ix, z = p.z + rz - iz;
        if (Math.abs(x) > iw + R || Math.abs(z) > il + R) continue;
        const r = radius(e, x, z), qx = clamp(x, r - iw, iw - r), qz = clamp(z, r - il, il - r), d = Math.hypot(x - qx, z - qz);
        if (d >= R + r) continue;
        if (d > 1e-4) push((x - qx) / d, (z - qz) / d, R + r - d);
        else if (iw - Math.abs(x) < il - Math.abs(z)) push(Math.sign(x) || 1, 0, iw - Math.abs(x) + R);
        else push(0, Math.sign(z) || 1, il - Math.abs(z) + R);
      }
    }
    p.hit = hit;
  }

  /* Auto gegen Auto: je drei Kreise. Stoß an Schwerpunkt plus etwas Drehung. */
  function collide(a, b) {
    const dx0 = b.x - a.x, dz0 = b.z - a.z;
    if (dx0 * dx0 + dz0 * dz0 > 30) return 0;
    const R = 0.92, O = [-1.3, 0, 1.3];
    let best = null;
    for (const i of O)
      for (const j of O) {
        const ax = a.x + Math.sin(a.heading) * i, az = a.z + Math.cos(a.heading) * i,
          bx = b.x + Math.sin(b.heading) * j, bz = b.z + Math.cos(b.heading) * j,
          d = Math.hypot(bx - ax, bz - az);
        if (d < 2 * R && (!best || d < best.d)) best = { d, nx: d > 1e-3 ? (bx - ax) / d : 1, nz: d > 1e-3 ? (bz - az) / d : 0, i, j };
      }
    if (!best) return 0;
    const { nx, nz, d, i, j } = best, push = (2 * R - d) / 2;
    a.x -= nx * push;
    a.z -= nz * push;
    b.x += nx * push;
    b.z += nz * push;
    const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (vn <= 0) return 0;
    const J = vn * 0.6;
    a.vx -= nx * J;
    a.vz -= nz * J;
    b.vx += nx * J;
    b.vz += nz * J;
    const twist = (c, o, s) => (c.yaw = clamp(c.yaw + s * o * (Math.cos(c.heading) * nx - Math.sin(c.heading) * nz) * J * 0.16, -2.6, 2.6));
    twist(a, i, -1);
    twist(b, j, 1);
    return vn;
  }

  return { CARS, facts, TRACKS, TUNE, makeTrack, nearest, spawn, newCar, stepCar, collide, boxDist, clamp, wrap, smooth };
});
