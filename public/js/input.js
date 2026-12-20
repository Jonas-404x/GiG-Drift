/* Eingabe: frei belegbare Tasten, Gamepads, Touch. Digitale Tasten laufen weich auf den Endwert. */
export const ACTIONS = [
  ["gas", "Gas"], ["brake", "Bremse und rückwärts"], ["left", "Lenken links"], ["right", "Lenken rechts"], ["hand", "Handbremse"], ["nitro", "Nitro"],
  ["center", "Kamera zentrieren"], ["cam", "Kamera wechseln"], ["back", "Nach hinten schauen"], ["reset", "Auto zurücksetzen"], ["repair", "Auto reparieren"], ["map", "Karte öffnen"], ["photo", "Fotomodus"],
  ["light", "Licht an und aus"], ["high", "Fernlicht"], ["blinkL", "Blinker links"], ["blinkR", "Blinker rechts"], ["hazard", "Warnblinker"], ["strobe", "Blitzer"], ["neon", "Unterbodenlicht"], ["horn", "Hupe"],
];
const CAR = { light: ["KeyL"], high: ["KeyK"], blinkL: ["KeyQ"], blinkR: ["KeyE"], hazard: ["KeyX"], strobe: ["KeyF"], neon: ["KeyN"], horn: ["KeyG"] };
export const DEFAULTS = {
  solo: { left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], gas: ["KeyW", "ArrowUp"], brake: ["KeyS", "ArrowDown"], hand: ["Space"], nitro: ["ShiftLeft", "ShiftRight"], center: ["KeyR"], cam: ["KeyC"], back: ["KeyB"], reset: ["KeyT"], repair: ["KeyJ"], map: ["KeyM"], photo: ["KeyO"], ...CAR },
  p1: { left: ["KeyA"], right: ["KeyD"], gas: ["KeyW"], brake: ["KeyS"], hand: ["Space"], nitro: ["ShiftLeft"], center: ["KeyR"], cam: ["KeyC"], back: ["KeyB"], reset: ["KeyT"], repair: ["KeyJ"], map: ["KeyM"], photo: ["KeyO"], ...CAR },
  p2: {
    left: ["ArrowLeft"], right: ["ArrowRight"], gas: ["ArrowUp"], brake: ["ArrowDown"], hand: ["ControlRight", "Numpad0"], nitro: ["ShiftRight", "NumpadDecimal"], center: ["Numpad3"], cam: ["Numpad5", "KeyP"], back: ["Numpad1"], reset: ["Backspace"], repair: ["NumpadDivide"], map: [], photo: [],
    light: ["Numpad9"], high: ["NumpadSubtract"], blinkL: ["Numpad4"], blinkR: ["Numpad6"], hazard: ["Numpad8"], strobe: ["Numpad7"], neon: ["NumpadMultiply"], horn: ["NumpadAdd"],
  },
};
export const MAPS = structuredClone(DEFAULTS);
let USED = new Set();
const CODE = /^[A-Za-z0-9]{2,24}$/;
/* Gespeicherte Belegung übernehmen; Unbekanntes wird ignoriert */
export function setBinds(saved = {}) {
  for (const m in DEFAULTS) {
    // Kommt später eine Aktion dazu, nimmt sie keine Taste weg, die schon selbst vergeben wurde
    const own = new Set(Object.values(saved[m] || {}).flat());
    for (const [a] of ACTIONS) {
      const l = saved[m]?.[a];
      MAPS[m][a] = Array.isArray(l) ? l.filter((c) => typeof c === "string" && CODE.test(c)).slice(0, 2) : DEFAULTS[m][a].filter((c) => !own.has(c));
    }
  }
  USED = new Set(Object.values(MAPS).flatMap((m) => Object.values(m).flat()));
}
setBinds();
/* Taste neu vergeben. War sie schon belegt, bekommt die andere Aktion die bisherige Taste. */
export function bind(map, action, code) {
  const old = MAPS[map][action], swap = [];
  for (const m of map === "solo" ? ["solo"] : ["p1", "p2"])
    for (const [a] of ACTIONS) {
      const at = MAPS[m][a].indexOf(code);
      if (at < 0 || (m === map && a === action)) continue;
      swap.push(a);
      if (old[0] && old[0] !== code && m === map) MAPS[m][a].splice(at, 1, old[0]);
      else MAPS[m][a].splice(at, 1);
    }
  MAPS[map][action] = [code];
  setBinds(structuredClone(MAPS));
  return swap;
}
const NAMES = {
  Space: "Leertaste", ShiftLeft: "Shift links", ShiftRight: "Shift rechts", ControlLeft: "Strg links", ControlRight: "Strg rechts", AltLeft: "Alt", AltRight: "Alt Gr", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
  Enter: "Enter", Backspace: "Rücktaste", Tab: "Tab", CapsLock: "Feststell", NumpadAdd: "Num +", NumpadSubtract: "Num −", NumpadMultiply: "Num ×", NumpadDivide: "Num ÷", NumpadDecimal: "Num ,", NumpadEnter: "Num Enter", Delete: "Entf", Insert: "Einfg", Home: "Pos1", End: "Ende", PageUp: "Bild ↑", PageDown: "Bild ↓",
};
let layout = null;
navigator.keyboard?.getLayoutMap?.().then((m) => (layout = m), () => {});
export const keyName = (c) => NAMES[c] || layout?.get(c)?.toUpperCase() || c.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num ");

export class Input {
  constructor() {
    this.keys = new Set();
    this.active = false;
    this.opt = { steer: 1, dead: 0.09, vib: true };
    this.touch = { axis: 0, gas: false, brake: false, hand: false, nitro: false };
    this.soft = new Map();
    this.edge = new Map();
    this.held = new Map();
    // Rechte Maustaste: Kamera frei um das Auto ziehen. x, y = Stelle des Klicks, dx, dy, zoom = Bewegung seit dem letzten Bild
    this.look = { held: false, x: 0, y: 0, dx: 0, dy: 0, zoom: 0 };
    this.ac = new AbortController();
    const o = { signal: this.ac.signal };
    const L = this.look;
    addEventListener("contextmenu", (e) => e.target.closest?.("input,textarea") || e.preventDefault(), o);
    const drop = () => {
      L.held = false;
      document.documentElement.classList.remove("looking");
    };
    addEventListener("pointerdown", (e) => {
      if (!this.active || e.button !== 2 || e.pointerType === "touch") return;
      Object.assign(L, { held: true, x: e.clientX, y: e.clientY, dx: 0, dy: 0, zoom: 0 });
      document.documentElement.classList.add("looking");
      try {
        document.documentElement.setPointerCapture(e.pointerId);
      } catch {}
    }, o);
    addEventListener("pointermove", (e) => {
      if (!L.held) return;
      if (!(e.buttons & 2)) return drop();
      L.dx += e.movementX;
      L.dy += e.movementY;
    }, o);
    addEventListener("pointerup", (e) => e.button === 2 && drop(), o);
    addEventListener("pointercancel", drop, o);
    addEventListener("wheel", (e) => {
      if (!this.active || !L.held) return;
      L.zoom += Math.max(-120, Math.min(120, e.deltaY));
      e.preventDefault();
    }, { ...o, passive: false });
    addEventListener("keydown", (e) => {
      if (!this.active || e.target.closest?.("input,textarea,select")) return;
      if (USED.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
    }, o);
    addEventListener("keyup", (e) => this.keys.delete(e.code), o);
    addEventListener("blur", () => (this.keys.clear(), drop()), o);
  }
  pads() {
    return [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected);
  }
  /* device: solo | p1 | p2 | pad0…3 | none */
  read(device, dt) {
    const has = (n) => MAPS[device]?.[n].some((k) => this.keys.has(k)) || false;
    let left = +has("left"), right = +has("right"), gas = +has("gas"), brake = +has("brake"), hand = has("hand"), nitro = has("nitro"), reset = has("reset"), cam = has("cam"), back = has("back"), center = has("center"), light = has("light"), strobe = has("strobe"), horn = has("horn"), hold = false, ana = 0, lx = 0, ly = 0;
    const pads = device === "solo" ? this.pads() : device.startsWith("pad") ? [this.pads()[+device[3]]].filter(Boolean) : [];
    for (const p of pads) {
      const b = (i) => p.buttons[i]?.value || 0, x = p.axes[0] || 0, dead = this.opt.dead;
      if (Math.abs(x) > dead) ana = Math.sign(x) * Math.pow((Math.abs(x) - dead) / (1 - dead), 1.35);
      if (b(14)) ana = -1;
      if (b(15)) ana = 1;
      gas = Math.max(gas, b(7));
      brake = Math.max(brake, b(6));
      hand ||= b(0) > 0.5 || b(5) > 0.5;
      nitro ||= b(2) > 0.5 || b(4) > 0.5;
      reset ||= b(3) > 0.5;
      hold ||= b(3) > 0.5;
      cam ||= b(1) > 0.5;
      back ||= b(10) > 0.5;
      center ||= b(11) > 0.5;
      light ||= b(13) > 0.5;
      strobe ||= b(12) > 0.5;
      const stick = (v = 0) => (Math.abs(v) > 0.14 ? Math.sign(v) * ((Math.abs(v) - 0.14) / 0.86) ** 1.6 : 0);
      lx = stick(p.axes[2]) || lx;
      ly = stick(p.axes[3]) || ly;
    }
    if (device === "solo") {
      const t = this.touch;
      if (t.axis) ana = t.axis;
      gas = Math.max(gas, +t.gas);
      brake = Math.max(brake, +t.brake);
      hand ||= t.hand;
      nitro ||= t.nitro;
    }
    const key = right - left, s = this.soft.get(device) || 0, rate = (key === 0 ? 8.5 : Math.sign(key) !== Math.sign(s) && s ? 11 : 5.2) * this.opt.steer;
    const n = s + Math.max(-rate * dt, Math.min(rate * dt, key - s));
    this.soft.set(device, n);
    const press = (k, v) => {
      const id = device + k, was = this.edge.get(id);
      this.edge.set(id, v);
      return v && !was;
    };
    // Am Gamepad ist alles belegt: Y tippen setzt zurück, Y halten repariert
    const held = hold ? (this.held.get(device) || 0) + dt : 0;
    this.held.set(device, held);
    // Gas und Bremse zugleich: Burnout
    const burn = gas > 0.5 && brake > 0.5;
    return { axis: ana || n, throttle: burn ? 1 : brake > 0.04 ? -brake : gas, drift: hand, tilt: burn ? -1 : nitro ? 1 : 0, act: press("a", (["solo", "p1"].includes(device) && this.keys.has("KeyE")) || (device === "p2" && (this.keys.has("Enter") || this.keys.has("NumpadEnter"))) || pads.some((p) => p.buttons[3]?.value > 0.5)), reset: press("r", reset), repair: press("j", has("repair") || held > 0.6), cam: press("c", cam), back, center: press("v", center), lx, ly, horn,
      // Schalter: melden nur den Moment des Drückens
      sw: { light: press("li", light), high: press("hi", has("high")), left: press("bl", has("blinkL")), right: press("br", has("blinkR")), hazard: press("hz", has("hazard")), strobe: press("st", strobe), dark: press("ne", has("neon")) } };
  }
  /* Bewegung der Maus seit dem letzten Aufruf */
  takeLook() {
    const { held, x, y, dx, dy, zoom } = this.look;
    this.look.dx = this.look.dy = this.look.zoom = 0;
    return { held, x, y, dx, dy, zoom };
  }
  /* Vibration am Gamepad, Stärke 0…1 */
  rumble(device, strong, weak) {
    if (!this.opt.vib) return;
    const p = device === "solo" ? this.pads()[0] : device.startsWith("pad") ? this.pads()[+device[3]] : null;
    p?.vibrationActuator?.playEffect?.("dual-rumble", { duration: 120, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => {});
  }
  dispose() {
    this.ac.abort();
  }
}
