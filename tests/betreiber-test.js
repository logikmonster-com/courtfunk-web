// Prüft die Admin-Seite (courtfunk#205) mit erfundenen Daten: Anmeldung, Liste,
// Ändern, Abmelden. Öffnen: http://localhost:<port>/tests/betreiber.html ohne „#“.
(async function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const alle = (s) => [...document.querySelectorAll(s)];
  const text = () => $('#app').textContent;
  const fehler = [];
  let anzahl = 0;
  const pruefe = (ok, was) => { anzahl++; if (!ok) fehler.push(was); };
  async function bis(f, was) {
    for (let i = 0; i < 100; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 20)); }
    throw new Error('Wartet vergeblich auf: ' + was);
  }
  const knopf = (t) => alle('button').find((b) => b.textContent === t);
  const letzter = () => window.betreiberAufrufe.at(-1);
  const zahlen = () => alle('.zahlen dd').map((d) => d.textContent).join(' ');
  const fremd = JSON.stringify(Object.entries(localStorage));

  try {
    // Anmeldung: keine neuen Konten, unbekannte Adresse sieht gleich aus.
    pruefe($('h1').textContent === 'Anmelden' && $('#abmelden').hidden, 'startet mit der Anmeldung');
    $('input').value = 'kaputt';
    knopf('Code anfordern').click();
    await bis(() => $('.meldung').textContent, 'Hinweis zur Adresse');
    pruefe(window.betreiberAufrufe.length === 0, 'ungültige Adresse geht nicht an den Server');
    $('input').value = 'unbekannt@example.org';
    knopf('Code anfordern').click();
    await bis(() => $('h1').textContent === 'Code eingeben', 'Code-Seite');
    pruefe(letzter().daten.create_user === false, 'legt keine Konten an');
    knopf('Andere Adresse oder neuer Code').click();
    $('input').value = 'probe@example.org';
    knopf('Code anfordern').click(); knopf('Code anfordern').click();
    await bis(() => $('h1').textContent === 'Code eingeben', 'Code-Seite');
    pruefe(window.betreiberAufrufe.length === 2, 'Doppeltipp schickt nur einen Code');
    $('input').value = '000000';
    knopf('Anmelden').click();
    await bis(() => $('.meldung').textContent.includes('stimmt nicht'), 'falscher Code');
    $('input').value = '123 456';
    knopf('Anmelden').click();
    await bis(() => $('.vereine'), 'Liste');
    const gemerkt = sessionStorage.getItem('courtfunk-betreiber-dev');
    pruefe(gemerkt && !gemerkt.includes('geheim'), 'merkt sich nur den kurzen Zugang');
    pruefe(JSON.stringify(Object.entries(localStorage)) === fremd, 'localStorage (Web-App) unberührt');

    // Liste
    pruefe(zahlen() === '5 2 1 1 1', 'Zahlen oben: ' + zahlen());
    pruefe(text().includes('TC <b>Fett</b> & Söhne') && !$('.vereine b'), 'Namen nur als Text');
    pruefe(text().includes('endete am 02.01.2027') && text().includes('ohne Ende'), 'Ende der Testphase');

    // Ändern: abgelaufene Testphase verlängern
    $('[aria-label="TC Grünblick ändern"]').click();
    pruefe($('dialog').open && $('dialog h2').textContent === 'TC Grünblick', 'Fenster offen');
    knopf('+ 1 Monat').click();
    pruefe($('input[type=date]').value === '2027-02-18', 'abgelaufen: ein Monat ab heute');
    knopf('+ 3 Monate').click();
    pruefe($('input[type=date]').value === '2027-05-18', 'dazu drei Monate');
    $('input[type=date]').value = '2027-11-30';
    knopf('+ 3 Monate').click();
    pruefe($('input[type=date]').value === '2028-02-29', 'Monatsende im Schaltjahr');
    $('textarea').value = '<img src=x onerror=alert(1)>';
    knopf('Speichern').click();
    await bis(() => !$('dialog'), 'Fenster zu');
    pruefe(zahlen() === '5 3 1 1 0' && text().includes('bis 29.02.2028'), 'Zahlen ziehen mit: ' + zahlen());
    pruefe(!$('#app img') && $('.notiz').textContent.startsWith('<img'), 'Notiz nur als Text');
    pruefe(document.activeElement.getAttribute('aria-label') === 'TC Grünblick ändern', 'Fokus zurück');
    $('[aria-label="TC Grünblick ändern"]').click();
    pruefe(alle('.verlauf li').length === 2, 'Verlauf mit Änderung und Anfang');
    $('input[type=date]').value = '2020-01-01';
    knopf('Speichern').click();
    await bis(() => $('dialog .meldung').textContent.includes('nach dem Anlegen'), 'Hinweis zum Datum');
    knopf('Abbrechen').click();
    await bis(() => !$('dialog'), 'abgebrochen');

    // Abmelden: nur diese Sitzung
    knopf('Abmelden').click();
    await bis(() => $('h1').textContent === 'Anmelden', 'abgemeldet');
    pruefe(letzter().pfad === '/auth/v1/logout?scope=local', 'meldet nur diese Sitzung ab');
    pruefe(!sessionStorage.getItem('courtfunk-betreiber-dev') && !text().includes('Grünblick'), 'nichts bleibt zurück');
  } catch (e) {
    fehler.push(String(e));
  }
  const p = document.createElement('p');
  p.id = 'ergebnis';
  p.textContent = fehler.length ? 'FEHLER: ' + fehler.join(' | ') : 'Alle Prüfungen ok (' + anzahl + ')';
  document.title = p.textContent;
  document.body.prepend(p);
})();
