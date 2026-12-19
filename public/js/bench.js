/* Motor im Stand: anlassen, im Leerlauf zuhören, Gas geben. Für Garage und Autowahl. */
import { audio } from "./engine-audio.js";
import { MOTORS } from "./motors.js";

export class Bench {
  constructor() {
    this.on = false;
    this.gas = false;
    this.rpm = 0;
  }
  start(car, look) {
    this.stop();
    const M = (this.M = MOTORS[car]);
    this.cs = audio.createCarSound({ car, look, type: M.type, pitch: M.pitch }, { volume: 0 });
    if (!this.cs) return false;
    this.on = true;
    this.t = 0;
    this.rpm = 180;
    this.thr = 0;
    this.lim = 0;
    this.fall = 0;
    this.cs.setVolume(0.9);
    return true;
  }
  /* Vorführung: Motor läuft schon, zweimal kräftig Gas und loslassen */
  blip() {
    this.t = 1.2;
    this.rpm = this.M.idle + 900;
    this.shown = 0.001;
  }
  stop() {
    this.shown = 0;
    const c = this.cs;
    this.on = this.gas = false;
    this.cs = null;
    if (!c) return;
    c.setVolume(0);
    setTimeout(() => c.dispose(), 250);
  }
  frame(dt) {
    if (!this.on) return 0;
    if (this.shown) {
      this.shown += dt;
      this.gas = this.shown < 1.15 || (this.shown > 1.95 && this.shown < 2.6);
    }
    const M = this.M, gas = this.gas && this.t > 1.1;
    this.t += dt;
    let want = M.idle, fast = 3.4, thr = 0;
    if (this.t < 0.75) {
      // Anlasser: der Motor wird gleichmäßig durchgedreht, jede Verdichtung bremst kurz
      want = 230 + Math.sin(this.t * 62) * 40;
      fast = 20;
      thr = 0.05;
    } else if (this.t < 1.15) (want = 2300), (fast = 9), (thr = 0.45);
    else if (gas) (want = M.max + 300), (fast = 3.2), (thr = 1);
    this.thr += (thr - this.thr) * (1 - Math.exp(-dt * 16));
    if (this.t < 1.15 || gas) {
      this.rpm += (want - this.rpm) * (1 - Math.exp(-dt * fast / M.inertia));
      this.fall = 0;
    } else {
      // Schwungmasse: fast gerader Abfall, dann fängt der Leerlaufregler weich auf.
      let left = Math.min(dt, 0.1);
      while (left > 0) {
        const h = Math.min(left, 0.005), above = this.rpm - M.idle;
        const accel = above > 900 ? (-4200 / M.inertia - this.fall) * 18 : -above * 48 / M.inertia - this.fall * 1.6 * Math.sqrt(48 / M.inertia);
        this.fall += accel * h;
        this.rpm += this.fall * h;
        left -= h;
      }
    }
    // Begrenzer: hämmert, solange das Gas steht
    this.lim = Math.max(0, this.lim - dt);
    if (this.rpm > M.max) (this.rpm = M.max - 260), (this.lim = 0.12);
    this.cs.update({ rpm: this.rpm, idleRpm: M.idle, maxRpm: M.max, throttle: this.thr, load: this.thr * 0.85, speed: 0, slip: 0, limiter: this.lim > 0 }, dt);
    return Math.min(1, this.rpm / M.max);
  }
}
