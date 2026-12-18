/* SHNOPIA TS303 — module 06 : boîte à rythme (kick, snare, charley, charley long ; v2.43 : crash, ride, percu)
   Tout est synthétisé, aucun échantillon. Suit le tempo, le swing et le nombre de mesures du séquenceur. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'shnopia-ts303-drums';
  const TRACKS = [
    { id: 'kick', name: 'KICK' },
    { id: 'snare', name: 'SNARE' },
    { id: 'ch', name: 'CHARLEY' },
    { id: 'oh', name: 'CHARLEY LONG' },
    { id: 'crash', name: 'CRASH' },
    { id: 'ride', name: 'RIDE' },
    { id: 'perc', name: 'PERCU' }
  ];
  const NT = TRACKS.length;
  /* 10 banques de 4 rythmes (A, B, C, D). Par rythme : kick, snare, charley, charley long.
     X = accent, x = normal, . = silence */
  const BANKS = {
    techno: ['TECHNO', [
      ['X...X...X...X...', '............X...', 'xx.xxx.xxx.xxx.x', '..X...X...X...X.'],
      ['X...X...X...X...', '....X.......X...', 'x.x.x.x.x.x.x.x.', '..............X.'],
      ['X...X..xX...X...', '....x.......x..x', 'xxxxxxxxxxxxxxxx', '..X...X...X...X.'],
      ['X..xX...X..xX...', '............X...', 'x.xx.xx.x.xx.xx.', '......X.......X.']]],
    trance: ['TRANCE', [
      ['X...X...X...X...', '....X.......X...', 'x..xx..xx..xx..x', '..X...X...X...X.'],
      ['X...X...X...X...', '....X.......X..x', 'xx.xxx.xxx.xxx.x', '..X...X...X...X.'],
      ['X...X...X...X.x.', '....X.......X...', 'xxxxxxxxxxxxxxxx', '..X...X...X...X.'],
      ['X...X...X...X...', '....X..x....X...', 'x...x...x...x...', '..X...X...X...X.']]],
    acid: ['ACID', [
      ['X...X...X..xX...', '....X.......X.x.', 'xx.x.x.xxx.x.x.x', '......X.......X.'],
      ['X...X...X...X...', '....X.......X...', 'x.xxx.xxx.xxx.xx', '..X...X...X...X.'],
      ['X..x..X.X..x..X.', '....X.......X...', 'x.x.x.x.x.x.x.x.', '...........X....'],
      ['X...X..xX...X.x.', '....X..x....X...', 'xxx.xxx.xxx.xxx.', '...X...X...X...X']]],
    hard: ['HARD', [
      ['X..xX...X..xX.x.', '....X.......X...', 'x.x.x.x.x.x.x.x.', '...X.......X....'],
      ['X.X.X.X.X.X.X.X.', '....X.......X...', 'xxxxxxxxxxxxxxxx', '..X...X...X...X.'],
      ['X...X...X...X..x', '....X..X....X..X', 'x.x.x.x.x.x.x.x.', '..X...X...X...X.'],
      ['X..XX..XX..XX..X', '....X.......X...', '..x...x...x...x.', '................']]],
    minimal: ['MINIMAL', [
      ['X...X...X...X...', '....x..x....x...', '..x...x...x...x.', '.............x..'],
      ['X...X...X...X...', '................', 'x..x..x..x..x..x', '................'],
      ['X.....x.X.....x.', '....x.......x...', '..x..x....x..x..', '......x.........'],
      ['X...X...X...X...', '.......x.......x', '.x.x.x.x.x.x.x.x', '..x.......x.....']]],
    electro: ['ELECTRO', [
      ['X.....X...X..X..', '....X.......X...', 'x.xxx.xxx.xxx.xx', '..X.......X.....'],
      ['X..X....X.X.....', '....X.......X...', 'x.x.x.x.x.x.x.x.', '..............X.'],
      ['X.....X..X......', '....X.......X..x', 'xxxxxxxxxxxxxxxx', '................'],
      ['X...X.X...X.X...', '....X.......X...', 'x.xx.xx.x.xx.xx.', '......X.......X.']]],
    breakbeat: ['BREAKBEAT', [
      ['X......X..X.....', '....X..x.x..X...', 'x.x.x.x.x.x.x...', '..............X.'],
      ['X.X.......X..X..', '....X.......X...', 'x.x.x.x.x.x.x.x.', '................'],
      ['X..X..X...X.....', '....X.......X.x.', 'xxxxxxxxxxxxxxxx', '......X.........'],
      ['X.........X.X...', '....X..X.X..X..x', 'x.x.x.x.x.x.x.x.', '..X.......X.....']]],
    house: ['HOUSE', [
      ['X...X...X...X...', '....X.......X...', '................', '..X...X...X...X.'],
      ['X...X...X...X...', '....X.......X...', 'x.xxx.xxx.xxx.xx', '..X...X...X...X.'],
      ['X...X...X...X..x', '....X..x....X...', '.x.x.x.x.x.x.x.x', '..X...X...X...X.'],
      ['X...X...X...X...', '....X.......X.xx', 'xx.xxx.xxx.xxx.x', '..X...X...X...X.']]],
    psy: ['PSY', [
      ['X...X...X...X...', '....X.......X...', '.xxx.xxx.xxx.xxx', '..X...X...X...X.'],
      ['X...X...X...X...', '....X.......X...', '..xx..xx..xx..xx', '..X...X...X...X.'],
      ['X...X...X...X...', '............X...', 'xxxxxxxxxxxxxxxx', '..X...X...X...X.'],
      ['X...X...X...X.X.', '....X.......X...', '.x.x.x.x.x.x.x.x', '..X...X...X...X.']]],
    dub: ['DUB', [
      ['X.....X...X.....', '....X.......X...', 'x.x.x.x.x.x.x.x.', '......X.......X.'],
      ['X.......X.x.....', '............X...', '..x...x...x...x.', '................'],
      ['X...X...X...X...', '............X...', '..x..x....x..x..', '..X.......X.....'],
      ['X..x....X..x....', '....X.......X...', 'x...x...x...x...', '..X...X...X...X.']]]
  };
  /* v2.43 : crash, ride, percu pour chaque banque et chaque rythme (A, B, C, D).
     Le crash marque le 1 ; il tombe aussi tout seul sur le 1 qui suit un break. */
  const EXTRA = {
    techno: [['................', '..x...x...x...x.', '......x.......x.'], ['X...............', 'x.x.x.x.x.x.x.x.', '...x......x.....'], ['................', '..X...X...X...X.', '.x..x..x.x..x...'], ['X...............', 'x.xxx.xxx.xxx.xx', '......x..x....x.']],
    trance: [['X...............', '..x...x...x...x.', '................'], ['................', 'x.x.x.x.x.x.x.x.', '..........x.....'], ['X...............', '..X...X...X...X.', '...x.......x....'], ['X.......X.......', 'x.xxx.xxx.xxx.xx', '......x.......x.']],
    acid: [['................', 'x...x...x...x...', '...x......x.....'], ['X...............', '..x...x...x...x.', '.......x.......x'], ['................', 'x.x.x.x.x.x.x.x.', '..x..x....x..x..'], ['X...............', '..X...X...X...X.', '.x...x.x.x...x..']],
    hard: [['X...............', '..x...x...x...x.', '................'], ['X.......X.......', 'x.x.x.x.x.x.x.x.', '...x.......x....'], ['................', '..X...X...X...X.', '..x...x...x...x.'], ['X...............', 'x.xxx.xxx.xxx.xx', '.x.x.....x.x....']],
    minimal: [['................', '................', '...x......x.....'], ['................', '..x...x...x...x.', '.......x.....x..'], ['................', 'x...x...x...x...', '.x....x...x..x..'], ['X...............', '..x.......x.....', '..x..x.x...x.x..']],
    electro: [['X...............', '................', '......x.......x.'], ['................', 'x.x.x.x.x.x.x.x.', '...x..x....x..x.'], ['X...............', '..x...x...x...x.', '.x.......x......'], ['................', 'x...x...x...x...', '..x.x.....x.x...']],
    breakbeat: [['X...............', 'x.x.x.x.x.x.x.x.', '................'], ['................', 'x...x...x...x...', '...x.......x.x..'], ['X.........X.....', '..x...x...x...x.', '.x..x.....x.....'], ['X...............', 'x.xxx.xxx.xxx.xx', '......x.......xx']],
    house: [['X...............', '..x...x...x...x.', '...x..x....x..x.'], ['................', 'x.x.x.x.x.x.x.x.', '..x...x.x.x...x.'], ['X...............', '..X...X...X...X.', '.x.x..x..x.x..x.'], ['X.......X.......', 'x.xxx.xxx.xxx.xx', '...x..x....x.xx.']],
    psy: [['X...............', '................', '.......x.......x'], ['................', '..x...x...x...x.', '...x......x.....'], ['X...............', 'x.x.x.x.x.x.x.x.', '.x.x.x.x.x.x.x.x'], ['X.......X.......', '..X...X...X...X.', '......x.....x.x.']],
    dub: [['X...............', '..x...x...x...x.', '.......x........'], ['................', 'x.....x...x.....', '...x......x.....'], ['................', 'x.x.x.x.x.x.x.x.', '..x...x..x...x..'], ['X...............', '..x...x...x...x.', '.x...x...x...x..']]
  };
  const parse = (s) => [...s].map((c) => (c === 'X' ? 2 : c === 'x' ? 1 : 0));
  const bankPat = (bank, v) => BANKS[bank][1][v].concat(EXTRA[bank][v]).map(parse);
  /* v2.31 : l'égaliseur de la boîte à rythme à zéro donne déjà BAS +3, MÉDIUM +6, AIGU +6 (ancien réglage d'usine) */
  const EQ_D_BASE = [3, 6, 6];
  const DEFAULTS = () => ({
    on: true, mix: 0.5, bank: 'trance', v: 0, custom: false, brk: 4, pat: bankPat('trance', 0),
    eqS: [0, 0, 0], eqD: [0, 0, 0], eqv: 2,
    fS: 0.75, fD: 0.75, muS: false, muD: false, soS: false, soD: false,
    tr: [
      { tune: 0.55, decay: 0.4, tone: 0.5, level: 0.88, mute: false },
      { tune: 0.4, decay: 0.35, tone: 0.6, level: 0.75, mute: false },
      { tune: 0.5, decay: 0.25, tone: 0.4, level: 0.6, mute: false },
      { tune: 0.5, decay: 0.4, tone: 0.4, level: 0.6, mute: false },
      { tune: 0.5, decay: 0.55, tone: 0.5, level: 0.5, mute: true },
      { tune: 0.5, decay: 0.45, tone: 0.5, level: 0.45, mute: true },
      { tune: 0.5, decay: 0.35, tone: 0.3, level: 0.6, mute: true }
    ],
    rev: 0.33, size: 0.4, trash: 0.1, fuzz: false, comp: 0.38, compOn: false
  });
  const num = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
  /** Ne garde que des valeurs saines (lien partagé, fichier chargé, ancien réglage) */
  function clean(src) {
    const d = DEFAULTS();
    if (!src || typeof src !== 'object') return d;
    d.on = src.on !== false;
    d.mix = num(src.mix, d.mix);
    // Anciens réglages : « style » d'avant les banques
    const bank = BANKS[src.bank] ? src.bank : BANKS[src.style] ? src.style : d.bank;
    d.bank = bank;
    d.v = [0, 1, 2, 3].includes(src.v) ? src.v : 0;
    d.custom = src.custom === true || src.style === 'perso';
    ['fS', 'fD'].forEach((k) => { d[k] = num(src[k], d[k]); });
    ['muS', 'muD', 'soS', 'soD'].forEach((k) => { d[k] = src[k] === true; });
    d.brk = [0, 4, 8, 16].includes(src.brk) ? src.brk : src.brk === false ? 0 : 4; // anciens réglages : oui / non
    if (Array.isArray(src.pat) && src.pat.length >= 4) {
      /* Réglages d'avant la v2.43 (4 pistes) : crash, ride et percu restent muets, le rythme sonne comme avant */
      d.pat = d.pat.map((def, i) => {
        if (i >= src.pat.length) return new Array(16).fill(0);
        const row = src.pat[i];
        const cells = typeof row === 'string' ? [...row].map(Number) : row;
        return Array.isArray(cells) && cells.length === 16 ? cells.map((v) => (v === 1 || v === 2 ? v : 0)) : def;
      });
    }
    if (Array.isArray(src.tr)) {
      d.tr.forEach((t, i) => {
        const s = src.tr[i] || {};
        ['tune', 'decay', 'tone', 'level'].forEach((k) => { t[k] = num(s[k], t[k]); });
        t.mute = s.mute === undefined ? t.mute : !!s.mute; /* v2.44 : crash, ride, percu muets par défaut */
      });
    }
    d.rev = num(src.rev, d.rev);
    d.size = num(src.size, d.size);
    d.trash = num(src.trash, d.trash);
    d.fuzz = !!src.fuzz;
    d.comp = num(src.comp, d.comp);
    d.compOn = !!src.compOn;
    ['eqS', 'eqD'].forEach((k) => {
      if (Array.isArray(src[k])) d[k] = d[k].map((v, i) => (Number.isFinite(src[k][i]) ? Math.max(-12, Math.min(12, Math.round(src[k][i]))) : v));
    });
    /* Réglages d'avant la v2.31 : l'égaliseur de la boîte à rythme était noté en valeur réelle */
    if (src.eqv !== 2 && Array.isArray(src.eqD)) d.eqD = d.eqD.map((v, i) => Math.max(-12, Math.min(12, v - EQ_D_BASE[i])));
    return d;
  }
  let state = DEFAULTS();
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved) state = clean(saved); } catch (e) { /* réglages d'usine */ }
  let persist = true;
  const save = () => { if (persist) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* stockage plein ou privé */ } } };

  /* ----------------------------- Le son ----------------------------- */
  function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const OUT_LEVEL = 0.8;
  class DrumKit {
    constructor(ctx, eng) {
      this.ctx = ctx;
      this.eng = eng;
      const r = rng(303);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const nd = this.noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1;
      this.bus = ctx.createGain();
      this.shaper = ctx.createWaveShaper();
      this.shaper.oversample = '2x';
      this.dry = ctx.createGain();
      this.sendHp = ctx.createBiquadFilter();
      this.sendHp.type = 'highpass';
      this.sendHp.frequency.value = 350; // le kick ne noie pas la reverb
      this.conv = ctx.createConvolver();
      this.wet = ctx.createGain();
      this.comp = ctx.createDynamicsCompressor();
      // Compression légère du bus : l'attaque lente laisse passer le coup du kick et du snare
      this.comp.threshold.value = -8; this.comp.knee.value = 6; this.comp.ratio.value = 4;
      this.comp.attack.value = 0.012; this.comp.release.value = 0.1;
      this.out = ctx.createGain();
      this.out.gain.value = OUT_LEVEL;
      this.bus.connect(this.shaper);
      this.shaper.connect(this.dry);
      this.shaper.connect(this.sendHp);
      this.sendHp.connect(this.conv);
      this.conv.connect(this.wet);
      this.dry.connect(this.comp);
      this.wet.connect(this.comp);
      this.comp.connect(this.out);
      this.out.connect(eng.drumIn);
      this.openHat = null;
      this.sync();
    }
    /** Applique reverb, drive / fuzz et le mix synthé ↔ boîte à rythme */
    sync() {
      const s = state;
      const now = this.ctx.currentTime;
      const a = s.trash;
      const n = 1024;
      const curve = new Float32Array(n);
      const k = s.fuzz ? 2 + a * 60 : 1 + a * 14;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        if (a < 0.005) curve[i] = x;
        else if (s.fuzz) curve[i] = Math.sign(x) * (1 - Math.exp(-k * Math.abs(x + 0.04 * a))) * (1 - 0.25 * a);
        else curve[i] = (Math.tanh(k * x) / Math.tanh(k)) * (1 - 0.3 * a);
      }
      this.shaper.curve = curve;
      const sizeKey = Math.round(s.size * 20);
      if (this.sizeKey !== sizeKey) {
        this.sizeKey = sizeKey;
        const sec = 0.25 + (sizeKey / 20) * 2.75;
        const len = Math.round(sec * this.ctx.sampleRate);
        const ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
          const r = rng(77 + c * 1000 + sizeKey);
          const d = ir.getChannelData(c);
          for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 2.6);
        }
        this.conv.buffer = ir;
      }
      this.wet.gain.setTargetAtTime(s.rev * 0.9, now, 0.02);
      this.dry.gain.setTargetAtTime(1 - s.rev * 0.35, now, 0.02);
      // Mixer : fader de voie (0 dB à 75 %, +5 dB en haut), MUTE / SOLO, puis crossfader façon DJ
      // (aux extrémités une seule voie).
      const fader = (v) => Math.pow(v / 0.75, 2);
      // v2.30 : au centre, le synthé est 6 dB sous la boîte à rythme (l'ancien réglage « trois quarts »).
      const xp = s.mix <= 0.5 ? s.mix * 1.5 : 0.75 + (s.mix - 0.5) * 0.5;
      const xs = (s.muS || (s.soD && !s.soS) ? 0 : 1) * (s.on ? Math.min(1, 2 * (1 - xp)) : 1);
      const xd = (s.muD || (s.soS && !s.soD) ? 0 : 1) * (s.on ? Math.min(1, 2 * xp) : 0);
      // Marge automatique : quand les deux voies jouent ensemble, chacune baisse (jusqu'à -4,4 dB),
      // pour que la somme ne tape pas dans le plafond. Une voie seule garde tout son niveau.
      const room = 1 - 0.4 * Math.min(xs, xd);
      this.eng.synthMix.gain.setTargetAtTime(xs * room * fader(s.fS), now, 0.02);
      this.eng.drumIn.gain.setTargetAtTime(xd * room * fader(s.fD), now, 0.02);
      s.eqS.forEach((db, i) => this.eng.synthEq[i].gain.setTargetAtTime(db, now, 0.02));
      s.eqD.forEach((db, i) => this.eng.drumEq[i].gain.setTargetAtTime(db + EQ_D_BASE[i], now, 0.02));
      // Compresseur du mix : plus on pousse, plus le seuil descend et plus ça écrase.
      // Le navigateur remonte déjà le niveau tout seul : on en retire un peu pour rester au niveau du son non compressé
      const thr = -6 - s.comp * 30;
      const ratio = 2 + s.comp * 10;
      this.eng.mixComp.threshold.setTargetAtTime(thr, now, 0.02);
      this.eng.mixComp.ratio.setTargetAtTime(ratio, now, 0.02);
      const makeup = Math.pow(10, (-1.9 + 10.9 * s.comp) / 20); // mesuré : même niveau moyen avec ou sans compresseur
      this.eng.mixCompOut.gain.setTargetAtTime(s.compOn ? makeup : 0, now, 0.02);
      this.eng.mixDirect.gain.setTargetAtTime(s.compOn ? 0 : 1, now, 0.02);
    }
    _noise(t, dur) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.start(t, (t * 7.13) % 0.9);
      src.stop(t + dur);
      return src;
    }
    _env(peak, t, dec) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      g.connect(this.bus);
      return g;
    }
    hit(track, t, vel) {
      const p = state.tr[track];
      if (p.mute || p.level <= 0) return;
      const ctx = this.ctx;
      const v = vel * p.level;
      if (track === 0) {
        // Kick : une sinus qui plonge vite vers la note, un corps qui tient, un clic pour l'attaque
        const f0 = 35 * Math.pow(2, p.tune * 1.5);
        const dec = 0.1 + p.decay * 0.8;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f0 * (2.2 + p.tone * 6), t);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.25, t + 0.035);
        o.frequency.exponentialRampToValueAtTime(f0, t + 0.13);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(v * 1.15, t + 0.0015);
        g.gain.setTargetAtTime(0.0001, t + 0.03, dec / 4);
        g.connect(this.bus);
        o.connect(g);
        o.start(t); o.stop(t + dec * 1.6 + 0.1);
        if (p.tone > 0.05) {
          const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
          this._noise(t, 0.03).connect(hp); hp.connect(this._env(v * p.tone * 0.5, t, 0.014));
        }
      } else if (track === 1) {
        // Snare : deux partiels pour la peau, du bruit filtré pour le timbre
        const f = 150 * Math.pow(2, p.tune * 1.2);
        const dec = 0.07 + p.decay * 0.45;
        [[1, 'triangle', 0.55], [1.83, 'sine', 0.3]].forEach(([ratio, type, lvl]) => {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.setValueAtTime(f * ratio * 1.5, t);
          o.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.025);
          o.connect(this._env(v * lvl * (1 - p.tone * 0.5), t, Math.min(dec, 0.14)));
          o.start(t); o.stop(t + 0.2);
        });
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1100 + p.tone * 2600;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000 + p.tone * 5000;
        this._noise(t, dec + 0.02).connect(hp); hp.connect(lp); lp.connect(this._env(v * (0.55 + 0.4 * p.tone), t, dec));
      } else if (track === 4 || track === 5) {
        // v2.43 Crash / Ride : six carrés désaccordés (le métal) + bruit filtré ; la ride a une cloche et moins de souffle
        const crash = track === 4;
        const dec = crash ? 0.6 + p.decay * 3 : 0.25 + p.decay * 1.6;
        const base = (crash ? 340 : 420) * Math.pow(2, (p.tune - 0.5) * 1.2);
        const bp = ctx.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = crash ? 3000 + p.tone * 3000 : 5000 + p.tone * 3000;
        const metal = ctx.createGain(); metal.gain.value = crash ? 0.22 : 0.3;
        metal.connect(bp);
        [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].forEach((ratio) => {
          const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = base * ratio * 2.4;
          o.connect(metal); o.start(t); o.stop(t + dec + 0.05);
        });
        bp.connect(this._env(v * (crash ? 0.42 : 0.3), t, dec));
        const nh = ctx.createBiquadFilter(); nh.type = 'highpass'; nh.frequency.value = crash ? 2500 + p.tone * 4000 : 7000;
        this._noise(t, dec + 0.05).connect(nh);
        nh.connect(this._env(v * (crash ? 0.38 : 0.08 + p.tone * 0.1), t, crash ? dec * 0.85 : dec * 0.4));
        if (!crash) { // la cloche de la ride
          const bell = ctx.createOscillator(); bell.type = 'triangle'; bell.frequency.value = base * 5.2;
          bell.connect(this._env(v * (0.08 + p.tone * 0.12), t, Math.min(dec, 0.5))); bell.start(t); bell.stop(t + dec);
        }
      } else if (track === 6) {
        // v2.43 Percu : une conga (sinus qui tombe sur sa note) ; COULEUR ajoute une cloche métallique (cowbell)
        const f = 180 * Math.pow(2, (p.tune - 0.5) * 2);
        const dec = 0.06 + p.decay * 0.5;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f * 1.6, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
        o.connect(this._env(v * 0.8 * (1 - p.tone * 0.6), t, dec)); o.start(t); o.stop(t + dec + 0.05);
        const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = f * 8; hp.Q.value = 1.2;
        this._noise(t, 0.02).connect(hp); hp.connect(this._env(v * 0.25, t, 0.012));
        if (p.tone > 0.05) {
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 4.4; bp.Q.value = 3;
          [f * 3, f * 4.48].forEach((fr) => { const c = ctx.createOscillator(); c.type = 'square'; c.frequency.value = fr; c.connect(bp); c.start(t); c.stop(t + dec + 0.05); });
          bp.connect(this._env(v * p.tone * 0.5, t, dec * 0.8));
        }
      } else {
        const open = track === 3;
        const dec = open ? 0.1 + p.decay * 1.3 : 0.015 + p.decay * 0.2;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4000 + p.tune * 7000; hp.Q.value = 0.8;
        const g = this._env(v * 0.5, t, dec);
        hp.connect(g);
        this._noise(t, dec + 0.02).connect(hp);
        if (p.tone > 0.03) { // grain métallique
          const mg = ctx.createGain(); mg.gain.value = p.tone * 0.5; mg.connect(hp);
          const base = 300 * Math.pow(2, p.tune);
          [2, 3.03, 4.16, 5.43].forEach((ratio) => {
            const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = base * ratio * 2;
            o.connect(mg); o.start(t); o.stop(t + dec + 0.02);
          });
        }
        // Le charley court coupe le charley long, comme sur une vraie charleston
        if (this.openHat) { try { this.openHat.gain.cancelScheduledValues(t); this.openHat.gain.setTargetAtTime(0.0001, t, 0.008); } catch (e) { /* déjà fini */ } }
        this.openHat = open ? g : null;
      }
    }
    /** Joue le pas `pos` de la boucle. `bar` = numéro de mesure qui sert à placer le break. */
    step(pos, t, bar) {
      if (!state.on) return false;
      const s = pos % 16;
      const every = state.brk; // un break toutes les 4, 8 ou 16 mesures ; 0 = jamais
      const isBreak = every > 0 && bar % every === every - 1;
      const hits = state.pat.map((row) => row[s]);
      /* v2.43 : crash automatique sur le 1 qui suit un break */
      if (every > 0 && s === 0 && bar > 0 && bar % every === 0) hits[4] = 2;
      // Après chaque break, la rythmique change : charley, puis snare, puis les deux, puis retour au rythme de base
      const section = every > 0 ? Math.floor(bar / every) % 4 : 0;
      if (section === 1 || section === 3) {
        const full = state.pat[2].filter((v) => v).length >= 12;
        if (full) { if (s % 2 === 1) hits[2] = 0; } // charley déjà en doubles croches : on l'aère
        else if (!hits[2] && !hits[3] && s % 2 === 1) hits[2] = 1; // sinon on le resserre
      }
      if (section === 2 || section === 3) {
        const empty = !state.pat[1].some((v) => v);
        if (empty) { if (s === 4 || s === 12) hits[1] = 2; } // pas de snare : on en pose un sur les temps 2 et 4
        else if (!hits[1] && (s === 7 || s === 15)) hits[1] = 1; // sinon deux notes fantômes
      }
      if (isBreak && s >= 8) {
        const variant = Math.floor(bar / every) % 3;
        const i = s - 8;
        hits[4] = 0; hits[5] = 0; // pas de cymbale pendant le break
        if (variant === 0) { // roulement de snare
          hits[0] = 0; hits[3] = 0;
          hits[1] = [8, 10, 12, 13, 14, 15].includes(s) ? 0.5 + i * 0.07 : 0;
        } else if (variant === 1) { // le vide, puis deux coups
          hits[0] = 0; hits[3] = 0;
          hits[2] = s < 14 && s % 2 === 0 ? 1 : 0;
          hits[1] = s >= 14 ? 2 : 0;
        } else { // roulement de kick
          hits[0] = [8, 10, 12, 14, 15].includes(s) ? 2 : 0;
          hits[1] = s === 12 || s === 14 ? 2 : 0;
          hits[3] = s === 14 ? 2 : 0;
        }
      }
      if (hits[3]) hits[2] = 0;
      hits.forEach((h, tr) => {
        if (!h) return;
        this.hit(tr, t, h === 2 ? 1 : h === 1 ? 0.62 : h);
      });
      return isBreak;
    }
  }

  let live = null;
  function kit() {
    if (!engine.ctx || !engine.drumIn) return null;
    if (!live || live.ctx !== engine.ctx) live = new DrumKit(engine.ctx, engine);
    return live;
  }
  const sync = () => { const k = kit(); if (k) k.sync(); };
  document.addEventListener('pointerup', () => { if (!live) kit(); });

  /* Breaks et changements de rythmique se comptent en mesures jouées depuis PLAY,
     pour que ça évolue même sur une boucle d'une mesure. À l'export, on compte dans la boucle. */
  let played = 0;
  let lastTime = -10;
  const breakFlags = {};
  studioHooks.drums = (loopPos, time) => {
    const k = kit();
    if (!k) return;
    if (time < lastTime || time - lastTime > 1.5) played = 0;
    else if (loopPos % 16 === 0) played += 1;
    lastTime = time;
    breakFlags[loopPos] = k.step(loopPos, time, played);
  };

  /* ----------------------------- La façade ----------------------------- */
  const root = $('drumModule');
  const SLIDERS = [['tune', 'TONALITÉ'], ['decay', 'DECAY'], ['tone', 'COULEUR'], ['level', 'VOLUME']];
  function render() {
    const pct = (v) => Math.round(v * 100);
    $('drumRows').innerHTML = TRACKS.map((trk, t) => `
      <div class="dr-row${state.tr[t].mute ? ' muted' : ''}" data-track="${t}">
        <div class="dr-head">
          <button type="button" class="dr-name" data-hit="${t}" title="Écouter ce son">${trk.name}</button>
          <button type="button" class="dr-mute${state.tr[t].mute ? ' on' : ''}" data-mute="${t}" aria-pressed="${state.tr[t].mute}">MUET</button>
        </div>
        <div class="dr-pads">${state.pat[t].map((v, s) =>
          `<button type="button" class="dr-pad v${v}${s % 4 === 0 ? ' beat' : ''}" data-pad="${t}:${s}" aria-label="${trk.name} pas ${s + 1}"></button>`).join('')}</div>
        <div class="dr-sliders">${SLIDERS.map(([k, label]) =>
          `<label class="dr-sl"><span>${label} <b>${pct(state.tr[t][k])}</b></span><input type="range" min="0" max="100" value="${pct(state.tr[t][k])}" data-tr="${t}:${k}"></label>`).join('')}</div>
      </div>`).join('');
    $('drumOn').classList.toggle('on', state.on);
    $('drumOn').setAttribute('aria-pressed', state.on);
    $('drumBreak').classList.toggle('on', state.brk > 0);
    $('drumBreak').textContent = state.brk ? `BREAK / ${state.brk}` : 'BREAK OFF';
    $('drumFuzz').textContent = state.fuzz ? 'FUZZ' : 'DRIVE';
    $('drumFuzz').classList.toggle('on', state.fuzz);
    $('drumBank').value = state.bank;
    document.querySelectorAll('[data-var]').forEach((el) => el.classList.toggle('on', !state.custom && +el.dataset.var === state.v));
    $('drumCustom').hidden = !state.custom;
    [['fS', 'fadS'], ['fD', 'fadD']].forEach(([k, id]) => { $(id).value = pct(state[k]); $(id + 'Val').textContent = faderDb(state[k]); });
    ['muS', 'muD', 'soS', 'soD'].forEach((k) => { const el = document.querySelector(`[data-mx="${k}"]`); el.classList.toggle('on', state[k]); el.setAttribute('aria-pressed', state[k]); });
    root.classList.toggle('off', !state.on);
    [['drumRev', 'rev'], ['drumSize', 'size'], ['drumTrash', 'trash']].forEach(([id, k]) => {
      $(id).value = pct(state[k]);
      $(id).previousElementSibling.querySelector('b').textContent = pct(state[k]);
    });
    $('mixSlider').value = pct(state.mix);
    document.querySelectorAll('[data-eq]').forEach((el) => {
      const [k, i] = el.dataset.eq.split(':');
      el.value = state[k][+i];
      el.previousElementSibling.querySelector('b').textContent = (state[k][+i] > 0 ? '+' : '') + state[k][+i];
    });
    $('compOn').classList.toggle('on', state.compOn);
    $('compOn').setAttribute('aria-pressed', state.compOn);
    $('compOn').textContent = state.compOn ? 'COMP ON' : 'COMP OFF';
    $('compSlider').value = pct(state.comp);
    $('compVal').textContent = pct(state.comp);
    $('compSlider').closest('.dr-sl').style.opacity = state.compOn ? 1 : 0.45;
    mixLabel();
  }
  const faderDb = (v) => (v <= 0.005 ? '-∞' : ((d) => (d > 0 ? '+' : '') + d.toFixed(1))(40 * Math.log10(v / 0.75)));
  function mixLabel() {
    const m = state.mix;
    $('mixSynth').style.opacity = 0.35 + 0.65 * Math.min(1, 2 * (1 - m));
    $('mixDrums').style.opacity = 0.35 + 0.65 * Math.min(1, 2 * m);
  }
  $('drumBank').innerHTML = Object.keys(BANKS).map((id, i) => `<option value="${id}">${String(i + 1).padStart(2, '0')} ${BANKS[id][0]}</option>`).join('');

  root.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    engine.ensureAudio();
    if (t.dataset.pad) {
      const [tr, s] = t.dataset.pad.split(':').map(Number);
      const v = (state.pat[tr][s] + 1) % 3; // éteint → normal → accent
      state.pat[tr][s] = v;
      state.custom = true;
      t.className = `dr-pad v${v}${s % 4 === 0 ? ' beat' : ''}`;
      $('drumCustom').hidden = false;
      document.querySelectorAll('[data-var]').forEach((el) => el.classList.remove('on'));
      const k = kit();
      if (v && k && !engine.isPlaying) k.hit(tr, k.ctx.currentTime + 0.01, v === 2 ? 1 : 0.62);
    } else if (t.dataset.hit) {
      const k = kit();
      if (k) { const m = state.tr[+t.dataset.hit].mute; state.tr[+t.dataset.hit].mute = false; k.hit(+t.dataset.hit, k.ctx.currentTime + 0.01, 1); state.tr[+t.dataset.hit].mute = m; }
      return;
    } else if (t.dataset.mute) {
      state.tr[+t.dataset.mute].mute = !state.tr[+t.dataset.mute].mute;
      render();
    } else if (t.id === 'drumOn') { state.on = !state.on; render(); sync(); }
    else if (t.id === 'drumBreak') { state.brk = { 4: 8, 8: 16, 16: 0, 0: 4 }[state.brk]; render(); } // 4 → 8 → 16 → coupé
    else if (t.id === 'drumFuzz') { state.fuzz = !state.fuzz; render(); sync(); }
    else if (t.id === 'drumClear') { state.pat = state.pat.map(() => new Array(16).fill(0)); state.custom = true; render(); }
    else if (t.dataset.var) { state.v = +t.dataset.var; state.custom = false; state.pat = bankPat(state.bank, state.v); render(); }
    else return;
    persist = true;
    save();
  });
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.type !== 'range') return;
    const v = t.value / 100;
    if (t.dataset.tr) { const [tr, k] = t.dataset.tr.split(':'); state.tr[+tr][k] = v; }
    else if (t.id === 'drumRev') state.rev = v;
    else if (t.id === 'drumSize') state.size = v;
    else if (t.id === 'drumTrash') state.trash = v;
    t.previousElementSibling.querySelector('b').textContent = t.value;
    sync();
    persist = true;
    save();
  });
  $('drumBank').addEventListener('change', (e) => {
    if (BANKS[e.target.value]) { state.bank = e.target.value; state.custom = false; state.pat = bankPat(state.bank, state.v); }
    render();
    persist = true;
    save();
  });
  // Mixer : faders de voie, MUTE, SOLO
  [['fS', 'fadS'], ['fD', 'fadD']].forEach(([k, id]) => {
    const set = (v) => { state[k] = v; $(id).value = Math.round(v * 100); $(id + 'Val').textContent = faderDb(v); sync(); persist = true; save(); };
    $(id).addEventListener('input', () => set($(id).value / 100));
    $(id).addEventListener('dblclick', () => set(0.75)); // double appui : retour à 0 dB
  });
  document.querySelectorAll('[data-mx]').forEach((el) => el.addEventListener('click', () => {
    engine.ensureAudio();
    state[el.dataset.mx] = !state[el.dataset.mx];
    render(); sync(); persist = true; save();
  }));
  /* Vumètres : crête de chaque voie et du master, en dB (-48 à 0), et réduction du compresseur */
  const meterBuf = new Float32Array(256);
  const meters = [['synthMeter', 'vuS'], ['drumMeter', 'vuD'], ['analyser', 'vuM']].map(([node, id]) => ({ node, el: $(id), lv: 0 }));
  function drawMeters() {
    requestAnimationFrame(drawMeters);
    if (document.hidden || !engine.ctx || !engine.synthMeter) return;
    meters.forEach((m) => {
      engine[m.node].getFloatTimeDomainData(meterBuf);
      let pk = 0;
      for (let i = 0; i < 256; i++) { const a = Math.abs(meterBuf[i]); if (a > pk) pk = a; }
      const lv = pk < 0.004 ? 0 : Math.max(0, Math.min(1, (20 * Math.log10(pk) + 48) / 48));
      m.lv = lv > m.lv ? lv : Math.max(lv, m.lv - 0.03);
      const shown = Math.round(m.lv * 100);
      if (shown !== m.shown) { m.shown = shown; m.el.style.setProperty('--lv', `${100 - shown}%`); m.el.classList.toggle('hot', m.lv > 0.96); }
    });
    const gr = state.compOn ? Math.round(engine.mixComp.reduction) : 0;
    if (gr !== drawMeters.gr) { drawMeters.gr = gr; $('compGr').textContent = state.compOn ? `${gr} dB` : '—'; }
  }
  requestAnimationFrame(drawMeters);
  $('mixSlider').addEventListener('input', (e) => { state.mix = e.target.value / 100; mixLabel(); sync(); persist = true; save(); });
  $('compOn').addEventListener('click', () => { engine.ensureAudio(); state.compOn = !state.compOn; render(); sync(); persist = true; save(); });
  $('compSlider').addEventListener('input', (e) => { state.comp = e.target.value / 100; $('compVal').textContent = e.target.value; sync(); persist = true; save(); });
  document.querySelectorAll('[data-eq]').forEach((el) => {
    const set = (v) => {
      const [k, i] = el.dataset.eq.split(':');
      state[k][+i] = v;
      el.value = v;
      el.previousElementSibling.querySelector('b').textContent = (v > 0 ? '+' : '') + v;
      sync(); persist = true; save();
    };
    el.addEventListener('input', () => set(Math.round(+el.value)));
    el.addEventListener('dblclick', () => set(0)); // double appui : retour à plat
  });
  $('mixSlider').addEventListener('dblclick', () => { state.mix = 0.5; render(); sync(); save(); });

  let nowCol = -1;
  function visual(loopPos) {
    const col = state.on ? loopPos % 16 : -1;
    if (col !== nowCol) {
      root.querySelectorAll('.dr-pad.now').forEach((p) => p.classList.remove('now'));
      if (col >= 0) root.querySelectorAll(`.dr-pad:nth-child(${col + 1})`).forEach((p) => p.classList.add('now'));
      nowCol = col;
    }
    $('drumBreak').classList.toggle('live', !!breakFlags[loopPos] && state.on);
  }
  function stopVisual() { nowCol = -1; root.querySelectorAll('.dr-pad.now').forEach((p) => p.classList.remove('now')); $('drumBreak').classList.remove('live'); }

  setInterval(() => { if (!engine.isPlaying && nowCol >= 0) stopVisual(); }, 300);

  window.Drums = {
    /** v2.47 : SYNC, le preset part sur ce « 1 » : les breaks recomptent depuis cette mesure */
    restartBars: () => { played = -1; },
    visual,
    stopVisual,
    /** Réglages complets, pour le lien de partage et le fichier */
    get: () => Object.assign({}, state, { eqS: state.eqS.slice(), eqD: state.eqD.slice(), pat: state.pat.map((r) => r.join('')), tr: state.tr.map((t) => Object.assign({}, t)) }),
    /** Sans réglages (ancien lien, ancien fichier) : boîte à rythme coupée, pour retrouver le même son */
    set: (d) => {
      if (d) { state = clean(d); persist = true; save(); } else { state.on = false; state.compOn = false; state.eqS = [0, 0, 0]; persist = false; }
      render();
      sync();
    },
    /** Export WAV : une boîte à rythme branchée sur le moteur hors ligne */
    offline: (eng) => {
      const k = new DrumKit(eng.ctx, eng);
      return { step: (pos, t) => k.step(pos, t, Math.floor(pos / 16)) };
    },
    BANKS
  };
  render();
})();
