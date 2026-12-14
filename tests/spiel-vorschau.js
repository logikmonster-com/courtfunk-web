// Lokale Vorschau der öffentlichen Seite /spiel/ ohne Server (wird nicht
// veröffentlicht, _config.yml schließt tests/ aus). Ersetzt den Abruf von
// public_share durch erfundene Daten: Heim- und Auswärtsspiel (#38),
// laufender Tiebreak und 7⁷:6⁵ (#37), Gegner gekürzt (courtfunk#40).
// Öffnen: tests/spiel-vorschau.html#s000…0 (Spieltag auswärts),
//         #s111…1 (Spieltag heim), #v000…0 (Live-Seite des Vereins).
(function () {
  'use strict';
  const now = Date.now();
  const at = (min) => new Date(now - min * 60000).toISOString();
  const set = (own, opp, tbOwn, tbOpp) => Object.assign({ own: own, opp: opp }, tbOwn == null ? {} : { tb_own: tbOwn, tb_opp: tbOpp });

  function fixture(isHome, opponent) {
    return {
      team: { name: 'Herren 40', league: 'Bezirksliga', format: 'four', third_set: 'match_tiebreak' },
      opponent: opponent,
      is_home: isHome,
      starts_at: at(120),
      cancelled: false,
      final: false,
      lineup_published: true,
      nuliga_result: null,
      rubbers: [
        { kind: 'single', number: 1, players: ['B. B.'], opponents: ['Gegner 1'], sets: [set(6, 4), set(6, 3)], status: 'finished', outcome: 'normal', winner: 'own', first_server: null },
        { kind: 'single', number: 2, players: ['C. C.'], opponents: ['Gegner 2'], sets: [set(6, 4), set(6, 6, 5, 4)], status: 'live', outcome: 'normal', winner: null, first_server: 'own' },
        { kind: 'single', number: 3, players: ['X. P.'], sets: [set(3, 6), set(1, 6)], status: 'finished', outcome: 'normal', winner: 'opp', first_server: null },
        { kind: 'single', number: 4, players: ['D. D.'], sets: [set(7, 6, 7, 5), set(6, 2)], status: 'finished', outcome: 'normal', winner: 'own', first_server: null },
      ],
      events: [
        { id: 1, rubber: 'single-1', action: 'score', after: { sets: [set(6, 4), set(6, 3)], status: 'finished', outcome: 'normal', winner: 'own' }, at: at(60) },
        { id: 2, rubber: 'single-3', action: 'score', after: { sets: [set(3, 6), set(1, 6)], status: 'finished', outcome: 'normal', winner: 'opp' }, at: at(40) },
        { id: 2.2, rubber: 'single-4', action: 'score', after: { sets: [set(6, 6, 6, 5)], status: 'live', outcome: 'normal', winner: null }, at: at(35) },
        { id: 2.3, rubber: 'single-4', action: 'score', after: { sets: [set(7, 6, 7, 5)], status: 'live', outcome: 'normal', winner: null }, at: at(34) },
        { id: 2.5, rubber: 'single-4', action: 'score', after: { sets: [set(7, 6, 7, 5), set(6, 2)], status: 'finished', outcome: 'normal', winner: 'own' }, at: at(20) },
        { id: 3, rubber: 'single-2', action: 'score', after: { sets: [set(6, 4)], status: 'live', outcome: 'normal', winner: null }, at: at(10) },
        { id: 4, rubber: 'single-2', action: 'score', after: { sets: [set(6, 4), set(6, 6, 5, 4)], status: 'live', outcome: 'normal', winner: null }, at: at(1) },
      ],
    };
  }

  const club = { name: 'TC Sandplatz', short_name: 'TCS', primary_color: '#C8553D', secondary_color: '#1F4D3A' };
  window.fetch = async function () {
    const key = location.hash.slice(1);
    const data = key.startsWith('v')
      ? { kind: 'club', club: club, fixtures: [fixture(false, 'TC Blau-Weiß'), fixture(true, 'TC Grün')] }
      : { kind: 'fixture', club: club, fixture: key.startsWith('s1') ? fixture(true, 'TC Grün') : fixture(false, 'TC Blau-Weiß') };
    return { ok: true, json: async () => data };
  };
})();
