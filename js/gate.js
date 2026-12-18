/* =========================================================================
   ACCÈS : version démo (hors compte) et habillage de la plaque.
   Chargé avant tous les autres scripts, après access.js qui dit qui est connecté.
   Démo : aucune sauvegarde, pas de MIDI ni de clavier branché, 15 minutes puis il faut
   rafraîchir la page, et tout est perdu.
   ========================================================================= */
(() => {
  const a = window.TS303_ACCESS || {};
  const demo = a.mode !== 'full';
  const yenkov = a.skin === 'yenkov';
  const DEMO_MS = 15 * 60 * 1000;
  window.TS303_DEMO = demo;
  window.TS303_SKIN = yenkov ? 'yenkov' : 'ts303';
  const root = document.documentElement;
  root.classList.add(demo ? 'demo' : 'full', yenkov ? 'skin-yenkov' : 'skin-ts303');

  /* ----- Habillage : la plaque Yenkov et sa dédicace, seulement pour le compte Yenkov ----- */
  if (yenkov) {
    const plate = document.querySelector('#chassis .plate');
    const tpl = document.getElementById('plateYenkov');
    if (plate && tpl) {
      plate.querySelectorAll('svg, p').forEach((n) => n.remove());
      plate.insertBefore(tpl.content.cloneNode(true), plate.querySelector('.plate-vol'));
    }
    document.title = 'SHNOPIA // TS303 Bass Line — To Yenkov Edition';
    const foot = document.getElementById('footBrand');
    if (foot) foot.textContent = 'SHNOPIA LABS • TO YENKOV, FROM PANTIN';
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
    say('Réservé aux comptes : la démo ne sauvegarde rien et ne branche pas de clavier.');
  }, true);
  document.querySelectorAll(LOCKED).forEach((b) => { b.classList.add('demo-lock'); b.setAttribute('aria-disabled', 'true'); b.title = 'Réservé aux comptes'; });
  const note = document.querySelector('.ps-note');
  if (note) note.textContent = 'SAVE : réservé aux comptes';

  /* ----- 15 minutes, puis tout s'arrête ----- */
  const badge = document.createElement('div');
  badge.className = 'demo-badge';
  badge.setAttribute('role', 'timer');
  badge.innerHTML = '<b>DÉMO</b><span>15:00</span>';
  const bar = document.querySelector('.head-btns');
  if (bar) bar.insertBefore(badge, bar.firstChild);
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
    /* Adresse de connexion : https, ou chemin du même site (/entrer/…) */
    const url = typeof a.loginUrl === 'string' && /^(https:\/\/|\/(?!\/))/.test(a.loginUrl) ? a.loginUrl : '';
    const box = document.createElement('div');
    box.className = 'demo-end';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-label', 'Démo terminée');
    box.innerHTML = '<div class="demo-end-box"><h2>DÉMO TERMINÉE</h2><p>Les 15 minutes sont passées. La démo ne garde rien : rafraîchis la page pour repartir de zéro.</p>'
      + '<p>Avec un compte : sauvegardes, exports, clavier MIDI, sans limite de temps.</p>'
      + '<div class="demo-end-btns"><button type="button" class="hw-btn hw-btn-accent" data-reload>RAFRAÎCHIR</button>'
      + (url ? '<a class="hw-btn hw-btn-dark" data-login>SE CONNECTER</a>' : '') + '</div></div>';
    if (url) box.querySelector('[data-login]').href = url;
    box.querySelector('[data-reload]').addEventListener('click', () => window.location.reload());
    document.body.appendChild(box);
    document.getElementById('chassis').setAttribute('inert', '');
    box.querySelector('[data-reload]').focus();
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
