/* Qui est connecté ? Ce fichier est le seul à changer selon le visiteur.
   Dans le dépôt : la démo (hors compte). Le portail sert sa propre version de ce fichier aux
   personnes connectées : { mode: 'full', skin: 'ts303' }, et skin 'yenkov' pour le compte Yenkov.
   betaUrl (facultatif) : page d'inscription des bêta-testeurs, proposée dans la démo.
   En local (localhost), tout est ouvert pour tester ; ?demo force la démo, ?skin=yenkov la plaque Yenkov. */
window.TS303_ACCESS = (function () {
  var local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  var q = window.location.search;
  var skin = local && /[?&]skin=yenkov\b/.test(q) ? 'yenkov' : 'ts303';
  return { mode: local && !/[?&]demo\b/.test(q) ? 'full' : 'demo', skin: skin, loginUrl: 'https://ucinegrip.com', betaUrl: '' };
})();
/* Règle du 18/12 : plus aucune appli sur lightmyscreen.com (ni sur github.io), tout passe par le portail ucinegrip.com.
   Ce fichier n'est jamais copié sur le portail (il sert le sien) : ici, on renvoie donc vers le portail,
   en gardant le lien de partage éventuel (#…). */
(function () {
  if (/(^|\.)lightmyscreen\.com$|\.github\.io$/.test(window.location.hostname)) {
    try { document.documentElement.style.visibility = 'hidden'; } catch (err) { /* sans importance */ }
    window.location.replace('https://ucinegrip.com/musique/ts303/' + window.location.search + window.location.hash);
  }
})();
