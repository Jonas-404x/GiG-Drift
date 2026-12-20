# GIG-DRIFT

Freies JDM-Driften im Browser, ohne Ziel und ohne Runden: allein mit Bots, in der offenen Stadt mit Verkehr, Splitscreen für 2–4, online mit Lobby-Code, auch zu zweit bis viert an einem PC. Einsteigen geht auch mitten in der Fahrt. In der Garage lassen sich die Autos drehen, heranzoomen, öffnen, von innen ansehen und anpassen: Felgen, Höhe, Sturz, Spur, Lack für alle, Designs, Unterboden und Blitzer, je nach Auto dazu Anbauteile und Kennzeichen.

## Starten

```powershell
npm install
npm start
```

Danach http://localhost:8095 öffnen (anderer Port: Umgebungsvariable `PORT`). Freunde im selben Netz nutzen die IP des Rechners, weiter weg braucht es einen gehosteten Server (siehe „Online stellen“). Über eine reine IP-Adresse ohne https läuft ein einfacherer Motorklang, weil Browser den Audio-Thread dort sperren.

## Steuerung

| | Solo / Online | Splitscreen Spieler 1 | Splitscreen Spieler 2 | Gamepad |
|---|---|---|---|---|
| Fahren | WASD oder Pfeile | WASD | Pfeile | Stick, RT / LT |
| Handbremse | Leertaste | Leertaste | Strg rechts | A / RB |
| Nitro | Shift | Shift links | Shift rechts | X / LB |
| Kamera zentrieren | R | R | Num 3 | rechter Stick drücken |
| Kamera wechseln | C | C | P | B |
| Auto zurücksetzen | T | T | Rücktaste | Y |
| Licht, Fernlicht | L, K | L, K | Num 9, Num − | Steuerkreuz unten |
| Blinker links, rechts, beide | Q, E, X | Q, E, X | Num 4, 6, 8 | |
| Blitzer | F | F | Num 7 | Steuerkreuz oben |
| Unterboden, Hupe | N, G | N, G | Num ×, Num + | |
| Reparieren | J | J | Num ÷ | Y halten |
| Fotomodus | O | O | | |
| Karte mit Routen | M | M | | Back |
| Pause | Esc | Esc | Esc | Start |

Alle Tasten lassen sich unter Einstellungen, Steuerung neu belegen.

**Driften:** in die Kurve lenken, Handbremse kurz antippen, sofort gegenlenken und mit Gas und Lenkung den Winkel halten. Wer nicht gegenlenkt, dreht sich. Zu viel Gegenlenken wirft das Auto in den Drift zur anderen Seite. Wer quer fährt, lädt Nitro.

**Tandem:** Driften zwei Autos dicht beieinander in dieselbe Richtung, zählt der Drift mehr: unter 13 m ×1,5, unter 7,5 m ×2, unter 4,6 m ×3. Das gilt auch mit Bots.

**Schaden:** Blech verbeult dort, wo es trifft, dazu Kratzer, Risse im Glas, schiefe Räder, tote Lampen und lose Klappen. Fahren lässt sich das Auto wie vorher. `J` repariert sofort. Abschalten: Schadensmodell in den Einstellungen der Runde. Verkehr und parkende Autos verformen sich nicht.

**Fotomodus:** `O` oder im Pausenmenü. Allein steht die Zeit still, online hält nur das eigene Auto. Maus dreht, `W A S D` bewegt, `Q` und `E` ändern die Höhe, `H` blendet die Bedienung aus, `Enter` speichert.

**Burnout:** Gas und Bremse zugleich halten. Mit Lenkung schwenkt das Heck um die Vorderräder.

**Uhrzeit:** im Pausenmenü oder unter Einstellungen frei wählbar. Laternen, Schilder und Fenster gehen abends von selbst an. Sie gilt nur für das eigene Bild.

**Grafik:** Hoch, Mittel, Niedrig und Potato. Alle Stufen zeigen dieselben Autoformen, gespart wird an Texturen, Spiegelungen, Schatten und Auflösung. Potato ist für sehr schwache Rechner gedacht.

**Kamera:** rechte Maustaste halten und ziehen, mit dem Mausrad zoomen. Beim Weiterfahren kehrt sie von selbst zurück, `R` zentriert sofort. `C` wechselt zwischen Nah, Weit, Haube und Cockpit. Am Gamepad übernimmt der rechte Stick.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `public/shared/drift-physics.js` | Fahrphysik und Strecken, läuft in Browser und Node |
| `public/shared/drift-game.js` | Regeln, Bots, Punkte (Format der GiG-Spiele) |
| `public/shared/midori.js` | Midori City: Straßen, Höhen, Häuser, Kollision (Karte `midori-2.0`) |
| `public/shared/drift-traffic.js`, `midori-net.js` | Verkehr in der Stadt und sein Straßennetz (gepackt mit `scripts/pack-net.cjs`) |
| `public/shared/drift-tune.js` | Was sich am Auto einstellen lässt, geprüft in Browser und Server |
| `public/shared/drift-parked.js` | Parkende Autos: welche Stellplätze heute belegt sind, samt Kollision |
| `public/shared/drift-damage.js` | Schaden: wo und wie tief ein Auto verbeult ist, gleich auf Server und Client |
| `server.js` | Lobby und rechnender Server (60 Takte/s, 20 Zustände/s) |
| `public/js/race.js` | Fahrt: Welt, Autos, Kameras, Anzeige, Ton |
| `public/js/crash.js` | Verbeultes Blech, Kratzer, Glas, Trümmer und Reparatur |
| `public/js/photo.js` | Fotomodus |
| `public/js/traffic.js` | Zeichnet die Verkehrsautos, je Modell gesammelt |
| `public/js/parked.js` | Zeichnet die parkenden Tuning-Autos |
| `public/js/shop.js`, `zone.js` | Werkstatt Kita Works: Umbau in der laufenden Fahrt |
| `public/js/city.js`, `coast.js`, `midori-*.js` | Aussehen der Stadt |
| `public/js/cityglow.js` | Abendlicht der Stadt: Laternen, Läden, Fuji und Meer nach Uhrzeit |
| `public/js/session.js` | Lokale und Online-Sitzung mit Vorhersage |
| `public/js/main.js` | Menü der eigenständigen Version |
| `public/js/garage.js` | Garage: Kamera, Klappen, Innenraum, Autowechsel, Vorschaubilder |
| `public/js/tuning.js` | Bedienelemente fürs Anpassen |
| `public/js/options.js` | Einstellungen mit Standardwerten, Quellenangaben |
| `public/js/car.js`, `dice.js`, `decals.js` | Auto samt Tuning, Würfel am Spiegel, gezeichnete Texturen |
| `public/js/motor-worklet.js`, `motors.js` | Motor- und Reifenklang, Motordaten je Auto |
| `public/js/engine-audio.js` | Tonsystem und einfacher Ersatzklang |
| `public/js/yard.js`, `world.js` | Hafenplatz, Neon Bay und Pass |
| `public/js/sky.js` | Tageszeiten: Himmel, Sonne, Dunst, Laternen |
| `public/js/map.js`, `trail.js` | Große Karte, Minimap, Routen und Wegpfeile. Das Kartenbild entsteht beim Laden aus den Streckendaten, passt also auch nach Änderungen an der Stadt |
| `public/js/clouds.js`, `glass.js` | Ziehende Wolken, spiegelnde Fenster |
| `public/js/ao.js` | Nur auf Hoch: Schatten in Ecken, Spiegelungen auf nassem Asphalt |
| `public/js/cheap.js` | Billige Materialien für Potato |
| `public/js/backdrop.js` | Nachtkulisse hinter Menü und Garage |
| `public/js/account.js`, `stats.js` | GiG-Konto und Fahrstatistik, siehe [ACCOUNT-INTEGRATION.md](ACCOUNT-INTEGRATION.md) |
| `account-proxy.js` | Reicht Kontoanfragen an GiG Games weiter |
| `public/js/cones.js` | Umfahrbare Pylonen |
| `public/js/music.js` | Menümusik (Drift-Phonk), live erzeugt |
| `public/js/livery.js` | Designs mit erfundenen Marken |
| `public/js/nivo.js` | Anzeige für den Nivo Client unten links im Hauptmenü |
| `public/audio/` | Aufnahmen und Quellen ([CREDITS.md](public/audio/CREDITS.md)) |
| `public/models/` | Autos und Quellen ([CREDITS.md](public/models/CREDITS.md)) |
| `blender/` | Skript, das geladene Modelle aufbereitet |
| `tests/` | `npm test`; `node tests/mate.js CODE` schickt einen zweiten Fahrer in eine Lobby, `node tests/mate.js CODE http://localhost:8095 2` gleich zwei an einem PC |

Start ohne Menü: `/?start=solo&track=yard&bots=5&level=1` oder `/?start=solo&track=city&traffic=3`

## Verkehr und Bots

In Midori City fahren keine Bots, sondern gewöhnliche Autos. Der Host stellt die Menge ein: Aus, Wenig, Normal, Viel. Sie folgen festen Spuren mit Linksverkehr, halten Abstand, reservieren Kreuzungen, weichen Fahrern aus und finden nach einem Stoß zurück. Ein Auto ist nur eine Stelle auf seiner Spur, deshalb bleibt das Netzpaket klein.

Auf den anderen Strecken fahren Bots. Sie lassen Menschen Platz, überholen mit Abstand, bremsen hinter ihnen und machen nach hinten frei (`manners` in `drift-game.js`).

Modelle für den Verkehr: `blender/prepare_traffic.py`, danach für den Kei-Truck `blender/debadge_kei.py`.

## Online zu mehreren an einem PC

Unter Online oder in der Lobby die Spieler an diesem PC einstellen (1 bis 4). Eine Verbindung trägt dann mehrere Fahrer: der erste heißt wie die Verbindung, die übrigen `#2` bis `#4`. Eingaben aller Fahrer gehen in einem Paket, der Browser rechnet alle eigenen Autos voraus. Eine Lobby hat acht Plätze für Autos, egal auf wie viele PCs sie verteilt sind.

## Kita Works und parkende Autos

In Midori City in die Halle fahren und auf der Arbeitszone anhalten: `E` (Splitscreen rechts `Enter`, Gamepad `Y`) öffnet den Umbau am eigenen Auto. Erst Speichern übernimmt ihn, für die Mitspieler und für das Konto. Abbrechen stellt alles zurück.

Parkende Autos stehen auf den Plätzen, die die Karte mit `parkedSuggested` vorschlägt. Welche belegt sind, folgt aus einer Zahl der Runde (`meta.parked`), also bei allen gleich. Die Kartendateien bleiben dafür unverändert.

## Online stellen (Render)

Der Ordner `gig-drift` ist ein eigenes Repo. New, Web Service, Repo wählen und eintragen:

| Feld | Wert |
|---|---|
| Name | `gig-drift` |
| Language | `Node` |
| Region | Frankfurt |
| Root Directory | leer |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm start` |
| Compute | Free |
| Advanced, Health Check Path | `/health` |

Umgebungsvariablen sind nicht nötig, `PORT` setzt Render selbst. `render.yaml` enthält dieselben Werte für den Weg über Blueprints. Lobbys liegen nur im Speicher: bei Neustart oder Schlaf sind sie weg.

## Auto hinzufügen

1. Modell als `.glb` laden, Lizenz prüfen und in `public/models/CREDITS.md` eintragen.
2. In `blender/cars.json` einen Eintrag anlegen: welche Materialien Lack, Glas, Reifen sind und welche Objekte zu Türen, Haube und Rädern gehören.
3. Aufbereiten, das schreibt `<id>.glb`, `<id>_low.glb` (gleiche Form, kleine Texturen), `<id>_far.glb` (für Autos in der Ferne) und `<id>.json`:

```sh
blender -b --factory-startup --python-exit-code 1 --python blender/prepare_car.py -- <id> <quelle.glb> public/models
```

4. `CARS` in `drift-physics.js` ergänzen, dazu `DEFAULT` und `LAMPS` in `car.js`, `EYES` in `car.js`, die Rohrenden `PIPES` in `fx.js`, die Instrumente in `dash.js`, der Motor in `motors.js`, Eintrag in `WHEELS` in `drift-tune.js`.

Ideen für die Karte samt Schnittstelle: siehe [docs/lebendige-stadt.md](docs/lebendige-stadt.md).

Übernahme in GiG Games: siehe [INTEGRATION.md](INTEGRATION.md).
