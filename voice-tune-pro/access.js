/* Qui est connecté ? Même contrat que le TS303 : le portail sert sa propre version de ce fichier.
   Dans le dépôt : la démo. En local (localhost), tout est ouvert ; ?demo force la démo, ?skin=yenkov la plaque Yenkov. */
window.VTP_ACCESS = (function () {
  var local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  var q = window.location.search;
  return { mode: local && !/[?&]demo\b/.test(q) ? 'full' : 'demo', skin: local && /[?&]skin=yenkov\b/.test(q) ? 'yenkov' : 'app', loginUrl: 'https://ucinegrip.com', betaUrl: '' };
})();
