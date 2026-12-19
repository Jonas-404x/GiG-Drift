/* Auto-Optik: lädt die aufbereiteten Modelle und baut daraus beliebig viele Autos mit eigener Farbe.
   Aufbereitung: blender/prepare_car.py, Quellen und Lizenzen: public/models/CREDITS.md */
import { hover } from "./hover.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTex } from "./world.js";
import { plateTex, bannerTex, carbonTex, titanTex } from "./decals.js";
import { Dice } from "./dice.js";
import { Dash, DASH } from "./dash.js";
import { cheapen } from "./cheap.js";
import { livery, dropLivery, wrapPaint } from "./livery.js";
import { steerWheel } from "./steer.js";
import { sidewall } from "./decals.js";
import { splitStock } from "./stock.js";
import { Crash, crackGlass, crackUniform, hurtPaint } from "./crash.js";
const TUNE = window.GiGDriftTune, { LIGHT } = TUNE, { clamp, degToRad } = THREE.MathUtils;

export const PAINTS = [
  ["Perlweiß", "#eceae4"], ["Bay-Blau", "#0b3fa8"], ["Mitternacht", "#3a1466"], ["Aka-Rot", "#b3121a"],
  ["Sonnenorange", "#e2560f"], ["Wasabi", "#6fae1f"], ["Tiefschwarz", "#0a0a0c"], ["Stahlsilber", "#8b929b"], ["Sakura", "#e58cae"], ["Zitrone", "#e5bd10"],
];
export const RIMS = [["Poliert", "#dfe3e8"], ["Weiß", "#f0f0f0"], ["Bronze", "#9a6a32"], ["Graphit", "#34363b"], ["Schwarz", "#0d0d0f"], ["Gold", "#d9a520"], ["Rot", "#b3121a"]];
const DEFAULT = { s15: ["#eceae4", "#dfe3e8"], sx180: ["#b3121a", "#f0f0f0"], ae86: ["#eceae4", "#34363b"], rx7: ["#e5bd10", "#9a6a32"], r34: ["#0b3fa8", "#d9a520"], m3: ["#8b929b", "#dfe3e8"], lp770: ["#34363b", "#34363b"] };
export const CAR_IDS = Object.keys(DEFAULT);
export const defaultLook = (car) => ({ ...TUNE.BASE, car, paint: DEFAULT[car][0], rim: DEFAULT[car][1] });
// Welches Auto ein Bot fährt, steht in drift-game.js (BOT_CARS)
export const BOT_LOOKS = [
  { paint: "#b3121a", rim: "#f0f0f0" }, { paint: "#eceae4", rim: "#34363b" }, { paint: "#e5bd10", rim: "#9a6a32" },
  { paint: "#0b3fa8", rim: "#d9a520" }, { paint: "#3a1466", rim: "#f0f0f0" }, { paint: "#b3121a", rim: "#dfe3e8" }, { paint: "#e58cae", rim: "#f0f0f0" },
];

/* Werkstoffe der Lampen je Auto. Sie leuchten selbst, deshalb sitzt das Licht immer genau im Glas.
   white = wie stark auch farblose Stellen hinten rot leuchten (klare Rückleuchten),
   gain = Ausgleich für dunkle Texturen, Autos mit Klappscheinwerfern blinken nur fest im Stoßfänger, bulbs = eigene Lampen hinter dem Glas, wenn das Modell keine hat, turn = Blinker daneben. */
const LAMPS = {
  s15: { mats: /lights_lod0|k_tail$/, eye: [0.55, 0.488, 1.97], white: 0.1, gain: 2.6, bulbs: [0.55, 0.488, 1.915, 0.034], turn: [0.67, 0.47, 1.885, 0.017] },
  sx180: { mats: /vehiclelights|94_lights|headlight/, eye: [0.51, 0.52, 2.02], white: 0.05, gain: 1.5, beam: 7, turn: [0.464, 0.388, 2.135, 0.02, 0.088, 0.05] },
  ae86: { mats: /Reflector|TailightFrame/, eye: [0.51, 0.69, 1.98], white: 0.5, gain: 1.7, beam: 34 },
  rx7: { mats: /Headlight_textures|poplamp/, eye: [0.61, 0.7, 1.92], white: 0.05, gain: 1.6 },
  r34: { mats: /lamp_(head|tail|inner|reverse|front|fog)/, eye: [0.5, 0.61, 2.1], white: 0.03, gain: 0.3, head: { lamp_front: 0, lamp_head: 9 }, bulbs: [0.47, 0.612, 2.02, 0.034], turn: [0.63, 0.45, 2.0, 0.015] },
  m3: { mats: /Glass_ext-red|Glass_-_Red|Headlamp_bulb/, eye: [0.56, 0.6, 2.05], white: 0.1, gain: 1.8 },
  lp770: { mats: /LIGT/, eye: [0.7, 0.53, 2.1], white: 0.1, gain: 1.2 },
};
// Augenhöhe auf dem Fahrersitz (+x ist links). Der RX-7 fehlt: sein Modell hat innen nur Platzhalter.
export const EYES = { s15: [-0.34, 1.0, -0.4], sx180: [0.34, 0.93, -0.34], ae86: [-0.34, 1.05, -0.45], r34: [-0.32, 1.05, -0.24], m3: [0.34, 1.07, -0.28], lp770: [0.35, 0.93, -0.3] };
/* kind: 0 = Lampe leuchtet und blinkt, 1 = im Klappscheinwerfer (nur Fahrlicht), 2 = fest daneben (nur Blinker und Standlicht) */
function lampMaterial(src, uni, { white, gain = 1, head, beam = 1 }, shift, kind) {
  const m = src.clone();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni, { uWhite: { value: white }, uGain: { value: gain }, uShift: { value: shift }, uFront: { value: new THREE.Vector2(...[[1, 1], [1, 0], [0.12, 1]][kind]) }, uBeam: { value: head ? head[src.name.replace(/\.\d+$/, "")] ?? 1 : kind === 1 ? beam : 1 } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uShift; varying vec2 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt=vec2(position.x,position.z+uShift);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 uFront; uniform vec3 uHeadC; uniform float uBeam,uTail,uHead,uWhite,uGain,uRev,uSmoke; uniform vec2 uTurn; uniform vec4 uLive; uniform vec3 uFlashL,uFlashR; varying vec2 vAt;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        { vec3 c=diffuseColor.rgb; float l=max(c.r,max(c.g,c.b)), red=max(0.,c.r-max(c.g,c.b)), back=smoothstep(-1.35,-1.6,vAt.y), front=smoothstep(1.35,1.6,vAt.y), s=abs(vAt.x);
          float turn=(vAt.x>0.?uTurn.x:uTurn.y)*smoothstep(.44,.6,s), lit=red+l*uWhite;
          totalEmissiveRadiance+=vec3(1.,.045,.02)*uTail*uGain*lit*back*(1.-.8*turn)
            +vec3(.95,.97,1.)*uRev*l*back*smoothstep(.62,.5,s)*.8
            +vec3(1.,.3,.015)*turn*(6.*l+8.*lit)*(back+front*uFront.y)
            +uHeadC*uHead*uBeam*l*l*front*uFront.x+(vAt.x>0.?uFlashL:uFlashR)*l*front*uFront.x;
          // Getönte Rückleuchten: dunkles Glas, das Licht kommt etwas schwächer durch
          totalEmissiveRadiance*=1.-back*uSmoke*.35; diffuseColor.rgb*=1.-back*uSmoke;
          // Zerschlagene Lampen bleiben dunkel
          float live=vAt.y>0.?(vAt.x>0.?uLive.x:uLive.y):(vAt.x>0.?uLive.z:uLive.w); totalEmissiveRadiance*=live; }`);
  };
  m.customProgramCacheKey = () => "lamp6";
  return m;
}

/* Autos hinterlassen in der Schablone eine 1. Was nur auf den Boden gehört (Licht, Schatten, Reifenspuren),
   malt überall sonst: so färbt der Schein unter dem Auto nie Schweller, Felgen oder Anbauteile ein. */
export const onGround = (m) => Object.assign(m, { stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 1 });
export const onCar = (m) => Object.assign(m, { stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp });

/* Licht unter dem Auto: Abstand zum Umriss des Autos gibt den Verlauf, die Runde um das Auto den Ablauf */
const GLOW_MODE = Object.fromEntries(TUNE.GLOWP.map(([k], i) => [k, i]));
function glowMaterial(size) {
  return onGround(new THREE.ShaderMaterial({
    uniforms: { cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, size: { value: size }, zone: { value: new THREE.Vector3(1, 1, 1) }, t: { value: 0 }, mode: { value: 0 }, k: { value: 1 }, h: { value: 0.13 }, rev: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 cA,cB,zone; uniform vec2 size; uniform float t,mode,k,h,rev; varying vec2 vP;
      vec3 hue(float x){ return clamp(abs(mod(x*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
      void main(){
        vec2 q=abs(vP)-size+.35; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.35;
        // Je höher das Auto, desto breiter und schwächer der Schein
        float w=.2+h*1.9, spread=d>0.?exp(-d*d/(w*w)-d*1.1):exp(d*1.5);
        float side=smoothstep(-.1,.1,abs(vP.x)/size.x-abs(vP.y)/size.y), on=mix(vP.y>0.?zone.x:zone.z,zone.y,side);
        float a=atan(vP.x/size.x,vP.y/size.y)/6.2831853+.5, m=1.; vec3 c=cA;
        if(mode<.5) m=1.;
        else if(mode<1.5) m=.3+.7*(.5+.5*sin(t*2.1));
        else if(mode<2.5){ float f=fract(a*2.-t*.55); m=.07+1.5*pow(f,4.)*smoothstep(1.,.93,f); }
        else if(mode<3.5) c=mix(cA,cB,.5+.5*sin(t*1.5));
        else if(mode<4.5) c=mix(cB,cA,smoothstep(-.9,.9,vP.y));
        else if(mode<5.5) c=mix(vec3(.04),vec3(1.),hue(fract(a+t*.16)));
        else if(mode<6.5) m=.16+1.35*rev*rev;
        else { float f=fract(t*.9); m=step(fract(f*8.),.5)*step(f,.375)+.05; c=mod(floor(t*.9),2.)<.5?cA:cB; }
        float fade=smoothstep(1.5,.7,d);
        gl_FragColor=vec4(c*m*on*k*spread*fade*(.34/(.2+h*1.1)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

/* ---------- Werkstoffe mit fester Rolle ---------- */
let shared;
function common() {
  const std = (color, roughness, metalness = 0, o) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  return (shared ??= {
    glass: std(0x0a0f12, 0.03, 0.2, { transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
    lens: std(0xe8eef4, 0.04, 0, { transparent: true, opacity: 0.18, depthWrite: false }),
    tyre: std(0x141416, 0.86),
    disc: std(0x8f9399, 0.32, 0.95),
    caliper: std(0xc22a12, 0.4, 0.1),
    chrome: std(0xdfe3e8, 0.1, 1),
    mirror: std(0xcfd6dc, 0.03, 1),
    bolt: std(0xb9bdc4, 0.25, 1),
    seat: std(0x1b1b1f, 0.92),
    interior: std(0x151518, 0.85),
    under: std(0x1d1d21, 0.7, 0.3),
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide }),
  });
}

/* Leere Folie: gilt, solange kein Design gewählt ist */
const blank = () => (blank.t ??= Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }));

/* ---------- Laden ---------- */
/* Die Prüfsumme in der Adresse sorgt dafür, dass GLB und JSON immer zusammenpassen. Ohne sie nahm der Browser nach einem
   Update die alte GLB aus seinem Speicher und die neue JSON vom Server, und das Auto ließ sich nicht mehr zusammenbauen. */
const FILES = window.GiGDriftFiles || {};
const address = (url, n = 0) => {
  const v = FILES[url.replace(/^.*?models\//, "")];
  // Ab dem zweiten Versuch am Zwischenspeicher vorbei, falls dort etwas Halbes liegt
  return url + (v ? "?v=" + v : "?") + (n ? "&n=" + n + Date.now().toString(36) : "");
};
/* Kommt 20 Sekunden lang nichts an, gilt die Verbindung als tot */
const alive = (start) => new Promise((ok, no) => {
  let t;
  const beat = () => (clearTimeout(t), (t = setTimeout(() => no(Error("Keine Antwort vom Server")), 20000)));
  beat();
  start(beat).then(ok, no).finally(() => clearTimeout(t));
});
const fetchModel = (url, onprogress) => stubborn((n) => alive((beat) => (loader ??= newLoader()).loadAsync(address(url, n), (e) => (beat(), onprogress?.(e)))));
const fetchJson = (url) => stubborn((n) => alive(() => fetch(address(url, n)).then((r) => (r.ok ? r.json() : Promise.reject(Error(r.status + " " + url))))));
/* Wackelige Leitung oder aufwachender Server: erst nach drei Versuchen aufgeben */
async function stubborn(job) {
  for (let n = 0; ; n++)
    try {
      return await job(n);
    } catch (e) {
      if (n > 1) throw e;
      await new Promise((ok) => setTimeout(ok, 700 * (n * 2 + 1)));
    }
}
const cache = new Map();
let loader;
const newLoader = () => new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("/vendor/three/addons/libs/draco/gltf/"));
/* low: false = voll, true = leichte Fassung mit derselben Form, "far" = nur für Autos in einiger Entfernung */
export function loadCar(id = "s15", low = false, base = "models/", onprogress) {
  const key = id + (low === "far" ? "_far" : low ? "_low" : "");
  if (!cache.has(key)) {
    const job = Promise.all([fetchModel(base + key + ".glb", onprogress), fetchJson(`${base}${id}.json`)]).then(([g, info]) => prepare(g, info, id, low));
    job.catch(() => cache.delete(key));
    cache.set(key, job);
  }
  return cache.get(key);
}
/* Beliebige Modelldatei, mit denselben Versuchen bei wackeliger Leitung */
export const loadModel = (url) => fetchModel(url);
/* Das beste Modell, das sich laden lässt: erst die gewünschte Fassung, sonst die nächst einfachere */
export async function loadBest(id, low, base, onprogress) {
  let err;
  for (const l of low ? [true, "far"] : [false, true, "far"])
    try {
      return await loadCar(id, l, base, onprogress);
    } catch (e) {
      console.warn("Auto", id, l, e);
      err ??= e;
    }
  throw err;
}
/* Was von einem Auto schon da ist, das genaueste zuerst; sonst die kleine Fernfassung */
export const loadHandy = (id) => cache.get(id) || cache.get(id + "_low") || loadCar(id, "far");
/* Einzelteile fürs Tuning: Räder anderer Autos und Anbauteile */
const kits = new Map(), done = new Map();
function piece(key, url, make) {
  if (!kits.has(key)) {
    const job = fetchModel(url).then((g) => (done.set(key, make(g)), done.get(key)));
    job.catch(() => kits.delete(key));
    kits.set(key, job);
  }
  return kits.get(key);
}
/* Platz für die Bremse hinter einer Felge: ab welchem x die Speichen beginnen und wie weit innen das Felgenbett liegt,
   bezogen auf Reifenradius 1 (x in Metern des Modells) */
const rooms = new WeakMap();
function roomOf(parts, r) {
  if (rooms.has(parts)) return rooms.get(parts);
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  let spoke = 9, bed = 9;
  for (const [name, g] of parts) {
    if (!["rim", "bolt", "chrome", "black"].includes(name)) continue;
    const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const id = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
      c.set(0, 0, 0);
      for (const k of id) c.add(v.fromBufferAttribute(p, k));
      for (const q of [c.multiplyScalar(1 / 3).clone(), ...id.map((k) => v.clone().fromBufferAttribute(p, k))]) {
        const d = Math.hypot(q.y, q.z) / r;
        if (d > 0.2 && d < 0.56) spoke = Math.min(spoke, q.x);
        if (d > 0.56 && q.x < 0.02) bed = Math.min(bed, d);
      }
    }
  }
  const o = { spoke, bed };
  rooms.set(parts, o);
  return o;
}
function sizeOf(parts) {
  if (!rooms.has(parts)) {
    let x = -9, r = 0;
    for (const [, g] of parts) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) (x = Math.max(x, p.getX(i))), (r = Math.max(r, Math.hypot(p.getY(i), p.getZ(i))));
    }
    rooms.set(parts, { x, r });
  }
  return rooms.get(parts);
}
const loadWheel = (id, low, base) => piece("w" + id + low, `${base}wheels/${id}${low ? "_low" : ""}.glb`, (g) => {
  const parts = Object.values(prepare(g, { pivots: {} }, "", false).parts)[0], t = parts.find((p) => p[0] === "tyre")[1];
  t.computeBoundingBox();
  const b = t.boundingBox;
  const r = (b.max.y - b.min.y) / 2;
  wheelAt(parts, r);
  return { parts, r, w: b.max.x - b.min.x };
});
const loadParts = (id, base) => piece("p" + id, `${base}${id}_parts.glb`, (g) => Object.fromEntries(g.scene.children.map((o) => {
  const l = [];
  o.traverse((m) => m.isMesh && l.push([m.material.name.replace(/\.\d+$/, ""), m.geometry]));
  return [o.name, l];
})));
export const hasStrobe = (l, k) => (l.strobe || "").split(",").includes(k);
const foreign = (l) => l.wheel && l.wheel !== "orig" && l.wheel !== l.car;
const wants = (l) => TUNE.PARTS[l.car] && (Object.keys(TUNE.PARTS[l.car]).some((k) => l[k]) || hasStrobe(l, "bay") || hasStrobe(l, "grill"));
/* Alles, was ein Aussehen außer dem Automodell braucht */
export const loadPiece = (kind, id, low, base = "models/") => (kind === "wheel" ? loadWheel(id, low, base) : loadParts(id, base));
export const loadKit = (l, low = false, base = "models/") => Promise.all([foreign(l) && loadWheel(l.wheel, low, base), wants(l) && loadParts(l.car, base)]);

/* Draco liefert teils normierte Ganzzahlen: zum Zusammenfassen alles auf Gleitkomma */
function merge(list) {
  for (const g of list) {
    for (const a of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(a)) g.deleteAttribute(a);
    for (const a of ["position", "normal"]) {
      const s = g.attributes[a], t = new Float32Array(s.count * 3);
      for (let i = 0; i < s.count; i++) t.set([s.getX(i), s.getY(i), s.getZ(i)], i * 3);
      g.setAttribute(a, new THREE.BufferAttribute(t, 3));
    }
  }
  return mergeGeometries(list);
}
/* Alles ohne Textur kommt mit Eckfarben in ein gemeinsames Netz: spart viele Zeichenaufrufe je Auto */
function prepare(gltf, info, id, low) {
  const out = { id, info, low, parts: {} }, C = common(), extra = [];
  for (const root of gltf.scene.children) {
    // Die leichte Fassung öffnet nie: Klappen wandern an ihren Platz in der Karosserie
    const flap = low && SWING[root.name], bins = { solid: [], metal: [] }, parts = [];
    root.updateMatrixWorld(true);
    // Deckel in Carbon: Haube und Heckklappe bekommen einen eigenen Namen
    const lid = { hood: "bonnet", trunk: "boot" }[root.name];
    const inv = root.matrixWorld.clone().invert();
    root.traverse((m) => {
      if (!m.isMesh) return;
      if (!low) for (const tex of [m.material.map, m.material.normalMap, m.material.emissiveMap])
        if (tex) tex.anisotropy = 4;
      const mat = m.material, g = m.geometry;
      let name = mat.name.replace(/\.\d+$/, "");
      if (lid && name === "paint") name = lid;
      if (m !== root) g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      if (name === "bonnet" || name === "boot") {
        // Haube gibt es in Wagenfarbe und Carbon: Muster gleichmäßig von oben auflegen
        const p = g.attributes.position, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) uv.set([p.getX(i), p.getY(i) * 0.7 - p.getZ(i)], i * 2);
        g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        return parts.push([name, g]);
      }
      if (name === "paint" || name === "rim" || C[name]) return parts.push([name, g]);
      if (LAMPS[id]?.mats.test(name)) {
        // Verschiebung des Teils merken, damit vorn und hinten auch an Klappen stimmt
        g.userData.lamp = { shift: root.name === "body" ? 0 : info.pivots[root.name][2], kind: !info.pop ? 0 : root.name.startsWith("pop_") ? 1 : 2 };
        return parts.push([name, g, mat]);
      }
      if (!mat.map && !mat.transparent && !mat.normalMap) {
        const n = g.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) mat.color.toArray(col, i * 3);
        for (const a of Object.keys(g.attributes)) if (!["position", "normal"].includes(a)) g.deleteAttribute(a);
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        bins[mat.metalness > 0.5 ? "metal" : "solid"].push(g);
        return mat.dispose();
      }
      mat.envMapIntensity = 0.9;
      if (mat.transparent) mat.depthWrite = false;
      parts.push([name, g, mat]);
    });
    for (const k in bins) if (bins[k].length) parts.push([k, merge(bins[k])]);
    if (!flap && root.name !== "body" && info.pivots[root.name])
      for (const [name, g] of parts)
        if (["paint", "bonnet", "boot", "glass"].includes(name)) {
          // Lage am geschlossenen Auto: Designs laufen so über Türen und Hauben durch
          const n = g.attributes.position.count, at = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) at.set(info.pivots[root.name], i * 3);
          g.setAttribute("aOff", new THREE.BufferAttribute(at, 3));
        }
    // Serienflügel und Endrohre als eigene Teile, damit sie einem anderen Teil Platz machen können
    for (const [n, taken] of splitStock(id, root.name, parts, info.pivots?.[root.name])) {
      if (flap) for (const p of taken) p[1].translate(...info.pivots[root.name]);
      (out.stock ??= {})[n] = { at: flap ? "body" : root.name, parts: taken };
    }
    if (flap) {
      for (const p of parts) p[1].translate(...info.pivots[root.name]);
      extra.push(...parts);
    } else out.parts[root.name] = parts;
  }
  if (low) {
    // Je Werkstoff ein Netz
    const by = new Map();
    for (const p of [...out.parts.body, ...extra]) {
      const k = p[2] || p[0];
      by.set(k, [...(by.get(k) || []), p]);
    }
    out.parts.body = [...by.values()].flatMap((l) => (l.length > 1 && !l[0][2] ? [[l[0][0], merge(l.map((p) => p[1]))]] : l));
  }
  out.has = (n) => !!out.parts[n];
  return out;
}

export const shadowTex = () => (shadowTex.t ??= canvasTex(128, 256, (g, w, h) => {
  g.filter = "blur(13px)";
  g.fillStyle = "rgba(0,0,0,.95)";
  g.beginPath();
  g.roundRect(26, 26, w - 52, h - 52, 22);
  g.fill();
}));
/* Schein auf der Straße: zwei Kegel, die an den Lampen schmal beginnen und nach vorn breiter und schwächer werden */
export const BEAM_W = 12, BEAM_L = 22;
export const beamTex = () => (beamTex.t ??= canvasTex(192, 352, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = (1 - (y + 0.5) / h) * BEAM_L, X = ((x + 0.5) / w - 0.5) * BEAM_W, near = clamp(d / 1.6, 0, 1), far = clamp((BEAM_L - d) / 9, 0, 1), i = (y * w + x) * 4;
      let a = 0;
      for (const o of [-1, 1]) {
        const r = 0.2 + d * 0.19, u = (X - o * (0.55 + d * 0.035)) / r;
        a += Math.exp(-u * u) / (1 + d * 0.11);
      }
      a *= near * near * smooth(far) * smooth(clamp((BEAM_W / 2 - Math.abs(X)) / 1.6, 0, 1));
      img.data.set([214, 226, 255, Math.min(255, a * 125)], i);
    }
  g.putImageData(img, 0, 0);
}));
/* Ein Punktstrahler wird direkt vor der Lampe unendlich hell und brennt einen weißen Fleck in jede nahe Wand.
   Ein Scheinwerfer ist eine Fläche: unter 7 m nimmt seine Helligkeit nicht weiter zu. Erkannt am eigenen Abfall. */
const HEADLIGHT = 1.2505;
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace("pow( lightDistance, decayExponent )", `pow( abs( decayExponent - ${HEADLIGHT} ) < .0002 ? max( lightDistance, 7.0 ) : lightDistance, decayExponent )`);
const smooth = (t) => t * t * (3 - 2 * t);
// Öffnungswinkel: Türen schwenken vorn angeschlagen nach außen, Klappen um die Querachse
const SWING = { door_l: ["y", -1.12], door_r: ["y", 1.12], hood: ["x", -0.95], trunk: ["x", 0.95] };
// Scherentüren schwenken vorn nach oben
const SCISSOR = { door_l: ["x", 0.98], door_r: ["x", 0.98] };
// Bei diesen Autos gehört die Heckscheibe zur Klappe
const HATCH = ["sx180", "ae86", "rx7"];
const swingOf = (id, n) => (id === "lp770" && SCISSOR[n]) || SWING[n];

// Lage des hinteren Kennzeichens: Höhe, Länge, Neigung nach oben
const PLATE = { s15: [0.352, -2.186, 0.51], ae86: [0.647, -1.995, 0.16], sx180: [0.36, -2.27, -0.4], rx7: [0.45, -2.11, -0.1], r34: [0.5, -2.215, 0], m3: [0.74, -2.15, 0.2], lp770: [0.5, -2.405, 0] };
const strobeC = new THREE.Color();
/* Radlauf aus dem Blech messen: je Winkel Abstand der Kante zur Radmitte und wie weit außen sie steht.
   Damit lässt sich Gummi, das bei tiefem Auto und vollem Einschlag durchs Blech stieße, sauber abschneiden. */
const BINS = 13;
function archOf(model, drop) {
  return (model.arch ??= Object.fromEntries(["f", "r"].map((k) => {
    const W = model.info.wheels[k], R = new Array(BINS).fill(9), X = new Array(BINS).fill(0), v = new THREE.Vector3(), near = [];
    for (const [name, geo] of model.parts.body) {
      if (name !== "paint") continue;
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const dy = v.y - W.y + drop, dz = v.z - W.z, d = Math.hypot(dy, dz);
        if (v.x < W.x - 0.14 || dy < 0 || d < W.r * 0.85 || d > W.r * 1.5) continue;
        const b = Math.round((Math.atan2(dy, dz) / Math.PI) * (BINS - 1));
        near.push([b, d, v.x]);
        X[b] = Math.max(X[b], v.x);
      }
    }
    for (const [b, d, x] of near) if (x > X[b] - 0.05 && d < R[b]) R[b] = d;
    // Kante selbst: wie weit außen das Blech dort steht
    const L = X.map((_, b) => near.reduce((m, [c, d, x]) => (c === b && d < R[b] + 0.03 ? Math.max(m, x) : m), 0));
    return [k, { R, X: L.map((x) => x || 9) }];
  })));
}
function tyreMaterial(src, arch, W, drop, inv, wall) {
  const m = src.clone();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wall, { uInv: inv, uR: { value: arch.R }, uX: { value: arch.X }, uC: { value: new THREE.Vector2(W.z, W.y - drop) } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aW; uniform mat4 uInv; varying vec3 vB,vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=aW; vB=(uInv*modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uR[${BINS}],uX[${BINS}]; uniform vec2 uC; varying vec3 vB,vW; uniform float uWall; uniform vec3 uWallC; uniform sampler2D uWallT;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        if(uWall>.5){ float r=length(vW.yz); if(vW.x>0.){
          // Flanke außen: Ring oder umlaufende Schrift, aw = Lage im Rad, auf Reifenradius 1 gebracht
          float a=atan(vW.y,vW.z)/6.2831853, m=0.;
          if(uWall<1.5) m=textureGrad(uWallT,vec2(fract(-a*2.),(r-.76)/.15),vec2(fwidth(r)*.4,0.),vec2(0.,fwidth(r)/.15)).a*step(.76,r)*step(r,.91);
          else m=smoothstep(.80,.805,r)*smoothstep(uWall>2.5?.83:.89,uWall>2.5?.825:.885,r);
          diffuseColor.rgb=mix(diffuseColor.rgb,uWallC,m); } }`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        { vec2 q=vB.zy-uC; if(q.y>0.){ float a=atan(q.y,q.x)/3.14159265*${BINS - 1}.; int i=int(clamp(floor(a),0.,${BINS - 2}.)); float f=a-float(i);
          float o=length(q)-mix(uR[i],uR[i+1],f); if(o>-.004&&abs(vB.x)>mix(uX[i],uX[i+1],f)-.03-o*1.8) discard; } }`);
  };
  m.customProgramCacheKey = () => "tyre2";
  return m;
}
/* Zweifarbige Felge: der Rand außen bekommt eine eigene Farbe */
function lipRim(m, U) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aW; varying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=aW;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uLip; uniform float uLipOn; varying vec3 vW;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,uLip,uLipOn*smoothstep(.595,.605,length(vW.yz)));");
  };
  m.customProgramCacheKey = () => "rim1";
}
/* Lage jedes Punkts im Rad, auf Reifenradius 1 gebracht: so passen Schrift und Rand auf jede Größe */
function wheelAt(parts, r) {
  for (const [name, g] of parts) {
    if (g.attributes.aW || !["tyre", "rim"].includes(name)) continue;
    const p = g.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) a.set([p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r], i * 3);
    g.setAttribute("aW", new THREE.BufferAttribute(a, 3));
  }
}
let extra;
function extraMats() {
  const phys = (o) => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
  const std = (o) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
  return (extra ??= {
    carbon: phys({ map: carbonTex(), roughness: 0.42, metalness: 0.35 }),
    black: phys({ color: 0x0b0b0d, roughness: 0.3 }),
    metal: std({ color: 0xb4b8bf, roughness: 0.28, metalness: 1 }),
    titan: std({ map: titanTex(), roughness: 0.2, metalness: 1 }),
    soot: new THREE.MeshBasicMaterial({ color: 0x020202, side: THREE.DoubleSide }), // Innenwand des Rohrs: von beiden Seiten und ohne Licht, sonst wirkt es wie zugeschweißt
    strap: std({ color: 0xc81e14, roughness: 0.35 }),
  });
}

export const BAY_FLASH = 0.7;
/* Schatten wirft nur, was man dem Umriss ansieht. Schrauben, Sitze und Lampen stecken ohnehin im Schatten der Karosserie,
   kosten aber je Auto und Ansicht einen eigenen Zeichenvorgang. */
const HIDDEN = /interior|seat|cinture|alcantara|carpet|dash|gauge|strut|details|under|lamp|light|chrome|mirror|intcool|bolt|disc|caliper/i;
function shapesShadow(m) {
  if (/^(tyre|rim)$/.test(m.material.name || m.userData.role)) return true;
  m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
  return m.geometry.boundingSphere.radius > 0.28 && !HIDDEN.test(m.userData.role || m.material.name);
}
/* Scheibentönungen und Farben des Scheinwerferlichts */
const GLASS = {
  light: { c: 0x07090b, o: { opacity: 0.62 } }, dark: { c: 0x040506, o: { opacity: 0.82 } }, limo: { c: 0x020203, o: { opacity: 0.965 } },
  blue: { c: 0x0a2c6a, o: { opacity: 0.66 } }, gold: { c: 0xa8742a, o: { opacity: 0.84, metalness: 0.9, roughness: 0.08 } }, neo: { c: 0x5a2a9a, o: { opacity: 0.8, metalness: 0.85, roughness: 0.05 } },
};
const BEAMS = { "": [0.86, 0.93, 1], warm: [1, 0.8, 0.55], yellow: [1, 0.72, 0.12], ice: [0.5, 0.78, 1.1], violet: [0.72, 0.4, 1.1], green: [0.35, 1, 0.4] };
export class Car {
  /* own = Auto eines Fahrers vor diesem Bildschirm: nur dort laufen Instrumente und Würfel */
  constructor(model, look, q = 2, base = "models/", reflection = null, own = true, potato = false) {
    const C = common();
    this.model = model;
    this.base = base;
    this.q = q;
    this.own = own;
    this.group = new THREE.Group();
    this.group.rotation.order = "YXZ";
    this.body = new THREE.Group();
    this.body.rotation.order = "YXZ";
    this.group.add(this.body);
    this.mats = {
      paint: q > 0 ? new THREE.MeshPhysicalMaterial({ roughness: 0.36, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.25, side: THREE.DoubleSide }),
      rim: new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.95, side: THREE.DoubleSide }),
    };
    this.wrap = { uLiv: { value: blank() } };
    wrapPaint(this.mats.paint, this.wrap);
    hurtPaint(this.mats.paint);
    this.mats.glass = C.glass.clone();
    crackGlass(this.mats.glass, (this.crackU = crackUniform()));
    if (reflection) {
      // Lokale Instanzen, damit die Garage und andere Fahrzeuge unverändert bleiben.
      for (const role of ["chrome", "mirror"]) this.mats[role] = C[role].clone();
      for (const role of ["paint","rim","glass","chrome","mirror"]) this.mats[role].envMap = reflection;
      this.mats.paint.envMapIntensity = .92;
      this.mats.paint.roughness = .30;
      this.mats.paint.clearcoatRoughness = .055;
      this.mats.glass.envMapIntensity = .78;
    }
    this.lampU = { uTail: { value: 0 }, uHead: { value: 0 }, uRev: { value: 0 }, uTurn: { value: new THREE.Vector2() }, uFlashL: { value: new THREE.Color(0) }, uHeadC: { value: new THREE.Color(0.86, 0.93, 1) }, uSmoke: { value: 0 }, uFlashR: { value: new THREE.Color(0) }, uLive: { value: new THREE.Vector4(1, 1, 1, 1) } };
    this.eye = LAMPS[model.id].eye;
    this.crash = new Crash(this);
    this.mats.bonnet = this.mats.boot = this.mats.paint;
    const lampOf = (m, g) => {
      const L = g.userData.lamp;
      if (!L) return m;
      const k = "lamp" + m.uuid + L.kind + L.shift;
      return (this.mats[k] ??= lampMaterial(m, this.lampU, LAMPS[model.id], L.shift, L.kind));
    };
    const add = (this.add = (parent, parts = []) => {
      for (const [name, geo, mat] of parts) {
        const m = new THREE.Mesh(geo, mat ? lampOf(mat, geo) : this.mats[name] || C[name]);
        // Schatten der leichten Autos: Blech und Räder genügen
        m.userData.role = name;
        m.castShadow = !m.material.transparent && (!model.low || name === "paint" || name === "tyre");
        m.receiveShadow = true;
        if (m.material.transparent) m.renderOrder = name === "glass" ? 3 : 2;
        parent.add(m);
      }
    });
    const M = model.parts, I = model.info;
    add(this.body, M.body);
    this.flaps = {};
    for (const n of Object.keys(SWING)) {
      if (!M[n]) continue;
      const g = new THREE.Group();
      g.position.set(...I.pivots[n]);
      add(g, M[n]);
      this.body.add(g);
      this.flaps[n] = { g, now: 0, want: 0 };
    }
    // Serienteile, die sich abbauen lassen
    this.stock = {};
    this.addStock(model, add);
    // Klappscheinwerfer: Deckel und Lampe an einem Gelenk, die Lampe verschwindet ganz, wenn zu
    this.pops = [];
    for (const n of ["pop_l", "pop_r"]) {
      if (!M[n]) continue;
      const g = new THREE.Group(), inner = new THREE.Group();
      g.position.set(...I.pivots[n]);
      g.add(inner);
      this.body.add(g);
      this.pops.push({ n, g, inner });
      this.addPop(this.pops.at(-1), M[n], add);
    }
    if (M.steer) {
      const g = (this.wheel = new THREE.Group());
      g.position.set(...I.pivots.steer);
      this.wheelAxis = new THREE.Vector3(...I.steer);
      add((this.ownSteer = new THREE.Group()), M.steer);
      g.add(this.ownSteer);
      this.body.add(g);
    }
    for (const n of ["plate", "exhaust"]) {
      if (!M[n]) continue;
      add((this[n] = new THREE.Group()), M[n]);
      this.body.add(this[n]);
    }
    this.potato = potato;
    const mine = own;
    if (DASH[model.id] && mine) this.dash = new Dash(this, model.id);
    if (M.dice_a && mine) this.dice = new Dice(this, M);
    // Karosserie so weit absenken, wie die Räder im Modell über dem Boden schwebten
    this.drop = ["f", "r"].reduce((a, k) => a + ((I.wheels[k].y - (I.wheels[k].was ?? I.wheels[k].y)) / 2 || 0), 0);
    this.body.position.y = this.drop;
    this.inv = { value: new THREE.Matrix4() };
    const arch = archOf(model, this.drop);
    this.side = { uWall: { value: 0 }, uWallC: { value: new THREE.Color(1, 1, 1) }, uWallT: { value: blank() } };
    for (const k of ["f", "r"]) this.mats["tyre_" + k] = tyreMaterial(C.tyre, arch[k], I.wheels[k], this.drop, this.inv, this.side);
    this.lip = { uLip: { value: new THREE.Color() }, uLipOn: { value: 0 } };
    lipRim(this.mats.rim, this.lip);
    this.mats.caliper = C.caliper.clone();
    /* Aufbau je Rad: hub lenkt, tilt gibt den Sturz, spin dreht um die exakte Achse */
    this.wheels = ["f", "r"].flatMap((k) => [1, -1].map((side) => {
      const W = I.wheels[k], hub = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(), wheel = new THREE.Group(), brake = new THREE.Group();
      hub.position.set(W.x * side, W.y, W.z);
      tilt.rotation.z = W.camber * side;
      // Rechts um die Hochachse gedreht: Speichen zeigen dann wie beim echten Auto nach außen
      wheel.rotation.y = side > 0 ? 0 : Math.PI;
      brake.scale.x = side;
      const stop = M["brake_" + k] || M.brake_r;
      add(brake, stop);
      wheelAt(M["wheel_" + k] || M.wheel_r, W.r);
      spin.add(wheel);
      tilt.add(spin);
      hub.add(tilt, brake);
      this.group.add(hub);
      return { hub, tilt, spin, wheel, brake, side, W, front: k === "f", r: W.r, stop, own: M["wheel_" + k] || M.wheel_r };
    }));
    const { bulbs, turn } = LAMPS[model.id];
    this.bulbs = [];
    if (turn) {
      this.bulbGeo = [bulbs, turn].map((b) => b && (b[4] ? new THREE.BoxGeometry(b[4], b[5], b[3]) : new THREE.SphereGeometry(b[3], 16, 12)));
      for (const side of [1, -1])
        this.bulbs.push([bulbs, turn].map((at, i) => {
          if (!at) return null;
          const m = (this.mats["bulb" + side + i] = new THREE.MeshBasicMaterial()), b = new THREE.Mesh(this.bulbGeo[i], m);
          b.position.set(at[0] * side, at[1], at[2]);
          this.body.add(b);
          (this.globes ??= []).push(b);
          return m.color;
        }));
    }
    for (const n of ["led_l", "led_r"]) this.mats[n] = new THREE.MeshBasicMaterial({ color: 0x1a1a1e }), (this.mats["bay_" + n] = this.mats[n].clone());
    // Weicher Kontaktschatten, funktioniert auch ohne Schattenkarte
    const sh = (this.contact = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2), onGround(new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }))));
    sh.position.y = 0.03;
    sh.renderOrder = 1;
    const beam = (this.beam = new THREE.Mesh(new THREE.PlaneGeometry(BEAM_W, BEAM_L, 4, 8).rotateX(-Math.PI / 2).rotateY(Math.PI), hover(new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 }), 0.7)));
    beam.position.set(0, 0.09, LAMPS[model.id].eye[2] + BEAM_L / 2);
    beam.renderOrder = 1;
    this.group.add(sh, beam);
    onGround(beam.material);
    // Helligkeit der Lampen: eine Glühlampe braucht einen Moment bis sie voll da ist und glüht nach
    this.lit = { tail: 0, stop: 0, head: 0, high: 0, rev: 0 };
    this.lazy = 1;
    this.dt = 1;
    this.rpm = 0; // 0…1, für das Licht unter dem Auto
    this.spinF = this.spinR = this.steer = this.steerV = 0;
    this.roll = this.pitch = this.clock = 0;
    this.flash = [0, 0];
    this.strobes = true;
    this.built = {};
    this.setLook(look);
    this.lamps(0, 0, 1);
  }
  addStock(model, add) {
    for (const [n, { at, parts }] of Object.entries(model.stock || {})) {
      const g = new THREE.Group();
      add(g, parts);
      (this.flaps[at]?.g || this.body).add(g);
      (this.stock[n] ??= []).push(g);
    }
  }
  addPop(p, parts, add) {
    const lid = (n) => n === "paint" || n === "bonnet";
    add(p.g, parts.filter((e) => lid(e[0])));
    add(p.inner, parts.filter((e) => !lid(e[0])));
  }
  /* Klappscheinwerfer: k 0 zu … 1 offen */
  setPops(k) {
    const { shut = 0, open = 0 } = this.model.info.pop, e = smooth(k);
    this.pop = k;
    for (const p of this.pops) {
      p.g.rotation.x = degToRad(shut * (1 - e) - open * e);
      p.inner.visible = k > 0.01;
    }
  }
  /* Fernfassung dazulegen: hängt an denselben Gelenken und teilt Lack und Lampen */
  addFar(model) {
    if (this.dead || this.far) return;
    this.far = [];
    const put = (parent, parts) => {
      const was = new Set(parent.children);
      this.add(parent, parts);
      for (const m of parent.children) {
        if (was.has(m)) continue;
        // Hinter dem Glas ist nichts mehr: dunkle Scheibe statt durchsichtiger
        if (m.userData.role === "glass") m.material = this.mats.dark ??= new THREE.MeshStandardMaterial({ color: 0x0b0e10, roughness: 0.12 });
        m.userData.lod = true;
        m.visible = false;
        this.far.push(m);
      }
    };
    const M = model.parts;
    for (const p of this.pops) if (M[p.n]) this.addPop(p, M[p.n], put);
    this.addStock(model, put);
    for (const n in M) if (!/^(wheel_|brake_|steer|pop_)/.test(n)) {
      const g = new THREE.Group();
      put(g, M[n]);
      this.body.add(g);
    }
    for (const w of this.wheels) {
      const g = new THREE.Group();
      g.rotation.y = w.side > 0 ? 0 : Math.PI;
      put(g, M["wheel_" + (w.front ? "f" : "r")] || M.wheel_r);
      w.spin.add(g);
    }
    if (this.potato) cheapen(this.group);
    this.group.traverse((m) => m.isMesh && m.userData.lod && !m.material.transparent && !m.material.stencilWrite && onCar(m.material));
  }
  /* Zwischen naher und ferner Fassung wechseln */
  setFar(on) {
    if (!this.far || this.isFar === on) return;
    this.isFar = on;
    for (const root of [this.body, ...this.wheels.map((w) => w.hub)])
      root.traverse((m) => m.isMesh && m.material.blending !== THREE.AdditiveBlending && (m.visible = m.userData.lod ? on : !on));
  }
  setLook(look) {
    const l = (this.look = { ...TUNE.BASE, ...look });
    this.mats.paint.color.set(l.paint);
    this.coat(l.coat);
    this.mats.rim.color.set(l.rim);
    this.dress(l);
    this.trim(l);
    this.tune();
  }
  /* Farben und Oberflächen, für die nichts geladen werden muss */
  trim(l) {
    const R = this.mats.rim, C = common();
    Object.assign(R, l.rimF === "matt" ? { roughness: 0.62, metalness: 0.35 } : l.rimF === "chrome" ? { roughness: 0.04, metalness: 1 } : { roughness: 0.16, metalness: 0.95 });
    this.lip.uLipOn.value = +!!l.lip;
    if (l.lip) this.lip.uLip.value.set(l.lip);
    if (l.calC) this.mats.caliper.color.set(l.calC);
    else this.mats.caliper.color.copy(C.caliper.color);
    const W = this.side, text = ["white", "yellow", "red"].includes(l.letter);
    W.uWall.value = !l.letter ? 0 : text ? 1 : l.letter === "ring" ? 2 : 3;
    W.uWallC.value.set({ yellow: "#e8b90c", red: "#d01c14", redline: "#d01c14" }[l.letter] || "#e6e4dc");
    if (text) W.uWallT.value = sidewall();
    // Scheiben: eigenes Glas nur, wenn getönt
    const G = C.glass, T = GLASS[l.tint];
    if (T || this.mats.glass) {
      const g = (this.mats.glass ??= G.clone());
      Object.assign(g, { opacity: G.opacity, roughness: G.roughness, metalness: G.metalness }, T?.o);
      g.color.copy(G.color);
      if (T) g.color.set(T.c);
      if (T) this.body.traverse((m) => m.userData.role === "glass" && !m.userData.lod && (m.material = g));
    }
    this.lampU.uHeadC.value.setRGB(...(BEAMS[l.lightC] || BEAMS[""]));
    this.lampU.uSmoke.value = { smoke: 0.62, black: 0.9 }[l.tail] || 0;
    const tone = this.lampU.uHeadC.value;
    this.beam.material.color.setRGB(tone.r / 0.86, tone.g / 0.93, tone.b);
    this.spots?.forEach((s) => s.color.setRGB(...(BEAMS[l.lightC] || BEAMS[""])));
    // Lenkrad
    const key = l.steer && l.steer + l.steerC;
    if (this.wheel && (this.built.steer || "") !== key) {
      this.newSteer?.removeFromParent();
      this.newSteer?.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
      this.newSteer = null;
      this.ownSteer.visible = !l.steer;
      if (l.steer) this.wheel.add((this.newSteer = steerWheel(l.steer, l.steerC, this.wheelAxis)));
      this.built.steer = key;
    }
  }
  /* Design auflegen. Das eigene Auto scharf, fremde mit einem Viertel der Bildpunkte */
  dress(l) {
    const was = this.foil;
    this.foil = l.liv ? livery(l, this.model.info, this.foilPx || (this.own && this.q > 0 ? 2048 : 1024)) : null;
    dropLivery(was);
    this.wrap.uLiv.value = this.foil ? this.foil.t : blank();
  }
  /* Lackart: Glanz ist der Grundzustand, alles andere weicht davon ab */
  coat(kind) {
    const m = this.mats.paint, B = (this.gloss ??= { roughness: m.roughness, metalness: m.metalness, clearcoat: m.clearcoat, sheen: m.sheen });
    Object.assign(m, B, kind === "satin" ? { roughness: 0.62, metalness: 0.3, clearcoat: 0 } : kind === "pearl" ? { roughness: 0.3, metalness: 0.62 } : kind === "chrome" ? { roughness: 0.06, metalness: 1 } : null);
    const shift = kind === "pearl" ? 1 : 0;
    if (m.iridescence === undefined || m.iridescence === shift) return;
    Object.assign(m, { iridescence: shift, iridescenceIOR: 1.9, iridescenceThicknessRange: [260, 520] });
    m.needsUpdate = true;
  }
  /* Felgen, Fahrwerk, Teile, Kennzeichen. Was noch lädt, kommt nach, solange das Aussehen dasselbe ist. */
  tune() {
    const l = this.look, B = this.built, low = !!this.model.low, alien = foreign(l), W = alien && done.get("w" + l.wheel + low), P = wants(l) ? done.get("p" + l.car) : {};
    this.kit = null;
    if ((alien && !W) || !P) this.kit = loadKit(l, low, this.base).then(() => !this.dead && this.look === l && this.tune(), () => {});
    const wheel = W ? l.wheel : "orig";
    for (const w of this.wheels) {
      if (B.wheel !== wheel) {
        w.wheel.clear();
        this.add(w.wheel, W ? W.parts : w.own);
        for (const m of w.wheel.children)
          if (m.userData.role === "tyre") {
            m.material = this.mats[w.front ? "tyre_f" : "tyre_r"];
            m.onBeforeRender = () => this.inv.value.copy(this.body.matrixWorld).invert();
          }
        // Fremde Felgen auf Durchmesser und Breite dieses Autos bringen: Radhaus und Bodenkontakt passen dann immer
        if (W) w.wheel.scale.set(clamp(w.W.w / W.w, 0.85, 1.25), w.r / W.r, w.r / W.r);
        else w.wheel.scale.set(1, 1, 1);
        // Bremse hinter die Speichen rücken und ins Felgenbett einpassen: nichts schaut durch
        if (w.stop) {
          const S = w.wheel.scale, room = roomOf(W ? W.parts : w.own, W ? W.r : w.r), B2 = sizeOf(w.stop), fit = Math.min(1, (room.bed * w.r - 0.012) / B2.r);
          w.brake.children.forEach((m) => (m.position.x = Math.min(0, room.spoke * S.x - 0.008 - B2.x)));
          w.brake.scale.set(w.side, fit, fit);
        }
      }
      const own = w.front ? l.camF : l.camR, c = own === null ? w.W.camber : degToRad(own);
      w.camber = c * w.side;
      w.brake.rotation.z = (c - w.W.camber) * w.side;
      // Nabe so hoch, dass das schräge Rad genau auf dem Boden steht
      w.rest = [(w.W.x + l.track / 100) * w.side, w.W.z];
      w.hub.position.set((w.W.x + l.track / 100) * w.side, own === null ? w.W.y : w.r * Math.cos(c) + w.W.w * 0.4 * Math.sin(c), w.W.z);
    }
    this.bent();
    B.wheel = wheel;
    this.body.position.y = this.drop + l.lift / 100;
    if (TUNE.PARTS[l.car] && P) this.fitParts(l, P, B);
    this.fitPlate(l, B);
    // Licht unter dem Auto
    if (l.glow && !this.neon) {
      const size = new THREE.Vector2(this.model.info.wheels.r.x + 0.02, this.model.info.length / 2 - 0.16);
      this.neon = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 2 + 3, size.y * 2 + 3).rotateX(-Math.PI / 2), glowMaterial(size));
      this.neon.position.y = 0.05;
      this.neon.renderOrder = 2;
      this.group.add(this.neon);
    }
    if (this.neon) {
      this.neon.visible = !!l.glow && !this.neonOff;
      const u = this.neon.material.uniforms;
      u.cA.value.set(l.glow || "#000");
      u.cB.value.set(l.glow2);
      u.mode.value = GLOW_MODE[l.glowP];
      u.k.value = l.glowI * 1.25;
      u.zone.value.set(...["front", "side", "rear"].map((z) => +l.glowZ.includes(z)));
    }
    if (this.potato) cheapen(this.group);
    if (this.isFar) (this.isFar = null), this.setFar(true);
    this.group.traverse((m) => {
      if (m.isMesh && !m.material.transparent && !m.material.stencilWrite) onCar(m.material);
      if (m.isMesh && m.castShadow && !shapesShadow(m)) m.castShadow = false;
    });
    // Neue Teile bekommen dieselben Beulen wie das Blech darunter
    this.crash.redo();
  }
  /* Schiefe Räder nach einem Einschlag; ohne Schaden stehen sie gerade */
  bent() {
    for (const w of this.wheels) {
      const b = w.bend;
      w.tilt.rotation.z = w.camber + (b ? b.camber : 0);
      w.hub.position.x = w.rest[0] + (b ? b.x : 0);
      w.hub.position.z = w.rest[1] + (b ? b.z : 0);
      if (!w.front) w.hub.rotation.y = b ? b.toe : 0;
    }
  }
  /* Klappe ein Stück aufstehen lassen, k in Radiant */
  swing(n, k) {
    const [axis, a] = swingOf(this.model.id, n);
    this.flaps[n].g.rotation[axis] = Math.sign(a) * k;
  }
  fitParts(l, P, B) {
    const list = [...["front", "canards", "flare", "side", "roof", "louver", "wing", "rear", "exhaust", "tow"].map((k) => (l[k] === "none" ? "" : l[k])), l.banner && "banner", hasStrobe(l, "bay") && "strobe_bay", hasStrobe(l, "grill") && "strobe_grill"].filter(Boolean);
    const key = list.join() + l.finish + (l.finish === "own" ? l.partC : ""), text = l.banner + l.bannerC;
    if (l.banner && B.banner !== text) {
      const m = (this.mats.banner ??= new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, side: THREE.DoubleSide }));
      m.map?.dispose();
      m.map = bannerTex(l.banner, l.bannerC);
      m.needsUpdate = true;
      B.banner = text;
    }
    if (B.parts !== key) {
      this.extras?.removeFromParent();
      this.lidded?.removeFromParent();
      this.body.add((this.extras = new THREE.Group()));
      // Was auf der Heckklappe sitzt, schwingt mit ihr auf
      const lid = this.flaps.trunk;
      if (lid) {
        lid.g.add((this.lidded = new THREE.Group()));
        this.lidded.position.copy(lid.g.position).negate();
      }
      for (const n of list) (lid && (n.startsWith("wing") || (n === "louver" && HATCH.includes(this.model.id))) ? this.lidded : this.extras).add(this.part(n, P));
      B.parts = key;
    }
    if (this.exhaust) this.exhaust.visible = !l.exhaust;
    for (const n in this.stock) for (const g of this.stock[n]) g.visible = !l[n];
    for (const [role, v] of [["bonnet", l.hood], ["boot", l.trunk]]) {
      const lid = v === "carbon" ? extraMats().carbon : this.mats.paint;
      this.body.traverse((m) => m.userData.role === role && !m.userData.lod && (m.material = lid));
    }
  }
  /* Ein Anbauteil als eigene Gruppe, in der gewählten Oberfläche */
  part(n, P) {
    const g = new THREE.Group(), D = extraMats(), f = this.look.finish;
    if (f === "own") (this.mats.own ??= new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide })).color.set(this.look.partC);
    g.name = n;
    for (const [role, geo] of P[n] || []) {
      const m = new THREE.Mesh(geo, role === "part" ? (f === "paint" ? this.mats.paint : this.mats[f === "own" ? "own" : ""] || D[f]) : (n === "strobe_bay" && this.mats["bay_" + role]) || this.mats[role] || D[role]);
      m.castShadow = role !== "banner";
      m.receiveShadow = true;
      if (role === "banner") m.renderOrder = 4;
      g.add(m);
    }
    return g;
  }
  fitPlate(l, B) {
    const key = l.plate === "orig" ? "" : [l.plate, l.pArea, l.pClass, l.pKana, l.pNum, l.pText].join("|");
    if ((B.plate || "") === key) return;
    B.plate = key;
    this.sign?.removeFromParent();
    this.sign?.geometry.dispose();
    this.sign = null;
    this.mats.sign?.map.dispose();
    if (this.plate) this.plate.visible = !key;
    if (!key) return;
    const [y, z, tilt] = PLATE[this.model.id], eu = l.plate === "eu", gap = eu ? 0.034 : 0.008, m = (this.mats.sign ??= new THREE.MeshStandardMaterial({ roughness: 0.45 }));
    m.map = plateTex(l);
    m.needsUpdate = true;
    const s = (this.sign = new THREE.Mesh(new THREE.BoxGeometry(eu ? 0.46 : 0.33, eu ? 0.101 : 0.165, 0.004), m));
    s.rotation.set(-tilt, Math.PI, 0, "YXZ");
    s.position.set(0, y + Math.sin(tilt) * gap, z - Math.cos(tilt) * gap);
    s.castShadow = true;
    this.body.add(s);
  }
  /* Grundlicht: brake 0…1, reverse, head 0 aus, 1 an, 2 Fernlicht */
  lamps(brake, reverse, head = 1) {
    const L = this.lit, ease = (n, want, up, down) => (L[n] += (want - L[n]) * (1 - Math.exp((-this.dt * (want > L[n] ? up : down)) / this.lazy)));
    ease("tail", Math.min(1, head), 11, 8);
    ease("stop", brake > 0.05 ? 1 : 0, 26, 15);
    ease("head", Math.min(1, head), 9, 6);
    ease("high", head > 1 ? 1 : 0, 12, 8);
    ease("rev", reverse ? 1 : 0, 14, 9);
    if (this.pops.length) {
      // Erst klappen, dann leuchten. Beim ersten Bild stehen sie schon richtig
      const want = head > 0 || hasStrobe(this.look, "head") && this.flash.some(Boolean) ? 1 : 0, now = this.pop ?? want;
      if (this.pop !== want) this.setPops(clamp(want > now ? now + this.dt / 0.55 : now - this.dt / 0.7, 0, 1));
    }
    const up = this.pops.length ? smooth(clamp((this.pop - 0.45) / 0.5, 0, 1)) : 1;
    const U = this.lampU, f = this.flash, k = (L.head ** 1.7 + L.high ** 1.7 * 0.9) * up, turn = U.uTurn.value;
    U.uTail.value = 2.4 * L.tail * L.tail * (1 - L.stop) + 9 * L.stop;
    U.uHead.value = 3 * k;
    U.uRev.value = 5 * L.rev;
    this.headK = k;
    const live = [0, 1, 2, 3].map((i) => this.crash.lamp(i));
    U.uLive.value.set(...live);
    const eye = hasStrobe(this.look, "head"), c = strobeC.set(this.look.strobeC);
    [U.uFlashL.value, U.uFlashR.value].forEach((v, i) => v.copy(c).multiplyScalar(eye ? f[i] * 14 : 0));
    this.bulbs.forEach(([main, side], i) => {
      main?.setRGB(0.25 + 5.8 * k * U.uHeadC.value.r, 0.25 + 5.8 * k * U.uHeadC.value.g, 0.27 + 6 * k * U.uHeadC.value.b);
      if (main && eye && f[i]) main.copy(c).multiplyScalar(13 * f[i]).addScalar(0.3);
      const t = i ? turn.y : turn.x;
      side.setRGB(0.3 + 9 * t, 0.16 + 2.6 * t, 0.03);
      if (live[i] < 1) (main?.multiplyScalar(0.04 + live[i] * 0.96), side.multiplyScalar(0.1 + live[i] * 0.9));
    });
    ["led_l", "led_r"].forEach((n, i) => this.mats[n].color.copy(c).multiplyScalar(f[i] ? 9 * f[i] : 0.12));
    ["bay_led_l", "bay_led_r"].forEach((n, i) => this.mats[n].color.copy(c).multiplyScalar(f[i] ? 2.6 * f[i] : 0.08));
  }
  /* Echtes Licht, nur für eigene Autos: je Scheinwerfer ein Strahler genau an der Lampe */
  addBeams(full) {
    const [x, y, z] = LAMPS[this.model.id].eye;
    this.full = full;
    this.spots = [1, -1].map((side) => {
      const l = new THREE.SpotLight(new THREE.Color(...(BEAMS[this.look.lightC] || BEAMS[""])), 0, 80, 0.46, 0.85, HEADLIGHT);
      l.position.set(x * side, y, z);
      l.target.position.set(x * side * 1.9, y - 1.1, z + 16);
      this.body.add(l, l.target);
      return l;
    });
  }
  /* Lichtkegel auf dem Boden folgt der Helligkeit der Scheinwerfer */
  shine() {
    this.beam.visible = this.headK > 0.01;
    this.beam.material.opacity = Math.min(0.85, this.headK * 0.5) * (this.daylight ? 0.15 : 1) * (this.crash.lamp(0) + this.crash.lamp(1)) * 0.5;
  }
  /* Blinker und Blitzer laufen nach der eigenen Uhr des Autos. li = Schalterstellung */
  signals(li, dt) {
    this.clock += dt;
    this.dt = dt;
    if (this.neon) {
      const u = this.neon.material.uniforms;
      u.t.value = this.clock * this.look.glowS;
      u.rev.value += (this.rpm - u.rev.value) * (1 - Math.exp(-dt * 14));
      // Schein rückt mit der Karosserie mit: Fahrwerkshöhe und Einfedern
      u.h.value = Math.max(0.05, 0.13 + this.body.position.y - this.drop);
    }
    const on = (li & (LIGHT.left | LIGHT.right)) !== 0;
    this.beat = on ? (this.beat || 0) + dt : 0;
    const lit = +(on && this.beat % 0.72 < 0.38), T = this.lampU.uTurn.value, k = 1 - Math.exp(-dt * 34);
    T.x += ((li & LIGHT.left ? lit : 0) - T.x) * k;
    T.y += ((li & LIGHT.right ? lit : 0) - T.y) * k;
    this.ticked = on && lit !== this.wasLit;
    this.wasLit = lit;
    const F = this.flash;
    F[0] = F[1] = 0;
    if (li & LIGHT.strobe && this.look.strobe && this.strobes) {
      const t = this.clock, P = this.look.strobeP, burst = (x, n, gap) => +(x >= 0 && x < n * gap && x % gap < gap * 0.5);
      if (P === "twin") F[0] = F[1] = burst(t % 0.62, 2, 0.09);
      else if (P === "storm") {
        const i = Math.floor(t * 15), h = (n) => Math.abs((Math.sin(n * 127.1) * 43758.5) % 1);
        F[0] = +(h(i) > 0.5);
        F[1] = +(h(i + 77) > 0.5);
      } else {
        F[0] = burst(t % 0.56, 3, 0.075);
        F[1] = burst((t % 0.56) - 0.28, 3, 0.075);
      }
    }
    this.neonOff = !!(li & LIGHT.dark);
    if (this.neon) this.neon.visible = !!this.look.glow && !this.neonOff;
    if (this.bay) {
      this.bay.intensity = hasStrobe(this.look, "bay") ? Math.max(...F) * BAY_FLASH : 0;
      this.bay.color.set(this.look.strobeC);
    }
  }
  /* Lenkeinschlag der Vorderräder in Radiant, das Lenkrad dreht übersetzt mit */
  turn(a) {
    // Tief und weit eingeschlagen würde der Reifen durch den Kotflügel stoßen: dann rückt das Rad etwas nach innen
    const l = this.look, tuck = Math.abs(Math.sin(a)) * clamp(0.02 + (-l.lift + l.track * 0.7) * 0.016, 0, 0.1);
    for (const w of this.wheels)
      if (w.front) {
        w.hub.rotation.y = a + (w.bend ? w.bend.toe : 0);
        w.hub.position.x = (w.W.x + l.track / 100 - (l.lift < 0 || l.track ? tuck : 0)) * w.side + (w.bend ? w.bend.x : 0);
      }
    this.wheel?.quaternion.setFromAxisAngle(this.wheelAxis, a * 7);
  }
  open(name, on) {
    if (this.flaps[name]) this.flaps[name].want = on ? 1 : 0;
  }
  /* Nur in der Garage: Klappen bewegen sich weich und lassen sich mittendrin umkehren */
  moveFlaps(dt) {
    for (const [n, f] of Object.entries(this.flaps)) {
      if (f.now === f.want) continue;
      f.now += Math.sign(f.want - f.now) * Math.min(Math.abs(f.want - f.now), dt / 0.9);
      const [axis, a] = swingOf(this.model.id, n);
      f.g.rotation[axis] = a * smooth(f.now);
      // Scherentür: erst ein Stück nach außen, sonst streift sie das Dach
      if (axis === "x" && n.startsWith("door")) f.g.rotation.z = (n === "door_l" ? -0.16 : 0.16) * smooth(Math.min(1, f.now * 2));
    }
  }
  /* s = Physik-Zustand, ground = Höhe und Neigung der Strecke */
  update(s, dt, ground) {
    const g = this.group;
    g.position.set(s.x, ground.y, s.z);
    const rel = ground.angle - s.heading;
    g.rotation.set(-Math.atan(ground.slope * Math.cos(rel)), s.heading, Math.atan(ground.slope * Math.sin(rel)));
    const u = s.vx * Math.sin(s.heading) + s.vz * Math.cos(s.heading);
    // Schneller als etwa ein halber Speichenabstand je Bild würde flimmern und rückwärts laufen: dort sanft begrenzen
    const turnRate = (v) => 30 * Math.tanh(v / 0.31 / 30);
    this.spinF = (this.spinF + turnRate(s.brake > 0.9 && s.wheel > 6 && s.speed < 3 ? 0 : u) * dt) % (Math.PI * 2);
    this.spinR = (this.spinR + turnRate(s.wheel) * dt) % (Math.PI * 2);
    // Räder folgen der Physik gedämpft (kritisch gedämpfte Feder): kein Zittern beim Antippen der Tasten
    const want = clamp(s.steer, -0.74, 0.74), w0 = 15, e = Math.exp(-w0 * dt), x = this.steer - want, c = this.steerV + w0 * x;
    this.steer = want + (x + c * dt) * e;
    this.steerV = (this.steerV - w0 * c * dt) * e;
    this.turn(this.steer);
    const k = 1 - Math.exp(-dt * 9);
    this.roll += (clamp(s.ay * 0.0045, -0.06, 0.06) - this.roll) * k;
    this.pitch += (clamp(-s.ax * 0.0038, -0.04, 0.04) - this.pitch) * k;
    this.body.rotation.set(this.pitch, 0, this.roll);
    for (const w of this.wheels) w.spin.rotation.x = w.front ? this.spinF : this.spinR;
    const li = s.li ?? 1, head = li & LIGHT.high ? 2 : li & LIGHT.head ? 1 : 0;
    this.rpm = clamp(((s.rpm || 0) - 900) / 6500, 0, 1);
    this.signals(li, dt);
    this.lamps(s.brake, u < -0.5, head);
    this.shine();
    this.spots?.forEach((l, i) => {
      l.intensity = this.full * this.headK * this.crash.lamp(i);
      l.angle = 0.46 + 0.12 * this.lit.high;
    });
    this.crash.step(dt, s);
    this.dice?.drive(s, dt);
    this.dash?.step({ rpm: s.rpm, speed: s.speed, gear: u < -0.5 ? -1 : s.gear, li, hand: this.hand, on: true }, dt, this.seen);
  }
  dispose() {
    this.dead = true;
    this.crash.dispose();
    dropLivery(this.foil);
    this.group.removeFromParent();
    this.bulbGeo?.forEach((g) => g?.dispose());
    this.sign?.geometry.dispose();
    this.mats.sign?.map.dispose();
    this.mats.banner?.map?.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    this.dice?.dispose();
    this.dash?.dispose();
    for (const m of [this.contact, this.beam, this.neon].filter(Boolean)) (m.geometry.dispose(), m.material.dispose());
  }
}
