/**
 * @typedef {Object} StepData
 * @property {number} note - Demi-tons au-dessus de Do (0..11)
 * @property {number} octave - Décalage d'octave (-1, 0, +1) autour de C2
 * @property {boolean} gate - Le pas joue une note
 * @property {boolean} accent - Note plus forte, filtre plus ouvert et plus résonant
 * @property {boolean} slide - La note glisse vers le pas suivant
 */

/**
 * @typedef {Object} SynthParams
 * @property {'sawtooth'|'square'} waveform
 * @property {number} tune - Demi-tons (-12..12)
 * @property {number} subOctave - 1 ou 2 octaves en dessous
 * @property {number} subLevel - 0..1
 * @property {number} cutoff - Hz (60..6500)
 * @property {number} resonance - 0.5..22
 * @property {number} envMod - Profondeur d'enveloppe en Hz (0..5200)
 * @property {number} decay - Secondes (0.06..1.6)
 * @property {number} accent - 0..1
 * @property {number} glide - Secondes (0.01..0.35)
 * @property {boolean} hold - Note tenue en continu
 * @property {'sine'|'triangle'|'square'} lfoWave
 * @property {number} lfoRate - Hz (0.1..20)
 * @property {number} lfoDepth - 0..1
 * @property {'cutoff'|'pitch'} lfoTarget
 * @property {boolean} driveOn
 * @property {number} drive - 0..1
 * @property {number} driveMix - 0..1
 * @property {boolean} delayOn
 * @property {number} delayDiv - Fraction de temps (0.25, 0.5, 0.75, 1.0)
 * @property {number} delayFb - 0..0.82
 * @property {number} delayMix - 0..0.8
 * @property {number} masterVol - 0..1
 */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];


/* -------------------------------------------------------------------------
   Niveaux internes du moteur
   - Les deux étages de saturation sortent maintenant entre -1 et +1.
     Avant, la courbe du filtre multipliait le signal par 5,3 et celle du
     drive par 1,25 à 17,5 : le limiteur recevait jusqu'à 100 fois trop de
     niveau et la sortie écrêtait.
   - Les rapports entre les étages sont conservés (même grain, même mélange
     drive, même compression) : seul le niveau absolu est remis d'aplomb,
     puis un plafond doux garantit que la sortie reste sous 1.
   ------------------------------------------------------------------------- */
const DIODE_SHAPE = 1 + (0.25 * 65 + 1) * 0.14;   // pente de la saturation du filtre
const DIODE_GAIN = 1 + (0.25 * 65 + 1) * 0.25;    // ancien gain caché de cet étage (5,3)
const BUS_DRIVE = DIODE_GAIN * 0.78;              // niveau envoyé au compresseur (inchangé)
const CLIP_RANGE = 4;                             // plage d'entrée du plafond doux
const CLIP_KNEE = 0.5;                            // en dessous : signal intact
const CLIP_CEIL = 0.92;                           // plafond du plafond doux
const OUT_CEIL = 0.98;                            // garde-fou final, jamais dépassé

/**
 * Moteur audio (Web Audio API) du SHNOPIA TS303
 */
/** Types de distorsion : forme de la courbe, pour x et y entre -1 et +1 (g = force, réglée par DRIVE) */
const DRIVE_TYPES = {
  soft:   { name: 'SOFT',      fn: (x, g) => Math.tanh(x * g) / Math.tanh(g) },
  tube:   { name: 'TUBE',      fn: (x, g) => (x >= 0 ? Math.tanh(x * g) / Math.tanh(g) : 0.82 * Math.tanh(x * g * 0.55) / Math.tanh(g * 0.55)) },
  diode:  { name: 'DIODE',     fn: (x, g) => (x >= 0 ? (1 - Math.exp(-x * g * 1.6)) / (1 - Math.exp(-g * 1.6)) : -(1 - Math.exp(x * g * 0.7)) / (1 - Math.exp(-g * 0.7))) },
  cubic:  { name: 'CUBIC',     fn: (x, g) => { const v = Math.max(-1, Math.min(1, x * (0.6 + g * 0.35))); return 1.5 * v - 0.5 * v * v * v; } },
  hard:   { name: 'HARD CLIP', fn: (x, g) => Math.max(-1, Math.min(1, x * g * 1.3)) },
  fuzz:   { name: 'FUZZ',      fn: (x, g) => Math.sign(x) * (1 - Math.exp(-Math.abs(x) * g * 4)) / (1 - Math.exp(-g * 4)) },
  square: { name: 'SQUARE',    fn: (x, g) => Math.tanh(x * g * 14) },
  fold:   { name: 'FOLD',      fn: (x, g) => Math.sin(x * (0.5 + g * 0.45) * Math.PI) },
  wrap:   { name: 'SINE FOLD', fn: (x, g) => Math.sin(Math.tanh(x * g) / Math.tanh(g) * Math.PI * 1.5) },
  bit:    { name: 'CRUSH',      fn: (x, g) => Math.round(Math.tanh(x * g) / Math.tanh(g) * 5) / 5 }
};

/** Types de delay : couleur des répétitions, flottement, durée */
const DELAY_TYPES = {
  tape:    { name: 'TAPE',    lp: 2800,  hp: 20 },
  digital: { name: 'DIGITAL', lp: 15000, hp: 20 },
  dark:    { name: 'DARK',    lp: 1000,  hp: 20 },
  bright:  { name: 'BRIGHT',  lp: 9000,  hp: 700 },
  dub:     { name: 'DUB',     lp: 1800,  hp: 260, fb: 1.22 },
  wow:     { name: 'WOW',     lp: 3200,  hp: 20, wow: 0.0035 },
  lofi:    { name: 'LO-FI',   lp: 1500,  hp: 420, wow: 0.0014 },
  triplet: { name: 'TRIPLET', lp: 3500,  hp: 20, time: 2 / 3 },
  slap:    { name: 'SLAPBACK', lp: 5200, hp: 20, fixed: 0.095, fb: 0.4 },
  double:  { name: 'DOUBLER', lp: 8000,  hp: 20, fixed: 0.032, fb: 0 }
};

/* v2.45 : REVERB (longueur, brillance, pré-délai) et MULTI FX (effets de modulation) */
const REV_TYPES = {
  room:   { name: 'ROOM',       sec: 0.7, lp: 7000, pre: 0.008, curve: 3.2 },
  plate:  { name: 'PLATE',      sec: 1.6, lp: 11000, pre: 0.004, curve: 2.4 },
  hall:   { name: 'HALL',       sec: 2.6, lp: 6000, pre: 0.022, curve: 2.2 },
  space:  { name: 'SPACE',      sec: 4.5, lp: 4500, pre: 0.04, curve: 1.8 },
  spring: { name: 'SPRING',     sec: 1.2, lp: 4200, pre: 0.012, curve: 2.8, flutter: true }
};
/* d = délai de base (s), dep = profondeur (s), rate = vitesse (Hz), fb = réinjection, ph = phaser, vib = son modulé seul */
const MFX_TYPES = {
  chorus:   { name: 'CHORUS',   d: 0.016, dep: 0.004, rate: 0.8, fb: 0 },
  flanger:  { name: 'FLANGER',  d: 0.0025, dep: 0.0019, rate: 0.22, fb: 0.62 },
  jet:      { name: 'JET FLANGER', d: 0.0015, dep: 0.0012, rate: 0.08, fb: 0.82 },
  phaser:   { name: 'PHASER',   ph: true, rate: 0.35 },
  ensemble: { name: 'ENSEMBLE', d: 0.022, dep: 0.006, rate: 0.45, fb: 0, two: true },
  vibrato:  { name: 'VIBRATO',  d: 0.006, dep: 0.003, rate: 5.5, fb: 0, vib: true }
};

class TS303Engine {
  constructor() {
    this.volume = 1; // volume général, 0..1 (hors presets, hors export)
    /** @type {AudioContext|null} */
    this.ctx = null;

    /** @type {SynthParams} */
    this.params = {
      waveform: 'sawtooth',
      tune: 0,
      subOctave: 1,
      subLevel: 0.35,
      cutoff: 620,
      resonance: 11.5,
      envMod: 2600,
      decay: 0.34,
      accent: 0.7,
      glide: 0.065,
      hold: false,
      lfoWave: 'sine',
      lfoRate: 2.4,
      lfoDepth: 0,
      lfoTarget: 'cutoff',
      driveOn: true,
      driveType: 'soft',
      drive: 0.32,
      driveMix: 0.55,
      delayOn: true,
      delayType: 'tape',
      delayDiv: 0.75,
      delayFb: 0.38,
      delayMix: 0.26,
      revOn: false,
      revType: 'hall',
      revMix: 0,
      fxOn: false,
      fxType: 'chorus',
      fxMix: 0,
      masterVol: 0.78
    };

    this.bpm = 132;
    this.swing = 8;
    this.isPlaying = false;
    this.currentStep = 0;
    this.loopStep = 0; // position dans la boucle de plusieurs mesures
    this.nextNoteTime = 0;
    this.lastNote = { note: 0, octave: 0 }; // dernière note jouée (C2 au départ)
    this._applied = {};                     // dernières valeurs envoyées aux nœuds audio
    this._driveCurveFor = null;
    this._fEnv = null; // descente d'enveloppe du filtre en cours { t0, t1, v0, v1 }
  }

  /**
   * Crée le contexte audio au premier geste, ou le réveille s'il a été mis
   * en pause par le navigateur (onglet en arrière-plan, appel sur iPhone...).
   */
  ensureAudio() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return Promise.resolve();
      // iPhone : joue même quand le bouton latéral est sur silencieux
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch (err) { /* sans importance */ }
      this.ctx = new AudioCtx();
      this._buildGraph();
      if (studioHooks.audioReady) studioHooks.audioReady(this.ctx); // sortie audio choisie dans les préférences
    }
    if (this.ctx.state !== 'running') {
      const resumed = this.ctx.resume();
      return resumed && resumed.catch ? resumed.catch(() => {}) : Promise.resolve();
    }
    return Promise.resolve();
  }

  /**
   * Fige la fréquence du filtre à sa valeur de l'instant `time` et retire ce qui était prévu après.
   * Annuler simplement une descente d'enveloppe en cours ferait remonter le filtre à son pic.
   */
  _holdFilterAt(time) {
    const env = this._fEnv;
    [this.filter1.frequency, this.filter2.frequency].forEach((f) => {
      if (typeof f.cancelAndHoldAtTime === 'function') {
        f.cancelAndHoldAtTime(time);
      } else {
        // Firefox : on reprogramme la même descente, tronquée à `time`
        f.cancelScheduledValues(time);
        if (env && time > env.t0 && time < env.t1) {
          const v = env.v0 * Math.pow(env.v1 / env.v0, (time - env.t0) / (env.t1 - env.t0));
          f.exponentialRampToValueAtTime(v, time);
        }
      }
    });
    this._fEnv = null;
  }

  /** Volume général de la sortie, 0..1 (course progressive : le gain suit le carré) */
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.outVol) this.outVol.gain.setTargetAtTime(this.volume * this.volume, this.ctx.currentTime, 0.015);
  }

  /** Réveille le son s'il existe déjà et qu'il a été suspendu */
  resumeIfNeeded() {
    if (this.ctx && this.ctx.state !== 'running') this.ensureAudio();
  }

  /** Construit une fois pour toutes le câblage audio */
  _buildGraph() {
    const ctx = this.ctx;
    const startFreq = this.noteToFreq(this.lastNote.note, this.lastNote.octave);

    // VCO et sub-oscillateur
    this.vco = ctx.createOscillator();
    this.vco.type = this.params.waveform;
    this.vco.frequency.value = startFreq;

    this.subOsc = ctx.createOscillator();
    this.subOsc.type = 'square';
    this.subOsc.frequency.value = startFreq * 0.5;

    this.vcoGain = ctx.createGain();
    this.vcoGain.gain.value = 0.75;

    this.subGain = ctx.createGain();
    this.subGain.gain.value = this.params.subLevel * 0.65;

    // LFO
    this.lfo = ctx.createOscillator();
    this.lfo.type = this.params.lfoWave;
    this.lfo.frequency.value = this.params.lfoRate;

    this.lfoVcfGain = ctx.createGain();
    this.lfoVcfGain.gain.value = 0;

    this.lfoVcoGain = ctx.createGain();
    this.lfoVcoGain.gain.value = 0;

    this.lfo.connect(this.lfoVcfGain);
    this.lfo.connect(this.lfoVcoGain);
    this.lfoVcoGain.connect(this.vco.detune);
    this.lfoVcoGain.connect(this.subOsc.detune);

    // Filtre passe-bas résonant 24 dB/oct : 2 filtres 12 dB + saturation entre les deux
    this.filter1 = ctx.createBiquadFilter();
    this.filter1.type = 'lowpass';
    this.filter1.frequency.value = this.params.cutoff;
    this.filter1.Q.value = this.params.resonance * 0.55;

    this.diodeShaper = ctx.createWaveShaper();
    this.diodeShaper.curve = this._makeSaturationCurve(DIODE_SHAPE);
    this.diodeShaper.oversample = '2x';

    this.filter2 = ctx.createBiquadFilter();
    this.filter2.type = 'lowpass';
    this.filter2.frequency.value = this.params.cutoff;
    this.filter2.Q.value = this.params.resonance * 0.72;

    // Le LFO module le filtre en intervalles (cents) : le balayage reste musical
    // à tous les réglages de CUTOFF et ne coupe plus le son quand le filtre est bas.
    this.lfoVcfGain.connect(this.filter1.detune);
    this.lfoVcfGain.connect(this.filter2.detune);

    // VCA (enveloppe de volume)
    this.vca = ctx.createGain();
    this.vca.gain.value = 0.0001;

    // Overdrive en parallèle
    this.driveDry = ctx.createGain();
    this.driveWet = ctx.createGain();
    this.drivePre = ctx.createGain();
    this.drivePre.gain.value = DIODE_GAIN; // même point de saturation qu'avant
    this.driveShaper = ctx.createWaveShaper();
    this.driveShaper.oversample = '4x';
    // La voie directe traverse le même suréchantillonneur 4x (courbe linéaire) : même retard
    // que la voie saturée. Sans ça, le mélange des deux voies décalées creuse un filtre en peigne.
    this.driveDryIn = ctx.createGain();
    this.driveDryIn.gain.value = 1 / 64;
    this.driveDryAlign = ctx.createWaveShaper();
    this.driveDryAlign.curve = new Float32Array([-1, 1]);
    this.driveDryAlign.oversample = '4x';
    this.driveDryOut = ctx.createGain();
    this.driveDryOut.gain.value = 64;

    // Delay calé sur le tempo
    this.delayNode = ctx.createDelay(2.0);
    this.delayFeedback = ctx.createGain();
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2800;
    this.delayDry = ctx.createGain();
    this.delayWet = ctx.createGain();

    // Étage de sortie : compresseur -> plafond doux -> garde-fou -> volume -> oscilloscope
    this.busDrive = ctx.createGain();
    this.busDrive.gain.value = BUS_DRIVE;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -4;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.1;

    this.clipPre = ctx.createGain();
    this.clipPre.gain.value = 1 / CLIP_RANGE;
    this.softClip = ctx.createWaveShaper();
    this.softClip.curve = this._makeCeilingCurve();
    this.softClip.oversample = '4x';

    this.safetyClip = ctx.createWaveShaper();
    this.safetyClip.curve = this._makeSafetyCurve();

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.params.masterVol;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;

    // Câblage
    this.vco.connect(this.vcoGain);
    this.subOsc.connect(this.subGain);

    this.vcoGain.connect(this.filter1);
    this.subGain.connect(this.filter1);

    this.filter1.connect(this.diodeShaper);
    this.diodeShaper.connect(this.filter2);
    this.filter2.connect(this.vca);

    // VCA -> drive (direct + saturé)
    this.vca.connect(this.driveDryIn);
    this.driveDryIn.connect(this.driveDryAlign);
    this.driveDryAlign.connect(this.driveDryOut);
    this.driveDryOut.connect(this.driveDry);
    this.vca.connect(this.drivePre);
    this.drivePre.connect(this.driveShaper);
    this.driveShaper.connect(this.driveWet);

    const postDrive = ctx.createGain();
    this.driveDry.connect(postDrive);
    this.driveWet.connect(postDrive);

    // Drive -> delay (direct + écho)
    postDrive.connect(this.delayDry);
    postDrive.connect(this.delayNode);
    // Coupe-bas et flottement de bande, réglés par le type de delay
    this.delayHp = ctx.createBiquadFilter();
    this.delayHp.type = 'highpass';
    this.delayHp.frequency.value = 20;
    this.delayHp.Q.value = 0.5;
    this.delayWow = ctx.createOscillator();
    this.delayWow.frequency.value = 0.7;
    this.delayWowGain = ctx.createGain();
    this.delayWowGain.gain.value = 0;
    this.delayWow.connect(this.delayWowGain);
    this.delayWowGain.connect(this.delayNode.delayTime);
    this.delayWow.start();
    this.delayNode.connect(this.delayHp);
    this.delayHp.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayWet);

    /* v2.45 : après le delay, MULTI FX puis REVERB, avant le compresseur et le plafond */
    this.fxIn = ctx.createGain();
    this.delayDry.connect(this.fxIn);
    this.delayWet.connect(this.fxIn);
    this.fxDry = ctx.createGain();
    this.fxWet = ctx.createGain();
    this.fxWet.gain.value = 0;
    this.revIn = ctx.createGain();
    this.fxIn.connect(this.fxDry);
    this.fxDry.connect(this.revIn);
    this.fxWet.connect(this.revIn);
    // Deux lignes de délai modulées (chorus, flanger, ensemble, vibrato)
    this.mfxLfo = ctx.createOscillator();
    this.mfxLfo.type = 'sine';
    this.mfxLfo.frequency.value = 0.8;
    this.mfxLfo2 = ctx.createOscillator();
    this.mfxLfo2.type = 'triangle';
    this.mfxLfo2.frequency.value = 0.57;
    this.mfxDelA = ctx.createDelay(0.1);
    this.mfxDelB = ctx.createDelay(0.1);
    this.mfxDepA = ctx.createGain();
    this.mfxDepB = ctx.createGain();
    this.mfxFb = ctx.createGain();
    this.mfxFb.gain.value = 0;
    this.mfxB = ctx.createGain();
    this.mfxB.gain.value = 0;
    this.mfxLfo.connect(this.mfxDepA); this.mfxDepA.connect(this.mfxDelA.delayTime);
    this.mfxLfo2.connect(this.mfxDepB); this.mfxDepB.connect(this.mfxDelB.delayTime);
    this.fxIn.connect(this.mfxDelA);
    this.mfxDelA.connect(this.mfxFb); this.mfxFb.connect(this.mfxDelA);
    this.fxIn.connect(this.mfxDelB);
    this.mfxDelB.connect(this.mfxB);
    this.mfxDelayOut = ctx.createGain();
    this.mfxDelA.connect(this.mfxDelayOut);
    this.mfxB.connect(this.mfxDelayOut);
    this.mfxDelayOut.connect(this.fxWet);
    // Phaser : 4 passe-tout dont la fréquence balaie
    this.mfxPhOut = ctx.createGain();
    this.mfxPhOut.gain.value = 0;
    this.mfxPhDepth = ctx.createGain();
    this.mfxPhDepth.gain.value = 900;
    this.mfxLfo.connect(this.mfxPhDepth);
    let last = this.fxIn;
    for (let i = 0; i < 4; i++) {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = 1100;
      ap.Q.value = 0.7;
      this.mfxPhDepth.connect(ap.frequency);
      last.connect(ap);
      last = ap;
    }
    last.connect(this.mfxPhOut);
    this.mfxPhOut.connect(this.fxWet);
    this.mfxLfo.start();
    this.mfxLfo2.start();
    // Reverb à convolution (réponse fabriquée, aucun échantillon)
    this.revConv = ctx.createConvolver();
    this.revWet = ctx.createGain();
    this.revWet.gain.value = 0;
    this.revDry = ctx.createGain();
    this.revIn.connect(this.revDry);
    this.revIn.connect(this.revConv);
    this.revConv.connect(this.revWet);
    this.revDry.connect(this.busDrive);
    this.revWet.connect(this.busDrive);

    this.busDrive.connect(this.limiter);
    this.limiter.connect(this.clipPre);
    this.clipPre.connect(this.softClip);
    this.softClip.connect(this.safetyClip);
    // Mix synthé ↔ boîte à rythme : le synthé passe par synthMix, la boîte à rythme entre par drumIn
    this.synthMix = ctx.createGain();
    this.drumIn = ctx.createGain();
    this.drumIn.gain.value = 0;
    // Garde-fou sur la somme : transparent jusqu'à 0,8, arrondi au-delà (jamais d'écrêtage dur)
    this.sumPre = ctx.createGain();
    this.sumPre.gain.value = 0.5;
    this.sumClip = ctx.createWaveShaper();
    const sumCurve = new Float32Array(4097);
    for (let i = 0; i < 4097; i++) {
      const x = ((i / 4096) * 2 - 1) * 2;
      const ax = Math.abs(x);
      sumCurve[i] = ax <= 0.8 ? x : Math.sign(x) * (0.8 + 0.19 * Math.tanh((ax - 0.8) / 0.19));
    }
    this.sumClip.curve = sumCurve;
    // Égaliseur 3 bandes par source (bas, médium, aigu), à plat au départ
    const eq3 = (lowHz, midHz, highHz) => [['lowshelf', lowHz], ['peaking', midHz], ['highshelf', highHz]].map(([type, hz]) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = 0.8;
      f.gain.value = 0;
      return f;
    });
    this.synthEq = eq3(160, 1100, 5000);
    this.drumEq = eq3(100, 1000, 7000);
    this.safetyClip.connect(this.synthEq[0]);
    this.synthEq[0].connect(this.synthEq[1]);
    this.synthEq[1].connect(this.synthEq[2]);
    this.synthEq[2].connect(this.synthMix);
    this.synthMix.connect(this.masterGain);
    this.drumIn.connect(this.drumEq[0]);
    this.drumEq[0].connect(this.drumEq[1]);
    this.drumEq[1].connect(this.drumEq[2]);
    this.drumEq[2].connect(this.masterGain);
    // Vumètres du mixer : une prise par voie, après le fader
    this.synthMeter = ctx.createAnalyser();
    this.synthMeter.fftSize = 256;
    this.synthMix.connect(this.synthMeter);
    this.drumMeter = ctx.createAnalyser();
    this.drumMeter.fftSize = 256;
    this.drumEq[2].connect(this.drumMeter);
    // Compresseur du mix (réglable, débrayable) : deux chemins, on bascule de l'un à l'autre sans clic
    this.mixComp = ctx.createDynamicsCompressor();
    this.mixComp.knee.value = 8;
    this.mixComp.attack.value = 0.005;
    this.mixComp.release.value = 0.12;
    this.mixCompOut = ctx.createGain();
    this.mixCompOut.gain.value = 0;
    this.mixDirect = ctx.createGain();
    this.masterGain.connect(this.mixDirect);
    this.mixDirect.connect(this.sumPre);
    this.masterGain.connect(this.mixComp);
    this.mixComp.connect(this.mixCompOut);
    this.mixCompOut.connect(this.sumPre);
    this.sumPre.connect(this.sumClip);
    this.sumClip.connect(this.analyser);
    // Volume général (bouton de la plaque) : tout à la fin, après l'oscilloscope et les vumètres
    this.outVol = ctx.createGain();
    this.outVol.gain.value = this.volume * this.volume;
    this.analyser.connect(this.outVol);
    this.outVol.connect(ctx.destination);

    this.vco.start();
    this.subOsc.start();
    this.lfo.start();

    this._applied = {};
    this.syncAllParams();
  }

  /** Courbe de saturation symétrique, sortie entre -1 et +1 */
  _makeDriveCurve(type, shape) {
    const fn = (DRIVE_TYPES[type] || DRIVE_TYPES.soft).fn;
    const n = 4097;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.max(-1, Math.min(1, fn(x, shape)));
    }
    return curve;
  }

  _makeSaturationCurve(shape) {
    const n = 4097;
    const curve = new Float32Array(n);
    const norm = Math.tanh(shape);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * shape) / norm;
    }
    return curve;
  }

  /** Plafond doux : intact jusqu'à CLIP_KNEE, puis arrondi vers CLIP_CEIL */
  _makeCeilingCurve() {
    const n = 8193;
    const curve = new Float32Array(n);
    const room = CLIP_CEIL - CLIP_KNEE;
    for (let i = 0; i < n; i++) {
      const x = ((i / (n - 1)) * 2 - 1) * CLIP_RANGE;
      const a = Math.abs(x);
      const y = a <= CLIP_KNEE ? a : CLIP_KNEE + room * Math.tanh((a - CLIP_KNEE) / room);
      curve[i] = Math.sign(x) * y;
    }
    return curve;
  }

  /** Garde-fou final : rien ne dépasse OUT_CEIL, quoi qu'il arrive en amont */
  _makeSafetyCurve() {
    const n = 201; // pas de 0,01 : le coude tombe pile sur un point
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.max(-OUT_CEIL, Math.min(OUT_CEIL, x));
    }
    return curve;
  }

  /** N'envoie une valeur au moteur que si elle a changé */
  _apply(key, value, fn) {
    if (this._applied[key] === value) return;
    this._applied[key] = value;
    fn(value);
  }

  /** v2.45 : réponse de reverb fabriquée (bruit qui s'éteint, de plus en plus sombre) */
  _revIR(rv) {
    const sr = this.ctx.sampleRate;
    const pre = Math.round(rv.pre * sr);
    const len = pre + Math.round(rv.sec * sr);
    const ir = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      let seed = 1234 + c * 999;
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const t = (i - pre) / (len - pre);
        const k = Math.min(0.95, (rv.lp / sr) * 6.28 * (1 - 0.7 * t));
        lp += k * ((seed / 4294967296) * 2 - 1 - lp);
        let v = lp * Math.pow(1 - t, rv.curve);
        if (rv.flutter) v *= 0.75 + 0.25 * Math.sin(i / sr * 2 * Math.PI * 38);
        d[i] = v;
      }
    }
    return ir;
  }

  /** Met le moteur audio en accord avec les réglages (seulement ce qui a changé) */
  syncAllParams(at) {
    if (!this.ctx) return;
    const now = at !== undefined ? at : this.ctx.currentTime;
    const p = this.params;

    this._apply('waveform', p.waveform, (v) => { this.vco.type = v; });
    this._apply('subLevel', p.subLevel, (v) => this.subGain.gain.setTargetAtTime(v * 0.65, now, 0.015));

    // Filtre
    this._apply('resonance', p.resonance, (v) => {
      this.filter1.Q.setTargetAtTime(v * 0.55, now, 0.015);
      this.filter2.Q.setTargetAtTime(v * 0.72, now, 0.015);
    });

    if (!this.isPlaying) {
      // À l'arrêt : le filtre, la hauteur et le bourdon HOLD suivent les réglages.
      // En lecture, c'est chaque pas qui les programme (sinon on dérègle les notes déjà prévues).
      this._apply('idleCutoff', p.cutoff, (v) => {
        this._holdFilterAt(now);
        this.filter1.frequency.setTargetAtTime(v, now, 0.02);
        this.filter2.frequency.setTargetAtTime(v, now, 0.02);
      });
      this._apply('idlePitch', `${p.tune}|${p.subOctave}`, () => {
        const freq = this.noteToFreq(this.lastNote.note, this.lastNote.octave);
        const subMult = p.subOctave === 2 ? 0.25 : 0.5;
        this.vco.frequency.setTargetAtTime(freq, now, 0.015);
        this.subOsc.frequency.setTargetAtTime(freq * subMult, now, 0.015);
      });
      this._apply('idleGate', p.hold, (hold) => {
        this.vca.gain.setTargetAtTime(hold ? 0.65 : 0.0001, now, hold ? 0.02 : 0.04);
      });
    }

    // LFO
    this._apply('lfoWave', p.lfoWave, (v) => { this.lfo.type = v; });
    this._apply('lfoRate', p.lfoRate, (v) => this.lfo.frequency.setTargetAtTime(v, now, 0.02));
    this._apply('lfoAmount', `${p.lfoTarget}|${p.lfoDepth}`, () => {
      const toFilter = p.lfoTarget === 'cutoff';
      this.lfoVcfGain.gain.setTargetAtTime(toFilter ? p.lfoDepth * 2400 : 0, now, 0.02); // ± 2 octaves
      this.lfoVcoGain.gain.setTargetAtTime(toFilter ? 0 : p.lfoDepth * 350, now, 0.02);
    });

    // Overdrive : la courbe n'est recalculée que si DRIVE a bougé
    const k = p.drive * 65 + 1;
    const driveKey = `${p.driveType}|${p.drive}`;
    if (this._driveCurveFor !== driveKey) {
      this._driveCurveFor = driveKey;
      this.driveShaper.curve = this._makeDriveCurve(p.driveType, 1 + k * 0.14);
    }
    const drvMix = p.driveOn ? p.driveMix : 0;
    // (1 + k * 0.25) / DIODE_GAIN : même équilibre direct / saturé qu'avant
    this._apply('driveWet', drvMix * (1 + k * 0.25) / DIODE_GAIN, (v) => this.driveWet.gain.setTargetAtTime(v, now, 0.015));
    this._apply('driveDry', 1 - drvMix * 0.45, (v) => this.driveDry.gain.setTargetAtTime(v, now, 0.015));

    // Delay calé sur le tempo
    const beatSec = 60 / this.bpm;
    const dly = DELAY_TYPES[p.delayType] || DELAY_TYPES.tape;
    this._apply('delayTime', dly.fixed || Math.min(1.9, beatSec * p.delayDiv * (dly.time || 1)), (v) => this.delayNode.delayTime.setTargetAtTime(v, now, 0.02));
    this._apply('delayFb', p.delayOn ? Math.min(0.92, p.delayFb * (dly.fb === undefined ? 1 : dly.fb)) : 0, (v) => this.delayFeedback.gain.setTargetAtTime(v, now, 0.02));
    this._apply('delayTone', p.delayType, () => {
      this.delayFilter.frequency.setTargetAtTime(dly.lp, now, 0.02);
      this.delayHp.frequency.setTargetAtTime(dly.hp, now, 0.02);
      this.delayWowGain.gain.setTargetAtTime(dly.wow || 0, now, 0.05);
    });
    this._apply('delayWet', p.delayOn ? p.delayMix : 0, (v) => this.delayWet.gain.setTargetAtTime(v, now, 0.02));

    // v2.45 MULTI FX
    const mfx = MFX_TYPES[p.fxType] || MFX_TYPES.chorus;
    const fxMix = p.fxOn ? Math.max(0, Math.min(1, p.fxMix)) : 0;
    this._apply('mfxType', p.fxType, () => {
      const ph = !!mfx.ph;
      this.mfxLfo.frequency.setTargetAtTime(mfx.rate, now, 0.05);
      this.mfxLfo2.frequency.setTargetAtTime((mfx.rate || 0.5) * 0.71, now, 0.05);
      this.mfxDelA.delayTime.setTargetAtTime(ph ? 0 : mfx.d, now, 0.02);
      this.mfxDelB.delayTime.setTargetAtTime(ph ? 0 : mfx.d * 1.37, now, 0.02);
      this.mfxDepA.gain.setTargetAtTime(ph ? 0 : mfx.dep, now, 0.02);
      this.mfxDepB.gain.setTargetAtTime(ph ? 0 : mfx.dep * 1.2, now, 0.02);
      this.mfxFb.gain.setTargetAtTime(ph ? 0 : mfx.fb, now, 0.02);
      this.mfxB.gain.setTargetAtTime(mfx.two ? 0.8 : 0, now, 0.02);
      this.mfxDelayOut.gain.setTargetAtTime(ph ? 0 : (mfx.fb ? 1 - mfx.fb * 0.5 : 1), now, 0.02);
      this.mfxPhOut.gain.setTargetAtTime(ph ? 1 : 0, now, 0.02);
    });
    this._apply('mfxMix', p.fxType + fxMix, () => {
      this.fxWet.gain.setTargetAtTime(fxMix * (mfx.vib ? 1 : 0.8), now, 0.02);
      this.fxDry.gain.setTargetAtTime(mfx.vib ? 1 - fxMix : 1 - fxMix * 0.3, now, 0.02);
    });

    // v2.45 REVERB
    const rv = REV_TYPES[p.revType] || REV_TYPES.hall;
    this._apply('revType', p.revType, () => { this.revConv.buffer = this._revIR(rv); });
    const revMix = p.revOn ? Math.max(0, Math.min(1, p.revMix)) : 0;
    this._apply('revMix', revMix, (v) => {
      this.revWet.gain.setTargetAtTime(v * 0.9, now, 0.02);
      this.revDry.gain.setTargetAtTime(1 - v * 0.3, now, 0.02);
    });

    // Volume de sortie, placé après le compresseur et le plafond : OUTPUT est un vrai volume
    this._apply('masterVol', p.masterVol, (v) => this.masterGain.gain.setTargetAtTime(v, now, 0.015));
  }

  /** Note + octave + TUNE -> fréquence en Hz */
  noteToFreq(semitone, octaveOffset) {
    const midi = 36 + semitone + octaveOffset * 12 + this.params.tune; // C2 = MIDI 36
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Programme une note à un instant précis de l'horloge audio
   * @param {StepData} step
   * @param {number} time
   * @param {number} stepDur
   * @param {boolean} glideFromPrev
   */
  triggerStep(step, time, stepDur, glideFromPrev) {
    if (!this.ctx) return;
    const p = this.params;
    const freq = this.noteToFreq(step.note, step.octave);
    const subMult = p.subOctave === 2 ? 0.25 : 0.5;
    this.lastNote = { note: step.note, octave: step.octave };

    // Hauteur : glissée (slide) ou immédiate
    this.vco.frequency.cancelScheduledValues(time);
    this.subOsc.frequency.cancelScheduledValues(time);
    if (glideFromPrev) {
      this.vco.frequency.setTargetAtTime(freq, time, p.glide * 0.45);
      this.subOsc.frequency.setTargetAtTime(freq * subMult, time, p.glide * 0.45);
    } else {
      this.vco.frequency.setValueAtTime(freq, time);
      this.subOsc.frequency.setValueAtTime(freq * subMult, time);
    }

    // Accent
    const accAmt = step.accent ? p.accent : 0;
    const peakGain = Math.min(0.95, 0.58 + accAmt * 0.36);
    const baseCutoff = p.cutoff;
    const envDepth = p.envMod * (1 + accAmt * 0.85);
    const targetCutoff = Math.min(14000, baseCutoff + envDepth);
    const decayTime = step.accent ? Math.max(0.09, p.decay * 0.68) : p.decay;

    // L'accent pousse aussi la résonance
    const qBoost = step.accent ? p.resonance * (1 + accAmt * 0.35) : p.resonance;
    this.filter1.Q.setTargetAtTime(qBoost * 0.55, time, 0.01);
    this.filter2.Q.setTargetAtTime(qBoost * 0.72, time, 0.01);

    // Enveloppe du filtre (une note glissée ne redéclenche pas l'attaque)
    this._holdFilterAt(time);
    if (!glideFromPrev) {
      const envPeak = Math.max(65, targetCutoff);
      const envEnd = Math.max(60, baseCutoff);
      [this.filter1.frequency, this.filter2.frequency].forEach((f) => {
        f.setValueAtTime(baseCutoff, time);
        f.exponentialRampToValueAtTime(envPeak, time + 0.006);
        f.exponentialRampToValueAtTime(envEnd, time + 0.006 + decayTime);
      });
      this._fEnv = { t0: time + 0.006, t1: time + 0.006 + decayTime, v0: envPeak, v1: envEnd };
    } else {
      this.filter1.frequency.setTargetAtTime(Math.max(60, baseCutoff + envDepth * 0.35), time, 0.03);
      this.filter2.frequency.setTargetAtTime(Math.max(60, baseCutoff + envDepth * 0.35), time, 0.03);
    }

    // Enveloppe de volume. L'attaque part du niveau où se trouve le VCA :
    // plus de saut brutal à zéro (clic) quand la note précédente sonne encore.
    const gateLen = step.slide || p.hold ? stepDur * 1.05 : stepDur * 0.56;
    this.vca.gain.cancelScheduledValues(time);
    this.vca.gain.setTargetAtTime(peakGain, time, glideFromPrev ? 0.01 : 0.0015);

    if (!step.slide && !p.hold) {
      this.vca.gain.setTargetAtTime(0.0001, time + gateLen, 0.018);
    }
  }

  /** Joue tout de suite une note (clavier du bas, menus des pas) */
  playLiveNote(semitone, octaveOffset = 0) {
    return this.ensureAudio().then(() => {
      if (!this.ctx) return;
      this.triggerStep(
        { note: semitone, octave: octaveOffset, gate: true, accent: false, slide: false },
        this.ctx.currentTime,
        0.35,
        false
      );
    });
  }

  /** v2.78 : 2e appui sur STOP = arrêt complet. Plus aucun son : la note tenue (même en HOLD), les échos du delay,
      la réverb et les effets sont coupés ; le son revient tout seul au prochain PLAY (ou après 2,5 s). */
  kill() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.vca.gain.cancelScheduledValues(now);
    this.vca.gain.setTargetAtTime(0.0001, now, 0.004);
    this._applied.idleGate = 'killed'; /* HOLD ne rouvre pas la note tant qu'on ne relance pas */
    if (this.outVol) { this.outVol.gain.cancelScheduledValues(now); this.outVol.gain.setTargetAtTime(0, now, 0.006); }
    if (this.delayFeedback) { this.delayFeedback.gain.cancelScheduledValues(now); this.delayFeedback.gain.setTargetAtTime(0, now, 0.004); }
    clearTimeout(this._killT);
    this._killed = true;
    this._killT = setTimeout(() => this.unkill(), 2500); /* les échos (2 s max) sont vidés : on remet le volume */
  }
  unkill() {
    clearTimeout(this._killT);
    if (!this._killed || !this.ctx) return;
    this._killed = false;
    const now = this.ctx.currentTime;
    delete this._applied.delayFb;
    this._applied.idleGate = this.params.hold; /* la note tenue reste coupée jusqu'au prochain arrêt normal */
    if (this.delayFeedback) this.delayFeedback.gain.cancelScheduledValues(now);
    this.syncAllParams();
    if (this.outVol) this.outVol.gain.setTargetAtTime(this.volume * this.volume, now, 0.01);
  }

  /** Coupe le son à l'arrêt du séquenceur et annule les notes déjà programmées */
  silence() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Sinon un slide peut rester tenu, ou la hauteur changer toute seule après STOP
    this.vca.gain.cancelScheduledValues(now);
    this.vco.frequency.cancelScheduledValues(now);
    this.subOsc.frequency.cancelScheduledValues(now);
    this.filter1.Q.cancelScheduledValues(now);
    this.filter2.Q.cancelScheduledValues(now);
    this._holdFilterAt(now);
    this._applied = {};
    this.syncAllParams();
  }
}

/* =========================================================================
   ÉTAT DE L'APPLICATION ET INTERFACE
   ========================================================================= */
const engine = new TS303Engine();

/** @type {StepData[]} */
let pattern = JSON.parse(JSON.stringify(DEFAULT_PRESETS[0].pattern));
let selectedStepIndex = 0;
let isDesktopMode = false;
let visualStepQueue = [];
let playingStepIndex = -1;

// Points d'accroche pour js/studio.js (mesures, automation, export, MIDI)
const studioHooks = { knobMoved: null, step: null, visual: null, loopLength: () => 16, loopOn: () => true, note: null, keyTap: null, start: null, deleteAuto: null, presetLoaded: null, loadMotion: null, autoMidi: null, drums: null };

// Éléments de la page
const chassis = document.getElementById('chassis');
const synthGrid = document.getElementById('synthGrid');
const stepGrid = document.getElementById('stepGrid');
const layoutToggleBtn = document.getElementById('layoutToggleBtn');
const layoutLabel = document.getElementById('layoutLabel');
const playBtn = document.getElementById('playBtn');
const stopBtn = document.getElementById('stopBtn');
const tpHint = document.getElementById('tpHint');
const runLed = document.getElementById('runLed');
const lcdStep = document.getElementById('lcdStep');
const lcdNote = document.getElementById('lcdNote');
const lcdBpm = document.getElementById('lcdBpm');
const lcdWave = document.getElementById('lcdWave');
const tempoSlider = document.getElementById('tempoSlider');
const tempoReadout = document.getElementById('tempoReadout');
const swingSlider = document.getElementById('swingSlider');
const swingReadout = document.getElementById('swingReadout');
const scopeCanvas = document.getElementById('scopeCanvas');
const scopeCtx = scopeCanvas.getContext('2d');

// Le navigateur peut suspendre le son (onglet caché, appel téléphonique sur iPhone) :
// on le réveille au retour sur la page et au geste suivant.
['pointerup', 'touchend', 'click', 'keydown'].forEach((type) => {
  window.addEventListener(type, () => engine.resumeIfNeeded(), { capture: true, passive: true });
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) engine.resumeIfNeeded();
});

/* -------------------------------------------------------------------------
   1. FORMAT TÉL / PC
   ------------------------------------------------------------------------- */
/* Trois formats : téléphone, tablette, ordinateur. Par défaut le synthé choisit tout seul selon
   l'appareil et la taille de la fenêtre ; le bouton MODE force un format ou revient à AUTO. */
let layoutChoice = 'auto'; // 'auto', 'tel', 'tab' ou 'pc'
function detectDevice() {
  const w = window.innerWidth;
  const small = Math.min(window.screen.width || w, window.screen.height || w);
  const touch = (navigator.maxTouchPoints || 0) > 0 && window.matchMedia('(pointer: coarse)').matches;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua) || (touch && small < 600) || w < 700) return 'tel';
  if (/iPad|Android|Tablet/i.test(ua) || touch || w < 1024) return 'tab';
  return 'pc';
}
function applyLayout() {
  const kind = layoutChoice === 'auto' ? detectDevice() : layoutChoice;
  isDesktopMode = kind === 'pc';
  chassis.classList.toggle('chassis-mobile', kind === 'tel');
  chassis.classList.toggle('chassis-tab', kind === 'tab');
  chassis.classList.toggle('chassis-pc', kind === 'pc');
  synthGrid.classList.toggle('lg:grid-cols-2', kind === 'pc');
  stepGrid.classList.toggle('lg:grid-cols-16', kind === 'pc');
  const names = { tel: 'TÉL', tab: 'TABLETTE', pc: 'PC' };
  layoutLabel.textContent = (layoutChoice === 'auto' ? 'AUTO: ' : 'MODE: ') + names[kind];
  document.documentElement.dataset.device = kind;
}
layoutToggleBtn.title = 'Format : AUTO (selon l\'appareil), puis téléphone, tablette, ordinateur';
layoutToggleBtn.addEventListener('click', () => {
  const order = ['auto', 'tel', 'tab', 'pc'];
  layoutChoice = order[(order.indexOf(layoutChoice) + 1) % order.length];
  applyLayout();
});
window.addEventListener('resize', () => { if (layoutChoice === 'auto') applyLayout(); });
applyLayout();

/* -------------------------------------------------------------------------
   2. POTARDS (glisser, molette, flèches du clavier)
   ------------------------------------------------------------------------- */
function formatKnobValue(param, val) {
  if (param === 'cutoff') return `${Math.round(val)} Hz`;
  if (param === 'resonance') return val.toFixed(1);
  if (param === 'envMod') return `${Math.round((val / 5200) * 100)}%`;
  if (param === 'decay') return `${val.toFixed(2)}s`;
  if (param === 'glide') return `${Math.round(val * 1000)}ms`;
  if (param === 'tune') return `${val > 0 ? '+' : ''}${val.toFixed(1)} st`;
  if (param === 'lfoRate') return `${val.toFixed(1)} Hz`;
  if (param === 'delayFb') return `${Math.round((val / 0.82) * 100)}%`;
  if (param === 'delayMix') return `${Math.round((val / 0.8) * 100)}%`;
  return `${Math.round(val * 100)}%`;
}

function updateKnobVisual(wrap, val) {
  const min = parseFloat(wrap.dataset.min);
  const max = parseFloat(wrap.dataset.max);
  const isExp = wrap.dataset.exp === '1';
  let norm = 0;
  if (isExp) {
    norm = Math.log(val / min) / Math.log(max / min);
  } else {
    norm = (val - min) / (max - min);
  }
  norm = Math.max(0, Math.min(1, norm));
  const deg = -135 + norm * 270;
  const body = wrap.querySelector('.knob-body');
  const readout = wrap.querySelector('.knob-value');
  const text = formatKnobValue(wrap.dataset.param, val);
  body.style.transform = `rotate(${deg}deg)`;
  body.setAttribute('aria-valuenow', String(Math.round(val * 1000) / 1000));
  body.setAttribute('aria-valuetext', text);
  readout.textContent = text;
}

// Sur écran tactile, toucher un potard ouvre un panneau de grands curseurs verticaux, sur toute
// la hauteur de l'écran : un par potard de la même rangée. Le panneau reste 2 secondes après le
// dernier geste, puis se replie. En haut à gauche, un rappel du bouton REC.
const knobApi = {}; // param -> { wrap, getNorm, applyNorm, label, text }
const knobSlider = (() => {
  const HIDE_MS = 2000;
  let el = null;
  let row = null;
  let recBtn = null;
  let shown = [];       // params affichés
  let selected = [];    // curseurs sélectionnés (touchés depuis l'ouverture) : cibles du bouton DEL
  let open = false;
  let holds = 0;        // doigts posés sur un potard ou un curseur
  let hideTimer = null;
  let refreshTimer = null;

  function make() {
    el = document.createElement('div');
    el.className = 'kpn';
    // Bandeau du haut : rappels de REC, OVERDUB et CLICK, mesure en cours, DEL des curseurs sélectionnés
    el.innerHTML = '<div class="kpn-bar">'
      + '<button type="button" class="kpn-b kpn-rec" data-main="autoRecBtn" aria-pressed="false"><i>●</i> REC</button>'
      + '<button type="button" class="kpn-b kpn-dub" data-main="autoDubBtn" aria-pressed="false"><i>⊕</i> OVERDUB</button>'
      + '<span class="kpn-meas"><small>MESURE</small><b>1/1</b></span>'
      + '<button type="button" class="kpn-b kpn-click" data-main="metroBtn" aria-pressed="false"><i>♪</i> CLICK</button>'
      + '<button type="button" class="kpn-b kpn-del" disabled><i>✕</i> DEL</button>'
      + '</div><div class="kpn-row"></div>';
    document.body.appendChild(el);
    row = el.querySelector('.kpn-row');
    recBtn = el.querySelector('.kpn-rec');
    // Rappels : même action et même état allumé que les boutons du panneau TRANSPORT
    el.querySelectorAll('[data-main]').forEach((btn) => btn.addEventListener('click', () => {
      const main = document.getElementById(btn.dataset.main);
      if (main) main.click();
      syncRec();
      touch();
    }));
    // DEL : efface les mouvements enregistrés des seuls curseurs sélectionnés
    el.querySelector('.kpn-del').addEventListener('click', () => {
      if (studioHooks.deleteAuto) studioHooks.deleteAuto(selected.slice());
      syncRec();
      touch();
    });
  }
  function select(param, only) {
    if (only) selected = [];
    if (!selected.includes(param)) selected.push(param);
    row.querySelectorAll('.kps').forEach((box) => box.classList.toggle('cur', selected.includes(box.dataset.kp)));
  }
  function syncRec() {
    if (!recBtn) return;
    el.querySelectorAll('[data-main]').forEach((btn) => {
      const main = document.getElementById(btn.dataset.main);
      const on = !!(main && main.classList.contains('lit'));
      btn.classList.toggle('lit', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const bar = document.getElementById('lcdBar');
    if (bar) el.querySelector('.kpn-meas b').textContent = bar.textContent;
    // DEL n'est actif que si un curseur sélectionné a des mouvements enregistrés
    const del = el.querySelector('.kpn-del');
    const has = selected.some((param) => knobApi[param] && knobApi[param].wrap.classList.contains('has-auto'));
    del.disabled = !has;
    del.classList.toggle('lit', has);
    row.querySelectorAll('.kps').forEach((box) => box.classList.toggle('auto', knobApi[box.dataset.kp].wrap.classList.contains('has-auto')));
  }
  function refresh() {
    if (!open) return;
    shown.forEach((param) => {
      const api = knobApi[param];
      const box = row.querySelector(`[data-kp="${param}"]`);
      if (!api || !box) return;
      const p = Math.max(0, Math.min(1, api.getNorm())) * 100;
      box.querySelector('.ksl-f').style.height = p + '%';
      box.querySelector('.ksl-h').style.bottom = p + '%';
      box.querySelector('em').textContent = api.text();
    });
    syncRec();
  }
  function close() {
    open = false;
    selected = [];
    clearInterval(refreshTimer);
    if (el) el.classList.remove('on');
  }
  /** Relance le compte à rebours de 2 secondes */
  function touch() {
    clearTimeout(hideTimer);
    if (holds <= 0) hideTimer = setTimeout(close, HIDE_MS);
  }
  const range = () => Math.max(200, window.innerHeight - 180);

  /** Ouvre le panneau pour la rangée du potard touché */
  function show(wrap) {
    if (!el) make();
    // Les potards de la même rangée : même conteneur, même hauteur à l'écran
    const top = wrap.getBoundingClientRect().top;
    let mates = Array.from(wrap.parentElement.querySelectorAll(':scope > .knob-wrap'))
      .filter((w) => Math.abs(w.getBoundingClientRect().top - top) < 12);
    const max = Math.max(1, Math.floor((window.innerWidth - 12) / 84));
    if (mates.length > max) {
      const i = mates.indexOf(wrap);
      const start = Math.max(0, Math.min(mates.length - max, i - Math.floor(max / 2)));
      mates = mates.slice(start, start + max);
    }
    const params = mates.map((w) => w.dataset.param);
    let rebuilt = false;
    if (!open || params.join() !== shown.join()) {
      rebuilt = true;
      shown = params;
      row.innerHTML = params.map((param) => `<div class="kps" data-kp="${param}"><b>${knobApi[param].label}</b><em></em><div class="ksl-t"><i class="ksl-f"></i><i class="ksl-h"></i></div></div>`).join('');
      const first = mates[0].getBoundingClientRect();
      const last = mates[mates.length - 1].getBoundingClientRect();
      const width = params.length * 84 - 8;
      const center = (first.left + last.right) / 2;
      row.style.left = Math.max(6, Math.min(window.innerWidth - width - 6, center - width / 2)) + 'px';
      el.style.setProperty('--oy', (top + first.height / 2) + 'px');
    }
    select(wrap.dataset.param, rebuilt); // nouvelle rangée : la sélection repart de ce potard
    open = true;
    el.classList.add('on');
    clearInterval(refreshTimer);
    refreshTimer = setInterval(refresh, 120); // suit aussi l'automation et le MIDI
    refresh();
  }

  // Les curseurs du panneau se règlent directement au doigt
  document.addEventListener('pointerdown', (e) => {
    const box = e.target.closest ? e.target.closest('.kps') : null;
    if (!box || !open) return;
    const api = knobApi[box.dataset.kp];
    if (!api) return;
    e.preventDefault();
    engine.ensureAudio();
    select(box.dataset.kp, false);
    const id = e.pointerId;
    /* v2.36 : le curseur se cale sur le point touché, et glisser repart de ce point (le son suit) */
    const track = box.querySelector('.ksl-t').getBoundingClientRect();
    const at = (y) => Math.max(0, Math.min(1, (track.bottom - y) / Math.max(1, track.height)));
    api.applyNorm(at(e.clientY));
    refresh();
    try { box.setPointerCapture(id); } catch (err) { /* sans importance */ }
    holds++;
    clearTimeout(hideTimer);
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      api.applyNorm(at(ev.clientY));
      refresh();
    };
    const up = (ev) => {
      if (ev.pointerId !== id) return;
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', up);
      holds = Math.max(0, holds - 1);
      touch();
    };
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
  });

  return {
    get on() { return open; },
    get range() { return range(); },
    show,
    refresh,
    hold() { holds++; clearTimeout(hideTimer); },
    release() { holds = Math.max(0, holds - 1); touch(); }
  };
})();

document.querySelectorAll('.knob-wrap').forEach((wrap) => {
  const param = wrap.dataset.param;
  const min = parseFloat(wrap.dataset.min);
  const max = parseFloat(wrap.dataset.max);
  const step = parseFloat(wrap.dataset.step) || 0;
  const isExp = wrap.dataset.exp === '1';
  const body = wrap.querySelector('.knob-body');
  let currentVal = parseFloat(wrap.dataset.val);

  // Utilisable au clavier et annoncé par les lecteurs d'écran
  body.setAttribute('role', 'slider');
  body.setAttribute('tabindex', '0');
  body.setAttribute('aria-label', wrap.querySelector('.knob-label').textContent);
  body.setAttribute('aria-valuemin', String(min));
  body.setAttribute('aria-valuemax', String(max));
  body.setAttribute('aria-orientation', 'vertical');

  updateKnobVisual(wrap, currentVal);

  const clamp = (v) => Math.max(min, Math.min(max, v));

  // Arrondit au pas du potard (0,1 demi-ton pour TUNE, 1 Hz pour CUTOFF...) :
  // les valeurs affichées sont les valeurs réellement jouées.
  const snap = (v) => {
    if (!step) return clamp(v);
    return clamp(parseFloat((min + Math.round((v - min) / step) * step).toFixed(6)));
  };

  const setValue = (val) => {
    if (val === currentVal) return;
    const prev = currentVal;
    currentVal = val;
    engine.params[param] = currentVal;
    updateKnobVisual(wrap, currentVal);
    engine.syncAllParams();
    if (studioHooks.knobMoved) studioHooks.knobMoved(param, currentVal, prev);
  };

  const normToValue = (norm) => {
    norm = Math.max(0, Math.min(1, norm));
    return isExp ? min * Math.pow(max / min, norm) : min + norm * (max - min);
  };

  const applyNorm = (norm) => setValue(snap(normToValue(norm)));
  wrap.applyNorm = applyNorm; // potard piloté par un contrôleur MIDI

  // Affiche une valeur rejouée par l'automation, sans toucher au moteur
  wrap.showKnobValue = (val) => {
    if (val === currentVal) return;
    currentVal = clamp(val);
    updateKnobVisual(wrap, currentVal);
  };

  // Utilisé au chargement d'un preset (valeur exacte, sans arrondi)
  wrap.setKnobValue = (val) => {
    currentVal = clamp(val);
    engine.params[param] = currentVal;
    updateKnobVisual(wrap, currentVal);
  };

  const getCurrentNorm = () => {
    if (isExp) return Math.log(currentVal / min) / Math.log(max / min);
    return (currentVal - min) / (max - min);
  };
  knobApi[param] = {
    wrap,
    getNorm: getCurrentNorm,
    applyNorm,
    valueAt: (norm) => snap(normToValue(Math.max(0, Math.min(1, norm)))), /* v2.35 : RANDOM AUTOMATION écrit des valeurs sans bouger le potard */
    label: wrap.querySelector('.knob-label').textContent,
    text: () => wrap.querySelector('.knob-value').textContent
  };

  // Glisser vers le haut ou le bas (souris, doigt, stylet)
  let dragId = null;
  let startY = 0;
  let startNorm = 0;
  let touchDrag = false;

  body.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    engine.ensureAudio();
    body.focus({ preventScroll: true });
    dragId = e.pointerId;
    startY = e.clientY;
    startNorm = getCurrentNorm();
    try { body.setPointerCapture(e.pointerId); } catch (err) { /* sans importance */ }
    touchDrag = e.pointerType !== 'mouse';
    if (touchDrag) { knobSlider.show(wrap); knobSlider.hold(); }
  });

  body.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    applyNorm(startNorm + (startY - e.clientY) / (touchDrag ? knobSlider.range : 130));
    if (touchDrag) knobSlider.refresh();
  });

  const endDrag = (e) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    if (touchDrag) { touchDrag = false; knobSlider.release(); }
  };
  body.addEventListener('pointerup', endDrag);
  body.addEventListener('pointercancel', endDrag);

  body.addEventListener('wheel', (e) => {
    e.preventDefault();
    engine.ensureAudio();
    const stepDelta = e.deltaY < 0 ? 0.035 : -0.035;
    applyNorm(getCurrentNorm() + stepDelta);
  }, { passive: false });

  // Flèches : réglage fin. Page haut / bas : grands pas. Début / Fin : butées.
  body.addEventListener('keydown', (e) => {
    let dir = 0;
    let amount = 0.01;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') dir = 1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') dir = -1;
    else if (e.key === 'PageUp') { dir = 1; amount = 0.1; }
    else if (e.key === 'PageDown') { dir = -1; amount = 0.1; }
    else if (e.key === 'Home') { e.preventDefault(); setValue(min); return; }
    else if (e.key === 'End') { e.preventDefault(); setValue(max); return; }
    else return;
    e.preventDefault();
    let next = snap(normToValue(getCurrentNorm() + dir * amount));
    if (next === currentVal && step) next = snap(currentVal + dir * step); // au moins un cran
    setValue(next);
  });
});

/* -------------------------------------------------------------------------
   3. INTERRUPTEURS ET BOUTONS D'EFFETS
   ------------------------------------------------------------------------- */
const switchSetters = {};

function bindHardwareSwitch(id, paramKey, parseFn, onChange) {
  const el = document.getElementById(id);
  const opts = Array.from(el.querySelectorAll('.hw-switch-opt'));
  const baseLabel = el.getAttribute('aria-label') || '';

  const select = (target) => {
    const val = parseFn(target.dataset.val);
    opts.forEach((o) => o.classList.remove('active', 'active-amber'));
    target.classList.add(id === 'holdSwitch' && val ? 'active-amber' : 'active');
    el.setAttribute('aria-label', `${baseLabel} : ${target.textContent}`);
    engine.params[paramKey] = val;
    if (onChange) onChange(val);
  };

  // Utilisé au chargement d'un preset
  switchSetters[paramKey] = (val) => {
    const target = opts.find((o) => parseFn(o.dataset.val) === val);
    if (target) select(target);
  };

  const activeIndex = () => opts.findIndex((o) => o.classList.contains('active') || o.classList.contains('active-amber'));
  select(opts[Math.max(0, activeIndex())]);

  // Un clic sur une position éteinte la choisit ; sinon on passe à la suivante
  const activate = (clicked) => {
    engine.ensureAudio();
    const current = activeIndex();
    const direct = opts.indexOf(clicked);
    select(opts[direct >= 0 && direct !== current ? direct : (current + 1) % opts.length]);
    engine.syncAllParams();
  };

  el.addEventListener('click', (e) => activate(e.target.closest('.hw-switch-opt')));
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    activate(null);
  });
}

bindHardwareSwitch('waveSwitch', 'waveform', (v) => v, (v) => {
  lcdWave.textContent = v === 'sawtooth' ? 'SAW' : 'SQR';
});
bindHardwareSwitch('subOctSwitch', 'subOctave', (v) => parseInt(v, 10));
bindHardwareSwitch('holdSwitch', 'hold', (v) => v === '1');
bindHardwareSwitch('lfoWaveSwitch', 'lfoWave', (v) => v);
bindHardwareSwitch('lfoTargetSwitch', 'lfoTarget', (v) => v);
bindHardwareSwitch('delayDivSwitch', 'delayDiv', (v) => parseFloat(v));

// Boutons DRV et DLY
const driveBypassBtn = document.getElementById('driveBypassBtn');
const delayBypassBtn = document.getElementById('delayBypassBtn');
const driveLed = document.getElementById('driveLed');
const delayLed = document.getElementById('delayLed');

const revBypassBtn = document.getElementById('revBypassBtn');
const fxBypassBtn = document.getElementById('fxBypassBtn');
function refreshBypassLeds() {
  document.getElementById('revLed').classList.toggle('on-green', !!engine.params.revOn);
  document.getElementById('fxLed').classList.toggle('on-green', !!engine.params.fxOn);
  revBypassBtn.setAttribute('aria-pressed', String(!!engine.params.revOn));
  fxBypassBtn.setAttribute('aria-pressed', String(!!engine.params.fxOn));
  driveLed.classList.toggle('on-red', engine.params.driveOn);
  delayLed.classList.toggle('on-amber', engine.params.delayOn);
  driveBypassBtn.setAttribute('aria-pressed', String(engine.params.driveOn));
  delayBypassBtn.setAttribute('aria-pressed', String(engine.params.delayOn));
}

driveBypassBtn.addEventListener('click', () => {
  engine.ensureAudio();
  engine.params.driveOn = !engine.params.driveOn;
  refreshBypassLeds();
  engine.syncAllParams();
});

[[revBypassBtn, 'revOn'], [fxBypassBtn, 'fxOn']].forEach(([btn, key]) => btn.addEventListener('click', () => {
  engine.ensureAudio();
  engine.params[key] = !engine.params[key];
  refreshBypassLeds();
  engine.syncAllParams();
}));

delayBypassBtn.addEventListener('click', () => {
  engine.ensureAudio();
  engine.params.delayOn = !engine.params.delayOn;
  refreshBypassLeds();
  engine.syncAllParams();
});

/* -------------------------------------------------------------------------
   4. SÉQUENCEUR 16 PAS : GRILLE ET HORLOGE
   ------------------------------------------------------------------------- */
/** Les 16 cases sont créées une seule fois, puis seulement mises à jour */
const stepCells = [];

function selectStep(idx) {
  const old = stepCells[selectedStepIndex];
  if (old) { old.cell.classList.remove('is-selected'); if (old.col) old.col.classList.remove('is-selected'); }
  selectedStepIndex = idx;
  const cur = stepCells[idx];
  if (cur) { cur.cell.classList.add('is-selected'); if (cur.col) cur.col.classList.add('is-selected'); }
}

function updateStepCell(idx) {
  const ui = stepCells[idx];
  const step = pattern[idx];
  if (!ui || !step) return;
  ui.led.classList.toggle('on-amber', step.gate);
  ui.noteSel.value = String(step.note);
  ui.octSel.value = String(step.octave);
  ui.gateBtn.classList.toggle('on-gate', step.gate);
  ui.accBtn.classList.toggle('on-acc', step.accent);
  ui.slideBtn.classList.toggle('on-slide', step.slide);
  // Lisible d'un coup d'œil : un pas muet est grisé, les boutons disent ce qu'ils font
  ui.cell.classList.toggle('muted', !step.gate);
  ui.gateBtn.textContent = step.gate ? '♪ JOUE' : 'MUET';
  // Aperçu de la mélodie : un point par pas, placé selon la hauteur de la note
  if (ui.dot) {
    const height = Math.max(0, Math.min(35, step.note + (step.octave + 1) * 12));
    ui.dot.style.bottom = `${4 + (height / 35) * 78}%`;
    ui.col.classList.toggle('off', !step.gate);
    ui.col.classList.toggle('acc', step.gate && step.accent);
    ui.col.classList.toggle('slide', step.gate && step.slide);
    ui.col.title = step.gate ? `Pas ${idx + 1} : ${NOTE_NAMES[step.note]}${2 + step.octave}${step.accent ? ', accent' : ''}${step.slide ? ', slide' : ''}` : `Pas ${idx + 1} : muet`;
  }
  ui.gateBtn.setAttribute('aria-pressed', String(step.gate));
  ui.accBtn.setAttribute('aria-pressed', String(step.accent));
  ui.slideBtn.setAttribute('aria-pressed', String(step.slide));
}

function buildSequencerGrid() {
  stepGrid.innerHTML = '';
  stepCells.length = 0;
  const roll = document.getElementById('stepRoll');
  if (roll) roll.innerHTML = '';
  for (let idx = 0; idx < 16; idx++) {
    const cell = document.createElement('div');
    cell.className = 'step-cell';
    cell.dataset.step = idx;

    // Ligne du haut : numéro du pas + LED
    const topRow = document.createElement('div');
    topRow.className = 'w-full flex items-center justify-between px-0.5 cursor-pointer';
    const num = document.createElement('span');
    num.className = 'step-num';
    num.textContent = String(idx + 1);
    // Les pas vont par 4 : un temps. Le premier de chaque temps porte son numéro.
    cell.classList.toggle('beat-alt', Math.floor(idx / 4) % 2 === 1);
    if (idx % 4 === 0) {
      cell.classList.add('beat-start');
      const tag = document.createElement('span');
      tag.className = 'step-beat';
      tag.textContent = `TEMPS ${idx / 4 + 1}`;
      num.appendChild(tag);
    }
    const led = document.createElement('span');
    led.className = 'led';
    led.id = `stepLed-${idx}`;
    topRow.append(num, led);

    // Menu de note
    const noteSel = document.createElement('select');
    noteSel.className = 'hw-select';
    noteSel.setAttribute('aria-label', `Note du pas ${idx + 1}`);
    NOTE_NAMES.forEach((name, nIdx) => {
      const opt = document.createElement('option');
      opt.value = nIdx;
      opt.textContent = name;
      noteSel.appendChild(opt);
    });
    noteSel.addEventListener('change', () => {
      const step = pattern[idx];
      step.note = parseInt(noteSel.value, 10);
      selectStep(idx);
      engine.playLiveNote(step.note, step.octave);
    });

    // Menu d'octave
    const octSel = document.createElement('select');
    octSel.className = 'hw-select';
    octSel.setAttribute('aria-label', `Octave du pas ${idx + 1}`);
    [-1, 0, 1].forEach((oct) => {
      const opt = document.createElement('option');
      opt.value = oct;
      opt.textContent = oct === -1 ? '▼ GRAVE' : oct === 0 ? '● MOYEN' : '▲ AIGU';
      octSel.appendChild(opt);
    });
    octSel.addEventListener('change', () => {
      const step = pattern[idx];
      step.octave = parseInt(octSel.value, 10);
      selectStep(idx);
      engine.playLiveNote(step.note, step.octave);
    });

    // Boutons GATE / ACC / SLIDE
    const makeFlag = (label, key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-flag';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        pattern[idx][key] = !pattern[idx][key];
        selectStep(idx);
        updateStepCell(idx);
      });
      return btn;
    };
    const gateBtn = makeFlag('♪ JOUE', 'gate');
    const accBtn = makeFlag('ACCENT', 'accent');
    const slideBtn = makeFlag('SLIDE ↗', 'slide');
    gateBtn.title = 'La note de ce pas sonne, ou reste muette';
    accBtn.title = 'Accent : la note est jouée plus fort';
    slideBtn.title = 'Slide : la note glisse vers la suivante, sans coupure';
    gateBtn.setAttribute('aria-label', `Pas ${idx + 1} : joué ou muet`);
    accBtn.setAttribute('aria-label', `Pas ${idx + 1} : accent`);
    slideBtn.setAttribute('aria-label', `Pas ${idx + 1} : slide`);

    // Un clic n'importe où sur la case la sélectionne
    cell.addEventListener('click', () => selectStep(idx));

    cell.append(topRow, noteSel, octSel, gateBtn, accBtn, slideBtn);
    stepGrid.appendChild(cell);

    // Colonne correspondante dans l'aperçu de la mélodie
    let col = null;
    let dot = null;
    if (roll) {
      col = document.createElement('button');
      col.type = 'button';
      col.className = `roll-col${idx % 4 === 0 ? ' beat-start' : ''}`;
      col.setAttribute('aria-label', `Sélectionner le pas ${idx + 1}`);
      dot = document.createElement('i');
      col.appendChild(dot);
      col.addEventListener('click', () => selectStep(idx));
      roll.appendChild(col);
    }
    stepCells.push({ cell, led, noteSel, octSel, gateBtn, accBtn, slideBtn, col, dot });
  }
}

/** Met la grille en accord avec le motif (sans rien reconstruire) */
function renderSequencerGrid() {
  if (stepCells.length !== 16) buildSequencerGrid();
  for (let idx = 0; idx < 16; idx++) updateStepCell(idx);
  selectStep(selectedStepIndex);
}

function setPlayingStep(idx) {
  if (idx === playingStepIndex) return;
  const was = stepCells[playingStepIndex];
  if (was) { was.cell.classList.remove('is-playing', 'beat', 'beat1'); if (was.col) was.col.classList.remove('is-playing'); }
  playingStepIndex = idx;
  const now = stepCells[idx];
  if (now) {
    now.cell.classList.add('is-playing');
    if (now.col) now.col.classList.add('is-playing');
    /* v2.43 : sur chaque temps, la case jouée clignote comme le cadre MESURE (vert, rouge sur le 1) */
    if (idx % 4 === 0) { void now.cell.offsetWidth; now.cell.classList.add(idx === 0 ? 'beat1' : 'beat'); }
  }
}

/** Durée d'un pas, swing compris (les pas pairs s'allongent, les impairs raccourcissent) */
function stepDuration(sIdx) {
  const sixteenthBase = 60 / engine.bpm / 4;
  const swingRatio = (engine.swing / 100) * 0.65;
  return sIdx % 2 === 1 ? sixteenthBase * (1 - swingRatio) : sixteenthBase * (1 + swingRatio);
}

/**
 * Horloge du séquenceur : programme les notes un peu à l'avance sur l'horloge audio.
 * Onglet caché : le navigateur ralentit les minuteries, donc on prévoit plus loin.
 */
function scheduleSequencer() {
  if (!engine.isPlaying || !engine.ctx) return;
  const now = engine.ctx.currentTime;
  const lookaheadSec = document.hidden ? 1.5 : 0.1;

  // LOOP éteint : la dernière mesure est programmée, on attend qu'elle ait fini de sonner
  if (engine.endAt != null) {
    if (now >= engine.endAt) stopTransport();
    return;
  }

  // Très en retard (page figée un moment) : on saute les pas manqués au lieu de
  // les jouer tous d'un coup, en restant calé sur le tempo.
  while (engine.nextNoteTime < now - 0.05) {
    engine.nextNoteTime += stepDuration(engine.currentStep);
    engine.currentStep = (engine.currentStep + 1) % 16;
    engine.loopStep = (engine.loopStep + 1) % studioHooks.loopLength();
  }

  while (engine.nextNoteTime < now + lookaheadSec) {
    /* v2.40 : SYNC, le preset choisi pendant la lecture arrive pile sur le premier temps de la mesure */
    if (engine.currentStep === 0 && studioHooks.barStart) studioHooks.barStart();
    const sIdx = engine.currentStep;
    /* v2.33 : VARIATIONS, la mélodie de la mesure se choisit sur son premier temps, jamais entre deux temps */
    const prevPat = engine.barPat || pattern;
    if (sIdx === 0 || !engine.barPat) engine.barPat = (studioHooks.barPattern && studioHooks.barPattern(sIdx === 0)) || null;
    const pat = engine.barPat || pattern;
    let step = pat[sIdx];
    const prevStep = sIdx === 0 ? prevPat[15] : pat[sIdx - 1];
    let glideFromPrev = prevStep.gate && prevStep.slide;
    // Arpégiateur : le pas garde son rythme, la note vient du clavier
    const arp = studioHooks.note && studioHooks.note(step, glideFromPrev);
    if (arp) { step = arp.step; glideFromPrev = arp.glide; }
    const stepDur = stepDuration(sIdx);
    const loopPos = engine.loopStep % studioHooks.loopLength();

    // Mouvements de potards enregistrés : appliqués juste avant la note
    if (studioHooks.step) studioHooks.step(loopPos, engine.nextNoteTime);
    if (studioHooks.drums) studioHooks.drums(loopPos, engine.nextNoteTime);

    if (step.gate) {
      engine.triggerStep(step, engine.nextNoteTime, stepDur, glideFromPrev);
    } else if (!engine.params.hold) {
      engine.vca.gain.setTargetAtTime(0.0001, engine.nextNoteTime, 0.015);
    }

    visualStepQueue.push({ step: sIdx, time: engine.nextNoteTime, loopPos, played: step });

    engine.nextNoteTime += stepDur;
    engine.currentStep = (engine.currentStep + 1) % 16;
    engine.loopStep = (loopPos + 1) % studioHooks.loopLength();

    if (engine.loopStep === 0 && !studioHooks.loopOn()) {
      engine.endAt = engine.nextNoteTime;
      if (!engine.params.hold) engine.vca.gain.setTargetAtTime(0.0001, engine.endAt, 0.015);
      break;
    }
  }
  if (visualStepQueue.length > 64) visualStepQueue.splice(0, visualStepQueue.length - 64);
}

/**
 * Minuterie du séquenceur. Elle tourne dans un Worker, que le navigateur
 * ne ralentit pas quand l'onglet passe en arrière-plan ; à défaut, minuterie classique.
 */
const sequencerTicker = (() => {
  const TICK_MS = 25;
  let worker = null;
  let fallbackId = null;
  let running = false;

  const startFallback = () => {
    if (fallbackId === null) fallbackId = setInterval(scheduleSequencer, TICK_MS);
  };

  try {
    const code = `let id=null;onmessage=function(e){if(e.data==='start'){if(id===null)id=setInterval(function(){postMessage(0)},${TICK_MS})}else{clearInterval(id);id=null}}`;
    const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    worker = new Worker(url);
    worker.onmessage = scheduleSequencer;
    worker.onerror = () => {
      worker = null;
      if (running) startFallback();
    };
  } catch (err) {
    worker = null;
  }

  return {
    start() {
      running = true;
      if (worker) worker.postMessage('start');
      else startFallback();
    },
    stop() {
      running = false;
      if (worker) worker.postMessage('stop');
      clearInterval(fallbackId);
      fallbackId = null;
    }
  };
})();

// Au moment où l'onglet se cache, on programme tout de suite la suite
document.addEventListener('visibilitychange', scheduleSequencer);

let transportBusy = false;

function refreshTransportUI() {
  playBtn.classList.toggle('lit', engine.isPlaying);
  playBtn.setAttribute('aria-pressed', String(engine.isPlaying));
  stopBtn.classList.toggle('lit', !engine.isPlaying);
  runLed.classList.toggle('on-red', engine.isPlaying);
  tpHint.textContent = engine.isPlaying ? 'LECTURE' : 'PRÊT';
}

function flashStopKill() {
  stopBtn.classList.remove('kill'); void stopBtn.offsetWidth; stopBtn.classList.add('kill');
  tpHint.textContent = 'TOUT COUPÉ';
}

/** PLAY : lance la lecture ; si elle tourne déjà, repart du premier pas */
async function startTransport() {
  engine.unkill();
  if (transportBusy) return;
  transportBusy = true;
  try {
    // Ne reste pas bloqué si le navigateur tarde à donner le son
    await Promise.race([engine.ensureAudio(), new Promise((resolve) => setTimeout(resolve, 400))]);
  } finally {
    transportBusy = false;
  }
  if (!engine.ctx) return;
  if (engine.isPlaying) engine.silence(); // coupe les notes déjà programmées avant de repartir
  engine.isPlaying = true;
  engine.currentStep = 0;
  engine.loopStep = 0;
  engine.endAt = null;
  if (studioHooks.start) studioHooks.start();
  engine.nextNoteTime = engine.ctx.currentTime + 0.04;
  visualStepQueue = [];
  refreshTransportUI();
  scheduleSequencer();
  sequencerTicker.start();
}

function stopTransport() {
  /* v2.78 : déjà arrêté, un nouvel appui sur STOP coupe tout ce qui sonne encore */
  if (!engine.isPlaying) { engine.kill(); flashStopKill(); return; }
  engine.isPlaying = false;
  engine.endAt = null;
  sequencerTicker.stop();
  visualStepQueue = [];
  setPlayingStep(-1);
  engine.silence();
  refreshTransportUI();
}

// Bascule lecture / arrêt (pad MIDI)
function togglePlayStop() {
  if (engine.isPlaying) { stopTransport(); return Promise.resolve(); }
  return startTransport();
}

playBtn.addEventListener('click', startTransport);
stopBtn.addEventListener('click', stopTransport);

// Tempo et swing
let tempoLocked = false;
tempoSlider.addEventListener('input', (e) => {
  engine.bpm = parseInt(e.target.value, 10);
  tempoReadout.textContent = engine.bpm;
  document.getElementById('tempoBigVal').textContent = engine.bpm;
  lcdBpm.textContent = engine.bpm;
  engine.syncAllParams();
});

swingSlider.addEventListener('input', (e) => {
  engine.swing = parseInt(e.target.value, 10);
  swingReadout.textContent = `${engine.swing}%`;
});

// ACID GEN : ligne aléatoire (gammes mineures / phrygienne dominante, slides et accents)
document.getElementById('acidGenBtn').addEventListener('click', () => {
  engine.ensureAudio();
  const scales = [
    [0, 3, 5, 7, 10],       // pentatonique mineure
    [0, 1, 4, 5, 7, 8, 10], // phrygienne dominante
    [0, 2, 3, 5, 7, 8, 10]  // mineure naturelle
  ];
  const scale = scales[Math.floor(Math.random() * scales.length)];
  const rootShift = [0, 5, 7, 3][Math.floor(Math.random() * 4)];

  pattern = Array.from({ length: 16 }, (_, i) => {
    const isDownbeat = i % 4 === 0;
    const gate = isDownbeat ? true : Math.random() > 0.24;
    const rawNote = scale[Math.floor(Math.random() * scale.length)];
    const note = (rawNote + rootShift) % 12;
    const octRand = Math.random();
    const octave = octRand < 0.22 ? -1 : octRand > 0.72 ? 1 : 0;
    const accent = gate && (isDownbeat || Math.random() > 0.64);
    const slide = gate && Math.random() > 0.68;
    return { note, octave, gate, accent, slide };
  });
  renderSequencerGrid();
});

// Presets
const presetSelect = document.getElementById('presetSelect');
const savePresetBtn = document.getElementById('savePresetBtn');
const copyPresetsBtn = document.getElementById('copyPresetsBtn');
const PRESET_STORAGE_KEY = 'shnopia-ts303-presets';

/** 4 emplacements : null = preset par défaut, sinon { pattern, params, bpm, swing } */
let userPresets = [null, null, null, null];
try {
  const stored = JSON.parse(localStorage.getItem(PRESET_STORAGE_KEY));
  if (Array.isArray(stored)) {
    userPresets = userPresets.map((_, i) => {
      const p = stored[i];
      return p && Array.isArray(p.pattern) && p.pattern.length === 16 && p.pattern.every(Boolean) && p.params ? p : null;
    });
  }
} catch (err) {
  console.warn('Presets enregistrés illisibles', err);
}

function refreshPresetLabels() {
  userPresets.forEach((p, i) => {
    const opt = presetSelect.querySelector(`option[value="${i}"]`); /* v2.78 : les presets Rask HDK passent devant, on cherche le PAT par sa valeur */
    if (p && opt) opt.textContent = `PAT ${i + 1}: PERSO ✓`;
  });
  copyPresetsBtn.hidden = !userPresets.every(Boolean);
}

// Types de distorsion et de delay : deux menus dans le module 05
const driveTypeSel = document.getElementById('driveTypeSel');
const delayTypeSel = document.getElementById('delayTypeSel');
driveTypeSel.innerHTML = Object.keys(DRIVE_TYPES).map((k) => `<option value="${k}">${DRIVE_TYPES[k].name}</option>`).join('');
delayTypeSel.innerHTML = Object.keys(DELAY_TYPES).map((k) => `<option value="${k}">${DELAY_TYPES[k].name}</option>`).join('');
/** Met les deux menus (et le moteur) en accord avec des réglages chargés */
const revTypeSel = document.getElementById('revTypeSel');
const fxTypeSel = document.getElementById('fxTypeSel');
revTypeSel.innerHTML = Object.keys(REV_TYPES).map((k) => `<option value="${k}">${REV_TYPES[k].name}</option>`).join('');
fxTypeSel.innerHTML = Object.keys(MFX_TYPES).map((k) => `<option value="${k}">${MFX_TYPES[k].name}</option>`).join('');
function applyFxTypes(params) {
  engine.params.driveType = DRIVE_TYPES[params && params.driveType] ? params.driveType : 'soft';
  engine.params.delayType = DELAY_TYPES[params && params.delayType] ? params.delayType : 'tape';
  engine.params.revType = REV_TYPES[params && params.revType] ? params.revType : 'hall';
  engine.params.fxType = MFX_TYPES[params && params.fxType] ? params.fxType : 'chorus';
  /* v2.45 : REVERB et MULTI FX éteints sauf si le réglage les allume */
  engine.params.revOn = !!(params && params.revOn === true);
  engine.params.fxOn = !!(params && params.fxOn === true);
  driveTypeSel.value = engine.params.driveType;
  delayTypeSel.value = engine.params.delayType;
  revTypeSel.value = engine.params.revType;
  fxTypeSel.value = engine.params.fxType;
  if (typeof refreshBypassLeds === 'function') refreshBypassLeds();
}
revTypeSel.addEventListener('change', () => { engine.ensureAudio(); engine.params.revType = revTypeSel.value; engine.syncAllParams(); });
fxTypeSel.addEventListener('change', () => { engine.ensureAudio(); engine.params.fxType = fxTypeSel.value; engine.syncAllParams(); });
driveTypeSel.addEventListener('change', () => { engine.ensureAudio(); engine.params.driveType = driveTypeSel.value; engine.syncAllParams(); });
delayTypeSel.addEventListener('change', () => { engine.ensureAudio(); engine.params.delayType = delayTypeSel.value; engine.syncAllParams(); });
applyFxTypes(engine.params);

/* Presets d'usine : DRV MIX et DLY MIX plafonnés à 25 % au chargement (on peut remonter ensuite à la main).
   Un preset que l'utilisateur a enregistré lui-même avec SAVE garde ses valeurs. */
/* v2.45 : demande de l'utilisateur, tous les effets à 10 % par défaut (REVERB et MULTI FX à 0, éteints) */
/* v2.46 : seul PAT 1 (le réglage par défaut) reste à 10 % ; les autres presets d'usine ont leur dosage (PRESET_FX).
   Les mouvements enregistrés de DRV MIX et DLY MIX restent plafonnés à 40 % de la course. */
const PRESET_MIX_CAP = { driveMix: 0.4, delayMix: 0.32 };
const DEFAULT_MIX = { driveMix: 0.1, delayMix: 0.08 }; // 10 % de la course de chaque potard
function capPresetMix(params) {
  Object.keys(PRESET_MIX_CAP).forEach((k) => { if (Number.isFinite(params[k])) params[k] = Math.min(params[k], PRESET_MIX_CAP[k]); });
  return params;
}

/* v2.54 : demande de l'utilisateur, les presets d'usine poussaient trop la RESONANCE.
   Au chargement, elle est baissée d'un quart (0.5 + (r - 0.5) * 0.75) et ne dépasse jamais 80 % de la course du potard
   (0.5..22 -> 17.7 au grand maximum), mouvements enregistrés compris. On peut toujours remonter ensuite à la main ;
   un preset enregistré par l'utilisateur avec SAVE garde ses valeurs. */
const PRESET_RES = { min: 0.5, max: 22, scale: 0.75, cap: 0.8 };
function tamePresetRes(v) {
  if (!Number.isFinite(v)) return v;
  const { min, max, scale, cap } = PRESET_RES;
  const r = min + (v - min) * scale;
  return Math.round(Math.max(min, Math.min(min + (max - min) * cap, r)) * 10) / 10;
}
/* v2.55 : demande de l'utilisateur, 80 % des presets d'usine plafonnent la RESONANCE à 50 % de la course (11.2),
   les autres gardent le plafond de 80 %. Le tirage dépend du nom du preset : toujours le même pour un preset donné.
   Si le mouvement dépasse le plafond, il est resserré vers le bas (même forme, plus de palier écrasé en haut). */
const PRESET_RES_LOW = { cap: 0.5, share: 0.8 };
function presetResCap(name) {
  let h = 2166136261;
  const s = String(name || '') + '|res';
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  const low = ((h >>> 0) % 1000) / 1000 < PRESET_RES_LOW.share;
  const { min, max, cap } = PRESET_RES;
  return min + (max - min) * (low ? PRESET_RES_LOW.cap : cap);
}
/** Baisse la résonance d'un preset d'usine : réglage k (ou params) et, s'il y en a, son mouvement enregistré a.resonance */
function tamePresetResonance(k, a, name) {
  if (!k) return k;
  const lane = a && Array.isArray(a.resonance) ? a.resonance : [];
  if (Number.isFinite(k.resonance)) k.resonance = tamePresetRes(k.resonance);
  lane.forEach((pt) => { pt[1] = tamePresetRes(pt[1]); });
  const capV = presetResCap(name);
  const { min } = PRESET_RES;
  const top = Math.max(Number.isFinite(k.resonance) ? k.resonance : min, ...lane.map((pt) => pt[1]));
  if (top > capV) {
    const f = (capV - min) / (top - min);
    const sq = (v) => Math.round((min + (v - min) * f) * 10) / 10;
    if (Number.isFinite(k.resonance)) k.resonance = sq(k.resonance);
    lane.forEach((pt) => { pt[1] = sq(pt[1]); });
  }
  return k;
}

/* v2.54 : demande de l'utilisateur, les presets animés bougeaient trop de potards à la fois.
   Au chargement d'un preset d'usine, ses mouvements enregistrés sont réduits à 2 potards : le CUTOFF
   et celui qui bouge le plus parmi les autres (RESONANCE, ENV MOD, DECAY). Les potards retirés restent
   fixes, sur leur valeur médiane. Les mouvements gardés deviennent fluides : une valeur à chaque pas,
   liée à la suivante en ligne droite, puis adoucie (plus de saut brusque, jointure de boucle comprise). */
const PRESET_MOVES = { max: 2, keep: 'cutoff', soft: 3, passes: 2 };
const MOVE_ROUND = { cutoff: 1, resonance: 0.1, envMod: 10, decay: 0.01 };
function smoothPresetMoves(st) {
  if (!st || !st.a || !st.k) return st;
  const len = 16 * (st.m || 1);
  const names = Object.keys(st.a).filter((p) => Array.isArray(st.a[p]) && st.a[p].length);
  const logOf = (p) => p === 'cutoff'; // le cutoff s'entend en octaves : on le lisse en échelle log
  // valeur à chaque pas, en ligne droite d'un point au suivant (en boucle)
  const dense = (p) => {
    const pts = st.a[p].filter((pt) => pt[0] >= 0 && pt[0] < len && Number.isFinite(pt[1])).sort((x, y) => x[0] - y[0]);
    const f = (v) => (logOf(p) ? Math.log(Math.max(1, v)) : v);
    const out = new Array(len);
    if (!pts.length) return null;
    pts.forEach((pt, i) => {
      const nx = pts[(i + 1) % pts.length];
      const span = ((nx[0] - pt[0] + len - 1) % len) + 1;
      for (let j = 0; j < span; j++) out[(pt[0] + j) % len] = f(pt[1]) + (f(nx[1]) - f(pt[1])) * (pts.length > 1 ? j / span : 0);
    });
    return out;
  };
  const spread = (arr) => Math.max(...arr) - Math.min(...arr);
  const curves = {};
  names.forEach((p) => { const d = dense(p); if (d) curves[p] = d; });
  // importance d'un mouvement : son ampleur rapportée à la course du potard
  const RANGE = { cutoff: Math.log(6500 / 60), resonance: 21.5, envMod: 5200, decay: 1.54 };
  const keep = Object.keys(curves).sort((x, y) => {
    if (x === PRESET_MOVES.keep) return -1;
    if (y === PRESET_MOVES.keep) return 1;
    return spread(curves[y]) / (RANGE[y] || 1) - spread(curves[x]) / (RANGE[x] || 1);
  }).slice(0, PRESET_MOVES.max);
  const a = {};
  Object.keys(curves).forEach((p) => {
    const back = (v) => (logOf(p) ? Math.exp(v) : v);
    const step = MOVE_ROUND[p] || 0.01;
    const rnd = (v) => Math.round(back(v) / step) * step;
    if (!keep.includes(p)) {
      const sorted = curves[p].slice().sort((x, y) => x - y);
      st.k[p] = Math.round(rnd(sorted[sorted.length >> 1]) * 100) / 100; // potard retiré : fixe, sur sa valeur médiane
      return;
    }
    let c = curves[p];
    const w = PRESET_MOVES.soft;
    for (let n = 0; n < PRESET_MOVES.passes; n++) {
      c = c.map((_, i) => { let sum = 0; for (let j = -w; j <= w; j++) sum += c[(i + j + len) % len]; return sum / (2 * w + 1); });
    }
    const pts = [];
    let last;
    c.forEach((v, i) => { const r = Math.round(rnd(v) * 100) / 100; if (r !== last) { pts.push([i, r]); last = r; } });
    if (pts.length && pts[0][0] !== 0) pts.unshift([0, Math.round(rnd(c[0]) * 100) / 100]);
    a[p] = pts;
    st.k[p] = pts[0][1];
  });
  st.a = a;
  return st;
}

function loadPreset(idx) {
  const preset = userPresets[idx] || { ...DEFAULT_PRESETS[idx], params: idx === 0
    ? Object.assign({ ...DEFAULT_PRESETS[idx].params }, DEFAULT_MIX, { revOn: false, revMix: 0, fxOn: false, fxMix: 0 })
    : typeof PRESET_FX !== 'function' ? { ...DEFAULT_PRESETS[idx].params } : PRESET_FX({ ...DEFAULT_PRESETS[idx].params }, null, DEFAULT_PRESETS[idx].name || 'PAT ' + (idx + 1), DEFAULT_PRESETS[idx].bpm) };
  if (!userPresets[idx]) tamePresetResonance(preset.params, null, DEFAULT_PRESETS[idx].name || 'PAT ' + (idx + 1)); // preset d'usine : copie, l'original ne bouge pas
  pattern = JSON.parse(JSON.stringify(preset.pattern));
  document.querySelectorAll('.knob-wrap').forEach((wrap) => {
    const val = preset.params[wrap.dataset.param];
    if (Number.isFinite(val)) wrap.setKnobValue(val);
  });
  Object.entries(switchSetters).forEach(([key, set]) => set(preset.params[key]));
  applyFxTypes(preset.params);
  if (studioHooks.presetLoaded) studioHooks.presetLoaded(idx);
  engine.params.driveOn = preset.params.driveOn !== false;
  engine.params.delayOn = preset.params.delayOn !== false;
  refreshBypassLeds();
  if (Number.isFinite(preset.bpm) && !tempoLocked) tempoSlider.value = preset.bpm; /* LOCK TEMPO : un preset ne change plus le tempo */
  tempoSlider.dispatchEvent(new Event('input'));
  if (Number.isFinite(preset.swing)) swingSlider.value = preset.swing;
  swingSlider.dispatchEvent(new Event('input'));
  engine.syncAllParams();
  renderSequencerGrid();
}

function flashButton(btn, text, normalText) {
  btn.textContent = text;
  clearTimeout(btn.flashTimer);
  btn.flashTimer = setTimeout(() => { btn.textContent = normalText; }, 1400);
}

/* Charge le preset n° idx. synced = appelé par SYNC au premier temps d'une mesure, pendant la lecture : on ne relance pas le transport */
function applyPresetIndex(idx, synced) {
  // Au-delà des 4 presets mémorisables : les presets animés (avec mouvements de potards)
  if (idx >= DEFAULT_PRESETS.length) { if (studioHooks.loadMotion) studioHooks.loadMotion(idx - DEFAULT_PRESETS.length, synced); return; }
  loadPreset(idx);
}
presetSelect.addEventListener('change', () => {
  const idx = parseInt(presetSelect.value, 10);
  if (studioHooks.presetChange && studioHooks.presetChange(idx)) return; /* v2.40 : SYNC, le changement attend le premier temps de la mesure suivante */
  applyPresetIndex(idx);
});

// SAVE : mémorise tout dans le PAT affiché
savePresetBtn.addEventListener('click', () => {
  const idx = parseInt(presetSelect.value, 10);
  // SAVE n'écrit que dans PAT 1 à 4 : les presets animés ne sont pas remplaçables
  if (idx >= DEFAULT_PRESETS.length) { flashButton(savePresetBtn, 'PAT 1-4', 'SAVE'); return; }
  const next = userPresets.slice();
  next[idx] = JSON.parse(JSON.stringify({
    pattern,
    params: engine.params,
    bpm: engine.bpm,
    swing: engine.swing
  }));
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    flashButton(savePresetBtn, 'ERREUR', 'SAVE');
    return;
  }
  userPresets = next;
  refreshPresetLabels();
  flashButton(savePresetBtn, `✓ PAT ${idx + 1}`, 'SAVE');
});

copyPresetsBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(userPresets));
    flashButton(copyPresetsBtn, '✓ COPIÉ', 'COPIER LES 4');
  } catch (err) {
    flashButton(copyPresetsBtn, 'ERREUR', 'COPIER LES 4');
  }
});

// CLEAR : vide le motif
document.getElementById('clearPatBtn').addEventListener('click', () => {
  pattern = Array.from({ length: 16 }, () => ({
    note: 0,
    octave: 0,
    gate: false,
    accent: false,
    slide: false
  }));
  renderSequencerGrid();
});

/* -------------------------------------------------------------------------
   5. CLAVIER : JEU EN DIRECT ET ÉCRITURE DES PAS
   ------------------------------------------------------------------------- */
document.querySelectorAll('#miniKeyboard [data-semi]').forEach((keyEl) => {
  // Un seul événement pour la souris et le doigt : la note ne part jamais deux fois
  keyEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const rawSemi = parseInt(keyEl.dataset.semi, 10);
    if (studioHooks.keyTap && studioHooks.keyTap(rawSemi, keyEl)) return; // mode arpégiateur
    const note = rawSemi % 12;
    const octBonus = rawSemi >= 12 ? 1 : 0;

    // La note va dans le pas sélectionné, qui devient actif
    const editedIdx = selectedStepIndex;
    const targetStep = pattern[editedIdx];
    targetStep.note = note;
    if (octBonus > 0) targetStep.octave = 1;
    targetStep.gate = true;

    engine.playLiveNote(note, targetStep.octave);
    lcdNote.textContent = `${NOTE_NAMES[note]}${2 + targetStep.octave}`;

    // La sélection avance toute seule pour écrire vite
    updateStepCell(editedIdx);
    selectStep((editedIdx + 1) % 16);
  });
});

/* -------------------------------------------------------------------------
   6. AFFICHAGE : TÊTE DE LECTURE ET OSCILLOSCOPE
   ------------------------------------------------------------------------- */
let scopeData = null;

/** Donne à l'oscilloscope la vraie taille de l'écran (net sur téléphone) */
function resizeScope() {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(scopeCanvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(scopeCanvas.clientHeight * dpr));
  if (scopeCanvas.width !== w || scopeCanvas.height !== h) {
    scopeCanvas.width = w;
    scopeCanvas.height = h;
  }
  return dpr;
}

function renderVisuals() {
  // Tête de lecture calée sur l'horloge audio
  if (engine.isPlaying && engine.ctx) {
    const now = engine.ctx.currentTime;
    let last = null;
    while (visualStepQueue.length && visualStepQueue[0].time <= now) {
      last = visualStepQueue.shift();
    }
    if (last) {
      const s = last.played || pattern[last.step];
      lcdStep.textContent = String(last.step + 1).padStart(2, '0');
      lcdNote.textContent = s.gate ? `${NOTE_NAMES[s.note]}${2 + s.octave}` : '---';
      setPlayingStep(last.step);
      if (studioHooks.visual) studioHooks.visual(last);
    }
  }

  // Oscilloscope
  const dpr = resizeScope();
  const w = scopeCanvas.width;
  const h = scopeCanvas.height;
  scopeCtx.clearRect(0, 0, w, h);

  scopeCtx.strokeStyle = 'rgba(216, 255, 46, 0.16)';
  scopeCtx.lineWidth = dpr;
  scopeCtx.beginPath();
  scopeCtx.moveTo(0, h / 2);
  scopeCtx.lineTo(w, h / 2);
  scopeCtx.stroke();

  if (engine.analyser) {
    const bufferLen = engine.analyser.frequencyBinCount;
    if (!scopeData || scopeData.length !== bufferLen) scopeData = new Uint8Array(bufferLen);
    engine.analyser.getByteTimeDomainData(scopeData);

    scopeCtx.strokeStyle = '#d8ff2e';
    scopeCtx.lineWidth = 1.6 * dpr;
    scopeCtx.lineJoin = 'round';
    scopeCtx.beginPath();
    const sliceWidth = w / (bufferLen - 1);
    for (let i = 0; i < bufferLen; i++) {
      const y = (scopeData[i] / 255) * h;
      if (i === 0) scopeCtx.moveTo(0, y);
      else scopeCtx.lineTo(i * sliceWidth, y);
    }
    scopeCtx.stroke();
  }

  requestAnimationFrame(renderVisuals);
}

// Mise en route
window.addEventListener('DOMContentLoaded', () => {
  presetSelect.value = '0'; // certains navigateurs restaurent l'ancien choix
  refreshPresetLabels();
  loadPreset(0);
  requestAnimationFrame(renderVisuals);
});
