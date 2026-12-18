// Courtfunk – öffentliche Ergebnis-Seite (#14).
// Der Schlüssel steht hinter dem "#" und geht deshalb nie an diesen Webserver.
// Die Daten kommen direkt von Courtfunk bei Supabase in Frankfurt (öffentliche
// Funktion public_share). Ohne gültigen Schlüssel gibt es nichts. Keine Cookies,
// kein Speicher im Browser, keine weiteren Dienste.
(function () {
  'use strict';
  const L = window.CourtfunkSpiel;

  // Öffentliche Werte (wie in lib/backend_config.dart der App).
  const BACKENDS = {
    prod: { url: 'https://jjxsdojjbnhuocoluzle.supabase.co', key: 'sb_publishable_mdzxKhkBELeKF6MfQdCIZg_dSGAHq8D' },
    dev: { url: 'https://yprwaqaplbtaiwspsstr.supabase.co', key: 'sb_publishable_e9Ij4r7ki8P0BCIlU2q0iw_EnKHNUqF' },
  };
  const backend = BACKENDS[document.documentElement.dataset.backend] || BACKENDS.prod;
  const REFRESH_MS = 30000;
  const LIVE_WINDOW_MS = 12 * 3600 * 1000;

  const app = document.getElementById('app');
  const clubBox = document.getElementById('club');
  let timer = null;
  let lastData = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  const berlin = (opts) => new Intl.DateTimeFormat('de-DE', Object.assign({ timeZone: 'Europe/Berlin' }, opts));
  const fmtDate = berlin({ weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
  const fmtTime = berlin({ hour: '2-digit', minute: '2-digit' });
  const fmtClock = berlin({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateText = (d) => fmtDate.format(d).replace('.,', ',');

  function currentKey() {
    const k = decodeURIComponent(location.hash.replace(/^#/, '')).trim();
    return /^[sv][0-9a-f]{32}$/.test(k) ? k : null;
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

  // --- Verein ---------------------------------------------------------------

  let lastClub = null;

  /** Tageszeit, die monsterform-tageslicht.js gesetzt hat (ohne Script Mittag). */
  const tageszeit = () => document.documentElement.dataset.tageszeit || 'mittag';

  /**
   * Vereinsakzent (#92): aus der Hauptfarbe, lesbar auf dem Grund der
   * aktuellen Tageszeit (mindestens 4,5 : 1) – wie TageszeitFarben.einfarbig
   * in der App. Ohne Verein bleibt der Courtfunk-Akzent aus monsterform.css.
   */
  function applyAccent() {
    const root = document.documentElement.style;
    if (!lastClub) {
      ['--akzent', '--auf-akzent', '--akzent-text'].forEach((n) => root.removeProperty(n));
      return;
    }
    const a = L.akzentFarben(lastClub.primary_color, tageszeit());
    root.setProperty('--akzent', a.akzent);
    root.setProperty('--auf-akzent', a.aufAkzent);
    root.setProperty('--akzent-text', a.akzentText);
  }

  function applyClub(club) {
    lastClub = club;
    applyAccent();
    // Vereinsnadel wie ClubInitials in der App: Zweitfarbe als Fläche, Hauptfarbe als Ring.
    const c = L.clubColors(club.primary_color, club.secondary_color);
    const root = document.documentElement.style;
    root.setProperty('--verein-grund', c.header);
    root.setProperty('--verein-auf-grund', c.onHeader);
    root.setProperty('--verein-ring', c.accentFill);
    clubBox.replaceChildren();
    const badge = el('span', 'nadel', club.short_name || L.initials(club.name));
    badge.setAttribute('aria-hidden', 'true');
    clubBox.append(badge, el('span', 'verein-name', club.name));
    clubBox.hidden = false;
  }

  // Wechselt die Tageszeit (Uhr oder Dunkelmodus), den Akzent neu rechnen.
  new MutationObserver(applyAccent).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tageszeit'] });

  // --- Tennisball (#92) -----------------------------------------------------

  const ballBox = document.getElementById('ball');
  let lastStand = null;

  /** Lage des Balls: vor dem Spiel tief, live oben, sonst halb. Neuer Stand: Aufprall. */
  function setBall(phase, stand) {
    document.documentElement.dataset.ball = phase;
    if (ballBox && lastStand !== null && stand !== lastStand) {
      ballBox.classList.remove('anstoss');
      void ballBox.getBoundingClientRect();
      ballBox.classList.add('anstoss');
    }
    lastStand = stand;
  }

  // --- Spieltag -------------------------------------------------------------

  const LABEL = { single: 'Einzel', double: 'Doppel' };
  const rubberLabel = (key) => {
    const [kind, n] = String(key).split('-');
    return (LABEL[kind] || 'Partie') + ' ' + n;
  };

  function isLive(f, now) {
    if (f.cancelled || f.final) return false;
    if (f.rubbers.some((r) => r.status !== 'open')) return true;
    const start = new Date(f.starts_at).getTime();
    return f.lineup_published && now >= start && now < start + LIVE_WINDOW_MS;
  }

  function liveBadge() {
    const b = el('span', 'live');
    b.append(el('span', 'punkt'), document.createTextNode('LIVE'));
    return b;
  }

  function ball(title) {
    const b = el('span', 'aufschlag-ball');
    b.title = title;
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', title);
    return b;
  }

  /**
   * Ein Spieltag, aufgebaut wie in der App (#51, #55): Kontext, Überschrift
   * Heim – Gast, der Gesamtstand als einzige Fläche, Partien als Zeilen.
   * tickerLimit: Anzahl Ticker-Einträge (0 = alle). heading: h1 oder h2.
   */
  function fixtureCard(f, club, now, tickerLimit, heading) {
    const us = club.short_name || club.name;
    const third = f.team.third_set;
    // Heimmannschaft vorne (#38): Gerechnet wird aus eigener Sicht, gezeigt gedreht.
    const order = L.homeFirst(f.is_home);
    const card = el('section', 'spieltag');
    const live = isLive(f, now);
    const start = new Date(f.starts_at);

    card.append(el('p', 'kontext', [f.team.name, f.team.league].filter(Boolean).join(' · ') + ' · ' + dateText(start) + ' · ' + fmtTime.format(start) + ' Uhr'));
    card.append(el(heading || 'h1', null, order.versus(us, f.opponent)));
    card.append(el('p', 'ort', f.is_home ? 'Heimspiel' : 'Auswärtsspiel'));

    const partien = f.rubbers.map((r) => Object.assign({}, r, { s: L.score(r), key: r.kind + '-' + r.number }));
    let caption, points, details = null, started = false;
    if (f.cancelled) {
      caption = 'Abgesagt';
      points = null;
    } else if (f.nuliga_result) {
      caption = 'Endstand laut nuLiga';
      const n = f.nuliga_result;
      points = n.matches;
      details = 'Sätze ' + order.points(n.sets) + ' · Spiele ' + order.points(n.games);
      started = true;
    } else {
      let t = L.totals(L.score({}), third);
      let finished = 0, running = 0;
      for (const p of partien) {
        t = L.addTotals(t, L.totals(p.s, third));
        if (L.isFinished(p.s)) finished++;
        if (p.s.status === 'live') running++;
      }
      points = t.points;
      started = f.final || finished > 0 || running > 0;
      caption = f.final ? 'Endstand' : finished || running ? 'Zwischenstand' : 'Noch kein Stand';
      if (finished) details = 'Sätze ' + order.points(t.sets) + ' · Spiele ' + order.points(t.games);
      if (!f.final && partien.length && finished === partien.length) caption = 'Alle Partien beendet';
    }

    const stand = el('div', 'stand flaeche');
    stand.append(el('p', 'ueber', caption));
    const zeile = el('div', 'stand-zeile');
    const zahl = el('span', 'zahl', points ? order.points(points) : '–');
    // Vorleser: Stand mit Mannschaften, Heimmannschaft vorne (#38).
    if (points) zahl.setAttribute('aria-label', order.versus(us, f.opponent) + ' ' + order.points(points));
    zeile.append(zahl);
    if (live) zeile.append(liveBadge());
    stand.append(zeile);
    if (details) stand.append(el('p', 'details', details));
    card.append(stand);

    if (!f.cancelled && !f.nuliga_result && partien.length) {
      const list = el('ul', 'partien');
      for (const p of partien) {
        const li = el('li', 'partie' + (p.s.status === 'live' ? ' laeuft' : ''));
        li.append(el('div', 'name', rubberLabel(p.key)));
        // Gegner (courtfunk#40) kommen vom Server schon gekürzt.
        li.append(el('div', 'paarung', L.pairing(p.players, p.opponents, order)));
        const erg = el('div', 'ergebnis');
        if (p.s.status === 'open') {
          erg.append(el('span', 'offen', 'offen'));
        } else {
          // Tiebreak-Punkte hochgestellt bei beiden: 7⁷:6⁵ (#37).
          erg.append(el('span', 'saetze', order.formatScore(p.s, third, true)));
          if (p.s.status === 'live') erg.append(el('span', 'marke akzent', 'läuft'));
          else if (L.isFinished(p.s)) erg.append(p.s.winner === 'own' ? el('span', 'marke voll', 'gewonnen') : el('span', 'marke', 'verloren'));
        }
        li.append(erg);
        const server = L.currentServer(p.s, p.first_server, third);
        const lead = L.breakLeader(p.s, p.first_server, third);
        // Laufender Tiebreak (#37): Punkte live, Heimmannschaft vorne.
        const cur = p.s.status === 'live' ? L.currentSetIndex(p.s, third) : -1;
        const tb = cur >= 0 && cur < p.s.sets.length ? order.liveTiebreak(p.s.sets[cur], cur, third) : null;
        if (server || lead || tb) {
          const sub = el('div', 'unter');
          if (tb) sub.append(el('span', 'tiebreak', 'Tiebreak ' + tb));
          if (server) sub.append(ball('Aufschlag'), document.createTextNode('Aufschlag ' + (server === 'own' ? us : f.opponent)));
          if (lead) sub.append(el('span', 'break', 'Break vorn: ' + (lead === 'own' ? us : f.opponent)));
          li.append(sub);
        }
        list.append(li);
      }
      card.append(list);
    } else if (!f.cancelled && !f.nuliga_result) {
      card.append(el('p', 'hinweis', 'Die Aufstellung steht noch nicht fest.'));
    }

    // Automatische Ticker-Einträge (eigene Texte gibt es nur in der App).
    const servers = {};
    for (const p of partien) servers[p.key] = p.first_server;
    let ticker = L.autoTicker(f.events || [], servers, third, us, f.opponent, order).reverse();
    if (ticker.length) {
      const total = ticker.length;
      if (tickerLimit) ticker = ticker.slice(0, tickerLimit);
      const box = el('div', 'ticker');
      box.append(el('h3', null, 'Ticker'));
      const ul = el('ul');
      for (const t of ticker) {
        const li = el('li', 't-' + t.type);
        li.append(el('time', null, fmtTime.format(new Date(t.at))));
        const body = el('span', 'text');
        if (t.rubber) body.append(el('strong', null, rubberLabel(t.rubber) + ': '));
        body.append(document.createTextNode(t.text));
        li.append(body);
        ul.append(li);
      }
      box.append(ul);
      if (tickerLimit && total > tickerLimit) box.append(el('p', 'hinweis weitere', '… und ' + (total - tickerLimit) + ' frühere Einträge'));
      card.append(box);
    }
    return {
      card: card,
      live: live,
      // Vor dem Spiel: weder abgesagt noch begonnen (Ball tief).
      before: !f.cancelled && !started && !live,
      stand: (points ? points.join(':') : '–') + '/' + partien.map((p) => JSON.stringify(p.s)).join(),
      title: order.versus(us, f.opponent) + (points ? ' ' + order.points(points) : ''),
    };
  }

  // --- Seiten ---------------------------------------------------------------

  function message(title, text) {
    clubBox.hidden = true;
    lastClub = null;
    applyAccent();
    setBall('ruht', null);
    const card = el('section', 'nachricht');
    card.append(el('h1', null, title), el('p', null, text));
    app.replaceChildren(card);
    document.title = title + ' · Courtfunk';
  }

  function render(data) {
    const now = Date.now();
    applyClub(data.club);
    const parts = [];
    let anyLive = false;
    let phase = 'ruht', stand = '';
    if (data.kind === 'fixture') {
      const r = fixtureCard(data.fixture, data.club, now, 0, 'h1');
      anyLive = r.live;
      phase = r.live ? 'live' : r.before ? 'vor' : 'ruht';
      stand = r.stand;
      parts.push(r.card);
      document.title = r.title + ' · Courtfunk';
    } else {
      parts.push(el('h1', 'seiten-titel', 'Live: ' + data.club.name));
      // Laufende zuerst, dann heute beendete.
      const list = (data.fixtures || []).slice().sort((a, b) => Number(isLive(b, now)) - Number(isLive(a, now)));
      if (!list.length) {
        parts.push(el('p', null, 'Gerade läuft kein Spiel. Laufende und heute beendete Spiele erscheinen hier von selbst.'));
      }
      for (const f of list) {
        const r = fixtureCard(f, data.club, now, 3, 'h2');
        anyLive = anyLive || r.live;
        stand += r.stand + ';';
        parts.push(r.card);
      }
      phase = anyLive ? 'live' : 'ruht';
      document.title = 'Live: ' + data.club.name + ' · Courtfunk';
    }
    const refresh = data.kind === 'club' || anyLive;
    setBall(phase, stand);
    parts.push(el('p', 'hinweis stand-zeit', 'Stand ' + fmtClock.format(new Date()) + ' Uhr' + (refresh ? ' · aktualisiert sich alle 30 Sekunden' : '')));
    app.replaceChildren(...parts);
    return refresh;
  }

  async function load() {
    clearTimeout(timer);
    const key = currentKey();
    if (!key) {
      message('Kein gültiger Link', 'Dieser Link ist unvollständig. Öffne ihn am besten noch einmal aus der Nachricht, in der er geteilt wurde.');
      return;
    }
    let refresh = false;
    try {
      const data = await fetchShare(key);
      if (!data) {
        lastData = null;
        message('Dieser Link gilt nicht mehr', 'Der Link wurde zurückgezogen oder die Live-Seite ist ausgeschaltet. Frag bei der Person nach, die ihn geteilt hat.');
        return;
      }
      lastData = data;
      refresh = render(data);
    } catch (e) {
      refresh = true;
      if (!lastData) {
        message('Keine Verbindung', 'Der Spielstand lässt sich gerade nicht laden. Neuer Versuch in 30 Sekunden.');
      } else {
        const note = app.querySelector('.stand-zeit');
        if (note) note.textContent = 'Keine Verbindung – neuer Versuch in 30 Sekunden';
      }
    }
    if (refresh) timer = setTimeout(load, REFRESH_MS);
  }

  window.addEventListener('hashchange', () => { lastData = null; load(); });
  document.addEventListener('visibilitychange', () => {
    // Zurück im Vordergrund: sofort aktualisieren, falls es live war.
    if (document.visibilityState === 'visible' && timer) load();
  });
  load();
})();
