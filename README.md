# courtfunk-web

Öffentliche Webseite der App Courtfunk (Start, Hilfe & Support, Datenschutz, Impressum, Konto löschen) – GitHub Pages unter https://courtfunk.logikmonster.com.

Ohne Cookies, ohne Tracking, ohne externe Schriften. Aufbau wie `ankerplatz-web`.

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

Lokal prüfen (nicht veröffentlicht, `tests/` ist ausgeschlossen), z. B. mit `python3 -m http.server` im Ordner:

- `tests/spiel.html` – Rechenregeln, Ergebnis „Alle Prüfungen ok“.
- `tests/spiel-vorschau.html#s00000000000000000000000000000000` (auswärts), `#s11111111111111111111111111111111` (heim), `#v00000000000000000000000000000000` (Live-Seite des Vereins) – die Seite mit erfundenen Daten, ohne Server.
