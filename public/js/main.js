/* Eigenständige Web-Version: Laden, Menü, Lobby, Garage, Einstellungen und Ablauf. */
import { Gfx } from "./gfx.js";
import { Garage } from "./garage.js";
import { Race } from "./race.js";
import { Input, ACTIONS, MAPS, setBinds, bind, keyName } from "./input.js";
import { LocalSession, OnlineSession } from "./session.js";
import { Net } from "./net.js";
import { EYES, CAR_IDS, defaultLook } from "./car.js";
import { trackPath } from "./hud.js";
import { audio } from "./engine-audio.js";
import { Music } from "./music.js";
import { Bench } from "./bench.js";
import { BigMap } from "./map.js";
import { TABS, DEFAULT_OPT, readOpt, selectQuality, raceOpt, CREDITS, clock } from "./options.js";
import { MOODS, TIMES } from "./sky.js";
import { tuning, strobeRow, factsOf, tabsOf, picsFor, slider, unit, SHOT, PART_SHOT, PRESETS } from "./tuning.js";
import { icon } from "./icons.js";
import { ART } from "./art.js";
import { NivoAd } from "./nivo.js";
import { DriftAccount, PERKS } from "./account.js";

const G = window.GiGDriftGame, P = window.GiGDriftPhysics, TUNE = window.GiGDriftTune, { LIGHT } = TUNE, $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LEVELS = ["Ruhig", "Zügig", "Wild"], FLOW = ["Aus", "Wenig", "Normal", "Viel"];
/* In der Stadt fahren keine Bots, sondern normaler Verkehr */
const company = (d, bots) => (P.TRACKS[d.track].lot?.city ? "Verkehr " + FLOW[d.traffic ?? 2].toLowerCase() : bots ? bots + (bots > 1 ? " Bots" : " Bot") : "Ohne Bots");
const DEVICES = { solo: "Tastatur", p1: "Tastatur links", p2: "Tastatur rechts", pad0: "Gamepad 1", pad1: "Gamepad 2", pad2: "Gamepad 3", pad3: "Gamepad 4" };

/* ---------- Ladebild ---------- */
const load = {
  el: $("#load"),
  set(p, text) {
    this.p = p <= 0 ? 0 : Math.max(this.p || 0, Math.min(1, p));
    this.el.style.setProperty("--p", this.p);
    $("output", this.el).textContent = Math.round(this.p * 100) + " %";
    if (text) $("p", this.el).textContent = text;
  },
  /* Deckt weich zu; das Versprechen ist erfüllt, wenn nichts mehr vom alten Bild zu sehen ist */
  open(text) {
    this.n = (this.n || 0) + 1;
    this.p = 0;
    this.set(0, text);
    const was = this.el.classList.contains("on");
    this.el.classList.add("on");
    return new Promise((ok) => setTimeout(ok, was ? 0 : 340));
  },
  // Den vollen Balken kurz stehen lassen, sonst springt er weg
  async close() {
    const n = this.n;
    this.set(1);
    await new Promise((ok) => setTimeout(ok, 460));
    if (n !== this.n) return; // inzwischen lädt schon das Nächste
    this.el.classList.remove("on");
  },
};
load.set(0.2, "Garage wird geöffnet");

/* ---------- gespeicherte Auswahl ---------- */
const KEY = "gig-drift-2";
const save = { name: "", car: "s15", looks: {}, drift: { track: "city", bots: 3, level: 1, traffic: 2, collisions: true, damage: true }, best: {}, players: 2, here: 1, devices: ["p1", "p2", "pad0", "pad1"], guests: ["sx180", "rx7", "r34"], opt: {}, binds: {} };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || "{}");
  for (const k of Object.keys(save)) if (s[k] && typeof s[k] === typeof save[k]) save[k] = Array.isArray(save[k]) || typeof save[k] !== "object" ? s[k] : { ...save[k], ...s[k] };
  // Ältere Version speicherte diese vier einzeln
  for (const k of ["quality", "volume", "music", "camera"]) if (s[k] !== undefined && save.opt[k] === undefined) save.opt[k] = s[k];
} catch { /* kaputter Speicher: Standard */ }
if (!CAR_IDS.includes(save.car)) save.car = "s15";
if (!P.TRACKS[save.drift.track]) save.drift.track = "city";
save.here = P.clamp(Math.round(save.here), 1, 4);
save.guests = save.guests.map((c) => (CAR_IDS.includes(c) ? c : "sx180"));
const opt = (save.opt = readOpt(save.opt));
setBinds(save.binds);
// Jedes Auto behält sein eigenes Aussehen
const HEX = /^#[0-9a-f]{6}$/i;
/* draft = Umbau in der Werkstatt, der noch nicht gespeichert ist: { car, look } */
let draft = null;
const lookOf = (car, kept) => {
  const d = defaultLook(car), s = (!kept && draft?.car === car ? draft.look : save.looks[car]) || {};
  const l = TUNE.clean(s, car);
  if (account && !account.may(l.coat)) l.coat = "";
  return { ...d, ...l, car, paint: HEX.test(s.paint) ? s.paint : d.paint, rim: HEX.test(s.rim) ? s.rim : d.rim };
};
let account;
let guest = { name: save.name, car: save.car, looks: structuredClone(save.looks), best: structuredClone(save.best) };
const snapshot = () => ({ car: save.car, looks: Object.fromEntries(CAR_IDS.map((id) => { const { car, ...look } = lookOf(id, true); return [id, { ...look, coat: save.looks[id]?.coat || "" }]; })), best: structuredClone(save.best) });
const store = () => {
  if (account?.profile) account.changed();
  else guest = { name: save.name, ...snapshot() };
  try {
    localStorage.setItem(KEY, JSON.stringify(account?.profile ? { ...save, ...guest } : save));
  } catch { /* privater Modus */ }
};

/* ---------- Aufbau ---------- */
const ui = $("#ui"), hud = $("#hud"), gfx = new Gfx($("#game"), opt.quality), input = new Input(), net = new Net(), bench = new Bench();
const applyGfx = () => {
  Object.assign(gfx.opt, { res: opt.res, bloom: opt.bloom, shadows: opt.shadows });
  gfx.setQuality(opt.quality);
};
applyGfx();
let music = null, garage = null, race = null, screen = "", mode = "solo", last = performance.now(), lastStart = null;
const part = { teile: "", licht: "glow" }; // aufgeklappter Abschnitt je Reiter
/* Wo gerade geschraubt wird: in der Werkstatt am fahrenden Auto, sonst in der Garage */
const stage = () => race?.shop || garage, tuned = () => screen === "shop" || (screen === "garage" && !race);
let who = 0, tab = "auto", setTab = "grafik", bindSet = "solo", waiting = null, from = "";
// Wessen Auto gerade in der Garage steht: 0 = eigenes, sonst Gast im Splitscreen
const carNow = () => (who ? save.guests[who - 1] : save.car);
const toast = (t) => {
  const e = $("#toast");
  e.textContent = t;
  e.classList.add("on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => e.classList.remove("on"), 3200);
};
/* Konto oben rechts in der Ecke: Name und Stufe, sonst der Weg zur Anmeldung */
const corner = () => {
  const b = $("#me"), p = account?.profile;
  b.hidden = !!race || !["home", "solo", "local", "online", "lobby", "pick"].includes(screen);
  b.className = p ? "in" : "";
  b.innerHTML = p ? `<span class="face">${esc(p.username[0].toUpperCase())}<i class="${account.state}"></i></span><span><b>${esc(p.username)}</b><small>Stufe ${account.level.level}</small></span>` : `${icon("user")}<span><b>Anmelden</b></span>`;
  b.setAttribute("aria-label", p ? "Konto von " + p.username : "Anmelden oder Konto erstellen");
};
account = new DriftAccount({
  snapshot, notify: toast, onstatus: () => corner(),
  names: { car: (id) => P.CARS[id]?.name || id, track: (id) => P.TRACKS[id]?.name || id },
  /* first = dieses Konto war noch nie in GIG-DRIFT: die Garage von vor der Anmeldung zieht mit um */
  onProfile(profile, data, first) {
    if (first) {
      Object.assign(save, structuredClone(guest), { name: profile.username });
      // Was beim ersten Mal nicht mehr hochgeladen werden konnte, ist neuer als die Gastgarage
      if (CAR_IDS.includes(data?.car)) save.car = data.car;
      Object.assign(save.looks, structuredClone(data?.looks || {}));
      for (const [k, v] of Object.entries(data?.best || {})) save.best[k] = Math.max(v, save.best[k] || 0);
    }
    else if (profile) {
      save.name = profile.username;
      save.car = CAR_IDS.includes(data?.car) ? data.car : save.car;
      save.looks = structuredClone(data?.looks || save.looks);
      save.best = { ...(data?.best || save.best) };
    } else Object.assign(save, structuredClone(guest));
    corner();
    if (race || !garage) return;
    garage.setLook(lookOf(carNow())).catch(() => {});
    if (["home", "online"].includes(screen)) show(screen);
  },
});
const applySound = () => {
  audio.setMasterVolume(opt.volume);
  audio.setMix({ engine: opt.engine, effects: opt.effects, tyres: opt.tyres, ui: opt.clicks });
};
const wake = () => {
  audio.init();
  if (!audio.ctx) return;
  applySound();
  // Eigener Weg an Motorfilter und Gesamtlautstärke vorbei
  music ??= new Music(audio.ctx);
  tune();
};
// Musik läuft in Menü, Lobby und Garage. Beim Fahren nur auf Wunsch, bei laufendem Motor leiser
const tune = () => {
  if (!music) return;
  const v = (race ? opt.drive : opt.music) * (bench.on ? 0.2 : 1) * opt.volume;
  music.volume.gain.setTargetAtTime(v * 0.75, audio.ctx.currentTime, 0.12);
  document.hidden || !v ? music.stop() : music.start();
};
const applyInput = () => Object.assign(input.opt, { steer: opt.steer, dead: opt.dead, vib: opt.vib });
applyInput();
// Lange Fahrten zwischendurch sichern
setInterval(() => race && account.keep(), 60000);
addEventListener("pointerdown", wake);
addEventListener("keydown", wake);
function newGarage() {
  garage?.dispose();
  garage = new Garage(gfx, lookOf(carNow()));
  garage.oncar = () => {
    tools();
    thumbs();
  };
  garage.onload = (p) => {
    const r = $("#ring");
    r.classList.toggle("on", booted && p < 1 && !!garage?.loading);
    r.style.setProperty("--p", p);
    if (!booted) load.set(0.25 + p * 0.5);
  };
  garage.sens = opt.garage;
}
let booted = false, garageDirty = false;
const presetName = () => gfx.potato ? "Potato" : ["Niedrig", "Mittel", "Hoch"][gfx.q];
const graphicsLabel = () => opt.quality === "auto" ? "Auto · " + presetName() : presetName();
function renderInfo() {
  const size = gfx.canvas.width + " × " + gfx.canvas.height + " px";
  return size + (gfx.auto ? " · Auto (" + presetName() + ")" : " · " + presetName());
}

/* ---------- Bausteine ---------- */
const ICON = { back: icon("back"), next: icon("next"), copy: icon("copy") };
const head = (t, jp) => `<header><button class="icon" data-act="back" aria-label="Zurück">${ICON.back}</button><h1>${t}</h1><span class="jp" lang="ja" aria-hidden="true">${jp}</span></header>`;
const stepper = (label, key, text) => `<div class="row"><span>${label}</span><div class="step"><button type="button" data-act="step" data-k="${key}" data-d="-1" aria-label="${label} weniger">−</button><output>${text}</output><button type="button" data-act="step" data-k="${key}" data-d="1" aria-label="${label} mehr">+</button></div></div>`;
/* Wer sitzt mit an diesem PC: im Splitscreen und online */
const seats = (n) => {
  const pads = input.pads().length;
  return Array.from({ length: n }, (_, i) => `<button type="button" class="row" data-act="device" data-i="${i}"><span>Spieler ${i + 1}</span><em>${DEVICES[save.devices[i]]}${save.devices[i].startsWith("pad") && +save.devices[i][3] >= pads ? " · nicht verbunden" : ""}</em></button>`).join("");
};
const locked = (v) => (account.may(v) ? "" : account.profile ? "ab Stufe " + PERKS[v] : "mit Konto");
const here = () => `<div class="rows">${stepper("Spieler an diesem PC", "here", save.here)}${save.here > 1 ? seats(save.here) : ""}</div>`;
const mates = () => save.guests.slice(0, save.here - 1).map((car) => ({ look: lookOf(car) }));
const toggle = (label, act, on, k = "") => `<button class="row tog" role="switch" aria-checked="${on}" data-act="${act}" data-k="${k}"><span>${label}</span><i></i></button>`;
const tabs = (list, now, act) => `<div class="tabs" role="tablist">${list.map(([v, n]) => `<button role="tab" aria-selected="${v === now}" data-act="${act}" data-v="${v}">${n}</button>`).join("")}</div>`;
/* Seitenleiste mit Symbolen: bleibt stehen, egal wie lang der Inhalt daneben ist */
const rail = (list, now, act) => `<div class="rail" role="tablist" aria-orientation="vertical">${list.map(([v, n]) => `<button role="tab" aria-selected="${v === now}" data-act="${act}" data-v="${v}">${icon(v)}<span>${n}</span></button>`).join("")}</div>`;
const cap = (a, map) => `<kbd${["hand", "nitro"].includes(a) && map === "solo" ? ' class="wide"' : ""}>${MAPS[map][a][0] ? esc(keyName(MAPS[map][a][0])) : "–"}</kbd>`;
/* Tastenübersicht: Fahrtasten wie auf der Tastatur angeordnet, der Rest daneben */
const keyCard = (map = "solo", title = "Steuerung") => `<div class="keycard"><h2>${title}</h2><div class="drive"><div class="cross">${cap("gas", map)}${cap("left", map)}${cap("brake", map)}${cap("right", map)}</div><dl>
  <div><dt>${cap("hand", map)}</dt><dd>Handbremse</dd></div><div><dt>${cap("nitro", map)}</dt><dd>Nitro</dd></div><div><dt>${cap("gas", map)}${cap("brake", map)}</dt><dd>Burnout</dd></div></dl></div>
  <dl class="more">${[["cam", "Ansicht"], ["center", "Kamera mittig"], ["reset", "Zurücksetzen"], ["repair", "Reparieren"], ["photo", "Fotomodus"], ["light", "Licht"], ["strobe", "Blitzer"], ["neon", "Unterboden"], ["horn", "Hupe"], ["hazard", "Warnblinker"]].map(([a, n]) => `<div><dt>${cap(a, map)}</dt><dd>${n}</dd></div>`).join("")}</dl></div>`;
function driveSettings(d, maxBots) {
  return `<div class="tracks" role="radiogroup" aria-label="Strecke">${Object.values(P.TRACKS).map((t) => `
      <button class="track ${t.mood}" role="radio" aria-checked="${t.id === d.track}" data-act="track" data-v="${t.id}">
        <svg viewBox="0 0 150 92" aria-hidden="true"${t.lot?.city ? ' class="net"' : ""}><path d="${trackPath(G.trackOf(t.id), 150, 92)}"/></svg>
        <b>${t.name}</b><small>${t.size || (G.trackOf(t.id).length / 1000).toFixed(1).replace(".", ",") + " km"}</small><span lang="ja" aria-hidden="true">${t.kanji}</span></button>`).join("")}</div>
    <div class="rows">${P.TRACKS[d.track].lot?.city ? stepper("Verkehr", "traffic", FLOW[d.traffic ?? 2]) : stepper("Bots", "bots", Math.min(d.bots, maxBots)) + (d.bots && maxBots ? stepper("Bots fahren", "level", LEVELS[d.level]) : "")}${toggle("Schadensmodell", "damage", d.damage !== false)}</div>`;
}
/* Eine Zeile der Einstellungen; was erst ab der nächsten Runde gilt, fehlt während der Fahrt */
function optRow([k, label, type, ...a]) {
  if (race && a.at(-1) === "menu") return "";
  if (k === "quality") return `<div class="pickrow presets">
    <strong>${label}</strong>
    <div class="chips" role="radiogroup" aria-label="Grafik-Preset">${a[0].map(([v,n])=>`<button role="radio" aria-checked="${opt.quality===v}" data-act="optpick" data-k="quality" data-v="${v}">${n}</button>`).join("")}</div>
    <output id="render-info">${renderInfo()}</output>
    <small>${gfx.auto ? "Auto passt die Auflösung an die Bildrate an." : "Die Auflösung bleibt auf dem eingestellten Wert."}</small>
    </div>`;
  if (type === "time") return `<div class="pickrow"><span>Uhrzeit</span><div class="chips" role="radiogroup" aria-label="Uhrzeit">${TIMES.map(([v, n]) => `<button role="radio" aria-checked="${opt.time === v}" data-act="optpick" data-k="time" data-v="${v}">${n}</button>`).join("")}</div></div>
    ${slider("opt:time", "Genau einstellen", 0, 24, 0.25, opt.time < 0 ? (race?.world.mood.hour ?? MOODS[P.TRACKS[cfg().track].mood].hour) : opt.time, clock(opt.time))}
    <p class="keys">Straßenlaternen, Schilder und Fenster gehen abends von selbst an. Die Uhrzeit gilt für dein Bild, nicht für Mitspieler.</p>`;
  if (type === "toggle") return toggle(label, "opt", opt[k], k);
  if (type === "range") return slider("opt:" + k, label, a[0], a[1], a[2], opt[k], a[3](opt[k]));
  return `<div class="pickrow"><span>${label}</span><div class="chips" role="radiogroup" aria-label="${label}">${a[0].map(([v, n]) => `<button role="radio" aria-checked="${opt[k] === v}" data-act="optpick" data-k="${k}" data-v="${v}">${n}</button>`).join("")}</div></div>`;
}
const bindRows = () => `<h2>Tasten</h2>${tabs([["solo", "Allein und online"], ["p1", "Splitscreen links"], ["p2", "Splitscreen rechts"]], bindSet, "bindset")}
  <div class="rows">${ACTIONS.map(([a, n]) => `<button class="row bind" data-act="bind" data-v="${a}"${waiting === a ? ' data-wait=""' : ""}><span>${n}</span>${waiting === a ? "<em>Taste drücken</em>" : `<em>${MAPS[bindSet][a].map((c) => `<kbd>${esc(keyName(c))}</kbd>`).join(" ") || "Nicht belegt"}</em>`}</button>`).join("")}</div>
  <button class="row solo" data-act="unbind"><span>Tasten auf Standard setzen</span></button>
  <p class="keys">Gamepad: <kbd>RT</kbd> Gas, <kbd>LT</kbd> Bremse, <kbd>A</kbd> Handbremse, <kbd>X</kbd> Nitro, <kbd>B</kbd> Kamera, <kbd>Y</kbd> zurücksetzen, <kbd>Y</kbd> halten repariert, rechter Stick umsehen, Steuerkreuz oben Blitzer, unten Licht</p>`;
const gameRows = () => `<div class="rows">${race || net.room ? "" : toggle("Autos berühren sich", "collide", save.drift.collisions)}${net.room || race?.session.online ? "" : toggle("Schadensmodell", "damage", save.drift.damage !== false)}<button class="row" data-act="resetopt"><span>Alle Einstellungen zurücksetzen</span></button></div>
  <h2>Autos und Felgen</h2><div class="credits">${CREDITS.map(([t, by, url]) => `<p><a href="https://sketchfab.com/3d-models/${url}" target="_blank" rel="noopener">${esc(t)}</a> von ${esc(by)}</p>`).join("")}<p>Lizenz <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>, für das Spiel verändert. Namen und Marken gehören ihren Inhabern.</p></div>
  <h2>Klang</h2><div class="credits"><p>Reifen nach Aufnahmen von audible-edge (<a href="https://freesound.org/people/audible-edge/" target="_blank" rel="noopener">Freesound</a>, CC0)</p><p>Auspuffraum aus engine-sim, © 2022 AngeTheGreat (Ange Yaghi), <a href="audio/CREDITS.md" target="_blank" rel="noopener">MIT-Lizenz</a></p></div>`;

const SCREENS = {
  home: () => `<div class="logo"><h1>GIG-DRIFT</h1><p lang="ja" aria-hidden="true">夜走り</p></div>
    <nav class="gates">${[["solo", "Einzelspieler", "Frei driften, allein oder im Verkehr", "big"], ["local", "Splitscreen", "Zu zweit bis viert", ""], ["online", "Online", "Lobby mit Freunden", ""], ["garage", "Garage", "Autos ansehen und umbauen", "big low"]]
      .map(([a, t, s, c]) => `<button class="gate ${c}" data-act="go" data-v="${a}">${ART[a]}<span><b>${t}</b><small>${s}</small></span></button>`).join("")}</nav>
    <div class="pair"><button class="row solo" data-act="go" data-v="settings">${icon("gear")}<span>Einstellungen</span></button><button class="row solo" data-act="graphics">${icon("grafik")}<span>Grafik</span><em>${graphicsLabel()}</em></button></div>
    <div class="sites"><a href="https://gig-games.onrender.com/" target="_blank" rel="noopener">${icon("dice")}<span><b>GiG Games</b><small>Partyspiele mit Freunden</small></span>${icon("away")}</a><a href="https://gig-games.onrender.com/race/" target="_blank" rel="noopener">${icon("flag")}<span><b>GiG Race (Beta)</b><small>Rennen gegen Freunde</small></span>${icon("away")}</a></div>`,
  solo: () => head("Einzelspieler", "単走") + `<div class="scroll">${driveSettings(save.drift, 7)}</div><button class="main" data-act="go" data-v="pick">Weiter</button>`,
  local: () =>
    head("Lokaler Mehrspieler", "仲間") + `<div class="scroll"><div class="rows">${stepper("Spieler", "players", save.players)}${seats(save.players)}</div>
      ${driveSettings(save.drift, 8 - save.players)}</div><button class="main" data-act="go" data-v="pick">Weiter</button>`,
  /* Letzter Blick aufs Auto vor der Runde */
  pick: () => {
    const n = mode === "local" ? save.players : 1, d = save.drift, bots = Math.min(d.bots, 8 - n), l = lookOf(carNow());
    return head("Dein Auto", "出走") + `<div class="scroll">${n > 1 ? tabs(Array.from({ length: n }, (_, i) => [String(i), "Spieler " + (i + 1)]), String(who), "who") : ""}
      <div class="bigname"><h2>${P.CARS[l.car].sub}</h2><b>${P.CARS[l.car].name}</b><p>${factsOf(l.car)}</p></div>
      <div class="rows"><button class="row" data-act="go" data-v="garage"><span>In der Garage anpassen</span>${ICON.next}</button>
      <button class="row" data-act="go" data-v="${mode}"><span>${P.TRACKS[d.track].name}</span><em>${company(d, bots)}</em></button>
      <button class="row" data-act="time"><span>Uhrzeit</span><em>${clock(opt.time)}</em></button></div>${strobeRow(l)}${n > 1 ? keyCard("p1", "Tastatur links") + keyCard("p2", "Tastatur rechts") : keyCard()}</div>
      <button class="main" data-act="play">Losfahren</button>
`;
  },
  online: () => head("Online", "通信") + `<form data-form="join">${account.profile ? `<p class="asname"><span class="face">${esc(save.name[0].toUpperCase())}</span><span>Du fährst als <b>${esc(save.name)}</b></span></p>` : `<label class="field"><span>Dein Name</span><input name="name" maxlength="14" autocomplete="nickname" value="${esc(save.name)}" placeholder="Fahrer"></label>`}
      ${here()}
      <button class="main" type="button" data-act="create">Lobby erstellen</button>
      <label class="field"><span>Oder Code eingeben</span><input name="code" class="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC123"></label><p class="err" role="alert"></p><button type="submit" hidden></button></form>`,
  lobby: () => {
    const r = net.room, host = r.hostId === net.id, d = r.settings, T = P.TRACKS[d.track];
    return head("Lobby", "集会") + `<div class="scroll"><button class="row codebox" data-act="copy"><b>${r.code}</b><em>Link kopieren</em>${ICON.copy}</button>
      <ul class="crew">${r.players.map((p) => `<li><i style="background:${p.look.paint}"></i><span>${esc(p.name)}${p.gig ? '<b class="gigmark" title="Mit GiG-Konto">GiG</b>' : ""}</span><em>${P.CARS[p.look.car].name}${p.id === r.hostId ? " · Host" : ""}</em></li>`).join("")}</ul>
      ${here()}${save.here > 1 ? tabs(Array.from({ length: save.here }, (_, i) => [String(i), "Auto " + (i + 1)]), String(who), "who") : ""}
      ${host ? driveSettings(d, 8 - r.players.length) : `<div class="rows"><div class="row"><span>Strecke</span><em>${T.name}</em></div><div class="row"><span>${T.lot?.city ? "Verkehr" : "Bots"}</span><em>${T.lot?.city ? FLOW[d.traffic ?? 2] : d.bots ? d.bots + " · " + LEVELS[d.level] : "Keine"}</em></div></div>`}
      <button class="row solo" data-act="go" data-v="garage"><span>In der Garage anpassen</span>${ICON.next}</button>${strobeRow(lookOf(carNow()))}${save.here > 1 ? keyCard("p1", "Tastatur links") + keyCard("p2", "Tastatur rechts") : ""}</div>
      ${host ? `<button class="main" data-act="begin">Losfahren</button>` : `<p class="keys wait">Der Host startet gleich. Wer später kommt, steigt einfach ein.</p>`}`;
  },
  garage: () => {
    const l = lookOf(carNow()), list = tabsOf(l.car), W = garage.car?.model.id === l.car ? garage.car.model.info.wheels : null, deg = (w) => (w ? Math.round(((w.camber * 180) / Math.PI) * 2) / 2 : 0);
    if (!list.some((t) => t[0] === tab)) tab = "auto";
    return head("Garage", "車庫") + `<div class="split">${rail(list, tab, "tab")}<div class="scroll">${tuning(l, tab, [deg(W?.f), deg(W?.r)], part[tab], locked, lookOf)}</div></div>`;
  },
  /* Kita Works: dieselben Reiter wie in der Garage, nur das Auto wechselt man hier nicht */
  shop: () => {
    const l = lookOf(carNow()), list = tabsOf(l.car).filter((t) => t[0] !== "auto"), W = race.shop.car.model.info.wheels, deg = (w) => (w ? Math.round(((w.camber * 180) / Math.PI) * 2) / 2 : 0);
    if (!list.some((t) => t[0] === tab)) tab = "lack";
    return `<header class="at"><h1>Kita Works</h1><span class="jp" lang="ja" aria-hidden="true">工房</span></header><div class="split">${rail(list, tab, "tab")}<div class="scroll">${tuning(l, tab, [deg(W?.f), deg(W?.r)], part[tab], locked, lookOf)}</div></div>
      <div class="deal"><button class="main" data-act="keep">Speichern</button><button class="row solo" data-act="drop">Abbrechen</button></div>`;
  },
  settings: () => head("Einstellungen", "設定") + `<div class="split">${rail(Object.entries(TABS).map(([k, [n]]) => [k, n]), setTab, "settab")}<div class="scroll"><div class="rows">${TABS[setTab][1].map(optRow).join("")}</div>${setTab === "steuerung" ? bindRows() : setTab === "spiel" ? gameRows() : ""}</div></div>`,
  pause: () => {
    const on = race?.session.online, host = on && net.room?.hostId === net.id;
    const b = (a, i, t, v = "") => `<button data-act="${a}" data-v="${v}">${icon(i)}<span>${t}</span></button>`, me = race?.session.humans.length === 1 && race.session.info(race.session.humans[0]);
    return `<div class="stop"><h1>${on ? "Menü" : "Pause"}</h1><p>${race?.session.track.def.name || ""}${me ? ` · ${Math.round(me.score || 0).toLocaleString("de-DE")} Punkte` : ""}</p></div>
      <nav><button class="main" data-act="resume">${icon("play")}<span>Weiterfahren</span></button>${on ? (host ? b("end", "users", "Alle zurück in die Lobby") : "") : b("again", "again", "Neu starten")}${b("photo", "photo", "Fotomodus")}${b("time", "clock", "Uhrzeit · " + clock(opt.time))}${b("graphics", "grafik", "Grafik · " + graphicsLabel())}${b("go", "gear", "Einstellungen", "settings")}${b("quit", "out", on ? "Lobby verlassen" : "Zum Menü")}</nav>
      <aside>${race?.session.humans.length > 1 ? keyCard("p1", "Tastatur links") + keyCard("p2", "Tastatur rechts") : keyCard()}</aside>`;
  },
};

/* Neu zeichnen ohne Animation, wenn der Bildschirm derselbe bleibt; Fokus und Scrollstand bleiben */
let sub = "";
function show(name) {
  const page = ["garage", "shop"].includes(name) ? tab : name === "settings" ? setTab : "", same = name === screen, p = $("#panel"), fresh = !same || page !== sub, old = !fresh ? $(".scroll", p)?.scrollTop || 0 : 0;
  const f = same && p.contains(document.activeElement) ? [...p.querySelectorAll("button,input,select")].indexOf(document.activeElement) : -1;
  if (name !== screen) waiting = null;
  const was = screen;
  screen = name;
  ui.className = !name ? "" : race ? "over" : "menu";
  document.body.classList.toggle("held", !!race && !!name && name !== "shop");
  ui.dataset.screen = name;
  document.body.classList.toggle("preview-graphics", name === "settings" && ["grafik", "zeit"].includes(setTab));
  p.innerHTML = name ? SCREENS[name]() : "";
  if (same) {
    if ($(".scroll", p)) {
      $(".scroll", p).scrollTop = old;
      if (page !== sub) $(".scroll", p).classList.add("swap");
    }
    if (f >= 0) p.querySelectorAll("button,input,select")[f]?.focus({ preventScroll: true });
  } else {
    p.classList.remove("in");
    void p.offsetWidth;
    p.classList.add("in");
    if (name === "pause") $(".main", p)?.focus({ preventScroll: true });
  }
  sub = page;
  corner();
  $("#nivo").hidden = !!race || name !== "home";
  if (race) {
    if (name === "shop") {
      if (fresh) aimTab();
      blitz();
      thumbs();
    }
    return void tools();
  }
  if (was === "garage" && name !== "garage") garage.close();
  // Außerhalb von Garage und Autowahl steht immer das eigene Auto da
  if (who && !["garage", "pick", "lobby"].includes(name)) who = 0;
  if (garage.look.car !== carNow()) showCar();
  if (bench.on && !["garage", "pick"].includes(name)) bench.stop(), tune();
  garage.shot = ["garage", "home", "pick"].includes(name) ? name : name === "lobby" ? "pick" : "race";
  // Nur beim Öffnen und beim Reiterwechsel, sonst spränge die Kamera nach jeder Auswahl vom Teil weg
  if (name === "garage" && fresh) aimTab();
  garage.li = (name === "garage" && tab === "licht") || ["pick", "lobby"].includes(name) ? (garage.li & ~LIGHT.strobe) | (lookOf(carNow()).strobe ? LIGHT.strobe : 0) : garage.li & ~LIGHT.strobe;
  tools();
  thumbs();
}
const aimTab = () => (stage().aim(PART_SHOT[part[tab]] || (tab === "teile" && part.teile) || SHOT[tab] || ""), stage().sit(tab === "innen" && !!EYES[carNow()]));
const blitz = () => (stage().li = tab === "licht" && lookOf(carNow()).strobe ? stage().li | LIGHT.strobe : stage().li & ~LIGHT.strobe);
const showCar = () => {
  if (bench.on) bench.stop(), tune();
  return garage.setLook(lookOf(carNow())).catch(() => toast(`${P.CARS[carNow()].name} konnte nicht geladen werden. Zum erneuten Versuch noch mal antippen.`));
};
/* Bilder der Teile in die Kacheln setzen, sobald sie gezeichnet sind */
function thumbs() {
  if (!tuned()) return;
  const set = (key, url) => {
    for (const e of document.querySelectorAll("#panel [data-pic]")) if (e.dataset.pic === key) (e.style.backgroundImage = `url(${url})`), e.classList.add("on");
  };
  garage.thumbs(picsFor(lookOf(carNow()), tab, part[tab], lookOf), set);
}

/* Knöpfe unter dem Auto: wechseln, öffnen, einsteigen, Licht, Motor */
const FLAPS = [["Türen", ["door_l", "door_r"], "door"], ["Haube", ["hood"], "hood"], ["Heck", ["trunk"], "trunk"]];
function tools() {
  const t = $("#tools"), b = (text, act, on, pic, i = "") => `<button data-act="${act}" data-i="${i}" aria-pressed="${!!on}">${icon(pic)}<span>${text}</span></button>`;
  const swap = ["pick", "lobby"].includes(screen), car = carNow();
  t.hidden = !tuned() && (!!race || !swap);
  t.className = swap ? "swapcar" : "";
  const motor = race ? "" : b("Motor", "motor", bench.on, "power") + (bench.on ? `<button class="gas" data-gas>Gas</button>` : "");
  t.innerHTML = t.hidden ? "" : swap
    ? `<button class="arrow" data-act="next" data-d="-1" aria-label="Vorheriges Auto">${ICON.back}</button><strong>${P.CARS[car].name}</strong><button class="arrow" data-act="next" data-d="1" aria-label="Nächstes Auto">${ICON.next}</button>${screen === "pick" ? motor : ""}`
    : FLAPS.map(([n, f, p], i) => (stage().has(f[0]) ? b(n, "flap", stage().opened[f[0]], p, i) : "")).join("") + "<hr>" + b("Licht", "light", stage().lights, "licht") + b("Blinker", "blink", stage().li & LIGHT.left, "blink") + (motor && "<hr>" + motor);
  // Einsteigen ist eine eigene Ansicht, kein Schalter am Auto: der Knopf steht für sich
  const s = $("#sit"), seat = tuned() && EYES[car];
  s.hidden = !seat;
  s.innerHTML = seat ? `${icon(stage().inside ? "out" : "wheel")}<span>${stage().inside ? "Aussteigen" : "Einsteigen"}</span>` : "";
  s.classList.toggle("in", stage().inside);
}

/* ---------- Ablauf ---------- */
const frames = (n) => new Promise((ok) => {
  const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok());
  f();
});
let going = false; // zwischen Klick und fertiger Session
async function run(make, devices) {
  if (going) return;
  going = true;
  await toMenu.busy;
  audio.fade(0, 0.3);
  await load.open("Strecke wird aufgebaut");
  endRace();
  bench.stop();
  show("");
  garage.show(false);
  audio.resume();
  await frames(2);
  going = false;
  const session = make();
  if (!session) return toMenu(net.room ? "lobby" : "online");
  const r = (race = new Race({
    gfx, root: hud, session, input, devices, camera: opt.camera, opt: raceOpt(opt),
    oncamera: (m) => ((opt.camera = m), store()),
    onload: (p) => race === r && load.set(p),
    onhold: () => race === r && audio.suspend(),
    onmap: () => openMap(!bigmap),
    onshop: workshop,
    onstat: (dt, s, car, score) => account.stats.tick(dt, s, car, session.track.id, score),
    best: save.best[session.track.id] || 0,
    onbest: (v) => ((save.best[session.track.id] = v), store()),
    help: Object.keys(save.best).length ? "" : "Einlenken, Handbremse antippen, dann gegenlenken",
  }));
  load.set(0.06, session.track.def.name);
  tools();
  tune();
  input.active = true;
  document.activeElement?.blur?.();
  document.body.classList.toggle("touching", matchMedia("(pointer: coarse)").matches && session.humans.length === 1);
  try {
    await r.load();
  } catch (e) {
    console.error(e);
    if (race !== r) return;
    toMenu(session.online ? "online" : "home");
    return toast("Die Strecke konnte nicht geladen werden.");
  }
  if (race !== r) return;
  account.stats.round();
  audio.fade(1, 0.8);
  load.close();
}
/* Werkstatt betreten: n = welcher Fahrer an diesem PC */
function workshop(n) {
  who = n;
  const car = carNow();
  draft = { car, look: structuredClone(save.looks[car] || {}) };
  if (tab === "auto") tab = "lack";
  input.active = false;
  input.keys.clear();
  audio.playUi("click");
  // Das Menüauto im Hintergrund liefert die Vorschaubilder der Teile
  garage.setLook(lookOf(car)).then(thumbs, () => {});
  show("shop");
}
/* Werkstatt verlassen: übernehmen oder alles zurück */
function pickup(kept) {
  const { car, look: l } = draft, shop = race?.shop;
  draft = null;
  if (kept) {
    save.looks[car] = l;
    store();
    tell();
  }
  if (!shop) return;
  // Fährt jemand an diesem PC dasselbe Modell, teilt man sich die Garage und damit das Aussehen
  for (const id of race.session.humans) if (race.cars.get(id)?.look.car === car) race.dress(id, lookOf(car));
  race.leaveShop();
  if (bench.on) bench.stop(), tune();
  who = 0;
  show("");
  input.keys.clear();
  input.active = true;
  document.activeElement?.blur?.();
}
function endRace() {
  openMap(false);
  // Endet die Runde mitten im Umbau, gilt das wie Abbrechen: gespeichert wird nur mit dem Knopf
  if (draft) {
    if (draft.changed) toast("Der Umbau wurde nicht gespeichert.");
    draft = null;
    who = 0;
  }
  if (race) account.keep();
  race?.dispose();
  race = null;
  if (garageDirty) { newGarage(); garageDirty = false; }
  input.active = false;
  document.body.classList.remove("touching", "held");
}
/* Zurück ins Menü: erst zudecken, dahinter aufräumen und die Garage anlaufen lassen, dann aufdecken */
async function toMenu(name) {
  if (toMenu.busy) return;
  let done;
  toMenu.busy = new Promise((ok) => (done = ok));
  audio.fade(0, 0.35);
  await load.open("Zurück in die Garage");
  endRace();
  garage.show(true);
  show(name);
  load.set(0.45);
  await frames(6);
  load.set(0.8, "Licht an");
  await new Promise((ok) => setTimeout(ok, 420));
  await garage.ready.catch(() => {});
  audio.resume();
  audio.fade(1, 0.9);
  tune();
  toMenu.busy = null;
  done();
  if (!going) load.close();
}
function play() {
  store();
  const n = mode === "local" ? save.players : 1, ids = Array.from({ length: n }, (_, i) => "p" + (i + 1));
  lastStart = () => run(() => new LocalSession({
    settings: { ...save.drift, bots: Math.min(save.drift.bots, 8 - n) },
    players: ids.map((id, i) => ({ id, name: n > 1 ? "Spieler " + (i + 1) : save.name || "Du", look: lookOf(i ? save.guests[i - 1] : save.car) })),
  }), Object.fromEntries(ids.map((id, i) => [id, n > 1 ? save.devices[i] : "solo"])));
  lastStart();
}
let bigmap = null;
/* Große Karte: allein bleibt die Zeit stehen, online fährt die Runde weiter */
function openMap(on) {
  if (!!bigmap === on || (on && (!race?.ready || toMenu.busy || going || screen))) return;
  if (on) bigmap = new BigMap(race, () => openMap(false));
  else {
    bigmap.close();
    bigmap = null;
  }
  document.body.classList.toggle("mapping", on);
  input.active = !on && !!race;
  input.keys.clear();
  if (!race || race.session.online) return;
  race.hold(on);
  if (!on) audio.resume();
  audio.fade(on ? 0 : 1, on ? 0.7 : 0.5);
}
function pause(on) {
  openMap(false);
  if (!race?.ready || toMenu.busy || going || race.shop || race.photo) return;
  // Allein und im Splitscreen läuft die Zeit aus; online geht die Runde hinter dem Menü weiter
  if (!race.session.online) {
    race.hold(on);
    if (!on) audio.resume();
    audio.fade(on ? 0 : 1, on ? 0.7 : 0.5);
  }
  input.active = !on;
  input.keys.clear();
  show(on ? "pause" : "");
  if (!on) document.activeElement?.blur?.();
}
/* Fotomodus: allein bleibt die Zeit stehen, online läuft die Runde weiter */
function shoot() {
  openMap(false);
  if (!race?.ready || toMenu.busy || going || race.shop || race.photo) return;
  if (!race.session.online) race.hold(true), audio.fade(0, 0.7);
  show("");
  input.active = false;
  input.keys.clear();
  race.shoot(() => race?.ready && pause(false));
}

/* ---------- Online ---------- */
// Allein steuert jedes Gerät das eigene Auto, zu mehreren hat jeder sein eigenes
const seating = () => {
  const mine = net.room.round.roster.filter((p) => p.id === net.id || p.id.startsWith(net.id + "#")).length;
  return Object.fromEntries(Array.from({ length: mine }, (_, i) => [i ? `${net.id}#${i + 1}` : net.id, mine > 1 ? save.devices[i] : "solo"]));
};
/* Name, Aussehen und Mitfahrer an den Server */
const tell = async () => {
  if (!net.room) return;
  const r = await net.ask("me", { look: lookOf(save.car), mates: mates() });
  if (r.ok || !net.room) return;
  // Kein Platz mehr: so viele, wie wirklich sitzen
  save.here = net.room.players.filter((p) => p.id === net.id || p.with === net.id).length || 1;
  if (who >= save.here) who = 0;
  store();
  toast(r.error);
  if (screen === "lobby") show("lobby");
};
net.onroom = (r) => {
  if (going) return; // die Session liest gleich den neuesten Stand
  if (race?.session.online) {
    race.session.room(r);
    if (r.phase === "lobby") return toMenu("lobby");
    if (screen === "pause") show("pause");
  }
  const fresh = ["countdown", "playing"].includes(r.phase) && r.round?.roster.some((p) => p.id === net.id) && race?.session.round?.id !== r.round.id;
  if (fresh) return void run(() => net.room?.round && new OnlineSession(net, net.room), seating());
  if (!race && ["online", "lobby"].includes(screen)) show("lobby");
};
net.onlost = () => {
  if (race?.session.online || screen === "lobby") {
    toMenu("online");
    toast("Verbindung verloren.");
  }
};
async function enter(event, data, btn) {
  const err = $(".err");
  if (err) err.textContent = "";
  btn?.setAttribute("aria-busy", "true");
  let r;
  try {
    await net.connect();
    if (account.profile) {
      // Schläft der Kontoserver, geht es trotzdem los, nur ohne GiG-Zeichen
      const a = await net.ask("account:login", { token: await account.token() }, 22000).catch((e) => ({ error: e.message }));
      if (!a.ok) console.warn("Anmeldung am Spielserver:", a.error);
    } else await net.ask("account:logout");
    r = await net.ask(event, { name: account.profile?.username || save.name, look: lookOf(save.car), mates: mates(), ...data });
  } catch (e) {
    r = { ok: false, error: e.message };
  }
  btn?.removeAttribute("aria-busy");
  if (r.ok) {
    if (!race && !going) show("lobby");
    return;
  }
  const e = $(".err");
  if (!e) return toast(r.error);
  e.textContent = r.error;
  e.classList.remove("shake");
  void e.offsetWidth;
  e.classList.add("shake");
}
const join = (code) => enter("join", { code });
// In der Lobby gehören die Einstellungen dem Raum, sonst dem Gerät
const online = () => screen === "lobby";
const cfg = () => (online() ? net.room.settings : save.drift);
async function change(p) {
  if (online()) {
    const r = await net.ask("settings", { drift: p });
    if (!r.ok) toast(r.error);
  } else {
    Object.assign(save.drift, p);
    store();
    show(screen);
  }
}
/* Aussehen ändern. Die Lobby erfährt es gebündelt, damit ein gezogener Regler nicht hundertmal sendet. */
function look(p) {
  if (stage().car) stage().car.foilPx = 0;
  if (p.car) who ? (save.guests[who - 1] = p.car) : (save.car = p.car);
  else {
    const car = carNow(), l = { ...lookOf(car), ...p }, d = defaultLook(car), o = {};
    Object.assign(l, TUNE.clean(l, car));
    // Nur merken, was vom Serienzustand abweicht
    for (const k in l) if (k !== "car" && l[k] !== d[k]) o[k] = l[k];
    if (draft?.car === car) {
      // In der Werkstatt erst einmal nur ansehen; gespeichert wird mit dem Knopf
      draft.look = o;
      draft.changed = true;
      return stage().setLook(lookOf(car));
    }
    save.looks[car] = o;
  }
  store();
  clearTimeout(look.t);
  if (net.room) look.t = setTimeout(tell, 220);
  return p.car ? showCar() : garage.setLook(lookOf(carNow()));
}
/* Einstellungen anwenden */
function setOpt(k, v) {
  if (k === "quality") selectQuality(opt,v);
  else opt[k] = v;
  store();
  if (["quality", "shadows"].includes(k)) {
    const old = gfx.q, spud = gfx.potato;
    applyGfx();
    if (race) {
      garageDirty = true;
      if (gfx.q !== old || gfx.potato !== spud) race.refreshQuality().catch(e => {
        console.error(e);
        toast("Fahrzeugdetails konnten nicht nachgeladen werden.");
      });
    } else {
      newGarage();
      garage.show(true);
      garage.shot = "race";
    }
  } else if (["res", "bloom"].includes(k)) {
    Object.assign(gfx.opt, { res: opt.res, bloom: opt.bloom });
    k === "res" ? gfx.resize() : gfx.build();
  }
  applySound();
  tune();
  applyInput();
  garage.sens = opt.garage;
  $("#fps").hidden = !opt.fps;
  if (!race) return;
  race.setOpt(raceOpt(opt));
  if (k === "camera") for (const w of race.views) w.cam.mode = v;
}

/* ---------- Bedienung ---------- */
const ACT = {
  account: () => account.open(),
  graphics: () => { from = screen; setTab = "grafik"; show("settings"); },
  time: () => { from = screen; setTab = "zeit"; show("settings"); },
  go: (b) => {
    const v = b.dataset.v;
    if (v === "solo" || v === "local") mode = v;
    if (v === "garage" || v === "settings") from = screen;
    if (v === "settings") setTab = "grafik";
    show(v);
  },
  back: () => {
    if (screen === "lobby") net.leave();
    show(screen === "pick" ? mode : ["garage", "settings"].includes(screen) && from ? (from === "lobby" && !net.room ? "online" : from) : screen === "lobby" ? "online" : "home");
  },
  play,
  keep: () => (pickup(true), toast("Umbau gespeichert.")),
  drop: () => pickup(false),
  track: (b) => change({ track: b.dataset.v }),
  step: (b) => {
    const k = b.dataset.k, d = +b.dataset.d, c = cfg();
    const bots = online() ? 8 - net.room.players.length : mode === "local" ? 8 - save.players : 7;
    if (k === "bots") change({ bots: P.clamp(Math.min(c.bots, bots) + d, 0, bots) });
    else if (k === "traffic") change({ traffic: P.clamp((c.traffic ?? 2) + d, 0, 3) });
    else if (k === "level") change({ level: P.clamp(c.level + d, 0, 2) });
    else if (k === "here") {
      save.here = P.clamp(save.here + d, 1, 4);
      if (who >= save.here) who = 0;
      store();
      tell();
      show(screen);
      showCar();
    } else {
      save.players = P.clamp(save.players + d, 2, 4);
      store();
      show(screen);
    }
  },
  device: (b) => {
    const i = +b.dataset.i, all = Object.keys(DEVICES).filter((k) => k !== "solo"), was = save.devices[i], next = all[(all.indexOf(was) + 1) % all.length], other = save.devices.indexOf(next);
    if (other >= 0) save.devices[other] = was; // doppelte Belegung tauschen statt verbieten
    save.devices[i] = next;
    store();
    show(screen);
  },
  who: (b) => {
    who = +b.dataset.v;
    show(screen);
  },
  photo: shoot,
  damage: () => {
    const on = (online() ? net.room.settings : save.drift).damage === false;
    if (race && !race.session.online) race.session.setDamage(on);
    change({ damage: on });
  },
  collide: () => change({ collisions: !save.drift.collisions }),
  // Autos
  look: (b) => {
    const k = b.dataset.k;
    if (k === "coat" && !account.may(b.dataset.v)) {
      if (account.profile) return toast(`Gibt es ab Stufe ${PERKS[b.dataset.v]}. Du bist auf Stufe ${account.level.level}.`);
      return account.open();
    }
    if (b.dataset.shot) stage().aim(b.dataset.shot);
    look({ [k]: b.dataset.v });
    show(screen);
  },
  preset: (b) => (look(PRESETS[b.dataset.v]), show(screen)),
  car: (b) => {
    // Auch beim gleichen Auto: hat das Laden vorhin nicht geklappt, ist das der zweite Versuch
    if (b.dataset.v !== carNow()) look({ car: b.dataset.v });
    else if (garage.car?.model.id !== b.dataset.v && !garage.loading) showCar();
    show(screen);
  },
  next: (b) => {
    const n = CAR_IDS.length;
    look({ car: CAR_IDS[(CAR_IDS.indexOf(carNow()) + +b.dataset.d + n) % n] });
    if (screen === "pick") show(screen);
    else tools();
  },
  tab: (b) => ((tab = b.dataset.v), show(screen)),
  part: (b) => {
    const v = b.dataset.v, on = part[tab] !== v;
    part[tab] = on ? v : "";
    show(screen);
    if (tab === "teile") {
      stage().aim(on ? v : "");
      const s = $("#panel .scroll");
      s.scrollTop = 0;
      s.classList.add("swap");
      return $(on ? ".up" : `.kit [data-v="${v}"]`, s)?.focus({ preventScroll: true });
    }
    if (on) stage().aim(PART_SHOT[v] || v), $(".fold.on")?.classList.add("new"), $(".fold.on")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  },
  multi: (b) => {
    const k = b.dataset.k, v = b.dataset.v, now = lookOf(carNow())[k].split(",").filter(Boolean);
    look({ [k]: (now.includes(v) ? now.filter((e) => e !== v) : [...now, v]).join() });
    show(screen);
  },
  flap: (b) => {
    const on = b.getAttribute("aria-pressed") !== "true";
    stage().open(FLAPS[+b.dataset.i][1], on);
    if (!on) stage().car?.dice?.kick(0.12, 0, 0.1);
    b.setAttribute("aria-pressed", on);
  },
  sit: () => (stage().sit(!stage().inside), tools()),
  light: (b) => (stage().light(!stage().lights), b.setAttribute("aria-pressed", stage().lights)),
  blink: (b) => ((stage().li ^= LIGHT.left | LIGHT.right), b.setAttribute("aria-pressed", !!(stage().li & LIGHT.left))),
  motor: async () => {
    if (bench.on) bench.stop();
    else {
      // Beim allerersten Klick lädt der Klang noch einen Moment
      for (let i = 0; i < 30 && !audio.ready; i++) await new Promise((ok) => setTimeout(ok, 100));
      if (race || bench.on || !["garage", "pick"].includes(screen)) return;
      if (!bench.start(carNow(), lookOf(carNow()))) toast("Der Ton konnte nicht gestartet werden.");
    }
    tune();
    tools();
  },
  /* Hupe und Lader kurz vorführen */
  hear: async (b) => {
    for (let i = 0; i < 30 && !audio.ready; i++) await new Promise((ok) => setTimeout(ok, 100));
    if (!tuned()) return;
    const car = carNow(), l = lookOf(car);
    if (b.dataset.v === "horn") {
      const cs = audio.createCarSound({ car, look: l }, { volume: 0.8 });
      if (!cs) return;
      cs.horn(true);
      setTimeout(() => cs.horn(false), 650);
      return void setTimeout(() => cs.dispose(), 1100);
    }
    if (!bench.start(car, l)) return;
    bench.blip();
    tune();
    tools();
    clearTimeout(ACT.hear.t);
    ACT.hear.t = setTimeout(() => bench.shown && (bench.stop(), tune(), tools()), 3600);
  },
  // Einstellungen
  settab: (b) => ((setTab = b.dataset.v), (waiting = null), show(screen)),
  opt: (b) => (setOpt(b.dataset.k, !opt[b.dataset.k]), show(screen)),
  optpick: (b) => {
    const k = b.dataset.k;
    setOpt(k, typeof DEFAULT_OPT[k] === "number" ? +b.dataset.v : b.dataset.v);
    show(screen);
  },
  bindset: (b) => ((bindSet = b.dataset.v), (waiting = null), show(screen)),
  bind: (b) => ((waiting = waiting === b.dataset.v ? null : b.dataset.v), show(screen)),
  unbind: () => ((save.binds = {}), setBinds(), store(), show(screen), toast("Tasten stehen auf Standard.")),
  resetopt: () => {
    const now = { ...opt };
    for (const k in DEFAULT_OPT) if (!race || !["quality", "shadows"].includes(k)) opt[k] = DEFAULT_OPT[k];
    if (now.quality !== opt.quality || now.shadows !== opt.shadows) setOpt("quality", opt.quality);
    else setOpt("bloom", opt.bloom), gfx.resize();
    show(screen);
    toast("Einstellungen stehen auf Standard.");
  },
  // Online und Pause
  create: (b) => enter("create", { settings: save.drift }, b),
  copy: async (b) => {
    const url = `${location.origin}${location.pathname}?join=${net.room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      $("em", b).textContent = "Kopiert";
    } catch {
      prompt("Link zum Teilen:", url);
    }
  },
  begin: async () => {
    const r = await net.ask("start");
    if (!r.ok) toast(r.error);
  },
  end: async () => {
    const r = await net.ask("stop");
    if (!r.ok) toast(r.error);
  },
  resume: () => pause(false),
  again: () => lastStart(),
  quit: () => {
    const was = race?.session.online;
    if (was) net.leave();
    toMenu(was ? "online" : "home");
  },
};
ui.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.getAttribute("aria-busy")) return;
  audio.playUi("click");
  ACT[b.dataset.act](b);
});
/* Teile schon beim Überfahren am Auto zeigen; verlässt die Maus die Kachel, kommt die Auswahl zurück */
let pre = null, preT = 0;
const peek = (b) => {
  if (b === pre) return;
  pre = b;
  clearTimeout(preT);
  preT = setTimeout(() => {
    if (!tuned()) return;
    const l = lookOf(carNow());
    if (pre) {
      l[pre.dataset.k] = pre.dataset.v;
      if (pre.dataset.shot) stage().aim(pre.dataset.shot);
      if (tab === "licht") stage().li = l.strobe ? stage().li | LIGHT.strobe : stage().li & ~LIGHT.strobe;
    }
    // Beim Durchsehen reicht die halbe Schärfe, das volle Design kommt beim Auswählen
    if (stage().car) stage().car.foilPx = pre?.dataset.k === "liv" && pre.getAttribute("aria-checked") !== "true" ? 1024 : 0;
    stage().setLook(l);
  }, pre ? (pre.dataset.k === "liv" ? 170 : 110) : 60);
};
ui.addEventListener("pointerover", (e) => e.pointerType === "mouse" && tuned() && peek(e.target.closest("[data-pre]")));
$("#panel").addEventListener("pointerleave", () => peek(null));
// Gas im Stand: Knopf halten oder Gastaste
const rev = (on) => ((bench.gas = on), $("[data-gas]")?.classList.toggle("on", on));
ui.addEventListener("pointerdown", (e) => e.target.closest("[data-gas]") && rev(true));
for (const n of ["pointerup", "pointercancel", "blur"]) addEventListener(n, () => bench.gas && rev(false));
addEventListener("keyup", (e) => bench.gas && [...MAPS.solo.gas, "Space", "Enter"].includes(e.code) && rev(false));

ui.addEventListener("input", (e) => {
  const t = e.target, k = t.dataset.in;
  if (t.type === "range") t.style.setProperty("--v", ((t.value - t.min) / (t.max - t.min)) * 100 + "%");
  if (k?.startsWith("opt:")) {
    const o = k.slice(4), v = +t.value, row = Object.values(TABS).flatMap((l) => l[1]).find((r) => r[0] === o);
    setOpt(o, v);
    $("output", t.parentElement).textContent = row[6](v);
  } else if (unit[k]) {
    look({ [k]: +t.value });
    $("output", t.parentElement).textContent = unit[k](+t.value);
  } else if (k) {
    look({ [k]: t.value });
    if (t.type === "color") t.parentElement.style.setProperty("--c", t.value);
    else if (t.tagName === "INPUT") t.value = lookOf(carNow())[k];
  } else if (t.name === "name") {
    save.name = t.value.trim();
    store();
  } else if (t.name === "code") {
    t.value = t.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (t.value.length === 6) join(t.value);
  }
});
ui.addEventListener("submit", (e) => {
  e.preventDefault();
  const c = e.target.code.value;
  if (c.length === 6) join(c);
  else $(".err").textContent = "Der Code hat sechs Zeichen.";
});
// Neue Taste aufnehmen: vor allen anderen Empfängern
addEventListener("keydown", (e) => {
  if (!waiting) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const a = waiting;
  if (e.code === "Escape") waiting = null;
  else if (!e.code || /^(F\d+|Meta|OS|ContextMenu)/.test(e.code)) return toast("Diese Taste gehört dem Browser.");
  else {
    waiting = null;
    const swap = bind(bindSet, a, e.code), name = (k) => ACTIONS.find((l) => l[0] === k)[1];
    save.binds = structuredClone(MAPS);
    store();
    if (swap.length) toast(`Getauscht mit „${name(swap[0])}“.`);
  }
  show(screen);
}, true);
addEventListener("keydown", (e) => {
  if (race && !e.repeat && !screen && (MAPS.solo.map.includes(e.code) || MAPS.p1.map.includes(e.code))) return openMap(!bigmap);
  if (race && !e.repeat && !screen && (MAPS.solo.photo.includes(e.code) || MAPS.p1.photo.includes(e.code))) return shoot();
  if (e.code === "Escape") {
    if (bigmap) openMap(false);
    else if (race?.shop) {
      // Nichts verändert: einfach raus. Sonst muss man sich entscheiden
      if (!draft.changed) return pickup(false);
      const d = $(".deal");
      d.classList.remove("shake");
      void d.offsetWidth;
      d.classList.add("shake");
      $(".main", d).focus();
    } else if (race) screen === "settings" ? show("pause") : pause(screen !== "pause");
    else if (screen !== "home") ACT.back();
  } else if (bench.on && MAPS.solo.gas.includes(e.code) && !e.code.startsWith("Arrow") && !e.target.matches("input,select")) rev(true);
  else if (screen && /^Arrow(Up|Down)$/.test(e.code) && !e.target.matches("input,select")) {
    const l = [...$("#panel").querySelectorAll("button,input,select")], i = l.indexOf(document.activeElement);
    l[(i + (e.code === "ArrowDown" ? 1 : l.length - 1) + l.length) % l.length]?.focus();
    e.preventDefault();
  } else if (["pick", "lobby"].includes(screen) && !race && /^Arrow(Left|Right)$/.test(e.code) && !e.target.matches("input")) ACT.next({ dataset: { d: e.code === "ArrowRight" ? 1 : -1 } });
});
$("#me").addEventListener("click", () => (audio.playUi("click"), account.open()));
document.addEventListener("visibilitychange", () => {
  tune();
  if (document.hidden && bench.on) bench.stop(), tools();
  if (document.hidden && race && !race.session.online && !screen) pause(true);
});
$("#pause").addEventListener("click", () => pause(true));
// Touch: links lenken, rechts Pedale
for (const b of document.querySelectorAll("#touch [data-t]")) {
  const set = (on) => {
    const k = b.dataset.t, t = input.touch;
    b.classList.toggle("on", on);
    if (k === "left" || k === "right") t.axis = on ? (k === "left" ? -1 : 1) : 0;
    else t[k] = on;
  };
  b.addEventListener("pointerdown", (e) => (e.preventDefault(), b.setPointerCapture(e.pointerId), set(true)));
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, () => set(false));
}

let padStart = false, padMap = false, fpsN = 0, fpsT = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - last) / 1000);
  fpsN++;
  fpsT += t - last;
  last = t;
  if (fpsT > 500) {
    if (opt.fps) $("#fps").textContent = Math.round((fpsN * 1000) / fpsT) + " FPS";
    if (screen === "settings" && setTab === "grafik") {
      const out = $("#render-info"), value = renderInfo();
      if (out && out.textContent !== value) out.textContent = value;
    }
    fpsN = fpsT = 0;
  }
  const mp = race && !screen && input.pads().some((p) => p.buttons[8]?.pressed);
  if (mp && !padMap) openMap(!bigmap);
  padMap = mp;
  const st = race && input.pads().some((p) => p.buttons[9]?.pressed);
  if (st && !padStart) pause(screen !== "pause");
  padStart = st;
  if (race) {
    if (race.shop) garage.behind(dt), bench.on && bench.frame(dt);
    race.frame(dt);
  }
  else {
    garage.buzz = garage.rpm = bench.frame(dt);
    garage.revs = bench.on ? bench.rpm : 0;
    garage.frame(dt);
    ad.frame(dt);
  }
  gfx.adapt(dt);
}

/* ---------- Start ---------- */
const ad = new NivoAd($("#nivo"));
const q = new URLSearchParams(location.search), code = (q.get("join") || "").toUpperCase();
newGarage();
garage.show(true);
$("#fps").hidden = !opt.fps;
show(/^[A-Z0-9]{6}$/.test(code) ? "online" : "home");
try {
  await garage.ready;
  load.set(0.82, "Licht an");
  if (gfx.renderer.compileAsync) await gfx.renderer.compileAsync(garage.scene, garage.camera).catch(() => {});
} catch (e) {
  console.error(e);
  toast("Das Auto konnte nicht geladen werden. Prüf deine Verbindung.");
}
load.set(0.94);
requestAnimationFrame(loop);
// Erst aufdecken, wenn wirklich ein fertiges Bild steht
await frames(4);
booted = true;
if (screen === "online") {
  load.close();
  history.replaceState(null, "", location.pathname);
  join(code);
} else if (q.has("start")) {
  // Start ohne Menü: ?start=solo&track=touge&bots=5&level=1
  const n = (k, a, b, d) => (q.has(k) && Number.isFinite(+q.get(k)) ? P.clamp(Math.round(+q.get(k)), a, b) : d);
  Object.assign(save.drift, { track: P.TRACKS[q.get("track")] ? q.get("track") : save.drift.track, bots: n("bots", 0, 7, save.drift.bots), level: n("level", 0, 2, save.drift.level), traffic: n("traffic", 0, 3, save.drift.traffic ?? 2) });
  mode = q.get("start") === "local" ? "local" : "solo";
  play();
} else {
  load.close();
  // Bilder der Autoliste schon im Hauptmenü zeichnen, damit die Garage sie beim Öffnen fertig hat
  setTimeout(() => !race && !going && screen === "home" && garage.thumbs(picsFor(lookOf(carNow()), "auto", "", lookOf), () => {}), 1800);
}
// Restore the shared login after the first visible frame; never block guest play.
setTimeout(() => account.init().catch((e) => console.warn("GiG-Konto:", e.message)), 1000);
window.GiGDrift = { account, load, gfx, input, net, save, bench, audio, get race() { return race; }, get garage() { return garage; }, get music() { return music; } };
