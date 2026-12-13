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
