# courtfunk-web

Öffentliche Webseite der App Courtfunk (Start, Hilfe & Support, Datenschutz, Impressum, Konto löschen) – GitHub Pages unter https://courtfunk.logikmonster.com.

Ohne Cookies, ohne Tracking, ohne externe Schriften. Aufbau wie `ankerplatz-web`.

## Aussehen: Tageslicht aus monsterform (courtfunk#92)

Alle Seiten (außer der Web-App `/app/`) sehen aus wie die App: Farben je Tageszeit (Morgen 5–11 Uhr, Mittag 11–17 Uhr, sonst Abend; Dunkelmodus = Abend), Schrift Manrope, ruhige Kopfzeile. Die Grundwerte liegen **erzeugt** in `assets/monsterform/` (CSS, Tageslicht-Script, Manrope mit `OFL.txt`) – nicht von Hand ändern. `assets/style.css` und `assets/spiel.css` nutzen nur die Variablen von monsterform: keine festen Farben (einzige Ausnahme Ballgelb für „Live“), keine Pixel außer 1-px-Linien.

Neu erzeugen bzw. monsterform anheben (`ref:` in `werkzeug/monsterform/pubspec.yaml`, feste Version, nie `main`; Anleitung: monsterform `docs/EINBINDEN.md`, Abschnitt 11):

```bash
cd werkzeug/monsterform
flutter pub get
dart run monsterform:web --ziel ../../assets/monsterform --akzent courtfunk
rm ../../assets/monsterform/beispiel.html
```

`werkzeug/` kommt nicht auf die Seite (`exclude:` in `_config.yml`). Danach `tests/spiel.html` öffnen: Es prüft auch, dass die Gründe und der Courtfunk-Akzent in `assets/spiel-logik.js` zu `monsterform.css` passen.

## Web-App unter `/app/` (courtfunk#34)

Der Ordner `app/` ist die Web-Version der App (Variante prod), **erzeugt** – nicht von Hand ändern. Neu bauen im courtfunk-Repo:

```bash
tool/web_app.sh --ziel ~/Entwicklung/courtfunk-web
```

Gebaut mit `--base-href /app/` und Prüfsummen in den Dateinamen; kein Service Worker, keine Dateien vom Google-CDN. Jekyll kopiert den Ordner unverändert (keine Dateien mit `_` oder `.` am Anfang – das Skript prüft das).

## Anleitung für die Vereinsleitung

`anleitung.md` (`/anleitung/`), Bilder in `assets/anleitung/` aus `test/anleitung34_bilder_test.dart` im courtfunk-Repo (erfundener Testverein „TC Sandplatz“). Den öffentlichen TestFlight-Link in `_config.yml` bei `testflight_link` eintragen.

## Ergebnis-Seite `/spiel/` (courtfunk#14, #38)

`spiel/index.html` (prod) und `spiel/dev/index.html` (dev) mit `assets/spiel.js` und den Rechenregeln in `assets/spiel-logik.js` (gleich wie die App). Die **Heimmannschaft steht vorne** (#38): Gerechnet wird aus Sicht des teilenden Vereins, gezeigt über `homeFirst(is_home)`.

Aufbau wie der Spieltag in der App (#92): ruhige Kopfzeile mit Vereinskürzel und Name, Überschrift Heim – Gast, der Gesamtstand als einzige Fläche, Partien als Zeilen ohne Kasten, „Live“ in Ballgelb. Der **Vereinsakzent** kommt aus der Hauptfarbe (`akzentFarben` in `spiel-logik.js`, wie `TageszeitFarben.einfarbig`) und wird für die aktuelle Tageszeit auf mindestens 4,5 : 1 gebracht; ohne Verein gilt der Courtfunk-Akzent. Der **Tennisball** liegt fest unten rechts hinter dem Inhalt (SVG im HTML): vor dem Spiel tief, live oben mit langsamem Spin, sonst halb; bei neuem Stand springt er kurz. Bei „Bewegung reduzieren“ steht er still.

Lokal prüfen (nicht veröffentlicht, `tests/` ist ausgeschlossen), z. B. mit `python3 -m http.server` im Ordner:

- `tests/spiel.html` – Rechenregeln und Kontrast des Vereinsakzents (Beispiel-Vereinsfarben × Morgen/Mittag/Abend), Ergebnis „Alle Prüfungen ok“. Über `http://localhost` öffnen, damit `monsterform.css` mitgeprüft wird.
- `tests/spiel-vorschau.html#s00000000000000000000000000000000` (auswärts), `#s11111111111111111111111111111111` (heim), `#v00000000000000000000000000000000` (Live-Seite des Vereins) – die Seite mit erfundenen Daten, ohne Server.

## Turnier-Webseite `/turnier/` (courtfunk#185)

`turnier/index.html` (prod) und `turnier/dev/index.html` (dev) mit `assets/turnier.js` (Abruf alle 30 Sekunden, Anzeige), `assets/turnier-logik.js` (Tabellen, Rundennamen, Stand, gleich wie die App) und `assets/turnier.css`. Der Link hat die Form `/turnier/#t…`. Namen, Reihenfolge und was überhaupt zu sehen ist, entscheidet nur der Server (`public_share`); die Seite kürzt nichts. Turnierbaum: am Handy Runde für Runde, ab 45rem der ganze Baum.

**Gemeinsame Testfälle:** `tests/turnier_webseite_faelle.json` ist eine Kopie von `test/daten/turnier_webseite_faelle.json` im courtfunk-Repo. Ändert sich dort eine Turnierregel, die Datei neu herüberkopieren und die Logik hier im selben Zug anpassen.

Lokal prüfen:

- `tests/turnier.html`: Tabellen (auch bei Gleichstand), Turnierbaum und Korkenzieher gegen die Testfälle der App, Ergebnis „Alle Prüfungen ok“.
- `tests/turnier-vorschau.html#t0…` bis `#t8…` (jeweils `t`, eine Ziffer und 31 Nullen): 0 Anmeldung, 1 Gruppen, 2 Endrunde, 3 Endrunde fertig, 4 Turnierbaum mit 21, 5 Turnierbaum fertig, 6 Korkenzieher, 7 ungültiger Link, 8 Turnierbaum, der sich beim Aktualisieren ändert.

## Admin-Seite `/betreiber/` (courtfunk#205)

Nur für den Betreiber: alle Vereine mit Status (Testphase, zahlend, lebenslang kostenlos, abgelaufen), Ende der Testphase, Notiz und Verlauf. `betreiber/index.html` (prod) und `betreiber/dev/index.html` (dev) mit `assets/betreiber.js` und `assets/betreiber.css`. Die Seite ist nirgends verlinkt und bittet Suchmaschinen, sie nicht aufzunehmen. **Das ist kein Schutz:** Wer etwas sehen oder ändern darf, prüft nur der Server bei jedem Aufruf. Freischalten geht nur in Supabase, Anleitung in der README des courtfunk-Repos („Admin-Seite mit Vereinsstatus“).

- **Anmeldung** mit dem normalen Konto und E-Mail-Code, ohne neue Konten anzulegen. Der Zugang liegt höchstens eine Stunde und nur im offenen Tab (`sessionStorage`). Die Web-App unter `/app/` nutzt einen anderen Speicher, Abmelden beendet nur diese eine Sitzung.
- **Texte** vom Server (Vereinsnamen, Notizen) nur mit `textContent` einsetzen, nie als HTML. Keine fremden Bibliotheken.
- **Reihenfolge beim Veröffentlichen:** erst die Migration `20270112100000_vereinsstatus.sql` auf prod, dann die Seite.

Lokal prüfen:

- `tests/betreiber.html`: Anmeldung, Liste, Ändern und Abmelden mit erfundenen Daten, Ergebnis „Alle Prüfungen ok“.
- `tests/betreiber-vorschau.html`: die Seite ohne Server (Code `123456`), mit `#liste` gleich angemeldet, dazu `#kein-zugang`, `#leer` und `#offline`.
