// Courtfunk – Rechenregeln der Turnier-Webseite (courtfunk#185).
// Nachbau der Dart-Funktionen aus der App (lib/data/turnier.dart,
// turnier_tabelle.dart, turnierbaum.dart). Zählweise und Sätze kommen aus
// spiel-logik.js. Ändern sich die Regeln in der App, hier mitziehen: Beide
// rechnen dieselben Testfälle (tests/turnier.html, turnier_webseite_faelle.json).
// Ein Turnier steht hier so, wie public_share es liefert; Spieler haben
// Nummern (no), a/b sind diese Nummern, winner ist "own" (a) oder "opp" (b).
(function (root) {
  'use strict';
  const S = root.CourtfunkSpiel;

  const gespielt = (m) => m.winner === 'own' || m.winner === 'opp';
  const freilos = (m) => m.bye_a || m.bye_b;
  const erledigt = (m) => gespielt(m) || freilos(m);
  const sieger = (m) => (m.winner === 'own' ? m.a : m.winner === 'opp' ? m.b : null);
  /** Es gibt keinen Live-Stand: Ein Spiel ist offen oder beendet. */
  const score = (m) => S.score(gespielt(m) ? Object.assign({}, m, { status: 'finished' }) : {});

  const person = (t, no) => (no == null ? null : t.players.find((p) => p.no === no) || null);
  const spiele = (t, stage, group) => t.matches
    .filter((m) => m.stage === stage && (group == null || m.group === group))
    .sort((x, y) => x.round - y.round || x.number - y.number);
  const finale = (t, stage) => spiele(t, stage).pop() || null;
  const gruppenName = (nr) => String.fromCharCode(64 + nr);

  // --- Tabelle (turnier_tabelle.dart) ---------------------------------------
  // Siege, direkter Vergleich, Satzdifferenz, Spieldifferenz, Los. Trennt ein
  // Schritt nur teilweise, beginnt es für den Rest beim direkten Vergleich.

  function bloecke(liste, wert) {
    const nach = new Map();
    for (const p of liste) {
      const w = wert(p);
      if (!nach.has(w)) nach.set(w, []);
      nach.get(w).push(p);
    }
    return [...nach.keys()].sort((a, b) => b - a).map((w) => nach.get(w));
  }

  function tabelle(t, group) {
    const leute = t.players.filter((p) => p.group === group);
    const alle = spiele(t, 'group', group);
    const bilanz = new Map(leute.map((p) => [p.no, { gespielt: 0, siege: 0, saetze: [0, 0], spiele: [0, 0] }]));
    const gewertet = alle.filter((m) => gespielt(m) && bilanz.has(m.a) && bilanz.has(m.b));
    for (const m of gewertet) {
      const x = S.totals(score(m), t.third_set);
      [bilanz.get(m.a), bilanz.get(m.b)].forEach((b, i) => {
        const j = 1 - i;
        b.gespielt++;
        b.siege += x.points[i];
        b.saetze[0] += x.sets[i];
        b.saetze[1] += x.sets[j];
        b.spiele[0] += x.games[i];
        b.spiele[1] += x.games[j];
      });
    }
    const differenz = (was) => (p) => bilanz.get(p.no)[was][0] - bilanz.get(p.no)[was][1];
    const reihe = [];
    function ordne(gleiche, bisher) {
      if (gleiche.length === 1) {
        reihe.push([gleiche[0], bisher]);
        return;
      }
      const nummern = new Set(gleiche.map((p) => p.no));
      const schritte = [
        ['direkter Vergleich', (p) => gewertet.filter((m) => nummern.has(m.a) && nummern.has(m.b) && sieger(m) === p.no).length],
        ['Satzdifferenz', differenz('saetze')],
        ['Spieldifferenz', differenz('spiele')],
        ['Los', (p) => -p.lot],
      ];
      for (const [grund, wert] of schritte) {
        const b = bloecke(gleiche, wert);
        if (b.length === 1) continue;
        b.forEach((block) => ordne(block, grund));
        return;
      }
      gleiche.forEach((p) => reihe.push([p, 'Los']));
    }
    bloecke(leute, (p) => bilanz.get(p.no).siege).forEach((block) => ordne(block, null));
    const fertig = alle.every(gespielt);
    return reihe.map(([p, grund]) => {
      const b = bilanz.get(p.no);
      return {
        no: p.no, siege: b.siege, niederlagen: b.gespielt - b.siege,
        saetze: b.saetze, spiele: b.spiele, grund: fertig ? grund : null,
      };
    });
  }

  // --- Endrunde und Turnierbaum (turnier.dart, turnierbaum.dart) ------------

  const feldName = (t, stage) => (stage === 'consolation' ? 'Trostrunde' : t.phase === 'bracket' ? 'Hauptfeld' : 'Endrunde');

  function durchgangName(t, stage, round) {
    return ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale'][finale(t, stage).round - round] || 'Runde ' + round;
  }

  function spielName(t, m) {
    if (m.stage === 'group') return 'Gruppe ' + gruppenName(m.group) + ', Runde ' + m.round;
    if (m.stage === 'spiral') return 'Runde ' + m.round;
    if (m.stage === 'substitute') return 'Ersatzspiel ' + m.number;
    const name = durchgangName(t, m.stage, m.round);
    if (name === 'Finale') return name;
    return name.startsWith('Runde') ? name + ', Spiel ' + m.number : name + ' ' + m.number;
  }

  /** Wer aus Spiel nr der ersten Runde in die Trostrunde kommt, solange es offen ist. */
  function trostPlatz(t, nr) {
    const m = t.matches.find((x) => x.stage === 'main' && x.round === 1 && x.number === nr);
    if (!m) return 'steht noch nicht fest';
    const weiter = person(t, freilos(m) ? (m.a == null ? m.b : m.a) : sieger(m));
    return weiter ? 'vielleicht ' + weiter.name : 'Verlierer ' + spielName(t, m);
  }

  /** seite: "own" (a) oder "opp" (b). Name oder „Sieger Halbfinale 1“, „Freilos“ … */
  function seitenName(t, m, seite) {
    const vorn = seite === 'own';
    const p = person(t, vorn ? m.a : m.b);
    if (p) return p.name;
    if (vorn ? m.bye_a : m.bye_b) return 'Freilos';
    const nr = m.number * 2 - (vorn ? 1 : 0);
    if (t.phase === 'bracket' && m.stage === 'consolation' && m.round === 1) return trostPlatz(t, nr);
    const vorher = t.matches.find((x) => x.stage === m.stage && x.round === m.round - 1 && x.number === nr);
    return vorher ? 'Sieger ' + spielName(t, vorher) : 'steht noch nicht fest';
  }

  /** Zahlen neben dem Namen im Baum: „6 3 10“, „n. a.“, „3 Aufg.“. */
  function seitenStand(m, seite) {
    if (!gespielt(m)) return '';
    const verliert = m.winner !== seite;
    if (m.outcome === 'walkover') return verliert ? 'n. a.' : '';
    const teile = m.sets.map((x) => (seite === 'own' ? x.own : x.opp));
    if (verliert && m.outcome === 'retired') teile.push('Aufg.');
    return teile.join(' ');
  }

  /** Die erste Runde mit einem offenen Spiel, sonst die letzte. */
  function aktuelleRunde(t, stage) {
    const liste = spiele(t, stage);
    return (liste.find((m) => !erledigt(m)) || liste[liste.length - 1]).round;
  }

  /** Sieger von Endrunde bzw. Trostrunde, sobald das Finale entschieden ist. */
  function feldSieger(t, stage) {
    const f = finale(t, stage);
    if (!f) return null;
    if (!freilos(f)) return person(t, sieger(f));
    const no = f.a == null ? f.b : f.a;
    const hatte = spiele(t, stage).some((m) => gespielt(m) && (m.a === no || m.b === no));
    return no != null && hatte ? person(t, no) : null;
  }

  const gruppenFertig = (t) => spiele(t, 'group').length > 0 && spiele(t, 'group').every(gespielt);

  /** Wer das Turnier gewinnt; der Korkenzieher hat keinen Sieger. */
  function turnierSieger(t) {
    if (t.phase === 'groups') return t.groups === 1 && gruppenFertig(t) ? person(t, tabelle(t, 1)[0].no) : null;
    return t.phase === 'knockout' || t.phase === 'bracket' ? feldSieger(t, 'main') : null;
  }

  function beendet(t) {
    if (t.phase === 'entry') return false;
    if (t.phase === 'groups') return gruppenFertig(t) && t.groups !== 2 && t.groups !== 4;
    return t.matches.every(t.phase === 'bracket' ? erledigt : gespielt);
  }

  /** Wo das Turnier steht: „Anmeldung läuft“, „Gruppenphase“, „Viertelfinale“ … */
  function stand(t) {
    if (t.phase === 'entry') return t.entry_open ? 'Anmeldung läuft' : 'Anmeldung geschlossen';
    if (beendet(t)) return 'Beendet';
    if (t.phase === 'groups') return 'Gruppenphase';
    if (t.phase === 'spiral') return 'Korkenzieher';
    if (feldSieger(t, 'main')) return 'Trostrunde';
    return t.phase === 'knockout' ? 'Endrunde' : durchgangName(t, 'main', aktuelleRunde(t, 'main'));
  }

  root.CourtfunkTurnier = {
    gespielt, freilos, erledigt, sieger, score, person, spiele, finale, gruppenName, tabelle, feldName, durchgangName,
    spielName, seitenName, seitenStand, aktuelleRunde, feldSieger, turnierSieger, beendet, stand,
  };
})(typeof window !== 'undefined' ? window : globalThis);
