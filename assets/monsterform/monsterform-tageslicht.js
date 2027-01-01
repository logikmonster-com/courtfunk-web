// monsterform 0.10.0 – „Tageslicht“ für Webseiten.
// Erzeugt mit `dart run monsterform:web` – nicht von Hand ändern,
// sondern das Werkzeug mit neuer Version noch einmal laufen lassen.
//
// In den <head> einbinden (ohne defer), dann gibt es kein Aufblitzen:
//   <script src="/assets/monsterform/monsterform-tageslicht.js"></script>
// Ohne Script zeigt die Seite Mittag, im Dunkelmodus Abend.
(function () {
  "use strict";
  var wurzel = document.documentElement;
  var dunkel = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

  function tageszeit(jetzt) {
    var stunde = jetzt.getHours();
    if (stunde >= 5 && stunde < 11) return "morgen";
    if (stunde >= 11 && stunde < 17) return "mittag";
    return "abend";
  }

  function setzen() {
    var zeit = dunkel && dunkel.matches
      ? "abend"
      : wurzel.getAttribute("data-tageszeit-fest") || tageszeit(new Date());
    if (wurzel.getAttribute("data-tageszeit") !== zeit) {
      wurzel.setAttribute("data-tageszeit", zeit);
    }
  }

  setzen();
  // Höchstens einmal pro Minute nachsehen – und wenn die Seite wieder
  // sichtbar wird oder der Dunkelmodus wechselt.
  window.setInterval(setzen, 60000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) setzen();
  });
  if (dunkel) {
    if (dunkel.addEventListener) dunkel.addEventListener("change", setzen);
    else if (dunkel.addListener) dunkel.addListener(setzen);
  }
  window.monsterformTageslicht = { setzen: setzen };
})();
