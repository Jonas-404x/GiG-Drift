/* Garage: Reiter und Bedienelemente fürs Anpassen. Liefert nur HTML, geändert wird in main.js.
   data-pre = zeigt die Auswahl schon beim Überfahren, data-shot = wohin die Kamera dabei schaut. */
import { PAINTS, RIMS, CAR_IDS } from "./car.js";
import { icon } from "./icons.js";
import { colorsOf } from "./livery.js";

const T = window.GiGDriftTune, P = window.GiGDriftPhysics;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const GLOW = [["Rot", "#ff2a1a"], ["Orange", "#ff7a18"], ["Grün", "#2bff5e"], ["Türkis", "#16f0e0"], ["Blau", "#2a5cff"], ["Violett", "#9a36ff"], ["Pink", "#ff2fa8"], ["Weiß", "#fff4e4"]];
const FLASH = [["Weiß", "#ffffff"], ["Eisblau", "#8fd0ff"], ["Bernstein", "#ffa024"], ["Blau", "#2a5cff"], ["Violett", "#9a36ff"], ["Rot", "#ff2a1a"]];
const BAND = [["Rot", "#e8452a"], ["Schwarz", "#121214"], ["Weiß", "#f2f2ee"], ["Blau", "#1d4fb8"], ["Grün", "#1d8a4c"], ["Violett", "#6a2fb0"]];

// Ohne eigenes Bild: Streifen und Deckel zeigen sich als Farbfeld
const PLAIN = ["banner", "hood", "trunk"];

export const tabsOf = (car) => [["auto", "Autos"], ["lack", "Lack"], ["design", "Design"], ["felgen", "Felgen"], ["fahrwerk", "Fahrwerk"], ...(T.PARTS[car] ? [["teile", "Teile"]] : []), ["licht", "Licht"], ["innen", "Innenraum"], ["effekte", "Effekte"], ...(T.HAS_PLATE.includes(car) ? [["schild", "Schild"]] : [])];
/* Grundeinstellung der Kamera je Reiter */
export const SHOT = { felgen: "rim", fahrwerk: "stance", licht: "light", schild: "plate", effekte: "effect" };
/* Dasselbe für aufgeklappte Abschnitte; Teile heißen wie ihre Kamerafahrt */
export const PART_SHOT = { glow: "stance", strobe: "light", lamps: "light", tail: "rear" };

const colors = (l, label, key, list, none) => `<h2>${label}</h2><div class="swatches" role="radiogroup" aria-label="${label}">${none ? `<button role="radio" class="none" aria-checked="${!l[key]}" aria-label="Ohne" title="Ohne" data-act="look" data-k="${key}" data-v=""></button>` : ""}${list.map(([n, c]) => `<button role="radio" aria-checked="${l[key] === c}" aria-label="${n}" title="${n}" style="--c:${c}" data-act="look" data-k="${key}" data-v="${c}" data-pre></button>`).join("")}
  <label class="own${l[key] && !list.some((e) => e[1] === l[key]) ? " used" : ""}" title="Eigene Farbe" style="--c:${l[key] || "#4a2e25"}"><input type="color" value="${l[key] || "#ff7a18"}" data-in="${key}" aria-label="${label}: eigene Farbe"></label></div>`;
/* Mehrere zugleich wählbar: Werte stehen mit Komma getrennt im Feld */
const multi = (l, label, key, list) => `<h2>${label}</h2><div class="chips many" role="group" aria-label="${label}">${list.map(([v, n]) => `<button role="checkbox" aria-checked="${l[key].split(",").includes(v)}" data-act="multi" data-k="${key}" data-v="${v}"><i></i>${n}</button>`).join("")}</div>`;
/* Aufklappbarer Abschnitt: immer nur einer offen, die Überschrift nennt die aktuelle Wahl */
const fold = (id, open, name, value, body) => `<section class="fold${id === open ? " on" : ""}"><button class="fold-h" data-act="part" data-v="${id}" aria-expanded="${id === open}"><span>${name}</span><em>${value}</em>${icon("down")}</button>${id === open ? `<div class="fold-b">${body()}</div>` : ""}</section>`;
const skin = (l) => `<h2>Material der Anbauteile</h2><div class="tiles" role="radiogroup" aria-label="Material der Anbauteile">${T.FINISH.map(([v, n]) => tile(l, "finish", v, n, finishKey(l, v))).join("")}</div>` + (l.finish === "own" ? colors(l, "Farbe der Anbauteile", "partC", BAND) : "");
const nameOf = (list, v) => list.find((e) => e[0] === v)?.[1] || "";
/* Blitzer direkt vor der Runde und in der Lobby an- und ausschalten */
export const strobeRow = (l) => `<div class="flashrow">${multi(l, "Blitzer", "strobe", T.strobeOf(l.car))}</div>`;
const chips = (l, label, key, list) => `<h2>${label}</h2><div class="chips" role="radiogroup" aria-label="${label}">${list.map(([v, n]) => `<button role="radio" aria-checked="${l[key] === v}" data-act="look" data-k="${key}" data-v="${v}" data-pre>${n}</button>`).join("")}</div>`;
/* Schlüssel der Vorschaubilder: alles, was man dem Teil ansieht */
const wheelKey = (l, id) => `w|${l.car}|${id}|${l.rim}|${l.rimF}|${l.lip}`;
const UNSEEN = /^(glow|strobe|p[A-Z]|plate|smoke|flame|bov|horn|steer)/;
const SMOKE = [["Pink", "#ff5fb2"], ["Rot", "#e8452a"], ["Orange", "#ff8a2a"], ["Gelb", "#ffd21a"], ["Grün", "#3ad86a"], ["Türkis", "#28d8d0"], ["Blau", "#3a7cff"], ["Violett", "#9a4aff"]];
const WHEEL = [["Schwarz", "#17171a"], ["Rot", "#a3161a"], ["Blau", "#1d4fb8"], ["Weiß", "#e8e4da"], ["Holz", "#7a3d18"], ["Pink", "#e58cae"]];
const more = (l, k) => chips(l, T.MORE[k][0], k, T.MORE[k][1]);
/* Nahaufnahmen am eigenen Auto: Feld -> Ausschnitt (CLOSE in garage.js) */
const SEEN = { lack: { tint: "tint" }, felgen: { rimF: "tyre", letter: "tyre" }, tail: { tail: "tail" }, schild: { plate: "plate" }, hood: { hood: "hood" }, trunk: { trunk: "trunk" } };
const optsOf = (l, k) => (k === "plate" ? T.PLATES : T.MORE[k]?.[1] || T.PARTS[l.car][k][1]);
const viewKey = (l, shot) => "v|" + shot + "|" + JSON.stringify(Object.entries(l).filter(([k]) => !UNSEEN.test(k) || (shot === "plate" && /^p/.test(k))).sort());
const views = (l, label, key, shot, aim) => `<h2>${label}</h2><div class="tiles" role="radiogroup" aria-label="${label}">${optsOf(l, key).map(([v, n]) => tile(l, key, v, n, viewKey({ ...l, [key]: v }, shot), aim)).join("")}</div>`;
const steerKey = (l, v) => `s|${l.car}|${v}|${v && l.steerC}`;
/* Was sich bewegt oder nur beim Fahren zu sehen ist, zeigt eine kleine gezeichnete Kachel */
const drawn = (l, label, key, list, cls) => `<h2>${label}</h2><div class="tiles" role="radiogroup" aria-label="${label}">${list.map(([v, n]) => `<button class="tile" role="radio" aria-checked="${l[key] === v}" data-act="look" data-k="${key}" data-v="${v}" data-pre><span class="demo ${cls} ${v || "std"}" style="--a:${l.glow || "#ff2fa8"};--b:${l.glow2};--c:${l.strobeC}"><i></i><i></i></span><b>${n}</b></button>`).join("")}</div>`;
/* An welchem Anbauteil man die Oberfläche am besten sieht: am ersten, das dran ist, sonst am Flügel */
const finishOn = (l) => {
  const K = T.PARTS[l.car], k = ["wing", "front", "side", "roof", "rear", "canards", "louver"].find((k) => K[k] && l[k] && l[k] !== "none");
  return k ? [l, k] : [{ ...l, wing: "wing_gt" }, "wing"];
};
const finishKey = (l, v) => { const [x, shot] = finishOn(l); return viewKey({ ...x, finish: v }, shot); };
const carKey = (l) => "c|" + JSON.stringify(Object.entries(l).filter(([k]) => !UNSEEN.test(k)).sort());
const partKey = (l, id) => `p|${l.car}|${id}|${l.finish}|${l.finish === "own" ? l.partC : l.paint}`;
const tile = (l, key, v, name, pic, shot) => `<button class="tile" role="radio" aria-checked="${l[key] === v}" data-act="look" data-k="${key}" data-v="${v}" data-pre${shot ? ` data-shot="${shot}"` : ""}><span class="pic"${pic ? ` data-pic="${esc(pic)}"` : ""}></span><b>${name}</b></button>`;
export const slider = (key, label, min, max, step, v, text) => `<label class="slide"><span>${label}</span><output>${text}</output><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" style="--v:${((v - min) / (max - min)) * 100}%" data-in="${key}"></label>`;
const cm = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + String(Math.abs(v)).replace(".", ",") + " cm", deg = (v) => String(v).replace(".", ",") + "°";
export const unit = { lift: cm, track: cm, camF: deg, camR: deg, glowS: (v) => String(v).replace(".", ",") + "×", glowI: (v) => Math.round(v * 100) + " %" };
export const factsOf = (id) => {
  const F = P.facts(id);
  return `${F.ps} PS · ${F.kg.toLocaleString("de-DE")} kg · ${F.rpm.toLocaleString("de-DE")} U/min${F.drive === "Allrad" ? " · Allrad" : ""}`;
};
/* Zubehörfelgen zuerst, danach die Serienfelgen der anderen Autos */
const rims = (l) => ["orig", ...T.RIMS.map((e) => e[0]), ...T.CARS.filter((w) => w !== l.car)];
const rimName = (l, w) => (w === "orig" ? P.CARS[l.car].rims + " (Serie)" : nameOf(T.RIMS, w) || P.CARS[w].rims);

/* own = Sturz im Modell: [vorne, hinten] in Grad */
export function tuning(l, tab, own, open, lock = () => "", looks = () => l) {
  if (tab === "auto") return `<div class="cars" role="radiogroup" aria-label="Auto">${CAR_IDS.map((id) => `<button role="radio" aria-checked="${l.car === id}" data-act="car" data-v="${id}"><span class="pic on" style="background-image:url(img/cars/${id}.webp)" data-pic="${esc(carKey(looks(id)))}"></span><span><b>${P.CARS[id].name}</b><small>${P.CARS[id].sub}</small><small class="nums">${factsOf(id)}</small></span></button>`).join("")}</div>`;
  if (tab === "lack") return colors(l, "Farbe", "paint", PAINTS) + `<h2>Lackart</h2><div class="tiles coats" role="radiogroup" aria-label="Lackart">${T.COATS.map(([v, n]) => `<button class="tile" role="radio" aria-checked="${l.coat === v}" data-act="look" data-k="coat" data-v="${v}"${lock(v) ? "" : " data-pre"}><span class="coat ${v || "gloss"}" style="--c:${l.paint}"></span><b>${n}</b>${lock(v) ? `<small>${lock(v)}</small>` : ""}</button>`).join("")}</div>` + views(l, "Scheiben", "tint", "tint");
  if (tab === "design") {
    const [a, b] = colorsOf(l), C = { ...l, livA: a, livB: b };
    return `<div class="tiles wide" role="radiogroup" aria-label="Design">${T.LIV.map(([v, n]) => tile(l, "liv", v, n, carKey(dressed(l, v)))).join("")}</div>`
      + (l.liv ? (["sticker", "bomb"].includes(l.liv) ? "" : colors(C, "Erste Farbe", "livA", PAINTS) + colors(C, "Zweite Farbe", "livB", PAINTS)) + `<label class="field"><span>Startnummer</span><input data-in="livN" maxlength="3" inputmode="numeric" autocomplete="off" value="${esc(l.livN)}" placeholder="Ohne"></label>` : "");
  }
  if (tab === "felgen") {
    const list = rims(l);
    return `<div class="tiles" role="radiogroup" aria-label="Felgen">${list.map((w) => tile(l, "wheel", w, rimName(l, w), wheelKey(l, w), "rim")).join("")}</div>${colors(l, "Farbe", "rim", RIMS)}${views(l, "Oberfläche", "rimF", "tyre", "rim")}${colors(l, "Felgenrand", "lip", RIMS, true)}${views(l, "Reifenflanke", "letter", "tyre", "rim")}${colors(l, "Bremssattel", "calC", BAND, true)}`;
  }
  if (tab === "fahrwerk") {
    const R = T.RANGE, f = l.camF ?? own[0], r = l.camR ?? own[1];
    return `<div class="slides">${slider("lift", "Höhe", ...R.lift, 0.5, l.lift, cm(l.lift))}${slider("camF", "Sturz vorne", ...R.camF, 0.5, f, deg(f))}${slider("camR", "Sturz hinten", ...R.camR, 0.5, r, deg(r))}${slider("track", "Spurverbreiterung", ...R.track, 0.5, l.track, cm(l.track))}</div>
      <h2>Vorlagen</h2><div class="tiles wide">${SETUPS.map(([v, n]) => `<button class="tile" data-act="preset" data-v="${v}"><span class="pic" data-pic="${esc(viewKey({ ...l, ...PRESETS[v] }, "stance"))}"></span><b>${n}</b></button>`).join("")}</div>`;
  }
  if (tab === "teile") {
    const K = T.PARTS[l.car], E = K[open];
    if (!E) return `<div class="kit">${Object.entries(K).map(([k, [name, opts]]) => `<button data-act="part" data-v="${k}"${l[k] ? ' class="fit"' : ""}><span class="pic"${l[k] && l[k] !== "none" && !PLAIN.includes(k) ? ` data-pic="${esc(partKey(l, l[k]))}"` : ""}>${k === "banner" && l.banner ? `<i lang="ja" style="--c:${l.bannerC}">${l.banner}</i>` : k === "hood" || k === "trunk" ? `<i class="lid ${l[k]}" style="--c:${l.paint}"></i>` : ""}</span><span><b>${name}</b><small>${nameOf(opts, l[k])}</small></span>${icon("next")}</button>`).join("")}</div>` + skin(l);
    const [name, opts] = E;
    return `<button class="up" data-act="part" data-v="${open}">${icon("back")}<span>Alle Teile</span></button><h2 class="big">${name}</h2>` + (open === "banner" ? chips(l, "Schriftzug", open, opts).replaceAll("data-pre", 'data-pre data-shot="banner" lang="ja"') + (l.banner ? colors(l, "Farbe", "bannerC", BAND) : "")
      : open === "hood" || open === "trunk" ? views(l, "Oberfläche", open, open, open)
      : `<div class="tiles wide" role="radiogroup" aria-label="${name}">${opts.map(([v, n]) => tile(l, open, v, n, v && v !== "none" && partKey(l, v), open)).join("")}</div>` + skin(l));
  }
  if (tab === "licht")
  {
    const R = T.RANGE, S = T.strobeOf(l.car), two = ["cycle", "split", "flash"].includes(l.glowP), moves = !["still", "split", "rev"].includes(l.glowP);
    return `<div class="folds">${fold("glow", open, "Unterboden", l.glow ? nameOf(T.GLOWP, l.glowP) : "Aus", () => colors(l, "Farbe", "glow", GLOW, true) + (l.glow ? drawn(l, "Ablauf", "glowP", T.GLOWP, "glow")
      + (two ? colors(l, "Zweite Farbe", "glow2", GLOW) : "")
      + `<div class="slides">${slider("glowI", "Helligkeit", ...R.glowI, 0.5, l.glowI, unit.glowI(l.glowI))}${moves ? slider("glowS", "Tempo", ...R.glowS, 0.5, l.glowS, unit.glowS(l.glowS)) : ""}</div>`
      + multi(l, "Wo es leuchtet", "glowZ", T.GLOWZ) : ""))}${fold("strobe", open, "Blitzer", l.strobe ? S.filter((e) => l.strobe.split(",").includes(e[0])).map((e) => e[1]).join(", ") : "Aus", () => multi(l, "Einbauort", "strobe", S) + (l.strobe ? drawn(l, "Muster", "strobeP", T.PATTERN, "strobe") + colors(l, "Farbe", "strobeC", FLASH) : ""))}${fold("lamps", open, "Scheinwerfer", nameOf(T.MORE.lightC[1], l.lightC), () => drawn(l, "Lichtfarbe", "lightC", T.MORE.lightC[1], "lamp"))}${fold("tail", open, "Rückleuchten", nameOf(T.MORE.tail[1], l.tail), () => views(l, "Glas", "tail", "tail"))}</div>`;
  }
  if (tab === "innen") return `<h2>Lenkrad</h2><div class="tiles" role="radiogroup" aria-label="Lenkrad">${T.MORE.steer[1].map(([v, n]) => tile(l, "steer", v, n, steerKey(l, v))).join("")}</div>` + (l.steer ? colors(l, "Farbe des Kranzes", "steerC", WHEEL, true) : "");
  if (tab === "effekte") return colors(l, "Reifenqualm", "smoke", SMOKE, true) + drawn(l, "Auspuffflamme", "flame", T.MORE.flame[1], "flame") + (T.TURBO.includes(l.car) ? more(l, "bov") + `<div class="chips"><button data-act="hear" data-v="bov">${icon("sound")}Lader anhören</button></div>` : "") + more(l, "horn") + `<div class="chips"><button data-act="hear" data-v="horn">${icon("sound")}Hupe anhören</button></div>`;
  const jp = !["orig", "eu"].includes(l.plate), pick = (key, label, list) => `<label class="field"><span>${label}</span><select data-in="${key}">${list.map((v) => `<option${v === l[key] ? " selected" : ""}>${v}</option>`).join("")}</select></label>`;
  const text = (key, label, n, num) => `<label class="field"><span>${label}</span><input data-in="${key}" maxlength="${n}" value="${esc(l[key])}" autocomplete="off" spellcheck="false"${num ? ' inputmode="numeric"' : ""}></label>`;
  return views(l, "Art", "plate", "plate") + (jp ? `<div class="fields">${pick("pArea", "Ort", T.AREAS)}${text("pClass", "Klasse", 3, true)}${pick("pKana", "Zeichen", T.KANA)}${text("pNum", "Nummer", 4, true)}</div>` : l.plate === "eu" ? text("pText", "Kennzeichen", 10) : "");
}
const SETUPS = [["serie", "Serie"], ["street", "Straße"], ["drift", "Drift"], ["slammed", "Ganz unten"]];
export const PRESETS = {
  serie: { lift: 0, track: 0, camF: null, camR: null },
  street: { lift: -1.5, track: 1, camF: 3, camR: 2 },
  drift: { lift: -2.5, track: 1.5, camF: 7, camR: 3 },
  slammed: { lift: -4, track: 1, camF: 9, camR: 7 },
};
/* Bild eines Designs: Farben gehören zum jeweiligen Design, eigene nur beim gewählten */
const dressed = (l, v) => ({ ...l, liv: v, ...(v === l.liv ? null : { livA: "", livB: "" }) });
/* Was für den offenen Reiter an Bildern gebraucht wird: [Schlüssel, Art, Teil] */
export function picsFor(l, tab, open, looks) {
  const at = (k) => Object.entries(SEEN[k] || {}).flatMap(([key, shot]) => optsOf(l, key).map(([v]) => { const x = { ...l, [key]: v }; return [viewKey(x, shot), "view", x, shot]; }));
  if (tab === "auto") return CAR_IDS.map((id) => [carKey(looks(id)), "car", looks(id)]);
  if (tab === "design") return T.LIV.map(([v]) => [carKey(dressed(l, v)), "car", dressed(l, v)]);
  if (tab === "felgen") return [...rims(l).map((w) => [wheelKey(l, w), "wheel", w]), ...at("felgen")];
  if (tab === "fahrwerk") return SETUPS.map(([v]) => { const x = { ...l, ...PRESETS[v] }; return [viewKey(x, "stance"), "view", x, "stance"]; });
  if (tab === "innen") return T.MORE.steer[1].map(([v]) => [steerKey(l, v), "steer", { steer: v, steerC: l.steerC }]);
  if (tab === "licht") return at(open);
  if (tab !== "teile") return at(tab);
  const K = T.PARTS[l.car], see = (k) => !PLAIN.includes(k), [f, shot] = finishOn(l), skins = T.FINISH.map(([v]) => [finishKey(l, v), "view", { ...f, finish: v }, shot]);
  if (!K[open]) return [...Object.keys(K).filter((k) => l[k] && l[k] !== "none" && see(k)).map((k) => [partKey(l, l[k]), "part", l[k]]), ...skins];
  return see(open) ? [...K[open][1].filter((e) => e[0] && e[0] !== "none").map(([v]) => [partKey(l, v), "part", v]), ...skins] : at(open);
}
