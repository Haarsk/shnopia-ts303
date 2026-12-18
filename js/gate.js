/* =========================================================================
   ACCÈS : version démo (hors compte) et habillage de la plaque.
   Chargé avant tous les autres scripts, après access.js qui dit qui est connecté.
   Démo : aucune sauvegarde, ni export ni import, pas de MIDI ni de clavier branché, 10 minutes puis il faut
   rafraîchir la page, et tout est perdu.
   ========================================================================= */
(() => {
  const a = window.TS303_ACCESS || {};
  const demo = a.mode !== 'full';
  const yenkov = a.skin === 'yenkov';
  const DEMO_MS = 10 * 60 * 1000;
  window.TS303_DEMO = demo;
  window.TS303_SKIN = yenkov ? 'yenkov' : 'ts303';
  const root = document.documentElement;
  root.classList.add(demo ? 'demo' : 'full', yenkov ? 'skin-yenkov' : 'skin-ts303');

  /* ----- Habillage : gravures de la plaque d'en-tête. Celles de Yenkov et sa dédicace, seulement pour le compte Yenkov ----- */
  const tpl = document.getElementById(yenkov ? 'plateYenkov' : 'plateTs303');
  const art = document.getElementById('plateArt');
  if (tpl && art) {
    art.appendChild(tpl.content.cloneNode(true));
    art.querySelectorAll('p').forEach((n) => n.remove());
  }
  if (yenkov) {
    document.title = 'SHNOPIA // TS303 Bass Line — To Yenkov Edition';
    const foot = document.getElementById('footBrand');
    if (foot) foot.textContent = 'SHNOPIA LABS • TO YENKOV, FROM PANTIN';
    const dedic = document.getElementById('headDedic');
    if (dedic) dedic.hidden = false;
  }
  if (!demo) return;

  /* ----- Rien n'est lu ni écrit dans le navigateur ----- */
  try {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    const mine = (k) => String(k).indexOf('shnopia-ts303') === 0;
    Storage.prototype.getItem = function (k) { return mine(k) ? null : get.apply(this, arguments); };
    Storage.prototype.setItem = function (k) { if (!mine(k)) set.apply(this, arguments); };
  } catch (err) { /* sans importance */ }

  /* ----- Pas de MIDI : ni clavier ni contrôleur branché ----- */
  try { Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined, configurable: true }); } catch (err) { /* sans importance */ }

  /* ----- Boutons réservés aux comptes : visibles, grisés, avec un cadenas ----- */
  const LOCKED = '#savePresetBtn, #copyPresetsBtn, #fileSaveBtn, #fileLoadBtn, #shareBtn, #exportWavBtn, #exportMidBtn, #midiBtn, #kbdBtn, [data-midi]';
  let toast = null;
  let toastTimer = 0;
  function say(text) {
    if (!toast) { toast = document.createElement('div'); toast.className = 'demo-toast'; toast.setAttribute('role', 'status'); document.body.appendChild(toast); }
    toast.textContent = text;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), 2600);
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest(LOCKED) : null;
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    say('Réservé aux bêta-testeurs : la démo ne sauvegarde rien, sans export ni import, sans clavier branché.');
  }, true);
  document.querySelectorAll(LOCKED).forEach((b) => { b.classList.add('demo-lock'); b.setAttribute('aria-disabled', 'true'); b.title = 'Réservé aux bêta-testeurs'; });
  const note = document.querySelector('.ps-note');
  if (note) note.textContent = 'SAVE : réservé aux bêta-testeurs';

  /* ----- 15 minutes, puis tout s'arrête ----- */
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'demo-badge';
  badge.title = 'Version démo : en savoir plus';
  badge.innerHTML = '<b>DÉMO</b><span>10:00</span>';
  const bar = document.querySelector('.head-btns');
  if (bar) bar.insertBefore(badge, bar.firstChild);
  /* Adresse d'inscription des bêta-testeurs : donnée par le portail, sinon un e-mail prêt à envoyer */
  const okUrl = (u) => typeof u === 'string' && /^(https:\/\/|\/(?!\/))/.test(u);
  const betaUrl = okUrl(a.betaUrl) ? a.betaUrl
    : 'mailto:rossignol.p@gmail.com?subject=' + encodeURIComponent('Bêta-testeur SHNOPIA TS303') + '&body=' + encodeURIComponent("Bonjour, je voudrais m'inscrire sur la liste des bêta-testeurs.");
  function panel(ended) {
    const box = document.createElement('div');
    box.className = 'demo-end';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-label', ended ? 'Démo terminée' : 'Version démo');
    box.innerHTML = '<div class="demo-end-box"><h2>' + (ended ? 'DÉMO TERMINÉE' : 'VERSION DÉMO') + '</h2>'
      + (ended ? '<p>Les 10 minutes sont passées. La démo ne garde rien : rafraîchis la page pour repartir de zéro.</p>'
        : '<p>Tu as 10 minutes pour jouer. La démo ne sauvegarde rien, sans export ni import, sans clavier MIDI.</p>')
      + '<p><b>Envie de la version complète ?</b> Inscris-toi sur la liste des bêta-testeurs.</p>'
      + '<div class="demo-end-btns"><a class="hw-btn hw-btn-accent" data-beta>DEVENIR BÊTA-TESTEUR</a>'
      + (ended ? '<button type="button" class="hw-btn hw-btn-dark" data-reload>RAFRAÎCHIR</button>' : '<button type="button" class="hw-btn hw-btn-dark" data-back>CONTINUER LA DÉMO</button>')
      + '</div></div>';
    box.querySelector('[data-beta]').href = betaUrl;
    if (ended) box.querySelector('[data-reload]').addEventListener('click', () => window.location.reload());
    else {
      box.querySelector('[data-back]').addEventListener('click', () => box.remove());
      box.addEventListener('click', (e) => { if (e.target === box) box.remove(); });
    }
    document.body.appendChild(box);
    box.querySelector('[data-beta]').focus();
    return box;
  }
  badge.addEventListener('click', () => { if (!over && !document.querySelector('.demo-end')) panel(false); });
  const start = Date.now();
  let over = false;
  function end() {
    if (over) return;
    over = true;
    clearInterval(tick);
    try {
      if (typeof engine !== 'undefined') {
        const stop = document.getElementById('stopBtn');
        if (stop) stop.click();
        if (engine.ctx && engine.ctx.close) engine.ctx.close();
      }
    } catch (err) { /* sans importance */ }
    document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (err) { /* sans importance */ } });
    document.querySelectorAll('.demo-end').forEach((n) => n.remove());
    panel(true);
    document.getElementById('chassis').setAttribute('inert', '');
  }
  function show() {
    const left = Math.max(0, DEMO_MS - (Date.now() - start));
    const s = Math.ceil(left / 1000);
    badge.lastChild.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    badge.classList.toggle('soon', left < 60000);
    if (left <= 0) end();
  }
  const tick = setInterval(show, 500);
  window.addEventListener('focus', show);
  document.addEventListener('visibilitychange', show);
  window.TS303_DEMO_END = end; /* pour les essais */
})();
