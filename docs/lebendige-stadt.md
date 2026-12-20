# Auftrag für ChatGPT: Midori City lebendiger machen

Du hast die Karte „Midori City“ für GiG Drift gebaut. Sie läuft im Spiel. Jetzt soll sie leben: Menschen, Züge, Lichter, Treffpunkte, Dinge zum Umfahren. Claude baut dein Ergebnis danach ein.

Aktueller Stand: https://github.com/Jonas-404x/GiG-Drift. Bitte immer den neuesten Stand von dort nehmen, deine alten Kartendateien sind überholt. Claude hat seitdem einige Schilder und die Werkstatt korrigiert.

## Was gebaut werden soll

Reihenfolge nach Wirkung. Lieber die ersten fünf Punkte richtig gut als alle halb. Nach jedem Punkt kann abgegeben werden.

1. **Hochbahn.** Ein Viadukt quer durch die Stadt mit einem Zug aus vier Wagen, der alle 60 bis 90 Sekunden durchfährt, nachts mit hellen Fenstern. Dazu ein Bahnhof mit Treppe, Dach und Uhr. Stützen nur neben der Straße. Die Durchfahrt darunter muss mindestens 5,5 m hoch sein.
2. **Autotreffen am Daikoku-Parkplatz** (`lot` mit der Kennung `meet`). Imbisswagen mit Vordach und Licht, Klapptische, Lichterketten zwischen den Masten, Boxen mit kleinem Lichtspiel, Menschen in Gruppen. Die Parkplätze selbst bleiben frei, dort stellt das Spiel Autos hin.
3. **Menschen.** Einfache, gut proportionierte Figuren in 6 bis 8 Varianten: stehen, sitzen, Handy halten, filmen, winken. Nur auf Gehwegen, Plätzen und an Treffpunkten, nie auf der Fahrbahn. Sie weichen nicht aus und haben keine Kollision, stehen also hinter Geländern, Pfosten oder mindestens 2,5 m vom Bordstein weg. Kleine Bewegung im Shader oder über Instanzen, keine Skelette.
4. **Einkaufsstraße (Yokocho).** Eine Gasse im Viertel der Izakaya-Häuser: Laternenreihen, Stoffvorhänge, dampfende Küchenfenster, Fahrräder, Getränkeautomaten, Kisten, Kabel zwischen den Häusern. Abends die schönste Ecke der Stadt.
5. **Drift-Orte mit Anlass.**
   - Baustelle: gesperrter Bogen mit Baken, Blinklichtern und Schotterhaufen als Slalom.
   - Parkhaus mit drei befahrbaren Ebenen und Spiralrampe. Das geht nur nach Absprache, siehe „Höhen“.
   - Hafen: enge Gassen zwischen Containern, dazu ein Portalkran, dessen Laufkatze sich langsam bewegt.
   - Pass: Aussichtspunkt mit Zuschauern an der schönsten Kurve, Streckenposten-Häuschen, reflektierende Pfeile.
6. **Wahrzeichen.** Riesenrad am Wasser, nachts mit laufendem Lichtmuster. Große Videowand an der Hauptkreuzung mit drei wechselnden Bildern. Alle Namen und Werbebilder erfunden, keine echten Marken.
7. **Ampeln, die schalten.** Heute leuchten sie dauerhaft gelb. Grün, Gelb, Rot im festen Takt aus der Uhrzeit des Spiels, nur fürs Auge.
8. **Wasser und Himmel.** Fischerboote mit Positionslichtern, ein Frachter am Horizont, Möwen am Hafen, ein Hubschrauber mit Suchlicht, ein Flugzeug mit Blinklicht, selten ein Feuerwerk über der Bucht.
9. **Jahreszeit und Wetter am Boden.** Kirschblüten, die über die Straße treiben und hinter Autos aufwirbeln, Dampf aus Gullideckeln bei Nacht, Laub am Pass.
10. **Umfahrbares.** Nur die Standorte liefern, siehe unten: Pylonen, Pappkartons, Mülltonnen, Plastikstühle, Werbeaufsteller.
11. **Versteckte Sammelpunkte.** 20 Standorte für kleine Daruma-Figuren an Stellen, die man nur beim Erkunden findet. Als Liste mit Koordinaten und Hinweis.

## Was du ablieferst

Ein ZIP mit genau diesen Dateien. Die vorhandenen Kartendateien bitte **nicht** ändern; fällt dir dort ein Fehler auf, schreib ihn in `NOTIZEN.md`.

| Datei | Inhalt |
|---|---|
| `public/shared/midori-life.js` | Nur Daten: feste Hindernisse und Standorte. Läuft auch auf dem Server, also ohne Three.js, ohne `window`-Zugriffe beim Laden, ohne `Math.random` |
| `public/js/midori-life.js` | Aussehen und Bewegung |
| `tests/midori-life.test.cjs` | Die Prüfungen aus dem Abschnitt „Selbst prüfen“ |
| `NOTIZEN.md` | Was wo steht (Koordinaten), was bewusst fehlt, gefundene Fehler |

### Form der Daten

```js
/* public/shared/midori-life.js: gleiche Hülle wie drift-parked.js */
solids: [{ id, x, z, tx, tz, w, d }]   // Rechtecke: w und d sind HALBE Maße, (tx, tz) ist die Richtung der Breite, Länge 1
rounds: [{ id, x, z, r }]              // Masten, Stützen, Poller
loose:  [{ id, kind, x, z, a }]        // Umfahrbares: kind = cone | box | bin | chair | board, a = Drehung
finds:  [{ id, x, y, z, hint }]        // Sammelpunkte
```

Die Höhe des Bodens kommt nie aus der Datei, sondern immer aus der Karte.

### Form des Aussehens

```js
/* public/js/midori-life.js */
export function buildLife({ c, data, add, root, inst, anim, q, frame, tile, beam, Quads }) { … }
```

| Wert | Bedeutung |
|---|---|
| `c` | Die Stadt: `c.surfaceHeight(x, z)` für die sichtbare Oberfläche, `c.field(x, z).d` für den Abstand zur Straße (negativ heißt auf der Fahrbahn), dazu `c.plots`, `c.props`, `c.lots`, `c.streets`, `c.parkingSlots` |
| `frame(p)` | Gibt `pt(u, y, v)` und `box(puffer, u, y, v, b, h, t, farbe)` in den Koordinaten eines Grundstücks. Die Straßenseite liegt bei negativem `v` |
| `tile(x, z)` | Sammelpuffer der Kachel: `wall`, `basic`, `detail`, `light`, `glass`, `sign`, `vertical`. Alles Feste gehört hier hinein, dann kostet es keinen eigenen Zeichenaufruf |
| `inst(geo, mat, liste, (eintrag, objekt) => …)` | Viele gleiche Dinge auf einmal (Menschen, Stühle, Laternen) |
| `anim.push((t, kamera) => …)` | Läuft in jedem Bild, `t` in Sekunden |
| `q` | Grafikstufe: 0 niedrig und Potato, 1 mittel, 2 hoch |

Vorbilder für den Stil: `midori-public.js`, `midori-workshop.js`, `midori-signs.js`.

## Regeln, die beim letzten Mal gefehlt haben

1. **Schilder lesbar herum.** Bei `quad(a, b, c, d)` zeigt die Vorderseite dorthin, von wo aus die Ecken gegen den Uhrzeigersinn laufen. Die Tafel von Kita Works war falsch herum gewickelt und deshalb spiegelverkehrt. Jede Schrift muss von der Straße aus lesbar sein.
2. **Nichts verdecken.** Zwei Schilder steckten in der Wand. Mindestens 5 cm Abstand vor jeder Fläche, sonst flimmert es.
3. **Höhe ist eine Zahl.** Einmal stand `true` an der Stelle der Höhe und das Netz war unsichtbar. Alle Werte müssen endlich sein.
4. **Fahrbahn bleibt frei.** Keine festen Hindernisse auf Fahrbahn, Einfahrten, Parkplätzen, deren Gassen und im Umkreis von 12 m um Startplätze. `c.contact(x, z, 1.2, push)` zeigt, ob schon etwas steht.
5. **Höhen.** Das Spiel kennt an jeder Stelle genau eine Bodenhöhe. Man kann also nicht gleichzeitig auf und unter einer Brücke fahren. Das Parkhaus braucht deshalb vorher eine Lösung mit Claude. Bitte erst Skizze und Maße in `NOTIZEN.md`, noch nicht bauen.
6. **Gleiche Welt für alle.** Online müssen alle dasselbe sehen. Also feste Startzahl für Zufall (`rng` aus `world.js`) und Bewegung nur aus `t` berechnen, nichts aufaddieren.
7. **Nicht ruckeln.** In `anim` nichts anlegen, keine neuen Vektoren, keine Suche über lange Listen in jedem Bild.

## Grenzen für die Leistung

| | Hoch | Mittel | Niedrig, Potato |
|---|---|---|---|
| Zusätzliche Dreiecke | 250.000 | 130.000 | 50.000 |
| Zusätzliche Zeichenaufrufe | 45 | 30 | 15 |
| Neue Lichtquellen | 2 | 0 | 0 |
| Neue Texturen | 4 zu je 1024 | 3 zu je 1024 | 2 zu je 512 |

- Leuchtendes kommt in den Puffer `light` oder bekommt ein `MeshBasicMaterial`, keine echte Lichtquelle.
- Menschen und Kleinkram ab 150 m Entfernung ausblenden.
- Auf Niedrig entfallen Menschen in der Ferne, Möwen, Blüten und Dampf.

## Stil

Japanische Stadt am Abend, warm und etwas rau, nicht Cyberpunk. Gedeckte Farben, dazu wenige kräftige Lichter in Orange, Rot und Türkis. Materialien matt, Kanten abgesetzt, nichts reines Weiß oder Schwarz. Schrift auf Japanisch und Englisch, alles frei erfunden.

## Selbst prüfen

Der Test lädt `drift-physics.js` und `midori-life.js` in Node und prüft:

- alle Zahlen endlich, Kennungen eindeutig, Richtungen Länge 1
- kein Hindernis auf Fahrbahn, Einfahrt, Parkplatz oder in einem Haus
- unter dem Viadukt überall mindestens 5,5 m frei
- zweimal laden ergibt genau dieselben Daten
- Dreiecke und Zeichenaufrufe unter den Grenzen oben

`tests/midori-scene.test.cjs` zeigt, wie die Stadt ohne Browser gebaut und gezählt wird. `npm test` und `node --test tests/*.test.cjs` müssen weiter fehlerfrei laufen.

Schick zum Schluss bitte vier Bilder mit: Hochbahn bei Tag, Treffen bei Nacht, Einkaufsstraße bei Nacht, Pass bei Sonnenuntergang.
