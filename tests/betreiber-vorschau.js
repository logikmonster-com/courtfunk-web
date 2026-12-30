// Lokale Vorschau der Admin-Seite ohne Server (wird nicht veröffentlicht,
// _config.yml schließt tests/ aus). Ersetzt den Abruf bei Supabase durch
// erfundene Vereine und rechnet Status und Zahlen wie die Migration
// 20270112100000_vereinsstatus.sql im courtfunk-Repo.
// Öffnen: tests/betreiber-vorschau.html – Code 123456, jede Adresse geht.
//   #liste  gleich angemeldet   #kein-zugang  Konto ohne Freischaltung
//   #leer   noch kein Verein    #offline      Server nicht erreichbar
(function () {
  'use strict';
  const HEUTE = '2027-01-18';
  const log = (changed_at, status, trial_ends_on, note_changed) => ({ changed_at, status, trial_ends_on, note_changed });
  const v = (nr, name, city, created_on, status, trial_ends_on, note, eintraege) => ({
    id: '00000000-0000-4000-8000-00000000000' + nr, name, city, created_on, status, trial_ends_on, note: note || null,
    version: (eintraege || []).length, log: eintraege || [],
  });
  let vereine = [
    v(1, 'SV Beispielstadt, Tennisabteilung der Sportfreunde', 'Beispielstadt an der Musterach', '2026-12-20', 'trial', '2027-03-20'),
    v(2, 'TC <b>Fett</b> & Söhne', null, '2026-12-28', 'trial', '2027-03-28'),
    v(3, 'TC Grünblick', 'Musterdorf', '2026-10-02', 'trial', '2027-01-02'),
    v(4, 'TC Hinterfeld', 'Hinterfeld', '2026-09-14', 'paying', '2026-12-14', 'Zahlt ab Januar.', [log('2027-01-04T17:12:00Z', 'paying', '2026-12-14', true)]),
    v(5, 'TC Sandplatz', 'Musterstadt', '2026-12-10', 'free', '2027-03-10', 'Testverein der ersten Stunde.\nDauerhaft kostenlos.', [log('2027-01-12T09:30:00Z', 'free', '2027-03-10', true)]),
  ];
  if (location.hash) vereine[1].name = 'TC Nordfeld';
  const aufrufe = (window.betreiberAufrufe = []);

  function uebersicht() {
    const clubs = vereine.map((x) => Object.assign({}, x, { expired: x.status === 'trial' && x.trial_ends_on < HEUTE }));
    const n = (f) => clubs.filter(f).length;
    return {
      today: HEUTE, clubs,
      totals: {
        all: clubs.length, trial: n((x) => x.status === 'trial' && !x.expired), paying: n((x) => x.status === 'paying'),
        free: n((x) => x.status === 'free'), expired: n((x) => x.expired),
      },
    };
  }
  const antwort = (status, daten) => new Response(daten === undefined ? '' : JSON.stringify(daten), { status });
  const fehler = (status, message) => antwort(status, { code: '', message });

  window.fetch = async function (url, opts) {
    const pfad = new URL(url).pathname + new URL(url).search;
    const daten = JSON.parse(opts.body);
    aufrufe.push({ pfad, daten, token: opts.headers.Authorization || null });
    if (location.hash === '#offline') throw new TypeError('offline');
    if (pfad === '/auth/v1/otp') {
      return daten.email.startsWith('unbekannt') ? antwort(422, { error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }) : antwort(200, {});
    }
    if (pfad === '/auth/v1/verify') return daten.token === '123456' ? antwort(200, { access_token: 'vorschau', refresh_token: 'geheim', expires_in: 3600 }) : antwort(403, { error_code: 'otp_expired' });
    if (pfad.startsWith('/auth/v1/logout')) return antwort(200);
    if (opts.headers.Authorization !== 'Bearer vorschau') return fehler(401, 'JWT expired');
    if (location.hash === '#kein-zugang') return fehler(403, 'courtfunk:no_access');
    if (location.hash === '#leer') vereine = [];
    if (pfad.endsWith('/operator_set_club_status')) {
      const x = vereine.find((y) => y.id === daten.p_club);
      if (daten.p_version !== x.version) return fehler(400, 'courtfunk:changed_meanwhile');
      if (daten.p_trial_ends_on < x.created_on) return fehler(400, 'courtfunk:invalid_date');
      const notiz = daten.p_note.trim() || null;
      if (daten.p_status !== x.status || daten.p_trial_ends_on !== x.trial_ends_on || notiz !== x.note) {
        x.log = [log('2027-01-18T11:00:00Z', daten.p_status, daten.p_trial_ends_on, notiz !== x.note), ...x.log];
        Object.assign(x, { status: daten.p_status, trial_ends_on: daten.p_trial_ends_on, note: notiz, version: x.version + 1 });
      }
    }
    return antwort(200, uebersicht());
  };
  if (['#liste', '#leer', '#kein-zugang'].includes(location.hash)) {
    sessionStorage.setItem('courtfunk-betreiber-dev', JSON.stringify({ token: 'vorschau', bis: Date.now() + 3600000 }));
  } else {
    sessionStorage.removeItem('courtfunk-betreiber-dev');
  }
})();
