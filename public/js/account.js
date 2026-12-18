/* Shared GiG identity, with a separate Drift cloud garage. */
const sdk = () => window.GiGFirebase;
const loadSdk = () => new Promise((ok, no) => {
  if (sdk()) return ok();
  const script = document.createElement("script");
  script.src = "/vendor/firebase-auth.js";
  script.onload = ok; script.onerror = () => no(Error("Kontodienst konnte nicht geladen werden."));
  document.head.append(script);
});
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const errors = {
  "auth/invalid-credential": "E-Mail oder Passwort stimmt nicht.",
  "auth/email-already-in-use": "Diese E-Mail hat bereits ein GiG-Konto.",
  "auth/weak-password": "Bitte ein staerkeres Passwort waehlen.",
  "auth/invalid-email": "Bitte eine gueltige E-Mail angeben.",
  "auth/too-many-requests": "Zu viele Versuche. Bitte spaeter erneut versuchen.",
};
export class DriftAccount {
  constructor({ onProfile, snapshot, notify }) {
    this.onProfile = onProfile; this.snapshot = snapshot; this.notify = notify;
    this.mode = "login"; this.profile = null; this.pending = null; this.last = null;
    this.dialog = document.createElement("dialog");
    this.dialog.className = "drift-account";
    this.dialog.setAttribute("aria-label", "GiG-Konto");
    document.body.append(this.dialog);
    this.dialog.addEventListener("click", e => {
      const action = e.target.closest("[data-account]")?.dataset.account;
      if (action) this.action(action);
    });
    this.dialog.addEventListener("submit", e => {
      e.preventDefault(); this.submit(new FormData(e.target));
    });
    // Cloud writes are batched, not made on every slider movement.
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.flush().catch(() => {}); });
  }
  token() { return sdk().getIdToken(this.user); }
  async request(path, method = "GET", body, user = this.user) {
    const headers = {};
    if (user) headers.Authorization = "Bearer " + await sdk().getIdToken(user);
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch("/api/account" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok || data.ok === false) throw Error(data.error || "Kontodienst nicht erreichbar.");
    return data;
  }
  async init() {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const config = await this.request("/config");
      if (!config.enabled) throw Error("Der GiG-Kontodienst ist noch nicht eingerichtet.");
      await loadSdk();
      const f = sdk();
      this.auth = f.getAuth(f.initializeApp(config.firebase));
      this.auth.languageCode = "de";
      await f.setPersistence(this.auth, f.browserLocalPersistence);
      f.onAuthStateChanged(this.auth, user => {
        this.user = user;
        if (this.profile && this.profile.uid !== user?.uid) this.adopt(null, null);
        if (!this.working) this.refresh().catch(e => { this.error = e.message; if (this.dialog.open) this.render(); });
      });
    })().catch(e => { this.initPromise = null; throw e; });
    return this.initPromise;
  }
  async refresh() {
    const user = this.user;
    if (!user || !user.emailVerified) {
      this.adopt(null, null); this.mode = user ? "verify" : "login";
    } else {
      const me = await this.request("/me", "GET", undefined, user);
      if (this.user !== user) return;
      if (!me.profile) { this.mode = "finish"; }
      else {
        let r;
        try { r = await this.request("/drift", "GET", undefined, user); }
        catch (e) {
          if (this.user !== user) return;
          this.adopt({ uid: me.profile.uid, username: me.profile.username }, null);
          this.mode = "profile";
          this.error = "Angemeldet. Cloud-Garage ist noch nicht erreichbar; Aenderungen bleiben lokal vorgemerkt.";
          if (this.dialog.open) this.render();
          return;
        }
        if (this.user !== user) return;
        this.adopt(r.profile, r.drift);
        this.mode = "profile";
      }
    }
    if (this.dialog.open) this.render();
  }
  adopt(profile, data) {
    if (this.profile?.uid === profile?.uid) return;
    this.profile = profile; this.last = data; this.pending = null;
    clearTimeout(this.timer);
    if (profile) {
      try { this.pending = JSON.parse(localStorage.getItem("gig-drift-outbox:" + profile.uid) || "null"); } catch {}
      if (this.pending) {
        const patch = this.pending, saved = data || {};
        data = { car: patch.car || saved.car, looks: { ...saved.looks, ...patch.looks }, best: { ...saved.best } };
        for (const [k,v] of Object.entries(patch.best || {})) data.best[k] = Math.max(v, data.best[k] || 0);
      }
    }
    this.onProfile(profile, data);
    this.last = profile ? this.snapshot() : null;
    if (this.pending) this.timer = setTimeout(() => this.flush().catch(() => {}), 1250);
  }
  remember(patch = this.pending) {
    if (!this.profile) return;
    try { const key = "gig-drift-outbox:" + this.profile.uid; if (patch) localStorage.setItem(key, JSON.stringify(patch)); else localStorage.removeItem(key); } catch {}
  }
  changed() {
    if (!this.profile) return;
    const now = this.snapshot(), prev = this.last;
    if (JSON.stringify(now) === JSON.stringify(prev)) return;
    this.last = now;
    const patch = this.pending || { looks: {}, best: {} };
    if (now.car !== prev?.car) patch.car = now.car;
    for (const [k,v] of Object.entries(now.looks)) if (JSON.stringify(v) !== JSON.stringify(prev?.looks?.[k])) patch.looks[k] = v;
    for (const [k,v] of Object.entries(now.best)) if (v !== prev?.best?.[k]) patch.best[k] = v;
    this.pending = patch;
    this.remember(this.inFlight ? { ...this.inFlight, ...patch, looks: { ...this.inFlight.looks, ...patch.looks }, best: { ...this.inFlight.best, ...patch.best } } : patch);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().catch(() => {}), 1250);
  }
  async flush() {
    clearTimeout(this.timer);
    if (this.sending) { await this.sending; if (this.pending) return this.flush(); return; }
    if (!this.pending || !this.profile || !this.user) return;
    const patch = this.pending, uid = this.profile.uid, user = this.user;
    this.pending = null; this.inFlight = patch;
    this.sending = this.request("/drift", "POST", patch, user);
    try { await this.sending; this.error = ""; if (this.profile?.uid === uid && this.user === user) this.remember(); }
    catch (e) {
      if (this.profile?.uid === uid && this.user === user) {
        const newer = this.pending || {};
        this.pending = { ...patch, ...newer, looks: { ...patch.looks, ...newer.looks }, best: { ...patch.best, ...newer.best } };
        this.remember();
        this.error = "Cloud-Speichern fehlgeschlagen. Bitte erneut versuchen.";
        this.notify(this.error);
      }
      throw e;
    } finally { this.sending = null; this.inFlight = null; if (this.dialog.open) this.render(); }
  }
  async open() {
    this.error = ""; this.dialog.showModal(); this.render();
    try { await this.init(); await this.refresh(); }
    catch (e) { this.error = errors[e.code] || e.message; this.render(); }
  }
  render() {
    const m = this.mode, p = this.profile;
    const field = (name, title, type = "text", auto = "") => '<label class="field"><span>' + title + '</span><input name="' + name + '" type="' + type + '" autocomplete="' + auto + '" required' + (name === "username" ? ' minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}"' : "") + '></label>';
    let body;
    if (m === "profile" && p) body = '<div class="account-name">' + esc(p.username) + '</div><p class="account-copy">Deine Garage und pers&ouml;nlichen Bestleistungen werden mit deinem GiG-Konto gespeichert.</p><button class="main" data-account="close">Zur&uuml;ck zum Men&uuml;</button><button class="row solo" data-account="save">Cloud-Speicherung pr&uuml;fen</button><button class="row solo" data-account="import">Lokale Garage &uuml;bernehmen</button><button class="row solo" data-account="logout">Abmelden</button>';
    else if (m === "verify") body = '<p class="account-copy">Best&auml;tige deine E-Mail, um dein Konto freizuschalten.</p><p class="account-copy">' + esc(this.user?.email) + '</p><button class="main" data-account="verified">E-Mail best&auml;tigt</button><button class="row solo" data-account="resend">E-Mail erneut senden</button><button class="row solo" data-account="logout">Abmelden</button>';
    else {
      const reg = m === "register", finish = m === "finish";
      body = '<p class="account-copy">' + (finish ? 'W&auml;hle deinen GiG-Benutzernamen.' : 'Ein Konto f&uuml;r GiG Games und GiG Drift.') + '</p><form>' + (reg || finish ? field("username","Benutzername","text","nickname") : "") + (!finish ? field("email","E-Mail","email","email") + field("password","Passwort","password",reg ? "new-password" : "current-password") : "") + '<button class="main" type="submit">' + (reg || finish ? 'Konto erstellen' : 'Anmelden') + '</button></form>';
      if (!finish) body += '<div class="account-links"><button data-account="' + (reg ? "login" : "register") + '">' + (reg ? 'Schon registriert? Anmelden' : 'GiG-Konto erstellen') + '</button>' + (!reg ? '<button data-account="reset">Passwort vergessen</button>' : '') + '</div>';
    }
    this.dialog.innerHTML = '<header><div><h1>GiG-Konto</h1><p class="account-kicker">GIG-DRIFT</p></div><button class="icon account-x" data-account="close" aria-label="Schlie&szlig;en">&times;</button></header>' + body + '<p class="err" role="status">' + esc(this.error || "") + '</p>';
    for (const el of this.dialog.querySelectorAll("button,input")) el.disabled = !!this.working && el.dataset.account !== "close";
  }
  async run(fn) {
    if (this.working) return;
    this.working = true; this.error = "";
    for (const el of this.dialog.querySelectorAll("button,input")) el.disabled = true;
    try { await this.init(); await fn(); }
    catch (e) { this.error = errors[e.code] || e.message || "Anmeldung fehlgeschlagen."; }
    finally { this.working = false; if (this.dialog.open) this.render(); }
  }
  submit(data) {
    const mode = this.mode, email = String(data.get("email") || "").trim(), password = String(data.get("password") || ""), username = String(data.get("username") || "").trim();
    return this.run(async () => {
      const f = sdk();
      if (mode === "register") {
        const check = await this.request("/username?name=" + encodeURIComponent(username));
        if (!check.available) throw Error("Dieser Benutzername ist bereits vergeben.");
        const { user } = await f.createUserWithEmailAndPassword(this.auth, email, password);
        this.user = user;
        this.mode = "verify";
        await this.request("/register/start", "POST", { username }, user);
        await f.sendEmailVerification(user, { url: location.origin });
        this.mode = "verify";
      } else if (mode === "finish") {
        await this.request("/register", "POST", { username });
        await this.refresh();
      } else {
        this.user = (await f.signInWithEmailAndPassword(this.auth, email, password)).user;
        await f.reload(this.user); await f.getIdToken(this.user, true); await this.refresh();
      }
    });
  }
  action(action) {
    if (action === "close") return this.dialog.close();
    if (["login","register"].includes(action)) { this.mode = action; this.error = ""; return this.render(); }
    const email = this.dialog.querySelector("[name=email]")?.value.trim();
    return this.run(async () => {
      const f = sdk();
      if (action === "reset") { if (!email) throw Error("Trage zuerst deine E-Mail ein."); await f.sendPasswordResetEmail(this.auth, email, { url: location.origin }); this.error = "Falls das Konto existiert, wurde eine E-Mail gesendet."; }
      if (action === "resend") { await f.sendEmailVerification(this.user, { url: location.origin }); this.error = "E-Mail gesendet."; }
      if (action === "verified") { await f.reload(this.user); await f.getIdToken(this.user, true); await this.refresh(); if (!this.user.emailVerified) throw Error("E-Mail noch nicht bestaetigt."); }
      if (action === "import") { if (!confirm("Die lokale Garage ersetzt deine gespeicherten Fahrzeugkonfigurationen. Fortfahren?")) return; this.importGuest?.(); await this.flush(); this.error = "Lokale Garage uebernommen."; }
      if (action === "save") { await this.flush(); await this.request("/drift"); this.error = "Cloud-Speicherung aktuell."; }
      if (action === "logout") { await this.flush().catch(() => {}); await f.signOut(this.auth); this.user = null; this.adopt(null, null); this.mode = "login"; }
    });
  }
}

