/* =========================================================================
   STUDIO : boucle de plusieurs mesures, mouvements de potards (REC / DEL),
   export WAV et MIDI, clavier MIDI (Arturia ou autre) avec correspondances.
   Chargé après app.js, dont il utilise engine, pattern et studioHooks.
   ========================================================================= */
(() => {
  const $ = (id) => document.getElementById(id);
  const knobWraps = Array.from(document.querySelectorAll('.knob-wrap'));
  const knobs = {};
  knobWraps.forEach((w) => { knobs[w.dataset.param] = w; });
  const knobLabel = (param) => knobs[param].querySelector('.knob-label').textContent;

  // Le libellé d'un bouton de transport est dans son <span> (le pictogramme reste en place)
  const labelOf = (btn) => btn.querySelector('span') || btn;
  const setLabel = (btn, text) => { btn.dataset.label = text; if (!btn.flashTimer) labelOf(btn).textContent = text; };
  const flash = (btn, text, ms = 1600) => {
    if (btn.dataset.label === undefined) btn.dataset.label = labelOf(btn).textContent;
    labelOf(btn).textContent = text;
    clearTimeout(btn.flashTimer);
    btn.flashTimer = setTimeout(() => { btn.flashTimer = 0; labelOf(btn).textContent = btn.dataset.label; }, ms);
  };

  /* -----------------------------------------------------------------------
     1. BOUCLE : NOMBRE DE MESURES
     ----------------------------------------------------------------------- */
  const barsSelect = $('barsSelect');
  const lcdBar = $('lcdBar');
  let bars = 1;
  const loopLen = () => 16 * bars;
  studioHooks.loopLength = loopLen;

  /* -----------------------------------------------------------------------
     2. MOUVEMENTS DE POTARDS (automation au pas près)
     lanes[param] = tableau de 16 * mesures cases ; une case vide garde la valeur précédente
     ----------------------------------------------------------------------- */
  const autoRecBtn = $('autoRecBtn');
  const autoDelBtn = $('autoDelBtn');
  let lanes = {};
  let armed = null;          // null, 'rec' (efface et remplace au passage) ou 'dub' (ajoute par-dessus)
  let heardPos = 0;          // position de boucle qu'on entend en ce moment
  const touched = {};        // param -> dernier instant où la main (ou le MIDI) l'a tourné
  const TOUCH_MS = 450;
  let recSteps = 0;          // pas écoulés depuis le premier mouvement écrit en REC (-1 = rien d'écrit encore)
  /* v2.45 BOUCLE AUTO (allumé par défaut, réglage gardé) : REC passe en OVERDUB après un tour complet
     depuis le premier mouvement, et chaque mouvement écrit pendant un tour est raccordé à la fin du tour
     pour que la fin de la boucle rejoigne le début, sans coupure. */
  const ALOOP_KEY = 'shnopia-ts303-autoloop';
  let autoLoop = true;
  try { autoLoop = localStorage.getItem(ALOOP_KEY) !== '0'; } catch (err) { /* allumé */ }
  const written = new Set(); // potards écrits à la main depuis le dernier raccord
  const isTouched = (param) => performance.now() - (touched[param] || -1e9) < TOUCH_MS;

  /* DEL et REC par section : potards choisis (cerclés de rouge, un ou plusieurs) et cible de REC */
  const autoSel = new Set();  // potards sélectionnés
  let recOnly = null;         // null = REC sur tous les potards ; sinon Set des seuls potards enregistrés
  let recSection = null;      // section dont le bouton REC est armé
  const recWants = (param) => !recOnly || recOnly.has(param);
  /* RANDOM AUTOMATION : les mouvements connus de la techno et de l'acid.
     f(pos, len, paliers) renvoie 0..1 ; l'amplitude se cale autour de la position actuelle du potard. */
  const RND_SKIP = { tune: 1, masterVol: 1 };             /* ni l'accord ni le volume */
  const RND_AMP = { cutoff: 0.32, resonance: 0.25, envMod: 0.28, decay: 0.28, accent: 0.25, glide: 0.2, subLevel: 0.25, lfoRate: 0.25, lfoDepth: 0.25, drive: 0.22, driveMix: 0.25, delayFb: 0.15, delayMix: 0.22 };
  const RND_TOP = { delayFb: 0.8, resonance: 0.95 };      /* pas de larsen ni de sifflement permanent */
  const RND_MOVES = [
    { n: 'MONTÉE', smooth: true, flip: true, f: (p, l) => p / (l - 1) },                                    /* ouverture lente sur toute la boucle */
    { n: 'DESCENTE', smooth: true, flip: true, f: (p, l) => 1 - p / (l - 1) },                               /* fermeture lente */
    { n: 'VAGUE', smooth: true, flip: true, f: (p, l) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p / l) },        /* ouvre puis referme */
    { n: 'VAGUE x2', smooth: true, flip: true, f: (p, l) => 0.5 - 0.5 * Math.cos(4 * Math.PI * p / l) },
    { n: 'BUILD-UP', smooth: true, flip: false, f: (p, l) => Math.pow(p / (l - 1), 3) },                     /* tout se passe à la fin, avant le drop */
    { n: 'RAMPE / MESURE', flip: true, f: (p) => (p % 16) / 15 },                              /* dent de scie qui repart à chaque mesure */
    { n: 'POMPE', flip: false, f: (p) => [0.1, 0.55, 0.85, 1][p % 4] },                        /* se creuse sur chaque temps, comme un sidechain */
    { n: 'CONTRETEMPS', flip: false, f: (p) => (p % 4 === 2 ? 1 : p % 4 === 3 ? 0.55 : 0.15) },/* s'ouvre sur le « et » de chaque temps */
    { n: 'PALIERS', flip: false, f: (p, l, s) => s[Math.floor(p / 4) % 8] },                   /* une valeur tirée par temps (sample and hold) */
    { n: 'TRIOLET 3-3-2', flip: false, f: (p) => ([0, 3, 6].includes(p % 8) ? 1 : 0.2) }       /* accents décalés 3-3-2 */
  ];
  const sections = Array.from(document.querySelectorAll('.hw-module')).filter((m) => m.querySelector('.knob-wrap')).map((mod) => {
    const box = document.createElement('div');
    box.className = 'sec-auto';
    box.hidden = true;
    box.innerHTML = '<button type="button" class="sa-btn sa-rec" aria-pressed="false"><i>●</i><span>REC</span></button><button type="button" class="sa-btn sa-del"><i>✕</i><span>DEL</span></button><button type="button" class="sa-btn sa-rnd" title="Écrit un mouvement tiré au hasard parmi les classiques de la techno et de l\'acid, sur les potards sélectionnés ou sur toute la section. Chaque appui en donne un autre."><i>🎲</i><span>RANDOM</span></button>';
    const head = mod.querySelector('.module-header');
    head.insertBefore(box, head.children[1] || null);
    const sec = { mod, box, rec: box.querySelector('.sa-rec'), del: box.querySelector('.sa-del'), rnd: box.querySelector('.sa-rnd'), wraps: Array.from(mod.querySelectorAll('.knob-wrap')) };
    /* Cibles : les potards sélectionnés de la section, sinon tous ses potards enregistrés */
    sec.all = () => sec.wraps.map((w) => w.dataset.param);
    sec.targets = () => {
      const rec = sec.all().filter((p) => lanes[p]);
      const picked = rec.filter((p) => autoSel.has(p));
      return picked.length ? picked : rec;
    };
    /* REC : les potards sélectionnés, sinon tous les potards de la section, enregistrés ou non */
    sec.recTargets = () => { const picked = sec.all().filter((p) => autoSel.has(p)); return picked.length ? picked : sec.all(); };
    sec.del.addEventListener('click', () => {
      const t = sec.targets();
      t.forEach((p) => { delete lanes[p]; });
      if (recSection === sec) { armed = null; recOnly = null; recSection = null; showArmed(); }
      refreshAutoUI();
    });
    sec.rec.addEventListener('click', () => {
      if (recSection === sec) { armed = null; recOnly = null; recSection = null; }
      else {
        const t = sec.recTargets();
        if (!t.length) return;
        armed = 'rec'; recOnly = new Set(t); recSection = sec; recSteps = -1;
        if (!engine.isPlaying) flash(sec.rec, '+ PLAY', 1400);
      }
      showArmed();
      refreshAutoUI();
    });
    /* RANDOM AUTOMATION : un mouvement classique de la techno, écrit d'un coup sur la boucle */
    sec.rndTargets = () => { const ok = sec.all().filter((p) => !RND_SKIP[p]); const picked = ok.filter((p) => autoSel.has(p)); return picked.length ? picked : ok; };
    /* v2.53 : sans sélection, RANDOM ne bouge pas toute la section : 1 ou 2 potards (rarement 3) parmi les 4 premiers */
    sec.rndAuto = () => {
      const ok = sec.all().filter((p) => !RND_SKIP[p]);
      if (ok.some((p) => autoSel.has(p))) return null;
      const pool = ok.slice(0, 4);
      const r = Math.random();
      const n = Math.min(pool.length, r < 0.5 ? 1 : r < 0.9 ? 2 : 3);
      const out = [];
      while (out.length < n) { const p = pool[Math.floor(Math.random() * pool.length)]; if (!out.includes(p)) out.push(p); }
      return out.sort((a, b) => pool.indexOf(a) - pool.indexOf(b));
    };
    if (!sec.rndTargets().length) sec.rnd.hidden = true;
    sec.rnd.addEventListener('click', () => {
      const auto = sec.rndAuto();
      const t = auto || sec.rndTargets();
      if (!t.length) return;
      /* sans sélection : seulement les mouvements fluides (montée, descente, vagues, build-up) */
      const allowed = RND_MOVES.map((m, i) => i).filter((i) => !auto || RND_MOVES[i].smooth);
      let k;
      do { k = allowed[Math.floor(Math.random() * allowed.length)]; } while (allowed.length > 1 && k === sec.lastRnd);
      sec.lastRnd = k;
      const move = RND_MOVES[k];
      /* v2.55 : RANDOM efface d'abord les anciens mouvements (toute la section sans sélection, sinon les potards choisis), puis écrit les nouveaux */
      (auto ? sec.all() : t).forEach((p) => { delete lanes[p]; });
      const len = loopLen();
      const seed = Math.random;
      const steps = Array.from({ length: 8 }, () => seed()); /* paliers tirés une fois pour toute la section */
      t.forEach((p, i) => {
        const api = knobApi[p];
        if (!api || !api.valueAt) return;
        const c = Math.max(0, Math.min(1, api.getNorm()));
        /* v2.53 : pas tout en même temps, le 2e potard bouge moins fort et avec un quart de boucle de décalage, le 3e une demi-boucle */
        const amp = (RND_AMP[p] || 0.25) * (auto && i > 0 ? 0.7 : 1);
        const lag = auto ? Math.round(len * 0.25 * i) : 0;
        const top = Math.min(RND_TOP[p] || 1, Math.max(c + amp, 2 * amp));
        const lo = Math.max(0, top - 2 * amp);
        /* la résonance suit la coupure dans le même sens ; les autres potards peuvent partir à l'envers */
        const flip = move.flip && i > 0 && p !== 'resonance' && seed() < 0.4;
        const lane = new Array(len);
        for (let pos = 0; pos < len; pos++) {
          /* départ retardé : le potard attend « lag » pas puis fait tout son mouvement d'ici la fin de la boucle (pas de saut) */
          const q = lag ? Math.max(0, (pos - lag) * (len - 1) / Math.max(1, len - 1 - lag)) : pos;
          let y = Math.max(0, Math.min(1, move.f(q, len, steps)));
          if (flip) y = 1 - y;
          lane[pos] = api.valueAt(lo + (top - lo) * y);
        }
        lanes[p] = lane;
      });
      if (recSection === sec) { armed = null; recOnly = null; recSection = null; showArmed(); }
      refreshAutoUI();
      flash(sec.rnd, move.n, 1800);
    });
    return sec;
  });
  /* Un appui sans glisser sur un potard le sélectionne ou le désélectionne (pour REC, DEL et RANDOM de sa section).
     v2.55 : tous les potards se sélectionnent, plus seulement ceux qui ont déjà un mouvement enregistré. */
  knobWraps.forEach((w) => {
    let down = null;
    const toggle = () => {
      const p = w.dataset.param;
      if (autoSel.has(p)) autoSel.delete(p); else autoSel.add(p);
      refreshAutoUI();
    };
    w.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, v: engine.params[w.dataset.param] }; });
    w.addEventListener('pointerup', (e) => {
      if (down && Math.abs(e.clientX - down.x) < 6 && Math.abs(e.clientY - down.y) < 6 && engine.params[w.dataset.param] === down.v) toggle();
      down = null;
    });
    w.addEventListener('pointercancel', () => { down = null; });
    w.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });

  function refreshAutoUI() {
    const names = Object.keys(lanes);
    knobWraps.forEach((w) => {
      const has = !!lanes[w.dataset.param];
      w.classList.toggle('has-auto', has);
      w.classList.toggle('auto-sel', autoSel.has(w.dataset.param));
      const body = w.querySelector('.knob-body');
      body.title = (has ? 'Mouvement enregistré. ' : '') + 'Un appui : sélectionner pour REC, DEL et RANDOM de la section';
    });
    sections.forEach((sec) => {
      const rec = sec.wraps.filter((w) => lanes[w.dataset.param]).length;
      const on = recSection === sec;
      sec.box.hidden = false; /* toujours affichés */
      const n = sec.targets().length;
      const picked = sec.wraps.some((w) => autoSel.has(w.dataset.param));
      setLabel(sec.del, n ? `DEL ${n}` : 'DEL');
      setLabel(sec.rec, on && armed === 'dub' ? 'OVERDUB' : 'REC');
      sec.del.disabled = n === 0;
      sec.del.classList.toggle('lit', n > 0);
      sec.rec.classList.toggle('lit', on);
      sec.rec.setAttribute('aria-pressed', String(on));
      const what = picked ? (n > 1 ? `des ${n} potards sélectionnés` : 'du potard sélectionné') : 'de tous les potards de cette section';
      sec.del.title = `Effacer les mouvements enregistrés ${what}`;
      sec.rec.title = `Enregistrer les mouvements ${what} (pendant la lecture) : ce qui était enregistré s'efface au passage`;
    });
    autoDelBtn.disabled = names.length === 0;
    autoDelBtn.classList.toggle('lit', names.length > 0);
    setLabel(autoDelBtn, names.length ? `DEL AUTOMATION ${names.length}` : 'DEL AUTOMATION');
  }

  /** Valeur en vigueur à une position : la dernière case remplie, en remontant la boucle */
  function laneValueAt(lane, pos) {
    for (let i = 0; i < lane.length; i++) {
      const v = lane[(pos - i + lane.length) % lane.length];
      if (v !== undefined) return v;
    }
    return undefined;
  }

  studioHooks.knobMoved = (param, val, prev) => {
    touched[param] = performance.now();
    if (!armed || !engine.isPlaying || !recWants(param)) return;
    let lane = lanes[param];
    if (!lane) {
      lane = lanes[param] = new Array(loopLen());
      if (heardPos !== 0) lane[0] = prev; // la boucle repart de la valeur d'avant le geste
      refreshAutoUI();
    }
    lane[heardPos] = val;
    written.add(param);
    if (armed === 'rec' && recSteps < 0) recSteps = 0;
  };

  /** Raccord : si la fin de la boucle n'est pas au niveau du début, les derniers pas glissent
      en douceur (courbe en S) vers la valeur du début. Le reste du mouvement ne bouge pas. */
  function seamLane(lane) {
    const len = lane.length;
    if (len < 4) return false;
    const vals = new Array(len);
    for (let i = 0; i < len; i++) vals[i] = laneValueAt(lane, i);
    const a = vals[0];
    const b = vals[len - 1];
    if (typeof a !== 'number' || typeof b !== 'number' || Math.abs(a - b) <= Math.abs(a) * 1e-4 + 1e-9) return false;
    /* un temps sur 1 mesure, deux temps au-delà : assez long pour ne pas claquer, assez court pour garder le geste */
    const n = Math.min(len - 1, len >= 32 ? 8 : 4);
    const from = vals[len - 1 - n];
    for (let k = 1; k <= n; k++) {
      const x = k / (n + 1);
      const s = x * x * (3 - 2 * x);
      lane[len - 1 - n + k] = from + (a - from) * s;
    }
    if (lane[0] === undefined) lane[0] = a;
    return true;
  }
  studioHooks.seamLane = seamLane;

  // Juste avant chaque pas : on rejoue les mouvements, ou on les écrit si le potard est tenu
  studioHooks.step = (pos, time) => {
    metronomeTick(pos, time);
    // Comme sur une MPC : après un tour complet en REC, on passe en OVERDUB pour ne pas effacer la prise.
    // v2.45 : seulement avec BOUCLE AUTO, et le tour se compte depuis le premier mouvement écrit.
    // BOUCLE AUTO éteint : comme avant, le tour se compte depuis l'appui sur REC.
    if (!autoLoop && armed === 'rec' && recSteps < 0) recSteps = 0;
    if (armed === 'rec' && recSteps >= 0 && ++recSteps > loopLen()) { armed = 'dub'; showArmed(); if (recSection) refreshAutoUI(); }
    // v2.45 : au début de chaque tour, raccord des mouvements écrits pendant le tour (sauf un potard encore tenu)
    if (autoLoop && pos === 0 && written.size) {
      written.forEach((param) => {
        if (isTouched(param)) return;
        if (lanes[param]) seamLane(lanes[param]);
        written.delete(param);
      });
    }
    let changed = false;
    let wiped = false;
    for (const param in lanes) {
      const lane = lanes[param];
      if (isTouched(param)) {
        if (armed && recWants(param)) { lane[pos] = engine.params[param]; written.add(param); if (armed === 'rec' && recSteps < 0) recSteps = 0; }
      } else if (armed === 'rec' && recWants(param)) {
        // REC sans overdub : ce qui était enregistré s'efface au passage de la tête de lecture
        if (lane[pos] !== undefined) { lane[pos] = undefined; wiped = true; }
      } else if (lane[pos] !== undefined && engine.params[param] !== lane[pos]) {
        engine.params[param] = lane[pos];
        changed = true;
      }
    }
    if (changed) engine.syncAllParams(time);
    if (wiped) {
      let removed = false;
      for (const param in lanes) {
        if (!lanes[param].some((v) => v !== undefined)) { delete lanes[param]; removed = true; }
      }
      if (removed) refreshAutoUI();
    }
  };

  /* ----- Métronome : un clic par temps, plus aigu sur le premier temps de la mesure ----- */
  const metroBtn = $('metroBtn');
  let metroOn = false;
  function metronomeTick(pos, time) {
    if (!metroOn || pos % 4 !== 0 || !engine.ctx) return;
    const ctx = engine.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = pos % 16 === 0 ? 2000 : 1200;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(pos % 16 === 0 ? 0.32 : 0.2, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
    osc.connect(g);
    g.connect(engine.outVol || ctx.destination); // directement au volume général : le clic n'est ni filtré ni exporté
    osc.start(time);
    osc.stop(time + 0.06);
  }
  metroBtn.addEventListener('click', () => {
    metroOn = !metroOn;
    metroBtn.classList.toggle('lit', metroOn);
    metroBtn.setAttribute('aria-pressed', String(metroOn));
  });

  /* ----- Bande de LED : position exacte dans la boucle, selon le nombre de mesures ----- */
  const loopStrip = $('loopStrip');
  const loopSegs = $('loopSegs');
  const loopLine = $('loopLine');
  let segEls = [];
  let stepsPerSeg = 1;
  let litSeg = -1;
  function buildStrip() {
    // Jusqu'à 32 LED : une par pas (1 ou 2 mesures), puis par demi-temps, temps, mesure...
    const len = loopLen();
    const count = Math.min(32, len);
    stepsPerSeg = len / count;
    const segsPerBar = 16 / stepsPerSeg; // peut être inférieur à 1 au-delà de 32 mesures
    loopSegs.innerHTML = Array.from({ length: count }, (_, i) =>
      `<i class="${segsPerBar >= 1 && i % segsPerBar === 0 ? 'bar' : ''}${stepsPerSeg <= 4 && (i * stepsPerSeg) % 16 < Math.max(1, stepsPerSeg) ? ' one' : ''}"></i>`).join('');
    segEls = Array.from(loopSegs.children);
    litSeg = -1;
    showStrip(-1);
  }
  function showStrip(pos) {
    const seg = pos < 0 ? -1 : Math.floor(pos / stepsPerSeg);
    if (seg !== litSeg) {
      segEls.forEach((el, i) => { el.classList.toggle('on', i < seg); el.classList.toggle('now', i === seg); });
      litSeg = seg;
    }
    const pct = pos < 0 ? 0 : ((pos + 1) / loopLen()) * 100;
    loopLine.style.width = pct + '%';
    loopStrip.setAttribute('aria-valuenow', String(Math.round(pct)));
  }
  // À l'arrêt, la bande s'éteint
  setInterval(() => { if (!engine.isPlaying && (litSeg !== -1 || loopLine.style.width !== '0%')) showStrip(-1); }, 150);

  studioHooks.visual = (item) => {
    heardPos = item.loopPos;
    showStrip(item.loopPos);
    if (window.Drums) Drums.visual(item.loopPos);
    lcdBar.textContent = `${Math.floor(item.loopPos / 16) + 1}/${bars}`;
    // Le cadre MESURE bat la mesure : éclair vert à chaque temps, rouge sur le premier temps
    if (item.loopPos % 4 === 0) {
      const box = lcdBar.parentElement;
      const first = item.loopPos % 16 === 0;
      box.classList.remove('beat', 'beat1');
      void box.offsetWidth; // relance l'animation
      box.classList.add(first ? 'beat1' : 'beat');
    }
    for (const param in lanes) {
      if (isTouched(param)) continue;
      const v = laneValueAt(lanes[param], item.loopPos);
      if (v !== undefined) knobs[param].showKnobValue(v);
    }
  };

  const autoDubBtn = $('autoDubBtn');
  function showArmed() {
    if (!armed) { recOnly = null; recSection = null; }
    autoRecBtn.classList.toggle('lit', armed === 'rec');
    autoRecBtn.setAttribute('aria-pressed', String(armed === 'rec'));
    autoDubBtn.classList.toggle('lit', armed === 'dub');
    autoDubBtn.setAttribute('aria-pressed', String(armed === 'dub'));
  }
  function arm(mode) {
    /* Les boutons du TRANSPORT enregistrent tous les potards ; pendant un REC de section, ils l'arrêtent */
    armed = recOnly ? null : (armed === mode ? null : mode);
    recOnly = null; recSection = null;
    recSteps = -1;
    showArmed();
    refreshAutoUI();
    if (armed && !engine.isPlaying) flash(mode === 'rec' ? autoRecBtn : autoDubBtn, '+ PLAY', 1400);
  }
  autoRecBtn.addEventListener('click', () => arm('rec'));
  /* v2.45 : badge « 1000 PRESETS » de la plaque : va aux presets et les fait briller */
  const promo = $('promo1000');
  if (promo) promo.addEventListener('click', () => {
    const box = presetSelect.closest('.hw-module') || presetSelect;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.classList.remove('ps-hello'); void box.offsetWidth; box.classList.add('ps-hello');
    setTimeout(() => { try { presetSelect.focus({ preventScroll: true }); } catch (err) { /* sans importance */ } }, 500);
  });
  const autoLoopBtn = $('autoLoopBtn');
  function showAutoLoop() {
    autoLoopBtn.classList.toggle('lit', autoLoop);
    autoLoopBtn.setAttribute('aria-pressed', String(autoLoop));
  }
  autoLoopBtn.addEventListener('click', () => {
    autoLoop = !autoLoop;
    try { localStorage.setItem(ALOOP_KEY, autoLoop ? '1' : '0'); } catch (err) { /* sans importance */ }
    showAutoLoop();
  });
  showAutoLoop();
  studioHooks.autoLoopState = () => autoLoop;
  autoDubBtn.addEventListener('click', () => arm('dub'));

  // DEL du bandeau des curseurs : seulement les potards sélectionnés
  studioHooks.deleteAuto = (params) => {
    params.forEach((param) => { delete lanes[param]; });
    refreshAutoUI();
  };

  autoDelBtn.addEventListener('click', () => {
    lanes = {};
    refreshAutoUI();
    flash(autoDelBtn, 'VIDE', 1000);
  });

  barsSelect.addEventListener('change', () => {
    bars = parseInt(barsSelect.value, 10) || 1;
    const len = loopLen();
    for (const param in lanes) {
      const old = lanes[param];
      const lane = new Array(len);
      for (let i = 0; i < Math.min(len, old.length); i++) lane[i] = old[i];
      lanes[param] = lane;
    }
    engine.loopStep %= len;
    heardPos %= len;
    buildStrip();
    lcdBar.textContent = `${Math.floor(heardPos / 16) + 1}/${bars}`;
  });
  barsSelect.value = '1';
  buildStrip();
  const segs = Array.from(document.querySelectorAll('.tp-seg'));
  segs.forEach((seg) => seg.addEventListener('click', () => {
    barsSelect.value = seg.dataset.bars;
    barsSelect.dispatchEvent(new Event('change'));
    segs.forEach((x) => x.classList.toggle('lit', x === seg));
  }));

  // LOOP : allumé, la séquence tourne sans fin ; éteint, elle s'arrête à la fin des mesures
  const loopBtn = $('loopBtn');
  let loopOn = true;
  studioHooks.loopOn = () => loopOn;
  loopBtn.addEventListener('click', () => {
    loopOn = !loopOn;
    loopBtn.classList.toggle('lit', loopOn);
    loopBtn.setAttribute('aria-pressed', String(loopOn));
  });
  refreshAutoUI();

  /* -----------------------------------------------------------------------
     3. EXPORT
     ----------------------------------------------------------------------- */
  // Chaque export porte un numéro qui augmente (001, 002...) : aucun fichier n'écrase le précédent
  function nextExportNumber() {
    let n = 0;
    try { n = parseInt(localStorage.getItem('shnopia-ts303-export-n'), 10) || 0; } catch (err) { /* sans importance */ }
    n += 1;
    try { localStorage.setItem('shnopia-ts303-export-n', String(n)); } catch (err) { /* sans importance */ }
    return String(n).padStart(3, '0');
  }
  const fileStem = () => `shnopia-ts303-${engine.bpm}bpm-${bars}mes-${nextExportNumber()}`;

  function download(bytes, name, type) {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  /**
   * Rend la boucle hors ligne avec le même moteur. On joue la boucle deux fois et on
   * garde le passage complet : la queue du delay y est déjà, donc la boucle tourne sans trou.
   */
  async function renderLoop(parts) {
    const want = Object.assign({ synth: true, drums: true }, parts); /* v2.41 : export du synthé seul ou de la boîte à rythme seule */
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) throw new Error('offline');
    const SR = 44100;
    const len = loopLen();
    let loopSec = 0;
    for (let i = 0; i < len; i++) loopSec += stepDuration(i % 16);
    const loopFrames = Math.round(loopSec * SR);

    const eng = new TS303Engine();
    eng.params = JSON.parse(JSON.stringify(engine.params));
    // Point de départ : les valeurs du début de boucle, pas celles où le potard s'est arrêté
    // Amorce : les 2 dernières mesures jouées avant la boucle, pour que la queue du delay soit déjà là
    const pre = Math.min(len, 32);
    let preSec = 0;
    for (let i = 0; i < pre; i++) preSec += stepDuration(i % 16);
    const preFrames = Math.round(preSec * SR);
    for (const param in lanes) {
      const v = laneValueAt(lanes[param], (len - pre - 1 + len) % len);
      if (v !== undefined) eng.params[param] = v;
    }
    eng.bpm = engine.bpm;
    eng.swing = engine.swing;
    eng.isPlaying = true;
    eng.ctx = new Offline(1, preFrames + loopFrames, SR);
    eng._buildGraph();
    const drumKit = window.Drums ? Drums.offline(eng) : null;
    /* Voie décochée : débranchée avant le master. Chaque voie garde le niveau qu'elle a dans le mix,
       donc les deux fichiers posés ensemble redonnent le mix. */
    if (!want.synth) { try { eng.synthMix.disconnect(eng.masterGain); } catch (err) { /* déjà débranché */ } }
    if (!want.drums) { try { eng.drumIn.disconnect(); } catch (err) { /* déjà débranché */ } }

    let t = 0;
    const played = stepsForExport(len);
    for (let i = 0; i < pre + len; i++) {
      const pos = (len - pre + i) % len;
      const sIdx = pos % 16;
      const step = played[pos].step;
      const dur = stepDuration(sIdx);
      let changed = false;
      for (const param in lanes) {
        const v = lanes[param][pos];
        if (v !== undefined && eng.params[param] !== v) { eng.params[param] = v; changed = true; }
      }
      if (changed) eng.syncAllParams(t);
      if (step.gate) eng.triggerStep(step, t, dur, played[pos].glide);
      else if (!eng.params.hold) eng.vca.gain.setTargetAtTime(0.0001, t, 0.015);
      if (drumKit) drumKit.step(pos, t);
      t += dur;
    }
    const rendered = await eng.ctx.startRendering();
    return { samples: rendered.getChannelData(0).subarray(preFrames, preFrames + loopFrames), sampleRate: SR };
  }

  /** WAV mono 16 bits */
  function encodeWav(samples, sampleRate) {
    const buf = new ArrayBuffer(44 + samples.length * 2);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(44 + i * 2, Math.round(s * 32767), true);
    }
    return buf;
  }

  /** Fichier MIDI (format 0) : les notes de la ligne, accent = vélocité forte, slide = notes liées */
  function encodeMidi() {
    const PPQ = 480;
    const SIX = PPQ / 4;
    const swingTicks = Math.round(SIX * (engine.swing / 100) * 0.65);
    const startOf = (i) => i * SIX + (i % 2 === 1 ? swingTicks : 0);
    const total = loopLen();
    const events = [];
    const played = stepsForExport(total);
    for (let i = 0; i < total; i++) {
      const step = played[i].step;
      if (!step.gate) continue;
      const next = played[(i + 1) % total].step;
      const start = startOf(i);
      const tied = step.slide && next.gate && i + 1 < total;
      const end = tied ? startOf(i + 1) + 12 : step.slide ? Math.min(startOf(i + 1), total * SIX) : start + Math.round(SIX * 0.56);
      const pitch = Math.max(0, Math.min(127, 36 + step.note + step.octave * 12));
      events.push({ t: start, order: 1, bytes: [0x90, pitch, step.accent ? 127 : 90] });
      events.push({ t: end, order: 0, bytes: [0x80, pitch, 0] });
    }
    // Boutons du clavier enregistré : chaque potard relié part en CC, sur le canal de son bouton.
    // Position de départ au début du fichier, puis les mouvements enregistrés pas à pas.
    const m = cfg.model ? map() : {};
    for (const param in m) {
      const w = knobs[param];
      if (!w) continue;
      const min = parseFloat(w.dataset.min);
      const max = parseFloat(w.dataset.max);
      const toCc = (v) => {
        const norm = w.dataset.exp === '1' ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
        return Math.max(0, Math.min(127, Math.round(norm * 127)));
      };
      const status = 0xb0 | chanOf(param);
      const lane = lanes[param];
      const first = lane ? laneValueAt(lane, total - 1) : engine.params[param];
      let lastSent = toCc(first === undefined ? engine.params[param] : first);
      events.push({ t: 0, order: -1, bytes: [status, m[param], lastSent] });
      if (!lane) continue;
      for (let i = 0; i < total; i++) {
        if (lane[i] === undefined) continue;
        const v = toCc(lane[i]);
        if (v === lastSent) continue;
        lastSent = v;
        events.push({ t: startOf(i), order: -1, bytes: [status, m[param], v] });
      }
    }
    events.sort((a, b) => a.t - b.t || a.order - b.order);

    const vlq = (n) => {
      const out = [n & 0x7f];
      while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
      return out;
    };
    const name = Array.from('SHNOPIA TS303').map((c) => c.charCodeAt(0));
    const usPerBeat = Math.round(60000000 / engine.bpm);
    const track = [
      0, 0xff, 0x03, name.length, ...name,
      0, 0xff, 0x51, 3, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff,
      0, 0xff, 0x58, 4, 4, 2, 24, 8
    ];
    let last = 0;
    events.forEach((e) => { track.push(...vlq(e.t - last), ...e.bytes); last = e.t; });
    track.push(...vlq(Math.max(0, total * SIX - last)), 0xff, 0x2f, 0); // fin pile sur la dernière mesure
    const u32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
    return new Uint8Array([
      0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, (PPQ >> 8) & 0xff, PPQ & 0xff,
      0x4d, 0x54, 0x72, 0x6b, ...u32(track.length), ...track
    ]);
  }

  /* EXPORT WAV : deux cases, SYNTHÉ et BOÎTE À RYTHME ; au moins une reste cochée. Choix mémorisé. */
  const wavSynth = $('wavSynth');
  const wavDrums = $('wavDrums');
  const WAV_KEY = 'shnopia-ts303-wavparts';
  try { const w = JSON.parse(localStorage.getItem(WAV_KEY) || 'null'); if (w && (w.s || w.d)) { wavSynth.checked = !!w.s; wavDrums.checked = !!w.d; } } catch (err) { /* sans importance */ }
  const wavParts = () => ({ synth: wavSynth.checked, drums: wavDrums.checked });
  [wavSynth, wavDrums].forEach((box) => box.addEventListener('change', () => {
    if (!wavSynth.checked && !wavDrums.checked) (box === wavSynth ? wavDrums : wavSynth).checked = true;
    try { localStorage.setItem(WAV_KEY, JSON.stringify({ s: wavSynth.checked, d: wavDrums.checked })); } catch (err) { /* sans importance */ }
    exportWavBtn.title = wavSynth.checked && wavDrums.checked ? 'Exporter la boucle en audio (WAV) : synthé et boîte à rythme' : wavSynth.checked ? 'Exporter le synthé seul (WAV)' : 'Exporter la boîte à rythme seule (WAV)';
  }));
  const exportWavBtn = $('exportWavBtn');
  exportWavBtn.addEventListener('click', async () => {
    if (exportWavBtn.disabled) return;
    exportWavBtn.disabled = true;
    exportWavBtn.classList.add('lit');
    flash(exportWavBtn, '…', 60000);
    try {
      const parts = wavParts();
      if (parts.drums && !parts.synth && window.Drums && !Drums.get().on) { flash(exportWavBtn, 'BAR ÉTEINTE', 2200); exportWavBtn.disabled = false; exportWavBtn.classList.remove('lit'); return; }
      const { samples, sampleRate } = await renderLoop(parts);
      const tag = parts.synth && parts.drums ? '' : parts.synth ? '-synthe' : '-boite-a-rythme';
      download(encodeWav(samples, sampleRate), `${fileStem()}${tag}.wav`, 'audio/wav');
      flash(exportWavBtn, '✓ WAV');
    } catch (err) {
      console.warn('Export WAV impossible', err);
      flash(exportWavBtn, 'ERREUR');
    }
    exportWavBtn.disabled = false;
    exportWavBtn.classList.remove('lit');
  });

  const exportMidBtn = $('exportMidBtn');
  exportMidBtn.addEventListener('click', () => {
    if (!stepsForExport(loopLen()).some((x) => x.step.gate)) return flash(exportMidBtn, 'VIDE');
    download(encodeMidi(), `${fileStem()}.mid`, 'audio/midi');
    flash(exportMidBtn, '✓ MIDI');
  });

  /* -----------------------------------------------------------------------
     4. CLAVIER MIDI
     ----------------------------------------------------------------------- */
  // Réglages d'usine des contrôleurs Arturia (numéros de CC). Si le clavier a été
  // reprogrammé dans le MIDI Control Center, « APPRENDRE » prend le relais.
  const seq = (prefix, first, ccs) => ccs.map((cc, i) => ({ label: `${prefix} ${first + i}`, cc }));
  const WHEEL = { label: 'Molette mod.', cc: 1 };
  const KEYLAB_KNOBS = [74, 71, 76, 77, 93, 18, 19, 16, 17];
  const KEYLAB_FADERS = [73, 75, 79, 72, 80, 81, 82, 83, 85];
  const MODELS = [
    { id: 'minilab3', name: 'Arturia MiniLab 3', match: /minilab\s*-?\s*3/i,
      controls: [...seq('Potard', 1, [74, 71, 76, 77, 93, 18, 19, 16]), ...seq('Fader', 1, [82, 83, 85, 17])], master: 17,
      perRow: 4, pads: 8, keys: 25 },
    { id: 'minilabmk2', name: 'Arturia MiniLab mkII', match: /minilab/i,
      controls: [...seq('Potard', 2, [74, 71, 76, 77, 93, 73, 75]), ...seq('Potard', 10, [18, 19, 16, 17, 91, 79, 72])], master: 72,
      perRow: 8, reserved: [1, 9], pads: 8, keys: 25 },
    { id: 'keylabess', name: 'Arturia KeyLab Essential (mk1 / mk3)', match: /essential/i,
      controls: [...seq('Potard', 1, KEYLAB_KNOBS), ...seq('Fader', 1, KEYLAB_FADERS)], master: 85, perRow: 9, pads: 8, keys: 49 },
    { id: 'keylab', name: 'Arturia KeyLab / KeyLab mkII', match: /keylab/i,
      controls: [...seq('Potard', 1, KEYLAB_KNOBS), ...seq('Fader', 1, KEYLAB_FADERS)], master: 85, perRow: 9, pads: 16, keys: 49 },
    { id: 'mpkmini', name: 'Akai MPK mini mk3', match: /mpk\s*mini/i,
      controls: seq('Potard', 1, [70, 71, 72, 73, 74, 75, 76, 77]), master: null, perRow: 4, pads: 8, keys: 25 },
    { id: 'launchkey', name: 'Novation Launchkey', match: /launchkey/i,
      controls: seq('Potard', 1, [21, 22, 23, 24, 25, 26, 27, 28]), master: null, perRow: 8, pads: 16, keys: 25 },
    { id: 'lcxl', name: 'Novation Launch Control XL', match: /launch\s*control\s*xl/i,
      controls: [...seq('Potard', 1, [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]), ...seq('Fader', 1, [5, 6, 7, 8, 9, 10, 11, 12])], master: 12,
      perRow: 8, pads: 0, keys: 0 },
    // Tout autre appareil : les numéros standard du MIDI, puis le mappage automatique au premier mouvement
    { id: 'other', name: 'Contrôleur générique (standard MIDI + mappage automatique)', match: null,
      controls: [{ label: 'Brillance', cc: 74 }, { label: 'Résonance', cc: 71 }, { label: 'Volume', cc: 7 }, { label: 'Portamento', cc: 5 }],
      std: { cutoff: 74, resonance: 71, masterVol: 7, glide: 5 }, master: null, perRow: 4, pads: 0, keys: 37 }
  ];
  MODELS.forEach((m) => m.controls.push(WHEEL));
  const PARAM_ORDER = ['cutoff', 'resonance', 'envMod', 'decay', 'accent', 'glide', 'drive', 'driveMix',
    'delayMix', 'delayFb', 'lfoRate', 'subLevel', 'tune'];

  function defaultMap(model) {
    if (model.std) return Object.assign({ lfoDepth: WHEEL.cc }, model.std);
    const map = {};
    const params = PARAM_ORDER.filter((p) => knobs[p]);
    model.controls.forEach((c) => {
      if (c === WHEEL) map.lfoDepth = c.cc;
      else if (c.cc === model.master) map.masterVol = c.cc;
      else if (params.length) map[params.shift()] = c.cc;
    });
    return map;
  }

  const ACTIONS = [
    ['play', 'PLAY / STOP', () => togglePlayStop()],
    ['rec', 'REC potards', () => autoRecBtn.click()],
    ['pat1', 'PAT 1', () => choosePreset(0)],
    ['pat2', 'PAT 2', () => choosePreset(1)],
    ['pat3', 'PAT 3', () => choosePreset(2)],
    ['pat4', 'PAT 4', () => choosePreset(3)]
  ];
  function choosePreset(i) {
    const sel = $('presetSelect');
    sel.value = String(i);
    sel.dispatchEvent(new Event('change'));
  }

  const STORE = 'shnopia-ts303-midi';
  let cfg = { model: null, maps: {}, actions: {}, input: '', outId: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved && typeof saved === 'object') cfg = { auto: saved.auto !== false, chans: saved.chans || {}, model: saved.model || null, maps: saved.maps || {}, actions: saved.actions || {}, input: saved.input || '', outId: saved.outId || '', outLabel: saved.outLabel || '' };
  } catch (err) { /* réglages illisibles : on repart des réglages d'usine */ }
  const saveCfg = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (err) { /* sans importance */ } };

  const model = () => MODELS.find((m) => m.id === cfg.model) || MODELS[MODELS.length - 1];
  const map = () => (cfg.maps[cfg.model] = cfg.maps[cfg.model] || defaultMap(model()));
  // Canal MIDI de chaque bouton : { potard: { ch, strict } }. Appris avec APPRENDRE (strict : seul ce canal
  // commande le potard), sinon noté dès que le bouton bouge.
  const chans = () => { cfg.chans = cfg.chans || {}; return (cfg.chans[cfg.model] = cfg.chans[cfg.model] || {}); };
  const chanOf = (param) => { const c = chans()[param]; return c ? c.ch : 0; };
  const chanMatches = (param, ch) => { const c = chans()[param]; return !c || !c.strict || c.ch === ch; };

  const midiBtn = $('midiBtn');
  const midiLed = $('midiLed');
  const midiLabel = $('midiLabel');
  const lcdMidiLed = $('lcdMidiLed');
  const lcdMidiCh = $('lcdMidiCh');
  const dialog = $('midiDialog');
  let access = null;
  let learn = null;          // { kind: 'param' | 'action', key }
  let portNames = [];

  /* ----- Jeu au clavier : mono, notes liées = slide, comme sur une 303 ----- */
  const held = [];

  /* ----- Arpégiateur : le séquenceur garde son rythme (gate, accent, slide), les notes
     viennent des touches tenues au clavier MIDI ou allumées sur le clavier de l'écran ----- */
  const arpBtn = $('arpBtn');
  const kbdHint = $('kbdHint');
  const screenNotes = new Set();
  let arpOn = false;
  let arpIdx = 0;
  let arpPrev = false; // le pas précédent a-t-il sonné ?
  const arpList = () => Array.from(new Set(held.map((h) => h.n).concat(Array.from(screenNotes)))).sort((a, b) => a - b);
  function arpPick(step, glide, list, state) {
    if (!step.gate || !list.length) { state.prev = false; return { step: Object.assign({}, step, { gate: false }), glide: false }; }
    const semis = list[state.idx++ % list.length] - 36;
    const out = { step: { note: ((semis % 12) + 12) % 12, octave: Math.floor(semis / 12), gate: true, accent: step.accent, slide: step.slide }, glide: glide && state.prev };
    state.prev = true;
    return out;
  }
  const liveArp = { get idx() { return arpIdx; }, set idx(v) { arpIdx = v; }, get prev() { return arpPrev; }, set prev(v) { arpPrev = v; } };
  studioHooks.note = (step, glide) => (arpOn ? arpPick(step, glide, arpList(), liveArp) : null);
  studioHooks.start = () => { arpIdx = 0; arpPrev = false; };
  studioHooks.keyTap = (rawSemi, keyEl) => {
    if (!arpOn) return false;
    const n = 36 + rawSemi;
    if (screenNotes.has(n)) screenNotes.delete(n); else screenNotes.add(n);
    keyEl.classList.toggle('pressed', screenNotes.has(n));
    if (!engine.isPlaying) engine.playLiveNote(rawSemi % 12, rawSemi >= 12 ? 1 : 0);
    return true;
  };
  arpBtn.addEventListener('click', () => {
    arpOn = !arpOn;
    arpIdx = 0;
    arpBtn.classList.toggle('hw-btn-accent', arpOn);
    arpBtn.classList.toggle('hw-btn-dark', !arpOn);
    arpBtn.setAttribute('aria-pressed', String(arpOn));
    if (kbdHint.dataset.text === undefined) kbdHint.dataset.text = kbdHint.textContent;
    kbdHint.textContent = arpOn ? 'ARP : TIENS DES NOTES, OU ALLUME DES TOUCHES ICI' : kbdHint.dataset.text;
    if (!arpOn) {
      screenNotes.clear();
      document.querySelectorAll('#miniKeyboard .pressed').forEach((k) => k.classList.remove('pressed'));
    }
  });
  /** Les pas tels qu'ils seront joués (arpégiateur compris), pour les exports */
  function stepsForExport(total) {
    const list = arpOn ? arpList() : [];
    const state = { idx: 0, prev: false };
    const out = [];
    for (let i = 0; i < total; i++) {
      const base = pattern[i % 16];
      const prev = pattern[(i + 15) % 16];
      const glide = prev.gate && prev.slide;
      out.push(list.length ? arpPick(base, glide, list, state) : { step: base, glide });
    }
    return out;
  }
  function soundNote(n, velocity, glide) {
    const semis = n - 36;
    const note = ((semis % 12) + 12) % 12;
    engine.triggerStep({ note, octave: Math.floor(semis / 12), gate: true, accent: velocity >= 100, slide: true },
      engine.ctx.currentTime, 0.25, glide);
  }
  function noteOn(n, velocity) {
    engine.ensureAudio();
    if (!engine.ctx) return;
    if (arpOn && engine.isPlaying) { held.push({ n, velocity }); return; } // l'arpégiateur jouera la note
    const glide = held.length > 0;
    held.push({ n, velocity });
    soundNote(n, velocity, glide);
  }
  function noteOff(n) {
    const i = held.findIndex((h) => h.n === n);
    if (i < 0 || !engine.ctx) return;
    if (arpOn && engine.isPlaying) { held.splice(i, 1); return; }
    const wasTop = i === held.length - 1;
    held.splice(i, 1);
    if (!held.length) {
      const now = engine.ctx.currentTime;
      engine.vca.gain.cancelScheduledValues(now);
      engine.vca.gain.setTargetAtTime(0.0001, now, 0.018);
    } else if (wasTop) {
      const back = held[held.length - 1];
      soundNote(back.n, back.velocity, true);
    }
  }
  function pitchBend(value14) {
    if (!engine.ctx) return;
    const cents = ((value14 - 8192) / 8192) * 200; // ± 2 demi-tons
    const now = engine.ctx.currentTime;
    engine.vco.detune.setTargetAtTime(cents, now, 0.005);
    engine.subOsc.detune.setTargetAtTime(cents, now, 0.005);
  }

  function onMidiMessage(e) {
    const d = e.data;
    // Transport MIDI standard : Start, Continue et Stop pilotent PLAY et STOP (séquenceur externe, DAW)
    if (d && d.length === 1) {
      if ((d[0] === 0xfa || d[0] === 0xfb) && !engine.isPlaying) startTransport();
      else if (d[0] === 0xfc) stopTransport();
      return;
    }
    if (!d || d.length < 2 || d[0] >= 0xf0) return;
    const type = d[0] & 0xf0;
    const ch = d[0] & 0x0f;
    const d1 = d[1];
    const d2 = d.length > 2 ? d[2] : 0;
    midiLed.classList.add('on-green');
    clearTimeout(midiLed.timer);
    midiLed.timer = setTimeout(() => midiLed.classList.remove('on-green'), 120);
    // Écran : LED de réception et canal du dernier message
    lcdMidiLed.classList.add('on-green');
    clearTimeout(lcdMidiLed.timer);
    lcdMidiLed.timer = setTimeout(() => lcdMidiLed.classList.remove('on-green'), 120);
    if (lcdMidiCh.dataset.ch !== String(ch)) { lcdMidiCh.dataset.ch = String(ch); lcdMidiCh.textContent = `CANAL ${ch + 1}`; }

    if (type === 0x90 && d2 > 0) {
      const key = `n:${ch}:${d1}`;
      if (learn && learn.kind === 'action') return bindAction(key);
      const action = ACTIONS.find((a) => cfg.actions[a[0]] === key);
      if (action) return action[2]();
      noteOn(d1, d2);
    } else if (type === 0x80 || type === 0x90) {
      if (!ACTIONS.some((a) => cfg.actions[a[0]] === `n:${ch}:${d1}`)) noteOff(d1);
    } else if (type === 0xb0) {
      const key = `c:${ch}:${d1}`;
      if (learn && learn.kind === 'param') return bindParam(learn.key, d1, ch);
      if (learn && learn.kind === 'action') { if (d2 > 0) bindAction(key); return; }
      const action = ACTIONS.find((a) => cfg.actions[a[0]] === key);
      if (action) { if (d2 > 0) action[2](); return; }
      const m = map();
      const cs = chans();
      let hit = false;
      for (const param in m) {
        if (m[param] !== d1 || !knobs[param] || !chanMatches(param, ch)) continue;
        if (!cs[param]) { cs[param] = { ch, strict: false }; saveCfg(); } else if (!cs[param].strict && cs[param].ch !== ch) { cs[param].ch = ch; saveCfg(); }
        knobs[param].applyNorm(d2 / 127);
        hit = true;
      }
      if (!hit) autoAssign(d1, ch, d2);
      hitControl(d1);
    } else if (type === 0xe0) {
      pitchBend((d2 << 7) | d1);
    }
  }

  /* ----- Mappage automatique : un bouton inconnu que l'on tourne prend le premier réglage
     essentiel encore libre (cutoff, puis résonance, enveloppe...). Marche avec tout contrôleur. ----- */
  const AUTO_ORDER = ['cutoff', 'resonance', 'envMod', 'decay', 'accent', 'drive', 'delayMix', 'glide',
    'driveMix', 'delayFb', 'lfoRate', 'lfoDepth', 'subLevel', 'masterVol', 'tune'];
  // Numéros réservés par la norme MIDI (banques, pédales, RPN, modes) : jamais mappés tout seuls
  const AUTO_SKIP = (cc) => cc === 0 || cc === 6 || cc === 32 || cc === 38 || (cc >= 64 && cc <= 69) || (cc >= 96 && cc <= 101) || cc >= 120;
  const sweeps = {};
  function autoAssign(cc, ch, value) {
    if (cfg.auto === false || AUTO_SKIP(cc)) return;
    // Un vrai potard balaie plusieurs valeurs ; un bouton n'en envoie qu'une ou deux
    const key = `${ch}:${cc}`;
    const now = performance.now();
    const sw = sweeps[key] && now - sweeps[key].t < 1500 ? sweeps[key] : (sweeps[key] = { vals: new Set(), t: now });
    sw.vals.add(value);
    sw.t = now;
    if (sw.vals.size < 4) return;
    const m = map();
    const param = AUTO_ORDER.find((p) => knobs[p] && m[p] === undefined);
    delete sweeps[key];
    if (!param) return;
    m[param] = cc;
    chans()[param] = { ch, strict: true };
    saveCfg();
    knobs[param].applyNorm(value / 127);
    lcdMidiCh.dataset.ch = '';
    lcdMidiCh.textContent = `CC ${cc} → ${knobLabel(param)}`;
    if (dialog.open) renderDialog();
    if (kbdDialog.open) renderKeyboard();
  }

  function bindParam(param, cc, ch) {
    const m = map();
    const cs = chans();
    // un bouton du clavier (numéro de CC + canal) = un seul potard
    for (const p in m) if (m[p] === cc && (!cs[p] || !cs[p].strict || cs[p].ch === ch)) { delete m[p]; delete cs[p]; }
    m[param] = cc;
    cs[param] = { ch, strict: true };
    learn = null;
    saveCfg();
    renderDialog();
  }
  function bindAction(key) {
    for (const a in cfg.actions) if (cfg.actions[a] === key) delete cfg.actions[a];
    cfg.actions[learn.key] = key;
    learn = null;
    saveCfg();
    renderDialog();
  }

  function attachInputs() {
    portNames = [];
    access.inputs.forEach((input) => {
      const name = input.name || 'Entrée MIDI';
      // Préférences : toutes les entrées, ou une seule
      input.onmidimessage = cfg.input && cfg.input !== name ? null : onMidiMessage;
      if (input.state !== 'disconnected') portNames.push(name);
    });
    midiLabel.textContent = portNames.length ? `MIDI: ${portNames.length}` : 'MIDI: 0';
    midiLed.classList.toggle('on-amber', portNames.length > 0);
    // Détection automatique : un modèle reconnu est choisi tout seul, sauf si le modèle
    // déjà choisi est lui aussi branché (plusieurs appareils : on garde le choix en cours)
    const found = detectModels();
    const current = MODELS.find((x) => x.id === cfg.model);
    if (portNames.length && (!current || !found.includes(current))) {
      const pick = found[0] || MODELS[MODELS.length - 1];
      if (cfg.model !== pick.id) { cfg.model = pick.id; saveCfg(); }
    }
    const shown = portNames.join(' + ');
    if (shown !== attachInputs.last) {
      attachInputs.last = shown;
      lcdMidiCh.dataset.ch = '';
      lcdMidiCh.textContent = portNames.length ? (found[0] ? found[0].name.replace(/^(Arturia|Novation|Akai) /, '') : portNames[0]).slice(0, 18).toUpperCase() : '—';
    }
    if (dialog.open) renderDialog();
    if (prefsDialog.open) renderPrefs();
  }

  /** Reconnaît le modèle au nom du port (« MiniLab3 MIDI », « KeyLab Essential 49 »...) */
  function detectModels() {
    const found = [];
    portNames.forEach((name) => {
      const m = MODELS.find((mod) => mod.match && mod.match.test(name));
      if (m && !found.includes(m)) found.push(m);
    });
    return found;
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const describeKey = (key) => {
    if (!key) return '—';
    const [kind, ch, num] = key.split(':');
    return `${kind === 'n' ? 'Note / pad' : 'CC'} ${num} · canal ${Number(ch) + 1}`;
  };

  function renderDialog() {
    const mod = model();
    const m = map();
    const detected = detectModels();
    const rows = knobWraps.map((w) => {
      const param = w.dataset.param;
      const cc = m[param];
      const known = mod.controls.some((c) => c.cc === cc);
      const options = ['<option value="">—</option>']
        .concat(mod.controls.map((c) => `<option value="${c.cc}"${c.cc === cc ? ' selected' : ''}>${esc(c.label)} · ${c.cc}</option>`))
        .concat(cc !== undefined && !known ? [`<option value="${cc}" selected>CC ${cc} (appris)</option>`] : []);
      const chan = cc === undefined ? '' : `c.${chanOf(param) + 1}`;
      const learning = learn && learn.kind === 'param' && learn.key === param;
      return `<div class="midi-row"><span class="midi-name">${esc(knobLabel(param))}</span>
        <select class="hw-select" data-map="${param}" aria-label="Contrôle pour ${esc(knobLabel(param))}">${options.join('')}</select>
        <span class="midi-ch" title="Canal MIDI de ce bouton">${chan}</span>
        <button class="hw-btn${learning ? ' on' : ''}" data-learn="${param}">${learning ? 'BOUGE-LE…' : 'APPRENDRE'}</button></div>`;
    }).join('');
    const actions = ACTIONS.map(([id, label]) => {
      const learning = learn && learn.kind === 'action' && learn.key === id;
      return `<div class="midi-row"><span class="midi-name">${label}</span>
        <span class="midi-key">${describeKey(cfg.actions[id])}</span>
        <button class="hw-btn${learning ? ' on' : ''}" data-learn-action="${id}">${learning ? 'APPUIE…' : 'APPRENDRE'}</button>
        <button class="hw-btn" data-clear-action="${id}" aria-label="Retirer ${label}"${cfg.actions[id] ? '' : ' disabled'}>×</button></div>`;
    }).join('');

    dialog.innerHTML = `
      <div class="midi-head">
        <h2 id="midiTitle">CLAVIER MIDI</h2>
        <span class="midi-head-btns"><button class="hw-btn hw-btn-accent" data-keyboard>VOIR LE CLAVIER</button>
        <button class="hw-btn hw-btn-dark" data-close>FERMER</button></span>
      </div>
      <p class="midi-status">${portNames.length
        ? `Branché : <b>${portNames.map(esc).join('</b>, <b>')}</b>`
        : 'Aucun clavier détecté. Branche-le en USB : il apparaît ici tout seul.'}</p>
      <label class="midi-model${detected.length !== 1 ? ' ask' : ''}">
        <span>MODÈLE${detected.length > 1 ? ' — plusieurs claviers reconnus, choisis celui à régler' : ''}</span>
        <select id="midiModel" class="hw-select">
          ${MODELS.map((x) => `<option value="${x.id}"${x.id === mod.id ? ' selected' : ''}>${esc(x.name)}${detected.includes(x) ? ' ✓ détecté' : ''}</option>`).join('')}
        </select>
      </label>
      <h3>TOUCHES</h3>
      <p class="midi-note">Le clavier joue la basse : notes liées = slide, frappe forte = accent. Pitch bend : ± 2 demi-tons.</p>
      <h3>POTARDS DU SYNTHÉ ← BOUTONS DU CLAVIER (N° DE CC · CANAL)</h3>
      <div class="midi-grid">${rows}</div>
      <h3>PADS ET BOUTONS</h3>
      <p class="midi-note">Clique APPRENDRE puis frappe un pad ou un bouton du clavier.</p>
      <div class="midi-grid">${actions}</div>
      <label class="midi-auto"><input type="checkbox" data-auto${cfg.auto === false ? '' : ' checked'}>
        <span><b>Mappage automatique</b> : un bouton inconnu que tu tournes prend le premier réglage libre (cutoff, résonance, enveloppe...).</span></label>
      <div class="midi-foot">
        <button class="hw-btn" data-reset>CORRESPONDANCES D'USINE</button>
        <span class="midi-note">Réglages d'usine Arturia. Si le clavier a été reprogrammé, utilise APPRENDRE.</span>
      </div>`;
  }

  dialog.addEventListener('click', (e) => {
    const t = e.target;
    if (t === dialog || t.dataset.close !== undefined) { learn = null; dialog.close(); return; }
    if (t.dataset.keyboard !== undefined) { learn = null; dialog.close(); openKeyboard(); return; }
    if (t.dataset.learn) {
      learn = learn && learn.key === t.dataset.learn ? null : { kind: 'param', key: t.dataset.learn };
    } else if (t.dataset.learnAction) {
      learn = learn && learn.key === t.dataset.learnAction ? null : { kind: 'action', key: t.dataset.learnAction };
    } else if (t.dataset.clearAction) {
      delete cfg.actions[t.dataset.clearAction];
      saveCfg();
    } else if (t.dataset.reset !== undefined) {
      cfg.maps[cfg.model] = defaultMap(model());
      chans(); cfg.chans[cfg.model] = {};
      learn = null;
      saveCfg();
    } else return;
    renderDialog();
  });
  dialog.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'midiModel') {
      cfg.model = t.value;
      learn = null;
    } else if (t.dataset.auto !== undefined) {
      cfg.auto = t.checked;
    } else if (t.dataset.map) {
      const m = map();
      const cc = t.value === '' ? null : parseInt(t.value, 10);
      const cs = chans();
      if (cc !== null) for (const p in m) if (m[p] === cc) { delete m[p]; delete cs[p]; }
      delete cs[t.dataset.map]; // le canal sera noté dès que le bouton bouge
      if (cc === null) delete m[t.dataset.map]; else m[t.dataset.map] = cc;
    } else return;
    saveCfg();
    renderDialog();
  });
  dialog.addEventListener('close', () => { learn = null; midiBtn.setAttribute('aria-expanded', 'false'); });

  function openDialog() {
    const detected = detectModels();
    // Premier branchement : on prend le modèle reconnu ; l'utilisateur garde la main ensuite
    if (!cfg.model || (detected.length === 1 && !cfg.maps[cfg.model])) {
      cfg.model = (detected[0] || MODELS[MODELS.length - 1]).id;
      saveCfg();
    }
    renderDialog();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    midiBtn.setAttribute('aria-expanded', 'true');
  }

  /* ----- Bandeau : dessin du clavier choisi, avec ce que commande chaque bouton ----- */
  const kbdBtn = $('kbdBtn');
  const kbdDialog = $('kbdDialog');

  function renderKeyboard() {
    const mod = model();
    const m = map();
    const paramFor = (cc) => { for (const p in m) if (m[p] === cc) return `${knobLabel(p)} · c.${chanOf(p) + 1}`; return '—'; };
    const knobCtl = mod.controls.filter((c) => c.label.startsWith('Potard'));
    const faderCtl = mod.controls.filter((c) => c.label.startsWith('Fader'));
    const learned = Object.keys(m).map((p) => m[p]).filter((cc) => !mod.controls.some((c) => c.cc === cc));

    // Potards rangés comme sur le clavier (les emplacements réservés par Arturia sont grisés)
    const slots = [];
    knobCtl.forEach((c) => { slots[parseInt(c.label.split(' ')[1], 10)] = c; });
    (mod.reserved || []).forEach((n) => { slots[n] = null; });
    let knobHtml = '';
    for (let n = 1; n < slots.length; n++) {
      const c = slots[n];
      if (c === undefined) continue;
      knobHtml += c
        ? `<div class="kb-ctl" data-cc="${c.cc}"><i class="kb-knob"></i><b>${esc(paramFor(c.cc))}</b><small>P${n} · CC ${c.cc}</small></div>`
        : `<div class="kb-ctl off"><i class="kb-knob"></i><b>réservé</b><small>P${n}</small></div>`;
    }
    const faderHtml = faderCtl.map((c) =>
      `<div class="kb-ctl" data-cc="${c.cc}"><i class="kb-fader"></i><b>${esc(paramFor(c.cc))}</b><small>F${c.label.split(' ')[1]} · CC ${c.cc}</small></div>`).join('');
    const padActions = ACTIONS.filter((a) => cfg.actions[a[0]]);
    const padHtml = Array.from({ length: mod.pads }, (_, i) => `<i class="kb-pad">${i + 1}</i>`).join('');
    const actionHtml = padActions.length
      ? padActions.map((a) => `<span><b>${a[1]}</b> ${describeKey(cfg.actions[a[0]])}</span>`).join('')
      : '<span>Aucun pad relié. Panneau MIDI → APPRENDRE.</span>';
    let keysHtml = '';
    for (let k = 0; k < mod.keys; k++) keysHtml += `<i class="${[1, 3, 6, 8, 10].includes(k % 12) ? 'kb-black' : 'kb-white'}"></i>`;

    kbdDialog.innerHTML = `
      <div class="midi-head">
        <h2 id="kbdTitle">${esc(mod.name)}</h2>
        <span class="midi-head-btns"><button class="hw-btn" data-panel>CORRESPONDANCES</button>
        <button class="hw-btn hw-btn-dark" data-close>FERMER</button></span>
      </div>
      <div class="kb-scroll"><div class="kb-body">
        <div class="kb-top">
          <section class="kb-sec"><h3>MOLETTES</h3><div class="kb-row">
            <div class="kb-ctl"><i class="kb-strip"></i><b>PITCH ± 2</b><small>Pitch bend</small></div>
            <div class="kb-ctl" data-cc="1"><i class="kb-strip"></i><b>${esc(paramFor(1))}</b><small>Mod · CC 1</small></div>
          </div></section>
          ${mod.pads ? `<section class="kb-sec"><h3>PADS</h3><div class="kb-pads" style="--cols:${Math.min(8, mod.pads)}">${padHtml}</div><div class="kb-actions">${actionHtml}</div></section>` : ''}
          ${knobHtml ? `<section class="kb-sec"><h3>POTARDS</h3><div class="kb-knobs" style="--cols:${mod.perRow}">${knobHtml}</div></section>` : ''}
          ${faderHtml ? `<section class="kb-sec"><h3>FADERS</h3><div class="kb-row">${faderHtml}</div></section>` : ''}
          ${learned.length ? `<section class="kb-sec"><h3>APPRIS</h3><div class="kb-row">${learned.map((cc) =>
            `<div class="kb-ctl" data-cc="${cc}"><i class="kb-knob"></i><b>${esc(paramFor(cc))}</b><small>CC ${cc}</small></div>`).join('')}</div></section>` : ''}
        </div>
        <div class="kb-keys">${keysHtml}</div>
        <p class="midi-note">Touches : jouent la basse · notes liées = slide · frappe forte = accent. Un bouton que tu bouges s'allume ici.</p>
      </div></div>`;
  }

  function hitControl(cc) {
    if (!kbdDialog.open) return;
    kbdDialog.querySelectorAll(`[data-cc="${cc}"]`).forEach((el) => {
      el.classList.add('hit');
      clearTimeout(el.hitTimer);
      el.hitTimer = setTimeout(() => el.classList.remove('hit'), 250);
    });
  }

  function openKeyboard() {
    if (!cfg.model) cfg.model = (detectModels()[0] || MODELS[MODELS.length - 1]).id;
    renderKeyboard();
    if (typeof kbdDialog.showModal === 'function') kbdDialog.showModal(); else kbdDialog.setAttribute('open', '');
  }
  kbdBtn.addEventListener('click', openKeyboard);
  kbdDialog.addEventListener('click', (e) => {
    const t = e.target;
    if (t === kbdDialog || t.dataset.close !== undefined) kbdDialog.close();
    else if (t.dataset.panel !== undefined) { kbdDialog.close(); midiBtn.click(); }
  });

  /* ----- Préférences : sortie audio (carte son) et entrée MIDI ----- */
  const prefsDialog = $('prefsDialog');
  const canPickOutput = () => !!(window.AudioContext && AudioContext.prototype.setSinkId);

  async function applyOutput() {
    if (!engine.ctx || !canPickOutput()) return true;
    const current = typeof engine.ctx.sinkId === 'string' ? engine.ctx.sinkId : '';
    if (current === (cfg.outId || '')) return true; // déjà la bonne sortie : on ne touche à rien
    try {
      // Le navigateur n'accepte une carte que s'il l'a listée depuis le chargement de la page.
      // Son identifiant peut changer d'une visite à l'autre : on la retrouve alors par son nom.
      if (cfg.outId) {
        const outs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');
        if (!outs.some((d) => d.deviceId === cfg.outId)) {
          const same = cfg.outLabel && outs.find((d) => d.label === cfg.outLabel);
          if (!same) throw new Error('carte absente');
          cfg.outId = same.deviceId;
          saveCfg();
          if (current === cfg.outId) return true;
        }
      }
      await engine.ctx.setSinkId(cfg.outId || '');
      return true;
    } catch (err) {
      // Carte débranchée ou pas encore prête : le son reste sur la sortie du système.
      // Le choix est gardé pour la prochaine fois où la carte sera là.
      console.warn('Sortie audio indisponible', err);
      return false;
    }
  }
  studioHooks.audioReady = () => { applyOutput(); };
  // Si la carte n'était pas prête au démarrage, on réessaie au lancement de la lecture
  $('playBtn').addEventListener('click', () => { applyOutput(); });

  /* v2.43 : compte en tête des préférences. Connecté = le portail le dit (account: true) ou version complète. */
  const acct = (() => {
    const a = window.TS303_ACCESS || {};
    const login = a.loginUrl || 'https://ucinegrip.com/entrer/';
    let out = '/entrer/';
    try { out = new URL('/entrer/', new URL(login, location.href)).href; } catch (err) { /* adresse par défaut */ }
    return { on: a.account === true || a.mode === 'full', login, out };
  })();
  function logout() {
    /* même sortie que le portail : jeton effacé, session Supabase oubliée, retour à la page d'entrée */
    try {
      document.cookie = 'ugt_jeton=; path=/; max-age=0; secure; samesite=lax';
      for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (/^sb-/.test(k)) localStorage.removeItem(k); }
    } catch (err) { /* rien à effacer */ }
    location.href = acct.out;
  }

  /* v2.74 : PROFIL. SAVE range toutes les préférences (MIDI : clavier choisi, boutons appris, canaux, entrée ;
     sortie audio ; volume ; BOUCLE AUTO ; cases WAV ; SYNC ; langue) dans le profil du compte.
     Le portail donne profileUrl dans access.js : GET renvoie { prefs }, PUT reçoit { prefs } (compte connecté).
     Sans profileUrl, le profil est gardé dans ce navigateur. Au démarrage, le profil du compte est rechargé
     (la page se relance une fois si ses réglages diffèrent de ceux du navigateur). */
  const PROFILE_KEYS = ['shnopia-ts303-midi', 'shnopia-ts303-volume', 'shnopia-ts303-autoloop', 'shnopia-ts303-wavparts', 'shnopia-ts303-sync2', 'shnopia-ts303-lang'];
  const profile = (() => {
    const a = window.TS303_ACCESS || {};
    const url = typeof a.profileUrl === 'string' && a.profileUrl ? a.profileUrl : '';
    const LOCAL = 'shnopia-ts303-profile';
    const collect = () => {
      const prefs = {};
      PROFILE_KEYS.forEach((k) => { try { const v = localStorage.getItem(k); if (v !== null) prefs[k] = v; } catch (err) { /* sans importance */ } });
      return prefs;
    };
    const apply = (prefs) => {
      let changed = false;
      PROFILE_KEYS.forEach((k) => {
        if (!prefs || typeof prefs[k] !== 'string') return;
        try { if (localStorage.getItem(k) !== prefs[k]) { localStorage.setItem(k, prefs[k]); changed = true; } } catch (err) { /* sans importance */ }
      });
      return changed;
    };
    const canSave = () => !window.TS303_DEMO;
    async function save() {
      const prefs = collect();
      const when = new Date().toISOString();
      if (url) {
        const r = await fetch(url, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: 'ts303', prefs, when }) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
      }
      try { localStorage.setItem(LOCAL, JSON.stringify({ prefs, when })); } catch (err) { /* sans importance */ }
      return when;
    }
    async function fetchRemote() {
      if (!url) return null;
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'app=ts303', { credentials: 'include', cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json();
      return j && j.prefs && typeof j.prefs === 'object' ? j : null;
    }
    async function restore() {
      const remote = await fetchRemote().catch(() => null);
      if (remote) return { from: 'compte', changed: apply(remote.prefs), when: remote.when || '' };
      let loc = null;
      try { loc = JSON.parse(localStorage.getItem(LOCAL) || 'null'); } catch (err) { /* rien */ }
      if (loc && loc.prefs) return { from: 'navigateur', changed: apply(loc.prefs), when: loc.when || '' };
      return null;
    }
    const last = () => { try { const o = JSON.parse(localStorage.getItem(LOCAL) || 'null'); return o && o.when ? o.when : ''; } catch (err) { return ''; } };
    /* au démarrage : profil du compte, relance une seule fois par session si quelque chose a changé */
    if (url && canSave()) {
      fetchRemote().then((remote) => {
        if (!remote || !apply(remote.prefs)) return;
        try { if (sessionStorage.getItem('ts303-profile-reload')) return; sessionStorage.setItem('ts303-profile-reload', '1'); } catch (err) { return; }
        location.reload();
      }).catch(() => { /* hors ligne : réglages du navigateur */ });
    }
    return { save, restore, last, canSave, remote: !!url };
  })();
  const fmtWhen = (iso) => { try { return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (err) { return ''; } };

  async function renderPrefs(message) {
    const md = navigator.mediaDevices;
    let devices = [];
    try { if (md && md.enumerateDevices) devices = await md.enumerateDevices(); } catch (err) { /* liste indisponible */ }
    const outs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default');
    const named = devices.some((d) => d.label);
    const outOptions = '<option value="">Par défaut (celle du système)</option>' + outs.map((d, i) =>
      `<option value="${esc(d.deviceId)}"${d.deviceId === cfg.outId ? ' selected' : ''}>${esc(d.label || `Sortie ${i + 1}`)}</option>`).join('');
    const inOptions = '<option value="">Toutes les entrées MIDI</option>' + portNames.map((n) =>
      `<option value="${esc(n)}"${n === cfg.input ? ' selected' : ''}>${esc(n)}</option>`).join('');
    prefsDialog.innerHTML = `
      <div class="midi-head"><h2 id="prefsTitle">PRÉFÉRENCES</h2><button class="hw-btn hw-btn-dark" data-close>FERMER</button></div>
      <h3>COMPTE</h3>
      ${acct.on ? '<button class="hw-btn hw-btn-dark pref-acct" data-logout>SE DÉCONNECTER</button>'
        : '<button class="hw-btn hw-btn-accent pref-acct" data-login>SE CONNECTER</button>'}
      <h3>PROFIL</h3>
      ${profile.canSave() ? `<div class="pref-prof"><button class="hw-btn hw-btn-accent" data-psave>SAVE</button><button class="hw-btn hw-btn-dark" data-pload>RECHARGER</button></div>
      <p class="midi-note">SAVE garde tes préférences (clavier MIDI et ses boutons appris, sortie audio, volume, langue…) dans ${profile.remote ? 'ton compte : tu les retrouves sur tous tes appareils' : 'ce navigateur'}.${profile.last() ? ' Dernier SAVE : ' + esc(fmtWhen(profile.last())) + '.' : ''}</p>`
        : '<p class="midi-note">Version démo : pas de sauvegarde. Connecte-toi pour garder tes préférences.</p>'}
      <h3>SORTIE AUDIO</h3>
      <select id="prefOut" class="hw-select"${canPickOutput() ? '' : ' disabled'}>${outOptions}</select>
      ${canPickOutput() ? '' : '<p class="midi-note">Ce navigateur ne permet pas de choisir la sortie : le son sort sur la sortie du système. Sur ordinateur, Chrome ou Edge le permettent.</p>'}
      ${canPickOutput() && !named ? `<p class="midi-note">Les noms des cartes son restent cachés tant que le micro n'est pas autorisé : c'est la règle du navigateur. Le synthé n'écoute et n'enregistre rien.</p>
        <button class="hw-btn hw-btn-accent" data-list>AFFICHER LES CARTES SON</button>` : ''}
      <h3>ENTRÉE AUDIO</h3>
      <p class="midi-note">Le TS303 fabrique son propre son : il n'utilise aucune entrée audio.</p>
      <h3>ENTRÉE MIDI</h3>
      ${access ? `<select id="prefIn" class="hw-select">${inOptions}</select>`
        : '<button class="hw-btn hw-btn-accent" data-midi>ACTIVER LE MIDI</button>'}
      <p class="midi-note">${message ? esc(message) : engine.ctx ? `Moteur audio : ${engine.ctx.sampleRate} Hz` : 'Le moteur audio démarre au premier son.'}</p>
      ${Help.block()}`;
  }

  $('prefsBtn').addEventListener('click', async () => {
    engine.ensureAudio();
    await renderPrefs();
    if (typeof prefsDialog.showModal === 'function') prefsDialog.showModal(); else prefsDialog.setAttribute('open', '');
  });
  prefsDialog.addEventListener('click', async (e) => {
    const t = e.target;
    if (t === prefsDialog || t.dataset.close !== undefined) prefsDialog.close();
    else if (t.dataset.midi !== undefined) { prefsDialog.close(); midiBtn.click(); }
    else if (t.dataset.login !== undefined) location.href = acct.login;
    else if (t.dataset.logout !== undefined) logout();
    else if (t.dataset.psave !== undefined) {
      try { await profile.save(); renderPrefs('Préférences sauvegardées.'); }
      catch (err) { renderPrefs('Sauvegarde impossible (connexion ?). Réessaie dans un moment.'); }
    } else if (t.dataset.pload !== undefined) {
      const r = await profile.restore();
      if (!r) renderPrefs('Aucun profil sauvegardé pour l\'instant : règle tout puis appuie sur SAVE.');
      else if (r.changed) location.reload();
      else renderPrefs('Le profil est déjà en place.');
    }
    else if (t.dataset.list !== undefined) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        renderPrefs();
      } catch (err) {
        renderPrefs('Accès refusé : autorise le micro pour ce site dans le navigateur pour voir les cartes son.');
      }
    }
  });
  prefsDialog.addEventListener('change', async (e) => {
    if (e.target.id === 'prefOut') {
      cfg.outId = e.target.value;
      cfg.outLabel = cfg.outId ? e.target.selectedOptions[0].textContent : '';
      saveCfg();
      await engine.ensureAudio();
      const ok = await applyOutput();
      renderPrefs(ok ? 'Sortie audio changée.' : 'Sortie indisponible : sortie du système utilisée.');
    } else if (e.target.id === 'prefIn') {
      cfg.input = e.target.value;
      saveCfg();
      attachInputs();
    }
  });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => { if (prefsDialog.open) renderPrefs(); });
  }

  /** Demande l'accès MIDI (une fois) et branche toutes les entrées. Renvoie true si c'est fait. */
  async function connectMidi() {
    if (access) return true;
    if (!navigator.requestMIDIAccess) {
      midiLabel.textContent = 'MIDI: CHROME';
      midiBtn.title = 'Ce navigateur ne gère pas le MIDI. Sur Mac, ouvre la page dans Chrome, Edge ou Firefox (pas Safari).';
      return false;
    }
    midiLabel.textContent = 'MIDI…';
    try {
      // C'est ici que le navigateur demande l'accès aux appareils MIDI
      access = await navigator.requestMIDIAccess();
    } catch (err) {
      midiLabel.textContent = 'MIDI REFUSÉ';
      midiBtn.title = 'Accès MIDI refusé. Autorise le MIDI pour ce site dans le navigateur, puis reclique.';
      return false;
    }
    access.onstatechange = attachInputs; // branchement ou débranchement à chaud
    attachInputs();
    return true;
  }

  midiBtn.addEventListener('click', async () => {
    engine.ensureAudio(); // le clic débloque le son : les notes MIDI ne sont pas un « geste »
    if (await connectMidi()) openDialog();
  });

  /* Connexion automatique : tout de suite si le MIDI a déjà été autorisé pour ce site ;
     sinon au premier geste (plaque d'intro ou PLAY), où le navigateur pose sa question une seule fois.
     Firefox demande d'installer un module pour le MIDI : là, on attend le bouton MIDI. */
  const quietMidi = /firefox/i.test(navigator.userAgent);
  studioHooks.autoMidi = () => { if (!access && navigator.requestMIDIAccess && !quietMidi && cfg.autoConnect !== false) connectMidi(); };
  if (navigator.permissions && navigator.permissions.query && navigator.requestMIDIAccess) {
    navigator.permissions.query({ name: 'midi' }).then((st) => { if (st.state === 'granted') connectMidi(); }).catch(() => {});
  }
  $('playBtn').addEventListener('click', () => studioHooks.autoMidi());

  // Cartes son : une carte branchée ou débranchée est prise en compte toute seule
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => { if (engine.ctx) applyOutput(); });
  }

  /* -----------------------------------------------------------------------
     WHAT'S NEW : nouveautés de la version et historique complet
     ----------------------------------------------------------------------- */
  const CHANGELOG = [
  [ "2.83", "19 décembre 2026", [
    "ONLY VARIATION : la durée est sur 4 MES par défaut (la 4e mesure fait le break).",
  ], ],
  [ "2.82", "19 décembre 2026", [
    "L'écran LCD et la bande des pas restent collés en haut de l'écran quand on fait défiler : le haut de la machine glisse et disparaît, l'écran reste visible.",
  ], ],
  [ "2.81", "19 décembre 2026", [
    "Rask HDK : les 2 presets par défaut sont inversés. RASK HDK 01 est maintenant le 147 BPM, RASK HDK 02 le 144 BPM. Le synthé s'ouvre sur le 147 BPM.",
  ], ],
  [ "2.80", "19 décembre 2026", [
    "ONLY VARIATION : le bouton de durée passe par 1, 2, 4 et 8 mesures (plus de nombre impair). À 4 et 8 mesures, la dernière mesure est un break joué par une autre variation.",
  ], ],
  [ "2.79", "19 décembre 2026", [
    "Écran LCD à 2 modes, avec le bouton SONG / PATTERN à droite (un clic passe de l'un à l'autre).",
    "SONG : en haut le nom du morceau ; en bas le pattern en cours, avec le pattern d'avant et celui d'après de chaque côté, et des flèches pour changer. La ligne clignote quand un autre pattern va s'enchaîner.",
    "PATTERN : en haut le nom du pattern, en bas le nom du preset. Un clic sur la ligne du haut la renomme (le morceau en SONG, le pattern en PATTERN). SAVE AS PRESET prend le nom du morceau s'il en a un.",
  ], ],
  [ "2.78", "19 décembre 2026", [
    "La catégorie MES 4 s'appelle maintenant Rask HDK. Elle commence par 2 nouveaux presets par défaut (RASK HDK 01 à 144 BPM, puis RASK HDK 02 à 147 BPM), joués tels quels avec leurs mouvements et leur boîte à rythme. Le synthé s'ouvre sur RASK HDK 01.",
    "Dans l'écran du haut, un afficheur MORCEAU montre le nom du preset en cours. Un clic dessus permet de le renommer. La fente passe aussi sur l'écran.",
    "STOP : un 2e appui, une fois arrêté, coupe tout ce qui sonne encore (note tenue, échos du delay, réverb, effets). Le son revient au prochain PLAY.",
    "Version du propriétaire : bouton SAVE AS PRESET dans l'écran du haut. Un clic enregistre la config du moment comme nouveau preset Rask HDK, numéroté tout seul (RASK HDK 03, 04…) ou avec le nom tapé dans l'afficheur MORCEAU, sans limite, et visible par tout le monde.",
  ], ],
  [ "2.77", "19 décembre 2026", [
    "La fente se voit aussi derrière les pistes de la boîte à rythme et les voies du mixer, en encore plus sombre, toujours derrière les pas, boutons et potards.",
  ], ],
  [ "2.76", "19 décembre 2026", [
    "Séquenceur : le curseur TEMPO est retiré (le tempo se règle déjà en haut, dans le transport). Le SWING passe sur la ligne de la légende, avec un vrai fader dans le style de la machine (glissière creusée, remplissage lumineux, bouton alu).",
  ], ],
  [ "2.75", "19 décembre 2026", [
    "La fente qui traverse le logiciel passe maintenant sur la bonne couche : dans chaque case, juste devant la couleur de fond et derrière les boutons, potards et textes. Elle s'arrête au cadre alu qui sépare les cases.",
  ], ],
  [ "2.74", "19 décembre 2026", [
    "PRÉFS : nouvelle partie PROFIL avec un bouton SAVE. Il garde toutes tes préférences (clavier MIDI choisi et ses boutons appris, canaux, entrée MIDI, sortie audio, volume, BOUCLE AUTO, cases WAV, SYNC, langue) dans ton profil. Avec le compte du portail, tu les retrouves sur tous tes appareils, rechargées toutes seules à l'ouverture. RECHARGER remet le dernier profil sauvegardé.",
  ], ],
  [ "2.73", "19 décembre 2026", [
    "La fente de PRESETS traverse maintenant tout le logiciel, de haut en bas : sur chaque élément elle prend sa couleur en plus sombre, sans gêner les clics. Même trajet en une mesure et même largeur vumètre : on voit la mesure partout.",
  ], ],
  [ "2.72", "19 décembre 2026", [
    "Le bouton LOOP VARIATION garde toujours la même taille, qu'il soit sur OFF, LOOP 1 VARIATION ou LOOP VARIATION : il ne rétrécit plus en passant à OFF.",
  ], ],
  [ "2.71", "19 décembre 2026", [
    "Les 4 cases du synthé (VCO, VCF, LFO, effets) : le fond coloré est maintenant accroché aux courbes dessinées. Chaque courbe est remplie de la couleur de sa case, donc quand on tourne un potard et que la courbe bouge, le fond coloré bouge avec elle, sans sortir de la case. Ça marche aussi avec les mouvements enregistrés : pendant la lecture, le fond danse avec eux.",
  ], ],
  [ "2.70", "19 décembre 2026", [
    "Case PRESETS : la fente rouge ne s'ouvre plus sur chaque temps. Sa largeur est maintenant un vumètre : elle s'élargit avec le volume de la musique en cours et redevient un trait fin quand c'est calme, tout en traversant la case en une mesure.",
  ], ],
  [ "2.69", "19 décembre 2026", [
    "Case PRESETS : le spot devient une fente verticale de lumière rouge. Elle traverse la case de gauche à droite en une mesure et fait un cycle sur chaque temps : trait fin, large fente, trait fin, 4 fois par mesure, calé sur le tempo.",
  ], ],
  [ "2.68", "19 décembre 2026", [
    "PRESETS : le faisceau part d'un point à gauche, s'ouvre en grand spot au centre, puis se referme en point à droite, en une mesure.",
  ], ],
  [ "2.67", "19 décembre 2026", [
    "PRESETS : le faisceau rouge part large dans le sombre à gauche, se resserre en allant vers la droite et devient un point quand il touche le bord droit, en une mesure.",
  ], ],
  [ "2.66", "19 décembre 2026", [
    "PRESETS : la vague rouge part du sombre et finit dans le sombre, sans à-coup quand elle repart.",
  ], ],
  [ "2.65", "19 décembre 2026", [
    "PATTERNS : le bouton Couper devient SAVE. Un appui le fait clignoter, puis l'appui sur une case l'enregistre avec tous les réglages du moment.",
  ], ],
  [ "2.64", "19 décembre 2026", [
    "Le bouton GENERATE NEW VARIATION SET passe tout à droite de la ligne VARIATIONS, après CLEAR.",
  ], ],
  [ "2.63", "19 décembre 2026", [
    "PRESETS : plus de flash. Une vague rouge vif traverse la case de gauche à droite en une mesure, calée sur le tempo (elle repart sur chaque 1 pendant la lecture).",
  ], ],
  [ "2.62", "19 décembre 2026", [
    "La ligne VARIATIONS (1 à 8, LOOP VARIATION, ONLY VARIATION, durée, ARP, CLEAR) se place entre les presets et les 4 modules du synthé.",
  ], ],
  [ "2.61", "19 décembre 2026", [
    "Nouveau cadre PATTERNS au-dessus de MESURES : 8 cases qui gardent chacune tous les réglages (pas, son, effets, tempo, mesures, mouvements, boîte à rythme). Un appui change de pattern ; en lecture, il part au 1er temps de la mesure suivante. Une case vide reçoit une copie du pattern en cours.",
    "Trois petits boutons : ✂ couper, ⧉ copier, ⎘ coller, pour déplacer ou dupliquer un pattern d'une case à l'autre.",
  ], ],
  [ "2.60", "19 décembre 2026", [
    "BOUCLE AUTO, WAV, MIDI, les cases de l'export WAV, ENREGISTRER, CHARGER et PARTAGER tiennent sur une seule ligne (deux sur téléphone) : plus de place.",
  ], ],
  [ "2.59", "19 décembre 2026", [
    "Le fond rouge vif de la case PRESETS est calé sur le tempo : il s'allume sur le 1 de chaque mesure et s'éteint en fondu sur les 4 temps. À l'arrêt, il reprend son lent fondu.",
  ], ],
  [ "2.58", "19 décembre 2026", [
    "Nouveau bouton ONLY VARIATION : quand il est allumé, la TS303 ne joue plus que des variations, enchaînées au hasard, toujours au 1er temps.",
    "Le bouton d'à côté règle la durée de chaque variation : chaque appui ajoute une mesure (1, 2, 3, 4, puis 1). À 4 mesures, la 4e mesure est un break joué par une autre variation.",
  ], ],
  [ "2.57", "19 décembre 2026", [
    "Les 4 modules du synthé (VCO, VCF et enveloppe, LFO, Drive / Delay / Reverb / Multi FX / Master) passent au-dessus du séquenceur.",
    "Le cadre PRESETS clignote en fondu d'un rouge beaucoup plus vif et flashy.",
  ], ],
  [ "2.56", "19 décembre 2026", [
    "Nouvelle adresse de contact : contact@ucinegrip.com (bouton d'aide et liste des bêta-testeurs). L'objet du mail contient le nom de l'appli, SHNOPIA TS303.",
  ], ],
  [ "2.55", "19 décembre 2026", [
    "Presets d'usine : la RESONANCE ne dépasse pas 50 % de la course sur 80 % des presets (80 % au grand maximum sur les autres). Chaque preset garde toujours le même plafond.",
    "RANDOM efface les anciens mouvements de la section avant d'écrire les nouveaux (ou ceux des potards sélectionnés).",
    "Un appui sur n'importe quel potard le sélectionne (contour jaune) pour REC, DEL et RANDOM de sa section, même s'il n'a encore aucun mouvement.",
    "RANDOM garde une taille fixe : le nom du mouvement ne fait plus grandir le bouton ni la fenêtre du module.",
    "Le bouton LOOP VARIATION passe par 3 positions à chaque appui : OFF (pas de break automatique), LOOP 1 VARIATION et LOOP VARIATION (les 8 variations s'enchaînent, comme avant).",
    "LOOP 1 VARIATION : chaque break rejoue la variation en cours, verrouillée. Un clic sur une autre variation la remplace : elle part après le prochain break, puis c'est elle qui reste.",
  ], ],
  [ "2.54", "19 décembre 2026", [
    "Presets d'usine : la RESONANCE est baissée d'un quart et ne dépasse jamais 80 % de la course du potard, mouvements compris.",
    "Presets animés : 2 potards en mouvement au plus (le CUTOFF et celui qui bouge le plus), avec des mouvements fluides, sans saut brusque.",
    "VARIATIONS : « Simple clic for next transition » et « Double clic for lock variation » écrits à côté des 8 boutons.",
    "PRESETS : SAVE passe avant SYNC, et ce que fait SYNC est écrit à côté (actif : le preset part après le prochain break ; désactivé : il démarre tout de suite).",
  ], ],
  [ "2.53", "18 décembre 2026", [
    "RANDOM (sans potard sélectionné) ne bouge plus toute la section : 1 ou 2 potards, rarement 3, parmi les 4 premiers, avec un mouvement fluide (montée, descente, vague, build-up). Le 2e potard bouge moins fort et en décalé, pour que tout ne change pas en même temps.",
    "Avec des potards sélectionnés, RANDOM agit sur eux, avec tous les mouvements comme avant.",
  ], ],
  [ "2.52", "18 décembre 2026", [
    "VARIATIONS : le cadre en pointillés de la prochaine variation clignote et tourne dans le sens des aiguilles d'une montre.",
  ], ],
  [ "2.51", "18 décembre 2026", [
    "Nouveau bouton GENERATE NEW VARIATION SET à côté de GENERATE ACID LEAD THEME : il fabrique une nouvelle série de 8 variations (sauts d'octave, rythme décalé, double vitesse, roulements, slides, question / réponse…), tirées au hasard à partir de la mélodie du moment. Survoler un bouton de variation dit ce qu'il fait.",
  ], ],
  [ "2.50", "18 décembre 2026", [
    "SYNC + LOOP VARIATION : un nouveau preset attend la fin du break (la 4e mesure) et démarre au 1er temps de la mesure suivante. LOOP VARIATION éteint : il part toujours au 1 de la mesure suivante.",
  ], ],
  [ "2.49", "18 décembre 2026", [
    "VARIATIONS : quand une variation joue (en rouge), un appui sur une autre arrête la première (même en boucle) et enchaîne la nouvelle au 1er temps de la mesure suivante. Double appui sur la nouvelle = elle tourne en boucle.",
  ], ],
  [ "2.48", "18 décembre 2026", [
    "VARIATIONS : allumage franc. La variation qui joue est rouge vif, plus grosse, et frappe à chaque temps ; toute la barre VARIATIONS s'embrase en rouge et lance un éclair blanc au départ de chaque variation.",
  ], ],
    [
      "2.47",
      "18 décembre 2026",
      [
        "VARIATIONS : la variation qui joue s'allume en grand (rouge vif, lueur, bouton grossi). Avec LOOP VARIATION, la suivante est entourée en pointillés.",
        "SYNC allumé par défaut chez tout le monde (même si tu l'avais éteint avant). Un preset choisi pendant la lecture part toujours sur le 1er temps de la mesure suivante, depuis son début : sa boucle, ses mouvements, les variations et les breaks de la boîte à rythme repartent de zéro, sans arrêter le son.",
        "Une LED de tempo dans la barre VARIATIONS : verte sur chaque temps, rouge sur le 1, en même temps que le cadre MESURE.",
      ],
    ],
    [
      "2.46",
      "18 décembre 2026",
      [
        "Les presets utilisent maintenant les 4 effets : DISTORSION, DELAY, REVERB et MULTI FX, dosés selon le style (grande reverb et chorus en trance, flanger et phaser en psy et acid, spring et gros delay en dub, reverb courte et jet flanger en hard…). Pas tous les effets partout : chaque preset a sa variante, avec 1, 2 ou 3 effets allumés (les 4 ensemble restent rares). Un effet éteint garde son dosage, prêt à être rallumé. Chaque preset garde toujours la même variante.",
        "LOOP VARIATION est allumé par défaut : la mesure 4 joue la variation suivante. Un appui l'éteint.",
        "PAT 1 reste le réglage par défaut : effets à 10 %, REVERB et MULTI FX éteints. Tes PAT enregistrés et tes liens gardent leurs réglages.",
      ],
    ],
    [
      "2.45",
      "18 décembre 2026",
      [
        "Effets : nouvelle REVERB (ROOM, PLATE, HALL, SPACE, SPRING) et nouveau MULTI FX (CHORUS, FLANGER, JET FLANGER, PHASER, ENSEMBLE, VIBRATO), chacun avec son bouton REV / MFX et son potard. Les deux sont éteints et à 0 par défaut.",
        "Par défaut, le delay (DLY MIX) et la distorsion (DRV MIX) sont à 10 % : à l'ouverture et au chargement des presets d'usine. On peut toujours les remonter à la main ; tes PAT enregistrés gardent leurs réglages.",
        "La bande des mesures reste collée en haut de l'écran quand on fait défiler la page : on voit toujours où on en est.",
        "Nouveau bouton LOOP VARIATION à côté des VARIATIONS (éteint par défaut) : il enchaîne les 8 variations, chacune en break sur la 4e mesure (3 mesures de mélodie, puis la variation suivante). Un double appui sur une variation (boucle) reste prioritaire.",
        "MIXER et BOÎTE À RYTHME : les curseurs deviennent des potards au même dessin que ceux du synthé (glisser vers le haut ou le bas, molette, double appui pour remettre l'égaliseur à 0).",
        "Couleurs flashy : chaque élément a son fond et sa couleur (transport vert, séquenceur jaune, VCO cyan, VCF rose, LFO violet, effets orange, mixer bleu, boîte à rythme jaune), chaque voie du mixer et chaque piste de la boîte à rythme aussi.",
        "En haut, sur la plaque : un badge « 1000 PRESETS » qui mène droit aux presets.",
        "Nouveau bouton BOUCLE AUTO dans le TRANSPORT (allumé par défaut, un appui l'éteint) : dès qu'un mouvement est enregistré, REC passe tout seul en OVERDUB quand la séquence a fait un tour complet.",
        "Avec BOUCLE AUTO, si la fin d'un mouvement enregistré n'est pas au niveau du début, la fin de la courbe est corrigée en douceur pour faire une boucle parfaite sur le nombre de mesures : ça tourne sans coupure.",
        "BOUCLE AUTO éteint : comme avant, les mouvements sont gardés tels quels (pas de raccord).",
      ],
    ],
    [
      "2.44",
      "18 décembre 2026",
      [
        "Boîte à rythme : CRASH, RIDE et PERCU sont muets par défaut. Un appui sur MUET les allume.",
      ],
    ],
    [
      "2.43",
      "18 décembre 2026",
      [
        "Préférences : « Se connecter » en premier, qui devient « Se déconnecter » quand tu es connecté.",
        "Boîte à rythme : 3 nouvelles pistes, CRASH, RIDE et PERCU (conga ; COULEUR ajoute une cloche), avec des rythmes dans les 10 banques. Le crash tombe aussi tout seul sur le 1 après un break. Les anciens liens et fichiers sonnent comme avant.",
        "La case jouée du séquenceur clignote en même temps et pareil que le cadre MESURE : vert sur chaque temps, rouge sur le 1.",
        "Téléphone (Samsung S25 et petits écrans) : plus rien ne déborde du cadre. Les 8 boutons VARIATIONS se partagent la largeur, TEMPS 4 ne touche plus la diode, COMPRESSION tient dans la tranche MASTER, la banque de rythmes affiche son numéro.",
      ],
    ],
    [
      "2.42",
      "18 décembre 2026",
      [
        "SYNC est allumé par défaut : un preset choisi pendant la lecture change au premier temps de la mesure suivante. Un appui sur SYNC l'éteint (réglage gardé).",
      ],
    ],
    [
      "2.41",
      "18 décembre 2026",
      [
        "EXPORT WAV : deux cases à cocher, SYNTHÉ et BOÎTE À RYTHME. On peut exporter le synthé seul, la boîte à rythme seule, ou les deux. Les deux fichiers posés ensemble redonnent le mix.",
      ],
    ],
    [
      "2.40",
      "18 décembre 2026",
      [
        "Nouveau bouton SYNC dans PRESETS : allumé, un preset choisi pendant la lecture attend le premier temps de la mesure suivante, puis change pile sur le « 1 », sans couper la lecture. En attente, le sélecteur clignote.",
        "SYNC éteint ou lecture arrêtée : le preset change tout de suite, comme avant. Le réglage est mémorisé.",
      ],
    ],
    [
      "2.39",
      "18 décembre 2026",
      [
        "1000 presets au lieu de 300 : 700 nouveaux presets animés répartis dans les styles TRANCE, PSY, TECHNO, ACID, DUB, HARD et MINIMAL.",
        "Les 300 premiers gardent leur numéro, leur nom et leur son.",
      ],
    ],
    [
      "2.38",
      "18 décembre 2026",
      [
        "PHUTURE 303 devient le PAT 1, chargé à l'ouverture ; SHNOPIA ACID passe en PAT 2.",
      ],
    ],
    [
      "2.37",
      "18 décembre 2026",
      [
        "8 VARIATIONS au lieu de 4 : question / réponse, dépouillée, roulement et acid nerveux s'ajoutent. Même règle : un appui = à la mesure 4, double appui = en boucle.",
      ],
    ],
    [
      "2.36",
      "18 décembre 2026",
      [
        "Sur téléphone, toucher un endroit d'un curseur agrandi le cale tout de suite sur ce point ; en gardant le doigt et en glissant, il repart de là. Le son suit.",
      ],
    ],
    [
      "2.35",
      "18 décembre 2026",
      [
        "Nouveau bouton RANDOM à côté de REC et DEL dans chaque section : il écrit d'un coup un mouvement classique de la techno et de l'acid (montée, descente, vague, build-up, rampe par mesure, pompe, contretemps, paliers, 3-3-2).",
        "RANDOM agit sur les potards sélectionnés, sinon sur toute la section. Chaque appui donne un autre mouvement, dont le nom s'affiche sur le bouton. DEL l'efface.",
      ],
    ],
    [
      "2.34",
      "18 décembre 2026",
      [
        "PRESETS : le fond passe lentement au rouge sombre et les flèches ◀ ▶ clignotent doucement, pour donner envie d'aller y toucher.",
      ],
    ],
    [
      "2.33",
      "18 décembre 2026",
      [
        "VARIATIONS : un appui arme la variation, elle joue à la mesure 4 puis la mélodie revient (toutes les 4 mesures). Un double appui la fait tourner en boucle jusqu'au prochain double appui.",
        "Une variation part toujours sur le premier temps d'une mesure, jamais entre deux temps. La mélodie écrite dans la grille ne change plus.",
      ],
    ],
    [
      "2.32",
      "18 décembre 2026",
      [
        "Le nom s'écrit maintenant « Ta Shnop 303 », avec « a » et « hnop » en tout petit : de loin on lit toujours T S 303.",
      ],
    ],
    [
      "2.31",
      "18 décembre 2026",
      [
        "La plaque en métal devient l'en-tête : le nom, les boutons et le VOLUME sont dessus. Sous-titre complété : Acid Bass Line and Beat Generator.",
        "Le format se choisit tout seul : téléphone, tablette ou ordinateur. Le bouton MODE permet de forcer un format ou de revenir à AUTO.",
        "TRANSPORT placé au-dessus des presets, avec un grand affichage du TEMPO, les boutons − et +, et LOCK TEMPO : le tempo ne change plus quand on change de preset.",
        "DEL devient DEL AUTOMATION ; REC, OVERDUB et DEL AUTOMATION ont la même taille.",
        "Le premier temps de chaque mesure est en ambre sur la bande de mesures.",
        "4 boutons VARIATIONS dans le séquenceur : sauts d'octave, mélodie à l'envers, notes voisines, rythme syncopé. Un second appui revient à l'original.",
        "REC et DEL sont toujours affichés dans chaque section, en couleurs vives, et agissent sur tous les potards de la section (ou sur ceux sélectionnés).",
        "Chaque section a un fond dessiné qui suit les potards : onde du VCO, courbe du filtre et enveloppe, onde du LFO, saturation et échos.",
        "Égaliseur de la boîte à rythme : le réglage d'usine (AIGU +6, MÉDIUM +6, BAS +3) est maintenant la position centrale.",
        "Démo : 10 minutes, sans sauvegarde, export ni import, avec une invitation à devenir bêta-testeur. Un lien de partage s'ouvre et se joue dans la démo."
      ]
    ],
    [
      "2.30",
      "18 décembre 2026",
      [
        "Nouvel équilibre par défaut entre le synthé et la boîte à rythme : curseur au centre, le synthé est maintenant un peu en retrait (6 dB sous la boîte à rythme), comme avec l'ancien curseur poussé aux trois quarts vers la boîte à rythme."
      ]
    ],
    [
      "2.29",
      "18 décembre 2026",
      [
        "Nouvelle plaque gravée TS303 sur la façade et à l'accueil.",
        "Version démo pour les visiteurs sans compte : 15 minutes, puis il faut rafraîchir la page et tout est perdu. Pas de sauvegarde (SAVE, fichier, lien de partage, exports WAV et MIDI), pas de clavier ni de contrôleur MIDI.",
        "Avec un compte : tout est ouvert, sans limite de temps."
      ]
    ],
    [
      "2.28",
      "18 décembre 2026",
      [
        "DEL et REC dans chaque section : dès qu'un potard de la section a des mouvements enregistrés (cerclé de rouge), les deux boutons apparaissent dans son titre.",
        "Un appui sur un potard cerclé de rouge le sélectionne (cercle jaune), un autre appui le désélectionne. On peut en choisir un seul ou plusieurs. DEL efface et REC réenregistre seulement ceux-là ; sans sélection, ils agissent sur tous les potards enregistrés de la section.",
        "Pendant un REC de section, les autres potards continuent de jouer leurs mouvements sans être touchés."
      ]
    ],
    [
      "2.27",
      "18 décembre 2026",
      [
        "Un bouton VOLUME sur la plaque en métal : il règle toute la sortie (synthé, boîte à rythme et clic). Il ne bouge pas quand on change de preset, ne change pas l'export WAV, et garde son réglage d'une fois sur l'autre. Double clic : retour à 100 %.",
        "Presets plus clairs : d'abord la CATÉGORIE (1), puis le PRESET (2), avec sa place dans la catégorie, par exemple « 3 / 20 dans ANIMÉS »."
      ]
    ],
    [
      "2.26",
      "18 décembre 2026",
      [
        "Corrigé : choisir un preset animé ne coupe plus la boîte à rythme ni le compresseur.",
        "Tous les presets d'usine s'ouvrent avec DRV MIX et DLY MIX à 25 % au maximum. On peut les remonter à la main ensuite ; un preset enregistré avec SAVE garde ses propres valeurs."
      ]
    ],
    [
      "2.25",
      "17 décembre 2026",
      [
        "Un vrai mixer entre le synthé et la boîte à rythme : une voie par source avec égaliseur 3 bandes, MUTE, SOLO, fader vertical et vumètre ; une voie MASTER avec le compresseur, sa réduction en dB et le vumètre de sortie ; le crossfader en bas.",
        "Quand les deux voies jouent ensemble, chacune baisse un peu toute seule pour que la somme ne sature pas. Une voie seule garde tout son niveau.",
        "Réglages de départ repris d'un mix validé : crossfader au centre, égaliseur de la boîte à rythme à +3 / +6 / +6, compresseur coupé.",
        "Le bouton BREAK alterne à chaque appui : toutes les 4, 8 ou 16 mesures, ou coupé.",
        "Après chaque break, la rythmique change : le charley, puis le snare, puis les deux, puis retour au rythme de base.",
        "Boîte à rythme : 10 banques de 4 rythmes (A, B, C, D), soit 40 rythmes — techno, trance, acid, hard, minimal, electro, breakbeat, house, psy, dub."
      ]
    ],
    [
      "2.24",
      "17 décembre 2026",
      [
        "Mix synthé / boîte à rythme retravaillé : la boîte à rythme sort nettement plus fort, et au centre du curseur les deux sources pèsent autant, sans que la somme sature.",
        "Kick, snare et charleys refaits : kick avec plus de corps et d'attaque, snare plus présent, compression du bus plus légère.",
        "Sous le curseur de mix, un égaliseur 3 bandes (bas, médium, aigu, de -12 à +12) pour le synthé et un autre pour la boîte à rythme. Double appui sur un curseur : retour à 0.",
        "Le compresseur passe sous les égaliseurs ; il est allumé au départ, réglé léger (12).",
        "Réglages de départ de la boîte à rythme : rythme ACID, reverb 33, taille 18, TRASH 18 en FUZZ."
      ]
    ],
    [
      "2.23",
      "17 décembre 2026",
      [
        "Le premier temps de la mesure se repère d'un coup d'œil : il est en ambre dans le séquenceur, la ligne de mélodie et la boîte à rythme, les autres temps restent en vert-jaune."
      ]
    ],
    [
      "2.22",
      "17 décembre 2026",
      [
        "Un compresseur sur le mix synthé + boîte à rythme, sous le curseur de mix : bouton COMP pour l'allumer ou le couper, curseur COMPRESSION pour doser. Coupé au départ.",
        "Au départ, le curseur de mix est complètement sur le synthé : on entend le synthé seul, et on pousse le curseur vers la droite pour faire entrer la boîte à rythme."
      ]
    ],
    [
      "2.21",
      "17 décembre 2026",
      [
        "Nouveau module 06 : la boîte à rythme. Quatre pistes synthétisées — kick, snare, charley, charley long — calées sur le tempo, le swing et le nombre de mesures.",
        "Un break automatique toutes les 4 mesures (roulement de snare, vide, roulement de kick), avec son bouton BREAK.",
        "Sept rythmes de départ (techno, trance, acid, hard, minimal, electro, breakbeat) et une grille à modifier : un appui allume le pas, un deuxième l'accentue.",
        "Par piste : tonalité, decay, couleur, volume et MUET. Pour toute la boîte : reverb, taille de la reverb et TRASH en DRIVE ou en FUZZ.",
        "Entre le synthé et la boîte à rythme, un curseur horizontal qui mixe les deux.",
        "La boîte à rythme part dans l'export WAV, le lien de partage et le fichier enregistré."
      ]
    ],
    [
      "2.20",
      "17 décembre 2026",
      [
        "Le cadre MESURE de l'écran bat la mesure : éclair vert à chaque temps, rouge sur le premier temps.",
        "MIDI branché tout seul : dès que le navigateur l'a autorisé une fois, claviers et contrôleurs sont détectés à l'ouverture et au branchement, sans passer par le bouton MIDI.",
        "Le modèle est reconnu et ses boutons sont reliés automatiquement. Nouveaux modèles : Akai MPK mini mk3, Novation Launchkey, Novation Launch Control XL.",
        "Tout autre contrôleur : numéros standard du MIDI (cutoff, résonance, volume, portamento), puis mappage automatique — un bouton inconnu que l'on tourne prend le premier réglage libre.",
        "Les messages Start et Stop d'un séquenceur ou d'un DAW pilotent PLAY et STOP.",
        "Une carte son branchée ou débranchée est prise en compte toute seule."
      ]
    ],
    [
      "2.19",
      "17 décembre 2026",
      [
        "Séquenceur plus clair pour débuter : une légende, un aperçu de la mélodie sur les 16 pas, des pas numérotés et regroupés par temps.",
        "Les boutons disent ce qu'ils font (♪ JOUE ou MUET, ACCENT, SLIDE ↗), l'octave se choisit entre GRAVE, MOYEN et AIGU, et un pas muet est grisé.",
        "Clavier plus grand, touches noires nommées, et consigne en deux étapes : touche un pas, puis une note."
      ]
    ],
    [
      "2.18",
      "17 décembre 2026",
      [
        "Presets bien visibles : un panneau à part, avec un grand sélecteur, des flèches précédent et suivant, le numéro sur 300 et un bouton par style."
      ]
    ],
    [
      "2.17",
      "17 décembre 2026",
      [
        "300 presets au total : 276 nouveaux presets animés, rangés par style dans le menu (TRANCE, PSY, TECHNO, ACID, DUB, HARD, MINIMAL).",
        "Ils reprennent des schémas courants de la trance et de la techno : basse à contretemps, basse roulante, galop, arpèges, 3-3-2, lignes hypnotiques, longues ouvertures de filtre sur 8 à 32 mesures."
      ]
    ],
    [
      "2.16",
      "17 décembre 2026",
      [
        "« Partager cette loop (lien) » : le lien est beaucoup plus court. Les anciens liens fonctionnent toujours."
      ]
    ],
    [
      "2.15",
      "17 décembre 2026",
      [
        "Bande de LED sur toute la largeur : elle avance avec la lecture et montre où l'on en est dans la boucle, selon le nombre de mesures. Un trait fin en dessous donne la position au pas près."
      ]
    ],
    [
      "2.14",
      "17 décembre 2026",
      [
        "Boutons ENREGISTRER et CHARGER : tout le preset du moment (pas, son, tempo, mesures, types d'effets et mouvements de potards) part dans un fichier, et se recharge depuis ce fichier."
      ]
    ],
    [
      "2.13",
      "17 décembre 2026",
      [
        "10 types de distorsion : SOFT, TUBE, DIODE, CUBIC, HARD CLIP, FUZZ, SQUARE, FOLD, SINE FOLD, CRUSH.",
        "10 types de delay : TAPE, DIGITAL, DARK, BRIGHT, DUB, WOW, LO-FI, TRIPLET, SLAPBACK, DOUBLER.",
        "20 presets animés (PAT 5 à 24), avec des mouvements de cutoff, de résonance et d'enveloppe déjà enregistrés. Ils s'ajoutent aux 4 presets existants, inchangés."
      ]
    ],
    [
      "2.12",
      "17 décembre 2026",
      [
        "Bouton « Partager cette loop » : il crée un lien qui rouvre le synthé avec les mêmes pas, les mêmes réglages, le même tempo et les mêmes mouvements de potards.",
        "Ouvert par un tel lien, le synthé lance la loop dès qu'on touche la plaque d'intro."
      ]
    ],
    [
      "2.11",
      "17 décembre 2026",
      [
        "Sur téléphone, toucher un potard ouvre un panneau de grands curseurs : un par potard de la même rangée, tous réglables au doigt.",
        "Le panneau reste affiché 2 secondes après le dernier geste, puis se replie.",
        "En haut du panneau, un bandeau : REC et OVERDUB, la mesure en cours sur le total, le métronome CLICK, et un DEL qui n'efface que les curseurs sélectionnés."
      ]
    ],
    [
      "2.10",
      "17 décembre 2026",
      [
        "Page d'intro : la plaque gravée, avec « Welcome to Shnopia TS 303 ». Un appui ouvre le synthé en plein écran.",
        "Dans le synthé, chaque appui sur la plaque entre ou sort du plein écran.",
        "Le bouton ACID GEN devient « Generate Acid lead theme », en grand et bien visible."
      ]
    ],
    [
      "2.9",
      "17 décembre 2026",
      [
        "Menu PRÉFS : bouton Notice, avec le mode d'emploi en 5 langues (français, anglais, espagnol, italien, allemand) et une dédicace à Yenkov.",
        "Bouton « Yenkov would love to add », dans la langue choisie : un message à écrire, envoyé par e-mail avec le bouton Demander."
      ]
    ],
    [
      "2.8",
      "17 décembre 2026",
      [
        "Bouton ARP : le séquenceur devient un arpégiateur. Il garde son rythme (gate, accent, slide) et joue les notes tenues au clavier MIDI, ou allumées sur le clavier de l'écran.",
        "Les exports WAV et MIDI suivent l'arpège quand des touches sont allumées.",
        "Chaque fichier exporté porte un numéro qui augmente (001, 002...)."
      ]
    ],
    [
      "2.7",
      "17 décembre 2026",
      [
        "Boucle jusqu'à 128 mesures (1, 2, 4, 8, 16, 32, 64, 128).",
        "Métronome : bouton CLICK, un clic par temps, plus aigu au début de chaque mesure. Il n'est pas dans l'export.",
        "Enregistrement des potards comme sur une MPC : REC efface ce qui était enregistré au passage et le remplace, puis passe en OVERDUB après un tour de boucle ; OVERDUB ajoute par-dessus."
      ]
    ],
    [
      "2.6",
      "17 décembre 2026",
      [
        "Bouton « What's new » : cette page, avec l'historique de toutes les versions."
      ]
    ],
    [
      "2.5",
      "17 décembre 2026",
      [
        "Sur téléphone, un potard touché se déplie en grand curseur vertical sur toute la hauteur de l'écran, puis se replie quand on lâche.",
        "Écran plus lisible : pas, note et mesure en grand, tempo en petit.",
        "LED de réception MIDI sur l'écran, avec le canal du dernier message.",
        "Signature « Rossignol Grip Vibe Coding » en bas de page."
      ]
    ],
    [
      "2.4",
      "17 décembre 2026",
      [
        "Chaque bouton du clavier MIDI garde son canal : deux boutons au même numéro de CC sur deux canaux commandent deux potards différents.",
        "L'export MIDI contient les boutons du clavier réglé : position de départ et mouvements enregistrés, chacun sur son canal.",
        "Dédicace de la plaque plus petite, toujours au centre."
      ]
    ],
    [
      "2.3",
      "17 décembre 2026",
      [
        "Menu PRÉFS : choix de la sortie audio (carte son, casque, enceintes) et de l'entrée MIDI."
      ]
    ],
    [
      "2.2",
      "17 décembre 2026",
      [
        "Panneau TRANSPORT à part, avec de gros boutons lumineux : PLAY, STOP, LOOP, REC, MESURES, DEL, EXPORT.",
        "PLAY repart toujours du début ; LOOP éteint, la lecture s'arrête à la fin des mesures."
      ]
    ],
    [
      "2.1",
      "17 décembre 2026",
      [
        "Bouton CLAVIER : un bandeau dessine le clavier choisi, avec ce que commande chaque potard, fader et pad. Un bouton que l'on bouge s'y allume."
      ]
    ],
    [
      "2.0",
      "17 décembre 2026",
      [
        "Boucle de 1, 2, 4 ou 8 mesures.",
        "REC et DEL : enregistrement des mouvements de potards, rejoués en boucle.",
        "Export WAV de la boucle (elle tourne sans trou) et export MIDI des notes.",
        "Clavier MIDI : le navigateur demande l'accès, le clavier joue la basse (notes liées = slide, frappe forte = accent, pitch bend).",
        "Claviers Arturia reconnus (MiniLab 3, MiniLab mkII, KeyLab Essential, KeyLab), panneau des correspondances et bouton APPRENDRE."
      ]
    ],
    [
      "1.4",
      "16 décembre 2026",
      [
        "Style Yenkov : plaque gravée avec les serres de Pantin et Marseille, panneaux sombres, jaune acide et rouge couchant."
      ]
    ],
    [
      "1.3",
      "16 décembre 2026",
      [
        "Contrôle complet du moteur : plus de saturation en sortie, OUTPUT devient un vrai volume, attaques sans clic.",
        "Le sub ne se dérègle plus quand on tourne un potard en lecture ; le filtre ne remonte plus à son pic entre deux notes.",
        "Le tempo tient quand l'onglet passe en arrière-plan.",
        "Menus de note et d'octave lisibles partout ; potards réglables au clavier."
      ]
    ],
    [
      "1.2",
      "16 décembre 2026",
      [
        "Quatre presets par défaut, créés par Pascal.",
        "STOP coupe toujours le son, même pendant un slide."
      ]
    ],
    [
      "1.1",
      "16 décembre 2026",
      [
        "Bouton SAVE : quatre presets mémorisés avec les pas, le son, le tempo et le swing."
      ]
    ],
    [
      "1.0",
      "16 décembre 2026",
      [
        "Première mise en ligne : séquenceur 16 pas, filtre résonant, LFO, overdrive, delay, oscilloscope.",
        "Format téléphone et rack large ; en rack large, les 16 pas tiennent sur une ligne."
      ]
    ]
  ];
  const VERSION = CHANGELOG[0][0];
  window.TS303_VERSION = VERSION;
  const newsBtn = $('newsBtn');
  newsBtn.textContent = `What's new in v${VERSION}`;
  const newsDialog = document.createElement('dialog');
  newsDialog.id = 'newsDialog';
  newsDialog.setAttribute('aria-labelledby', 'newsTitle');
  document.body.appendChild(newsDialog);
  newsBtn.addEventListener('click', () => {
    newsDialog.innerHTML = `
      <div class="midi-head"><h2 id="newsTitle">What's new in v${VERSION}</h2><button class="hw-btn hw-btn-dark" data-close>FERMER</button></div>
      <div class="news-body">${CHANGELOG.map(([ver, date, items], i) => `
        <section class="news-ver${i === 0 ? ' now' : ''}">
          <h3>v${ver}<span>${date}${i === 0 ? ' · version actuelle' : ''}</span></h3>
          <ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </section>`).join('')}</div>`;
    if (typeof newsDialog.showModal === 'function') newsDialog.showModal(); else newsDialog.setAttribute('open', '');
    newsDialog.scrollTop = 0;
  });
  newsDialog.addEventListener('click', (e) => {
    if (e.target === newsDialog || e.target.dataset.close !== undefined) newsDialog.close();
  });

  /* -----------------------------------------------------------------------
     PARTAGER CETTE LOOP : un lien qui rouvre le synthé avec exactement les mêmes pas,
     les mêmes réglages et les mêmes mouvements de potards. Tout est dans le lien lui-même.
     ----------------------------------------------------------------------- */
  const shareBtn = $('shareBtn');
  const BAR_CHOICES = [1, 2, 4, 8, 16, 32, 64, 128];
  const b64 = {
    enc: (str) => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    dec: (str) => decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/'))))
  };
  function loopState() {
    const a = {};
    for (const param in lanes) {
      const pts = [];
      lanes[param].forEach((v, pos) => { if (v !== undefined) pts.push([pos, v]); });
      if (pts.length) a[param] = pts;
    }
    return {
      v: 1,
      b: engine.bpm,
      s: engine.swing,
      m: bars,
      p: pattern.map((st) => [st.note, st.octave, (st.gate ? 1 : 0) | (st.accent ? 2 : 0) | (st.slide ? 4 : 0)]),
      k: engine.params,
      a,
      d: window.Drums ? Drums.get() : undefined
    };
  }
  /* Lien court : on ne garde que ce qui diffère des réglages de départ, les pas sont tassés
     sur 2 caractères chacun, les mouvements en écarts, puis le tout est compressé. */
  const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const BASE_PARAMS = new TS303Engine().params;
  const sig = (v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(6)) : v);
  function packState(st) {
    const steps = st.p.map((x) => { const v = (x[0] & 15) | (((x[1] + 2) & 7) << 4) | ((x[2] & 7) << 7); return A64[v >> 6] + A64[v & 63]; }).join('');
    const k = {};
    for (const key in st.k) if (st.k[key] !== BASE_PARAMS[key]) k[key] = sig(st.k[key]);
    const a = {};
    for (const param in st.a) {
      const flat = [];
      let last = 0;
      st.a[param].forEach((pt) => { flat.push(pt[0] - last, sig(pt[1])); last = pt[0]; });
      a[param] = flat;
    }
    return [2, st.b, st.s, st.m, steps, k, a, st.d];
  }
  function unpackState(arr) {
    if (!Array.isArray(arr) || arr[0] !== 2 || typeof arr[4] !== 'string' || arr[4].length !== 32) return null;
    const p = [];
    for (let i = 0; i < 16; i++) {
      const v = (A64.indexOf(arr[4][i * 2]) << 6) | A64.indexOf(arr[4][i * 2 + 1]);
      p.push([v & 15, ((v >> 4) & 7) - 2, (v >> 7) & 7]);
    }
    const a = {};
    const packed = arr[6] && typeof arr[6] === 'object' ? arr[6] : {};
    for (const param in packed) {
      if (!Array.isArray(packed[param])) continue;
      const pts = [];
      let pos = 0;
      for (let i = 0; i + 1 < packed[param].length; i += 2) { pos += packed[param][i]; pts.push([pos, packed[param][i + 1]]); }
      a[param] = pts;
    }
    return { v: 1, b: arr[1], s: arr[2], m: arr[3], p, k: Object.assign({}, BASE_PARAMS, arr[5] && typeof arr[5] === 'object' ? arr[5] : {}), a, d: arr[7] };
  }
  const bytesTo64 = (bytes) => { let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const bytesFrom64 = (str) => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pipe(bytes, stream) {
    const w = stream.writable.getWriter();
    w.write(bytes);
    w.close();
    return new Uint8Array(await new Response(stream.readable).arrayBuffer());
  }
  async function shareUrl() {
    const base = `${window.location.origin}${window.location.pathname}`;
    const json = JSON.stringify(packState(loopState()));
    try {
      // #s= : compressé (navigateurs récents)
      if (window.CompressionStream) return `${base}#s=${bytesTo64(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')))}`;
    } catch (err) { /* on retombe sur le lien non compressé */ }
    return `${base}#j=${b64.enc(json)}`;
  }
  /** Lit l'état contenu dans l'adresse : lien court (#s=, #j=) ou ancien lien long (#l=) */
  async function stateFromHash() {
    const m = /[#&]([slj])=([A-Za-z0-9_-]+)/.exec(window.location.hash);
    if (!m) return null;
    if (m[1] === 'l') return JSON.parse(b64.dec(m[2]));
    if (m[1] === 'j') return unpackState(JSON.parse(b64.dec(m[2])));
    return unpackState(JSON.parse(new TextDecoder().decode(await pipe(bytesFrom64(m[2]), new DecompressionStream('deflate-raw')))));
  }

  /** Remet le synthé dans l'état décrit par un lien. Tout est vérifié : un lien abîmé est ignoré. */
  function applyLoopState(st) {
    if (!st || st.v !== 1 || !Array.isArray(st.p) || st.p.length !== 16 || !st.k || typeof st.k !== 'object') return false;
    const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);
    pattern = st.p.map((x) => {
      const f = Array.isArray(x) ? int(x[2], 0, 7, 0) : 0;
      return { note: int(x && x[0], 0, 11, 0), octave: int(x && x[1], -2, 3, 0), gate: !!(f & 1), accent: !!(f & 2), slide: !!(f & 4) };
    });
    knobWraps.forEach((w) => { const v = st.k[w.dataset.param]; if (Number.isFinite(v)) w.setKnobValue(v); });
    Object.keys(switchSetters).forEach((key) => switchSetters[key](st.k[key]));
    applyFxTypes(st.k);
    engine.params.driveOn = st.k.driveOn !== false;
    engine.params.delayOn = st.k.delayOn !== false;
    refreshBypassLeds();
    if (!(tempoLocked && st.keepDrums)) tempoSlider.value = int(st.b, 60, 200, 132); /* LOCK TEMPO : un preset ne change plus le tempo */
    tempoSlider.dispatchEvent(new Event('input'));
    swingSlider.value = int(st.s, 0, 50, 8);
    swingSlider.dispatchEvent(new Event('input'));
    const m = BAR_CHOICES.includes(st.m) ? st.m : 1;
    const seg = document.querySelector(`.tp-seg[data-bars="${m}"]`);
    if (seg) seg.click();
    // Un preset du synthé ne touche ni à la boîte à rythme ni au mixer ; un lien ou un fichier, si
    if (window.Drums && !st.keepDrums) Drums.set(st.d && typeof st.d === 'object' ? st.d : null);
    lanes = {};
    if (st.a && typeof st.a === 'object') {
      for (const param in st.a) {
        if (!knobs[param] || !Array.isArray(st.a[param])) continue;
        const lane = new Array(loopLen());
        st.a[param].forEach((pt) => {
          if (Array.isArray(pt) && Number.isInteger(pt[0]) && pt[0] >= 0 && pt[0] < lane.length && Number.isFinite(pt[1])) lane[pt[0]] = pt[1];
        });
        if (lane.some((v) => v !== undefined)) lanes[param] = lane;
      }
    }
    refreshAutoUI();
    engine.syncAllParams();
    renderSequencerGrid();
    return true;
  }

  /* ----- Presets animés (PAT 5 et suivants) : avec leurs mouvements de potards ----- */
  const presetSelectEl = $('presetSelect');
  const baseCount = presetSelectEl.options.length;
  const presetCount = $('presetCount');
  const presetFams = $('presetFams');
  let motionLoaded = false;
  // Les 20 presets animés, puis les presets d'usine par style (trance, techno...)
  const MOTION_ALL = MOTION_PRESETS.map((m) => Object.assign({ family: 'ANIMÉS' }, m)).concat(FACTORY_PRESETS);
  const groups = {};
  MOTION_ALL.forEach((m, i) => {
    if (!groups[m.family]) {
      groups[m.family] = document.createElement('optgroup');
      groups[m.family].label = m.family;
      presetSelectEl.appendChild(groups[m.family]);
    }
    const opt = document.createElement('option');
    opt.value = String(baseCount + i);
    opt.textContent = `PAT ${baseCount + i + 1}: ${m.name} ~`;
    groups[m.family].appendChild(opt);
  });
  studioHooks.loadMotion = (i, synced) => {
    const m = MOTION_ALL[i];
    if (!m) return;
    const wasPlaying = engine.isPlaying;
    // Un preset d'usine est construit à la demande, à partir de sa recette
    const st = m.state ? JSON.parse(JSON.stringify(m.state)) : m.make();
    /* v2.78 : un preset Rask HDK est rejoué tel quel (son, mouvements, boîte à rythme), sans retouche */
    if (m.exact) {
      if (applyLoopState(st)) motionLoaded = true;
      if (wasPlaying && !synced) startTransport();
      return;
    }
    // v2.46 : dosage des 4 effets propre au style du preset ; les mouvements de DRV MIX et DLY MIX restent plafonnés
    if (st) st.keepDrums = true;
    if (st && st.k) PRESET_FX(st.k, m.family, m.name, st.b);
    if (st && st.k) smoothPresetMoves(st); // v2.54 : 2 potards en mouvement au plus, de façon fluide
    if (st && st.k) tamePresetResonance(st.k, st.a, m.name); // v2.54/v2.55 : résonance baissée, 50 % max sur 80 % des presets, 80 % max sur les autres
    if (st && st.a) Object.keys(PRESET_MIX_CAP).forEach((k) => { if (Array.isArray(st.a[k])) st.a[k].forEach((pt) => { pt[1] = Math.min(pt[1], PRESET_MIX_CAP[k]); }); });
    if (applyLoopState(st)) motionLoaded = true;
    if (wasPlaying && !synced) startTransport(); // repart du début, calé sur les mouvements (avec SYNC : déjà au premier temps)
  };
  /* Grand sélecteur : flèches précédent / suivant, compteur, raccourcis par style */
  const famOf = () => { const o = presetSelectEl.selectedOptions[0]; return o && o.parentElement.label ? o.parentElement.label : ''; };
  function refreshPresetBar() {
    presetCount.textContent = `${presetSelectEl.selectedIndex + 1} / ${presetSelectEl.options.length}`;
    presetFams.querySelectorAll('button').forEach((b) => { const on = b.dataset.fam === famOf(); b.classList.toggle('lit', on); b.setAttribute('aria-pressed', String(on)); });
    const o = presetSelectEl.selectedOptions[0];
    const grp = o && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null;
    $('presetFamHint').textContent = `${presetFams.children.length} au choix`;
    $('presetInFam').textContent = grp ? `${Array.prototype.indexOf.call(grp.children, o) + 1} / ${grp.children.length} dans ${famOf()}` : '';
  }
  function gotoPreset(index) {
    const n = presetSelectEl.options.length;
    presetSelectEl.selectedIndex = ((index % n) + n) % n;
    presetSelectEl.dispatchEvent(new Event('change'));
  }
  Array.from(presetSelectEl.querySelectorAll('optgroup')).forEach((grp) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ps-fam';
    btn.dataset.fam = grp.label;
    btn.textContent = grp.label;
    btn.title = `${grp.children.length} presets`;
    btn.addEventListener('click', () => gotoPreset(grp.children[0].index));
    presetFams.appendChild(btn);
  });
  $('presetPrev').addEventListener('click', () => gotoPreset(presetSelectEl.selectedIndex - 1));
  $('presetNext').addEventListener('click', () => gotoPreset(presetSelectEl.selectedIndex + 1));
  presetSelectEl.addEventListener('change', refreshPresetBar);
  refreshPresetBar();

  /* v2.78 : RASK HDK (ex-MES 4). En tête de la catégorie : les 2 presets par défaut, puis ceux ajoutés par le
     propriétaire avec SAVE AS PRESET (numérotés tout seuls, visibles par tout le monde), puis PAT 1 à 4.
     Le portail donne raskUrl dans access.js : GET → { presets: [{ name, state }] } pour tous ;
     POST { name, state } réservé au propriétaire (owner: true). Sans raskUrl (essais) : gardés dans ce navigateur. */
  (() => {
    const grp = presetSelectEl.querySelector('optgroup[label="Rask HDK"]');
    if (!grp) return;
    const acc = window.TS303_ACCESS || {};
    const url = typeof acc.raskUrl === 'string' && acc.raskUrl ? acc.raskUrl : '';
    const LOCAL = 'shnopia-ts303-rask';
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const owner = acc.owner === true || (local && /[?&]owner\b/.test(location.search));
    let count = 0;
    let anchor = grp.firstChild; /* les presets Rask se rangent avant PAT 1 */
    const valid = (st) => st && st.v === 1 && Array.isArray(st.p) && st.p.length === 16 && st.k && typeof st.k === 'object';
    function add(name, state) {
      if (!valid(state)) return null;
      const i = MOTION_ALL.length;
      MOTION_ALL.push({ family: 'Rask HDK', name, state, exact: true });
      const opt = document.createElement('option');
      opt.value = String(baseCount + i);
      opt.textContent = `${name} · ${Math.round(state.b) || ''} BPM`;
      grp.insertBefore(opt, anchor);
      count++;
      return opt;
    }
    (window.RASK_DEFAULTS || []).forEach((r) => add(r.name, r.state));
    const nextName = () => `RASK HDK ${String(count + 1).padStart(2, '0')}`;
    const readLocal = () => { try { const a = JSON.parse(localStorage.getItem(LOCAL) || '[]'); return Array.isArray(a) ? a : []; } catch (err) { return []; } };
    const loadSaved = async () => {
      let list = [];
      if (url) {
        try {
          const r = await fetch(url, { credentials: 'include', cache: 'no-store' });
          if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.presets)) list = j.presets; }
        } catch (err) { /* hors ligne : seulement les 2 presets par défaut */ }
      } else list = readLocal();
      list.forEach((r) => r && add(typeof r.name === 'string' ? r.name.slice(0, 40) : nextName(), r.state));
      refreshPresetBar();
    };
    loadSaved();
    /* au démarrage, le premier preset Rask HDK (sauf lien de partage) */
    window.addEventListener('DOMContentLoaded', () => {
      if (/[#&][slj]=/.test(location.hash) || !grp.firstElementChild) return;
      gotoPreset(grp.firstElementChild.index);
    });
    const btn = $('raskSaveBtn');
    if (!btn || !owner) return;
    btn.hidden = false;
    btn.addEventListener('click', async () => {
      const song = studioHooks.songName ? studioHooks.songName() : ''; /* v2.79 : le nom du morceau (écran SONG) s'il a été donné */
      const name = (song && !Array.from(grp.children).some((o) => o.textContent.startsWith(song + ' ·'))) ? song : nextName();
      const state = JSON.parse(JSON.stringify(loopState()));
      try {
        if (url) {
          const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: 'ts303', name, state }) });
          if (!r.ok) throw new Error('HTTP ' + r.status);
        } else {
          const all = readLocal(); all.push({ name, state }); localStorage.setItem(LOCAL, JSON.stringify(all));
        }
      } catch (err) { flash(btn, 'ÉCHEC, RÉESSAIE', 2200); return; }
      const opt = add(name, state);
      if (opt) { presetSelectEl.value = opt.value; presetSelectEl.dispatchEvent(new Event('change')); }
      flash(btn, `✓ ${name}`, 2200);
    });
  })();

  // En revenant à un preset simple, on retire les mouvements du preset animé
  studioHooks.presetLoaded = () => {
    if (!motionLoaded) return;
    motionLoaded = false;
    lanes = {};
    refreshAutoUI();
    const seg = document.querySelector('.tp-seg[data-bars="1"]');
    if (seg) seg.click();
  };
  /* SYNC : pendant la lecture, un nouveau preset attend le premier temps de la mesure suivante.
     Le choix s'affiche tout de suite (en attente, il clignote), le son change pile sur le « 1 ». */
  (() => {
    const btn = $('presetSyncBtn');
    if (!btn) return;
    /* v2.47 : nouvelle clé, SYNC repart allumé chez tout le monde ; éteint seulement si on l'éteint soi-même */
    const KEY = 'shnopia-ts303-sync2';
    let on = true;
    try { on = localStorage.getItem(KEY) !== '0'; } catch (err) { /* sans importance */ }
    let pending = null;
    const sel = presetSelectEl;
    const show = () => {
      btn.classList.toggle('lit', on);
      btn.setAttribute('aria-pressed', String(on));
      sel.classList.toggle('ps-wait', pending !== null);
      btn.classList.toggle('wait', pending !== null);
      setLabel(btn, pending !== null ? 'SYNC ⏳' : 'SYNC');
    };
    const apply = (synced) => {
      if (pending === null) return;
      const idx = pending;
      pending = null;
      if (synced) {
        engine.loopStep = 0; /* la boucle repart de sa première mesure, calée sur les mouvements */
        /* v2.47 : comme un PLAY sur le 1 : variations et breaks de la boîte à rythme recomptent depuis cette mesure */
        if (studioHooks.restartBars) studioHooks.restartBars();
        if (window.Drums && Drums.restartBars) Drums.restartBars();
      }
      applyPresetIndex(idx, synced);
      show();
    };
    btn.addEventListener('click', () => {
      on = !on;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (err) { /* sans importance */ }
      if (!on) apply(false);
      show();
    });
    studioHooks.presetChange = (idx) => {
      if (!on || !engine.isPlaying) { pending = null; show(); return false; }
      pending = idx; /* plusieurs appuis avant le « 1 » : seul le dernier compte */
      show();
      return true;
    };
    /* v2.50 : avec LOOP VARIATION allumé, le preset attend la fin du break (mesure 4) et part sur le 1 de la mesure d'après */
    studioHooks.barStart = () => { if (pending !== null && (!studioHooks.afterBreak || studioHooks.afterBreak())) apply(true); };
    /* lecture arrêtée entre-temps : le preset choisi se charge tout de suite */
    setInterval(() => { if (pending !== null && !engine.isPlaying) apply(false); }, 200);
    window.__syncState = () => ({ on, pending });
    show();
  })();

  /* v2.61 : 8 PATTERNS. Chaque case garde tous les réglages (pas, son, effets, tempo, mesures, mouvements, boîte à rythme).
     Changer de case garde d'abord le pattern en cours dans sa case, puis charge l'autre (au 1 de la mesure suivante en lecture).
     Une case vide reçoit une copie du pattern en cours. ✂ ⧉ ⎘ = couper, copier, coller. */
  (() => {
    const btns = Array.from(document.querySelectorAll('.tp-pat'));
    if (!btns.length) return;
    const KEY = 'shnopia-ts303-patterns';
    let slots = new Array(8).fill(null), cur = 0, want = -1, clip = null;
    let names = new Array(8).fill(''); /* v2.79 : nom de chaque pattern (écran LCD) */
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.s) && o.s.length === 8) { slots = o.s; cur = Math.max(0, Math.min(7, o.c | 0)); if (Array.isArray(o.n)) names = names.map((x, i) => (typeof o.n[i] === 'string' ? o.n[i].slice(0, 30) : '')); } } catch (err) { /* sans importance */ }
    const snap = () => JSON.parse(JSON.stringify(loopState()));
    const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ s: slots, c: cur, n: names })); } catch (err) { /* sans importance */ } };
    const keep = () => { slots[cur] = snap(); };
    const show = () => btns.forEach((b, i) => {
      b.classList.toggle('lit', i === cur);
      b.classList.toggle('has', !!slots[i]);
      b.classList.toggle('wait', i === want);
      b.setAttribute('aria-pressed', String(i === cur));
    });
    const showTools = () => { const pb = $('patPaste'); if (pb) pb.disabled = !clip; };
    const load = (st, synced) => {
      const s = JSON.parse(JSON.stringify(st));
      if (tempoLocked) s.b = engine.bpm; /* LOCK TEMPO garde le tempo */
      const wasPlaying = engine.isPlaying;
      if (synced) {
        engine.loopStep = 0;
        if (studioHooks.restartBars) studioHooks.restartBars();
        if (window.Drums && Drums.restartBars) Drums.restartBars();
      }
      applyLoopState(s);
      if (wasPlaying && !synced) startTransport();
    };
    const go = (i) => {
      if (i === cur && want < 0) return;
      if (want < 0) keep();
      if (!slots[i]) { slots[i] = snap(); cur = i; want = -1; store(); show(); return; }
      if (engine.isPlaying) { want = i; show(); return; } /* part au 1 de la mesure suivante */
      cur = i; want = -1; load(slots[i], false); store(); show();
    };
    /* v2.65 : SAVE clignote jusqu'au choix d'une case, qui reçoit alors tous les réglages du moment */
    let saving = false;
    const saveBtn = $('patSave');
    const showSave = () => { if (saveBtn) { saveBtn.classList.toggle('arm', saving); saveBtn.setAttribute('aria-pressed', String(saving)); } const box = document.querySelector('.tp-patterns'); if (box) box.classList.toggle('saving', saving); };
    if (saveBtn) saveBtn.addEventListener('click', () => { saving = !saving; showSave(); });
    btns.forEach((b, i) => b.addEventListener('click', () => {
      if (saving) { saving = false; showSave(); slots[i] = snap(); cur = i; want = -1; store(); show(); flash(b, '✓', 900); return; }
      go(i);
    }));
    const prevBar = studioHooks.barStart;
    studioHooks.barStart = function () {
      if (want >= 0) { const i = want; want = -1; cur = i; load(slots[i], true); store(); show(); }
      if (prevBar) return prevBar.apply(this, arguments);
    };
    setInterval(() => { if (want >= 0 && !engine.isPlaying) { const i = want; want = -1; cur = i; load(slots[i], false); store(); show(); } }, 200);
    const cpy = $('patCopy'), pst = $('patPaste');
    if (cpy) cpy.addEventListener('click', () => { clip = snap(); showTools(); flash(cpy, '✓', 900); });
    if (pst) pst.addEventListener('click', () => {
      if (!clip) return;
      slots[cur] = JSON.parse(JSON.stringify(clip)); store(); show();
      if (engine.isPlaying) { want = cur; show(); } else load(slots[cur], false);
      flash(pst, '✓', 900);
    });
    /* le pattern en cours est gardé quand on quitte la page */
    window.addEventListener('pagehide', () => { keep(); store(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); store(); } });
    window.__patState = () => ({ cur, want, has: slots.map((x) => !!x), clip: !!clip });
    studioHooks.patterns = {
      state: () => ({ cur, want, has: slots.map((x) => !!x) }),
      name: (i) => names[i] || `PATTERN ${i + 1}`,
      rename: (i, v) => { names[i] = String(v || '').replace(/[<>]/g, '').trim().slice(0, 30); store(); },
      go: (i) => btns[i] && btns[i].click()
    };
    show(); showTools();
  })();

  /* v2.79 : ÉCRAN LCD à 2 modes, le bouton à droite passe de l'un à l'autre (mode gardé).
     SONG : en haut le nom du morceau ; en bas ◀ pattern d'avant · PATTERN EN COURS · pattern d'après ▶,
     qui clignote quand un autre pattern va s'enchaîner. PATTERN : en haut le nom du pattern, en bas le nom du preset.
     Un clic sur la ligne du haut la renomme (morceau en SONG, pattern en PATTERN). Les flèches changent de pattern. */
  (() => {
    const disp = $('lcdDisp'), l1 = $('lcdL1'), l1t = $('lcdL1Text'), tag = $('lcdL1Tag'), l2 = $('lcdL2'), modeBtn = $('lcdMode');
    const PT = studioHooks.patterns;
    if (!disp || !l1 || !l2 || !modeBtn || !PT) return;
    const MKEY = 'shnopia-ts303-lcdmode', SKEY = 'shnopia-ts303-song';
    let mode = 'song', song = '';
    try { mode = localStorage.getItem(MKEY) === 'pattern' ? 'pattern' : 'song'; song = (localStorage.getItem(SKEY) || '').slice(0, 40); } catch (err) { /* sans importance */ }
    studioHooks.songName = () => song;
    const sel = $('presetSelect');
    const presetName = () => { const o = sel && sel.selectedOptions[0]; return o ? o.textContent.replace(/\s*~$/, '').replace(/^PAT \d+:\s*/, '').replace(/\s*·\s*\d+ BPM$/, '') : '—'; };
    const esc2 = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let last = '';
    function render() {
      const st = PT.state();
      const nxt = st.want >= 0 ? st.want : (st.cur + 1) % 8;
      const prv = (st.cur + 7) % 8;
      const key = [mode, song, st.cur, st.want, PT.name(prv), PT.name(st.cur), PT.name(nxt), presetName()].join('|');
      if (key === last) return;
      last = key;
      modeBtn.querySelectorAll('span').forEach((x) => x.classList.toggle('on', x.dataset.m === mode));
      disp.classList.toggle('m-pattern', mode === 'pattern');
      disp.classList.toggle('chain', st.want >= 0);
      if (mode === 'song') {
        tag.textContent = 'SONG';
        l1t.textContent = song || presetName();
        l2.innerHTML = `<button type="button" class="lcd-arr" data-go="${prv}" aria-label="Pattern d'avant">◀</button>`
          + `<span class="lcd-p dim">${esc2(PT.name(prv))}</span><span class="lcd-p now">${esc2(PT.name(st.cur))}</span>`
          + `<span class="lcd-p dim${st.want >= 0 ? ' next' : ''}">${esc2(PT.name(nxt))}</span>`
          + `<button type="button" class="lcd-arr" data-go="${nxt}" aria-label="Pattern d'après">▶</button>`;
      } else {
        tag.textContent = 'PATTERN';
        l1t.textContent = PT.name(st.cur);
        l2.innerHTML = `<small>PRESET</small><span class="lcd-p now">${esc2(presetName())}</span>`;
      }
    }
    modeBtn.addEventListener('click', () => {
      mode = mode === 'song' ? 'pattern' : 'song';
      try { localStorage.setItem(MKEY, mode); } catch (err) { /* sans importance */ }
      render();
    });
    l2.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) PT.go(+b.dataset.go); });
    l1.addEventListener('click', () => {
      if (l1.querySelector('input')) return;
      const st = PT.state();
      const inp = document.createElement('input');
      inp.type = 'text'; inp.maxLength = mode === 'song' ? 40 : 30;
      inp.value = mode === 'song' ? song : PT.name(st.cur);
      inp.className = 'lcd-title-in'; inp.setAttribute('aria-label', mode === 'song' ? 'Nom du morceau' : 'Nom du pattern');
      l1t.hidden = true; l1.appendChild(inp); inp.focus(); inp.select();
      let closed = false;
      const done = (keepIt) => {
        if (closed) return;
        closed = true;
        const v = inp.value.replace(/[<>]/g, '').trim();
        if (keepIt) {
          if (mode === 'song') { song = v.slice(0, 40); try { localStorage.setItem(SKEY, song); } catch (err) { /* sans importance */ } }
          else PT.rename(st.cur, v);
        }
        inp.remove(); l1t.hidden = false; last = ''; render();
      };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
      inp.addEventListener('keyup', (e) => e.stopPropagation());
      inp.addEventListener('click', (e) => e.stopPropagation());
      inp.addEventListener('blur', () => done(true));
    });
    render();
    setInterval(render, 150);
  })();

  studioHooks.render = renderLoop; // pour les vérifications automatiques du niveau de sortie

  /* ----- ENREGISTRER / CHARGER : tout le preset du moment, dans un fichier ----- */
  const fileSaveBtn = $('fileSaveBtn');
  const fileLoadBtn = $('fileLoadBtn');
  const fileLoadInput = $('fileLoadInput');
  fileSaveBtn.addEventListener('click', () => {
    const data = Object.assign({ app: 'shnopia-ts303', saved: new Date().toISOString() }, loopState());
    download(JSON.stringify(data), `shnopia-ts303-preset-${engine.bpm}bpm-${nextExportNumber()}.json`, 'application/json');
    flash(fileSaveBtn, 'ENREGISTRÉ ✓');
  });
  fileLoadBtn.addEventListener('click', () => fileLoadInput.click());
  fileLoadInput.addEventListener('change', async () => {
    const file = fileLoadInput.files[0];
    fileLoadInput.value = ''; // permet de recharger le même fichier
    if (!file) return;
    let ok = false;
    try {
      const wasPlaying = engine.isPlaying;
      ok = applyLoopState(JSON.parse(await file.text()));
      if (ok) {
        motionLoaded = true; // revenir à PAT 1-4 retirera ces mouvements
        if (wasPlaying) startTransport();
      }
    } catch (err) { ok = false; }
    flash(fileLoadBtn, ok ? 'CHARGÉ ✓' : 'FICHIER ILLISIBLE', 2200);
  });

  let sharedLoop = false; // la page a été ouverte par un lien de partage
  window.addEventListener('DOMContentLoaded', async () => {
    if (!/[#&][slj]=/.test(window.location.hash)) return;
    try { sharedLoop = applyLoopState(await stateFromHash()); } catch (err) { sharedLoop = false; }
    if (sharedLoop) {
      const hint = document.querySelector('.intro-hint');
      if (hint) hint.textContent = 'TOUCHE LA PLAQUE POUR ÉCOUTER LA LOOP';
    }
  });

  shareBtn.addEventListener('click', async () => {
    const url = await shareUrl();
    // Sur téléphone : la feuille de partage du système. Sinon : le lien est copié.
    if (navigator.share) {
      try { await navigator.share({ title: 'SHNOPIA TS303', text: 'Écoute cette loop', url }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash(shareBtn, 'LIEN COPIÉ ✓', 2200);
    } catch (err) {
      window.prompt('Copie ce lien pour partager la loop :', url);
    }
  });

  /* -----------------------------------------------------------------------
     TEMPO : grand affichage dans le TRANSPORT, boutons − et +, LOCK TEMPO
     ----------------------------------------------------------------------- */
  (() => {
    const big = $('tempoBig');
    const lockBtn = $('tempoLockBtn');
    if (!big || !lockBtn) return;
    const nudge = (d) => {
      tempoSlider.value = Math.max(60, Math.min(200, (parseInt(tempoSlider.value, 10) || 132) + d));
      tempoSlider.dispatchEvent(new Event('input'));
    };
    $('tempoBigVal').textContent = engine.bpm;
    /* Un appui long fait défiler */
    [['tempoDown', -1], ['tempoUp', 1]].forEach(([id, d]) => {
      const b = $(id);
      let timer = 0;
      const stop = () => { clearTimeout(timer); clearInterval(timer); timer = 0; };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); nudge(d); stop(); timer = setTimeout(() => { timer = setInterval(() => nudge(d), 60); }, 400); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, stop));
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nudge(d); } });
    });
    big.addEventListener('wheel', (e) => { e.preventDefault(); nudge(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    lockBtn.addEventListener('click', () => {
      tempoLocked = !tempoLocked;
      lockBtn.classList.toggle('lit', tempoLocked);
      lockBtn.setAttribute('aria-pressed', String(tempoLocked));
      lockBtn.querySelector('i').textContent = tempoLocked ? '🔒' : '🔓';
      big.classList.toggle('locked', tempoLocked);
    });
  })();

  /* -----------------------------------------------------------------------
     VARIATIONS : 8 variations de la mélodie en cours. Simple appui = jouée à la mesure 4 ; double appui = en boucle.
     La mélodie écrite ne change pas : la variation est calculée au premier temps de la mesure.
     ----------------------------------------------------------------------- */
  (() => {
    const btns = Array.from(document.querySelectorAll('[data-variation]'));
    if (!btns.length) return;
    let fill = 0;        // simple appui : la variation joue à la mesure 4, toutes les 4 mesures
    let loop = 0;        // double appui : la variation tourne en boucle jusqu'au prochain double appui
    let barN = 0;        // mesures jouées depuis PLAY
    let nowOn = 0;       // variation en train de jouer
    let jump = 0;        // v2.49 : variation demandée pendant qu'une autre joue, elle part au 1 de la mesure suivante
    let chainOn = true;  // v2.46 LOOP VARIATION allumé par défaut (demande de l'utilisateur)
    /* v2.55 : le bouton passe par 3 positions à chaque appui : OFF -> LOOP 1 VARIATION -> LOOP VARIATION -> OFF.
       LOOP VARIATION (par défaut) : les 8 variations s'enchaînent, une par break (4e mesure).
       LOOP 1 VARIATION : le break rejoue toujours la variation en cours (verrouillée). Un clic sur une autre variation
       la remplace : elle part après le prochain break, puis c'est elle qui reste.
       OFF : plus de break automatique. */
    let chainMode = 'all';
    let lockVar = 1;     // variation verrouillée en LOOP 1 VARIATION
    let lastOn = 0;      // dernière variation jouée
    const MODE_NEXT = { off: 'one', one: 'all', all: 'off' };
    const MODE_LABEL = { off: 'OFF', one: 'LOOP 1 VARIATION', all: 'LOOP VARIATION' };
    const MODE_TITLE = {
      off: 'OFF : pas de break automatique. Appui = LOOP 1 VARIATION',
      one: 'LOOP 1 VARIATION : chaque break (4e mesure) rejoue la variation en cours. Un clic sur une autre variation la remplace après le prochain break. Appui = LOOP VARIATION',
      all: 'LOOP VARIATION : enchaîne les 8 variations, une par break (mesures 1 à 3 : la mélodie, mesure 4 : la variation suivante). Appui = OFF'
    };
    const chainBtn = $('varLoopBtn');
    const showMode = () => {
      if (!chainBtn) return;
      /* v2.72 : les 3 libellés sont empilés dans la même case (un seul visible), le bouton garde donc toujours
         la largeur du plus long : il ne change plus de taille en passant à OFF */
      if (!chainBtn.querySelector('.vl-lab')) chainBtn.innerHTML = Object.keys(MODE_LABEL).map((m) => `<span class="vl-lab" data-m="${m}">${MODE_LABEL[m]}</span>`).join('');
      chainBtn.querySelectorAll('.vl-lab').forEach((sp) => sp.classList.toggle('on', sp.dataset.m === chainMode));
      chainBtn.title = MODE_TITLE[chainMode];
      chainBtn.classList.toggle('lit', chainMode !== 'off');
      chainBtn.classList.toggle('one', chainMode === 'one');
      chainBtn.setAttribute('aria-pressed', String(chainMode !== 'off'));
    };
    showMode();
    if (chainBtn) chainBtn.addEventListener('click', () => {
      chainMode = MODE_NEXT[chainMode];
      chainOn = chainMode !== 'off';
      if (chainMode === 'one') lockVar = nowOn || lastOn || 1; // verrouille la variation en cours
      showMode();
      light();
    });
    /* v2.58 ONLY VARIATION : seulement des variations, tirées au hasard, chacune pendant « res » mesures (1 à 4).
       À 4 mesures, la 4e est un break joué par une autre variation. */
    let onlyOn = false, onlyRes = 4, onlyCur = 0, onlyBrk = 0; /* v2.83 : 4 MES par défaut */
    const onlyBtn = $('varOnlyBtn'), resBtn = $('varResBtn');
    const showOnly = () => {
      if (onlyBtn) { onlyBtn.classList.toggle('lit', onlyOn); onlyBtn.setAttribute('aria-pressed', String(onlyOn)); }
      if (resBtn) { resBtn.textContent = onlyRes + ' MES'; resBtn.classList.toggle('lit', onlyOn); }
    };
    const rndVar = (not) => { let v; do { v = 1 + Math.floor(Math.random() * 8); } while (v === not); return v; };
    if (onlyBtn) onlyBtn.addEventListener('click', () => { onlyOn = !onlyOn; onlyCur = 0; showOnly(); light(); });
    if (resBtn) resBtn.addEventListener('click', () => { onlyRes = { 1: 2, 2: 4, 4: 8, 8: 1 }[onlyRes] || 1; showOnly(); }); /* v2.80 : 1, 2, 4, 8 mesures (pas d'impair) */
    showOnly();
    /* Variation à jouer sur la mesure barN (comptée depuis 1) */
    const onlyPick = () => {
      const pos = (barN - 1) % onlyRes;      /* place de la mesure dans le bloc */
      if (pos === 0 || !onlyCur) { onlyCur = rndVar(onlyCur); onlyBrk = rndVar(onlyCur); }
      return onlyRes >= 4 && pos === onlyRes - 1 ? onlyBrk : onlyCur; /* à 4 et 8 mesures : la dernière est un break par une autre variation */
    };
    const copy = (pat) => pat.map((st) => Object.assign({}, st));
    const oct = (v) => Math.max(-1, Math.min(2, v));
    const MAKE = {
      /* 1 : sauts d'octave sur les contretemps et les accents */
      1: (b) => b.map((st, i) => Object.assign({}, st, { octave: oct(st.octave + (i % 4 === 2 || (st.accent && i % 2 === 1) ? 1 : i % 8 === 7 ? -1 : 0)) })),
      /* 2 : chaque demi-mesure jouée à l'envers */
      2: (b) => b.map((st, i) => Object.assign({}, b[(i < 8 ? 7 : 23) - i])),
      /* 3 : une note sur deux prend la note voisine de la mélodie, avec plus de slides */
      3: (b) => {
        const notes = Array.from(new Set(b.filter((st) => st.gate).map((st) => st.note))).sort((x, y) => x - y);
        if (!notes.length) return copy(b);
        return b.map((st, i) => {
          const n = Object.assign({}, st);
          if (st.gate && i % 2 === 1) n.note = notes[(notes.indexOf(st.note) + 1) % notes.length];
          if (i % 4 === 3 && st.gate && b[(i + 1) % 16].gate) n.slide = true;
          return n;
        });
      },
      /* 4 : rythme syncopé, le jeu (notes jouées, accents, slides) avance de 3 pas, les notes restent */
      4: (b) => b.map((st, i) => { const f = b[(i + 13) % 16]; return Object.assign({}, st, { gate: f.gate, accent: f.accent, slide: f.slide }); }),
      /* 5 : question / réponse, la 2e moitié rejoue la 1re et finit une octave au-dessus */
      5: (b) => b.map((st, i) => (i < 8 ? Object.assign({}, st) : Object.assign({}, b[i - 8], i >= 14 ? { octave: oct(b[i - 8].octave + 1), accent: true } : {}))),
      /* 6 : dépouillée, il ne reste que les temps, les contretemps et les notes accentuées */
      6: (b) => b.map((st, i) => Object.assign({}, st, { gate: st.gate && (i % 2 === 0 || st.accent), slide: false })),
      /* 7 : roulement, les silences sont remplis par la note précédente, sans accent */
      7: (b) => {
        let last = b.slice().reverse().find((st) => st.gate) || null;
        return b.map((st) => { if (st.gate) { last = st; return Object.assign({}, st); } return last ? Object.assign({}, st, { gate: true, note: last.note, octave: last.octave, accent: false, slide: false }) : Object.assign({}, st); });
      },
      /* 8 : acid nerveux, accents sur les contretemps et slide vers chaque temps */
      8: (b) => b.map((st, i) => Object.assign({}, st, { accent: st.gate && i % 4 === 2, slide: st.gate && i % 4 === 3 && b[(i + 1) % 16].gate }))
    };
    /* v2.51 : GENERATE NEW VARIATION SET, une nouvelle série de 8 variations tirées au hasard
       parmi des recettes techno / acid, chacune avec ses propres réglages */
    const ORIG = Object.assign({}, MAKE);
    const ORIG_TITLES = btns.map((b) => b.title);
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const rint = (a, z) => a + Math.floor(Math.random() * (z - a + 1));
    const RECIPES = [
      () => { const m = rint(1, 15), d = pick([1, -1]); return ['sauts d\'octave', (b) => b.map((st, i) => Object.assign({}, st, { octave: oct(st.octave + ((m >> (i % 4)) & 1 ? d : 0)) }))]; },
      () => { const k = rint(1, 15); return ['rythme décalé de ' + k + ' pas', (b) => b.map((st, i) => { const f = b[(i + 16 - k) % 16]; return Object.assign({}, st, { gate: f.gate, accent: f.accent, slide: f.slide }); })]; },
      () => { const k = rint(1, 7); return ['mélodie tournée de ' + k + ' notes', (b) => { const g = b.filter((st) => st.gate); let j = 0; return b.map((st) => (st.gate && g.length ? Object.assign({}, st, { note: g[(j++ + k) % g.length].note, octave: g[(j - 1 + k) % g.length].octave }) : Object.assign({}, st))); }]; },
      () => ['à l\'envers', (b) => b.map((st, i) => Object.assign({}, b[15 - i]))],
      () => ['double vitesse', (b) => b.map((st, i) => Object.assign({}, b[(i * 2) % 16]))],
      () => { const o = pick([0, 8]); return ['demi-vitesse', (b) => b.map((st, i) => Object.assign({}, b[Math.floor(i / 2) + o]))]; },
      () => { const keep = Array.from({ length: 16 }, (x, i) => i % 4 === 0 || Math.random() > 0.4); return ['dépouillée', (b) => b.map((st, i) => Object.assign({}, st, { gate: st.gate && keep[i], slide: false }))]; },
      () => ['roulement', (b) => { let last = b.slice().reverse().find((st) => st.gate) || null; return b.map((st, i) => { if (st.gate) { last = st; return Object.assign({}, st); } return last && i % 2 === 1 ? Object.assign({}, st, { gate: true, note: last.note, octave: last.octave, accent: false }) : Object.assign({}, st); }); }],
      () => { const ph = rint(0, 3); return ['accents sur le ' + (ph + 1) + 'e quart', (b) => b.map((st, i) => Object.assign({}, st, { accent: st.gate && i % 4 === ph }))]; },
      () => ['tout en slides', (b) => b.map((st, i) => Object.assign({}, st, { slide: st.gate && b[(i + 1) % 16].gate }))],
      () => { const d = pick([1, 2, -1]); return ['notes voisines', (b) => { const ns = Array.from(new Set(b.filter((st) => st.gate).map((st) => st.note))).sort((x, y) => x - y); if (!ns.length) return copy(b); return b.map((st, i) => (st.gate && i % 2 === 1 ? Object.assign({}, st, { note: ns[(ns.indexOf(st.note) + d + ns.length * 3) % ns.length] }) : Object.assign({}, st))); }]; },
      () => ['question / réponse', (b) => b.map((st, i) => (i < 8 ? Object.assign({}, st) : Object.assign({}, b[i - 8], i >= 12 ? { octave: oct(b[i - 8].octave + pick([1, -1])), accent: i === 12 } : {})))],
      () => ['croches sur la tonique', (b) => { const root = b.find((st) => st.gate) || b[0]; return b.map((st, i) => (i % 2 === 0 ? Object.assign({}, st, { gate: true, note: root.note, octave: root.octave, accent: i % 8 === 4, slide: false }) : Object.assign({}, st))); }],
      () => { const n = pick([3, 4, 6]); return ['boucle de ' + n + ' pas', (b) => b.map((st, i) => Object.assign({}, b[i % n], { accent: i % 4 === 0 && b[i % n].gate }))]; },
      () => ['octave en ping-pong', (b) => b.map((st, i) => Object.assign({}, st, { octave: oct(st.octave + (st.gate && i % 2 === 1 ? 1 : 0)), slide: false }))],
      () => ['remplie et accentuée', (b) => b.map((st, i) => Object.assign({}, st, { gate: st.gate || i % 4 === 2, accent: i % 8 === 6 || (st.accent && i % 2 === 0) }))]
    ];
    const genBtn = $('varGenBtn');
    let setN = 0;
    if (genBtn) genBtn.addEventListener('click', () => {
      const pool = RECIPES.slice().sort(() => Math.random() - 0.5);
      setN++;
      btns.forEach((b, i) => {
        const r = pool[i % pool.length]();
        const name = r[0];
        const fn = r[1];
        MAKE[i + 1] = (pat) => { try { return fn(pat); } catch (err) { return copy(pat); } };
        b.title = 'Variation ' + (i + 1) + ' (série ' + setN + ') : ' + name + '. Un appui = à la mesure 4, double appui = en boucle';
      });
      const box = $('varBox');
      if (box) { box.classList.remove('newset'); void box.offsetWidth; box.classList.add('newset'); }
      flash(genBtn, 'NOUVELLE SÉRIE ✓');
    });
    window.__varReset = () => { Object.assign(MAKE, ORIG); btns.forEach((b, i) => { b.title = ORIG_TITLES[i]; }); };
    /* v2.47 : avec LOOP VARIATION, la prochaine variation est signalée (contour en pointillés) */
    const nextChain = () => jump || (!onlyOn && chainOn && !loop && !fill ? (chainMode === 'one' ? lockVar : (Math.floor(barN / 4) % 8) + 1) : 0);
    const light = () => btns.forEach((b) => {
      const n = +b.dataset.variation;
      b.classList.toggle('next', n === nextChain() && n !== nowOn && engine.isPlaying);
      b.classList.toggle('lit', n === fill);
      b.classList.toggle('loop', n === loop);
      b.classList.toggle('now', n === nowOn);
      b.setAttribute('aria-pressed', String(n === fill || n === loop));
    });
    /* v2.48 : allumage franc, toute la barre s'embrase quand une variation joue, avec un éclair au départ */
    const vBox = $('varBox');
    let shownOn = 0;
    const lightBox = () => {
      if (!vBox) return;
      vBox.classList.toggle('playing', !!nowOn);
      if (nowOn && nowOn !== shownOn) { vBox.classList.remove('burst'); void vBox.offsetWidth; vBox.classList.add('burst'); }
      shownOn = nowOn;
    };
    /* Appelé par l'horloge au premier temps de chaque mesure : la variation ne part jamais entre deux temps */
    studioHooks.barPattern = (barStart) => {
      if (barStart) barN++;
      /* v2.45 LOOP VARIATION : à chaque 4e mesure, la variation suivante (1 → 8, puis on recommence) */
      const chain = chainOn && barN % 4 === 0 && barN > 0 ? (chainMode === 'one' ? lockVar : ((barN / 4 - 1) % 8) + 1) : 0;
      const j = barStart && barN > 0 ? jump : 0;
      if (barStart) jump = 0;
      const only = onlyOn && barStart && barN > 0 && !j && !loop ? onlyPick() : 0;
      const n = j || loop || only || (onlyOn && !barStart ? nowOn : 0) || (fill && barN % 4 === 0 ? fill : 0) || chain;
      const delay = Math.max(0, (engine.nextNoteTime - engine.ctx.currentTime) * 1000);
      if (n) lastOn = n;
      setTimeout(() => { nowOn = n; light(); lightBox(); }, delay);
      return n ? MAKE[n](pattern) : null;
    };
    studioHooks.restartBars = () => { barN = 0; };
    /* v2.50 : vrai quand la mesure qui commence suit un break (ou si LOOP VARIATION est éteint) */
    studioHooks.afterBreak = () => (onlyOn ? barN % onlyRes === 0 : !chainOn || barN % 4 === 0);
    const prevStart = studioHooks.start;
    studioHooks.start = function () { barN = 0; engine.barPat = null; nowOn = 0; jump = 0; onlyCur = 0; light(); lightBox(); if (prevStart) return prevStart.apply(this, arguments); };
    let lastBtn = 0;
    let swapped = false;
    let lastT = 0;
    btns.forEach((b) => b.addEventListener('click', () => {
      const n = +b.dataset.variation;
      const t = performance.now();
      if (chainMode === 'one' && !(lastBtn === n && t - lastT < 400)) {
        /* v2.55 LOOP 1 VARIATION : la variation choisie devient la variation verrouillée, elle part après le prochain break */
        lockVar = n; fill = 0; jump = 0;
        if (loop && loop !== n) loop = 0;
        lastBtn = n; lastT = t; swapped = false;
      } else if (lastBtn === n && t - lastT < 400 && swapped) {
        /* v2.49 : double appui sur la variation qui prend la relève = elle tourne en boucle à partir de la mesure suivante */
        jump = n; loop = n; fill = 0; lastBtn = 0; swapped = false;
      } else if (nowOn && n !== nowOn && engine.isPlaying) {
        /* v2.49 : une autre variation joue (en rouge) : sa boucle s'arrête et la nouvelle enchaîne au 1 de la mesure suivante */
        jump = n; fill = 0;
        if (loop) loop = 0;
        lastBtn = n; lastT = t; swapped = true;
      } else if (lastBtn === n && t - lastT < 400) {
        /* double appui : annule le simple appui qui vient d'avoir lieu, puis bascule la boucle */
        fill = fill === n ? 0 : fill;
        loop = loop === n ? 0 : n;
        lastBtn = 0;
      } else {
        fill = fill === n ? 0 : n;
        lastBtn = n; lastT = t; swapped = false;
      }
      light();
    }));
    window.__varState = () => ({ fill, loop, barN, nowOn, chainOn, chainMode, lockVar, jump, onlyOn, onlyRes, onlyCur, onlyBrk });
    /* v2.47 : LED de tempo dans la barre VARIATIONS, en même temps que le cadre MESURE */
    const led = $('varLed');
    const prevVisual = studioHooks.visual;
    studioHooks.visual = function (item) {
      if (prevVisual) prevVisual.apply(this, arguments);
      if (led && item.loopPos % 4 === 0) {
        led.classList.remove('beat', 'beat1');
        void led.offsetWidth;
        led.classList.add(item.loopPos % 16 === 0 ? 'beat1' : 'beat');
        /* v2.48 : la variation qui joue frappe en rythme */
        const on = nowOn && btns.find((b) => +b.dataset.variation === nowOn);
        if (on) { on.classList.remove('hit'); void on.offsetWidth; on.classList.add('hit'); }
      }
    };
  })();

  /* v2.59 : le fond rouge de la case PRESETS bat la mesure : il s'allume sur le 1 et s'éteint en fondu sur les 4 temps,
     calé sur le tempo. À l'arrêt, il reprend son lent fondu. */
  (() => {
    const box = document.querySelector('.hw-module.presets');
    if (!box) return;
    const prevVisual = studioHooks.visual;
    studioHooks.visual = function (item) {
      if (prevVisual) prevVisual.apply(this, arguments);
      if (item.loopPos % 16 !== 0) return;
      box.style.setProperty('--ps-bar', (240 / (engine.bpm || 120)).toFixed(3) + 's');
      box.classList.remove('ps-bar'); void box.offsetWidth; box.classList.add('ps-bar');
    };
    /* v2.63 : la vague tourne aussi à l'arrêt, à la durée d'une mesure du tempo affiché */
    const setBar = () => box.style.setProperty('--ps-bar', (240 / (engine.bpm || 120)).toFixed(3) + 's');
    setBar();
    setInterval(() => { if (!engine.isPlaying) { setBar(); if (box.classList.contains('ps-bar')) box.classList.remove('ps-bar'); } }, 300);
  })();

  /* v2.70 : la largeur de la fente de PRESETS est un vumètre : niveau crête du master pendant la lecture
     (montée immédiate, retombée douce). Sans son, elle reste un trait fin. */
  (() => {
    const box = document.querySelector('.hw-module.presets');
    if (!box) return;
    const buf = new Float32Array(256);
    let lv = 0, shown = -1;
    const tick = () => {
      requestAnimationFrame(tick);
      if (document.hidden) return;
      let now = 0;
      if (engine.isPlaying && engine.analyser) {
        engine.analyser.getFloatTimeDomainData(buf);
        let pk = 0;
        for (let i = 0; i < 256; i++) { const a = Math.abs(buf[i]); if (a > pk) pk = a; }
        now = pk < 0.004 ? 0 : Math.max(0, Math.min(1, (20 * Math.log10(pk) + 36) / 36));
      }
      lv = now > lv ? now : Math.max(now, lv - 0.06);
      const k = 0.06 + lv * lv * 0.94;
      const key = Math.round(k * 200);
      if (key === shown) return;
      shown = key;
      box.style.setProperty('--ps-k', k.toFixed(3));
    };
    requestAnimationFrame(tick);
  })();

  /* v2.73 : la fente de PRESETS se prolonge sur toute la hauteur du logiciel : une bande verticale qui assombrit
     ce qu'elle traverse (même couleur, en plus sombre), sans bloquer les clics. Même trajet et même largeur
     (vumètre) que la fente rouge de PRESETS : on voit la mesure partout. */
  (() => {
    const box = document.querySelector('.hw-module.presets');
    if (!box) return;
    const lane = document.createElement('div');
    lane.className = 'bar-slit';
    lane.setAttribute('aria-hidden', 'true');
    lane.innerHTML = '<i></i>';
    document.body.appendChild(lane);
    const place = () => {
      const r = box.getBoundingClientRect();
      lane.style.left = r.left + 'px';
      lane.style.width = r.width + 'px';
    };
    place();
    window.addEventListener('resize', place);
    setInterval(place, 1000);
    const copy = () => {
      ['--ps-bar', '--ps-k'].forEach((v) => { const x = box.style.getPropertyValue(v); if (x) lane.style.setProperty(v, x); });
    };
    copy();
    new MutationObserver((recs) => {
      copy();
      if (recs.some((r) => r.attributeName === 'class')) {
        lane.classList.remove('ps-bar');
        if (box.classList.contains('ps-bar')) { void lane.offsetWidth; lane.classList.add('ps-bar'); }
      }
    }).observe(box, { attributes: true, attributeFilter: ['class', 'style'] });
    /* v2.75 : la fente n'est plus posée sur tout l'écran. Elle est redessinée DANS chaque case, juste devant le fond
       coloré de la case et derrière tout le reste (boutons, potards, textes), et s'arrête au cadre alu entre les cases.
       La bande pleine hauteur reste invisible et sert seulement de repère (position et largeur). */
    const guide = lane.firstChild;
    /* v2.77 : aussi derrière les pistes de la boîte à rythme et les voies du mixer (cases dans la case),
       en encore plus sombre ; ces cases peuvent être refaites, on les reprend donc régulièrement */
    const mods = [];
    const addSlit = (m) => {
      if (m.querySelector(':scope > .mod-slit')) return;
      const s = document.createElement('div');
      s.className = 'mod-slit' + (m.classList.contains('lcd-screen') ? ' lcd' : m.classList.contains('hw-module') ? '' : ' deep');
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = '<i></i>';
      m.classList.add('has-slit');
      m.insertBefore(s, m.firstChild);
      mods.push({ m, i: s.firstChild, k: '' });
    };
    const scan = () => {
      for (let n = mods.length - 1; n >= 0; n--) if (!mods[n].m.isConnected) mods.splice(n, 1);
      document.querySelectorAll('.hw-module:not(.presets), .dr-row, .mx-strip, .lcd-screen').forEach(addSlit);
    };
    scan();
    setInterval(scan, 1000);
    const follow = () => {
      requestAnimationFrame(follow);
      if (document.hidden) return;
      const g = guide.getBoundingClientRect();
      const vh = window.innerHeight;
      mods.forEach((o) => {
        const r = o.m.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const key = Math.round(g.left - r.left) + ':' + Math.round(g.width);
        if (key === o.k) return;
        o.k = key;
        o.i.style.transform = `translateX(${(g.left - r.left).toFixed(1)}px)`;
        o.i.style.width = g.width.toFixed(1) + 'px';
      });
    };
    requestAnimationFrame(follow);
  })();

  /* v2.76 : le fader SWING remplit sa glissière jusqu'au bouton */
  (() => {
    const sw = document.getElementById('swingSlider');
    if (!sw) return;
    const fill = () => sw.style.setProperty('--pct', ((+sw.value - +sw.min) / ((+sw.max - +sw.min) || 1) * 100).toFixed(1) + '%');
    sw.addEventListener('input', fill);
    fill();
    setInterval(fill, 500); /* un preset peut changer le swing sans passer par la souris */
  })();

  /* -----------------------------------------------------------------------
     FONDS DESSINÉS : chaque section montre ce qu'elle fait, et le dessin suit les potards
     (onde du VCO, courbe du filtre et enveloppe, onde du LFO, saturation et échos).
     ----------------------------------------------------------------------- */
  (() => {
    const NS = 'http://www.w3.org/2000/svg';
    const n = (param) => (knobApi[param] ? Math.max(0, Math.min(1, knobApi[param].getNorm())) : 0.5);
    const P = () => engine.params;
    const wave = (kind, x0, x1, mid, amp, cycles) => {
      let d = '';
      const N = 160;
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * cycles;
        const ph = t - Math.floor(t);
        const y = kind === 'sawtooth' ? 1 - 2 * ph : kind === 'square' ? (ph < 0.5 ? 1 : -1) : kind === 'triangle' ? 1 - 4 * Math.abs(ph - 0.5) : Math.sin(2 * Math.PI * t);
        d += (i ? 'L' : 'M') + (x0 + (x1 - x0) * (i / N)).toFixed(1) + ' ' + (mid - y * amp).toFixed(1);
      }
      return d;
    };
    const DRAW = {
      vco: () => {
        const p = P();
        return [[wave(p.waveform, 10, 390, 46, 30, 5), 1], [wave('square', 10, 390, 100, 4 + 12 * n('subLevel'), p.subOctave === 2 ? 1.25 : 2.5), 0.6]];
      },
      vcf: () => {
        /* À gauche la courbe du filtre (CUTOFF déplace la bosse, RESONANCE la fait monter) ;
           à droite l'enveloppe (ENV MOD : hauteur, DECAY : durée, ACCENT : la pointe) */
        const xc = 30 + 120 * n('cutoff');
        const pk = 6 + 46 * n('resonance');
        const filt = `M10 70H${(xc - 22).toFixed(1)}Q${(xc - 6).toFixed(1)} 70 ${xc.toFixed(1)} ${(70 - pk).toFixed(1)}Q${(xc + 8).toFixed(1)} ${(70 - pk * 0.2).toFixed(1)} ${(xc + 34).toFixed(1)} 112`;
        const h = 18 + 70 * n('envMod');
        const len = 30 + 150 * n('decay');
        let env = `M210 112L216 ${(112 - h).toFixed(1)}`;
        for (let i = 1; i <= 40; i++) env += `L${(216 + len * (i / 40)).toFixed(1)} ${(112 - h * Math.exp(-4 * (i / 40))).toFixed(1)}`;
        env += 'H392';
        const acc = h * (1 + 0.35 * n('accent'));
        const spike = `M216 ${(112 - h).toFixed(1)}V${Math.max(4, 112 - acc).toFixed(1)}`;
        return [[filt, 1], [env, 1], [spike, 0.6], ['M10 112H392', 0.35]];
      },
      lfo: () => {
        const p = P();
        const kind = p.lfoWave === 'sine' ? 'sine' : p.lfoWave;
        return [[wave(kind, 10, 390, 62, 6 + 40 * n('lfoDepth'), 1 + 6 * n('lfoRate')), 1], ['M10 62H390', 0.3]];
      },
      fx: () => {
        const clip = 0.25 + 0.75 * (1 - n('drive'));
        let d = '';
        for (let i = 0; i <= 80; i++) {
          const y = Math.max(-clip, Math.min(clip, Math.sin(2 * Math.PI * (i / 80) * 2)));
          d += (i ? 'L' : 'M') + (10 + 150 * (i / 80)).toFixed(1) + ' ' + (62 - y * 44).toFixed(1);
        }
        const out = [[d, 1]];
        const fb = 0.25 + 0.7 * n('delayFb');
        let a = 46 * Math.min(1, 0.35 + 2 * n('delayMix'));
        for (let k = 0; k < 6; k++) { const x = 200 + k * 34; out.push([`M${x} ${(108 - a).toFixed(1)}V108`, Math.max(0.25, 1 - k * 0.15)]); a *= fb; }
        out.push(['M190 108H392', 0.35]);
        return out;
      }
    };
    const KEYS = { vco: ['waveform', 'subOctave', 'subLevel'], vcf: ['cutoff', 'resonance', 'envMod', 'decay', 'accent'], lfo: ['lfoWave', 'lfoRate', 'lfoDepth'], fx: ['drive', 'delayFb', 'delayMix'] };
    const KIND = { tune: 'vco', cutoff: 'vcf', lfoRate: 'lfo', drive: 'fx' };
    const arts = [];
    document.querySelectorAll('.hw-module').forEach((mod) => {
      const kind = Object.keys(KIND).map((prm) => (mod.querySelector(`.knob-wrap[data-param="${prm}"]`) ? KIND[prm] : null)).find(Boolean);
      if (!kind) return;
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 400 120');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('class', 'sec-art sec-art-' + kind);
      mod.classList.add('has-art');
      mod.insertBefore(svg, mod.firstChild);
      arts.push({ kind, svg, last: '' });
    });
    function paint() {
      arts.forEach((a) => {
        const key = KEYS[a.kind].map((k) => (knobApi[k] ? n(k).toFixed(3) : engine.params[k])).join('|');
        if (key === a.last) return;
        a.last = key;
        /* v2.71 : le fond coloré de la case est accroché aux courbes : chaque courbe principale est remplie
           jusqu'en bas avec la couleur de la case, donc le fond bouge avec elle (toujours dans la case). */
        const parts = DRAW[a.kind]();
        const gid = 'secFill-' + a.kind;
        const fills = parts.filter(([, o]) => o >= 1).map(([d]) => {
          const x0 = parseFloat(d.slice(1));
          return `<path class="sec-fill" d="${d}V120H${x0}Z" fill="url(#${gid})"/>`;
        }).join('');
        a.svg.innerHTML = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sf-a"/><stop offset="1" class="sf-b"/></linearGradient></defs>`
          + fills + parts.map(([d, o]) => `<path class="sec-line" d="${d}" opacity="${o}"/>`).join('');
      });
    }
    paint();
    /* v2.71 : redessin à chaque image (seulement si un réglage a bougé), pour que le fond suive en douceur
       les potards tournés à la main comme les mouvements enregistrés */
    const loop = () => { requestAnimationFrame(loop); if (!document.hidden) paint(); };
    requestAnimationFrame(loop);
  })();

  /* -----------------------------------------------------------------------
     VOLUME GÉNÉRAL : le bouton de la plaque d'en-tête. Il règle toute la sortie (synthé, boîte à
     rythme, clic), reste hors des presets et de l'export, et se retient d'une fois sur l'autre.
     ----------------------------------------------------------------------- */
  (() => {
    const knob = $('plateVolKnob');
    if (!knob) return;
    const KEY = 'shnopia-ts303-volume';
    const readout = $('plateVolVal');
    let vol = 1;
    try { const saved = parseFloat(localStorage.getItem(KEY)); if (Number.isFinite(saved)) vol = Math.max(0, Math.min(1, saved)); } catch (err) { /* sans importance */ }
    const show = () => {
      const text = Math.round(vol * 100) + '%';
      knob.style.transform = `rotate(${-135 + vol * 270}deg)`;
      knob.setAttribute('aria-valuenow', String(Math.round(vol * 100)));
      knob.setAttribute('aria-valuetext', text);
      readout.textContent = text;
    };
    const set = (v) => {
      v = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
      if (v === vol) return;
      vol = v;
      engine.setVolume(vol);
      show();
      try { localStorage.setItem(KEY, String(vol)); } catch (err) { /* sans importance */ }
    };
    knob.setAttribute('role', 'slider');
    knob.setAttribute('tabindex', '0');
    knob.setAttribute('aria-label', 'Volume général');
    knob.setAttribute('aria-valuemin', '0');
    knob.setAttribute('aria-valuemax', '100');
    knob.setAttribute('aria-orientation', 'vertical');
    knob.title = 'Volume général : glisser vers le haut ou le bas. Double clic : 100 %';
    engine.setVolume(vol);
    show();
    let dragId = null;
    let startY = 0;
    let startVol = 0;
    knob.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      engine.ensureAudio();
      knob.focus({ preventScroll: true });
      dragId = e.pointerId;
      startY = e.clientY;
      startVol = vol;
      try { knob.setPointerCapture(e.pointerId); } catch (err) { /* sans importance */ }
    });
    knob.addEventListener('pointermove', (e) => { if (e.pointerId === dragId) set(startVol + (startY - e.clientY) / 150); });
    const end = (e) => { if (e.pointerId === dragId) dragId = null; };
    knob.addEventListener('pointerup', end);
    knob.addEventListener('pointercancel', end);
    knob.addEventListener('dblclick', () => set(1));
    knob.addEventListener('wheel', (e) => { e.preventDefault(); set(vol + (e.deltaY < 0 ? 0.04 : -0.04)); }, { passive: false });
    knob.addEventListener('keydown', (e) => {
      let d = 0;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') d = 0.01;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') d = -0.01;
      else if (e.key === 'PageUp') d = 0.1;
      else if (e.key === 'PageDown') d = -0.1;
      else if (e.key === 'Home') d = -1;
      else if (e.key === 'End') d = 1;
      else return;
      e.preventDefault();
      set(vol + d);
    });
  })();

  /* -----------------------------------------------------------------------
     INTRO ET PLEIN ÉCRAN : la plaque gravée accueille, un appui ouvre le synthé en plein
     écran ; ensuite, chaque appui sur la plaque du synthé entre ou sort du plein écran.
     ----------------------------------------------------------------------- */
  const intro = $('intro');
  const introPlate = $('introPlate');
  const plate = $('headTitle'); /* le nom du synthé, sur la plaque d'en-tête : plein écran */
  const plateTpl = $(window.TS303_SKIN === 'yenkov' ? 'plateYenkov' : 'plateTs303');
  const root = document.documentElement;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function toggleFullscreen(wanted) {
    const go = wanted === undefined ? !isFull() : wanted;
    try {
      if (go && !isFull()) {
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        // Pas de plein écran sur ce navigateur (iPhone) : on entre simplement dans le synthé
        if (req) { const p = req.call(root); if (p && p.catch) p.catch(() => {}); }
      } else if (!go && isFull()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) { const p = exit.call(document); if (p && p.catch) p.catch(() => {}); }
      }
    } catch (err) { /* plein écran refusé : sans importance */ }
  }
  if (plate) {
    // Même plaque que dans le synthé, avec « Welcome to Shnopia TS 303 » gravé en plus
    introPlate.innerHTML = '<i></i><i></i><i></i><i></i>';
    if (plateTpl) introPlate.appendChild(plateTpl.content.cloneNode(true));
    const dedication = introPlate.querySelector('p');
    if (window.TS303_SKIN === 'yenkov') {
      const welcome = document.createElement('p');
      welcome.className = 'intro-welcome';
      welcome.innerHTML = '<small>Welcome to</small>Shnopia TS 303';
      introPlate.insertBefore(welcome, dedication);
    } else if (dedication) {
      /* Plaque TS303 : le nom y est déjà gravé, en grand sur la page d'accueil */
      dedication.classList.add('intro-welcome');
      dedication.querySelector('small').textContent = 'Welcome to Shnopia';
    }
    plate.setAttribute('role', 'button');
    plate.setAttribute('tabindex', '0');
    plate.setAttribute('title', 'Plein écran : entrer ou sortir');
    plate.setAttribute('aria-label', 'Entrer ou sortir du plein écran');
    plate.addEventListener('click', () => toggleFullscreen());
    plate.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFullscreen(); } });
  }
  function enterSynth() {
    if (intro.classList.contains('gone')) return;
    toggleFullscreen(true);
    engine.ensureAudio(); // ce premier geste débloque aussi le son
    if (studioHooks.autoMidi) studioHooks.autoMidi(); // ... et branche les claviers et contrôleurs MIDI
    intro.classList.add('gone');
    setTimeout(() => { intro.hidden = true; }, 450);
    if (sharedLoop && !engine.isPlaying) startTransport(); // lien de partage : la loop démarre tout de suite
  }
  if (/[?&]nointro\b/.test(window.location.search)) { intro.hidden = true; intro.classList.add('gone'); }
  else {
    intro.addEventListener('click', enterSynth);
    intro.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enterSynth(); } });
  }
})();
