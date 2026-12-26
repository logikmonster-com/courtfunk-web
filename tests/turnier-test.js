// Prüfungen für assets/turnier-logik.js. turnier_webseite_faelle.json ist die
// unveränderte Kopie aus dem Repo courtfunk (test/daten/): Turniere, wie der
// Server sie liefert, und was die App daraus rechnet. Hier muss dasselbe
// herauskommen – auch bei Gleichstand.
(async function () {
  const T = window.CourtfunkTurnier;
  const out = [];
  let failed = 0;
  function eq(name, actual, expected) {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a === e) out.push('ok    ' + name);
    else { failed++; out.push('FEHLER ' + name + '\n      erwartet ' + e + '\n      erhalten ' + a); }
  }
  const faelle = await (await fetch('turnier_webseite_faelle.json', { cache: 'no-store' })).json();
  eq('genug Testfälle', faelle.length > 50, true);
  const gruende = new Set();
  for (const f of faelle) {
    const t = f.turnier, e = f.erwartet;
    eq(f.fall + ': beendet', T.beendet(t), e.beendet);
    eq(f.fall + ': Sieger', (T.turnierSieger(t) || { name: null }).name, e.sieger);
    eq(f.fall + ': Trostrunde', (T.feldSieger(t, 'consolation') || { name: null }).name, e.trost);
    e.tabellen.forEach((tabelle, i) => {
      eq(f.fall + ': Tabelle ' + T.gruppenName(i + 1), T.tabelle(t, i + 1), tabelle);
      tabelle.forEach((z) => gruende.add(z.grund));
    });
    for (const [feld, b] of Object.entries(e.baum)) {
      eq(f.fall + ': aktuelle Runde ' + feld, T.aktuelleRunde(t, feld), b.aktuell);
      eq(f.fall + ': Spiele ' + feld, T.spiele(t, feld).map((m) => [
        T.durchgangName(t, feld, m.round), T.spielName(t, m), T.seitenName(t, m, 'own'), T.seitenName(t, m, 'opp'),
        T.seitenStand(m, 'own'), T.seitenStand(m, 'opp'),
      ]), b.spiele);
    }
  }
  eq('jede Art von Gleichstand kommt vor', [...gruende].map(String).sort(), ['Los', 'Satzdifferenz', 'Spieldifferenz', 'direkter Vergleich', 'null']);

  // Wo das Turnier steht.
  const mit = (fall) => T.stand(faelle.find((f) => f.fall === fall).turnier);
  eq('Stand: Anmeldung', [T.stand({ phase: 'entry', entry_open: true }), T.stand({ phase: 'entry', entry_open: false })], ['Anmeldung läuft', 'Anmeldung geschlossen']);
  eq('Stand: Gruppen', [mit('Gruppen 2 × ' + faelle.find((f) => /^Gruppen 2 .*läuft/.test(f.fall)).fall.match(/× (\d)/)[1] + ', läuft'), mit('Endrunde mit 4 Gruppen'), mit('Endrunde mit 4 Gruppen, fertig')], ['Gruppenphase', 'Endrunde', 'Beendet']);
  eq('Stand: Baum', [mit('Baum 16, ausgelost'), mit('Baum 16, erste Runde gespielt'), mit('Baum 16, Hauptfeld gespielt'), mit('Baum 16, fertig')], ['Achtelfinale', 'Viertelfinale', 'Trostrunde', 'Beendet']);
  const spiral = (winner) => ({ phase: 'spiral', players: [{ no: 1, name: 'A. K.' }, { no: 2, name: 'B. V.' }], matches: [{ stage: 'spiral', round: 1, number: 1, a: 1, b: 2, sets: [], outcome: 'walkover', winner: winner }] });
  eq('Stand: Korkenzieher ohne Sieger', [T.stand(spiral(null)), T.stand(spiral('opp')), T.turnierSieger(spiral('opp'))], ['Korkenzieher', 'Beendet', null]);

  out.push('', failed ? failed + ' FEHLER' : 'Alle Prüfungen ok');
  document.getElementById('out').textContent = out.join('\n');
  document.title = failed ? 'FEHLER: ' + failed : 'Alle Prüfungen ok';
})();
