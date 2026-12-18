/* SHNOPIA TS303 — v2.45 : les curseurs du MIXER et de la BOÎTE À RYTHME deviennent des potards,
   au même dessin que ceux du synthé. Le curseur d'origine reste caché dessous : c'est lui qui garde
   la valeur et prévient le reste du code (événements input / dblclick), rien d'autre ne change. */
(() => {
  'use strict';
  const RANGE = 130; // pixels de glisser pour toute la course, comme les potards du synthé
  const all = new Set();
  const norm = (inp) => { const lo = +inp.min || 0, hi = +inp.max || 100; return hi > lo ? (+inp.value - lo) / (hi - lo) : 0; };
  function draw(inp) {
    const k = inp._knob;
    if (!k) return;
    const n = Math.max(0, Math.min(1, norm(inp)));
    if (k.last === n) return;
    k.last = n;
    k.body.style.transform = `rotate(${-135 + n * 270}deg)`;
    k.ring.style.setProperty('--rk', n);
  }
  function setNorm(inp, n) {
    const lo = +inp.min || 0, hi = +inp.max || 100, st = +inp.step || 1;
    const v = Math.max(lo, Math.min(hi, lo + Math.round((Math.max(0, Math.min(1, n)) * (hi - lo)) / st) * st));
    if (String(v) === inp.value) return;
    inp.value = v;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    draw(inp);
  }
  function knobify(inp) {
    if (inp._knob || inp.type !== 'range') return;
    const label = inp.closest('.dr-sl');
    if (!label) return;
    const ring = document.createElement('div');
    ring.className = 'knob-dial-ring rk-ring';
    ring.innerHTML = '<div class="knob-body"><div class="knob-cap"><div class="knob-indicator"></div></div></div>';
    label.classList.add('rk');
    label.insertBefore(ring, label.firstChild);
    inp.classList.add('rk-input');
    inp._knob = { ring, body: ring.firstChild, last: -1 };
    let start = null;
    ring.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (typeof engine !== 'undefined' && engine.ensureAudio) engine.ensureAudio();
      start = { y: e.clientY, n: norm(inp) };
      ring.setPointerCapture(e.pointerId);
      ring.classList.add('rk-on');
    });
    ring.addEventListener('pointermove', (e) => { if (start) setNorm(inp, start.n + (start.y - e.clientY) / RANGE); });
    const end = () => { start = null; ring.classList.remove('rk-on'); };
    ring.addEventListener('pointerup', end);
    ring.addEventListener('pointercancel', end);
    ring.addEventListener('dblclick', () => { inp.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); setTimeout(() => draw(inp), 0); });
    ring.addEventListener('wheel', (e) => { e.preventDefault(); setNorm(inp, norm(inp) - Math.sign(e.deltaY) * 0.02); }, { passive: false });
    inp.addEventListener('input', () => draw(inp));
    all.add(inp);
    draw(inp);
  }
  const scan = () => document.querySelectorAll('#mixer .dr-sl input[type=range], #drumModule .dr-sl input[type=range]').forEach(knobify);
  scan();
  /* la boîte à rythme refait ses pistes à chaque changement : on transforme les nouveaux curseurs */
  const rows = document.getElementById('drumRows');
  if (rows) new MutationObserver(scan).observe(rows, { childList: true });
  /* valeurs changées par le code (preset, lien, fichier) : le potard suit */
  setInterval(() => { all.forEach((inp) => { if (!inp.isConnected) all.delete(inp); else draw(inp); }); }, 120);
})();
