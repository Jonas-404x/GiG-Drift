# GIG-DRIFT in GiG Games übernehmen

Das Spiel bringt kein Menü mit, wenn GiG es startet: GiG liefert Lobby, Einstellungen und Ergebnis, hier kommen nur Regeln (`drift-game.js`) und Darstellung (`race.js`) zum Einsatz. Beschrieben ist der Stand von GiG vom Dezember 2026. Der Einbau ist noch nicht ausprobiert: GiG selbst wurde dafür nicht verändert.

## 1. Dateien kopieren

| Von hier | Nach GiG |
|---|---|
| `public/shared/*.js` | `public/drift/shared/` |
| `public/js/` ohne `main.js`, `tuning.js`, `options.js`, `bench.js`, `music.js`, `net.js`, `autopilot.js`, `account.js`, `stats.js` (`garage.js` und `backdrop.js` müssen mit, die Werkstatt nutzt deren Kamerafahrten) | `public/drift/js/` |
| `public/models/` samt `CREDITS.md` (Namensnennung ist Pflicht) | `public/drift/models/` |
| `node_modules/three/examples/jsm` (nur `postprocessing/`, `shaders/`, `loaders/GLTFLoader.js`, `loaders/DRACOLoader.js`, `libs/draco/gltf/`, `utils/BufferGeometryUtils.js`, `math/`) | `public/vendor/three-addons/` |
| Abschnitt „Anzeige beim Fahren“ aus `public/css/style.css` (ab `.view`), dazu `#touch` | eigene Datei `public/drift/drift.css` |

Die Schriften (IBM Plex) hat GiG schon. Beide Projekte nutzen three r180.

## 2. Server (`server.js` von GiG)

- `GAMES` ergänzen: `drift: require("./public/drift/shared/drift-game.js")`, dazu `"drift"` in `ORDER`.
- `DEFAULT_SETTINGS.drift = { track: "yard", bots: 3, level: 1, traffic: 2, collisions: true, damage: true }`.
- Im `settings`-Ereignis die Felder prüfen. Vorlage: `cleanSettings` in `server.js` hier.
- `controls` braucht nichts Neues: genutzt werden `axis`, `throttle`, `drift`, `tilt` (Nitro) und `seq`.
- `init`, `tick`, `input`, `view`, `score`, `detail`, `duration`, `meta` haben das GiG-Format. Bots heißen `bot:1` usw.; GiG erlaubt bisher 3, das Spiel kann 7. In der Stadt gibt es keine Bots, dafür `traffic` (0 bis 3); `view()` schickt ihn in jedem dritten Zustand mit.
- Lackfarben der Spieler: `options.looks = { [id]: { car, paint, rim } }` an `init` geben, sie stehen dann in `meta.looks`.
- Mehr am Auto: `look` darf alle Felder aus `BASE` in `drift-tune.js` tragen. Auf dem Server mit `GiGDriftTune.clean(look, car, vorher)` prüfen (Vorlage: `cleanLook`). Fehlende Felder bedeuten Serienzustand.
- Licht, Blinker, Blitzer, Hupe: Eingabe `{ action: "lights", value: 0…127 }`, die Bits stehen in `LIGHT`. GiG muss die Aktion an `input` durchreichen.
- Reparieren: Eingabe `{ action: "repair" }`, auch diese Aktion muss GiG durchreichen. Die Beulen kommen mit `view()`.
- Es gibt keinen Sieger und kein Ziel. GiG braucht ein Ende, deshalb liefert `duration` eine Stunde; `score` sind die Drift-Punkte.
- Burnout (Gas und Bremse zugleich) kommt als `throttle: 1, tilt: -1` an. GiG muss `tilt` deshalb von -1 bis 1 durchlassen.
- Später einsteigen: beim Beitritt `join(state, id, now)`, beim Verlassen `leave(state, id)` rufen und das Roster neu verschicken. Vorlage: `board` und `leave` in `server.js` hier.

## 3. Seite (`public/index.html` von GiG)

Vor allen Modulen:

```html
<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js","three/addons/":"/vendor/three-addons/"}}</script>
<script src="/drift/shared/drift-damage.js"></script>
<script src="/drift/shared/drift-physics.js"></script>
<script src="/drift/shared/drift-tune.js"></script>
<script src="/drift/shared/midori-net.js"></script>
<script src="/drift/shared/drift-traffic.js"></script>
<script src="/drift/shared/drift-parked.js"></script>
<script src="/drift/shared/drift-game.js"></script>
<link rel="stylesheet" href="/drift/drift.css">
```

## 4. Spiel starten (Client)

`S` ist `window.GiG.client`. Eintrag in `GAMES` (core.js) anlegen, `drift` in `BOT_GAMES` (lobby.js) und in `OWN_COUNTDOWN` (shell.js) aufnehmen, denn das Startzeichen kommt aus dem Spiel.

```js
const [{ Gfx }, { Race }, { Input }, { OnlineSession }] = await Promise.all(
  ["gfx", "race", "input", "session"].map((f) => import(`/drift/js/${f}.js`)));

const me = S.socket.id, looks = S.room.round.meta.looks || {};
const standard = { car: "s15", paint: "#eceae4", rim: "#dfe3e8" };
// Spielzeit ohne Pausen, wie gameNow() auf dem GiG-Server
const gameNow = () => {
  const t = S.serverNow(), p = S.room?.round?.pause;
  return p ? (p.at ?? t) - (p.total || 0) : t;
};
const net = { id: me, socket: S.socket, serverNow: gameNow, rtt: () => S.clock.rtt };
const room = { ...S.room, round: { ...S.room.round, roster: S.room.round.roster.map((p) => ({ ...p, look: looks[p.id] || standard })) } };

const gfx = new Gfx(canvas), input = new Input(), session = new OnlineSession(net, room);
input.active = true;
const race = new Race({ gfx, root: hudElement, session, input, devices: { [me]: "solo" }, base: "/drift/models/" });
await race.load();
let last = performance.now();
(function loop(t) {
  if (race.dead) return;
  requestAnimationFrame(loop);
  race.frame(Math.min(0.1, (t - last) / 1000));
  last = t;
})(last);
// Raum-Updates weiterreichen: session.room(S.room)
// Beim Verlassen: race.dispose(); input.dispose(); gfx.ro.disconnect(); gfx.renderer.dispose();
```

Große Karte: `race.onmap` aufrufen lassen, wenn sie aufgehen soll (Klick auf die Minimap), und für die Taste M auf die Aktion `map` aus `input.js` hören. Dann `new BigMap(race, onclose)` aus `map.js` öffnen; Vorlage ist `openMap` in `main.js`. Das Aussehen der Karte steht in `public/css/style.css` unter `#bigmap` und `.bm-*`. Ohne das läuft alles andere trotzdem, einschließlich Minimap und Pfeil zu Mitfahrern.

Werkstatt Kita Works: erscheint nur, wenn `onshop(n)` an `Race` übergeben wird. Vorlage sind `workshop` und `pickup` in `main.js`.

Fotomodus: `race.shoot(onclose)` öffnet ihn, Vorlage ist `shoot` in `main.js`. Das Aussehen steht in `style.css` unter `.shoot`.

Beim Einbau zu prüfen:

- Ton: vorher `audio.init()` nach einem Klick rufen. `motor-worklet.js` liegt neben `engine-audio.js` und braucht https oder localhost.
- `car.js` sucht den Draco-Decoder unter `/vendor/three/addons/libs/draco/gltf/`. Den Pfad an den Ort in GiG anpassen (nach Schritt 1: `/vendor/three-addons/libs/draco/gltf/`).
- Feldnamen gegen den dann aktuellen GiG-Code halten. Mit dem GiG-Quelltext abgeglichen (Dezember 2026): `S.clock.rtt`, `S.serverNow()`, `S.room.round.{id,startsAt,roster,meta,pause}`, `state` mit `roundId`, `serverNow`, `phase`, `data`, und `drift` als Boolean.
- `serverNow` in `state` ist bei GiG Spielzeit ohne Pausen. Deshalb `gameNow` oben.
- Eingaben gehen alle 33 ms raus, dazu sofort bei Tastenwechsel. Das GiG-Limit von 120 Nachrichten pro Sekunde und Verbindung reicht dafür.
- GiG kennt nach `playing` noch die Phase `ending` und räumt die Runde selbst ab. Das Ergebnis zeigt GiG.
- Einzelspieler in GiG läuft als Raum mit Bots ebenfalls über `OnlineSession`; Splitscreen gibt es nur über `LocalSession`.

## 5. Neue Tuning-Teile

Teile liegen als benannte Objekte in `public/models/<auto>_parts.glb` (S15: gebaut von `blender/s15_parts.py`). Ein neues Teil braucht einen Eintrag in `PARTS` in `drift-tune.js` und seinen Platz in `Car.fitParts`. Leistungswerte gehören nach `CARS` in `drift-physics.js`, sie gelten dann auf Server und Client gleich.
