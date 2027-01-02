// Courtfunk – Rechenregeln für die öffentliche Ergebnis-Seite (#14).
// Nachbau der Dart-Funktionen aus der App (lib/data/scoring.dart, serve.dart,
// ticker.dart): Gesamtstand, Aufschlag, Breaks und automatische Ticker-Einträge.
// Ändern sich die Regeln in der App, hier mitziehen (Prüfung: /tests/spiel.html).
// Seite = "own" (der teilende Verein), "opp" = Gegner.
(function (root) {
  'use strict';

  const other = (s) => (s === 'own' ? 'opp' : 'own');

  function set(raw) {
    return {
      own: raw.own | 0,
      opp: raw.opp | 0,
      tbOwn: raw.tb_own == null ? null : raw.tb_own | 0,
      tbOpp: raw.tb_opp == null ? null : raw.tb_opp | 0,
    };
  }

  /** Stand einer Partie aus dem JSON des Servers. */
  function score(raw) {
    raw = raw || {};
    return {
      sets: (raw.sets || []).map(set),
      status: raw.status === 'live' || raw.status === 'finished' ? raw.status : 'open',
      outcome: raw.outcome === 'retired' || raw.outcome === 'walkover' ? raw.outcome : 'normal',
      winner: raw.winner === 'own' || raw.winner === 'opp' ? raw.winner : null,
    };
  }

  const EMPTY = score({});

  function sameSet(a, b) {
    return a.own === b.own && a.opp === b.opp && a.tbOwn === b.tbOwn && a.tbOpp === b.tbOpp;
  }

  function sameScore(a, b) {
    return a.status === b.status && a.outcome === b.outcome && a.winner === b.winner &&
      a.sets.length === b.sets.length && a.sets.every((s, i) => sameSet(s, b.sets[i]));
  }

  const isMatchTiebreak = (index, thirdSet) => index === 2 && thirdSet === 'match_tiebreak';
  const isTiebreakSet = (s) => (s.own === 7 && s.opp === 6) || (s.own === 6 && s.opp === 7);
  const hasTiebreak = (s) => s.tbOwn != null || s.tbOpp != null;
  const isFinished = (s) => s.status === 'finished';

  function setWinner(s, matchTiebreak) {
    const diff = s.own - s.opp;
    const hi = Math.max(s.own, s.opp);
    const lo = Math.min(s.own, s.opp);
    const done = matchTiebreak
      ? hi >= 10 && Math.abs(diff) >= 2
      : (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6));
    if (!done) return null;
    return diff > 0 ? 'own' : 'opp';
  }

  function matchWinner(sets, thirdSet) {
    let own = 0, opp = 0;
    for (let i = 0; i < sets.length; i++) {
      const w = setWinner(sets[i], isMatchTiebreak(i, thirdSet));
      if (w === null) return null;
      if (w === 'own') own++; else opp++;
      if (own === 2) return 'own';
      if (opp === 2) return 'opp';
    }
    return null;
  }

  function currentSetIndex(s, thirdSet) {
    if (s.sets.length === 0) return 0;
    const last = s.sets.length - 1;
    if (setWinner(s.sets[last], isMatchTiebreak(last, thirdSet)) === null) return last;
    if (s.outcome !== 'normal' || matchWinner(s.sets, thirdSet) !== null || s.sets.length >= 3) return last;
    return s.sets.length;
  }

  function withGames(s, side, games) {
    const o = side === 'own' ? games : s.own;
    const p = side === 'opp' ? games : s.opp;
    const keep = (o === 7 && p === 6) || (o === 6 && p === 7);
    return { own: o, opp: p, tbOwn: keep ? s.tbOwn : null, tbOpp: keep ? s.tbOpp : null };
  }

  const forWinner = (games, w) => (w === 'own' ? { own: games, opp: 0, tbOwn: null, tbOpp: null } : { own: 0, opp: games, tbOwn: null, tbOpp: null });

  function countedSets(s, thirdSet) {
    const w = s.winner;
    if (w === null) return s.sets;
    if (s.outcome === 'walkover') return [forWinner(6, w), forWinner(6, w)];
    const sets = s.sets.slice();
    if (s.outcome === 'retired') {
      if (sets.length) {
        const i = sets.length - 1;
        const mtb = isMatchTiebreak(i, thirdSet);
        if (setWinner(sets[i], mtb) === null) {
          if (mtb) sets[i] = forWinner(1, w);
          else {
            const lo = w === 'own' ? sets[i].opp : sets[i].own;
            sets[i] = withGames(sets[i], w, lo <= 4 ? 6 : 7);
          }
        }
      }
      for (;;) {
        let won = 0;
        for (let i = 0; i < sets.length; i++) if (setWinner(sets[i], isMatchTiebreak(i, thirdSet)) === w) won++;
        if (won >= 2 || sets.length >= 3) break;
        sets.push(forWinner(isMatchTiebreak(sets.length, thirdSet) ? 1 : 6, w));
      }
    }
    return sets.map((x, i) => (isMatchTiebreak(i, thirdSet) && x.own + x.opp !== 1
      ? forWinner(1, x.own > x.opp ? 'own' : 'opp') : x));
  }

  /** Punkte, Sätze und Spiele einer beendeten Partie (wie rubberTotals). */
  function totals(s, thirdSet) {
    const t = { points: [0, 0], sets: [0, 0], games: [0, 0] };
    if (!isFinished(s) || s.winner === null) return t;
    for (const x of countedSets(s, thirdSet)) {
      t.games[0] += x.own; t.games[1] += x.opp;
      if (x.own > x.opp) t.sets[0]++;
      if (x.opp > x.own) t.sets[1]++;
    }
    t.points = s.winner === 'own' ? [1, 0] : [0, 1];
    return t;
  }

  function addTotals(a, b) {
    return {
      points: [a.points[0] + b.points[0], a.points[1] + b.points[1]],
      sets: [a.sets[0] + b.sets[0], a.sets[1] + b.sets[1]],
      games: [a.games[0] + b.games[0], a.games[1] + b.games[1]],
    };
  }

  // --- Tiebreak (#37) --------------------------------------------------------

  const isSixAll = (s) => s.own === 6 && s.opp === 6;
  /** Läuft in Satz index gerade ein Tiebreak (6:6 im normalen Satz)? */
  const isLiveTiebreak = (s, index, thirdSet) => isSixAll(s) && !isMatchTiebreak(index, thirdSet);
  /**
   * Tiebreak-Punkte der Seite side ('own'/'opp') in einem 7:6-Satz, sonst null.
   * Ist nur der Verlierer eingetragen, ergeben sich die Punkte des Siegers
   * daraus (7 bzw. zwei mehr) – wie tiebreakPoints in scoring.dart.
   */
  function tiebreakPoints(s, side) {
    if (!isTiebreakSet(s) || !hasTiebreak(s)) return null;
    const winner = s.own > s.opp ? 'own' : 'opp';
    const tb = (x) => (x === 'own' ? s.tbOwn : s.tbOpp);
    const loserPoints = tb(other(winner)) || 0;
    if (side !== winner) return loserPoints;
    return tb(winner) != null ? tb(winner) : loserPoints <= 5 ? 7 : loserPoints + 2;
  }
  const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
  const superscript = (n) => String(n).split('').map((d) => SUP[+d]).join('');

  /**
   * "6:4", Tiebreak mit den Punkten beider Seiten – als Text "7:6 (7:5)",
   * mit tv hochgestellt "7⁷:6⁵" –, laufender Tiebreak als Text "6:6 (TB 5:4)"
   * (mit tv nur "6:6"), Match-Tiebreak "[10:8]".
   */
  function formatSet(s, index, thirdSet, tv) {
    if (isMatchTiebreak(index, thirdSet)) return '[' + s.own + ':' + s.opp + ']';
    const pOwn = tiebreakPoints(s, 'own'), pOpp = tiebreakPoints(s, 'opp');
    if (pOwn !== null) {
      if (!tv) return s.own + ':' + s.opp + ' (' + pOwn + ':' + pOpp + ')';
      return s.own + superscript(pOwn) + ':' + s.opp + superscript(pOpp);
    }
    // Laufender Tiebreak: in Anzeigen (tv) stehen die Punkte daneben ("Tiebreak 5:4").
    if (isSixAll(s) && hasTiebreak(s) && !tv) return '6:6 (TB ' + (s.tbOwn || 0) + ':' + (s.tbOpp || 0) + ')';
    return s.own + ':' + s.opp;
  }

  const setsText = (s, thirdSet, sep, tv) => s.sets.map((x, i) => formatSet(x, i, thirdSet, tv)).join(sep);

  function formatScore(s, thirdSet, tv) {
    if (s.outcome === 'walkover') return 'kampflos';
    const sets = setsText(s, thirdSet, '  ', tv);
    if (s.outcome === 'retired') return sets ? sets + '  Aufgabe' : 'Aufgabe';
    return sets;
  }

  // --- Aufschlag und Breaks (serve.dart) ------------------------------------

  const serverOfGame = (first, game) => (game % 2 === 0 ? first : other(first));

  function gamesBeforeSet(sets, index) {
    let n = 0;
    for (let i = 0; i < index && i < sets.length; i++) n += sets[i].own + sets[i].opp;
    return n;
  }

  const matchTiebreakServer = (starter, point) => (Math.floor((point + 1) / 2) % 2 === 0 ? starter : other(starter));

  function currentServer(s, first, thirdSet) {
    if (!first || isFinished(s) || s.outcome !== 'normal') return null;
    const index = currentSetIndex(s, thirdSet);
    const x = index < s.sets.length ? s.sets[index] : { own: 0, opp: 0 };
    const before = gamesBeforeSet(s.sets, index);
    if (isMatchTiebreak(index, thirdSet)) return matchTiebreakServer(serverOfGame(first, before), x.own + x.opp);
    // Tiebreak Punkt für Punkt (#37), wie im Match-Tiebreak.
    if (isSixAll(x)) return matchTiebreakServer(serverOfGame(first, before + 12), (x.tbOwn || 0) + (x.tbOpp || 0));
    return serverOfGame(first, before + x.own + x.opp);
  }

  function gamesBetween(before, after, first, thirdSet) {
    if (before.outcome !== 'normal' || after.outcome !== 'normal') return null;
    const count = Math.max(before.sets.length, after.sets.length);
    const games = [];
    for (let i = 0; i < count; i++) {
      const b = i < before.sets.length ? before.sets[i] : { own: 0, opp: 0 };
      const a = i < after.sets.length ? after.sets[i] : { own: 0, opp: 0 };
      const dOwn = a.own - b.own, dOpp = a.opp - b.opp;
      if (dOwn < 0 || dOpp < 0) return null;
      if (dOwn > 0 && dOpp > 0) return null;
      if (dOwn === 0 && dOpp === 0) continue;
      if (isMatchTiebreak(i, thirdSet)) continue;
      const side = dOwn > 0 ? 'own' : 'opp';
      const start = gamesBeforeSet(after.sets, i);
      let cur = { own: b.own, opp: b.opp };
      for (let k = 0; k < (dOwn > 0 ? dOwn : dOpp); k++) {
        const tiebreak = cur.own === 6 && cur.opp === 6;
        const server = serverOfGame(first, start + cur.own + cur.opp);
        cur = side === 'own' ? { own: cur.own + 1, opp: cur.opp } : { own: cur.own, opp: cur.opp + 1 };
        games.push({ setIndex: i, winner: side, server: server, after: cur, isBreak: !tiebreak && side !== server });
      }
    }
    return games;
  }

  function breakBalance(s, index, first, thirdSet) {
    if (!first || s.outcome === 'walkover') return 0;
    if (index < 0 || index >= s.sets.length || isMatchTiebreak(index, thirdSet)) return 0;
    const x = s.sets[index];
    const start = gamesBeforeSet(s.sets, index);
    const ownRegular = isTiebreakSet(x) ? 6 : x.own;
    const regular = isTiebreakSet(x) ? 12 : x.own + x.opp;
    let ownServes = 0;
    for (let k = 0; k < regular; k++) if (serverOfGame(first, start + k) === 'own') ownServes++;
    return ownRegular - ownServes;
  }

  /** Wer liegt im laufenden Satz mit Break vorn? */
  function breakLeader(s, first, thirdSet) {
    if (s.status !== 'live') return null;
    const b = breakBalance(s, currentSetIndex(s, thirdSet), first, thirdSet);
    return b > 0 ? 'own' : b < 0 ? 'opp' : null;
  }

  // --- Heimmannschaft vorne (#38, home_first.dart) ----------------------------

  /**
   * Anzeigereihenfolge eines Spieltags: Wie in nuLiga und auf jeder Anzeigetafel
   * steht die Heimmannschaft vorne (links bzw. oben). Gerechnet wird weiter aus
   * eigener Sicht ("own" = teilender Verein, "opp" = Gegner) – nur die Anzeige
   * dreht sich bei Auswärtsspielen: Namen, Zeilen und alle Stände.
   * Ohne Angabe (älteste Links) gilt Heimspiel.
   */
  function homeFirst(isHome) {
    const home = isHome !== false;
    const swapSet = (s) => ({ own: s.opp, opp: s.own, tbOwn: s.tbOpp, tbOpp: s.tbOwn });
    const swap = (s) => Object.assign({}, s, { sets: s.sets.map(swapSet), winner: s.winner ? other(s.winner) : null });
    const pair = (own, opp) => (home ? [own, opp] : [opp, own]);
    const games = (own, opp) => pair(own, opp).join(':');
    const fmtSet = (s, index, thirdSet, tv) => formatSet(home ? s : swapSet(s), index, thirdSet, tv);
    return {
      isHome: home,
      /** Beide Seiten in Anzeigereihenfolge. */
      sides: home ? ['own', 'opp'] : ['opp', 'own'],
      pair: pair,
      versus: (own, opp, sep) => pair(own, opp).join(sep == null ? ' – ' : sep),
      games: games,
      /** [wir, Gegner] als "4:2" in Anzeigereihenfolge. */
      points: (p) => games(p[0], p[1]),
      formatSet: fmtSet,
      /** tv: Tiebreak-Punkte hochgestellt "7⁷:6⁵" (#37). */
      formatScore: (s, thirdSet, tv) => formatScore(home ? s : swap(s), thirdSet, tv),
      sets: (s, thirdSet) => s.sets.map((x, i) => fmtSet(x, i, thirdSet)).join(' '),
      /** Punkte des laufenden Tiebreaks in Anzeigereihenfolge ("5:4"), sonst null. */
      liveTiebreak: (s, index, thirdSet) => (isLiveTiebreak(s, index, thirdSet) ? games(s.tbOwn || 0, s.tbOpp || 0) : null),
    };
  }
  const HOME = homeFirst(true);

  /**
   * Wer spielt (courtfunk#40): eigene Namen, mit Gegnern "B. B. – Gegner 1",
   * Heimmannschaft vorne. Gegnernamen kürzt schon der Server (höchstens
   * Initialen, sonst "Gegner 1"). Ohne Gegner wie bisher; niemand bekannt: "–".
   */
  function pairing(players, opponents, order) {
    const own = (players || []).join(' / ');
    const opp = (opponents || []).join(' / ');
    if (!opp) return own || '–';
    return (order || HOME).versus(own || 'offen', opp);
  }

  // --- Automatischer Ticker (ticker.dart) -----------------------------------

  /** order: homeFirst(...) – Stände mit der Heimmannschaft vorne (#38). */
  function autoEntriesFor(before, after, first, thirdSet, us, opponent, order) {
    const o = order || HOME;
    const to = (s) => (s === 'own' ? us : opponent);
    const out = [];
    if (!isFinished(before) && isFinished(after) && after.winner) {
      const w = after.winner;
      if (after.outcome === 'walkover') return [['walkover', 'Kampflos an ' + to(w)]];
      if (after.outcome === 'retired') {
        const stand = o.sets(after, thirdSet);
        return [['retired', 'Aufgabe' + (stand ? ' beim Stand ' + stand : '') + ' – Partie an ' + to(w)]];
      }
    }
    if (first) {
      for (const g of gamesBetween(before, after, first, thirdSet) || []) {
        if (!g.isBreak) continue;
        out.push(g.winner === 'own'
          ? ['breakWon', 'Break zum ' + o.games(g.after.own, g.after.opp)]
          : ['breakLost', 'Break kassiert – ' + o.games(g.after.own, g.after.opp)]);
      }
    }
    if (before.outcome === 'normal' && after.outcome === 'normal') {
      const matchOver = !isFinished(before) && isFinished(after);
      for (let i = 0; i < after.sets.length; i++) {
        const mtb = isMatchTiebreak(i, thirdSet);
        const was = i < before.sets.length ? setWinner(before.sets[i], mtb) : null;
        const now = setWinner(after.sets[i], mtb);
        // Live gezählter Tiebreak (#37): "Tiebreak an … 7:5". Live zählen beide Seiten,
        // nachgetragen steht oft nur die des Verlierers (courtfunk#229).
        const b = i < before.sets.length ? before.sets[i] : { own: 0, opp: 0 };
        const a = after.sets[i];
        if (was === null && now !== null && !mtb && isSixAll(b) && isTiebreakSet(a) && a.tbOwn != null && a.tbOpp != null) {
          const pts = o.games(a.tbOwn, a.tbOpp);
          out.push(now === 'own' ? ['tiebreakWon', 'Tiebreak an ' + us + ' ' + pts] : ['tiebreakLost', 'Tiebreak an ' + opponent + ' ' + pts]);
        }
        if (was !== null || now === null || (matchOver && i === after.sets.length - 1)) continue;
        const label = mtb ? 'Match-Tiebreak' : 'Satz';
        const sc = o.formatSet(after.sets[i], i, thirdSet);
        out.push(now === 'own' ? ['setWon', label + ' an ' + us + ' ' + sc] : ['setLost', label + ' an ' + opponent + ' ' + sc]);
      }
      if (matchOver) {
        out.push(after.winner === 'own'
          ? ['matchWon', 'Gewonnen ' + o.sets(after, thirdSet)]
          : ['matchLost', 'Verloren ' + o.sets(after, thirdSet)]);
      }
    }
    return out;
  }

  /** Kann eine Partie vom Stand before im Spiel zu after kommen? (_fuehrtZu in der App, courtfunk#229) */
  function fuehrtZu(before, after, thirdSet) {
    if (isFinished(before)) return false;
    if (after.outcome === 'walkover') return true;
    if (before.sets.length > after.sets.length) return false;
    return before.sets.every((b, i) => {
      const a = after.sets[i];
      if (setWinner(b, isMatchTiebreak(i, thirdSet)) !== null) return sameSet(a, b);
      if (a.own < b.own || a.opp < b.opp) return false;
      const gleich = a.own === b.own && a.opp === b.opp;
      return !(gleich && ((a.tbOwn || 0) < (b.tbOwn || 0) || (a.tbOpp || 0) < (b.tbOpp || 0)));
    });
  }

  /**
   * Nimmt den neuen Stand in den Weg einer Partie auf (_fortschreiben in der App, courtfunk#229).
   * Eine Berichtigung ersetzt das Falsche: Frühere Sätze werden an ihrer Stelle berichtigt,
   * Schritte, die nicht mehr zum nächsten führen, fallen samt Einträgen weg.
   */
  function fortschreiben(path, e, after, thirdSet) {
    const back = path.findIndex((st) => sameScore(st.state, after));
    if (back >= 0) { path.splice(back + 1); return; }
    const last = path[path.length - 1].state;
    if (last.outcome === 'normal' && after.outcome === 'normal' && last.sets.length === after.sets.length) {
      last.sets.forEach((alt, i) => {
        const neu = after.sets[i];
        const nurTiebreak = alt.own === neu.own && alt.opp === neu.opp && setWinner(alt, isMatchTiebreak(i, thirdSet)) !== null;
        if (sameSet(alt, neu) || (i === last.sets.length - 1 && !nurTiebreak)) return;
        path.forEach((st, k) => {
          if (st.state.sets.length <= i || !sameSet(st.state.sets[i], alt)) return;
          path[k] = { event: st.event, state: Object.assign({}, st.state, { sets: st.state.sets.map((x, n) => (n === i ? neu : x)) }) };
        });
      });
    }
    const top = path[path.length - 1];
    const gleicheSaetze = top.state.sets.length === after.sets.length && top.state.sets.every((x, i) => sameSet(x, after.sets[i]));
    if (gleicheSaetze && top.state.outcome === after.outcome) path[path.length - 1] = { event: top.event, state: after };
    else path.push({ event: e, state: after });
    for (let k = path.length - 2; k > 0; k--) {
      if (!fuehrtZu(path[k].state, path[k + 1].state, thirdSet)) path.splice(k, 1);
    }
  }

  /**
   * Der Weg einer Partie ohne das Berichtigte (_bereinigt in der App). Erst am Ende gerechnet:
   * Ein versehentliches Minus nähme sonst Schritte weg, die nach "Rückgängig" wieder gelten.
   */
  function bereinigt(path, thirdSet) {
    const out = [path[0]];
    for (const st of path.slice(1)) fortschreiben(out, st.event, st.state, thirdSet);
    return out;
  }

  /**
   * Alle automatischen Einträge eines Spieltags, älteste zuerst.
   * events: [{id, rubber: "single-1"|null, action, after, at}]
   * firstServers: {"single-1": "own"|"opp"|null}
   * order: homeFirst(isHome) – ohne Angabe Heimspiel.
   */
  function autoTicker(events, firstServers, thirdSet, us, opponent, order) {
    const o = order || HOME;
    const sorted = events.slice().sort((a, b) => a.id - b.id);
    const paths = new Map();
    const finals = [];
    for (const e of sorted) {
      if (e.action === 'score' || e.action === 'undo') {
        if (!e.rubber || !e.after) continue;
        const after = score(e.after);
        if (!paths.has(e.rubber)) paths.set(e.rubber, [{ event: null, state: EMPTY }]);
        const path = paths.get(e.rubber);
        const back = path.findIndex((st) => sameScore(st.state, after));
        if (back >= 0) path.splice(back + 1);
        else path.push({ event: e, state: after });
      } else if (e.action === 'finalize') finals.push(e);
      else if (e.action === 'reopen') finals.pop();
    }
    for (const [r, path] of paths) paths.set(r, bereinigt(path, thirdSet));
    const steps = [];
    for (const [r, path] of paths) for (let i = 1; i < path.length; i++) steps.push([r, path[i], path[i - 1].state]);
    steps.sort((a, b) => a[1].event.id - b[1].event.id);

    const current = new Map();
    const sum = () => { let t = totals(EMPTY, thirdSet); for (const st of current.values()) t = addTotals(t, totals(st, thirdSet)); return t; };
    const out = [];
    for (const [rubber, step, before] of steps) {
      const e = step.event;
      const entries = autoEntriesFor(before, step.state, firstServers[rubber] || null, thirdSet, us, opponent, o);
      current.set(rubber, step.state);
      for (const [type, text] of entries) out.push({ type: type, text: text, at: e.at, rubber: rubber, order: e.id });
      if (!isFinished(before) && isFinished(step.state)) {
        const t = sum();
        out.push({ type: 'total', text: 'Zwischenstand ' + o.points(t.points), at: e.at, rubber: null, order: e.id });
      }
    }
    for (const e of finals) {
      current.clear();
      for (const [rubber, step] of steps) if (step.event.id < e.id) current.set(rubber, step.state);
      const t = sum();
      out.push({ type: 'finalScore', text: 'Endstand ' + o.points(t.points), at: e.at, rubber: null, order: e.id });
    }
    out.sort((a, b) => a.order - b.order);
    return out;
  }

  // --- Farben (theme.dart) ---------------------------------------------------

  function hex(c) { return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255); }
  function toHex(rgb) { return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase(); }
  function luminance(c) {
    const [r, g, b] = hex(c).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function lerp(a, b, t) { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); }
  function toHsl(c) {
    const [r, g, b] = hex(c);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function fromHsl(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return toHex([r + m, g + m, b + m]);
  }
  const WHITE = '#FFFFFF', INK = '#14201B';
  function ensureContrast(color, background) {
    if (contrast(color, background) >= 4.5) return color;
    const darker = luminance(background) > 0.5;
    let [h, s, l] = toHsl(color);
    for (let i = 0; i < 100; i++) {
      l = Math.max(0, Math.min(1, l + (darker ? -0.01 : 0.01)));
      const c = fromHsl(h, s, l);
      if (contrast(c, background) >= 4.5) return c;
      if (l === 0 || l === 1) break;
    }
    return darker ? '#000000' : WHITE;
  }
  const onFill = (fill) => (contrast(WHITE, fill) >= contrast(INK, fill) ? WHITE : INK);
  const readableFill = (fill) => ensureContrast(fill, onFill(fill));

  /** Farbrollen des Vereins (dunkle Kopfzeile wie in der App). */
  function clubColors(primary, secondary) {
    let header = /^#[0-9A-F]{6}$/i.test(secondary || '') ? secondary.toUpperCase() : '#1F4D3A';
    if (luminance(header) > 0.25) header = lerp(header, '#0F1A15', 0.75);
    header = readableFill(header);
    const accentFill = readableFill(/^#[0-9A-F]{6}$/i.test(primary || '') ? primary.toUpperCase() : '#C8553D');
    return { header: header, onHeader: onFill(header), accentFill: accentFill, onAccentFill: onFill(accentFill) };
  }

  // --- Tageslicht (monsterform v0.8.0, #92) ---------------------------------
  // Der Vereinsakzent wird wie in der App (TageszeitFarben.einfarbig) je
  // Tageszeit lesbar gemacht – Nachbau von mitKontrast, schriftAuf und
  // lesbareFlaeche aus monsterform (lib/src/web/farbrechnung.dart). Die Gründe
  // müssen zu assets/monsterform/monsterform.css passen (prüft tests/spiel.html).

  const KONTRAST_TEXT = 4.5, KONTRAST_GROSS = 3;
  const TINTE = '#1C2030', SCHWARZ = '#000000';
  const TAGESZEITEN = {
    morgen: { grund: '#E7EFF3', flaeche: '#FFFFFF', leiste: '#F4F8FA', schleier: '#FFFFFF', deckkraft: 89 / 255 },
    mittag: { grund: '#F3F1E7', flaeche: '#FFFFFF', leiste: '#F9F8F2', schleier: '#FFFFFF', deckkraft: 89 / 255 },
    abend: { grund: '#1C2030', flaeche: '#282D40', leiste: '#191C2A', schleier: '#282D40', deckkraft: 128 / 255 },
  };
  /** Ohne Verein: der Courtfunk-Akzent je Tageszeit (wie monsterform.css). */
  const COURTFUNK_AKZENT = { morgen: '#2D6A4C', mittag: '#B4532A', abend: '#7FC29B' };

  /** Farbe vorne mit Deckkraft über hinten (wie Color.alphaBlend). */
  function ueber(vorne, deckkraft, hinten) {
    const v = hex(vorne), h = hex(hinten);
    return toHex(v.map((x, i) => deckkraft * x + (1 - deckkraft) * h[i]));
  }
  const kleinster = (f, gruende) => Math.min(...gruende.map((g) => contrast(f, g)));
  function naechsteHelligkeit(f, passt) {
    if (passt(f)) return f;
    const [h, s, l] = toHsl(f);
    for (let d = 0.005; d <= 1.005; d += 0.005) {
      for (const x of [l - d, l + d]) {
        if (x < -0.005 || x > 1.005) continue;
        const c = fromHsl(h, s, Math.max(0, Math.min(1, x)));
        if (passt(c)) return c;
      }
    }
    return null;
  }
  const besteVonSchwarzWeiss = (gruende) => (kleinster(SCHWARZ, gruende) >= kleinster(WHITE, gruende) ? SCHWARZ : WHITE);
  const mitKontrast = (f, gruende, mindestens) =>
    naechsteHelligkeit(f, (c) => kleinster(c, gruende) >= (mindestens || KONTRAST_TEXT)) || besteVonSchwarzWeiss(gruende);
  const schriftAuf = (f) => (contrast(WHITE, f) >= contrast(TINTE, f) ? WHITE : TINTE);
  const lesbareFlaeche = (f, gruende) =>
    naechsteHelligkeit(f, (c) => kleinster(c, gruende) >= KONTRAST_GROSS && contrast(schriftAuf(c), c) >= KONTRAST_TEXT) ||
    besteVonSchwarzWeiss(gruende);

  /** Gründe, auf denen Akzent-Text stehen muss (Grund, Fläche, Leiste, Schleier). */
  function akzentGruende(zeit) {
    const p = TAGESZEITEN[zeit] || TAGESZEITEN.mittag;
    return [p.grund, p.flaeche, p.leiste, ueber(p.schleier, p.deckkraft, p.grund)];
  }

  /**
   * Akzent der Ergebnis-Seite für eine Tageszeit: aus der Hauptfarbe des
   * Vereins, ohne gültige Farbe der Courtfunk-Akzent. Liefert die Werte für
   * --akzent, --auf-akzent und --akzent-text (mindestens 4,5 : 1).
   */
  function akzentFarben(primary, zeit) {
    const p = TAGESZEITEN[zeit] ? zeit : 'mittag';
    const basis = /^#[0-9A-F]{6}$/i.test(primary || '') ? primary.toUpperCase() : COURTFUNK_AKZENT[p];
    const g = TAGESZEITEN[p];
    const akzent = lesbareFlaeche(basis, [g.grund, g.flaeche]);
    return { akzent: akzent, aufAkzent: schriftAuf(akzent), akzentText: mitKontrast(basis, akzentGruende(p)) };
  }

  /** Kürzel-Vorschlag aus dem Vereinsnamen (wie suggestShortName, #28). */
  const SKIP = new Set(['e', 'v', 'ev', 'von', 'vom', 'der', 'die', 'das', 'und', 'am', 'im', 'an', 'in', 'zu']);
  const normalize = (v) => String(v).toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, '');
  function initials(name) {
    name = String(name || '');
    const words = name.split(/[\s\-/.,()]+/).filter((w) => w && !SKIP.has(w.toLowerCase()));
    let result = '';
    for (const w of words) {
      const clean = normalize(w);
      if (!clean) continue;
      if (/^\d+$/.test(clean) && (clean.length > 1 || result)) continue;
      const abbreviation = w.length <= 4 && w === w.toUpperCase() && clean.length >= 2;
      result += abbreviation ? clean : clean[0];
    }
    if (result.length < 2) {
      const all = normalize(name);
      result = all.length >= 2 ? all.slice(0, 2) : 'TC';
    }
    return result.slice(0, 4);
  }

  root.CourtfunkSpiel = {
    score, sameScore, setWinner, matchWinner, currentSetIndex, totals, addTotals, formatSet, formatScore,
    currentServer, gamesBetween, breakLeader, autoTicker, clubColors, contrast, initials, isFinished, homeFirst,
    isLiveTiebreak, pairing, akzentFarben, akzentGruende, TAGESZEITEN,
  };
})(typeof window !== 'undefined' ? window : globalThis);
