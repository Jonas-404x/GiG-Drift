/* Anzeige je Ansicht: Punkte, bester Drift, laufender Drift mit Winkel, Tacho mit Nitro, Karte. */
export const num = (v) => Math.round(v).toLocaleString("de-DE");
const RANK = [[15000, "神", "Göttlich"], [7000, "凄", "Wahnsinn"], [3000, "強", "Stark"], [1000, "良", "Sauber"]];

/* Strecke passend in ein Feld w × h einpassen; liefert eine Umrechnung Welt -> Feld */
export function fitTrack(T, w, h, pad) {
  const all = T.lot?.city?.coast ? [{x:-320,z:-320},{x:775,z:630}] : T.lot ? [-1, 1].map((s) => ({ x: s * T.lot.w, z: s * T.lot.l })) : T.pts, xs = all.map((p) => -p.x), zs = all.map((p) => -p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0)), ox = (w - (x1 - x0) * k) / 2 - x0 * k, oz = (h - (z1 - z0) * k) / 2 - z0 * k;
  return (p) => [ox - p.x * k, oz - p.z * k];
}
export function trackPath(T, w, h, pad = 8) {
  const to = fitTrack(T, w, h, pad);
  if (T.lot?.city?.coast) {
    const {X,Z,coast}=T.lot.city;
    let path="";
    const draw=points=>{path+=points.map(([x,z],i)=>(i?"L":"M")+to({x,z}).map(v=>v.toFixed(1)).join(" ")).join("")};
    const ring=[];
    for(let i=0;i<4;i++)for(let j=0;j<=8;j++){
      const a=(i+j/8)*Math.PI/2;
      ring.push([(i===0||i===3?248:-248)+57*Math.cos(a),(i<2?248:-248)+57*Math.sin(a)]);
    }
    draw(ring);path+="Z";
    for(const [x,r] of X)draw([[x,r===13?-305:-276],[x,r===13?305:276]]);
    for(const [z,r] of Z)draw([[r===13?-305:-276,z],[r===13?305:276,z]]);
    draw([[-247,-180],[-247,178]]);draw([[36,-4],[156,-4]]);
    for(const {nodes} of coast.routes)draw(nodes.filter((_,i)=>!(i%3)||i===nodes.length-1));
    for(const {x,z,r} of coast.zones){
      draw(Array.from({length:20},(_,i)=>[x+r*.82*Math.cos(i*Math.PI/10),z+r*.82*Math.sin(i*Math.PI/10)]));path+="Z";
    }
    return path;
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
  constructor(root, session, id, { small = false, name = "", best = 0, help = "", opt = {} } = {}) {
    Object.assign(this, { session, id, small, best, help });
    this.el = document.createElement("div");
    this.el.innerHTML = `
      <div class="h-tl"><div class="h-who"></div><b class="h-score" data-k="score"></b><div class="h-best" data-k="best"></div></div>
      <div class="h-tr"><canvas class="h-map"></canvas></div>
      <div class="h-drift"><div class="h-chain"><span data-k="chain"></span><b data-k="mult"></b></div><div class="h-rank"><span data-k="angle"></span><span data-k="rank"></span></div></div>
      <div class="h-bank" aria-live="polite"></div>
      <div class="h-count"></div><div class="h-note" role="status"></div>
      <div class="h-tacho"><canvas></canvas><div class="h-speed"><b data-k="speed"></b><small class="h-unit"></small></div><div class="h-gear" data-k="gear"></div></div>`;
    root.append(this.el);
    this.k = Object.fromEntries([...this.el.querySelectorAll("[data-k]")].map((e) => [e.dataset.k, e]));
    const q = (s) => this.el.querySelector(s);
    q(".h-who").textContent = name;
    this.setOpt(opt.hud);
    this.tacho = q(".h-tacho canvas");
    this.map = q(".h-map");
    this.drift = q(".h-drift");
    this.bank = q(".h-bank");
    this.count = q(".h-count");
    this.noteEl = q(".h-note");
    this.seen = {};
    this.t = 1;
  }
  setOpt(opt) {
    const O = { size: 1, map: true, tacho: true, score: true, mph: false, ...opt };
    this.mph = O.mph;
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
  update(dt, s, players) {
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
    if ((this.t += dt) > 0.05 && this.map.clientWidth) {
      this.t = 0;
      this.drawMap(players);
    }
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
  drawMap(players) {
    const c = this.map, T = this.session.track, g = this.fit(c);
    if (!this.mapBase || c.fresh) {
      c.fresh = false;
      this.to = fitTrack(T, c.width, c.height, c.width * 0.07);
      this.mapBase = new Path2D(trackPath(T, c.width, c.height, c.width * 0.07));
    }
    g.clearRect(0, 0, c.width, c.height);
    g.lineJoin = "round";
    const coast=T.lot?.city?.coast;
    g.lineWidth = c.width * (coast ? .028 : .05);
    g.strokeStyle = "rgba(15,9,8,.6)";
    g.stroke(this.mapBase);
    g.lineWidth = c.width * (coast ? .014 : .022);
    g.strokeStyle = "#f6ead9";
    g.stroke(this.mapBase);
    const dot = (p, r, col) => {
      g.beginPath();
      g.arc(...this.to(p), r * c.width, 0, 7);
      g.fillStyle = col;
      g.fill();
      g.lineWidth = c.width * 0.012;
      g.strokeStyle = "rgba(15,9,8,.85)";
      g.stroke();
    };
    if(coast) for(const zone of coast.zones) dot(zone,.018,"#ffc24d");
    for (const e of players) if (e.id !== this.id) dot(e.s, coast ? .022 : .03, e.look.paint);
    const me = players.find((e) => e.id === this.id);
    if (me) dot(me.s, coast ? .033 : .045, "#ff5a2a");
  }
  dispose() {
    clearTimeout(this.nt);
    this.el.remove();
  }
}
