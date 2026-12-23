/* Das GiG-Konto im Spiel: anmelden, registrieren, Profil mit Statistik, Garage in der Cloud.
   Es ist dasselbe Konto wie auf GiG Games (gleiches Firebase-Projekt); account-proxy.js reicht alles an dessen Server weiter. */
import { mend } from "./mend.js";
import { icon } from "./icons.js";
import { Stats, levelOf, needFor, span, km } from "./stats.js";

const sdk = () => window.GiGFirebase;
const loadSdk = () => new Promise((ok, no) => {
  if (sdk()) return ok();
  const s = document.createElement("script");
  s.src = "vendor/firebase-auth.js";
  s.onload = ok;
  s.onerror = () => no(Error("Der Kontodienst konnte nicht geladen werden."));
  document.head.append(s);
});
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const ERRORS = {
  "auth/invalid-credential": "E-Mail oder Passwort stimmt nicht.",
  "auth/user-not-found": "E-Mail oder Passwort stimmt nicht.",
  "auth/wrong-password": "E-Mail oder Passwort stimmt nicht.",
  "auth/email-already-in-use": "Diese E-Mail hat schon ein GiG-Konto. Melde dich damit an.",
  "auth/weak-password": "Das Passwort braucht mindestens sechs Zeichen.",
  "auth/invalid-email": "Diese E-Mail-Adresse stimmt nicht.",
  "auth/too-many-requests": "Zu viele Versuche. Warte kurz und probier es nochmal.",
  "auth/network-request-failed": "Keine Verbindung. Prüf dein Internet.",
};
// Wartezeiten nach einem Fehlschlag: der Kontoserver schläft bei Render ein und braucht bis zu einer Minute
const WAIT = [4, 12, 30, 60, 180, 600];
const merged = (a, b) => ({ ...a, ...b, looks: { ...a?.looks, ...b?.looks }, best: { ...a?.best, ...b?.best } });

/* Was das Konto bringt. Lackarten: siehe COATS in drift-tune.js */
export const PERKS = { satin: 1, pearl: 5, chrome: 10 };
const GAINS = [
  ["cloud", "Garage auf jedem Gerät", "Autos, Tuning und Bestwerte reisen mit."],
  ["anzeige", "Fahrzeit und Statistik", "Wie lange, wie weit, welches Auto am meisten."],
  ["lack", "Lackarten nur mit Konto", "Seidenmatt sofort, Perlglanz ab Stufe 5, Chrom ab Stufe 10."],
  ["users", "Dein Name gehört dir", "Online erkennt man dich am GiG-Zeichen."],
];

export class DriftAccount {
  /* onProfile(profil, daten), snapshot(), notify(text), onstatus(), names: { car(id), track(id) } */
  constructor({ onProfile, snapshot, notify, onstatus, names }) {
    Object.assign(this, { onProfile, snapshot, notify, onstatus, names });
    this.mode = "login";
    this.profile = this.pending = this.last = null;
    this.state = "ok"; // ok | busy | wait | bad
    this.fails = 0;
    this.stats = new Stats();
    const d = (this.dialog = document.createElement("dialog"));
    d.className = "acc";
    d.setAttribute("aria-label", "GiG-Konto");
    document.body.append(d);
    d.addEventListener("click", (e) => {
      if (e.target === d) return this.close();
      const a = e.target.closest("[data-acc]")?.dataset.acc;
      if (a) this.action(a);
    });
    d.addEventListener("cancel", (e) => (e.preventDefault(), this.close()));
    d.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit(new FormData(e.target));
    });
    document.addEventListener("visibilitychange", () => document.hidden && this.leave());
    addEventListener("online", () => this.flush());
  }
  /* ---------- Verbindung ---------- */
  token() {
    return sdk().getIdToken(this.user);
  }
  async request(path, method = "GET", body, user = this.user, fresh = false) {
    const headers = {};
    if (user) headers.Authorization = "Bearer " + (await sdk().getIdToken(user, fresh));
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch("api/account" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!body && document.hidden });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.ok !== false) return data;
    // Abgelaufene Anmeldung: einmal mit frischem Ausweis wiederholen
    if (r.status === 401 && user && !fresh) return this.request(path, method, body, user, true);
    throw Object.assign(Error(data.error || "Der Kontodienst antwortet nicht."), { status: r.status });
  }
  init() {
    return (this.started ??= (async () => {
      const config = await this.request("/config");
      if (!config.enabled) throw Error("Der GiG-Kontodienst ist noch nicht eingerichtet.");
      await loadSdk();
      const f = sdk();
      this.auth = f.getAuth(f.initializeApp(config.firebase));
      this.auth.languageCode = "de";
      await f.setPersistence(this.auth, f.browserLocalPersistence);
      // Erst fertig, wenn feststeht, ob hier schon jemand angemeldet ist
      await new Promise((ok) => f.onAuthStateChanged(this.auth, async (user) => {
        this.user = user;
        if (this.profile && this.profile.uid !== user?.uid) this.adopt(null, null);
        if (!this.working) await this.refresh().catch((e) => this.fail(e));
        ok();
      }));
    })().catch((e) => {
      this.started = null;
      throw e;
    }));
  }
  fail(e) {
    console.warn("GiG-Konto:", e.status || "", e.message);
    this.error = ERRORS[e.code] || e.message || "Das hat nicht geklappt.";
    this.draw();
  }
  async refresh() {
    const user = this.user;
    if (!user || !user.emailVerified) {
      this.adopt(null, null);
      this.mode = user ? "verify" : this.mode === "register" ? "register" : "login";
      return this.draw();
    }
    const me = await this.request("/me", "GET", undefined, user);
    if (this.user !== user) return;
    if (!me.profile) this.mode = "finish";
    else {
      const cloud = await this.request("/drift", "GET", undefined, user).catch((e) => {
        // Angemeldet, nur die Garage kommt später: ab jetzt lokal fahren und nachholen
        this.status("wait", e.message);
        setTimeout(() => this.user === user && this.refresh().catch(() => {}), 20000);
        return null;
      });
      if (this.user !== user) return;
      this.adopt({ uid: me.profile.uid, username: me.profile.username }, cloud);
      this.mode = "profile";
    }
    this.draw();
  }
  /* cloud = Antwort von /drift, null = noch nicht erreichbar */
  adopt(profile, cloud) {
    const same = this.profile?.uid === profile?.uid;
    if (same && (!profile || this.synced || !cloud)) return;
    clearTimeout(this.timer);
    this.profile = profile;
    this.synced = !!cloud;
    this.stats.use(profile?.uid || "", cloud?.drift?.stats || null);
    this.pending = null;
    let data = cloud?.drift || null;
    const first = profile && cloud && !data;
    if (profile) {
      try {
        this.pending = JSON.parse(localStorage.getItem("gig-drift-outbox:" + profile.uid) || "null");
      } catch { /* unlesbar: nichts nachzuholen */ }
      if (this.pending) {
        const P = this.pending, best = { ...data?.best };
        for (const [k, v] of Object.entries(P.best || {})) best[k] = Math.max(v, best[k] || 0);
        data = { ...data, car: P.car || data?.car, looks: { ...data?.looks, ...P.looks }, best };
      }
      this.stats.adoptGuest();
    }
    // Was der Kontoserver nicht behalten hat, steht noch im Regal dieses Geräts
    let fixed = {};
    if (profile && data?.looks) {
      try {
        const m = mend(data.looks, JSON.parse(localStorage.getItem("gig-drift-regal:" + profile.uid) || "null"), window.GiGDriftTune.BASE);
        data = { ...data, looks: m.looks };
        fixed = m.fixed;
      } catch { /* unlesbar: dann gilt die Cloud */ }
    }
    this.last = null;
    this.onProfile(profile, data, first);
    this.last = profile ? this.snapshot() : null;
    this.shelve();
    if (first) this.queue(this.last);
    else if (cloud && Object.keys(fixed).length) this.queue({ looks: fixed });
    else if (this.pending) this.later(1);
    else if (profile && cloud) this.status("ok");
    else this.onstatus?.();
  }
  /* ---------- Speichern ---------- */
  status(state, why = "") {
    this.state = state;
    this.why = why;
    this.onstatus?.();
    const e = this.dialog.querySelector(".acc-sync");
    if (e) e.outerHTML = this.sync();
  }
  remember() {
    if (!this.profile) return;
    // Ein Upload, der beim Kontowechsel noch läuft, gehört dem vorigen Konto
    const sent = this.sender === this.profile.uid ? this.inFlight : null, all = sent || this.pending ? merged(sent, this.pending) : null, key = "gig-drift-outbox:" + this.profile.uid;
    try {
      all ? localStorage.setItem(key, JSON.stringify(all)) : localStorage.removeItem(key);
    } catch { /* privater Modus */ }
  }
  later(s) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), s * 1000);
  }
  queue(patch, s = 1.5) {
    this.pending = merged(this.pending, patch);
    this.remember();
    if (this.state !== "wait") this.later(s);
  }
  /* Kopie der Garage auf diesem Gerät, getrennt nach Konto */
  shelve() {
    if (!this.profile || !this.last) return;
    try {
      localStorage.setItem("gig-drift-regal:" + this.profile.uid, JSON.stringify(this.last.looks));
    } catch { /* privater Modus */ }
  }
  /* Garage oder Bestwert geändert: nur die Unterschiede vormerken */
  changed() {
    if (!this.profile || !this.last) return;
    const now = this.snapshot(), was = this.last, diff = (k) => Object.fromEntries(Object.entries(now[k]).filter(([id, v]) => JSON.stringify(v) !== JSON.stringify(was[k]?.[id])));
    const looks = diff("looks"), best = diff("best");
    if (now.car === was.car && !Object.keys(looks).length && !Object.keys(best).length) return;
    this.last = now;
    this.shelve();
    this.queue({ ...(now.car !== was.car && { car: now.car }), looks, best });
  }
  /* Statistik sichern: lokal sofort, beim Konto gebündelt */
  keep(s = 1.5) {
    this.stats.save();
    if (this.profile && this.stats.mine.t) this.queue({ stats: this.stats.patch() }, s);
  }
  leave() {
    this.keep();
    this.flush();
  }
  async flush() {
    if (this.sending || !this.pending || !this.profile || !this.user) return;
    clearTimeout(this.timer);
    const patch = this.pending, { uid } = this.profile, user = this.user;
    this.pending = null;
    this.inFlight = patch;
    this.sender = uid;
    this.sending = true;
    if (this.state !== "wait") this.status("busy");
    let error = null;
    try {
      await this.request("/drift", "POST", patch, user);
    } catch (e) {
      error = e;
    }
    this.sending = false;
    this.inFlight = null;
    if (this.profile?.uid !== uid) return void (this.pending && this.later(1));
    if (!error) {
      this.fails = 0;
      this.remember();
      this.status("ok");
      if (this.pending) this.later(1.5);
      return;
    }
    console.warn("Cloud-Speichern:", error.status || "keine Verbindung", error.message);
    // Dauerhafte Absage (400, 403, 409, 413): Wiederholen hilft nicht, also sagen, woran es liegt
    if (error.status >= 400 && error.status < 500 && ![401, 408, 429].includes(error.status)) {
      this.remember();
      this.status("bad", error.message);
      return this.notify("Nicht in der Cloud gespeichert: " + error.message);
    }
    this.pending = merged(patch, this.pending);
    this.remember();
    this.later(WAIT[Math.min(this.fails++, WAIT.length - 1)]);
    // Kein Alarm bei jedem Versuch: auf diesem Gerät ist alles gesichert, der Punkt am Namen zeigt den Stand
    this.status("wait", error.message);
  }
  get level() {
    return levelOf(this.stats.total().p);
  }
  /* Darf diese Lackart benutzt werden? */
  may(coat) {
    return !coat || (!!this.profile && this.level.level >= PERKS[coat]);
  }
  /* ---------- Fenster ---------- */
  open() {
    this.error = this.info = "";
    if (!this.profile) this.mode = this.user ? "verify" : "login";
    this.dialog.showModal();
    this.draw();
    this.init().then(() => !this.profile && this.refresh()).catch((e) => this.fail(e));
  }
  close() {
    this.dialog.classList.add("bye");
    setTimeout(() => (this.dialog.classList.remove("bye"), this.dialog.close()), 170);
  }
  sync() {
    const T = { ok: "Alles in der Cloud gespeichert", busy: "Wird gespeichert", wait: "Auf diesem Gerät gesichert, die Cloud kommt nach", bad: "Nicht in der Cloud" };
    return `<p class="acc-sync ${this.state}" role="status"><i></i><span>${T[this.state]}${this.why && this.state !== "ok" ? `<small>${esc(this.why)}</small>` : ""}</span></p>`;
  }
  draw() {
    if (!this.dialog.open) return;
    const m = this.mode, page = m === "profile" && this.profile ? "profile" : "form", fresh = this.dialog.dataset.page !== page;
    const keep = Object.fromEntries([...this.dialog.querySelectorAll("input")].map((i) => [i.name, i.value]));
    this.dialog.dataset.page = page;
    this.dialog.innerHTML = `<button class="icon acc-x" data-acc="close" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` + (page === "profile" ? this.page() : this.form());
    for (const i of this.dialog.querySelectorAll("input")) if (keep[i.name]) i.value = keep[i.name];
    if (fresh) this.dialog.querySelector("input")?.focus();
    this.lock();
  }
  lock() {
    for (const e of this.dialog.querySelectorAll("button:not(.acc-x),input")) e.disabled = !!this.working;
    this.dialog.querySelector(".main")?.toggleAttribute("aria-busy", !!this.working);
  }
  form() {
    const m = this.mode, reg = m === "register", fin = m === "finish", ver = m === "verify", t = this.stats.guestTime;
    const field = (name, title, type, auto, more = "") => `<label class="field"><span>${title}</span><input name="${name}" type="${type}" autocomplete="${auto}" required ${more}></label>`;
    const name = field("username", "Fahrername", "text", "nickname", 'minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="3 bis 20 Buchstaben, Zahlen oder _" spellcheck="false"');
    const pass = `<label class="field"><span>Passwort</span><span class="peek"><input name="password" type="password" autocomplete="${reg ? "new" : "current"}-password" required minlength="6"><button type="button" data-acc="peek">Zeigen</button></span></label>`;
    const msg = `<p class="err" role="alert">${esc(this.error)}</p>${this.info ? `<p class="acc-info" role="status">${esc(this.info)}</p>` : ""}`;
    const body = ver
      ? `<h1>Fast geschafft</h1><p class="acc-copy">Wir haben eine E-Mail an <b>${esc(this.user?.email)}</b> geschickt. Klick auf den Link darin, dann geht es hier weiter.</p>${msg}<button class="main" data-acc="verified">Habe ich bestätigt</button><div class="acc-alt"><button data-acc="resend">Nochmal senden</button><button data-acc="logout">Andere E-Mail</button></div>`
      : fin
        ? `<h1>Wie heißt du?</h1><p class="acc-copy">So sehen dich andere auf allen GiG-Seiten.</p><form>${name}${msg}<button class="main" type="submit">Fertig</button></form>`
        : `<div class="acc-tabs" role="tablist"><button role="tab" aria-selected="${!reg}" data-acc="login">Anmelden</button><button role="tab" aria-selected="${reg}" data-acc="register">Neues Konto</button></div>
          <form>${reg ? name : ""}${field("email", "E-Mail", "email", "email")}${pass}${msg}<button class="main" type="submit">${reg ? "Konto erstellen" : "Anmelden"}</button></form>
          ${reg ? "" : `<div class="acc-alt"><button data-acc="reset">Passwort vergessen?</button></div>`}<p class="acc-one">Ein Konto für GiG Games, GiG Drift und bald GiG Race. Hast du schon eins, gilt es hier auch.</p>`;
    return `<aside class="acc-why"><b>GiG</b><h2>${t > 60 ? `Du bist schon ${span(t)} gefahren. Mit Konto bleibt das.` : "Deine Garage, überall."}</h2><ul>${GAINS.map(([i, a, b]) => `<li>${icon(i)}<span><strong>${a}</strong>${b}</span></li>`).join("")}</ul></aside><section class="acc-do">${body}</section>`;
  }
  page() {
    const S = this.stats.total(), L = this.level, cars = Object.entries(S.cars).sort((a, b) => b[1].t - a[1].t), tracks = Object.entries(S.tracks).sort((a, b) => b[1] - a[1]), max = cars[0]?.[1].t || 1, best = Math.max(0, ...Object.values(this.snapshot().best));
    const cell = (v, n) => `<div><b>${v}</b><span>${n}</span></div>`;
    const next = Object.entries(PERKS).find(([, n]) => n > L.level), coat = { pearl: "Perlglanz", chrome: "Chrom" };
    return `<header class="acc-head"><span class="face">${esc(this.profile.username[0].toUpperCase())}</span><div><h1>${esc(this.profile.username)}</h1><p>${L.title}</p></div><strong class="acc-lv"><small>Stufe</small>${L.level}</strong></header>
      <div class="acc-bar" style="--p:${L.part}"><i></i></div><p class="acc-next">Noch ${Math.ceil(L.left).toLocaleString("de-DE")} Punkte bis Stufe ${L.level + 1}${next ? `. Ab Stufe ${next[1]} gibt es Lack in ${coat[next[0]]}.` : ""}</p>
      <div class="acc-scroll"><div class="acc-cells">${cell(span(S.t), "Fahrzeit")}${cell(km(S.d), "gefahren")}${cell(span(S.z), "quer unterwegs")}${cell(best.toLocaleString("de-DE"), "bester Drift")}${cell(Math.round(S.top * 3.6) + " km/h", "Höchsttempo")}${cell(S.n.toLocaleString("de-DE"), S.n === 1 ? "Runde" : "Runden")}</div>
      ${cars.length ? `<h2>Autos</h2><ul class="acc-cars">${cars.map(([id, c]) => `<li style="--p:${c.t / max}"><span>${esc(this.names.car(id))}</span><em>${span(c.t)}<small>${km(c.d)}</small></em><i></i></li>`).join("")}</ul><h2>Strecken</h2><ul class="acc-cars">${tracks.map(([id, t]) => `<li style="--p:${t / tracks[0][1]}"><span>${esc(this.names.track(id))}</span><em>${span(t)}</em><i></i></li>`).join("")}</ul>` : `<p class="acc-copy">Fahr eine Runde, dann steht hier, womit du am meisten unterwegs bist.</p>`}</div>
      ${this.sync()}<p class="err" role="alert">${esc(this.error)}</p><div class="acc-foot"><button class="main" data-acc="close">Weiter</button><button class="row solo" data-acc="logout">Abmelden</button></div>`;
  }
  async run(fn) {
    if (this.working) return;
    this.working = true;
    this.error = this.info = "";
    this.lock();
    try {
      await this.init();
      await fn(sdk());
    } catch (e) {
      console.warn("GiG-Konto:", e.status || e.code || "", e.message);
      this.error = ERRORS[e.code] || (e.code ? "Das hat nicht geklappt (" + e.code.replace("auth/", "") + ")." : e.message);
    }
    this.working = false;
    this.draw();
    if (this.error) this.dialog.querySelector(".err")?.classList.add("shake");
  }
  /* Mit Rücklink, solange Firebase diese Adresse kennt; sonst ohne, damit die E-Mail trotzdem ankommt */
  async mail(send) {
    try {
      await send({ url: location.href.split(/[?#]/)[0] });
    } catch (e) {
      if (!/continue-uri/.test(e.code || "")) throw e;
      await send(undefined);
    }
  }
  submit(data) {
    const mode = this.mode, email = String(data.get("email") || "").trim(), password = String(data.get("password") || ""), username = String(data.get("username") || "").trim();
    return this.run(async (f) => {
      if (mode === "register") {
        const free = await this.request("/username?name=" + encodeURIComponent(username), "GET", undefined, null);
        if (!free.available) throw Error("Diesen Namen hat schon jemand. Nimm einen anderen.");
        const { user } = await f.createUserWithEmailAndPassword(this.auth, email, password);
        this.user = user;
        this.mode = "verify";
        await this.request("/register/start", "POST", { username }, user);
        await this.mail((o) => f.sendEmailVerification(user, o));
      } else if (mode === "finish") {
        await this.request("/register", "POST", { username });
        await this.refresh();
      } else {
        this.user = (await f.signInWithEmailAndPassword(this.auth, email, password)).user;
        await this.refresh();
      }
    });
  }
  action(a) {
    if (a === "close") return this.close();
    if (a === "peek") {
      const i = this.dialog.querySelector("[name=password]"), on = i.type === "password";
      i.type = on ? "text" : "password";
      this.dialog.querySelector("[data-acc=peek]").textContent = on ? "Verbergen" : "Zeigen";
      return;
    }
    if (a === "login" || a === "register") {
      this.mode = a;
      this.error = this.info = "";
      return this.draw();
    }
    const email = this.dialog.querySelector("[name=email]")?.value.trim();
    return this.run(async (f) => {
      if (a === "reset") {
        if (!email) throw Error("Trag zuerst oben deine E-Mail ein.");
        await this.mail((o) => f.sendPasswordResetEmail(this.auth, email, o));
        this.info = "Wenn es das Konto gibt, ist eine E-Mail unterwegs.";
      } else if (a === "resend") {
        await this.mail((o) => f.sendEmailVerification(this.user, o));
        this.info = "E-Mail ist nochmal unterwegs. Schau auch im Spam nach.";
      } else if (a === "verified") {
        await f.reload(this.user);
        if (!this.user.emailVerified) throw Error("Noch nicht bestätigt. Klick zuerst auf den Link in der E-Mail.");
        await f.getIdToken(this.user, true);
        await this.refresh();
      } else if (a === "logout") {
        this.keep();
        await this.flush();
        await f.signOut(this.auth);
        this.user = null;
        this.adopt(null, null);
        this.mode = "login";
      }
    });
  }
}
