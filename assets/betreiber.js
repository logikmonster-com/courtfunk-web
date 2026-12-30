// Courtfunk – Admin-Seite mit Vereinsstatus (courtfunk#205), nur für den Betreiber.
// Dieser Code ist öffentlich und schützt nichts: Wer etwas sehen oder ändern
// darf, prüft bei jedem Aufruf nur der Server (operator_clubs,
// operator_set_club_status). Hier stehen nur öffentliche Werte.
//
// Anmeldung mit dem normalen Konto und E-Mail-Code, ohne neue Konten anzulegen.
// Gemerkt wird nur der Zugang für höchstens eine Stunde und nur in diesem Tab
// (sessionStorage, eigener Name). Die Web-App unter /app/ nutzt localStorage und
// bleibt davon unberührt; abgemeldet wird nur diese eine Sitzung.
(function () {
  'use strict';
  // Nicht in fremde Seiten einbetten lassen.
  if (window.top !== window.self) return;

  // Öffentliche Werte (wie in lib/backend_config.dart der App).
  const BACKENDS = {
    prod: { url: 'https://jjxsdojjbnhuocoluzle.supabase.co', key: 'sb_publishable_mdzxKhkBELeKF6MfQdCIZg_dSGAHq8D' },
    dev: { url: 'https://yprwaqaplbtaiwspsstr.supabase.co', key: 'sb_publishable_e9Ij4r7ki8P0BCIlU2q0iw_EnKHNUqF' },
  };
  const variante = document.documentElement.dataset.backend === 'dev' ? 'dev' : 'prod';
  const backend = BACKENDS[variante];
  const MERKER = 'courtfunk-betreiber-' + variante;
  const STATUS = { trial: 'Testphase', paying: 'zahlend', free: 'lebenslang kostenlos', expired: 'abgelaufen' };

  const app = document.getElementById('app');
  const abmelden = document.getElementById('abmelden');

  // --- Bausteine: Texte immer als Text, nie als HTML -------------------------

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function knopf(text, cls, tun) {
    const b = el('button', cls, text);
    b.type = tun ? 'button' : 'submit';
    if (tun) b.addEventListener('click', tun);
    return b;
  }
  function feld(name, eingabe, hilfe) {
    const label = el('label', 'feld');
    label.append(el('span', 'feld-name', name), eingabe);
    if (hilfe) label.append(el('span', 'hinweis', hilfe));
    return label;
  }
  function eingabe(typ, werte) {
    return Object.assign(el(typ === 'textarea' ? typ : 'input'), typ === 'textarea' ? {} : { type: typ }, werte);
  }
  function meldung() {
    const p = el('p', 'meldung');
    p.setAttribute('role', 'alert');
    return p;
  }

  /** Formular, das sich nicht doppelt absenden lässt und Fehler unten zeigt. */
  function formular(teile, senden) {
    const f = el('form');
    const fehler = meldung();
    let laeuft = false;
    f.noValidate = true;
    f.append(...teile, fehler);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (laeuft) return;
      laeuft = true;
      f.setAttribute('aria-busy', 'true');
      fehler.textContent = '';
      try {
        await senden();
      } catch (x) {
        if (!sitzungVorbei(x)) fehler.textContent = fehlertext(x);
      } finally {
        laeuft = false;
        f.removeAttribute('aria-busy');
      }
    });
    return f;
  }

  // Kalendertage kommen als "2027-01-09", Zeitpunkte mit Uhrzeit.
  const tagText = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
  const datum = (tag) => tagText.format(new Date(tag + 'T00:00:00Z'));
  const zeitText = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const zeitpunkt = (iso) => zeitText.format(new Date(iso)) + ' Uhr';
  /** Monate dazu wie in der Datenbank: 30.11. und drei Monate ist der 28.02. */
  function plusMonate(tag, monate) {
    const [j, m, t] = tag.split('-').map(Number);
    const letzter = new Date(Date.UTC(j, m - 1 + monate + 1, 0)).getUTCDate();
    return new Date(Date.UTC(j, m - 1 + monate, Math.min(t, letzter))).toISOString().slice(0, 10);
  }

  // --- Server ---------------------------------------------------------------

  let zugang = null;
  function merken(neu) {
    zugang = neu;
    if (neu) sessionStorage.setItem(MERKER, JSON.stringify(neu));
    else sessionStorage.removeItem(MERKER);
    abmelden.hidden = !neu;
  }
  function erinnern() {
    try {
      const z = JSON.parse(sessionStorage.getItem(MERKER));
      if (z && typeof z.token === 'string' && z.bis > Date.now()) return z;
    } catch (e) { /* unlesbar: neu anmelden */ }
    return null;
  }

  async function rufe(pfad, daten, token) {
    let res;
    try {
      res = await fetch(backend.url + pfad, {
        method: 'POST',
        headers: Object.assign({ apikey: backend.key, 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
        body: JSON.stringify(daten || {}),
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
    } catch (e) {
      throw { netz: true };
    }
    const text = await res.text();
    let antwort = null;
    try { antwort = text ? JSON.parse(text) : null; } catch (e) { /* keine Angabe zum Fehler */ }
    if (!res.ok) throw { status: res.status, code: (antwort && (antwort.error_code || antwort.code)) || '', text: (antwort && (antwort.message || antwort.msg)) || '' };
    return antwort;
  }
  const rpc = (name, daten) => rufe('/rest/v1/rpc/' + name, daten, zugang && zugang.token);

  function fehlertext(x) {
    if (!x || (!x.netz && !x.status)) { console.error(x); return 'Das hat nicht geklappt. Lade die Seite neu.'; }
    if (x.netz) return 'Keine Verbindung. Prüf dein Netz und versuch es noch einmal.';
    if (x.status === 429) return 'Zu viele Versuche. Warte eine Minute und versuch es noch einmal.';
    const bekannt = {
      'courtfunk:changed_meanwhile': 'Der Verein wurde inzwischen in einem anderen Fenster geändert. Schließ das Fenster und lade die Seite neu.',
      'courtfunk:invalid_date': 'Das Ende muss nach dem Anlegen des Vereins und in den nächsten fünf Jahren liegen.',
      'courtfunk:invalid_note': 'Die Notiz ist zu lang, höchstens 500 Zeichen.',
      'courtfunk:not_found': 'Diesen Verein gibt es nicht mehr. Lade die Seite neu.',
    };
    return bekannt[x.text] || 'Das hat nicht geklappt. Versuch es gleich noch einmal.';
  }

  /** Abgelaufene Anmeldung oder fehlende Freischaltung: eigene Seite statt Fehlertext. */
  function sitzungVorbei(x) {
    if (!zugang || !x) return false;
    if (x.status === 401) {
      merken(null);
      zeigeAnmeldung('Deine Anmeldung ist abgelaufen. Melde dich bitte noch einmal an.');
      return true;
    }
    if (x.status === 403) {
      zeigeKeinZugang();
      return true;
    }
    return false;
  }

  // --- Seiten ---------------------------------------------------------------

  function seite(titel, ...teile) {
    document.querySelectorAll('dialog').forEach((d) => d.remove());
    const h = el('h1', null, titel);
    h.tabIndex = -1;
    app.replaceChildren(h, ...teile);
    return h;
  }

  function zeigeAnmeldung(hinweis, vorher) {
    app.className = 'schmal';
    const email = eingabe('email', { autocomplete: 'email', required: true, value: vorher || '' });
    const f = formular([feld('E-Mail-Adresse', email), knopf('Code anfordern', 'knopf')], async () => {
      const adresse = email.value.trim();
      if (!adresse || !email.checkValidity()) {
        f.querySelector('.meldung').textContent = 'Gib eine gültige E-Mail-Adresse ein.';
        email.focus();
        return;
      }
      try {
        // create_user: false – sonst legt jeder Tippfehler ein neues Konto an.
        await rufe('/auth/v1/otp', { email: adresse, create_user: false });
      } catch (x) {
        // Kein Konto: dieselbe Seite wie sonst, der Hinweis dort passt für beide Fälle.
        if (x.code !== 'otp_disabled' && x.code !== 'user_not_found') throw x;
      }
      zeigeCode(adresse);
    });
    seite('Anmelden', el('p', null, hinweis || 'Melde dich mit der E-Mail-Adresse deines Courtfunk-Kontos an.'), f);
    email.focus();
  }

  function zeigeCode(adresse) {
    app.className = 'schmal';
    const code = eingabe('text', { autocomplete: 'one-time-code', inputMode: 'numeric', maxLength: 12, required: true });
    const f = formular([feld('Code', code), knopf('Anmelden', 'knopf')], async () => {
      const ziffern = code.value.replace(/\D/g, '');
      let a;
      try {
        if (ziffern.length !== 6) throw { status: 403 };
        a = await rufe('/auth/v1/verify', { type: 'email', email: adresse, token: ziffern });
      } catch (x) {
        if (x.netz || x.status === 429 || x.status >= 500) throw x;
        f.querySelector('.meldung').textContent = 'Der Code stimmt nicht oder ist abgelaufen.';
        code.focus();
        return;
      }
      // Den Schlüssel zum Verlängern merken wir uns bewusst nicht.
      merken({ token: a.access_token, bis: Date.now() + a.expires_in * 1000 });
      await laden();
    });
    seite('Code eingeben',
      el('p', null, 'Gibt es ein Konto mit ' + adresse + ', ist eine Mail mit sechs Ziffern unterwegs. Der Code gilt zehn Minuten.'),
      f, knopf('Andere Adresse oder neuer Code', 'knopf-leise', () => zeigeAnmeldung(null, adresse)));
    code.focus();
  }

  function zeigeKeinZugang() {
    app.className = 'schmal';
    seite('Kein Zugang', el('p', null, 'Dieses Konto ist für diese Seite nicht freigeschaltet.')).focus();
  }

  async function laden() {
    app.className = 'schmal';
    seite('Vereine', el('p', 'hinweis', 'Lade Vereine …'));
    try {
      zeigeVereine(await rpc('operator_clubs'));
    } catch (x) {
      if (sitzungVorbei(x)) return;
      const p = meldung();
      p.textContent = fehlertext(x);
      seite('Vereine', p, knopf('Noch einmal versuchen', 'knopf', laden));
    }
  }

  const stand = (v) => (v.expired ? 'expired' : v.status);
  /** Was zur Testphase zu sagen ist; dauerhaft kostenlos hat kein Ende. */
  function ende(v) {
    if (v.status === 'free') return 'ohne Ende';
    return (v.expired ? 'endete am ' : v.status === 'paying' ? 'Testphase bis ' : 'bis ') + datum(v.trial_ends_on);
  }

  function zeigeVereine(u) {
    app.className = '';
    const zahlen = el('dl', 'zahlen');
    for (const [name, text] of [['all', 'Vereine gesamt'], ['trial', 'in Testphase'], ['paying', 'zahlend'], ['free', 'lebenslang kostenlos'], ['expired', 'abgelaufen']]) {
      const box = el('div');
      box.append(el('dt', null, text), el('dd', null, String(u.totals[name])));
      zahlen.append(box);
    }
    const liste = el('ul', 'vereine');
    for (const v of u.clubs) {
      const li = el('li');
      const wer = el('div', 'wer');
      wer.append(el('h2', null, v.name), el('p', 'hinweis', (v.city ? v.city + ' · ' : '') + 'angelegt am ' + datum(v.created_on)));
      if (v.note) wer.append(el('p', 'notiz', v.note));
      const wie = el('div', 'wie');
      wie.append(el('span', 'marke-status ' + stand(v), STATUS[stand(v)]), el('span', 'hinweis', ende(v)));
      const b = knopf('Ändern', 'knopf-leise', () => zeigeDialog(v, u.today));
      b.setAttribute('aria-label', v.name + ' ändern');
      b.dataset.verein = v.id;
      li.append(wer, wie, b);
      liste.append(li);
    }
    seite('Vereine', zahlen, u.clubs.length ? liste : el('p', null, 'Noch gibt es keinen Verein.'));
  }

  function verlauf(v) {
    const box = el('details', 'verlauf');
    box.append(el('summary', null, 'Verlauf'));
    const ul = el('ul');
    for (const e of v.log) {
      const li = el('li');
      li.append(el('span', null, STATUS[e.status] + (e.status === 'free' ? '' : ', Testphase bis ' + datum(e.trial_ends_on)) + (e.note_changed ? ', Notiz geändert' : '')),
        el('span', 'hinweis', zeitpunkt(e.changed_at)));
      ul.append(li);
    }
    const anfang = el('li');
    anfang.append(el('span', null, 'Verein angelegt, Testphase beginnt'), el('span', 'hinweis', datum(v.created_on)));
    ul.append(anfang);
    box.append(ul);
    return box;
  }

  function zeigeDialog(v, heute) {
    const d = el('dialog');
    const titel = el('h2', null, v.name);
    titel.id = 'dialog-titel';
    d.setAttribute('aria-labelledby', titel.id);

    const wahl = el('fieldset');
    wahl.append(el('legend', 'feld-name', 'Status'));
    for (const s of ['trial', 'paying', 'free']) {
      const l = el('label', 'wahl');
      l.append(eingabe('radio', { name: 'status', value: s, checked: s === v.status }), el('span', null, STATUS[s]));
      wahl.append(l);
    }
    const tag = eingabe('date', { value: v.trial_ends_on, min: v.created_on, required: true });
    const schnell = el('div', 'schnell');
    for (const n of [1, 3]) {
      schnell.append(knopf(n === 1 ? '+ 1 Monat' : '+ 3 Monate', 'knopf-leise', () => {
        // Ab dem eingetragenen Ende; ist es schon vorbei, ab heute.
        tag.value = plusMonate(tag.value > heute ? tag.value : heute, n);
      }));
    }
    const notiz = eingabe('textarea', { value: v.note || '', maxLength: 500, rows: 3 });
    const f = formular([
      wahl, feld('Letzter Tag der Testphase', tag), schnell,
      feld('Notiz', notiz, 'Nur auf dieser Seite sichtbar. Bitte keine Namen oder Angaben zu Personen.'),
      verlauf(v), knopf('Speichern', 'knopf'), knopf('Abbrechen', 'knopf-leise', () => { d.close(); d.remove(); }),
    ], async () => {
      if (!tag.value) {
        f.querySelector('.meldung').textContent = 'Gib den letzten Tag der Testphase an.';
        tag.focus();
        return;
      }
      const u = await rpc('operator_set_club_status', {
        p_club: v.id, p_version: v.version, p_status: f.querySelector('input[name=status]:checked').value,
        p_trial_ends_on: tag.value, p_note: notiz.value,
      });
      zeigeVereine(u);
      const wieder = [...app.querySelectorAll('[data-verein]')].find((b) => b.dataset.verein === v.id);
      if (wieder) wieder.focus();
    });
    d.append(titel, f);
    // Auch mit der Esc-Taste.
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
  }

  abmelden.addEventListener('click', () => {
    const token = zugang && zugang.token;
    merken(null);
    zeigeAnmeldung('Du bist abgemeldet.');
    // scope=local: nur diese Sitzung, App und Web-App bleiben angemeldet.
    if (token) rufe('/auth/v1/logout?scope=local', {}, token).catch(() => {});
  });

  merken(erinnern());
  if (zugang) laden();
  else zeigeAnmeldung();
})();
