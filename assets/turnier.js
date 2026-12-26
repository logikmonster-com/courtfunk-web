// Courtfunk – Turnier-Webseite (courtfunk#185): Tabellen, Turnierbaum und
// Ergebnisse eines Vereinsturniers. Der Schlüssel steht hinter dem "#" und geht
// nie an diesen Webserver. Die Daten kommen von public_share bei Supabase in
// Frankfurt; welche Namen darin stehen, entscheidet nur der Server. Keine
// Cookies, kein Speicher im Browser, keine weiteren Dienste.
// Eigene Dateien, damit die Ergebnis-Seite /spiel/ bleibt, wie sie ist.
(function () {
  'use strict';
  const S = window.CourtfunkSpiel;
  const T = window.CourtfunkTurnier;

  // Öffentliche Werte (wie in lib/backend_config.dart der App).
  const BACKENDS = {
    prod: { url: 'https://jjxsdojjbnhuocoluzle.supabase.co', key: 'sb_publishable_mdzxKhkBELeKF6MfQdCIZg_dSGAHq8D' },
    dev: { url: 'https://yprwaqaplbtaiwspsstr.supabase.co', key: 'sb_publishable_e9Ij4r7ki8P0BCIlU2q0iw_EnKHNUqF' },
  };
  const backend = BACKENDS[document.documentElement.dataset.backend] || BACKENDS.prod;
  const REFRESH_MS = 30000;

  const app = document.getElementById('app');
  const clubBox = document.getElementById('club');
  const ballBox = document.getElementById('ball');
  /** Ab hier steht der ganze Baum da, darunter Runde für Runde. */
  const breit = window.matchMedia('(min-width: 45rem)');

  let timer = null;
  let abruf = 0;
  /** Zuletzt gezeigte Daten: als Text zum Vergleichen und als Objekt. */
  let gezeigt = null;
  let daten = null;
  /** Von Hand gewählt: Feld und je Feld die Runde. */
  let wahl = { feld: 'main', runde: {} };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // Kalendertage kommen als "2027-01-09".
  const datum = (opts) => {
    const f = new Intl.DateTimeFormat('de-DE', Object.assign({ timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit' }, opts));
    return (tag) => f.format(new Date(tag + 'T00:00:00Z')).replace('.,', ',');
  };
  const langesDatum = datum({ year: 'numeric' }), kurzesDatum = datum({});
  function zeitraum(von, bis) {
    if (von === bis) return langesDatum(von);
    return (von.slice(0, 4) === bis.slice(0, 4) ? kurzesDatum(von) : langesDatum(von)) + ' bis ' + langesDatum(bis);
  }
  const uhr = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', second: '2-digit' });

  function currentKey() {
    let k = '';
    try { k = decodeURIComponent(location.hash.replace(/^#/, '')).trim(); } catch (e) { /* kaputter Link */ }
    return /^t[0-9a-f]{32}$/.test(k) ? k : null;
  }

  async function fetchShare(key) {
    const res = await fetch(backend.url + '/rest/v1/rpc/public_share', {
      method: 'POST',
      headers: { apikey: backend.key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ p_key: key }),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  // --- Verein und Ball (wie spiel.js) ---------------------------------------

  let lastClub = null;
  function applyAccent() {
    const root = document.documentElement.style;
    if (!lastClub) {
      ['--akzent', '--auf-akzent', '--akzent-text'].forEach((n) => root.removeProperty(n));
      return;
    }
    const a = S.akzentFarben(lastClub.primary_color, document.documentElement.dataset.tageszeit || 'mittag');
    root.setProperty('--akzent', a.akzent);
    root.setProperty('--auf-akzent', a.aufAkzent);
    root.setProperty('--akzent-text', a.akzentText);
  }
  new MutationObserver(applyAccent).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tageszeit'] });

  function applyClub(club) {
    lastClub = club;
    applyAccent();
    const c = S.clubColors(club.primary_color, club.secondary_color);
    const root = document.documentElement.style;
    root.setProperty('--verein-grund', c.header);
    root.setProperty('--verein-auf-grund', c.onHeader);
    root.setProperty('--verein-ring', c.accentFill);
    const badge = el('span', 'nadel', club.short_name || S.initials(club.name));
    badge.setAttribute('aria-hidden', 'true');
    clubBox.replaceChildren(badge, el('span', 'verein-name', club.name));
    clubBox.hidden = false;
  }

  function setBall(phase, anstoss) {
    document.documentElement.dataset.ball = phase;
    if (!ballBox || !anstoss) return;
    ballBox.classList.remove('anstoss');
    void ballBox.getBoundingClientRect();
    ballBox.classList.add('anstoss');
  }

  // --- Bausteine ------------------------------------------------------------

  function ergebnis(t, m) {
    const box = el('div', 'ergebnis');
    if (T.gespielt(m)) {
      box.append(el('span', 'saetze', S.formatScore(T.score(m), t.third_set, true)));
      box.append(el('span', 'gewinnt', T.person(t, T.sieger(m)).name + ' gewinnt'));
    } else if (!T.freilos(m)) {
      box.append(el('span', 'marke', 'offen'));
    }
    return box;
  }

  /** Spiele als Zeilen: Paarung, Ergebnis und, wenn gewünscht, wo im Turnier. */
  function spielListe(t, spiele, name) {
    const ul = el('ul', 'partien');
    for (const m of spiele) {
      const li = el('li', 'partie');
      li.append(el('div', 'name', T.seitenName(t, m, 'own') + ' – ' + T.seitenName(t, m, 'opp')));
      if (name) li.append(el('div', 'paarung', name(m)));
      li.append(ergebnis(t, m));
      ul.append(li);
    }
    return ul;
  }

  function gruppe(t, nr) {
    const box = el('section', 'abschnitt');
    box.append(el('h2', null, 'Gruppe ' + T.gruppenName(nr)));
    const ol = el('ol', 'tabelle');
    T.tabelle(t, nr).forEach((z, i) => {
      const li = el('li');
      li.append(el('span', 'platz', i + 1 + '.'));
      const wer = el('span', 'wer');
      wer.append(el('span', 'name', T.person(t, z.no).name));
      const unter = ['Sätze ' + z.saetze.join(':'), 'Spiele ' + z.spiele.join(':')];
      if (z.grund) unter.push('Platz durch ' + (z.grund === 'direkter Vergleich' ? 'direkten Vergleich' : z.grund));
      wer.append(el('span', 'unter', unter.join(' · ')));
      const wert = el('span', 'wert', z.siege + ':' + z.niederlagen);
      wert.setAttribute('role', 'img');
      wert.setAttribute('aria-label', z.siege + (z.siege === 1 ? ' Sieg, ' : ' Siege, ') + z.niederlagen + (z.niederlagen === 1 ? ' Niederlage' : ' Niederlagen'));
      li.append(wer, wert);
      ol.append(li);
    });
    box.append(ol, el('h3', null, 'Spiele'), spielListe(t, T.spiele(t, 'group', nr), (m) => 'Runde ' + m.round));
    return box;
  }

  // --- Turnierbaum: schmal eine Runde, breit alles --------------------------

  function knopf(id, text, name, aus, tun) {
    const b = el('button', 'knopf-leise', text);
    b.type = 'button';
    b.id = id;
    b.disabled = aus;
    if (name) b.setAttribute('aria-label', name);
    b.addEventListener('click', () => { b.focus({ preventScroll: true }); tun(); zeichne(); });
    return b;
  }

  function rundeFuerRunde(t, felder) {
    const box = el('section', 'abschnitt');
    const feld = felder.includes(wahl.feld) ? wahl.feld : 'main';
    if (felder.length > 1) {
      const gruppe = el('div', 'umschalter');
      gruppe.setAttribute('role', 'group');
      gruppe.setAttribute('aria-label', 'Hauptfeld oder Trostrunde');
      for (const f of felder) {
        const b = knopf('feld-' + f, T.feldName(t, f), null, false, () => { wahl.feld = f; });
        b.setAttribute('aria-pressed', String(f === feld));
        gruppe.append(b);
      }
      box.append(gruppe);
    } else {
      box.append(el('h2', null, T.feldName(t, feld)));
    }
    const letzte = T.finale(t, feld).round;
    const n = Math.min(wahl.runde[feld] || T.aktuelleRunde(t, feld), letzte);
    const kopf = el('div', 'runden-wahl');
    const titel = el('h2', null, T.durchgangName(t, feld, n));
    titel.setAttribute('aria-live', 'polite');
    kopf.append(
      knopf('runde-zurueck', '←', 'Vorige Runde', n <= 1, () => { wahl.runde[feld] = n - 1; }),
      titel,
      knopf('runde-weiter', '→', 'Nächste Runde', n >= letzte, () => { wahl.runde[feld] = n + 1; }),
    );
    box.append(kopf, spielListe(t, T.spiele(t, feld).filter((m) => m.round === n), (m) => T.spielName(t, m)));
    return box;
  }

  function ganzerBaum(t, feld) {
    const box = el('section', 'abschnitt baum-feld');
    box.append(el('h2', null, T.feldName(t, feld)));
    const runden = T.finale(t, feld).round;
    box.style.setProperty('--runden', runden);
    const rahmen = el('div', 'baum-rahmen');
    rahmen.dataset.feld = feld;
    rahmen.id = 'baum-' + feld;
    rahmen.tabIndex = 0;
    rahmen.setAttribute('role', 'region');
    rahmen.setAttribute('aria-label', T.feldName(t, feld) + ', seitlich scrollbar');
    const baum = el('div', 'baum');
    for (let r = 1; r <= runden; r++) {
      const kopf = el('h3', 'baum-kopf', T.durchgangName(t, feld, r));
      kopf.style.gridColumn = r;
      baum.append(kopf);
      for (const m of T.spiele(t, feld).filter((x) => x.round === r)) {
        const hoch = 2 ** (r - 1);
        const platz = el('div', 'baum-platz' + (r === 1 ? ' erste' : '') + (r === runden ? ' letzte' : '') + (m.number % 2 ? ' oben' : ' unten'));
        platz.style.gridColumn = r;
        platz.style.gridRow = (m.number - 1) * hoch + 2 + ' / span ' + hoch;
        const kasten = el('div', 'baum-spiel');
        for (const seite of ['own', 'opp']) {
          const da = (seite === 'own' ? m.a : m.b) != null;
          const zeile = el('div', 'seite' + (da ? '' : ' leer') + (m.winner === seite ? ' sieger' : ''));
          const name = el('span', 'name', T.seitenName(t, m, seite));
          name.title = name.textContent;
          zeile.append(name);
          const stand = T.seitenStand(m, seite);
          if (stand) zeile.append(el('span', 'zahlen', stand));
          if (m.winner === seite) zeile.append(el('span', 'nur-vorlesen', 'gewinnt'));
          kasten.append(zeile);
        }
        platz.append(kasten);
        baum.append(platz);
      }
    }
    rahmen.append(baum);
    box.append(rahmen);
    return box;
  }

  // --- Seite ----------------------------------------------------------------

  function setzeZeit(text) {
    const zeile = app.querySelector('.stand-zeit');
    if (zeile) zeile.textContent = text;
  }
  const standZeit = () => 'Stand ' + uhr.format(new Date()) + ' Uhr · aktualisiert sich alle 30 Sekunden';

  function inhalt(t) {
    if (t.phase === 'entry') {
      const n = t.entries;
      return [
        el('p', null, n === 0 ? 'Noch hat sich niemand angemeldet.' : n === 1 ? 'Bisher ist 1 Teilnehmer angemeldet.' : 'Bisher sind ' + n + ' Teilnehmer angemeldet.'),
        el('p', 'hinweis', 'Sobald feststeht, wer gegen wen spielt, erscheinen hier von selbst Paarungen und Ergebnisse. Anmelden können sich Mitglieder in der Courtfunk-App.'),
      ];
    }
    if (t.phase === 'spiral') {
      const teile = [el('p', 'hinweis', 'Jeder spielt zweimal. Einen Sieger gibt es beim Korkenzieher nicht.')];
      const alle = T.spiele(t, 'spiral'), ersatz = T.spiele(t, 'substitute');
      for (const r of new Set(alle.map((m) => m.round))) {
        const box = el('section', 'abschnitt');
        box.append(el('h2', null, 'Runde ' + r), spielListe(t, alle.filter((m) => m.round === r)));
        teile.push(box);
      }
      if (ersatz.length) {
        const box = el('section', 'abschnitt');
        box.append(el('h2', null, 'Ersatzspiele'), spielListe(t, ersatz));
        teile.push(box);
      }
      return teile;
    }
    const felder = ['main', 'consolation'].filter((f) => T.finale(t, f));
    if (t.phase === 'bracket') return breit.matches ? felder.map((f) => ganzerBaum(t, f)) : [rundeFuerRunde(t, felder)];
    const teile = felder.map((f) => {
      const box = el('section', 'abschnitt');
      box.append(el('h2', null, T.feldName(t, f)), spielListe(t, T.spiele(t, f), (m) => T.spielName(t, m)));
      return box;
    });
    for (let g = 1; g <= t.groups; g++) teile.push(gruppe(t, g));
    return teile;
  }

  function zeichne() {
    const t = daten.tournament;
    // Was seitlich gescrollt war, bleibt dort, ebenso der Fokus.
    const fokus = app.contains(document.activeElement) ? document.activeElement.id : '';
    const seitlich = {};
    app.querySelectorAll('.baum-rahmen').forEach((r) => { seitlich[r.dataset.feld] = r.scrollLeft; });
    const kopf = el('section', 'turnier-kopf');
    kopf.append(el('p', 'kontext', 'Turnier · ' + zeitraum(t.starts_on, t.ends_on)), el('h1', null, t.name));
    const zeile = el('p', 'turnier-stand');
    zeile.append(el('span', 'marke akzent', T.stand(t)));
    kopf.append(zeile);
    const erster = T.turnierSieger(t), trost = t.phase === 'entry' ? null : T.feldSieger(t, 'consolation');
    if (erster) kopf.append(el('p', 'gewinner', erster.name + ' gewinnt das Turnier'));
    if (trost) kopf.append(el('p', 'gewinner zweiter', trost.name + ' gewinnt die Trostrunde'));
    app.replaceChildren(kopf, ...inhalt(t), el('p', 'hinweis stand-zeit', standZeit()));
    app.querySelectorAll('.baum-rahmen').forEach((r) => { r.scrollLeft = seitlich[r.dataset.feld] || 0; });
    const neu = fokus && document.getElementById(fokus);
    // Am Ende der Runden ist der Pfeil weg – dann auf den anderen.
    if (neu) (neu.disabled ? app.querySelector('.runden-wahl button:not(:disabled)') || neu : neu).focus({ preventScroll: true });
    document.title = t.name + ' · Courtfunk';
  }

  function message(title, text) {
    gezeigt = daten = null;
    clubBox.hidden = true;
    lastClub = null;
    applyAccent();
    setBall('ruht', false);
    const card = el('section', 'nachricht');
    card.append(el('h1', null, title), el('p', null, text));
    app.replaceChildren(card);
    document.title = title + ' · Courtfunk';
  }

  async function load() {
    clearTimeout(timer);
    timer = null;
    const nr = ++abruf;
    const key = currentKey();
    if (!key) {
      message('Kein gültiger Link', 'Dieser Link ist unvollständig. Öffne ihn am besten noch einmal aus der Nachricht oder scanne den QR-Code neu.');
      return;
    }
    try {
      const data = await fetchShare(key);
      if (nr !== abruf) return;
      if (!data || data.kind !== 'tournament') {
        message('Dieser Link gilt nicht mehr', 'Er wurde abgeschaltet oder ist abgelaufen. Frag bei der Turnierleitung im Verein nach.');
        return;
      }
      const text = JSON.stringify([data.club, data.tournament]);
      if (text === gezeigt) {
        setzeZeit(standZeit());
      } else {
        const neuerStand = gezeigt !== null;
        gezeigt = text;
        daten = data;
        applyClub(data.club);
        zeichne();
        setBall(data.tournament.phase === 'entry' ? 'vor' : 'ruht', neuerStand);
      }
    } catch (e) {
      if (nr !== abruf) return;
      if (daten) setzeZeit('Keine Verbindung – neuer Versuch in 30 Sekunden');
      else message('Keine Verbindung', 'Das Turnier lässt sich gerade nicht laden. Neuer Versuch in 30 Sekunden.');
    }
    // Im Hintergrund nicht weiter abrufen; zurück im Vordergrund geht es gleich weiter.
    timer = setTimeout(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
  }

  window.addEventListener('hashchange', () => { wahl = { feld: 'main', runde: {} }; gezeigt = daten = null; load(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && timer) load(); });
  breit.addEventListener('change', () => { if (daten) zeichne(); });
  load();
})();
