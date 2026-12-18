"use strict";
/* Simulierter Tastatur-Fahrer: sieht das Auto mit Verzögerung und kann Tasten nur drücken oder loslassen.
   Läuft über dieselbe Rampe wie public/js/input.js. */
const P = require("../public/shared/drift-physics.js");
const DT = 1 / 60;
const ramp = (s, key) => {
  const rate = key === 0 ? 8.5 : Math.sign(key) !== Math.sign(s) && s ? 11 : 5.2;
  return s + P.clamp(key - s, -rate * DT, rate * DT);
};
class KeyDriver {
  constructor({ delay = 9, hold = 4 } = {}) {
    Object.assign(this, { delay, hold, seen: [], key: 0, since: 99, soft: 0 });
  }
  /* target: gewünschter Driftwinkel mit Vorzeichen (+ = Nase links) */
  steer(p, target, look = 0.24, band = 0.07) {
    this.seen.push([p.slip, p.yaw, Math.atan2(p.vx, p.vz)]);
    const n = this.seen.length, a = this.seen[Math.max(0, n - 1 - this.delay)], b = this.seen[Math.max(0, n - 4 - this.delay)];
    const rate = P.wrap(a[0] - b[0]) / (3 * DT), e = a[0] + rate * look - target;
    const want = e > band ? 1 : e < -band ? -1 : 0; // zu weit links gedreht: rechts lenken
    if (++this.since >= this.hold && want !== this.key) (this.key = want), (this.since = 0);
    return (this.soft = ramp(this.soft, this.key));
  }
  raw(key) {
    this.key = key;
    return (this.soft = ramp(this.soft, key));
  }
}
const pad = () => ({ ...P.makeTrack("wangan"), width: 1e5 });
module.exports = { KeyDriver, pad, DT, P };
