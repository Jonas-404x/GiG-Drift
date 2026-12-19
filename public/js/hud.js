import * as THREE from "three";
import { drawMini, far, bright } from "./map.js";
const V = new THREE.Vector3();
/* Anzeige je Ansicht: Punkte, bester Drift, laufender Drift mit Winkel, Tacho mit Nitro, Karte. */
export const num = (v) => Math.round(v).toLocaleString("de-DE");
const RANK = [[15000, "神", "Göttlich"], [7000, "凄", "Wahnsinn"], [3000, "強", "Stark"], [1000, "良", "Sauber"]];

/* Strecke passend in ein Feld w × h einpassen; liefert eine Umrechnung Welt -> Feld */
export function fitTrack(T, w, h, pad) {
  const all = T.lot?.city ? [{x:-800,z:-838},{x:924,z:762}] : T.lot ? [-1, 1].map((s) => ({ x: s * T.lot.w, z: s * T.lot.l })) : T.pts, xs = all.map((p) => -p.x), zs = all.map((p) => -p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0)), ox = (w - (x1 - x0) * k) / 2 - x0 * k, oz = (h - (z1 - z0) * k) / 2 - z0 * k;
  return (p) => [ox - p.x * k, oz - p.z * k];
}
export function trackPath(T, w, h, pad = 8) {
  const to = fitTrack(T, w, h, pad);
  if (T.lot?.city) {
    const {streets,drives} = T.lot.city;
    return [...streets,...drives].map(s=>s.points.filter((_,i)=>!(i%3)||i===s.points.length-1)
      .map(([x,z],i)=>(i?"L":"M")+to({x,z}).map(v=>v.toFixed(2)).join(" ")).join("")).join("");
  }
  if (T.lot) {
    // Offener Platz: Umriss und Inseln
    const box = (x, z, a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q], i) => (i ? "L" : "M") + to({ x: x + p, z: z + q }).map((v) => v.toFixed(1)).join(" ")).join("") + "Z";
    return box(0, 0, T.lot.w, T.lot.l) + T.lot.islands.map((e) => box(...e)).join("") +
      (T.lot.rounds || []).map(([x, z, r]) => Array.from({ length: 13 }, (_, i) => (i ? "L" : "M") + to({ x: x + Math.cos((i * Math.PI) / 6) * r, z: z + Math.sin((i * Math.PI) / 6) * r }).map((v) => v.toFixed(1)).join(" ")).join("") + "Z").join("");
  }
  return T.pts.filter((_, i) => i % 4 === 0).map((p, i) => (i ? "L" : "M") + to(p).map((v) => v.toFixed(1)).join(" ")).join("") + "Z";
}

export class Hud {
  constructor(root, session, id, { small = false, name = "", best = 0, help = "", opt = {}, chart, guide, onmap } = {}) {
    Object.assign(this, { session, id, small, best, help, chart, guide });
    this.el = document.createElement("div");
    this.el.innerHTML = `
      <div class="h-tl"><div class="h-who"></div><b class="h-score" data-k="score"></b><div class="h-best" data-k="best"></div></div>
      <button class="h-map" aria-label="Karte öffnen" tabindex="-1"><canvas></canvas><span></span></button>
      <div class="h-drift"><div class="h-chain"><span data-k="chain"></span><b data-k="mult"></b></div><div class="h-rank"><span data-k="angle"></span><span data-k="rank"></span></div><div class="h-duo"><span>Tandem</span><b data-k="duo"></b></div></div>
      <div class="h-bank" aria-live="polite"></div>
      <div class="h-count"></div><div class="h-note" role="status"></div>
      <div class="h-tacho"><canvas></canvas><div class="h-speed"><b data-k="speed"></b><small class="h-unit"></small></div><div class="h-gear" data-k="gear"></div></div>`;
    root.append(this.el);
    this.k = Object.fromEntries([...this.el.querySelectorAll("[data-k]")].map((e) => [e.dataset.k, e]));
    const q = (s) => this.el.querySelector(s);
    q(".h-who").textContent = name;
    this.setOpt(opt.hud);
    this.tacho = q(".h-tacho canvas");
    this.map = q(".h-map canvas");
    this.wayEl = q(".h-map span");
    q(".h-map").addEventListener("click", () => onmap?.());
    this.drift = q(".h-drift");
    this.bank = q(".h-bank");
    this.duo = q(".h-duo");
    this.count = q(".h-count");
    this.noteEl = q(".h-note");
    this.seen = {};
    this.t = 1;
  }
  setOpt(opt) {
    const O = { size: 1, map: true, mates: true, tacho: true, score: true, mph: false, ...opt };
    this.mph = O.mph;
    this.showMates = O.mates;
    this.el.className = "hud" + (this.small ? " small" : "") + ["map", "tacho", "score"].filter((k) => !O[k]).map((k) => " no-" + k).join("");
    this.el.style.setProperty("--k", O.size);
    this.el.querySelector(".h-unit").textContent = O.mph ? "mph" : "km/h";
  }
  set(k, v) {
    if (this.seen[k] !== v) this.k[k].textContent = this.seen[k] = v;
  }
  note(text, ms = 1800, cls = "") {
    const n = this.noteEl, c = "h-note on " + cls;
    if (n.textContent !== text) n.textContent = text;
    if (n.className !== c) n.className = c;
    clearTimeout(this.nt);
    this.nt = setTimeout(() => n.classList.remove("on"), ms);
  }
  update(dt, s, players, camera, clear) {
    const S = this.session, now = S.now(), p = S.info(this.id), seen = this.seen;
    if (!p) return;
    this.set("score", num(p.score));
    this.set("best", this.best ? "Bester Drift " + num(this.best) : "");
    // Drift-Kette
    const on = p.chain > 60, pts = p.chain * p.mult;
    this.drift.classList.toggle("on", on);
    if (on) {
      const r = RANK.find((e) => pts > e[0]);
      this.set("chain", num(p.chain));
      this.set("mult", "×" + String(p.mult).replace(".", ","));
      this.set("angle", Math.round(Math.abs(s.slip) * 57.3) + "°");
      this.duo.classList.toggle("on", p.duo > 1);
      if (p.duo > 1) this.set("duo", "×" + String(p.duo).replace(".", ","));
      this.set("rank", r ? r[1] + "  " + r[2] : "");
    }
    if (seen.bankAt === undefined) Object.assign(seen, { bankAt: p.bankAt, lostAt: p.lostAt });
    if (p.bankAt !== seen.bankAt) {
      seen.bankAt = p.bankAt;
      const top = p.bank > this.best;
      this.flash((top && this.best ? "Neuer Bestwert " : "+") + num(p.bank), "");
      if (top) this.onbest?.((this.best = p.bank));
      this.help = "";
    }
    if (p.lostAt !== seen.lostAt) {
      seen.lostAt = p.lostAt;
      this.flash("Drift verloren", "bad");
    }
    const left = (S.startsAt - now) / 1000, go = left <= 0 && left > -0.9;
    if (go && !seen.go) {
      this.count.textContent = "走れ!";
      this.count.className = "h-count on go";
    }
    seen.go = go;
    if (this.help && left < -1.2) {
      this.note(this.help, 9000);
      this.help = "";
    }
    this.set("speed", Math.round(s.speed * (this.mph ? 2.237 : 3.6)));
    this.set("gear", s.vx * Math.sin(s.heading) + s.vz * Math.cos(s.heading) < -0.5 ? "R" : s.gear);
    this.drawTacho(s);
    if ((this.t += dt) > 0.03 && this.map.clientWidth) {
      this.t = 0;
      this.drawMap(players, s);
    }
    if (camera) this.drawMates(players, s, camera, clear);
  }
  flash(text, cls) {
    const b = this.bank;
    b.textContent = text;
    b.className = "h-bank " + cls;
    void b.offsetWidth;
    b.classList.add("on");
  }
  fit(c) {
    const r = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      c.fresh = true;
    }
    return c.getContext("2d");
  }
  drawTacho(s) {
    const c = this.tacho, g = this.fit(c), W = c.width, R = W * 0.43, x = W / 2, y = c.height / 2, A = Math.PI * 0.75, Z = Math.PI * 1.5, max = 8500;
    if (!W) return;
    this.rpm = (this.rpm ?? s.rpm) + (s.rpm - (this.rpm ?? s.rpm)) * 0.45;
    g.clearRect(0, 0, W, c.height);
    g.lineCap = "butt";
    const arc = (a, b, col) => {
      g.beginPath();
      g.arc(x, y, R, A + Z * a, A + Z * b);
      g.lineWidth = W * 0.05;
      g.strokeStyle = col;
      g.stroke();
    };
    const f = Math.min(1, this.rpm / max), red = 7200 / max, a = A + Z * f;
    arc(0, 1, "rgba(246,234,217,.16)");
    arc(red, 1, "rgba(232,69,42,.5)");
    arc(0, f, f > red ? "#ff4a28" : "#f6ead9");
    g.fillStyle = "rgba(246,234,217,.72)";
    g.font = `600 ${W * 0.052}px "IBM Plex Mono",monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let k = 0; k <= 8; k++) {
      const b = A + (Z * k * 1000) / max;
      g.fillText(k, x + Math.cos(b) * R * 0.84, y + Math.sin(b) * R * 0.84);
    }
    g.beginPath();
    g.moveTo(x + Math.cos(a) * R * 0.66, y + Math.sin(a) * R * 0.66);
    g.lineTo(x + Math.cos(a) * R * 1.06, y + Math.sin(a) * R * 1.06);
    g.lineWidth = W * 0.017;
    g.lineCap = "round";
    g.strokeStyle = "#e8452a";
    g.stroke();
    // Nitro unten im Bogen
    const n0 = Math.PI * 0.69, n1 = Math.PI * 0.31;
    g.lineWidth = W * 0.04;
    const ni = (t, col) => {
      g.beginPath();
      g.arc(x, y, R, n0, n0 + (n1 - n0) * t, true);
      g.strokeStyle = col;
      g.stroke();
    };
    ni(1, "rgba(246,234,217,.16)");
    if (s.nitro > 0.01) ni(s.nitro, s.boosting > 0.2 ? "#ffd9a0" : "#ff9a3d");
  }
  drawMap(players, me) {
    const c = this.map, S = this.session, g = this.fit(c), w = this.guide?.follow(this.id, me);
    drawMini(g, c.width, c.height, this.chart, me, players.map((e) => ({ s: e.s, me: e.id === this.id, bot: !S.roster.find((r) => r.id === e.id) || S.roster.find((r) => r.id === e.id).bot, color: e.look.paint })), S.traffic || [], w, me.speed);
    const text = w ? (this.guide.goal.name ? this.guide.goal.name + ", " : "") + far(w.left) : "";
    if (this.wayText !== text) this.wayEl.textContent = this.wayText = text;
  }
  /* Dezenter Pfeil zu Mitfahrern, die man gerade nicht sieht. seen(s) sagt, ob ein Haus dazwischen steht */
  drawMates(players, me, camera, seen) {
    this.mates ??= new Map();
    const W = this.el.clientWidth, H = this.el.clientHeight, live = new Set();
    if (this.showMates && this.session.online)
      for (const e of players) {
        if (e.id === this.id || e.car.entry.bot) continue;
        live.add(e.id);
        let m = this.mates.get(e.id);
        if (!m) {
          const el = document.createElement("div");
          el.className = "h-mate";
          el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l7.5 16L12 15.500l-7.500 4z"/></svg><span></span>';
          el.querySelector("svg").style.color = bright(e.look.paint);
          this.el.append(el);
          this.mates.set(e.id, (m = { el, arrow: el.firstChild, label: el.lastChild, check: 0, hidden: false }));
        }
        const d = Math.hypot(e.s.x - me.x, e.s.z - me.z);
        V.set(e.s.x, e.g.y + 1.9, e.s.z).applyMatrix4(camera.matrixWorldInverse);
        const front = V.z < -0.5;
        V.applyMatrix4(camera.projectionMatrix);
        let x = front ? V.x : -V.x, y = front ? V.y : -Math.abs(V.y) - 1;
        const on = front && Math.abs(x) < 0.94 && Math.abs(y) < 0.9;
        if (performance.now() > m.check) (m.check = performance.now() + 220), (m.hidden = d < 110 && !seen(e.s));
        const show = !on || d > 75 || m.hidden;
        m.el.classList.toggle("on", show);
        if (!show) continue;
        let turn = Math.PI;
        if (!on) {
          // Am Rand entlang, unten bleibt Platz für Tacho und Minimap
          const k = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.62, 1e-3);
          x *= k;
          y *= k;
          turn = Math.atan2(x * W, y * H);
        }
        m.el.style.transform = `translate(${((x + 1) / 2 * W).toFixed(1)}px, ${((1 - y) / 2 * H - (on ? 16 : 0)).toFixed(1)}px)`;
        m.arrow.style.transform = `rotate(${turn.toFixed(2)}rad)`;
        const text = e.car.entry.name + "  " + far(d);
        if (m.text !== text) m.label.textContent = m.text = text;
      }
    for (const [id, m] of this.mates) if (!live.has(id)) (m.el.remove(), this.mates.delete(id));
  }
  dispose() {
    clearTimeout(this.nt);
    this.el.remove();
  }
}
