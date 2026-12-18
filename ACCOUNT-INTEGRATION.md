# GiG Drift: gemeinsames GiG-Konto

GiG-Drift bleibt ein eigenstaendiger Dienst. Anmeldung, E-Mail-Bestaetigung, Passwort-Reset und die einzige Kontodatenbank bleiben bei GiG Games. Das Drift-Backend leitet nur die freigegebenen Konto-APIs weiter. Kein neues Firebase-Projekt, kein Supabase-Key und kein privater Firebase-Schluessel fuer Drift erforderlich.

## Deployment

1. Zuerst Minigames aktualisieren und auf Render deployen. Der neue Endpunkt /api/drift speichert Fahrzeug-Setups und private Bestleistungen in gigDriftProfiles/{uid}. Die bestehenden Firestore-Regeln bleiben gesperrt. Keine neue Collection manuell erstellen.
2. In Firebase Authentication / Authorized domains die tatsaechliche Domain des GiG-Drift-Dienstes eintragen (nur Hostname, ohne https://). Fuer lokale Entwicklung localhost eintragen.
3. GiG-Drift auf Render deployen: main, Root Directory leer, npm ci --omit=dev, npm start, Health Check /health. Optional GIG_ACCOUNT_URL auf den HTTPS-Ursprung von GiG Games setzen. Standard: https://multiplayergames-gig.onrender.com
4. Mit einem vorhandenen verifizierten Testkonto anmelden, eine Konfiguration speichern, abmelden und auf einem zweiten Browser anmelden. Registrierung und Reset mit einer eigenen Testadresse pruefen.

Anmeldung kann bereits gegen das aktuelle GiG Games getestet werden. Falls /api/drift dort noch nicht vorhanden ist, meldet Drift die fehlende Cloud-Garage; Aenderungen werden lokal im Konto-Outbox gespeichert und bei erneuter Anmeldung gesendet.

Die Browser-Anmeldesitzungen sind getrennt nach Website; dieselben Zugangsdaten funktionieren auf beiden. Ein automatischer domain-uebergreifender Login ist nicht implementiert.
Private lokale Bestleistungen sind keine verifizierten Ranglistenwerte. Keine Coins, Levels oder Shop-Belohnungen im Drift-Menue.
Lokale Gastdaten werden nicht automatisch in ein Konto geschrieben; die Kontoansicht bietet eine ausdrueckliche Uebernahme an. Sie ersetzt die Cloud-Fahrzeugkonfigurationen, Bestleistungen werden nach Maximum zusammengefuehrt.

