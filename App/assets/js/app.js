/* GeoEconomics AI — démarrage : contrôle des données, routage. */
(function () {
  "use strict";
  const G = window.GE;
  const boot = document.getElementById("boot");
  if (!window.D || !window.GEO || !window.FL) { boot.innerHTML = "Les fichiers de données sont introuvables. Exécutez <code>App/build/build_data.py</code> puis servez le dossier <code>App/</code> avec un serveur HTTP."; return; }
  boot.remove();
  window.addEventListener("hashchange", G.route);
  G.route();
})();
