/**
 * @typedef {Object} StepData
 * @property {number} note - Semitone offset from C (0..11)
 * @property {number} octave - Octave shift (-1, 0, +1) around base C2
 * @property {boolean} gate - Whether the step triggers a note
 * @property {boolean} accent - Emphasizes VCA level and VCF resonance/envelope
 * @property {boolean} slide - Exponential pitch & filter glide into next step
 */

/**
 * @typedef {Object} SynthParams
 * @property {'sawtooth'|'square'} waveform
 * @property {number} tune - Semitones (-12..12)
 * @property {number} subOctave - 1 or 2 octaves down
 * @property {number} subLevel - 0..1
 * @property {number} cutoff - Hz (60..6500)
 * @property {number} resonance - Q factor (0.5..22)
 * @property {number} envMod - Hz envelope depth (0..5200)
 * @property {number} decay - Seconds (0.06..1.6)
 * @property {number} accent - 0..1
 * @property {number} glide - Seconds (0.01..0.35)
 * @property {boolean} hold - Continuous gate hold
 * @property {'sine'|'triangle'|'square'} lfoWave
 * @property {number} lfoRate - Hz (0.1..20)
 * @property {number} lfoDepth - 0..1
 * @property {'cutoff'|'pitch'} lfoTarget
 * @property {boolean} driveOn
 * @property {number} drive - 0..1
 * @property {number} driveMix - 0..1
 * @property {boolean} delayOn
 * @property {number} delayDiv - Beat fraction (0.25, 0.5, 0.75, 1.0)
 * @property {number} delayFb - 0..0.82
 * @property {number} delayMix - 0..0.8
 * @property {number} masterVol - 0..1
 */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Built-in Classic Acid Patterns */
const PRESET_PATTERNS = [
  // Pattern 1: Shnopia Acid
  [
    { note: 0, octave: 0, gate: true, accent: true, slide: false },
    { note: 0, octave: 0, gate: true, accent: false, slide: true },
    { note: 0, octave: 1, gate: true, accent: true, slide: false },
    { note: 7, octave: 0, gate: true, accent: false, slide: false },
    { note: 10, octave: 0, gate: true, accent: false, slide: true },
    { note: 0, octave: 1, gate: true, accent: true, slide: false },
    { note: 3, octave: 0, gate: true, accent: false, slide: false },
    { note: 0, octave: 0, gate: false, accent: false, slide: false },
    { note: 0, octave: 0, gate: true, accent: true, slide: false },
    { note: 5, octave: 0, gate: true, accent: false, slide: true },
    { note: 7, octave: 0, gate: true, accent: true, slide: false },
    { note: 10, octave: 0, gate: true, accent: false, slide: true },
    { note: 0, octave: 1, gate: true, accent: true, slide: false },
    { note: 7, octave: 0, gate: true, accent: false, slide: false },
    { note: 3, octave: 0, gate: true, accent: true, slide: true },
    { note: 2, octave: 0, gate: true, accent: false, slide: false }
  ],
  // Pattern 2: Phuture 303
  [
    { note: 0, octave: -1, gate: true, accent: true, slide: false },
    { note: 0, octave: 0, gate: true, accent: false, slide: true },
    { note: 3, octave: 0, gate: true, accent: false, slide: false },
    { note: 0, octave: -1, gate: true, accent: true, slide: false },
    { note: 7, octave: 0, gate: true, accent: false, slide: true },
    { note: 6, octave: 0, gate: true, accent: true, slide: false },
    { note: 3, octave: 0, gate: true, accent: false, slide: false },
    { note: 0, octave: 0, gate: true, accent: false, slide: true },
    { note: 0, octave: 1, gate: true, accent: true, slide: false },
    { note: 10, octave: 0, gate: true, accent: false, slide: false },
    { note: 7, octave: 0, gate: true, accent: false, slide: true },
    { note: 3, octave: 0, gate: true, accent: true, slide: false },
    { note: 0, octave: 0, gate: true, accent: false, slide: false },
    { note: 0, octave: -1, gate: false, accent: false, slide: false },
    { note: 10, octave: -1, gate: true, accent: true, slide: true },
    { note: 0, octave: 0, gate: true, accent: false, slide: false }
  ],
  // Pattern 3: Carcalotte Squelch
  [
    { note: 5, octave: 0, gate: true, accent: true, slide: true },
    { note: 5, octave: 1, gate: true, accent: true, slide: false },
    { note: 8, octave: 0, gate: true, accent: false, slide: false },
    { note: 5, octave: 0, gate: true, accent: false, slide: true },
    { note: 0, octave: 1, gate: true, accent: true, slide: false },
    { note: 10, octave: 0, gate: true, accent: false, slide: true },
    { note: 8, octave: 0, gate: true, accent: true, slide: false },
    { note: 3, octave: 0, gate: true, accent: false, slide: false },
    { note: 5, octave: -1, gate: true, accent: true, slide: false },
    { note: 5, octave: 0, gate: true, accent: false, slide: true },
    { note: 7, octave: 0, gate: true, accent: false, slide: false },
    { note: 8, octave: 0, gate: true, accent: true, slide: true },
    { note: 0, octave: 1, gate: true, accent: true, slide: false },
    { note: 5, octave: 0, gate: false, accent: false, slide: false },
    { note: 3, octave: 0, gate: true, accent: true, slide: true },
    { note: 5, octave: 0, gate: true, accent: false, slide: false }
  ],
  // Pattern 4: Sub Hypno
  [
    { note: 0, octave: -1, gate: true, accent: true, slide: false },
    { note: 0, octave: -1, gate: true, accent: false, slide: false },
    { note: 0, octave: 0, gate: true, accent: true, slide: true },
    { note: 1, octave: 0, gate: true, accent: false, slide: false },
    { note: 0, octave: -1, gate: true, accent: false, slide: false },
    { note: 7, octave: -1, gate: true, accent: true, slide: true },
    { note: 8, octave: -1, gate: true, accent: false, slide: false },
    { note: 0, octave: 0, gate: true, accent: true, slide: false },
    { note: 0, octave: -1, gate: true, accent: false, slide: false },
    { note: 0, octave: -1, gate: true, accent: false, slide: true },
    { note: 5, octave: 0, gate: true, accent: true, slide: false },
    { note: 3, octave: 0, gate: true, accent: false, slide: true },
    { note: 1, octave: 0, gate: true, accent: true, slide: false },
    { note: 0, octave: 0, gate: true, accent: false, slide: false },
    { note: 10, octave: -1, gate: true, accent: true, slide: true },
    { note: 11, octave: -1, gate: true, accent: false, slide: true }
  ]
];

/**
 * Web Audio API DSP Engine for SHNOPIA TS303
 */
class TS303Engine {
  constructor() {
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
      drive: 0.32,
      driveMix: 0.55,
      delayOn: true,
      delayDiv: 0.75,
      delayFb: 0.38,
      delayMix: 0.26,
      masterVol: 0.78
    };

    this.bpm = 132;
    this.swing = 8;
    this.isPlaying = false;
    this.currentStep = 0;
    this.nextNoteTime = 0;
    this.timerID = null;
    this.lastFreq = 65.41; // C2
    this.wasSlid = false;
  }

  /** Safely initializes or resumes the AudioContext */
  async ensureAudio() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this._buildGraph();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  /** Constructs persistent Web Audio routing graph */
  _buildGraph() {
    const ctx = this.ctx;

    // Primary VCO & Sub-Oscillator
    this.vco = ctx.createOscillator();
    this.vco.type = this.params.waveform;
    this.vco.frequency.value = this.lastFreq;

    this.subOsc = ctx.createOscillator();
    this.subOsc.type = 'square';
    this.subOsc.frequency.value = this.lastFreq * 0.5;

    this.vcoGain = ctx.createGain();
    this.vcoGain.gain.value = 0.75;

    this.subGain = ctx.createGain();
    this.subGain.gain.value = this.params.subLevel * 0.6;

    // LFO Setup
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

    // Cascaded 24dB/oct Resonant Lowpass Filter (2 x 12dB Biquads + diode saturator)
    this.filter1 = ctx.createBiquadFilter();
    this.filter1.type = 'lowpass';
    this.filter1.frequency.value = this.params.cutoff;
    this.filter1.Q.value = this.params.resonance * 0.55;

    this.diodeShaper = ctx.createWaveShaper();
    this.diodeShaper.curve = this._makeSaturationCurve(0.25);
    this.diodeShaper.oversample = '2x';

    this.filter2 = ctx.createBiquadFilter();
    this.filter2.type = 'lowpass';
    this.filter2.frequency.value = this.params.cutoff;
    this.filter2.Q.value = this.params.resonance * 0.72;

    this.lfoVcfGain.connect(this.filter1.frequency);
    this.lfoVcfGain.connect(this.filter2.frequency);

    // VCA Envelope Stage
    this.vca = ctx.createGain();
    this.vca.gain.value = 0.0001;

    // Overdrive Parallel Stage
    this.driveDry = ctx.createGain();
    this.driveWet = ctx.createGain();
    this.driveShaper = ctx.createWaveShaper();
    this.driveShaper.oversample = '4x';
    this.driveShaper.curve = this._makeSaturationCurve(this.params.drive);

    // Tempo-Synced Stereo/Mono Delay Stage
    this.delayNode = ctx.createDelay(2.0);
    this.delayFeedback = ctx.createGain();
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2800;
    this.delayDry = ctx.createGain();
    this.delayWet = ctx.createGain();

    // Master Limiter & Analyser
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.params.masterVol;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -4;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.1;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;

    // Connect DSP Graph
    this.vco.connect(this.vcoGain);
    this.subOsc.connect(this.subGain);

    this.vcoGain.connect(this.filter1);
    this.subGain.connect(this.filter1);

    this.filter1.connect(this.diodeShaper);
    this.diodeShaper.connect(this.filter2);
    this.filter2.connect(this.vca);

    // VCA -> Drive Split
    this.vca.connect(this.driveDry);
    this.vca.connect(this.driveShaper);
    this.driveShaper.connect(this.driveWet);

    const postDrive = ctx.createGain();
    this.driveDry.connect(postDrive);
    this.driveWet.connect(postDrive);

    // PostDrive -> Delay Split
    postDrive.connect(this.delayDry);
    postDrive.connect(this.delayNode);
    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayWet);

    this.delayDry.connect(this.masterGain);
    this.delayWet.connect(this.masterGain);

    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.vco.start();
    this.subOsc.start();
    this.lfo.start();

    this.syncAllParams();
  }

  /** Creates asymmetric soft/hard clipping curve for analog saturation */
  _makeSaturationCurve(amount) {
    const k = amount * 65 + 1;
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((1 + k * 0.25) * Math.tanh(x * (1 + k * 0.14))) / Math.tanh(1 + k * 0.14);
    }
    return curve;
  }

  /** Updates all live DSP nodes from current parameters */
  syncAllParams() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const p = this.params;

    this.vco.type = p.waveform;
    this.subGain.gain.setTargetAtTime(p.subLevel * 0.65, now, 0.015);

    // Update sub-oscillator ratio dynamically
    const subMult = p.subOctave === 2 ? 0.25 : 0.5;
    this.subOsc.frequency.setTargetAtTime(this.lastFreq * subMult, now, 0.015);

    // Filter base values
    this.filter1.Q.setTargetAtTime(p.resonance * 0.55, now, 0.015);
    this.filter2.Q.setTargetAtTime(p.resonance * 0.72, now, 0.015);
    if (!this.isPlaying) {
      this.filter1.frequency.setTargetAtTime(p.cutoff, now, 0.02);
      this.filter2.frequency.setTargetAtTime(p.cutoff, now, 0.02);
    }

    // Hold/Gate continuous drone handling
    if (p.hold && !this.isPlaying) {
      this.vca.gain.setTargetAtTime(0.65, now, 0.02);
    } else if (!p.hold && !this.isPlaying) {
      this.vca.gain.setTargetAtTime(0.0001, now, 0.04);
    }

    // LFO
    this.lfo.type = p.lfoWave;
    this.lfo.frequency.setTargetAtTime(p.lfoRate, now, 0.02);
    if (p.lfoTarget === 'cutoff') {
      this.lfoVcfGain.gain.setTargetAtTime(p.lfoDepth * 1600, now, 0.02);
      this.lfoVcoGain.gain.setTargetAtTime(0, now, 0.02);
    } else {
      this.lfoVcfGain.gain.setTargetAtTime(0, now, 0.02);
      this.lfoVcoGain.gain.setTargetAtTime(p.lfoDepth * 350, now, 0.02);
    }

    // Overdrive
    this.driveShaper.curve = this._makeSaturationCurve(p.drive);
    const drvWet = p.driveOn ? p.driveMix : 0;
    this.driveWet.gain.setTargetAtTime(drvWet, now, 0.015);
    this.driveDry.gain.setTargetAtTime(1 - drvWet * 0.45, now, 0.015);

    // Tempo-synced Delay
    const beatSec = 60 / this.bpm;
    const dTime = Math.min(1.9, beatSec * p.delayDiv);
    this.delayNode.delayTime.setTargetAtTime(dTime, now, 0.02);
    this.delayFeedback.gain.setTargetAtTime(p.delayOn ? p.delayFb : 0, now, 0.02);
    this.delayWet.gain.setTargetAtTime(p.delayOn ? p.delayMix : 0, now, 0.02);
    this.delayDry.gain.setTargetAtTime(1.0, now, 0.02);

    // Master
    this.masterGain.gain.setTargetAtTime(p.masterVol, now, 0.015);
  }

  /** Converts note + octave + master tune to frequency in Hz */
  noteToFreq(semitone, octaveOffset) {
    const midi = 36 + semitone + octaveOffset * 12 + this.params.tune; // Base C2 = MIDI 36
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Triggers a 303 note event at exact Web Audio timestamp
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
    this.lastFreq = freq;

    // Pitch Glide vs Immediate Pitch
    if (glideFromPrev) {
      this.vco.frequency.cancelScheduledValues(time);
      this.vco.frequency.setTargetAtTime(freq, time, p.glide * 0.45);
      this.subOsc.frequency.cancelScheduledValues(time);
      this.subOsc.frequency.setTargetAtTime(freq * subMult, time, p.glide * 0.45);
    } else {
      this.vco.frequency.setValueAtTime(freq, time);
      this.subOsc.frequency.setValueAtTime(freq * subMult, time);
    }

    // Accent Boost Calculation
    const accAmt = step.accent ? p.accent : 0;
    const peakGain = Math.min(0.95, 0.58 + accAmt * 0.36);
    const baseCutoff = p.cutoff;
    const envDepth = p.envMod * (1 + accAmt * 0.85);
    const targetCutoff = Math.min(14000, baseCutoff + envDepth);
    const decayTime = step.accent ? Math.max(0.09, p.decay * 0.68) : p.decay;

    // Resonance boost on accent
    const qBoost = step.accent ? p.resonance * (1 + accAmt * 0.35) : p.resonance;
    this.filter1.Q.setTargetAtTime(qBoost * 0.55, time, 0.01);
    this.filter2.Q.setTargetAtTime(qBoost * 0.72, time, 0.01);

    // VCF Envelope (If slid from previous note, don't re-spike harshly)
    if (!glideFromPrev) {
      this.filter1.frequency.cancelScheduledValues(time);
      this.filter1.frequency.setValueAtTime(baseCutoff, time);
      this.filter1.frequency.exponentialRampToValueAtTime(Math.max(65, targetCutoff), time + 0.006);
      this.filter1.frequency.exponentialRampToValueAtTime(Math.max(60, baseCutoff), time + 0.006 + decayTime);

      this.filter2.frequency.cancelScheduledValues(time);
      this.filter2.frequency.setValueAtTime(baseCutoff, time);
      this.filter2.frequency.exponentialRampToValueAtTime(Math.max(65, targetCutoff), time + 0.006);
      this.filter2.frequency.exponentialRampToValueAtTime(Math.max(60, baseCutoff), time + 0.006 + decayTime);
    } else {
      this.filter1.frequency.setTargetAtTime(Math.max(60, baseCutoff + envDepth * 0.35), time, 0.03);
      this.filter2.frequency.setTargetAtTime(Math.max(60, baseCutoff + envDepth * 0.35), time, 0.03);
    }

    // VCA Gate Envelope
    const gateLen = step.slide || p.hold ? stepDur * 1.05 : stepDur * 0.56;
    this.vca.gain.cancelScheduledValues(time);
    if (!glideFromPrev) {
      this.vca.gain.setValueAtTime(0.0001, time);
      this.vca.gain.linearRampToValueAtTime(peakGain, time + 0.004);
    } else {
      this.vca.gain.setTargetAtTime(peakGain, time, 0.01);
    }

    if (!step.slide && !p.hold) {
      this.vca.gain.setTargetAtTime(0.0001, time + gateLen, 0.018);
    }
  }

  /** Plays a single live note from the bottom mini-keyboard */
  async playLiveNote(semitone, octaveOffset = 0) {
    await this.ensureAudio();
    const now = this.ctx.currentTime;
    this.triggerStep(
      { note: semitone, octave: octaveOffset, gate: true, accent: false, slide: false },
      now,
      0.35,
      false
    );
  }
}

/* =========================================================================
   APPLICATION STATE & UI CONTROLLER
   ========================================================================= */
const engine = new TS303Engine();

/** @type {StepData[]} */
let pattern = JSON.parse(JSON.stringify(PRESET_PATTERNS[0]));
let selectedStepIndex = 0;
let isDesktopMode = false;
let visualStepQueue = [];

// DOM References
const chassis = document.getElementById('chassis');
const synthGrid = document.getElementById('synthGrid');
const stepGrid = document.getElementById('stepGrid');
const layoutToggleBtn = document.getElementById('layoutToggleBtn');
const layoutLabel = document.getElementById('layoutLabel');
const playStopBtn = document.getElementById('playStopBtn');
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

/* -------------------------------------------------------------------------
   1. LAYOUT TOGGLE (TÉL / PC)
   ------------------------------------------------------------------------- */
layoutToggleBtn.addEventListener('click', () => {
  isDesktopMode = !isDesktopMode;
  if (isDesktopMode) {
    chassis.classList.remove('chassis-mobile');
    chassis.classList.add('chassis-pc');
    synthGrid.classList.remove('grid-cols-1');
    synthGrid.classList.add('grid-cols-1', 'lg:grid-cols-2');
    stepGrid.classList.remove('grid-cols-4', 'sm:grid-cols-8');
    stepGrid.classList.add('grid-cols-4', 'sm:grid-cols-8', 'lg:grid-cols-16');
    layoutLabel.textContent = 'MODE: PC';
  } else {
    chassis.classList.remove('chassis-pc');
    chassis.classList.add('chassis-mobile');
    synthGrid.classList.remove('lg:grid-cols-2');
    stepGrid.classList.remove('lg:grid-cols-16');
    layoutLabel.textContent = 'MODE: TÉL';
  }
});

/* -------------------------------------------------------------------------
   2. ROTARY KNOBS INTERACTION (MOUSE & TOUCH DRAG + SCROLL WHEEL)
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
  body.style.transform = `rotate(${deg}deg)`;
  readout.textContent = formatKnobValue(wrap.dataset.param, val);
}

document.querySelectorAll('.knob-wrap').forEach((wrap) => {
  const param = wrap.dataset.param;
  const min = parseFloat(wrap.dataset.min);
  const max = parseFloat(wrap.dataset.max);
  const isExp = wrap.dataset.exp === '1';
  let currentVal = parseFloat(wrap.dataset.val);

  updateKnobVisual(wrap, currentVal);

  const applyNorm = (norm) => {
    norm = Math.max(0, Math.min(1, norm));
    if (isExp) {
      currentVal = min * Math.pow(max / min, norm);
    } else {
      currentVal = min + norm * (max - min);
    }
    engine.params[param] = currentVal;
    updateKnobVisual(wrap, currentVal);
    engine.syncAllParams();
  };

  // Utilisé au chargement d'un preset
  wrap.setKnobValue = (val) => {
    currentVal = Math.max(min, Math.min(max, val));
    engine.params[param] = currentVal;
    updateKnobVisual(wrap, currentVal);
  };

  const getCurrentNorm = () => {
    if (isExp) return Math.log(currentVal / min) / Math.log(max / min);
    return (currentVal - min) / (max - min);
  };

  let startY = 0;
  let startNorm = 0;

  const onPointerMove = (e) => {
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const deltaY = startY - clientY;
    applyNorm(startNorm + deltaY / 130);
  };

  const onPointerUp = () => {
    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', onPointerUp);
    window.removeEventListener('touchmove', onPointerMove);
    window.removeEventListener('touchend', onPointerUp);
  };

  const body = wrap.querySelector('.knob-body');
  body.addEventListener('mousedown', (e) => {
    e.preventDefault();
    engine.ensureAudio();
    startY = e.clientY;
    startNorm = getCurrentNorm();
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
  });

  body.addEventListener('touchstart', (e) => {
    e.preventDefault();
    engine.ensureAudio();
    startY = e.touches[0].clientY;
    startNorm = getCurrentNorm();
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('touchend', onPointerUp);
  }, { passive: false });

  body.addEventListener('wheel', (e) => {
    e.preventDefault();
    engine.ensureAudio();
    const stepDelta = e.deltaY < 0 ? 0.035 : -0.035;
    applyNorm(getCurrentNorm() + stepDelta);
  }, { passive: false });
});

/* -------------------------------------------------------------------------
   3. MULTI-POSITION HARDWARE SWITCHES & BYPASS LEDS
   ------------------------------------------------------------------------- */
const switchSetters = {};

function bindHardwareSwitch(id, paramKey, parseFn, onChange) {
  const el = document.getElementById(id);
  const opts = Array.from(el.querySelectorAll('.hw-switch-opt'));
  // Utilisé au chargement d'un preset
  switchSetters[paramKey] = (val) => {
    const target = opts.find((o) => parseFn(o.dataset.val) === val);
    if (!target) return;
    opts.forEach((o) => o.classList.remove('active', 'active-amber'));
    target.classList.add(id === 'holdSwitch' && val ? 'active-amber' : 'active');
    engine.params[paramKey] = val;
    if (onChange) onChange(val);
  };
  el.addEventListener('click', () => {
    engine.ensureAudio();
    const activeIdx = opts.findIndex((o) => o.classList.contains('active') || o.classList.contains('active-amber'));
    const nextIdx = (activeIdx + 1) % opts.length;
    opts.forEach((o, i) => {
      o.classList.remove('active', 'active-amber');
      if (i === nextIdx) {
        o.classList.add(id === 'holdSwitch' && o.dataset.val === '1' ? 'active-amber' : 'active');
        const parsed = parseFn(o.dataset.val);
        engine.params[paramKey] = parsed;
        if (onChange) onChange(parsed);
      }
    });
    engine.syncAllParams();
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

// Effect Bypass Buttons
document.getElementById('driveBypassBtn').addEventListener('click', () => {
  engine.ensureAudio();
  engine.params.driveOn = !engine.params.driveOn;
  document.getElementById('driveLed').classList.toggle('on-red', engine.params.driveOn);
  engine.syncAllParams();
});

document.getElementById('delayBypassBtn').addEventListener('click', () => {
  engine.ensureAudio();
  engine.params.delayOn = !engine.params.delayOn;
  document.getElementById('delayLed').classList.toggle('on-amber', engine.params.delayOn);
  engine.syncAllParams();
});

/* -------------------------------------------------------------------------
   4. 16-STEP SEQUENCER UI & AUDIO SCHEDULER
   ------------------------------------------------------------------------- */
function renderSequencerGrid() {
  stepGrid.innerHTML = '';
  pattern.forEach((step, idx) => {
    const cell = document.createElement('div');
    cell.className = `step-cell ${idx === selectedStepIndex ? 'is-selected' : ''}`;
    cell.dataset.step = idx;

    // Top row: Step number + active LED
    const topRow = document.createElement('div');
    topRow.className = 'w-full flex items-center justify-between px-0.5 cursor-pointer';
    topRow.innerHTML = `
      <span class="font-mono text-[9px] font-extrabold text-neutral-800">${String(idx + 1).padStart(2, '0')}</span>
      <span class="led ${step.gate ? 'on-amber' : ''}" id="stepLed-${idx}"></span>
    `;
    topRow.addEventListener('click', () => {
      selectedStepIndex = idx;
      renderSequencerGrid();
    });

    // Note Dropdown
    const noteSel = document.createElement('select');
    noteSel.className = 'hw-select';
    noteSel.setAttribute('aria-label', `Note du pas ${idx + 1}`);
    NOTE_NAMES.forEach((name, nIdx) => {
      const opt = document.createElement('option');
      opt.value = nIdx;
      opt.textContent = name;
      if (nIdx === step.note) opt.selected = true;
      noteSel.appendChild(opt);
    });
    noteSel.addEventListener('change', (e) => {
      step.note = parseInt(e.target.value, 10);
      selectedStepIndex = idx;
      engine.playLiveNote(step.note, step.octave);
      renderSequencerGrid();
    });

    // Octave Dropdown
    const octSel = document.createElement('select');
    octSel.className = 'hw-select';
    octSel.setAttribute('aria-label', `Octave du pas ${idx + 1}`);
    [-1, 0, 1].forEach((oct) => {
      const opt = document.createElement('option');
      opt.value = oct;
      opt.textContent = oct === -1 ? 'OCT -1' : oct === 0 ? 'OCT 0' : 'OCT +1';
      if (oct === step.octave) opt.selected = true;
      octSel.appendChild(opt);
    });
    octSel.addEventListener('change', (e) => {
      step.octave = parseInt(e.target.value, 10);
      selectedStepIndex = idx;
      engine.playLiveNote(step.note, step.octave);
      renderSequencerGrid();
    });

    // GATE / ACC / SLIDE tactile toggles
    const gateBtn = document.createElement('button');
    gateBtn.className = `mini-flag ${step.gate ? 'on-gate' : ''}`;
    gateBtn.textContent = 'GATE';
    gateBtn.addEventListener('click', () => {
      step.gate = !step.gate;
      selectedStepIndex = idx;
      renderSequencerGrid();
    });

    const accBtn = document.createElement('button');
    accBtn.className = `mini-flag ${step.accent ? 'on-acc' : ''}`;
    accBtn.textContent = 'ACC';
    accBtn.addEventListener('click', () => {
      step.accent = !step.accent;
      selectedStepIndex = idx;
      renderSequencerGrid();
    });

    const slideBtn = document.createElement('button');
    slideBtn.className = `mini-flag ${step.slide ? 'on-slide' : ''}`;
    slideBtn.textContent = 'SLIDE';
    slideBtn.addEventListener('click', () => {
      step.slide = !step.slide;
      selectedStepIndex = idx;
      renderSequencerGrid();
    });

    cell.append(topRow, noteSel, octSel, gateBtn, accBtn, slideBtn);
    stepGrid.appendChild(cell);
  });
}

/** High-precision Web Audio Lookahead Sequencer Scheduler */
function scheduleSequencer() {
  if (!engine.isPlaying || !engine.ctx) return;
  const lookaheadSec = 0.1;
  const sixteenthBase = 60 / engine.bpm / 4;

  while (engine.nextNoteTime < engine.ctx.currentTime + lookaheadSec) {
    const sIdx = engine.currentStep;
    const prevIdx = (sIdx + 15) % 16;
    const step = pattern[sIdx];
    const prevStep = pattern[prevIdx];

    // Calculate swing offset on even-indexed offbeat 16ths (1, 3, 5...)
    const isOffbeat = sIdx % 2 === 1;
    const swingRatio = (engine.swing / 100) * 0.65;
    const stepDur = isOffbeat
      ? sixteenthBase * (1 - swingRatio)
      : sixteenthBase * (1 + swingRatio);

    if (step.gate) {
      const glideFromPrev = prevStep.gate && prevStep.slide;
      engine.triggerStep(step, engine.nextNoteTime, stepDur, glideFromPrev);
    } else if (!engine.params.hold && engine.ctx) {
      engine.vca.gain.setTargetAtTime(0.0001, engine.nextNoteTime, 0.015);
    }

    visualStepQueue.push({ step: sIdx, time: engine.nextNoteTime });

    engine.nextNoteTime += stepDur;
    engine.currentStep = (engine.currentStep + 1) % 16;
  }

  engine.timerID = setTimeout(scheduleSequencer, 25);
}

async function togglePlayStop() {
  await engine.ensureAudio();
  engine.isPlaying = !engine.isPlaying;
  if (engine.isPlaying) {
    engine.currentStep = 0;
    engine.nextNoteTime = engine.ctx.currentTime + 0.04;
    playStopBtn.innerHTML = '■ STOP';
    playStopBtn.classList.remove('hw-btn-accent');
    playStopBtn.classList.add('hw-btn-dark');
    runLed.classList.add('on-red');
    scheduleSequencer();
  } else {
    clearTimeout(engine.timerID);
    playStopBtn.innerHTML = '▶ PLAY';
    playStopBtn.classList.add('hw-btn-accent');
    playStopBtn.classList.remove('hw-btn-dark');
    runLed.classList.remove('on-red');
    document.querySelectorAll('.step-cell').forEach((c) => c.classList.remove('is-playing'));
    engine.syncAllParams();
  }
}

playStopBtn.addEventListener('click', togglePlayStop);

// Tempo & Swing Controls
tempoSlider.addEventListener('input', (e) => {
  engine.bpm = parseInt(e.target.value, 10);
  tempoReadout.textContent = engine.bpm;
  lcdBpm.textContent = engine.bpm;
  engine.syncAllParams();
});

swingSlider.addEventListener('input', (e) => {
  engine.swing = parseInt(e.target.value, 10);
  swingReadout.textContent = `${engine.swing}%`;
});

// Smart Acid Generator (Minor / Phrygian Dominant Scales + Slides & Accents)
document.getElementById('acidGenBtn').addEventListener('click', async () => {
  await engine.ensureAudio();
  const scales = [
    [0, 3, 5, 7, 10],       // Minor Pentatonic
    [0, 1, 4, 5, 7, 8, 10], // Phrygian Dominant
    [0, 2, 3, 5, 7, 8, 10]  // Natural Minor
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

// Built-in Preset Selector
const presetSelect = document.getElementById('presetSelect');
const savePresetBtn = document.getElementById('savePresetBtn');
const copyPresetsBtn = document.getElementById('copyPresetsBtn');
const PRESET_STORAGE_KEY = 'shnopia-ts303-presets';

/** 4 emplacements : null = motif d'usine, sinon { pattern, params, bpm, swing } */
let userPresets = [null, null, null, null];
try {
  const stored = JSON.parse(localStorage.getItem(PRESET_STORAGE_KEY));
  if (Array.isArray(stored)) {
    userPresets = userPresets.map((_, i) => {
      const p = stored[i];
      return p && Array.isArray(p.pattern) && p.pattern.length === 16 && p.params ? p : null;
    });
  }
} catch (err) {
  console.warn('Presets enregistrés illisibles', err);
}

function refreshPresetLabels() {
  userPresets.forEach((p, i) => {
    if (p) presetSelect.options[i].textContent = `PAT ${i + 1}: PERSO ✓`;
  });
  copyPresetsBtn.hidden = !userPresets.every(Boolean);
}

function loadPreset(idx) {
  const saved = userPresets[idx];
  pattern = JSON.parse(JSON.stringify(saved ? saved.pattern : PRESET_PATTERNS[idx]));
  if (saved) {
    document.querySelectorAll('.knob-wrap').forEach((wrap) => {
      const val = saved.params[wrap.dataset.param];
      if (Number.isFinite(val)) wrap.setKnobValue(val);
    });
    Object.entries(switchSetters).forEach(([key, set]) => set(saved.params[key]));
    engine.params.driveOn = saved.params.driveOn !== false;
    engine.params.delayOn = saved.params.delayOn !== false;
    document.getElementById('driveLed').classList.toggle('on-red', engine.params.driveOn);
    document.getElementById('delayLed').classList.toggle('on-amber', engine.params.delayOn);
    tempoSlider.value = saved.bpm;
    tempoSlider.dispatchEvent(new Event('input'));
    swingSlider.value = saved.swing;
    swingSlider.dispatchEvent(new Event('input'));
    engine.syncAllParams();
  }
  renderSequencerGrid();
}

function flashButton(btn, text, normalText) {
  btn.textContent = text;
  clearTimeout(btn.flashTimer);
  btn.flashTimer = setTimeout(() => { btn.textContent = normalText; }, 1400);
}

presetSelect.addEventListener('change', () => loadPreset(parseInt(presetSelect.value, 10)));

// SAVE : mémorise tout dans le PAT affiché
savePresetBtn.addEventListener('click', () => {
  const idx = parseInt(presetSelect.value, 10);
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

// Clear Pattern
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
   5. MINI-KEYBOARD LIVE PLAY & STEP NOTE ENTRY
   ------------------------------------------------------------------------- */
document.querySelectorAll('#miniKeyboard [data-semi]').forEach((keyEl) => {
  const triggerKey = async (e) => {
    e.preventDefault();
    const rawSemi = parseInt(keyEl.dataset.semi, 10);
    const note = rawSemi % 12;
    const octBonus = rawSemi >= 12 ? 1 : 0;

    // Assign note to currently selected step & enable gate
    const targetStep = pattern[selectedStepIndex];
    targetStep.note = note;
    if (octBonus > 0) targetStep.octave = 1;
    targetStep.gate = true;

    await engine.playLiveNote(note, targetStep.octave);
    lcdNote.textContent = `${NOTE_NAMES[note]}${2 + targetStep.octave}`;

    // Auto-advance selected step for fast step-time programming
    selectedStepIndex = (selectedStepIndex + 1) % 16;
    renderSequencerGrid();
  };

  keyEl.addEventListener('mousedown', triggerKey);
  keyEl.addEventListener('touchstart', triggerKey, { passive: false });
});

/* -------------------------------------------------------------------------
   6. VISUAL ANIMATION LOOP (PLAYHEAD SYNC + REAL-TIME OSCILLOSCOPE)
   ------------------------------------------------------------------------- */
function renderVisuals() {
  // Sync sequencer playhead LEDs with audio clock
  if (engine.isPlaying && engine.ctx) {
    const now = engine.ctx.currentTime;
    while (visualStepQueue.length && visualStepQueue[0].time <= now) {
      const item = visualStepQueue.shift();
      const s = pattern[item.step];
      lcdStep.textContent = String(item.step + 1).padStart(2, '0');
      lcdNote.textContent = s.gate ? `${NOTE_NAMES[s.note]}${2 + s.octave}` : '---';

      document.querySelectorAll('.step-cell').forEach((cell, idx) => {
        cell.classList.toggle('is-playing', idx === item.step);
      });
    }
  }

  // Draw Oscilloscope waveform
  const w = scopeCanvas.width;
  const h = scopeCanvas.height;
  scopeCtx.clearRect(0, 0, w, h);

  // Subtle grid line
  scopeCtx.strokeStyle = 'rgba(75, 245, 122, 0.16)';
  scopeCtx.lineWidth = 1;
  scopeCtx.beginPath();
  scopeCtx.moveTo(0, h / 2);
  scopeCtx.lineTo(w, h / 2);
  scopeCtx.stroke();

  if (engine.analyser) {
    const bufferLen = engine.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLen);
    engine.analyser.getByteTimeDomainData(dataArray);

    scopeCtx.strokeStyle = '#4bf57a';
    scopeCtx.lineWidth = 1.6;
    scopeCtx.beginPath();
    const sliceWidth = w / bufferLen;
    let x = 0;
    for (let i = 0; i < bufferLen; i++) {
      const v = dataArray[i] / 128.0;
      const y = (v * h) / 2;
      if (i === 0) scopeCtx.moveTo(x, y);
      else scopeCtx.lineTo(x, y);
      x += sliceWidth;
    }
    scopeCtx.stroke();
  }

  requestAnimationFrame(renderVisuals);
}

// Initialize UI on Load
window.addEventListener('DOMContentLoaded', () => {
  presetSelect.value = '0'; // certains navigateurs restaurent l'ancien choix
  refreshPresetLabels();
  loadPreset(0);
  requestAnimationFrame(renderVisuals);
});
