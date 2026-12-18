/* =========================================================================
   PRESETS D'USINE : 276 presets animés, fabriqués à partir de schémas courants
   de la trance et de la techno (basse à contretemps, basse roulante, arpèges,
   3-3-2, lignes hypnotiques, longues ouvertures de filtre...).
   Chaque preset est décrit par une recette et un numéro : il est construit au
   moment où on le charge, toujours à l'identique.
   ========================================================================= */
const FACTORY_PRESETS = (() => {
  // Tirage au sort reproductible : même numéro, même preset
  function rngFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const between = (r, lo, hi) => lo + (hi - lo) * r();
  const round = (v, step) => Math.round(v / step) * step;

  const SCALES = {
    min: [0, 2, 3, 5, 7, 8, 10],
    harm: [0, 2, 3, 5, 7, 8, 11],
    phr: [0, 1, 3, 5, 7, 8, 10],
    phd: [0, 1, 4, 5, 7, 8, 10],
    dor: [0, 2, 3, 5, 7, 9, 10],
    pen: [0, 3, 5, 7, 10],
    blu: [0, 3, 5, 6, 7, 10]
  };

  /* ----- Schémas de pas : 16 cases [demi-tons au-dessus de la tonique, octave, gate, accent, slide] ----- */
  const G = 1, A = 2, S = 4;
  const st = (semi, oct, flags) => ({ semi, oct, flags });
  const rest = () => st(0, 0, 0);
  const PATTERNS = {
    // Basse à contretemps (trance) : la note tombe entre les temps
    offbeat(r, sc) {
      const dbl = r() < 0.45;
      const lift = pick(r, [sc[2], sc[4], sc[sc.length - 1], 12]);
      return Array.from({ length: 16 }, (_, i) => {
        const beat = i % 4;
        if (beat === 2) return st(i >= 12 && r() < 0.6 ? lift : 0, 0, G | A);
        if (beat === 3 && dbl) return st(0, 0, G);
        return rest();
      });
    },
    // Basse roulante : trois doubles croches après chaque temps
    rolling(r, sc) {
      const top = pick(r, [sc[1], sc[2], sc[4], 12]);
      return Array.from({ length: 16 }, (_, i) => {
        const beat = i % 4;
        if (beat === 0) return rest();
        const last = i === 15 || (i === 7 && r() < 0.4);
        return st(last ? top : 0, last && top === 12 ? 0 : -1, G | (beat === 1 ? A : 0));
      });
    },
    // Galop : croche, deux doubles
    gallop(r, sc) {
      const up = pick(r, [12, sc[4], sc[2]]);
      return Array.from({ length: 16 }, (_, i) => {
        const beat = i % 4;
        if (beat === 1) return rest();
        return st(beat === 3 && r() < 0.35 ? up : 0, beat === 0 ? -1 : 0, G | (beat === 0 ? A : 0));
      });
    },
    // Doubles croches continues, accents en 3-3-2
    sixteenth(r, sc) {
      const acc = [0, 3, 6, 8, 11, 14];
      const hop = pick(r, [12, sc[4], sc[3]]);
      return Array.from({ length: 16 }, (_, i) => {
        const on = acc.includes(i);
        return st(on && i > 0 && r() < 0.5 ? hop : 0, 0, G | (on ? A : 0) | (r() < 0.12 ? S : 0));
      });
    },
    // 3-3-2 : le balancement de la techno
    tresillo(r, sc) {
      const hits = [0, 3, 6, 8, 11, 14];
      const notes = [0, pick(r, [sc[2], sc[4]]), pick(r, [sc[1], sc[3], 12])];
      return Array.from({ length: 16 }, (_, i) => {
        if (hits.includes(i)) return st(notes[hits.indexOf(i) % 3 === 2 ? 2 : hits.indexOf(i) % 2], 0, G | (i % 8 === 0 ? A : 0) | (r() < 0.2 ? S : 0));
        return r() < 0.12 ? st(0, -1, G) : rest();
      });
    },
    // Arpège montant
    arpUp(r, sc) {
      const chord = [0, sc[2], sc[4], 12, 12 + sc[2]].slice(0, pick(r, [3, 4, 4, 5]));
      const eighths = r() < 0.25;
      return Array.from({ length: 16 }, (_, i) => {
        if (eighths && i % 2 === 1) return rest();
        const n = chord[(eighths ? i / 2 : i) % chord.length];
        return st(n % 12, Math.floor(n / 12), G | (i % 4 === 0 ? A : 0));
      });
    },
    // Arpège qui monte puis redescend
    arpUpDown(r, sc) {
      const up = [0, sc[2], sc[4], 12];
      const seq = up.concat([sc[4], sc[2]]);
      return Array.from({ length: 16 }, (_, i) => {
        const n = seq[i % seq.length];
        return st(n % 12, Math.floor(n / 12), G | (i % 6 === 0 ? A : 0) | (r() < 0.1 ? S : 0));
      });
    },
    // Pédale : la tonique alterne avec un petit motif
    pedal(r, sc) {
      const motif = [pick(r, sc), pick(r, sc), pick(r, sc), pick(r, [sc[4], 12])];
      return Array.from({ length: 16 }, (_, i) => {
        if (i % 2 === 0) return st(0, 0, G | (i % 8 === 0 ? A : 0));
        return st(motif[Math.floor(i / 2) % 4], r() < 0.3 ? 1 : 0, G | (i % 4 === 3 ? A : 0));
      });
    },
    // Rebond d'octave
    octave(r) {
      const eighths = r() < 0.4;
      return Array.from({ length: 16 }, (_, i) => {
        if (eighths && i % 2 === 1) return rest();
        const hi = eighths ? (i / 2) % 2 === 1 : i % 2 === 1;
        return st(0, hi ? 0 : -1, G | (hi ? 0 : A) | (!hi && r() < 0.2 ? S : 0));
      });
    },
    // Ligne acid : notes de la gamme, slides et accents
    acid(r, sc) {
      return Array.from({ length: 16 }, (_, i) => {
        const down = i % 4 === 0;
        if (!down && r() > 0.8) return rest();
        const o = r();
        const semi = down && r() < 0.6 ? 0 : pick(r, sc);
        return st(semi, o < 0.22 ? -1 : o > 0.74 ? 1 : 0, G | (down || r() > 0.66 ? A : 0) | (r() > 0.66 ? S : 0));
      });
    },
    // Minimal : quelques notes, beaucoup d'air
    minimal(r, sc) {
      const pool = [0, 3, 6, 7, 10, 11, 14];
      const hits = [0];
      const n = 2 + Math.floor(r() * 3);
      while (hits.length < n + 1) { const p = pick(r, pool); if (!hits.includes(p)) hits.push(p); }
      const other = pick(r, [sc[1], sc[2], sc[sc.length - 1]]);
      return Array.from({ length: 16 }, (_, i) => {
        if (!hits.includes(i)) return rest();
        return st(i > 8 && r() < 0.5 ? other : 0, 0, G | (i === 0 ? A : 0) | (r() < 0.3 ? S : 0));
      });
    },
    // Question / réponse : la seconde moitié reprend la première et change la fin
    callResp(r, sc) {
      const half = Array.from({ length: 8 }, (_, i) => {
        if (i !== 0 && r() < 0.3) return rest();
        return st(i === 0 ? 0 : pick(r, sc), r() < 0.2 ? 1 : 0, G | (i % 4 === 0 ? A : 0) | (r() < 0.25 ? S : 0));
      });
      const second = half.map((x) => Object.assign({}, x));
      second[6] = st(pick(r, sc), 0, G | A);
      second[7] = st(pick(r, [sc[4], 12, sc[2]]) % 12, 1, G | S);
      return half.concat(second);
    }
  };

  /* ----- Mouvements de potards : formes sur toute la boucle (u = 0..1) ----- */
  const SHAPES = {
    rise: (t) => t,
    fall: (t) => 1 - t,
    tri: (t) => 1 - Math.abs(2 * t - 1),
    sine: (t, ctx) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t * ctx.cycles),
    riseDrop: (t) => (t < 0.875 ? t / 0.875 : 1 - (t - 0.875) / 0.125),   // montée puis retombée (build-up)
    sawBar: (t, ctx) => (t * ctx.bars) % 1,
    pump: (t, ctx) => 0.25 + 0.75 * (((t * ctx.bars * 4) % 1) * (0.4 + 0.6 * t)), // pompe à chaque temps, de plus en plus ouverte
    stairs: (t, ctx) => Math.floor(t * ctx.bars) / Math.max(1, ctx.bars - 1),
    walk: (t, ctx) => { const x = t * (ctx.walk.length - 1); const i = Math.floor(x); const f = x - i; return ctx.walk[i] * (1 - f) + ctx.walk[Math.min(ctx.walk.length - 1, i + 1)] * f; },
    hold: () => 0.5
  };

  /* ----- Familles : tempos, gammes, schémas et couleurs propres à chaque style ----- */
  const FAMILIES = [
    { id: 'TRANCE', count: 60, bpm: [134, 142], swing: [0, 4], bars: [8, 8, 16], scales: ['min', 'harm', 'min', 'phr'],
      patterns: ['offbeat', 'offbeat', 'rolling', 'arpUp', 'arpUp', 'arpUpDown', 'pedal', 'octave'],
      wave: ['sawtooth', 'sawtooth', 'sawtooth', 'square'], drive: ['soft', 'tube', 'cubic'], driveAmt: [0.18, 0.36],
      delay: ['tape', 'digital', 'triplet', 'bright'], delayMix: [0.22, 0.4], delayFb: [0.38, 0.55],
      cut: [140, 420, 1800, 4200], res: [5, 9, 11, 16], env: [800, 1600, 2600, 4200], decay: [0.18, 0.42], glide: [0.04, 0.08], sub: [0.25, 0.5],
      moves: ['rise', 'riseDrop', 'tri', 'sine', 'riseDrop'] },
    { id: 'PSY', count: 36, bpm: [140, 148], swing: [0, 0], bars: [8, 8, 16], scales: ['phr', 'phd', 'harm'],
      patterns: ['rolling', 'rolling', 'gallop', 'sixteenth'],
      wave: ['sawtooth'], drive: ['diode', 'hard', 'tube'], driveAmt: [0.3, 0.5],
      delay: ['slap', 'double', 'tape'], delayMix: [0.1, 0.24], delayFb: [0.2, 0.4],
      cut: [200, 500, 1400, 3200], res: [7, 11, 12, 17], env: [1400, 2400, 3000, 4600], decay: [0.1, 0.2], glide: [0.03, 0.06], sub: [0.2, 0.4],
      moves: ['pump', 'rise', 'riseDrop', 'pump'] },
    { id: 'TECHNO', count: 60, bpm: [126, 134], swing: [0, 10], bars: [8, 16, 16, 32], scales: ['min', 'phr', 'pen', 'min'],
      patterns: ['tresillo', 'tresillo', 'minimal', 'sixteenth', 'callResp', 'octave', 'pedal'],
      wave: ['sawtooth', 'square', 'sawtooth'], drive: ['tube', 'cubic', 'hard', 'soft'], driveAmt: [0.24, 0.46],
      delay: ['tape', 'dark', 'wow', 'dub'], delayMix: [0.16, 0.34], delayFb: [0.35, 0.55],
      cut: [110, 360, 1200, 3600], res: [7, 11, 12, 18], env: [600, 1500, 2200, 4000], decay: [0.16, 0.5], glide: [0.05, 0.1], sub: [0.35, 0.65],
      moves: ['rise', 'walk', 'stairs', 'riseDrop', 'tri'] },
    { id: 'ACID', count: 40, bpm: [124, 140], swing: [0, 14], bars: [4, 8, 8], scales: ['phr', 'phd', 'blu', 'min'],
      patterns: ['acid', 'acid', 'acid', 'callResp', 'sixteenth'],
      wave: ['sawtooth', 'sawtooth', 'square'], drive: ['diode', 'fuzz', 'soft', 'fold', 'tube'], driveAmt: [0.22, 0.5],
      delay: ['tape', 'bright', 'triplet'], delayMix: [0.16, 0.3], delayFb: [0.3, 0.5],
      cut: [180, 520, 1800, 4800], res: [11, 15, 15, 20], env: [1800, 2800, 3400, 5000], decay: [0.14, 0.4], glide: [0.05, 0.1], sub: [0.2, 0.45],
      moves: ['walk', 'tri', 'sawBar', 'sine', 'riseDrop'] },
    { id: 'DUB', count: 28, bpm: [116, 124], swing: [8, 20], bars: [8, 16], scales: ['min', 'dor'],
      patterns: ['minimal', 'minimal', 'tresillo', 'callResp'],
      wave: ['square', 'sawtooth'], drive: ['soft', 'tube'], driveAmt: [0.14, 0.3],
      delay: ['dub', 'lofi', 'wow'], delayMix: [0.34, 0.5], delayFb: [0.5, 0.64],
      cut: [100, 260, 700, 1600], res: [6, 10, 10, 15], env: [400, 1000, 1400, 2600], decay: [0.38, 0.8], glide: [0.08, 0.15], sub: [0.45, 0.75],
      moves: ['sine', 'tri', 'walk'] },
    { id: 'HARD', count: 28, bpm: [140, 150], swing: [0, 0], bars: [4, 8, 8], scales: ['phr', 'phd'],
      patterns: ['sixteenth', 'gallop', 'rolling', 'acid'],
      wave: ['sawtooth', 'square'], drive: ['hard', 'fuzz', 'square', 'wrap', 'diode'], driveAmt: [0.36, 0.6],
      delay: ['slap', 'tape', 'double'], delayMix: [0.08, 0.2], delayFb: [0.2, 0.38],
      cut: [220, 600, 2000, 5200], res: [9, 13, 14, 20], env: [1600, 2800, 3400, 5000], decay: [0.1, 0.26], glide: [0.03, 0.06], sub: [0.25, 0.5],
      moves: ['rise', 'sawBar', 'riseDrop', 'pump'] },
    { id: 'MINIMAL', count: 24, bpm: [122, 128], swing: [8, 22], bars: [8, 16], scales: ['pen', 'min', 'dor'],
      patterns: ['minimal', 'minimal', 'octave', 'pedal', 'tresillo'],
      wave: ['square', 'square', 'sawtooth'], drive: ['soft', 'cubic'], driveAmt: [0.12, 0.26],
      delay: ['digital', 'triplet', 'wow'], delayMix: [0.2, 0.36], delayFb: [0.4, 0.58],
      cut: [140, 380, 900, 2400], res: [5, 9, 9, 14], env: [500, 1200, 1500, 3000], decay: [0.2, 0.5], glide: [0.06, 0.12], sub: [0.5, 0.8],
      moves: ['stairs', 'tri', 'sine', 'walk'] }
  ];

  const WORDS_A = ['NEON', 'DEEP', 'HYPNO', 'LUNAR', 'SOLAR', 'LIQUID', 'ACID', 'DARK', 'COSMIC', 'ELECTRIC', 'MIDNIGHT', 'CRYSTAL', 'VELVET', 'IRON', 'GHOST',
    'RADIO', 'SILVER', 'TURBO', 'ASTRAL', 'RUBBER', 'STATIC', 'HOLLOW', 'RAPID', 'FROZEN', 'BURNING', 'ENDLESS', 'HIDDEN', 'MAGNETIC', 'URBAN', 'OPTIC'];
  const WORDS_B = ['PULSE', 'GATE', 'ORBIT', 'TUNNEL', 'DRIFT', 'RIDE', 'SIGNAL', 'CIRCUIT', 'SPIRAL', 'ECHO', 'ENGINE', 'HORIZON', 'VOLTAGE', 'SHADOW', 'RITUAL',
    'MACHINE', 'CURRENT', 'MIRAGE', 'SEQUENCE', 'REACTOR', 'TIDE', 'PRISM', 'FREQUENCY', 'CORRIDOR', 'LANTERN', 'VERTIGO', 'PATTERN', 'DYNAMO', 'CASCADE', 'ZENITH'];

  const BASE = {
    waveform: 'sawtooth', tune: 0, subOctave: 1, subLevel: 0.35, cutoff: 620, resonance: 11.5, envMod: 2600, decay: 0.34, accent: 0.7, glide: 0.065, hold: false,
    lfoWave: 'sine', lfoRate: 2.4, lfoDepth: 0, lfoTarget: 'cutoff', driveOn: true, driveType: 'soft', drive: 0.32, driveMix: 0.55,
    delayOn: true, delayType: 'tape', delayDiv: 0.75, delayFb: 0.38, delayMix: 0.26, masterVol: 0.78
  };

  /** Construit l'état complet d'un preset (même format que les liens de partage) */
  function make(fam, n) {
    const r = rngFrom(7919 * (FAMILIES.indexOf(fam) + 1) + n * 104729);
    const bars = pick(r, fam.bars);
    const len = 16 * bars;
    const sc = SCALES[pick(r, fam.scales)];
    const root = pick(r, [0, 0, 2, 3, 5, 7, 8, 10]);
    const p = PATTERNS[pick(r, fam.patterns)](r, sc).map((x) => {
      const semis = root + x.semi;
      return [((semis % 12) + 12) % 12, Math.max(-1, Math.min(1, x.oct + Math.floor(semis / 12))), x.flags];
    });

    // Mouvements : le cutoff suit la forme choisie ; résonance et enveloppe l'accompagnent
    const ctx = { bars, cycles: pick(r, [1, 2, bars / 4, bars / 2].filter((c) => c >= 1)), walk: Array.from({ length: bars + 1 }, () => r()) };
    const move = pick(r, fam.moves);
    const cutLo = between(r, fam.cut[0], fam.cut[1]);
    const cutHi = between(r, fam.cut[2], fam.cut[3]);
    const resLo = between(r, fam.res[0], fam.res[1]);
    const resHi = between(r, fam.res[2], fam.res[3]);
    const envLo = between(r, fam.env[0], fam.env[1]);
    const envHi = between(r, fam.env[2], fam.env[3]);
    const resMove = pick(r, ['same', 'tri', 'sine', 'fall', 'hold']);
    const envMove = pick(r, ['same', 'fall', 'tri', 'rise']);
    const decLo = between(r, fam.decay[0], (fam.decay[0] + fam.decay[1]) / 2);
    const decHi = between(r, (fam.decay[0] + fam.decay[1]) / 2, fam.decay[1]);
    const decMove = r() < 0.4 ? pick(r, ['rise', 'tri', 'fall']) : null;
    const stride = bars >= 16 ? 4 : bars >= 8 ? 2 : 1;
    const shape = (name, t) => SHAPES[name === 'same' ? move : name](t, ctx);
    const lane = (fn) => {
      const pts = [];
      let last;
      for (let i = 0; i < len; i += stride) { const v = fn(i / len); if (v !== last) { pts.push([i, v]); last = v; } }
      return pts;
    };
    const a = {
      cutoff: lane((t) => Math.round(Math.max(60, Math.min(6500, cutLo * Math.pow(cutHi / cutLo, shape(move, t)))))),
      resonance: lane((t) => Math.round(Math.max(0.5, Math.min(22, resLo + (resHi - resLo) * shape(resMove, t))) * 10) / 10),
      envMod: lane((t) => round(Math.max(0, Math.min(5200, envLo + (envHi - envLo) * shape(envMove, t))), 10))
    };
    if (decMove) a.decay = lane((t) => Math.round(Math.max(0.06, Math.min(1.6, decLo + (decHi - decLo) * shape(decMove, t))) * 100) / 100);

    const k = Object.assign({}, BASE, {
      waveform: pick(r, fam.wave),
      subLevel: round(between(r, fam.sub[0], fam.sub[1]), 0.01),
      subOctave: r() < 0.2 ? 2 : 1,
      accent: round(between(r, 0.5, 0.9), 0.01),
      glide: round(between(r, fam.glide[0], fam.glide[1]), 0.005),
      driveType: pick(r, fam.drive),
      drive: round(between(r, fam.driveAmt[0], fam.driveAmt[1]), 0.01),
      driveMix: round(between(r, 0.4, 0.65), 0.01),
      delayType: pick(r, fam.delay),
      delayDiv: pick(r, [0.75, 0.75, 0.5, 1.0]),
      delayFb: round(between(r, fam.delayFb[0], fam.delayFb[1]), 0.01),
      delayMix: round(between(r, fam.delayMix[0], fam.delayMix[1]), 0.01),
      cutoff: a.cutoff[0][1],
      resonance: a.resonance[0][1],
      envMod: a.envMod[0][1],
      decay: a.decay ? a.decay[0][1] : Math.round(between(r, fam.decay[0], fam.decay[1]) * 100) / 100
    });
    return { v: 1, b: Math.round(between(r, fam.bpm[0], fam.bpm[1])), s: Math.round(between(r, fam.swing[0], fam.swing[1])), m: bars, p, k, a };
  }

  // La liste : un nom unique par preset, l'état construit à la demande
  const list = [];
  const used = new Set();
  FAMILIES.forEach((fam, f) => {
    const r = rngFrom(4242 + f * 31);
    for (let n = 0; n < fam.count; n++) {
      let name;
      do { name = `${pick(r, WORDS_A)} ${pick(r, WORDS_B)}`; } while (used.has(name));
      used.add(name);
      list.push({ name, family: fam.id, make: () => make(fam, n) });
    }
  });
  /* v2.39 : 1000 presets au total. Les 276 premiers ne bougent pas (mêmes numéros, mêmes noms, même son) ;
     les 700 suivants prolongent chaque style avec la même recette et un vocabulaire élargi. */
  const MORE = { TRANCE: 130, PSY: 84, TECHNO: 140, ACID: 130, DUB: 68, HARD: 82, MINIMAL: 66 };
  const WORDS_A2 = WORDS_A.concat(['ANALOG', 'BINARY', 'CHROME', 'DELTA', 'ECLIPSE', 'FERAL', 'GALACTIC', 'HEAVY', 'INFRA', 'JADE', 'KINETIC', 'LASER', 'MODULAR',
    'NOCTURNAL', 'OXIDE', 'PHANTOM', 'QUARTZ', 'RAW', 'SONIC', 'TOXIC', 'ULTRA', 'VAPOR', 'WIRED', 'XENON', 'ZERO', 'ATOMIC', 'BROKEN', 'CONCRETE', 'DIGITAL', 'FRACTAL']);
  const WORDS_B2 = WORDS_B.concat(['ABYSS', 'BUNKER', 'CHAMBER', 'DOME', 'EMBER', 'FACTORY', 'GRID', 'HANGAR', 'IMPULSE', 'JUNCTION', 'KERNEL', 'LOOP', 'MATRIX',
    'NEBULA', 'OUTPOST', 'PHASE', 'QUAKE', 'RELAY', 'STROBE', 'TRANSIT', 'UNDERPASS', 'VORTEX', 'WAVE', 'YARD', 'ZONE', 'ARCADE', 'BASEMENT', 'COLLIDER', 'DISTRICT', 'FURNACE']);
  FAMILIES.forEach((fam, f) => {
    const r = rngFrom(9001 + f * 57);
    for (let n = fam.count; n < fam.count + (MORE[fam.id] || 0); n++) {
      let name;
      do { name = `${pick(r, WORDS_A2)} ${pick(r, WORDS_B2)}`; } while (used.has(name));
      used.add(name);
      list.push({ name, family: fam.id, make: () => make(fam, n) });
    }
  });
  return list;
})();

/* =========================================================================
   v2.46 : les 4 effets dans les presets (DISTORSION, DELAY, REVERB, MULTI FX).
   Chaque style a son dosage ; chaque preset tire le sien, toujours le même (graine = son nom).
   PAT 1 reste le réglage par défaut (effets à 10 %, REVERB et MULTI FX éteints).
   ========================================================================= */
const PRESET_FX = (() => {
  const P = {
    /*            drv mix       delay mix      reverb types / mix                 multi fx : chance, types, mix */
    /* on = chance que chaque effet soit allumé : distorsion, delay, reverb (le multi fx a la sienne, fx) */
    TRANCE:  { on: [0.55, 0.75, 0.8], drv: [0.14, 0.28], dly: [0.12, 0.22], rev: ['hall', 'space', 'plate'], rm: [0.2, 0.32], fx: 0.55, ft: ['chorus', 'ensemble', 'phaser'], fm: [0.15, 0.3] },
    PSY:     { on: [0.85, 0.45, 0.4], drv: [0.25, 0.4], dly: [0.07, 0.14], rev: ['room', 'plate'], rm: [0.08, 0.16], fx: 0.75, ft: ['flanger', 'phaser', 'jet'], fm: [0.2, 0.36] },
    TECHNO:  { on: [0.75, 0.6, 0.55], drv: [0.2, 0.36], dly: [0.09, 0.18], rev: ['plate', 'hall', 'room'], rm: [0.12, 0.22], fx: 0.5, ft: ['phaser', 'flanger', 'chorus'], fm: [0.15, 0.3] },
    ACID:    { on: [0.85, 0.6, 0.45], drv: [0.25, 0.45], dly: [0.08, 0.16], rev: ['room', 'spring', 'plate'], rm: [0.08, 0.18], fx: 0.6, ft: ['phaser', 'flanger', 'jet'], fm: [0.2, 0.36] },
    DUB:     { on: [0.4, 0.95, 0.75], drv: [0.1, 0.2], dly: [0.2, 0.32], rev: ['spring', 'space', 'hall'], rm: [0.2, 0.36], fx: 0.45, ft: ['chorus', 'vibrato', 'ensemble'], fm: [0.12, 0.25] },
    HARD:    { on: [0.95, 0.35, 0.3], drv: [0.35, 0.5], dly: [0.05, 0.12], rev: ['room'], rm: [0.06, 0.12], fx: 0.5, ft: ['jet', 'flanger'], fm: [0.2, 0.32] },
    MINIMAL: { on: [0.45, 0.75, 0.6], drv: [0.1, 0.2], dly: [0.12, 0.2], rev: ['plate', 'room', 'hall'], rm: [0.12, 0.22], fx: 0.5, ft: ['chorus', 'ensemble', 'phaser'], fm: [0.15, 0.3] }
  };
  const seedOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (seed) => { let a = seed; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  /** Style d'un preset sans famille (ANIMÉS, PAT 2 à 4) : deviné d'après son delay, sa distorsion et son tempo */
  function guess(k, bpm, r) {
    if (/dub|lofi/.test(k.delayType)) return 'DUB';
    if (/hard|fuzz|square|wrap/.test(k.driveType)) return 'HARD';
    if (/diode|fold/.test(k.driveType)) return 'ACID';
    if (bpm >= 138) return r() < 0.5 ? 'TRANCE' : 'PSY';
    return ['TECHNO', 'MINIMAL', 'ACID', 'TRANCE'][Math.floor(r() * 4)];
  }
  /** Écrit le dosage des 4 effets dans les réglages k (modifiés sur place) */
  return function design(k, family, name, bpm) {
    const r = rng(seedOf(String(name || '') + '|fx'));
    const fam = P[family] ? family : guess(k, bpm || 130, r);
    const p = P[fam];
    const between = (lo, hi) => Math.round((lo + (hi - lo) * r()) * 100) / 100;
    /* v2.46 : pas tous les effets partout. Chaque effet est allumé ou non selon le style ;
       les 4 ensemble restent rares, et il y en a toujours au moins un. Un effet éteint garde son dosage, prêt à être rallumé. */
    const on = [r() < p.on[0], r() < p.on[1], r() < p.on[2], r() < p.fx];
    if (on.every(Boolean) && r() < 0.8) on[Math.floor(r() * 4)] = false;
    if (!on.some(Boolean)) on[Math.floor(r() * 4)] = true;
    k.driveOn = on[0];
    k.driveMix = between(p.drv[0], p.drv[1]);
    k.delayOn = on[1];
    k.delayMix = between(p.dly[0], p.dly[1]);
    k.revOn = on[2];
    k.revType = p.rev[Math.floor(r() * p.rev.length)];
    k.revMix = between(p.rm[0], p.rm[1]);
    k.fxOn = on[3];
    k.fxType = p.ft[Math.floor(r() * p.ft.length)];
    k.fxMix = between(p.fm[0], p.fm[1]);
    return k;
  };
})();
