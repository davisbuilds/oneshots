import { horizonRadius, mulberry32, zamo } from '../physics/kerr.js';
import { CUES, DURATION, filmShot } from '../film/timeline.js';
import { envelope, Mixer } from './synth.js';

export const SAMPLE_RATE = 48000;

const note = (name) => {
  const [, letter, sharp, octave] = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  const semitone = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter] + (sharp === '#' ? 1 : sharp === 'b' ? -1 : 0);
  return 440 * 2 ** ((semitone + 12 * (Number(octave) + 1) - 69) / 12);
};

/** Clock rate of the camera against the distant universe. */
export function cameraLapse(t) {
  const shot = filmShot(t);
  return shot.r > horizonRadius(shot.spin) ? Math.max(zamo(shot.spin, shot.r, shot.theta).lapse, 1e-3) : 1e-3;
}

/** Pulses of a distant clock as the camera receives them: evenly spaced outside, crowded by 1 / lapse at the camera. */
export function receivedPulses(from, to, period) {
  const out = [];
  let phase = 0;
  const dt = 1 / 240;
  for (let t = from; t < to; t += dt) {
    phase += dt / (period * cameraLapse(t));
    if (phase >= 1) {
      phase -= 1;
      out.push(t);
      if (phase >= 1) phase %= 1;
    }
  }
  return out;
}

/** One chord lasts exactly half the way from ignition to the moon, so ignition, moon and skim all fall on downbeats. */
const CHORD = (CUES.moonClosest - CUES.ignition) / 2;

const CHORDS_II = [
  { level: 0.4, bass: 'D1', pad: ['A2', 'F3', 'C4', 'E4'], arp: ['D5', 'E5', 'F5', 'A5'] },
  { level: 0.55, bass: 'G1', pad: ['Bb2', 'G3', 'D4', 'A4'], arp: ['D5', 'G5', 'A5', 'Bb5'] },
  { level: 0.8, bass: 'F1', pad: ['A2', 'F3', 'C4', 'G4'], arp: ['C5', 'F5', 'G5', 'A5'] },
  { level: 1.15, bass: 'Bb1', pad: ['Bb2', 'F3', 'D4', 'A4'], arp: ['D5', 'F5', 'A5', 'C6'] },
  { level: 0.75, bass: 'C2', pad: ['G2', 'E3', 'D4', 'G4'], arp: ['D5', 'E5', 'G5', 'B5'] },
].map((chord, i) => ({ ...chord, at: CUES.ignition + i * CHORD }));

const CLIMB = [
  { part: 0, bass: 'D1', pad: ['A3', 'D4', 'F4'] },
  { part: 0.23, bass: 'F1', pad: ['A3', 'C4', 'F4'] },
  { part: 0.44, bass: 'G1', pad: ['Bb3', 'D4', 'G4'] },
  { part: 0.63, bass: 'A1', pad: ['C4', 'E4', 'A4'] },
  { part: 0.78, bass: 'Bb1', pad: ['D4', 'F4', 'Bb4'] },
  { part: 0.90, bass: 'C2', pad: ['E4', 'G4', 'C5'] },
].map((chord) => ({ ...chord, at: CUES.spinStart + chord.part * (CUES.spinEnd - CUES.spinStart) }));

/** The whole score as [left, right]. Pure: same samples in Node and in every browser that follows IEEE arithmetic. */
export async function renderScore({ rest = async () => {} } = {}) {
  const m = new Mixer(SAMPLE_RATE, DURATION, { saws: 2.7, glass: 1.55, drop: 0.66, air: 1.6, open: 1.8 });
  const rand = mulberry32(84);
  const { ringCloses, title, titleFolds, ignition, moonClosest, diskSkim, eye, spinStart, spinEnd, ringSkim, dark, turnOutward, black, card } = CUES;

  const bed = envelope([[0, 0], [1.2, 0.5], [ringCloses, 0.95], [6, 0.5], [titleFolds, 0.6], [ignition, 1], [ignition + 2.5, 0.7], [eye, 0.5], [spinStart, 0.6], [spinEnd, 1], [ringSkim + 3, 0.7], [dark, 0.10], [turnOutward - 0.3, 0.10], [turnOutward + 1.6, 0.6], [black - 0.5, 0.9], [black, 0.0]]);
  [
    [note('D1'), 0.15, 0], [note('D1') * 1.003, 0.10, 0.2], [note('A1'), 0.075, -0.3], [note('D2'), 0.075, 0.35], [note('D2') * 1.004, 0.05, -0.45],
    [note('A2'), 0.03, 0.5], [note('D3'), 0.024, -0.6], [note('E3'), 0.014, 0.65], [note('A3'), 0.011, -0.2],
  ].forEach(([f, g, pan], i) => m.partial({ from: 0, to: black + 0.05, freq: f, gain: (t) => g * bed(t), pan, phase: i * 1.7, rate: 0.05 + i * 0.013, drift: 0.5 }));

  m.air({ from: 0, to: ignition + 0.3, seed: 21, width: 1.1, gain: envelope([[0, 0], [1.5, 0.05], [ringCloses, 0.11], [6, 0.035], [titleFolds, 0.04], [ignition - 0.05, 0.16], [ignition + 0.3, 0]]), centre: envelope([[0, 260], [ringCloses, 1300], [6, 500], [ignition, 2600]]), pan: (t) => 0.7 * Math.sin(t * 0.9) });
  m.drop({ at: ringCloses, high: 110, low: note('D1'), fall: 0.35, gain: 0.55, decay: 2.6, knock: 0.05 });
  ['D4', 'A4', 'E5', 'A5'].forEach((n, i) => m.glass({ at: ringCloses + 0.02 * i, freq: note(n), gain: 0.075, pan: [-0.6, 0.5, -0.2, 0.75][i], decay: 3.6 }));
  await rest();

  ['F#4', 'A4', 'C#5', 'E5', 'A5', 'C#6'].forEach((n, i) => m.glass({ at: title + i * 0.17, freq: note(n), gain: 0.085 - i * 0.007, pan: Math.sin(i * 2.2) * 0.8, decay: 4.2, bright: 0.8 }));
  ['F#3', 'A3', 'C#4', 'E4'].forEach((n, i) =>
    m.saws({ from: title - 0.4, to: titleFolds + 2.4, freq: (t) => note(n) * 2 ** (((i - 1.5) * -0.9 * Math.max(0, t - titleFolds)) / 12), gain: envelope([[title - 0.4, 0], [title + 2, 0.030], [titleFolds, 0.034], [titleFolds + 2.4, 0]]), cutoff: envelope([[title, 300], [title + 2.5, 1200], [titleFolds + 1, 2200], [titleFolds + 2.4, 300]]), pan: (i - 1.5) * 0.45, seed: 31 + i, send: 0.8, count: 5, detune: 0.006, vibrato: 0.002 }),
  );
  await rest();

  ['D2', 'A2', 'D3', 'F3', 'A3'].forEach((n, i) =>
    m.saws({ from: titleFolds, to: ignition + 3.4, freq: note(n), gain: envelope([[titleFolds, 0], [ignition - 0.8, 0.035], [ignition - 0.04, 0.125 - i * 0.008], [ignition + 0.4, 0.085], [ignition + 3.4, 0]]), cutoff: envelope([[titleFolds, 120], [ignition - 0.8, 460], [ignition - 0.04, 2100], [ignition + 1.2, 800], [ignition + 3.4, 200]]), pan: (i - 2) * 0.32, seed: 51 + i, q: 0.9 }),
  );
  [5, 3, 1].forEach((k, i) => m.drop({ at: ignition - (k * CHORD) / 16, high: 70, low: note('D1'), fall: 0.06, gain: 0.16 + 0.09 * i, decay: 0.34, knock: 0.35 }));
  await rest();

  const step = CHORD / 16;
  for (const [c, chord] of CHORDS_II.entries()) {
    const end = chord.at + CHORD;
    m.drop({ at: chord.at, high: note(chord.bass) * 3, low: note(chord.bass), fall: 0.07, gain: [0.72, 0.34, 0.42, 0.66, 0.34][c], decay: [3.0, 1.6, 1.6, 2.6, 1.6][c], knock: 0.35 });
    m.saws({ from: chord.at, to: end + 0.7, freq: note(chord.bass) * 2, gain: envelope([[chord.at, 0], [chord.at + 0.25, 0.06 + 0.045 * chord.level], [end, 0.045 + 0.04 * chord.level], [end + 0.7, 0]]), cutoff: envelope([[chord.at, 160], [chord.at + 0.5, 520], [end, 300]]), seed: 70 + c, send: 0.25 });
    chord.pad.forEach((n, i) =>
      m.saws({ from: chord.at - 0.1, to: end + 1.2, freq: note(n), gain: envelope([[chord.at - 0.1, 0], [chord.at + 1.1, 0.026 + 0.026 * chord.level], [end - 0.4, 0.028 + 0.028 * chord.level], [end + 1.2, 0]]), cutoff: envelope([[chord.at, 380], [chord.at + 2.6, 620 + 900 * chord.level], [end + 1, 420]]), pan: (i - 1.5) * 0.5, seed: 90 + c * 8 + i, count: 4, detune: 0.005, vibrato: 0.0016, send: 0.6 }),
    );
    for (let k = 0; k < 16; k++) {
      const t = chord.at + k * step;
      const accent = k % 4 === 0 ? 1 : k % 2 === 0 ? 0.7 : 0.5;
      const next = CHORDS_II[c + 1]?.level ?? 0.25;
      const level = chord.level + (next - chord.level) * (k / 16) ** 2;
      m.glass({ at: t, freq: note(chord.arp[[0, 2, 1, 3, 2, 1, 3, 0][k % 8]]), gain: 0.050 * accent * level, pan: 0.75 * Math.sin(k * 0.785 + c), decay: 0.75, send: 0.55, bright: 0.6 });
      if (k % 2 === 0) m.drop({ at: t, high: 95, low: note(chord.bass) * 2, fall: 0.025, gain: 0.17 * accent * level, decay: 0.16, knock: 0.5, send: 0.12 });
    }
    await rest();
  }
  m.dip({ from: moonClosest - 2, to: moonClosest, gain: envelope([[moonClosest - 2, 1], [moonClosest - 0.5, 0.3], [moonClosest - 0.05, 0.22], [moonClosest, 1]]) });
  m.air({ from: moonClosest - 3.2, to: moonClosest + 2.2, seed: 77, width: 0.7, gain: envelope([[moonClosest - 3.2, 0], [moonClosest - 0.7, 0.18], [moonClosest - 0.1, 0.22], [moonClosest + 0.05, 0.40], [moonClosest + 0.6, 0.16], [moonClosest + 2.2, 0]]), centre: (t) => 420 * (1 - 0.62 * Math.tanh((t - moonClosest) * 2.6)) + 120, pan: (t) => 0.8 * Math.tanh((t - moonClosest) * 1.4 + 0.4) });
  m.drop({ at: moonClosest, high: 78, low: note('F1'), fall: 0.22, gain: 0.95, decay: 2.4, knock: 0.2 });
  for (let i = 0; i < 26; i++) {
    const u = rand();
    m.glass({ at: moonClosest - 1.6 + 3 * u, freq: 1900 + 4200 * rand(), gain: 0.012 + 0.012 * rand(), pan: -0.9 + 1.8 * u, decay: 0.22 + 0.4 * rand(), send: 0.8, bright: 0.5 });
  }
  m.air({ from: diskSkim - 3, to: diskSkim + 9, seed: 78, width: 1, gain: envelope([[diskSkim - 3, 0], [diskSkim, 0.13], [diskSkim + 5, 0.11], [diskSkim + 9, 0]]), centre: (t) => 700 + 500 * Math.sin(t * 2.1) * Math.sin(t * 0.77), pan: (t) => 0.9 * Math.sin(t * 1.7) });
  await rest();

  ['D5', 'A5', 'E6'].forEach((n, i) =>
    m.saws({ from: eye - 0.5, to: spinEnd + 1.6, freq: note(n), gain: envelope([[eye - 0.5, 0], [spinStart, 0.020], [spinEnd - 0.4, 0.030], [spinEnd + 1.6, 0]]), cutoff: envelope([[eye, 900], [spinEnd, 4200]]), pan: (i - 1) * 0.7, seed: 130 + i, count: 5, detune: 0.005, vibrato: 0.003, send: 0.9 }),
  );
  CLIMB.forEach((chord, c) => {
    const end = CLIMB[c + 1]?.at ?? spinEnd;
    m.drop({ at: chord.at, high: note(chord.bass) * 3, low: note(chord.bass), fall: 0.05, gain: 0.28 + 0.045 * c, decay: 0.9, knock: 0.4 });
    [chord.bass, chord.bass.replace(/\d/, (d) => Number(d) + 1), ...chord.pad].forEach((n, i) =>
      m.saws({ from: chord.at - 0.05, to: end + 0.45, freq: note(n), gain: envelope([[chord.at - 0.05, 0], [chord.at + 0.35, 0.042 + 0.0085 * c], [end, 0.048 + 0.010 * c], [end + 0.45, 0]]), cutoff: envelope([[chord.at, 300 + 130 * c], [end, 800 + 420 * c]]), pan: (i - 2) * 0.35, seed: 150 + c * 9 + i, send: 0.5, q: 0.85 }),
    );
  });
  for (let i = 0; i < 7; i++) {
    m.partial({ from: spinStart, to: spinEnd + 0.2, freq: (t) => 55 * 2 ** (((i + (t - spinStart) / 5) % 7)), gain: (t) => 0.034 * envelope([[spinStart, 0], [spinEnd - 0.4, 1], [spinEnd + 0.2, 0]])(t) * Math.sin((Math.PI * ((i + (t - spinStart) / 5) % 7)) / 7) ** 2, pan: Math.sin(i * 2.4) * 0.6, drift: 0, phase: i });
  }
  let beat = 0;
  for (let t = spinStart; t < spinEnd - 0.05; t += 0.69 - 0.5 * Math.min(1, (t - spinStart) / 10) ** 0.8) {
    m.drop({ at: t, high: 120, low: 58, fall: 0.03, gain: 0.12 + 0.018 * Math.min(beat, 9), decay: 0.12, knock: 0.6, send: 0.15, pan: beat % 2 ? 0.25 : -0.25 });
    beat += 1;
  }
  await rest();

  m.drop({ at: spinEnd, high: 130, low: note('D1'), fall: 0.12, gain: 0.8, decay: 3.4, knock: 0.5 });
  ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'E4', 'F#4', 'A4'].forEach((n, i) =>
    m.saws({ from: spinEnd - 0.05, to: dark, freq: note(n), gain: envelope([[spinEnd - 0.05, 0], [spinEnd + 0.2, 0.075], [ringSkim - 1.4, 0.042], [ringSkim - 0.1, 0.088], [ringSkim + 0.7, 0.080], [dark - 1.8, 0.044], [dark, 0]]), cutoff: envelope([[spinEnd, 700], [spinEnd + 0.5, 2100], [ringSkim - 1.4, 1000], [ringSkim, 3400], [dark - 1.8, 700], [dark, 140]]), pan: ((i % 5) - 2) * 0.38, seed: 210 + i, count: 4, send: 0.65, vibrato: 0.0012 }),
  );
  m.air({ from: ringSkim - 2.2, to: ringSkim + 3, seed: 91, width: 0.9, gain: envelope([[ringSkim - 2.2, 0], [ringSkim - 0.05, 0.22], [ringSkim + 0.5, 0.07], [ringSkim + 3, 0]]), centre: envelope([[ringSkim - 2.2, 300], [ringSkim, 5200], [ringSkim + 3, 900]]), pan: (t) => Math.sin(t * 2.4) * 0.6 });
  m.drop({ at: ringSkim, high: 150, low: note('D1'), fall: 0.16, gain: 0.85, decay: 3.2, knock: 0.45 });
  ['D5', 'F#5', 'A5', 'D6', 'E6', 'F#6', 'A6'].forEach((n, i) => m.glass({ at: ringSkim + i * 0.075, freq: note(n), gain: 0.075 - i * 0.005, pan: Math.sin(i * 1.9) * 0.85, decay: 3.4, send: 0.85 }));
  await rest();

  m.drop({ at: turnOutward + 0.9, high: 96, low: note('D1'), fall: 0.2, gain: 0.5, decay: 2.6, knock: 0.1, send: 0.4 });
  const pulses = receivedPulses(ringSkim + 2, black, 2.6);
  pulses.forEach((t, i) => {
    const gap = (pulses[i + 1] ?? t + 0.02) - t;
    const depth = Math.max(0, (t - turnOutward) / (black - turnOutward));
    m.drop({ at: t, high: 90 + 60 * depth, low: 40 + 34 * depth, fall: 0.03, gain: (0.42 - 0.12 * depth) * Math.min(1, gap / 0.13), decay: Math.min(0.2, 0.05 + gap * 0.3), knock: 0.45, send: 0.2, pan: 0.3 * Math.sin(i * 2.2) });
  });
  const start = ['D3', 'F3', 'A3', 'C4', 'E4', 'G4', 'Bb4', 'D5'].map(note);
  const target = note('D4');
  start.forEach((f, i) =>
    m.saws({
      from: turnOutward - 0.2,
      to: black,
      freq: (t) => {
        const s = Math.min(1, Math.max(0, (t - turnOutward) / (black - 0.4 - turnOutward)));
        return f * (target / f) ** (s * s * (3 - 2 * s)) * Math.min(cameraLapse(turnOutward - 0.2) / cameraLapse(t), 40) ** 0.34;
      },
      gain: envelope([[turnOutward - 0.2, 0], [turnOutward + 1.3, 0.038], [black - 3, 0.056], [black - 0.8, 0.095], [black - 0.02, 0.115], [black, 0]]),
      cutoff: envelope([[turnOutward - 0.2, 420], [turnOutward + 1.4, 1100], [black - 5, 1200], [black - 2, 2800], [black, 9500]]),
      pan: ((i % 4) - 1.5) * 0.55,
      seed: 260 + i,
      count: 3,
      detune: 0.006,
      send: 0.5,
    }),
  );
  m.air({ from: turnOutward, to: black, seed: 95, width: 0.6, gain: envelope([[turnOutward, 0], [turnOutward + 1, 0.09], [black - 3, 0.10], [black - 0.03, 0.46], [black, 0]]), centre: envelope([[turnOutward, 500], [black - 3, 2200], [black, 9500]]), pan: (t) => 0.5 * Math.sin(t * t * 0.09) });
  await rest();

  m.drop({ at: black, high: 58, low: 24, fall: 0.8, gain: 0.42, decay: 1.7, knock: 0, send: 0.5 });
  ['D3', 'A3', 'D4', 'A4', 'E5'].forEach((n, i) => m.glass({ at: card + 0.35 + i * 0.32, freq: note(n), gain: 0.080 - i * 0.008, pan: [0, -0.4, 0.4, -0.65, 0.65][i], decay: 3.0, send: 0.9, bright: 0.5 }));
  m.partial({ from: card, to: DURATION, freq: note('D2'), gain: envelope([[card, 0], [card + 1.6, 0.07], [DURATION - 1.6, 0.045], [DURATION, 0]]), drift: 0.2 });
  await rest();

  m.reverb({ seconds: 6.2, level: 0.85, duck: envelope([[0, 1], [black - 0.02, 1], [black + 0.05, 0.42], [card, 0.55], [card + 1.5, 1], [DURATION, 1]]) });
  await rest();
  const out = m.master({ drive: 0.78, ceiling: 0.89 });
  const tail = envelope([[DURATION - 1.4, 1], [DURATION - 0.02, 0]]);
  for (let n = Math.round((DURATION - 1.4) * SAMPLE_RATE); n < m.length; n++) {
    const g = tail(n / SAMPLE_RATE);
    out[0][n] *= g;
    out[1][n] *= g;
  }
  return out;
}
