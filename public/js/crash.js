/* Schäden sichtbar machen. Die Dellen kommen aus shared/drift-damage.js, hier wird daraus verbogenes Blech.

   Jede Delle ist ein Verschiebungsfeld im Raum des Autos: vom Aufprall weg wird die Knautschzone gestaucht, dahinter wirft
   das Blech Falten und wölbt sich hoch. Weil das Feld nur vom Ort abhängt, bleiben Nähte zwischen Teilen geschlossen,
   und alle Rechner sehen dasselbe, egal welche Fassung des Modells gerade gezeichnet wird.

   Die Netze der Modelle teilen sich alle Autos. Ein beschädigtes Auto bekommt deshalb eigene Kopien, beim Reparieren
   kommen die Originale zurück. Gerechnet wird häppchenweise, damit ein Einschlag nicht ruckelt. */
import * as THREE from "three";
const { sin, cos, abs, min, max, exp, hypot, round, PI } = Math;
const DMG = window.GiGDriftDamage;
const clamp = (v, a, b) => max(a, min(b, v));
const sm = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
// Knick statt Welle: Blech faltet, es wogt nicht
const fold = (v) => abs(v - round(v)) * 4 - 1;
const BUDGET = 9; // ms je Bild
const EPS = 0.012;

/* ---------- Verschiebungsfeld ---------- */
function fields(list, probe) {
  return list.map(([x, z, a, mm, thin]) => {
    const r = (a * PI) / 180, dx = sin(r), dz = cos(r), tx = dz, tz = -dx, c = (x * tx + z * tz) / 100, D = mm / 1000, L = 0.45 + D * 1.9;
    // Wo fängt das Blech in dieser Richtung an? Am Modell nachgemessen, so sitzt die Delle bei jedem Auto richtig
    let E = 9;
    for (let i = 0; i < probe.length; i += 2) if (abs(probe[i] * tx + probe[i + 1] * tz - c) < (thin ? 0.35 : 1)) E = min(E, probe[i] * dx + probe[i + 1] * dz);
    if (E === 9) E = (x * dx + z * dz) / 100;
    return { dx, dz, tx, tz, c, D, L, E, thin, along: abs(dz), w: thin ? 0.3 + D * 0.55 : 1.1, s: x * 0.13 + z * 0.07, f: 1 / (0.2 + L * 0.11), x: x / 100, z: z / 100 };
  });
}
/* Verschiebung und Schaden (0…1) an einer Stelle des Autos */
const O = { x: 0, y: 0, z: 0, hurt: 0 };
function push(F, x, y, z) {
  O.x = O.y = O.z = O.hurt = 0;
  for (const e of F) {
    const u = x * e.dx + z * e.dz - e.E;
    if (u >= e.L) continue;
    const lat = x * e.tx + z * e.tz - e.c, k = lat / e.w, w = e.thin ? exp(-k * k) : 1 / (1 + k * k * k * k);
    if (w < 0.01) continue;
    const q = max(0, u) / e.L, h = w * (1 - 0.65 * sm((y - 0.85) / 0.4)), soft = 1 - q;
    const f = e.D * h * soft ** 1.6 * (1 + 0.22 * sin(x * 3.7 + y * 2.1 + e.s) * sin(z * 3.3 - y * 4.1 + e.s * 1.7));
    const A = e.D * h * 4 * q * soft, c1 = fold(u * e.f + 0.35 * sin(lat * 2.6 + e.s) + y * 0.5), c2 = fold(lat * 2.3 + u * 1.1 + e.s);
    const go = f + A * 0.08 * c2, out = A * 0.1 * c1 * (lat < 0 ? -1 : 1);
    O.x += e.dx * go + e.tx * out;
    O.z += e.dz * go + e.tz * out;
    // Haube und Heckklappe stauchen sich nach oben, ein Stoßfänger hängt auf einer Seite herunter
    O.y += A * (0.3 * e.along * sm((y - 0.5) / 0.25) * (0.55 + 0.45 * c1) + 0.05 * c2) - e.D * 0.2 * h * soft ** 6 * (0.5 + 0.5 * sin(lat * 1.7 + e.s * 2.3)) * (1 - sm((y - 0.55) / 0.2));
    O.hurt = max(O.hurt, h * ((1 - sm(u / 0.16)) * min(1, e.D / 0.05) * 0.85 + min(0.8, f * 2.2)));
  }
  if (O.y < 0) O.y = -min(-O.y, max(0, y - 0.09));
  return O;
}

/* ---------- Werkstoffe ---------- */
const NOISE = `
  float hz(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vz(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(hz(i),hz(i+vec3(1,0,0)),f.x),mix(hz(i+vec3(0,1,0)),hz(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hz(i+vec3(0,0,1)),hz(i+vec3(1,0,1)),f.x),mix(hz(i+vec3(0,1,1)),hz(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/* Lack: Kratzer, abgeplatzte Stellen und kleine Beulen, wo das Blech etwas abbekommen hat. Baut auf wrapPaint auf. */
export function hurtPaint(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aHurt; varying float vHurt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHurt=aHurt;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vHurt; float chip=0.; ${NOISE}
      float bump(vec3 p){ return vz(p*11.)*.7+vz(p*27.)*.3; }`)
      .replace("#include <normal_fragment_begin>", `
        vec3 hx=dFdx(vLP), hy=dFdy(vLP);
        if(vHurt>.01){
          // Schrammen ziehen sich quer, Abplatzer sitzen dort, wo es am schlimmsten war
          float run=vLP.x+vLP.z, patch_=vz(vLP*vec3(7.,13.,7.))*.5+vz(vLP*29.)*.32+vz(vLP*83.)*.18, line=vz(vec3(run*5.,vLP.y*190.,run*2.));
          chip=max(smoothstep(.0,.05,vHurt*.8-patch_-.12),smoothstep(.62,.72,line*(.55+vHurt*.6))*smoothstep(.04,.3,vHurt)*.75);
          float deep=smoothstep(.15,.24,vHurt*.8-patch_);
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.35*vHurt),mix(vec3(.085,.08,.078),vec3(.2,.205,.215),deep)*(.65+.7*vz(vLP*61.)),chip*.9);
        }
        #include <normal_fragment_begin>`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 dentN=normal;
        if(vHurt>.01){
          float h0=bump(vLP), k=.016*smoothstep(.02,.5,vHurt), ha=(bump(vLP+hx)-h0)*k, hb=(bump(vLP+hy)-h0)*k;
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx);
          float det=dot(sx,r1)*faceDirection;
          dentN=normalize(abs(det)*normal-sign(det)*(ha*r1+hb*r2)+normal*1e-9);
          normal=dentN;
        }`)
      .replace("#include <clearcoat_normal_fragment_maps>", "#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\n if(vHurt>.01) clearcoatNormal=dentN;\n#endif")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n material.roughness=mix(material.roughness,.55,chip);\n#ifdef USE_CLEARCOAT\n material.clearcoat*=1.-.9*chip;\n#endif");
  };
  m.customProgramCacheKey = () => key + "+hurt1";
}
/* Scheiben: bis zu vier Einschläge. w > 0 = Spinnennetz dieser Stärke, w < 0 = Seitenscheibe ist heraus */
export const crackUniform = () => ({ uCrack: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } });
export function crackGlass(m, U) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aOff; varying vec3 vCP,vCN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCP=position+aOff; vCN=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec4 uCrack[4]; varying vec3 vCP,vCN; float rz(float n){ return fract(sin(n*91.7)*4371.3); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        { vec3 n=normalize(vCN), t=normalize(cross(n,vec3(0.,1.,.001))), b=cross(n,t); float web=0.;
          for(int i=0;i<4;i++){
            vec4 C=uCrack[i]; if(C.w==0.) continue;
            vec3 d=vCP-C.xyz; float r=length(d), a=atan(dot(d,b),dot(d,t))/6.2831853+.5, px=fwidth(r)*.7;
            if(C.w<0.){ float j=floor(a*23.+float(i)); if(abs(n.x)>.5&&r<-C.w*(.62+.5*rz(j)*(1.-abs(fract(a*23.+float(i))-.5)))) discard; continue; }
            float R=.16+.75*C.w, g=a*17.+.35*sin(r*21.+float(i)*2.), j=floor(g), far_=R*(.35+.75*rz(j+float(i)*7.));
            float spoke=(1.-smoothstep(.0012,.0034+px,abs(fract(g)-.5)*6.2831853*r/17.))*step(r,far_);
            float o=r*13.+rz(j+3.)*.7, ring=(1.-smoothstep(.02,.07+px*13.,abs(fract(o)-.5)))*smoothstep(R*.62,R*.3,r)*step(.3,rz(j*3.+floor(o)));
            web=max(web,max(spoke*.8,ring*.65)); web=max(web,smoothstep(.06,.02,r)*.9);
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.81),web); diffuseColor.a=max(diffuseColor.a,web*.85); }`);
  };
  m.customProgramCacheKey = () => "glass1";
}

/* ---------- Ein Auto ---------- */
export class Crash {
  constructor(car) {
    Object.assign(this, { car, list: [], ref: null, key: "", mine: new Map(), job: null, F: [], ajar: {}, t: 0 });
    this.dead = [0, 0, 0, 0]; // Lampen: vorn links, vorn rechts, hinten links, hinten rechts
  }
  /* Neue Liste aus dem Zustand. Liefert die Stellen, an denen es gerade gekracht hat. */
  set(dents) {
    if (!dents || dents === this.ref) return [];
    const first = this.ref === null;
    this.ref = dents;
    const key = dents.join("|");
    if (key === this.key) return [];
    this.key = key;
    const was = this.list;
    this.list = dents;
    if (!dents.length) {
      this.job = null;
      if (this.mine.size) this.heal = 1;
      else this.rest();
      return [];
    }
    if (this.heal) this.restore();
    this.redo(first);
    return first ? [] : dents.map((d) => ({ d, more: d[3] - max(0, ...was.filter((o) => hypot(o[0] - d[0], o[1] - d[1]) < 60).map((o) => o[3])) })).filter((e) => e.more > 20);
  }
  /* Neu rechnen, auch wenn Teile getauscht wurden */
  redo(now) {
    if (!this.list.length) return;
    this.job = this.work();
    if (now) while (!this.job.next(1e9).done);
    if (now) this.job = null;
  }
  // Umriss der Karosserie in Stoßstangenhöhe, einmal je Modell
  probe() {
    const M = this.car.model;
    if (M.probe) return M.probe;
    const out = [];
    for (const n in M.parts) {
      if (/^(wheel|brake|steer|pop|dice)/.test(n)) continue;
      const [px, py, pz] = n === "body" ? [0, 0, 0] : M.info.pivots[n] || [0, 0, 0];
      for (const [role, g] of M.parts[n]) {
        if (!/^(paint|bonnet|boot)$/.test(role)) continue;
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i += 3) {
          const y = p.getY(i) + py;
          if (y > 0.28 && y < 0.82) out.push(p.getX(i) + px, p.getZ(i) + pz);
        }
      }
    }
    return (M.probe = new Float32Array(out));
  }
  /* Alle Netze der Karosserie mit ihrer Lage. Was gedreht sitzt (Lenkrad, Kennzeichen), wandert nur als Ganzes mit. */
  meshes() {
    const car = this.car, out = [], flaps = new Set(Object.values(car.flaps).map((f) => f.g)), skip = new Set([car.wheel, car.sign, car.fx?.flame, ...car.pops.map((p) => p.g)]);
    const walk = (o, x, y, z) => {
      for (const c of o.children) {
        if (skip.has(c) || c.isLight || c.isSprite || (!flaps.has(c) && (c.rotation.x || c.rotation.y || c.rotation.z || c.scale.x !== 1))) continue;
        const X = x + c.position.x, Y = y + c.position.y, Z = z + c.position.z;
        if (c.isMesh && !c.material.isMeshBasicMaterial && (c.userData.whole || c.geometry).attributes.normal) out.push([c, X, Y, Z]);
        walk(c, X, Y, Z);
      }
    };
    walk(car.body, 0, 0, 0);
    return out;
  }
  *work() {
    const F = (this.F = fields(this.list, this.probe())), done = [];
    let stop = performance.now() + (yield);
    for (const [mesh, X, Y, Z] of this.meshes()) {
      const g = mesh.userData.whole || mesh.geometry, p = g.attributes.position, n = g.attributes.normal;
      const B = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere), c = B.center;
      if (!F.some((e) => (c.x + X) * e.dx + (c.z + Z) * e.dz - e.E - B.radius < e.L && abs((c.x + X) * e.tx + (c.z + Z) * e.tz - e.c) - B.radius < e.w * 3)) {
        done.push([mesh, null]);
        continue;
      }
      const N = p.count, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), H = new Float32Array(N), fine = !/^(metal|solid|under|interior|seat)$/.test(mesh.userData.role);
      let any = false;
      for (let i = 0; i < N; i++) {
        if (!(i & 1023) && performance.now() > stop) stop = performance.now() + (yield);
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = n.getX(i), b = n.getY(i), d = n.getZ(i), j = i * 3;
        push(F, x + X, y + Y, z + Z);
        const ox = O.x, oy = O.y, oz = O.z;
        P[j] = x + ox;
        P[j + 1] = y + oy;
        P[j + 2] = z + oz;
        Q[j] = a;
        Q[j + 1] = b;
        Q[j + 2] = d;
        H[i] = O.hurt;
        if (!ox && !oy && !oz) continue;
        any = true;
        if (!fine) continue;
        // Neue Richtung der Fläche: zwei kleine Schritte auf dem Blech mitverformen
        let ux, uy, uz;
        if (abs(b) < 0.9) {
          const l = hypot(a, d) || 1;
          (ux = d / l), (uy = 0), (uz = -a / l);
        } else {
          const l = hypot(b, d) || 1;
          (ux = 0), (uy = d / l), (uz = -b / l);
        }
        const vx = b * uz - d * uy, vy = d * ux - a * uz, vz = a * uy - b * ux;
        push(F, x + X + ux * EPS, y + Y + uy * EPS, z + Z + uz * EPS);
        const ax = ux * EPS + O.x - ox, ay = uy * EPS + O.y - oy, az = uz * EPS + O.z - oz;
        push(F, x + X + vx * EPS, y + Y + vy * EPS, z + Z + vz * EPS);
        const bx = vx * EPS + O.x - ox, by = vy * EPS + O.y - oy, bz = vz * EPS + O.z - oz;
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = hypot(nx, ny, nz);
        if (l > 1e-9) (Q[j] = nx / l), (Q[j + 1] = ny / l), (Q[j + 2] = nz / l);
      }
      done.push([mesh, any ? [P, Q, H] : null]);
    }
    for (const [mesh, to] of done) to ? this.wear(mesh, to) : this.strip(mesh);
    this.rigid();
  }
  wear(mesh, [P, Q, H]) {
    const was = this.mine.get(mesh);
    if (was) {
      const A = was.attributes;
      for (const [k, a] of [["position", P], ["normal", Q], ["aHurt", H]]) (A[k].array = a), (A[k].needsUpdate = true);
      mesh.userData.bent = [P, Q, H];
      return;
    }
    const g = (mesh.userData.whole = mesh.geometry), own = new THREE.BufferGeometry();
    own.setIndex(g.index);
    for (const k in g.attributes) own.setAttribute(k, g.attributes[k]);
    own.setAttribute("position", new THREE.BufferAttribute(P, 3));
    own.setAttribute("normal", new THREE.BufferAttribute(Q, 3));
    own.setAttribute("aHurt", new THREE.BufferAttribute(H, 1));
    own.boundingSphere = g.boundingSphere.clone();
    own.userData = g.userData;
    mesh.geometry = own;
    mesh.userData.bent = [P, Q, H];
    this.mine.set(mesh, own);
  }
  strip(mesh) {
    const own = this.mine.get(mesh);
    if (!own) return;
    mesh.geometry = mesh.userData.whole;
    mesh.userData.whole = mesh.userData.bent = null;
    // Geteilte Puffer erst abhängen: sonst nimmt dispose() sie allen anderen Autos weg
    own.setIndex(null);
    for (const k of Object.keys(own.attributes)) if (!["position", "normal", "aHurt"].includes(k)) own.deleteAttribute(k);
    own.dispose();
    this.mine.delete(mesh);
  }
  /* Was sich als Ganzes bewegt: Klappen stehen offen, Räder stehen schief, Lampen fallen aus, Scheiben reißen */
  rigid() {
    const car = this.car, F = this.F, at = (x, y, z) => ({ ...push(F, x, y, z) }), I = car.model.info;
    const move = (o) => {
      if (!o) return;
      const r = (o.userData.rest ??= o.position.clone()), m = at(r.x, r.y, r.z);
      o.position.set(r.x + m.x, r.y + m.y, r.z + m.z);
    };
    move(car.sign);
    car.globes?.forEach(move);
    car.pops.forEach((p) => move(p.g));
    const pipe = car.fx?.flame.children[0]?.position;
    if (pipe) {
      const m = at(pipe.x, pipe.y, pipe.z);
      car.fx.flame.position.set(m.x, m.y, m.z);
    }
    for (const w of car.wheels) {
      const m = at(w.W.x * w.side, 0.4, w.W.z), k = hypot(m.x, m.z);
      w.bend = { x: clamp(m.x * 0.55, -0.07, 0.07), z: clamp(m.z * 0.55, -0.08, 0.08), toe: clamp(k * 1.1, 0, 0.14) * (w.side * (w.front ? 1 : -1)), camber: clamp(k * 1.3, 0, 0.17) * w.side };
    }
    car.bent();
    const [ex, ey, ez] = car.eye, back = I.length / 2 - 0.12;
    this.dead = [[ex, ey, ez], [-ex, ey, ez], [0.62, 0.65, -back], [-0.62, 0.65, -back]].map((p) => clamp((hypot(at(...p).x, O.z) - 0.045) / 0.035, 0, 1));
    const side = (f) => max(0, ...this.list.filter((d) => f(sin((d[2] * PI) / 180), cos((d[2] * PI) / 180), d)).map((d) => d[3] / 1000));
    const front = (this.front = side((x, z, d) => z < -0.6 && d[1] > 0)), rear = side((x, z, d) => z > 0.6 && d[1] < 0);
    const open = (d, from) => (d > from ? clamp(0.03 + (d - from) * 0.45, 0, 0.13) : 0);
    this.ajar = { hood: open(front, 0.15), trunk: open(rear, 0.15), door_l: open(side((x, z, d) => x < -0.7 && abs(d[1]) < 150), 0.09), door_r: open(side((x, z, d) => x > 0.7 && abs(d[1]) < 150), 0.09) };
    this.glass();
  }
  /* Jeder kräftige Stoß trifft die Scheibe, die ihm am nächsten ist */
  glass() {
    const U = this.car.crackU.uCrack.value, hits = this.F.filter((e) => e.D > (e.along > 0.6 ? 0.2 : 0.11)).sort((a, b) => b.D - a.D).slice(0, 4);
    U.forEach((v) => v.set(0, 0, 0, 0));
    const panes = this.meshes().filter(([m]) => m.userData.role === "glass" && !m.userData.lod);
    hits.forEach((e, i) => {
      // Zielpunkt: auf Höhe der Scheiben, ein Stück in Richtung Wagenmitte
      const tx = e.x * (e.along > 0.6 ? 0.5 : 1), tz = e.z * (e.along > 0.6 ? 0.5 : 0.55);
      let best = 9;
      for (const [m, X, Y, Z] of panes) {
        const p = (m.userData.whole || m.geometry).attributes.position;
        for (let n = 0; n < p.count; n += 2) {
          const x = p.getX(n) + X, y = p.getY(n) + Y, z = p.getZ(n) + Z, d = hypot(x - tx, (y - 1.02) * 1.5, z - tz);
          if (y > 0.75 && d < best) (best = d), U[i].set(x, y, z, 0);
        }
      }
      if (best < 9) U[i].w = e.along < 0.6 && e.D > 0.155 ? -clamp(0.35 + e.D * 1.6, 0, 0.75) : clamp((e.D - 0.06) * 2.6, 0.15, 1);
    });
  }
  /* Je Bild: weiterrechnen, zurückverwandeln, loses Blech flattern lassen */
  step(dt, s) {
    this.t += dt;
    if (this.job && this.job.next(BUDGET).done) this.job = null;
    if (this.heal) {
      this.heal = max(0, this.heal - dt / 0.45);
      const k = sm(this.heal);
      if (!this.heal) this.restore();
      else for (const [mesh, g] of this.mine) {
        const W = mesh.userData.whole.attributes, [P, Q, H] = mesh.userData.bent, A = g.attributes, mix = (a, to, from) => {
          const o = a.array === to ? (a.array = new Float32Array(to.length)) : a.array, plain = !from.isInterleavedBufferAttribute && !from.normalized && from.array;
          for (let i = 0; i < o.length; i++) o[i] = to[i] * k + (plain ? plain[i] : from.getComponent((i / 3) | 0, i % 3)) * (1 - k);
          a.needsUpdate = true;
        };
        mix(A.position, P, W.position);
        mix(A.normal, Q, W.normal);
        if (A.aHurt.array === H) A.aHurt.array = new Float32Array(H.length);
        for (let i = 0; i < H.length; i++) A.aHurt.array[i] = H[i] * k;
        A.aHurt.needsUpdate = true;
      }
    }
    if (!this.mine.size) return;
    const v = Math.min(1, s.speed / 30);
    for (const n in this.ajar) {
      const f = this.car.flaps[n], a = this.ajar[n];
      if (!f || !a) continue;
      const loose = n.startsWith("door") ? clamp((n === "door_l" ? 1 : -1) * s.ay * 0.004, -0.02, 0.05) : v * 0.03 * (0.5 + 0.5 * sin(this.t * 31) * sin(this.t * 12.7));
      this.car.swing(n, (a + loose) * (this.heal ? sm(this.heal) : 1));
    }
  }
  /* Kaputte Lampen: kurz vor dem Ausfall flackern sie */
  lamp(i) {
    const d = this.dead[i];
    return !d ? 1 : d >= 1 ? 0 : sin(this.t * 47 + i * 3) * sin(this.t * 13.1 + i) > d * 1.4 - 0.7 ? 1 - d * 0.5 : 0.05;
  }
  restore() {
    this.heal = 0;
    for (const m of [...this.mine.keys()]) this.strip(m);
    this.rest();
  }
  rest() {
    const car = this.car;
    for (const o of [car.sign, ...(car.globes || []), ...car.pops.map((p) => p.g)]) if (o?.userData.rest) o.position.copy(o.userData.rest);
    car.fx?.flame.position.set(0, 0, 0);
    for (const w of car.wheels) w.bend = null;
    car.bent();
    for (const n in this.ajar) if (this.ajar[n] && car.flaps[n]) car.swing(n, 0);
    this.ajar = {};
    this.F = [];
    this.front = 0;
    this.dead = [0, 0, 0, 0];
    car.crackU.uCrack.value.forEach((v) => v.set(0, 0, 0, 0));
  }
  dispose() {
    this.job = null;
    for (const m of [...this.mine.keys()]) this.strip(m);
  }
}

/* ---------- Splitter: Lack, Kunststoff und Glas, die beim Aufprall wegfliegen ---------- */
const BITS = 110;
export class Debris {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.05).scale(1, 0.35, 1.3), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }), BITS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.list = Array.from({ length: BITS }, () => ({ t: 99, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), k: 1, y: 0 }));
    this.head = 0;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.one = new THREE.Vector3();
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.mesh);
  }
  burst(x, y, z, vx, vz, n, colors, ground) {
    const j = () => Math.random() - 0.5, c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const b = this.list[this.head];
      b.t = 0;
      b.y = ground;
      b.k = 0.35 + Math.random() ** 2 * 1.5;
      b.p.set(x + j() * 0.5, y + j() * 0.5, z + j() * 0.5);
      b.v.set(vx + j() * 5, 1.2 + Math.random() * 3.4, vz + j() * 5);
      b.r.set(j() * 6, j() * 6, j() * 6);
      b.w.set(j() * 24, j() * 24, j() * 24);
      this.mesh.setColorAt(this.head, c.set(colors[i % colors.length]));
      this.head = (this.head + 1) % BITS;
    }
    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = BITS;
  }
  update(dt) {
    if (!this.mesh.count || !dt) return;
    let live = false;
    this.list.forEach((b, i) => {
      b.t += dt;
      const gone = b.t > 7;
      live ||= !gone;
      if (!gone && b.t < 4) {
        b.v.y -= 11 * dt;
        b.p.addScaledVector(b.v, dt);
        b.r.x += b.w.x * dt;
        b.r.y += b.w.y * dt;
        b.r.z += b.w.z * dt;
        if (b.p.y < b.y + 0.02) {
          b.p.y = b.y + 0.02;
          b.v.y = b.v.y < -1 ? -b.v.y * 0.32 : 0;
          const k = exp(-dt * 7);
          b.v.x *= k;
          b.v.z *= k;
          b.w.multiplyScalar(exp(-dt * 9));
        }
      }
      // Am Ende schrumpfen sie weg, statt auf einen Schlag zu verschwinden
      this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q.setFromEuler(b.r), this.one.setScalar(gone ? 0 : b.k * min(1, (7 - b.t) * 2))));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!live) this.mesh.count = 0;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
export const wreck = (list) => DMG.wreck(list);
