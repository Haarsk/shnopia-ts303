/* Appli installable (Android, écran d'accueil) : enregistre le service worker sw.js.
   Sans effet si le navigateur ne le permet pas (fichier local, vieux navigateur). */
(function () {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* sans importance : l'appli marche sans */ });
  });
})();
