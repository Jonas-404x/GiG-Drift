# GiG Drift: gemeinsames GiG-Konto

GiG-Drift bleibt ein eigenstaendiger Dienst. Anmeldung, E-Mail-Bestaetigung, Passwort-Reset und die einzige Kontodatenbank bleiben bei GiG Games. Das Drift-Backend leitet nur die freigegebenen Konto-APIs weiter. Kein neues Firebase-Projekt, kein Supabase-Key und kein privater Firebase-Schluessel fuer Drift erforderlich.

## Deployment

1. Zuerst Minigames aktualisieren und auf Render deployen. Der neue Endpunkt /api/drift speichert Fahrzeug-Setups und private Bestleistungen in gigDriftProfiles/{uid}. Die bestehenden Firestore-Regeln bleiben gesperrt. Keine neue Collection manuell erstellen.
2. In Firebase Authentication / Authorized domains die tatsaechliche Domain des GiG-Drift-Dienstes eintragen (nur Hostname, ohne https://). Fuer lokale Entwicklung localhost eintragen.
3. GiG-Drift auf Render deployen: main, Root Directory leer, npm ci --omit=dev, npm start, Health Check /health. Optional GIG_ACCOUNT_URL auf den HTTPS-Ursprung von GiG Games setzen. Standard: https://gig-games.onrender.com
4. Mit einem vorhandenen verifizierten Testkonto anmelden, eine Konfiguration speichern, abmelden und auf einem zweiten Browser anmelden. Registrierung und Reset mit einer eigenen Testadresse pruefen.

Anmeldung kann bereits gegen das aktuelle GiG Games getestet werden. Falls /api/drift dort noch nicht vorhanden ist, meldet Drift die fehlende Cloud-Garage; Aenderungen werden lokal im Konto-Outbox gespeichert und von selbst erneut gesendet, in wachsenden Abstaenden.

Die Browser-Anmeldesitzungen sind getrennt nach Website; dieselben Zugangsdaten funktionieren auf beiden. Ein automatischer domain-uebergreifender Login ist nicht implementiert.
Private lokale Bestleistungen sind keine verifizierten Ranglistenwerte. Keine Coins und kein Shop.
Beim allerersten Anmelden eines Kontos in GiG Drift zieht die Garage vom Geraet mit um. Danach gilt die Garage aus dem Konto.

## Fahrstatistik

Jedes Geraet fuehrt eigene Zaehler, die nur wachsen, und schickt sie als `stats` an POST /api/drift:

`{ dev, t, d, z, p, n, top, cars: { id: { t, d, z } }, tracks: { id: sekunden } }`

`dev` ist eine zufaellige Kennung aus 10 Zeichen, t Sekunden, d Meter, z Sekunden im Drift, p Punkte, n Runden, top m/s. GiG Games haelt je Geraet den groesseren Wert und antwortet mit `drift.stats = { dev: zaehler }`. Das Spiel zaehlt die Geraete zusammen. Mehrfaches Senden zaehlt deshalb nie doppelt. Aus den Punkten entsteht die Fahrerstufe, sie schaltet Lackarten frei (`PERKS` in `public/js/account.js`). Der Server prueft diese Freischaltung nicht, die Werte kommen vom Client.

`drift-tune.js` in GiG Games ist eine Kopie von `public/shared/drift-tune.js`. Neue Tuningteile muessen dort ebenfalls ankommen, sonst verwirft der Kontodienst sie beim Speichern.

