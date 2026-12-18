/* Garage: Reiter und Bedienelemente fürs Anpassen. Liefert nur HTML, geändert wird in main.js.
   data-pre = zeigt die Auswahl schon beim Überfahren, data-shot = wohin die Kamera dabei schaut. */
import { PAINTS, RIMS, CAR_IDS } from "./car.js";

const T = window.GiGDriftTune, P = window.GiGDriftPhysics;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const GLOW = [["Rot", "#ff2a1a"], ["Orange", "#ff7a18"], ["Grün", "#2bff5e"], ["Türkis", "#16f0e0"], ["Blau", "#2a5cff"], ["Violett", "#9a36ff"], ["Pink", "#ff2fa8"], ["Weiß", "#fff4e4"]];
const FLASH = [["Weiß", "#ffffff"], ["Eisblau", "#8fd0ff"], ["Bernstein", "#ffa024"], ["Blau", "#2a5cff"], ["Violett", "#9a36ff"], ["Rot", "#ff2a1a"]];
const BAND = [["Rot", "#e8452a"], ["Schwarz", "#121214"], ["Weiß", "#f2f2ee"], ["Blau", "#1d4fb8"], ["Grün", "#1d8a4c"], ["Violett", "#6a2fb0"]];

export const tabsOf = (car) => [["auto", "Auto"], ["lack", "Lack"], ["felgen", "Felgen"], ["fahrwerk", "Fahrwerk"], ...(T.PARTS[car] ? [["teile", "Teile"], ["licht", "Licht"]] : []), ...(T.HAS_PLATE.includes(car) ? [["schild", "Kennzeichen"]] : [])];
/* Grundeinstellung der Kamera je Reiter */
export const SHOT = { felgen: "rim", fahrwerk: "stance", licht: "light", schild: "plate" };

const colors = (l, label, key, list, none) => `<h2>${label}</h2><div class="swatches" role="radiogroup" aria-label="${label}">${none ? `<button role="radio" class="none" aria-checked="${!l[key]}" aria-label="Ohne" title="Ohne" data-act="look" data-k="${key}" data-v=""></button>` : ""}${list.map(([n, c]) => `<button role="radio" aria-checked="${l[key] === c}" aria-label="${n}" title="${n}" style="--c:${c}" data-act="look" data-k="${key}" data-v="${c}" data-pre></button>`).join("")}
  <label class="own${l[key] && !list.some((e) => e[1] === l[key]) ? " used" : ""}" title="Eigene Farbe" style="--c:${l[key] || "#4a2e25"}"><input type="color" value="${l[key] || "#ff7a18"}" data-in="${key}" aria-label="${label}: eigene Farbe"></label></div>`;
const chips = (l, label, key, list) => `<h2>${label}</h2><div class="chips" role="radiogroup" aria-label="${label}">${list.map(([v, n]) => `<button role="radio" aria-checked="${l[key] === v}" data-act="look" data-k="${key}" data-v="${v}" data-pre>${n}</button>`).join("")}</div>`;
/* Schlüssel der Vorschaubilder: alles, was man dem Teil ansieht */
const wheelKey = (l, id) => `w|${l.car}|${id}|${l.rim}`;
const partKey = (l, id) => `p|${l.car}|${id}|${l.finish}|${l.paint}`;
const tile = (l, key, v, name, pic, shot) => `<button class="tile" role="radio" aria-checked="${l[key] === v}" data-act="look" data-k="${key}" data-v="${v}" data-pre${shot ? ` data-shot="${shot}"` : ""}><span class="pic"${pic ? ` data-pic="${esc(pic)}"` : ""}></span><b>${name}</b></button>`;
export const slider = (key, label, min, max, step, v, text) => `<label class="slide"><span>${label}</span><output>${text}</output><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" style="--v:${((v - min) / (max - min)) * 100}%" data-in="${key}"></label>`;
const cm = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + String(Math.abs(v)).replace(".", ",") + " cm", deg = (v) => String(v).replace(".", ",") + "°";
export const unit = { lift: cm, track: cm, camF: deg, camR: deg };

/* own = Sturz im Modell: [vorne, hinten] in Grad */
export function tuning(l, tab, own) {
  if (tab === "auto") return `<div class="cars" role="radiogroup" aria-label="Auto">${CAR_IDS.map((id) => `<button role="radio" aria-checked="${l.car === id}" data-act="car" data-v="${id}"><b>${P.CARS[id].name}</b><small>${P.CARS[id].sub}</small></button>`).join("")}</div>`;
  if (tab === "lack") return colors(l, "Lack", "paint", PAINTS);
  if (tab === "felgen") {
    const list = ["orig", ...T.WHEELS.filter((w) => w !== "orig" && w !== l.car)];
    return `<div class="tiles" role="radiogroup" aria-label="Felgen">${list.map((w) => tile(l, "wheel", w, w === "orig" ? "Serie" : "Vom " + P.CARS[w].name.split(" ").pop(), wheelKey(l, w), "rim")).join("")}</div>${colors(l, "Farbe", "rim", RIMS)}`;
  }
  if (tab === "fahrwerk") {
    const R = T.RANGE, f = l.camF ?? own[0], r = l.camR ?? own[1];
    return `<div class="slides">${slider("lift", "Höhe", ...R.lift, 0.5, l.lift, cm(l.lift))}${slider("camF", "Sturz vorne", ...R.camF, 0.5, f, deg(f))}${slider("camR", "Sturz hinten", ...R.camR, 0.5, r, deg(r))}${slider("track", "Spurverbreiterung", ...R.track, 0.5, l.track, cm(l.track))}</div>
      <div class="chips"><button data-act="preset" data-v="serie">Serie</button><button data-act="preset" data-v="street">Straße</button><button data-act="preset" data-v="drift">Drift</button><button data-act="preset" data-v="slammed">Ganz unten</button></div>`;
  }
  if (tab === "teile") {
    const K = T.PARTS[l.car];
    return chips(l, "Oberfläche", "finish", T.FINISH) + Object.entries(K).map(([k, [name, opts]]) => {
      if (k === "banner") return chips(l, name, k, opts).replaceAll("data-pre", 'data-pre data-shot="banner" lang="ja"') + (l.banner ? colors(l, "Farbe des Streifens", "bannerC", BAND) : "");
      return `<h2>${name}</h2><div class="tiles" role="radiogroup" aria-label="${name}">${opts.map(([v, n]) => tile(l, k, v, n, v && partKey(l, v), k)).join("")}</div>`;
    }).join("");
  }
  if (tab === "licht")
    return colors(l, "Unterboden", "glow", GLOW, true) + chips(l, "Blitzer", "strobe", T.STROBE) + (l.strobe ? chips(l, "Muster", "strobeP", T.PATTERN) + colors(l, "Farbe der Blitzer", "strobeC", FLASH) : "");
  const jp = !["orig", "eu"].includes(l.plate), pick = (key, label, list) => `<label class="field"><span>${label}</span><select data-in="${key}">${list.map((v) => `<option${v === l[key] ? " selected" : ""}>${v}</option>`).join("")}</select></label>`;
  const text = (key, label, n, num) => `<label class="field"><span>${label}</span><input data-in="${key}" maxlength="${n}" value="${esc(l[key])}" autocomplete="off" spellcheck="false"${num ? ' inputmode="numeric"' : ""}></label>`;
  return chips(l, "Art", "plate", T.PLATES) + (jp ? `<div class="fields">${pick("pArea", "Ort", T.AREAS)}${text("pClass", "Klasse", 3, true)}${pick("pKana", "Zeichen", T.KANA)}${text("pNum", "Nummer", 4, true)}</div>` : l.plate === "eu" ? text("pText", "Kennzeichen", 10) : "");
}
export const PRESETS = {
  serie: { lift: 0, track: 0, camF: null, camR: null },
  street: { lift: -1.5, track: 1, camF: 3, camR: 2 },
  drift: { lift: -2.5, track: 1.5, camF: 7, camR: 3 },
  slammed: { lift: -4, track: 1, camF: 9, camR: 7 },
};
/* Was für den offenen Reiter an Bildern gebraucht wird: [Schlüssel, Art, Teil] */
export function picsFor(l, tab) {
  if (tab === "felgen") return ["orig", ...T.WHEELS.filter((w) => w !== "orig" && w !== l.car)].map((w) => [wheelKey(l, w), "wheel", w]);
  if (tab === "teile") return Object.entries(T.PARTS[l.car]).flatMap(([k, [, o]]) => (k === "banner" ? [] : o.filter((e) => e[0]).map(([v]) => [partKey(l, v), "part", v])));
  return [];
}
