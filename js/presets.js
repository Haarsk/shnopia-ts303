/** Presets par défaut : 16 pas, son, tempo et swing */
const DEFAULT_PRESETS = [
  // PAT 1 : PHUTURE 303 (premier et chargé par défaut depuis la v2.38)
  {
    bpm: 132,
    swing: 8,
    params: { waveform: 'sawtooth', tune: 0, subOctave: 1, subLevel: 0.35, cutoff: 153.1452995426589, resonance: 0.5, envMod: 1800, decay: 0.4390769230769231, accent: 0.3615384615384615, glide: 0.065, hold: false, lfoWave: 'sine', lfoRate: 2.4, lfoDepth: 0, lfoTarget: 'cutoff', driveOn: true, drive: 0.32, driveMix: 0.55, delayOn: true, delayDiv: 0.75, delayFb: 0.38, delayMix: 0.26, masterVol: 0.78 },
    pattern: [
      { note: 10, octave: 0, gate: true, accent: true, slide: false },
      { note: 1, octave: 0, gate: true, accent: false, slide: false },
      { note: 3, octave: 0, gate: true, accent: true, slide: false },
      { note: 6, octave: -1, gate: true, accent: false, slide: false },
      { note: 8, octave: 0, gate: true, accent: true, slide: true },
      { note: 6, octave: -1, gate: false, accent: false, slide: false },
      { note: 6, octave: -1, gate: false, accent: false, slide: false },
      { note: 1, octave: 0, gate: true, accent: false, slide: false },
      { note: 1, octave: 0, gate: true, accent: true, slide: false },
      { note: 10, octave: 1, gate: true, accent: false, slide: false },
      { note: 1, octave: 0, gate: true, accent: false, slide: false },
      { note: 10, octave: 1, gate: true, accent: false, slide: false },
      { note: 3, octave: -1, gate: true, accent: true, slide: false },
      { note: 10, octave: 0, gate: true, accent: false, slide: false },
      { note: 10, octave: 1, gate: true, accent: false, slide: false },
      { note: 6, octave: -1, gate: false, accent: false, slide: false }
    ]
  },
  // PAT 2 : SHNOPIA ACID
  {
    bpm: 132,
    swing: 8,
    params: { waveform: 'sawtooth', tune: 0, subOctave: 1, subLevel: 0.35, cutoff: 123.36488959970039, resonance: 11.334615384615386, envMod: 2600, decay: 0.32061538461538475, accent: 0.3615384615384615, glide: 0.065, hold: false, lfoWave: 'sine', lfoRate: 2.4, lfoDepth: 0, lfoTarget: 'cutoff', driveOn: true, drive: 0.32, driveMix: 0.55, delayOn: true, delayDiv: 0.75, delayFb: 0.38, delayMix: 0.26, masterVol: 0.78 },
    pattern: [
      { note: 5, octave: 0, gate: true, accent: true, slide: false },
      { note: 5, octave: 1, gate: false, accent: false, slide: false },
      { note: 0, octave: 1, gate: true, accent: true, slide: true },
      { note: 5, octave: -1, gate: true, accent: false, slide: true },
      { note: 5, octave: 0, gate: true, accent: true, slide: true },
      { note: 8, octave: 1, gate: true, accent: false, slide: false },
      { note: 10, octave: 1, gate: false, accent: false, slide: false },
      { note: 7, octave: 0, gate: false, accent: false, slide: false },
      { note: 5, octave: 0, gate: true, accent: true, slide: true },
      { note: 7, octave: -1, gate: true, accent: true, slide: false },
      { note: 10, octave: 1, gate: true, accent: false, slide: false },
      { note: 7, octave: 1, gate: false, accent: false, slide: false },
      { note: 3, octave: 1, gate: true, accent: true, slide: false },
      { note: 7, octave: 1, gate: true, accent: false, slide: true },
      { note: 3, octave: 0, gate: true, accent: false, slide: true },
      { note: 3, octave: 1, gate: true, accent: true, slide: false }
    ]
  },
  // PAT 3 : CARCALOTTE SQUELCH
  {
    bpm: 132,
    swing: 8,
    params: { waveform: 'sawtooth', tune: 0, subOctave: 1, subLevel: 0.35, cutoff: 127.89206231950133, resonance: 15.715384615384616, envMod: 1640, decay: 0.1903076923076923, accent: 0.33846153846153837, glide: 0.065, hold: false, lfoWave: 'sine', lfoRate: 2.4, lfoDepth: 0, lfoTarget: 'cutoff', driveOn: true, drive: 0.32, driveMix: 0.55, delayOn: true, delayDiv: 0.75, delayFb: 0.38, delayMix: 0.26, masterVol: 0.78 },
    pattern: [
      { note: 0, octave: -1, gate: true, accent: true, slide: false },
      { note: 1, octave: -1, gate: false, accent: false, slide: false },
      { note: 8, octave: 1, gate: true, accent: false, slide: false },
      { note: 0, octave: 1, gate: false, accent: false, slide: false },
      { note: 5, octave: 1, gate: true, accent: true, slide: true },
      { note: 1, octave: 0, gate: false, accent: false, slide: false },
      { note: 3, octave: 1, gate: true, accent: true, slide: false },
      { note: 3, octave: -1, gate: true, accent: false, slide: false },
      { note: 7, octave: 0, gate: true, accent: true, slide: true },
      { note: 10, octave: 0, gate: true, accent: true, slide: true },
      { note: 0, octave: 1, gate: true, accent: false, slide: false },
      { note: 7, octave: 1, gate: false, accent: false, slide: false },
      { note: 0, octave: 1, gate: true, accent: true, slide: false },
      { note: 8, octave: 0, gate: true, accent: false, slide: true },
      { note: 1, octave: 0, gate: true, accent: true, slide: false },
      { note: 8, octave: 1, gate: true, accent: true, slide: false }
    ]
  },
  // PAT 4 : SUB HYPNO
  {
    bpm: 132,
    swing: 8,
    params: { waveform: 'sawtooth', tune: 0, subOctave: 1, subLevel: 0.35, cutoff: 132.5853705816063, resonance: 0.6653846153846148, envMod: 1519.9999999999998, decay: 0.29261538461538444, accent: 0.7, glide: 0.14607692307692308, hold: false, lfoWave: 'sine', lfoRate: 2.4, lfoDepth: 0, lfoTarget: 'cutoff', driveOn: true, drive: 0.32, driveMix: 0.55, delayOn: true, delayDiv: 0.75, delayFb: 0.38, delayMix: 0.26, masterVol: 0.78 },
    pattern: [
      { note: 8, octave: 0, gate: true, accent: true, slide: false },
      { note: 0, octave: 0, gate: true, accent: false, slide: false },
      { note: 8, octave: 1, gate: true, accent: false, slide: false },
      { note: 3, octave: 0, gate: true, accent: true, slide: true },
      { note: 3, octave: 0, gate: true, accent: true, slide: true },
      { note: 5, octave: 1, gate: true, accent: false, slide: false },
      { note: 8, octave: 0, gate: true, accent: true, slide: false },
      { note: 11, octave: -1, gate: false, accent: false, slide: false },
      { note: 3, octave: 1, gate: true, accent: true, slide: false },
      { note: 3, octave: 0, gate: true, accent: true, slide: true },
      { note: 11, octave: 0, gate: true, accent: false, slide: true },
      { note: 2, octave: -1, gate: false, accent: false, slide: false },
      { note: 8, octave: 0, gate: true, accent: true, slide: false },
      { note: 8, octave: -1, gate: false, accent: false, slide: false },
      { note: 8, octave: 0, gate: true, accent: false, slide: false },
      { note: 3, octave: 1, gate: true, accent: true, slide: false }
    ]
  }
];
