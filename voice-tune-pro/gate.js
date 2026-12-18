/* =========================================================================
   ACCÈS de Shnopia Voice Tune Pro : version démo (hors compte) et habillage de la plaque.
   Chargé après access.js, avant le script de l'appli.
   Démo : 10 minutes, aucune sauvegarde, ni export ni import ; seules les voix de démo se chargent.
   La plaque Yenkov est réservée au compte Yenkov ; sinon la plaque porte le nom de l'appli.
   ========================================================================= */
(() => {
  const a = window.VTP_ACCESS || window.TS303_ACCESS || {};
  const demo = a.mode !== 'full';
  const yenkov = a.skin === 'yenkov';
  const DEMO_MS = 10 * 60 * 1000;
  window.VTP_DEMO = demo;
  document.documentElement.classList.add(demo ? 'demo' : 'full');

  if (yenkov) {
    const plate = document.querySelector('.plate');
    const tpl = document.getElementById('plateYenkov');
    if (plate && tpl) {
      plate.querySelectorAll('svg, p').forEach((n) => n.remove());
      plate.appendChild(tpl.content.cloneNode(true));
    }
  }
  if (!demo) return;

  const css = document.createElement('style');
  css.textContent = '.demo-lock{opacity:.4;filter:grayscale(1);cursor:not-allowed}'
    + '.demo-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border-radius:6px;cursor:pointer;font:700 12px ui-monospace,monospace;color:#d8ff2e;background:#0d1110;border:1px solid #7f9912;white-space:nowrap}'
    + '.demo-badge b{font:800 9px sans-serif;letter-spacing:.12em;color:#151a18;background:#d8ff2e;border-radius:3px;padding:1px 4px}'
    + '.demo-badge.soon{color:#ff6a45;border-color:#ff6a45}.demo-badge.soon b{background:#ff6a45}'
    + '.demo-toast{position:fixed;left:50%;bottom:18px;transform:translate(-50%,20px);z-index:2147483600;max-width:min(92vw,460px);padding:10px 14px;border-radius:9px;font:700 12px sans-serif;color:#f3f5ee;background:#151a18;border:1px solid #d8ff2e;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;text-align:center}'
    + '.demo-toast.on{opacity:1;transform:translate(-50%,0)}'
    + '.demo-end{position:fixed;inset:0;z-index:2147483640;display:grid;place-items:center;padding:16px;background:rgba(8,10,9,.88)}'
    + '.demo-end-box{width:min(460px,100%);padding:22px;border-radius:12px;text-align:center;color:#f3f5ee;background:#151a18;border:2px solid #d8ff2e;font:500 13px/1.45 sans-serif}'
    + '.demo-end-box h2{margin:0 0 10px;font:900 20px Unbounded,"Arial Black",sans-serif;color:#d8ff2e}.demo-end-box p{margin:0 0 10px}.demo-end-box p b{color:#d8ff2e}'
    + '.demo-end-btns{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:16px}'
    + '.demo-end-btns a,.demo-end-btns button{min-height:44px;padding:8px 18px;border-radius:8px;cursor:pointer;font:800 12px sans-serif;letter-spacing:.06em;text-decoration:none;display:inline-flex;align-items:center;border:1px solid #070908;color:#f3f5ee;background:#2c3330}'
    + '.demo-end-btns a{color:#151a18;background:#d8ff2e}';
  document.head.appendChild(css);

  /* Rien n'est lu ni écrit dans le navigateur */
  try {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    const mine = (k) => String(k).indexOf('shawzy-') === 0;
    Storage.prototype.getItem = function (k) { return mine(k) ? null : get.apply(this, arguments); };
    Storage.prototype.setItem = function (k) { if (!mine(k)) set.apply(this, arguments); };
  } catch (err) { /* sans importance */ }

  /* Pas d'import (fichier, glisser-déposer, backup), pas de sauvegarde ni d'export */
  const LOCKED = '#bLoad, #file, #bBackup, #pSave, #bkC, #bkI, #bRec';
  let toast = null;
  let toastTimer = 0;
  function say(text) {
    if (!toast) { toast = document.createElement('div'); toast.className = 'demo-toast'; toast.setAttribute('role', 'status'); document.body.appendChild(toast); }
    toast.textContent = text;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), 2600);
  }
  const refuse = (e) => { e.preventDefault(); e.stopImmediatePropagation(); say('Réservé aux bêta-testeurs : la démo joue les voix de démo, sans fichier, sauvegarde ni export.'); };
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest(LOCKED)) refuse(e); }, true);
  ['dragover', 'drop'].forEach((t) => window.addEventListener(t, (e) => { if (t === 'drop') refuse(e); else { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
  document.querySelectorAll(LOCKED).forEach((b) => { b.classList.add('demo-lock'); b.title = 'Réservé aux bêta-testeurs'; });

  /* 10 minutes, puis tout s'arrête ; invitation à devenir bêta-testeur */
  const okUrl = (u) => typeof u === 'string' && /^(https:\/\/|\/(?!\/))/.test(u);
  const betaUrl = okUrl(a.betaUrl) ? a.betaUrl
    : 'mailto:rossignol.p@gmail.com?subject=' + encodeURIComponent('Bêta-testeur Shnopia Voice Tune Pro') + '&body=' + encodeURIComponent("Bonjour, je voudrais m'inscrire sur la liste des bêta-testeurs.");
  let over = false;
  function panel(ended) {
    const box = document.createElement('div');
    box.className = 'demo-end';
    box.setAttribute('role', 'alertdialog');
    box.innerHTML = '<div class="demo-end-box"><h2>' + (ended ? 'DÉMO TERMINÉE' : 'VERSION DÉMO') + '</h2>'
      + (ended ? '<p>Les 10 minutes sont passées. La démo ne garde rien : rafraîchis la page pour repartir de zéro.</p>'
        : '<p>Tu as 10 minutes pour essayer, avec les voix de démo. Pas de fichier, de sauvegarde ni d\'export.</p>')
      + '<p><b>Envie de la version complète ?</b> Inscris-toi sur la liste des bêta-testeurs.</p>'
      + '<div class="demo-end-btns"><a data-beta>DEVENIR BÊTA-TESTEUR</a>'
      + (ended ? '<button type="button" data-reload>RAFRAÎCHIR</button>' : '<button type="button" data-back>CONTINUER LA DÉMO</button>') + '</div></div>';
    box.querySelector('[data-beta]').href = betaUrl;
    if (ended) box.querySelector('[data-reload]').addEventListener('click', () => window.location.reload());
    else box.querySelector('[data-back]').addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  }
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'demo-badge';
  badge.innerHTML = '<b>DÉMO</b><span>10:00</span>';
  const bar = document.querySelector('.tb');
  if (bar) bar.insertBefore(badge, bar.firstChild);
  badge.addEventListener('click', () => { if (!over && !document.querySelector('.demo-end')) panel(false); });
  const start = Date.now();
  function end() {
    if (over) return;
    over = true;
    clearInterval(tick);
    /* Coupe le son : tous les contextes audio ouverts par l'appli */
    (window.__vtpCtx || []).forEach((c) => { try { if (c.state !== 'closed') c.close(); } catch (err) { /* sans importance */ } });
    document.querySelectorAll('audio, video').forEach((m) => { try { m.pause(); } catch (err) { /* sans importance */ } });
    if (window.VTP_MIC_OFF) { try { window.VTP_MIC_OFF(); } catch (err) { /* micro déjà coupé */ } }
    document.querySelectorAll('.demo-end').forEach((n) => n.remove());
    panel(true);
    const app = document.querySelector('.app');
    if (app) app.setAttribute('inert', '');
  }
  /* On garde la trace des contextes audio pour pouvoir les fermer à la fin */
  ['AudioContext', 'webkitAudioContext'].forEach((name) => {
    const Orig = window[name];
    if (!Orig) return;
    window.__vtpCtx = window.__vtpCtx || [];
    window[name] = function (opts) { const c = opts === undefined ? new Orig() : new Orig(opts); window.__vtpCtx.push(c); return c; };
    window[name].prototype = Orig.prototype;
  });
  function show() {
    const left = Math.max(0, DEMO_MS - (Date.now() - start));
    const s = Math.ceil(left / 1000);
    badge.lastChild.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    badge.classList.toggle('soon', left < 60000);
    if (left <= 0) end();
  }
  const tick = setInterval(show, 500);
  document.addEventListener('visibilitychange', show);
  window.VTP_DEMO_END = end; /* pour les essais */
})();
