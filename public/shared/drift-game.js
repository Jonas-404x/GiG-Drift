/* GIG-DRIFT: Spielregeln im Format der GiG-Spiele (init/tick/input/view/score/detail/duration/meta).
   Freies Driften: kein Ziel, keine Runden. Wer will, sammelt Drift-Punkte. Einsteigen geht jederzeit (join/leave).
   Dieselbe Datei läuft im Browser (Einzelspieler, Splitscreen) und auf dem Server (online). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./drift-physics.js"), require("./drift-traffic.js"), require("./drift-parked.js"), require("./drift-damage.js"));
  else root.GiGDriftGame = factory(root.GiGDriftPhysics, root.GiGDriftTraffic, root.GiGDriftParked, root.GiGDriftDamage);
})(typeof globalThis !== "undefined" ? globalThis : this, function (P, TR, PK, DMG) {
  "use strict";
  const { clamp, wrap } = P;
  const MAX = 8;
  const isBot = (id) => id.startsWith("bot:");
  const BOT_CARS = ["sx180", "ae86", "rx7", "r34", "m3", "lp770", "s15"];
  const carOf = (id, look) => (P.CARS[look?.car] ? look.car : isBot(id) ? BOT_CARS[(Number(id.slice(4)) - 1) % BOT_CARS.length] : "s15");
  const BOTS = ["Takumi", "Hiro", "Ryo", "Kenta", "Aoi", "Mika", "Shun"];
  const NO_INPUT = { axis: 0, throttle: 0, drift: false, tilt: 0, seq: 0 };
  const tracks = new Map();
  const trackOf = (id) => {
    const key = P.TRACKS[id] ? id : "wangan";
    if (!tracks.has(key)) tracks.set(key, P.makeTrack(key));
    return tracks.get(key);
  };

  /* Bots fahren mit denselben Pedalen wie Menschen: Handbremse reißt das Heck an, danach halten sie den Winkel
     mit Gegenlenken. Im Drift bestimmt das Tempo den Radius (v² / R ≈ a), zu schnell heißt mehr Winkel, weniger Gas. */
  const BOT = { a: 12.4, curve: 0.014, angle: 0.49, over: 0.044, look: 0.56, pre: 0.38, out: 0.0062, gain: 2.9, lead: 0.226, entry: 1.1, brake: 8.8 };
  const DT = 1 / 60;
  /* Rücksicht: passt die Wunschlinie (Meter neben der Mitte, links positiv) so an, dass der Bot niemandem im Weg ist.
     Gibt die Linie und das Höchsttempo zurück. Menschen bekommen viel mehr Platz als andere Bots. */
  function manners(g, id, p, b, dir, goal) {
    const t = g.track, n = t.count, V = p.speed, s = Math.sin(dir), c = Math.cos(dir), R = Math.max(1.2, t.width / 2 - 1.3),
      // Echte Querlage in Metern; p.side ist nur ein Vorzeichen
      across = (o) => (o.x - t.pts[o.ti].x) * Math.cos(t.pts[o.ti].angle) - (o.z - t.pts[o.ti].z) * Math.sin(t.pts[o.ti].angle), mine = across(p);
    let max = 99, shift = 0, care = false, line = goal;
    for (const oid in g.players) {
      const o = g.players[oid];
      if (o === p) continue;
      const dx = o.x - p.x, dz = o.z - p.z;
      if (dx * dx + dz * dz > 8100) continue;
      const human = !isBot(oid), q = t.pts[o.ti], f = dx * s + dz * c, l = dx * c - dz * s, side = Math.abs(l),
        // Strecke bis zum anderen, der Straße nach, und sein Tempo in Fahrtrichtung der Straße
        way = (((o.ti - p.ti) % n) + n + n / 2) % n - n / 2, ahead = way * t.step, vo = o.vx * Math.sin(q.angle) + o.vz * Math.cos(q.angle), vl = o.vx * Math.cos(q.angle) - o.vz * Math.sin(q.angle), close = V - vo;
      if (ahead > 3 && f > 0) {
        const slow = vo < 4, room = human ? 3.7 : 2.8;
        if (ahead > 10 + Math.max(0, close) * (human ? 2.8 : 2)) continue;
        const at = clamp(across(o) + vl * clamp((ahead - 4) / Math.max(close, 4), 0, 1), -t.width / 2, t.width / 2);
        if (human && slow) care = true;
        if (Math.abs(line - at) < room) {
          // Links oder rechts vorbei: die Seite, die auf die Straße passt und näher liegt; einmal gewählt, bleibt es dabei
          const L = R - at - room, Q = at - room + R, free = [L > -0.9, Q > -0.9];
          if (!(b.wayFor > 0)) b.way = free[0] && free[1] ? (mine > at ? 1 : -1) : free[0] || (!free[1] && L > Q) ? 1 : -1;
          b.wayFor = 0.6;
          line = clamp(at + b.way * room, -R, R);
        }
        // Solange die Spur noch nicht frei ist, rechtzeitig bremsen. Um Stehende wird langsam herumgefahren
        const tight = human ? 2.7 : 2.1, inWay = Math.abs(mine - at) < tight;
        if (slow && inWay && ahead < 6.8 && V < 1.5 && (b.boxed = (b.boxed || 0) + DT) > 0.5) (p.reverseFor = 1.7), (b.boxed = 0);
        if ((inWay || Math.abs(line - at) < tight) && close > 0)
          max = Math.min(max, Math.max(slow && ahead > (inWay ? 6.2 : 4.4) ? 4.5 : 0, Math.max(0, vo) + Math.sqrt(2 * (human ? 4.5 : 6.5) * Math.max(0, ahead - (human ? 7.5 : 5.2)))));
      } else if (Math.abs(f) < 4.8 && side < 3.4) shift += (l > 0 ? -1 : 1) * (3.4 - side) * (human ? 1.5 : 0.9);
      else if (human && f < 0 && f > -26 && vo > V - 1 && side < 4) {
        // Von hinten kommt ein Mensch: Platz machen und kurz vom Gas
        shift += (l > 0 ? -1 : 1) * 2.2;
        if (f > -16 && vo > V + 0.5) max = Math.min(max, Math.max(9, V * 0.94));
      }
    }
    b.wayFor = (b.wayFor || 0) - DT;
    b.sh = (b.sh || 0) + (clamp(line - goal + shift, -7, 7) - (b.sh || 0)) * DT * 4.5;
    const free = Math.max(R, Math.abs(goal));
    return { max, care, side: clamp(goal + b.sh, -free, free) };
  }
  function botControls(g, id, p) {
    const t = g.track, n = t.count, slot = Number(id.slice(4)) || 1,
      b = (p.bot ??= { on: 0, t: 0, calm: 0, wait: 0, ok: false, was: p.slip }),
      V = p.speed, dir = V > 4 ? Math.atan2(p.vx, p.vz) : p.heading,
      rate = V > 4 ? clamp(wrap(p.slip - b.was) / DT, -4, 4) : 0,
      ix = (d) => (p.ti + Math.round(d / t.step) + n) % n;
    b.was = p.slip;
    b.wait -= DT;
    b.clock = (b.clock || slot * 7) + DT;
    // Zielpunkt voraus. Jeder Bot hat seine eigene Linie, die langsam wandert, damit nie alle in einer Reihe fahren
    const i0 = ix(6 + V * BOT.look), q = t.pts[i0], L = t.line[i0], m = b.on ? 0.35 : 0.8, cq = Math.cos(q.angle), sq = Math.sin(q.angle),
      w = (((slot * 37) % 10) / 10 - 0.45) * 1.6 + (t.lot?.city ? 0 : Math.sin(b.clock * 0.23 + slot * 2.1) * (b.on ? 0.5 : 1)), lane = (L.x - q.x) * cq - (L.z - q.z) * sq,
      { max: polite, care, side } = manners(g, id, p, b, dir, lane * m + w),
      tx = q.x + cq * side, tz = q.z - sq * side,
      to = Math.atan2(tx - p.x, tz - p.z), err = wrap(to - dir),
      bend = (2 * Math.sin(clamp(err, -1.5, 1.5))) / Math.max(5, Math.hypot(tx - p.x, tz - p.z));
    let kc = 0, km = 1e-3, limit = 99;
    for (let s = 0; s < 24; s += 4) {
      const k = t.pts[ix(V * BOT.pre + s)].k;
      kc += k / 6;
      km = Math.max(km, Math.abs(k));
    }
    for (let s = 0; s < 90; s += 4) {
      const k = Math.max(Math.abs(t.pts[ix(s)].k), 1e-3);
      limit = Math.min(limit, Math.sqrt((BOT.a * 0.96) / k + 2 * BOT.brake * Math.max(0, s - 4)));
    }
    limit *= [0.9, 0.95, 1][g.level] * (1 - ((slot * 13) % 7) * 0.008);
    limit = Math.min(limit, polite);
    if (p.reverseFor > 0) return { axis: clamp(wrap(to - p.heading) * 3, -1, 1), throttle: -1, drift: false, tilt: 0, seq: 0 };

    if (!b.on && b.wait < 0 && !care && Math.abs(kc) > BOT.curve && V > 12.5 && V < Math.sqrt(BOT.a / km) * BOT.entry && Math.abs(p.slip) < 0.6)
      Object.assign(b, { on: Math.sign(kc), t: 0, calm: 0, ok: false });
    if (b.on) {
      b.t += DT;
      b.calm = b.on * (bend * 0.6 + kc * 0.4) < BOT.out ? b.calm + DT : 0;
      if (b.on * p.slip > 0.24) b.ok = true;
      if (b.calm > 0.18 || V < 9 || (!b.ok && b.t > 0.8) || (b.ok && b.t > 1 && b.on * p.slip < 0.06)) {
        b.on = 0;
        b.wait = b.ok ? 0.25 : 1.2;
      }
    }
    const late = V - polite;
    const out = (axis, throttle, drift) => (late > 1 ? ((throttle = Math.min(throttle, late > 3.5 ? -0.8 : 0)), (drift = drift && late < 3.5)) : 0,
      { axis: clamp(axis, -1, 1), throttle, drift: !!drift, tilt: 0, seq: 0 });
    if (b.on && !b.ok) return out(-b.on, 1, b.t > 0.06);
    if (b.on) {
      const over = V - Math.sqrt(BOT.a / Math.max(b.on * bend, 0.004)), angle = b.on * clamp(BOT.angle + over * BOT.over, 0.3, 0.95);
      return out((p.slip + rate * BOT.lead - angle) * BOT.gain, over > 3 ? 0.3 : over > 0 ? 0.65 : 1, over > 6 && Math.abs(p.slip) < 0.6);
    }
    if (Math.abs(p.slip) > 0.13 && V > 6) return out((p.slip + rate * BOT.lead) * 2.6, V > limit ? 0 : 0.6);
    const fast = V - limit;
    // Nach einem Drift weich lenken, sonst schwingt das Heck gleich in den nächsten
    const turn = p.link > 0 ? 0.68 : 1;
    return out(clamp(-err * 3 - wrap(to - p.heading) * 0.8, -turn, turn), fast > 1.5 ? -0.9 : fast > 0 ? 0.1 : 1);
  }

  function driver(g, slot, now, car) {
    return Object.assign(P.spawn(g.track, slot, car), {
      slot,
      resetAt: -1e5,
      resetUntil: now,
      resets: 0,
      hits: 0,
      hitAt: -1e5,
      lastSeq: 0,
      score: 0, // gesicherte Drift-Punkte
      chain: 0, // laufender Drift
      chainTime: 0,
      mult: 1,
      calm: 0,
      duo: 1, // Faktor fürs Tandem
      duoFor: 0,
      bank: 0, // zuletzt gesichert, für die Anzeige
      bankAt: -1e5,
      lostAt: -1e5,
      bestDrift: 0,
      stuck: 0,
      reverseFor: 0,
      dents: [], // Schäden, siehe drift-damage.js
      fresh: 0, // so viele Pakete lang schickt der Server die Schäden noch mit
      li: 1, // Schalter für Licht, Blinker, Blitzer, Hupe als Bits, siehe drift-tune.js
    });
  }

  const clearChain = (p) => {
    p.chain = p.chainTime = p.calm = 0;
    p.mult = 1;
  };
  function bankDrift(p, now) {
    const v = Math.round(p.chain * p.mult);
    if (v >= 50) {
      p.score += v;
      p.bank = v;
      p.bankAt = now;
      p.bestDrift = Math.max(p.bestDrift, v);
    }
    clearChain(p);
  }
  const sliding = (p) => Math.abs(p.slip) > 0.17 && Math.abs(p.slip) < 1.5 && p.speed > 7;
  /* Tandem: zwei Autos driften dicht beieinander in dieselbe Richtung. Je näher, desto mehr zählt der Drift: ×1,5 bis ×3.
     Kurz reißt die Verbindung nicht ab, damit ein Wechsel der Richtung mitzählt. */
  function tandem(g, id, p, dt, now) {
    p.duoFor = Math.max(0, p.duoFor - dt);
    if (sliding(p)) {
      let near = 99;
      for (const oid in g.players) {
        const o = g.players[oid];
        if (oid === id || !sliding(o) || now < o.resetUntil || (p.vx * o.vx + p.vz * o.vz) / (p.speed * o.speed) < 0.75) continue;
        near = Math.min(near, Math.hypot(o.x - p.x, o.z - p.z));
      }
      if (near < 13) {
        p.duo = near < 4.6 ? 3 : near < 7.5 ? 2 : 1.5;
        p.duoFor = 0.8;
      }
    }
    if (!p.duoFor || !p.chain) p.duo = 1;
  }
  function driftPoints(p, dt, now) {
    const a = Math.abs(p.slip);
    if (p.chain > 0 && (p.hit > 4.5 || (a > 1.6 && p.speed > 4))) {
      // Einschlag oder Dreher: Kette weg
      p.lostAt = now;
      return clearChain(p);
    }
    if (a > 0.19 && a < 1.4 && p.speed > 7 && p.off < 0.5) {
      p.calm = 0;
      p.chainTime += dt;
      p.chain += Math.min(1, a / 0.7) * p.speed * 9 * p.duo * dt;
      p.mult = Math.min(5, 1 + Math.floor(p.chainTime / 1.6) * 0.5);
      p.nitro = Math.min(1, p.nitro + dt * 0.085 * Math.min(1, a / 0.6) * (p.speed / 20));
    } else if (p.chain > 0) {
      // Kurze Pause für den Wechsel in die nächste Kurve bleibt in der Kette
      p.calm += dt;
      if (p.calm > 1.1) bankDrift(p, now);
    }
  }

  const mend = (p) => {
    p.dents = [];
    p.fresh = 12;
  };

  const game = {
    title: "GIG-DRIFT",
    icon: "02",
    seconds: 3600,
    category: "Skill",
    difficulty: "Racing",
    description: "Freies Driften mit echten JDM-Autos. Heck anreißen, gegenlenken, Winkel halten.",
    controls: "W A S D oder Pfeile · Leertaste Handbremse · Shift Nitro · W+S Burnout · R Kamera · T zurücksetzen · J reparieren",
    BOTS,
    BOT_CARS,
    MAX,
    isBot,
    botControls,
    trackOf,
    init(ids, startsAt, options = {}) {
      const s = options.settings?.drift || {},
        num = (v, a, b, d) => clamp(Math.round(Number.isFinite(Number(v ?? NaN)) ? Number(v) : d), a, b),
        // In der Stadt gehören die Straßen dem Verkehr, Bots gibt es nur auf den anderen Strecken
        city = trackOf(s.track).lot?.city,
        bots = city ? 0 : Math.min(num(s.bots, 0, 7, 0), MAX - ids.length),
        // Dieselbe Zahl bestimmt bei allen, wo heute Autos parken
        parked = city ? (Number.isInteger(options.seed) ? options.seed : (startsAt % 99991) + 1) : null,
        g = { track: PK.over(trackOf(s.track), parked ?? NaN), parked, level: num(s.level, 0, 2, 1), collisions: s.collisions !== false, damage: s.damage !== false, looks: options.looks || {}, startsAt, players: {} };
      const all = [...ids, ...Array.from({ length: bots }, (_, i) => "bot:" + (i + 1))];
      all.forEach((id, i) => (g.players[id] = driver(g, i, startsAt, carOf(id, g.looks[id]))));
      if (city && num(s.traffic, 0, 3, 2)) g.traffic = TR.create(city, num(s.traffic, 0, 3, 2), (startsAt % 99991) + 1);
      return g;
    },
    /* Mitten in der Session dazukommen: freier Platz, kurz ohne Berührung. Ist alles voll, geht ein Bot. */
    join(g, id, now, look) {
      if (g.players[id]) return true;
      const ids = Object.keys(g.players);
      if (ids.length >= MAX) {
        const bot = ids.filter(isBot).pop();
        if (!bot) return false;
        delete g.players[bot];
      }
      const used = new Set(Object.values(g.players).map((p) => p.slot));
      let slot = 0;
      while (used.has(slot)) slot++;
      g.players[id] = driver(g, slot, now + 3000, carOf(id, look));
      return true;
    },
    leave(g, id) {
      delete g.players[id];
    },
    // Endlich, weil GiG ein Ende erwartet; eine Stunde reicht zum Rumfahren
    duration: () => 3600,
    meta: (g) => ({ track: g.track.id, parked: g.parked, level: g.level, collisions: g.collisions, damage: g.damage, looks: g.looks }),
    input(g, id, input, now) {
      const p = g.players[id];
      if (p && input.action === "lights" && Number.isInteger(input.value) && input.value >= 0 && input.value < 128) {
        p.li = input.value;
        return true;
      }
      if (p && input.action === "repair") {
        if (p.dents.length) mend(p);
        return true;
      }
      if (!p || input.action !== "reset" || now < g.startsAt || now - p.resetAt < 1500) return false;
      // Auf offenen Karten bleibt man, wo man ist, gerade zur nächsten Himmelsrichtung; sonst zurück auf die Strecke
      const q = g.track.lot ? { x: p.x, z: p.z, angle: Math.round(p.heading / (Math.PI / 2)) * (Math.PI / 2) } : g.track.pts[p.ti];
      Object.assign(p, {
        x: q.x, z: q.z, heading: q.angle, vx: 0, vz: 0, yaw: 0, steer: 0, wheel: 0, gear: 1, ax: 0, ay: 0, speed: 0, slip: 0, drifting: 0, loose: 0, link: 0, don: 0,
        resetAt: now, resetUntil: now + 1500, stuck: 0, reverseFor: 0, bot: undefined,
      });
      clearChain(p);
      p.resets++;
      return true;
    },
    tick(g, dt, now, r) {
      const on = [];
      for (const [id, p] of Object.entries(g.players)) {
        const bot = isBot(id);
        if (!bot && !r.connected.has(id)) continue;
        const c = bot ? botControls(g, id, p) : r.controls[id] || NO_INPUT;
        P.stepCar(p, c, dt, g.track, now);
        if (!bot) p.lastSeq = c.seq || 0;
        else {
          p.reverseFor = Math.max(0, p.reverseFor - dt);
          p.stuck = p.speed < 2 && !p.reverseFor ? p.stuck + dt : Math.max(0, p.stuck - dt);
          if (p.stuck > 1.2) {
            if (p.unstick && now - p.unstick < 9000) game.input(g, id, { action: "reset" }, now);
            else p.reverseFor = 1.1;
            p.unstick = now;
            p.stuck = 0;
          }
        }
        if (p.hit > 2) (p.hits++, (p.hitAt = now));
        tandem(g, id, p, dt, now);
        driftPoints(p, dt, now);
        if (now >= p.resetUntil) on.push(p);
      }
      if (g.traffic) {
        TR.step(g.traffic, dt, Object.values(g.players));
        for (const p of on)
          for (const c of g.traffic.cars) {
            const v = TR.touch(p, c, true);
            if (v > 2) (p.hits++, (p.hitAt = now), (p.hit = Math.max(p.hit, v)));
          }
      }
      if (g.collisions)
        for (let i = 0; i < on.length; i++)
          for (let j = i + 1; j < on.length; j++) P.collide(on[i], on[j]);
      if (g.damage)
        for (const p of Object.values(g.players)) {
          if (!p.knock) continue;
          const now = DMG.add(p.dents, p.knock);
          p.knock = null;
          if (now !== p.dents) (p.dents = now), (p.fresh = 12);
        }
      return false;
    },
    view(g) {
      // Schäden ändern sich selten: gleich nach einem Treffer, sonst nur ab und zu für alle, die dazukommen
      const all = (g.shown = (g.shown || 0) + 1) % 20 === 1, players = {},
        r2 = (v) => Math.round(v * 100) / 100,
        r4 = (v) => Math.round(v * 1e4) / 1e4;
      for (const [id, p] of Object.entries(g.players)) {
        players[id] = {
          car: p.car, x: r4(p.x), z: r4(p.z), heading: r4(p.heading), vx: r4(p.vx), vz: r4(p.vz), yaw: r4(p.yaw), steer: r4(p.steer), wheel: r2(p.wheel),
          gear: p.gear, rpm: Math.round(p.rpm), ax: r2(p.ax), ay: r2(p.ay), speed: r2(p.speed), slip: r4(p.slip), drifting: r2(p.drifting), spin: r2(p.spin),
          off: r2(p.off), brake: r2(p.brake), nitro: r4(p.nitro), boosting: r2(p.boosting), shiftAt: p.shiftAt, ti: p.ti, loose: r2(p.loose), link: r2(p.link), side: p.side, don: r4(p.don),
          li: p.li, slot: p.slot, resetAt: p.resetAt, hitAt: p.hitAt, lastSeq: p.lastSeq,
          score: p.score, chain: Math.round(p.chain), mult: p.mult, duo: p.duo, bank: p.bank, bankAt: p.bankAt, lostAt: p.lostAt, bestDrift: p.bestDrift,
          ...((all || p.fresh > 0) && { dents: p.dents }),
        };
        if (p.fresh > 0) p.fresh--;
      }
      // Verkehr reicht seltener: dazwischen rollt er im Browser auf seiner Spur weiter
      const traffic = g.traffic && (g.sent = (g.sent || 0) + 1) % 3 === 1 ? TR.pack(g.traffic) : undefined;
      return traffic ? { players, traffic } : { players };
    },
    score: (g, id) => Math.round(g.players[id].score + g.players[id].chain * g.players[id].mult),
    detail: (g, id) => "Bester Drift " + g.players[id].bestDrift.toLocaleString("de-DE"),
  };
  return game;
});
