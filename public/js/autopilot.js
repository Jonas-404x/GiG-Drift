/* Nur für Tests: fährt menschliche Autos mit der Bot-Logik. In der Konsole: (await import("/js/autopilot.js")).start() */
export function start(D = window.GiGDrift) {
  const G = window.GiGDriftGame, read = D.input.read.bind(D.input);
  D.input.read = (device, dt) => {
    const c = read(device, dt), S = D.race?.session;
    if (!S || S.now() < S.startsAt) return c;
    const id = Object.keys(D.race.devices).find((k) => D.race.devices[k] === device) || S.humans[0], p = S.online ? S.cars.get(id) : S.info(id);
    if (!p) return c;
    p.reverseFor ??= 0;
    return { ...c, ...G.botControls({ track: S.track, level: 2 }, "bot:1", p) };
  };
}
/* Bildzeiten über n Bilder: Mittel, 95-%-Wert, reine Rechenzeit */
export async function measure(n = 180, D = window.GiGDrift) {
  const t = [], cpu = [], f = D.race.frame.bind(D.race);
  D.race.frame = (dt) => {
    const a = performance.now();
    f(dt);
    cpu.push(performance.now() - a);
  };
  let last = await new Promise(requestAnimationFrame);
  while (t.length < n) {
    const now = await new Promise(requestAnimationFrame);
    t.push(now - last);
    last = now;
  }
  delete D.race.frame;
  const s = (a, q) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * q)].toFixed(1);
  return { p50: s(t, 0.5), p95: s(t, 0.95), cpu50: s(cpu, 0.5), cpu95: s(cpu, 0.95), calls: D.gfx.renderer.info.render.calls, tris: D.gfx.renderer.info.render.triangles, scale: D.gfx.scale };
}
