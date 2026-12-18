/* Qui est connecté ? Même contrat que le TS303 : le portail sert sa propre version de ce fichier.
   Dans le dépôt : la démo. En local (localhost), tout est ouvert ; ?demo force la démo, ?skin=yenkov la plaque Yenkov. */
window.VTP_ACCESS = (function () {
  var local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  var q = window.location.search;
  return { mode: local && !/[?&]demo\b/.test(q) ? 'full' : 'demo', skin: local && /[?&]skin=yenkov\b/.test(q) ? 'yenkov' : 'app', loginUrl: 'https://ucinegrip.com', betaUrl: '' };
})();
/* Règle du 18/12 : plus aucune appli sur lightmyscreen.com (ni sur github.io), tout passe par le portail ucinegrip.com.
   Ce fichier n'est jamais copié sur le portail (il sert le sien) : ici, on renvoie donc vers le portail,
   en gardant le lien de partage éventuel (#…). */
(function () {
  if (/(^|\.)lightmyscreen\.com$|\.github\.io$/.test(window.location.hostname)) {
    try { document.documentElement.style.visibility = 'hidden'; } catch (err) { /* sans importance */ }
    window.location.replace('https://ucinegrip.com/musique/voice-tune-pro/' + window.location.search + window.location.hash);
  }
})();
