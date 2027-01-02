// Prüfungen für assets/spiel-logik.js – gleiche Erwartungen wie die Dart-Tests der App
// (test/live13_test.dart, test/ticker26_test.dart, test/zeichen28_test.dart).
(function () {
  const L = window.CourtfunkSpiel;
  const out = [];
  let failed = 0;
  function eq(name, actual, expected) {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a === e) out.push('ok    ' + name);
    else { failed++; out.push('FEHLER ' + name + '\n      erwartet ' + e + '\n      erhalten ' + a); }
  }
  const sc = (sets, status, winner, outcome) => L.score({ sets: sets.map(([o, p, to, tp]) => Object.assign({ own: o, opp: p }, to == null ? {} : { tb_own: to, tb_opp: tp })), status: status, winner: winner || null, outcome: outcome || 'normal' });
  const MT = 'match_tiebreak';

  // Gesamtstand
  eq('2:0 gewonnen', L.totals(sc([[6, 4], [6, 3]], 'finished', 'own'), MT), { points: [1, 0], sets: [2, 0], games: [12, 7] });
  eq('kampflos zählt 6:0 6:0', L.totals(L.score({ sets: [], status: 'finished', outcome: 'walkover', winner: 'own' }), MT), { points: [1, 0], sets: [2, 0], games: [12, 0] });
  eq('Aufgabe: laufender Satz für den Sieger', L.totals(sc([[6, 4], [2, 1]], 'finished', 'own', 'retired'), MT), { points: [1, 0], sets: [2, 0], games: [12, 5] });
  eq('Match-Tiebreak zählt 1:0', L.totals(sc([[6, 4], [3, 6], [10, 8]], 'finished', 'own'), MT), { points: [1, 0], sets: [2, 1], games: [10, 10] });
  eq('laufend zählt nicht', L.totals(sc([[3, 2]], 'live'), MT).points, [0, 0]);
  eq('Anzeige mit Tiebreak und MTB', L.formatScore(sc([[7, 6, 7, 5], [4, 6], [10, 7]], 'finished', 'own'), MT), '7:6 (7:5)  4:6  [10:7]');
  eq('Tiebreak-Punkte hochgestellt (#37)', L.formatScore(sc([[7, 6, 7, 5], [6, 7, 10, 12]], 'finished', 'opp'), 'set', true), '7⁷:6⁵  6¹⁰:7¹²');
  eq('nur Verlierer eingetragen: Sieger 7 bzw. zwei mehr', [L.formatSet(L.score({ sets: [{ own: 7, opp: 6, tb_opp: 5 }] }).sets[0], 0, MT), L.formatSet(L.score({ sets: [{ own: 6, opp: 7, tb_own: 9 }] }).sets[0], 0, MT)], ['7:6 (7:5)', '6:7 (9:11)']);
  eq('Anzeige Aufgabe', L.formatScore(sc([[6, 4], [2, 1]], 'finished', 'own', 'retired'), MT), '6:4  2:1  Aufgabe');

  // Aufschlag und Breaks
  eq('Aufschlag nach drei Spielen', L.currentServer(sc([[2, 1]], 'live'), 'own', MT), 'opp');
  eq('Aufschlag über Satzgrenzen', L.currentServer(sc([[6, 3], [0, 0]], 'live'), 'own', MT), 'opp');
  eq('Match-Tiebreak: erster Punkt', L.currentServer(sc([[6, 4], [4, 6], [0, 0]], 'live'), 'own', MT), 'own');
  eq('Match-Tiebreak: zweiter Punkt', L.currentServer(sc([[6, 4], [4, 6], [1, 0]], 'live'), 'own', MT), 'opp');
  eq('Match-Tiebreak: dritter Punkt', L.currentServer(sc([[6, 4], [4, 6], [1, 1]], 'live'), 'own', MT), 'opp');
  eq('Match-Tiebreak: vierter Punkt', L.currentServer(sc([[6, 4], [4, 6], [2, 1]], 'live'), 'own', MT), 'own');
  eq('kein Aufschlag ohne Angabe', L.currentServer(sc([[2, 1]], 'live'), null, MT), null);
  eq('kein Aufschlag nach dem Ende', L.currentServer(sc([[6, 0], [6, 0]], 'finished', 'own'), 'own', MT), null);
  eq('kein Break vorn bei 2:1', L.breakLeader(sc([[2, 1]], 'live'), 'own', MT), null);
  eq('Break vorn bei 3:1', L.breakLeader(sc([[3, 1]], 'live'), 'own', MT), 'own');
  eq('Gegner mit Break vorn', L.breakLeader(sc([[0, 2]], 'live'), 'own', MT), 'opp');

  // Tiebreak live (#37)
  const tb = (o, p) => sc([[6, 6, o, p]], 'live');
  eq('Tiebreak: Aufschlag erster Punkt', L.currentServer(tb(null, null), 'own', MT), 'own');
  eq('Tiebreak: zweiter und dritter Punkt', [L.currentServer(tb(1, 0), 'own', MT), L.currentServer(tb(1, 1), 'own', MT)], ['opp', 'opp']);
  eq('Tiebreak: vierter Punkt', L.currentServer(tb(2, 1), 'own', MT), 'own');
  eq('nach dem Tiebreak beginnt, wer zuerst zurückschlug', L.currentServer(sc([[7, 6, 7, 5], [0, 0]], 'live'), 'own', MT), 'opp');
  eq('laufender Tiebreak als Text', L.formatScore(tb(5, 4), MT), '6:6 (TB 5:4)');
  eq('laufender Tiebreak in der Anzeige', L.formatScore(tb(5, 4), MT, true), '6:6');
  eq('Heim: laufender Tiebreak', L.homeFirst(true).liveTiebreak(tb(5, 4).sets[0], 0, MT), '5:4');
  eq('kein Tiebreak bei 6:6 im Match-Tiebreak', L.isLiveTiebreak({ own: 6, opp: 6 }, 2, MT), false);

  // Automatischer Ticker
  const ev = (id, rubber, after, action) => ({ id: id, rubber: rubber, action: action || 'score', after: after, at: '2026-12-12T10:0' + (id % 10) + ':00Z' });
  const st = (sets, status, winner, outcome) => ({ sets: sets.map(([o, p]) => ({ own: o, opp: p })), status: status, outcome: outcome || 'normal', winner: winner || null });
  const breaks = [ev(1, 'single-1', st([[0, 1]], 'live')), ev(2, 'single-1', st([[1, 1]], 'live'))];
  eq('Breaks in beide Richtungen', L.autoTicker(breaks, { 'single-1': 'own' }, MT, 'TCS', 'TC Gegner').map((t) => t.text),
    ['Break kassiert – 0:1', 'Break zum 1:1']);
  eq('Rückgängig nimmt den Eintrag zurück', L.autoTicker(breaks.concat([ev(3, 'single-1', st([[0, 1]], 'live'), 'undo')]), { 'single-1': 'own' }, MT, 'TCS', 'TC Gegner').map((t) => t.text),
    ['Break kassiert – 0:1']);
  eq('ohne Aufschlagseite keine Breaks', L.autoTicker(breaks, {}, MT, 'TCS', 'TC Gegner').length, 0);
  const match = [
    ev(10, 'single-2', st([[6, 0], [6, 0]], 'finished', 'own')),
    ev(11, 'single-1', st([], 'finished', 'opp', 'walkover')),
    ev(12, null, null, 'finalize'),
  ];
  eq('Satz, Sieg, Zwischen- und Endstand', L.autoTicker(match, {}, MT, 'TCS', 'TC Gegner').map((t) => t.text),
    ['Satz an TCS 6:0', 'Gewonnen 6:0 6:0', 'Zwischenstand 1:0', 'Kampflos an TC Gegner', 'Zwischenstand 1:1', 'Endstand 1:1']);
  eq('Wieder geöffnet: kein Endstand', L.autoTicker(match.concat([ev(13, null, null, 'reopen')]), {}, MT, 'TCS', 'TC Gegner').map((t) => t.type).includes('finalScore'), false);
  eq('Aufgabe', L.autoTicker([ev(20, 'double-1', st([[6, 4], [2, 1]], 'finished', 'own', 'retired'))], {}, MT, 'TCS', 'TC Gegner').map((t) => t.text),
    ['Aufgabe beim Stand 6:4 2:1 – Partie an TCS', 'Zwischenstand 1:0']);

  // Heimmannschaft vorne (#38) – wie test/heim38_test.dart der App
  const H = L.homeFirst(true), A = L.homeFirst(false);
  eq('Heimspiel: wir vorne', [H.sides, H.versus('TCS', 'TC Blau'), H.points([4, 2])], [['own', 'opp'], 'TCS – TC Blau', '4:2']);
  eq('Ohne Angabe gilt Heimspiel', L.homeFirst(undefined).sides, ['own', 'opp']);
  eq('Auswärts: Gegner vorne', [A.sides, A.versus('TCS', 'TC Blau'), A.points([4, 2]), A.games(3, 1)], [['opp', 'own'], 'TC Blau – TCS', '2:4', '1:3']);
  eq('Auswärts: Sätze gedreht', A.formatScore(sc([[7, 6, 7, 5], [4, 6], [10, 7]], 'finished', 'own'), MT), '6:7 (5:7)  6:4  [7:10]');
  eq('Auswärts: Tiebreak-Punkte hochgestellt', A.formatScore(sc([[7, 6, 7, 5]], 'live'), MT, true), '6⁵:7⁷');
  eq('Auswärts: laufender Tiebreak gedreht', A.liveTiebreak(L.score({ sets: [{ own: 6, opp: 6, tb_own: 5, tb_opp: 4 }] }).sets[0], 0, MT), '4:5');
  eq('Auswärts: Aufgabe gedreht', A.formatScore(sc([[6, 4], [2, 1]], 'finished', 'own', 'retired'), MT), '4:6  1:2  Aufgabe');
  eq('Auswärts: kampflos', A.formatScore(L.score({ sets: [], status: 'finished', outcome: 'walkover', winner: 'own' }), MT), 'kampflos');
  eq('Heim: Anzeige unverändert', H.formatScore(sc([[6, 4], [2, 1]], 'finished', 'own', 'retired'), MT), L.formatScore(sc([[6, 4], [2, 1]], 'finished', 'own', 'retired'), MT));
  eq('Auswärts: Ticker-Breaks gedreht', L.autoTicker(breaks, { 'single-1': 'own' }, MT, 'TCS', 'TC Gegner', A).map((t) => t.text),
    ['Break kassiert – 1:0', 'Break zum 1:1']);
  eq('Auswärts: Satz, Sieg, Zwischen- und Endstand gedreht', L.autoTicker(match, {}, MT, 'TCS', 'TC Gegner', A).map((t) => t.text),
    ['Satz an TCS 0:6', 'Gewonnen 0:6 0:6', 'Zwischenstand 0:1', 'Kampflos an TC Gegner', 'Zwischenstand 1:1', 'Endstand 1:1']);
  eq('Auswärts: Aufgabe im Ticker gedreht', L.autoTicker([ev(20, 'double-1', st([[6, 4], [2, 1]], 'finished', 'own', 'retired'))], {}, MT, 'TCS', 'TC Gegner', A).map((t) => t.text),
    ['Aufgabe beim Stand 4:6 1:2 – Partie an TCS', 'Zwischenstand 0:1']);
  const tbEv = (id, sets, status, winner) => ev(id, 'single-1', { sets: sets.map(([o, p, to, tp]) => Object.assign({ own: o, opp: p }, to == null ? {} : { tb_own: to, tb_opp: tp })), status: status, outcome: 'normal', winner: winner || null });
  const tbEvents = [tbEv(30, [[6, 6]], 'live'), tbEv(31, [[6, 6, 6, 5]], 'live'), tbEv(32, [[7, 6, 7, 5]], 'live')];
  eq('Ticker: Tiebreak an … (Heim)', L.autoTicker(tbEvents, {}, MT, 'TCS', 'TC Gegner', H).map((t) => t.text), ['Tiebreak an TCS 7:5', 'Satz an TCS 7:6 (7:5)']);
  eq('Ticker: Tiebreak an … (Auswärts gedreht)', L.autoTicker(tbEvents, {}, MT, 'TCS', 'TC Gegner', A).map((t) => t.text), ['Tiebreak an TCS 5:7', 'Satz an TCS 6:7 (5:7)']);

  // Korrekturen (courtfunk#229, test/ergebnisse229_test.dart)
  const gehalten = [[1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 1], [3, 2]].map((x, i) => tbEv(40 + i, [x], 'live'));
  eq('Ticker: versehentliches Minus und zurück ergibt kein Break', L.autoTicker(gehalten, { 'single-1': 'own' }, MT, 'TCS', 'TC Gegner', H).map((t) => t.text), []);
  eq('Ticker: Tiebreak-Stand nachgetragen, kein Tiebreak-Eintrag', L.autoTicker([tbEv(30, [[6, 6]], 'live'), tbEv(31, [[7, 6]], 'live'), tbEv(32, [[7, 6, null, 5]], 'live')].map((e) => (e.id === 32 ? Object.assign({}, e, { after: Object.assign({}, e.after, { sets: [{ own: 7, opp: 6, tb_opp: 5 }] }) }) : e)), {}, MT, 'TCS', 'TC Gegner', H).map((t) => t.text), ['Satz an TCS 7:6 (7:5)']);
  const tk = (states, first) => L.autoTicker(states.map(([sets, status, winner, outcome], i) => ev(40 + i, 'single-1', st(sets, status, winner, outcome))), { 'single-1': first || null }, MT, 'TCS', 'TC Gegner').map((t) => t.text);
  eq('Ergebnis berichtigt', tk([[[[6, 4], [6, 3]], 'finished', 'own'], [[[6, 4], [6, 2]], 'finished', 'own']]), ['Satz an TCS 6:4', 'Gewonnen 6:4 6:2', 'Zwischenstand 1:0']);
  eq('Kampflos für die falsche Seite', tk([[[], 'finished', 'own', 'walkover'], [[], 'finished', 'opp', 'walkover']]), ['Kampflos an TC Gegner', 'Zwischenstand 0:1']);
  eq('Fertiger Satz berichtigt', tk([[[[5, 4]], 'live'], [[[6, 4]], 'live'], [[[6, 3]], 'live']]), ['Satz an TCS 6:3']);
  eq('Früherer Satz berichtigt, Breaks danach bleiben', tk([[[[5, 4]], 'live'], [[[6, 4]], 'live'], [[[6, 4], [1, 0]], 'live'], [[[6, 4], [2, 0]], 'live'], [[[4, 6], [2, 0]], 'live']], 'own'), ['Satz an TC Gegner 4:6', 'Break zum 2:0']);
  eq('Rechnen bleibt aus eigener Sicht', L.totals(sc([[6, 4], [6, 3]], 'finished', 'own'), MT).points, [1, 0]);

  // Gegner am Spieltag (courtfunk#40): Server kürzt, Seite ordnet nur an.
  eq('ohne Gegner wie bisher', L.pairing(['B. B.'], [], L.homeFirst(true)), 'B. B.');
  eq('ohne Gegnerfeld (alter Server)', L.pairing(['B. B.', 'C. C.'], undefined, L.homeFirst(true)), 'B. B. / C. C.');
  eq('niemand bekannt', L.pairing([], [], L.homeFirst(true)), '–');
  eq('Heimspiel: wir vorne', L.pairing(['B. B.'], ['Gegner 1'], L.homeFirst(true)), 'B. B. – Gegner 1');
  eq('Auswärts: Gegner vorne', L.pairing(['B. B.', 'C. C.'], ['M. M.', 'P. P.'], L.homeFirst(false)), 'M. M. / P. P. – B. B. / C. C.');
  eq('nur Gegner bekannt', L.pairing([], ['Gegner 2'], L.homeFirst(true)), 'offen – Gegner 2');

  // Vereinskürzel und Farben
  eq('Kürzel TC Sandplatz', L.initials('TC Sandplatz'), 'TCS');
  eq('Kürzel ein Wort', L.initials('Sandplatz'), 'SA');
  eq('Kürzel mit Jahreszahl und e.V.', L.initials('TC Rot-Weiß 1880 Neustadt e.V.'), 'TCRW');
  for (const [p, s] of [['#C8553D', '#1F4D3A'], ['#B8E0FF', '#FFE0F0'], ['#39FF14', '#808080'], ['#FFD500', '#FFFFFF'], ['#000000', '#000000']]) {
    const c = L.clubColors(p, s);
    eq('lesbare Kopfzeile ' + p + '/' + s, L.contrast(c.header, c.onHeader) >= 4.5 && L.contrast(c.accentFill, c.onAccentFill) >= 4.5, true);
  }

  // Tageslicht (#92): Vereinsakzent je Tageszeit lesbar (mindestens 4,5 : 1).
  // Beispielfarben wie test/theme1_test.dart der App (Farbvorschau plus
  // Extremfälle), dazu ohne Verein (Courtfunk-Akzent).
  const ZEITEN = ['morgen', 'mittag', 'abend'];
  const BEISPIELE = ['#C8553D', '#D21F26', '#1E4FA3', '#FFD400', '#000000', '#FFFFFF', '#B8E0FF', '#39FF14', '#FFFF00', '#0000FF', null];
  for (const farbe of BEISPIELE) {
    for (const zeit of ZEITEN) {
      const a = L.akzentFarben(farbe, zeit);
      const g = L.TAGESZEITEN[zeit];
      const gruende = L.akzentGruende(zeit);
      const k = Math.min(...gruende.map((x) => L.contrast(a.akzentText, x)));
      const name = (farbe || 'ohne Verein') + ' ' + zeit;
      eq('Akzent-Text lesbar ' + name + ' (' + k.toFixed(2) + ' : 1)', k >= 4.5, true);
      eq('Schrift auf Akzent lesbar ' + name, L.contrast(a.aufAkzent, a.akzent) >= 4.5, true);
      eq('Akzent-Fläche hebt sich ab ' + name, L.contrast(a.akzent, g.grund) >= 3 && L.contrast(a.akzent, g.flaeche) >= 3, true);
    }
  }
  eq('Ungültige Farbe: Courtfunk-Akzent', L.akzentFarben('rot', 'mittag'), L.akzentFarben(null, 'mittag'));
  eq('Live: Tinte auf Ballgelb lesbar', L.contrast('#1C2030', '#D7F23A') >= 4.5, true);

  // Die Gründe und der Courtfunk-Akzent passen zu monsterform.css (tests/spiel.html bindet sie ein).
  const regeln = {};
  for (const blatt of document.styleSheets) {
    let liste;
    try { liste = blatt.cssRules; } catch (e) { continue; }
    for (const r of liste || []) {
      const m = r.selectorText && /^:root\[data-tageszeit="(\w+)"\]$/.exec(r.selectorText);
      if (m && !regeln[m[1]]) regeln[m[1]] = r.style;
    }
  }
  if (!Object.keys(regeln).length) {
    eq('monsterform.css geladen (über http://localhost öffnen)', false, true);
  }
  for (const zeit of ZEITEN) {
    const st = regeln[zeit];
    if (!st) continue;
    const css = (n) => st.getPropertyValue(n).trim().toUpperCase();
    eq('Grund ' + zeit + ' wie monsterform.css', [css('--grund'), css('--flaeche'), css('--leiste')], [L.TAGESZEITEN[zeit].grund, L.TAGESZEITEN[zeit].flaeche, L.TAGESZEITEN[zeit].leiste]);
    const a = L.akzentFarben(null, zeit);
    eq('Courtfunk-Akzent ' + zeit + ' wie monsterform.css', [a.akzent, a.aufAkzent, a.akzentText], [css('--akzent'), css('--auf-akzent'), css('--akzent-text')]);
  }

  out.push('', failed ? failed + ' FEHLER' : 'Alle Prüfungen ok');
  document.getElementById('out').textContent = out.join('\n');
  document.title = failed ? 'FEHLER: ' + failed : 'Alle Prüfungen ok';
})();
