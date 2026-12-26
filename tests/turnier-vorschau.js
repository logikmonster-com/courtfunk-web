// Lokale Vorschau der Turnier-Webseite /turnier/ ohne Server (wird nicht
// veröffentlicht, _config.yml schließt tests/ aus). Ersetzt den Abruf von
// public_share durch erfundene Daten aus turnier_webseite_faelle.json, mit
// Initialen statt der Spielernamen.
// Öffnen: tests/turnier-vorschau.html#t<Zahl>00…0 (t und 32 Ziffern).
//   t0… Anmeldung läuft   t1… Gruppenphase      t2… Endrunde
//   t3… Endrunde fertig   t4… Baum mit 21       t5… Baum mit 13, fertig
//   t6… Korkenzieher      t7… Link gilt nicht mehr   t8… Baum mit 11, ändert sich
(function () {
  'use strict';
  const echt = window.fetch.bind(window);
  const faelle = echt('/tests/turnier_webseite_faelle.json').then((r) => r.json());
  const club = { name: 'TC Sandplatz', short_name: 'TCS', primary_color: '#C8553D', secondary_color: '#1F4D3A' };
  const kopf = { name: 'Clubmeisterschaft', starts_on: '2027-01-09', ends_on: '2027-01-10' };
  const ABC = 'ABCDEFGHJKLMNPRSTW';
  let abrufe = 0;

  function korkenzieher() {
    const m = (stage, round, number, a, b, sets, winner, outcome) => ({ stage: stage, group: 0, round: round, number: number, a: a, b: b, bye_a: false, bye_b: false, sets: sets.map(([o, p]) => ({ own: o, opp: p })), winner: winner || null, outcome: outcome || 'normal' });
    return {
      phase: 'spiral', mode: 'spiral', third_set: 'match_tiebreak', groups: null, entries: 6,
      players: [1, 2, 3, 4, 5, 6].map((no) => ({ no: no, name: '' })),
      matches: [
        m('spiral', 1, 1, 1, 2, [[6, 3], [4, 6], [10, 7]], 'own'), m('spiral', 1, 2, 3, 6, [[2, 6], [1, 3]], 'opp', 'retired'), m('spiral', 1, 3, 4, 5, [], 'own', 'walkover'),
        m('spiral', 2, 1, 1, 4, [], null), m('spiral', 2, 2, 2, 3, [], null), m('substitute', 1, 1, 2, 6, [], null),
      ],
    };
  }

  window.fetch = async function (url) {
    if (!String(url).includes('public_share')) return echt(url);
    const alle = await faelle;
    const fall = (name) => JSON.parse(JSON.stringify(alle.find((f) => f.fall === name || (name.test && name.test(f.fall))).turnier));
    abrufe++;
    const t = {
      0: () => ({ phase: 'entry', entries: 12, entry_open: true }),
      1: () => fall(/^Gruppen 4 .*läuft/),
      2: () => fall('Endrunde mit 4 Gruppen, erste Runde gespielt'),
      3: () => fall('Endrunde mit 4 Gruppen, fertig'),
      4: () => fall('Baum 21, erste Runde gespielt'),
      5: () => fall('Baum 13, fertig'),
      6: korkenzieher,
      8: () => fall(abrufe % 2 ? 'Baum 11, ausgelost' : 'Baum 11, erste Runde gespielt'),
    }[location.hash[2]];
    if (!t) return { ok: true, json: async () => null };
    const turnier = Object.assign(t(), kopf);
    (turnier.players || []).forEach((p) => { p.name = ABC[(p.no * 5) % ABC.length] + '. ' + ABC[(p.no * 7 + 3) % ABC.length] + '.' + (p.no > 18 ? ' 2' : ''); });
    return { ok: true, json: async () => ({ kind: 'tournament', club: club, now: new Date().toISOString(), tournament: turnier }) };
  };
})();
