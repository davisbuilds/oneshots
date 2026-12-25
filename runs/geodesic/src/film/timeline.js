import { moonAzimuth } from './orbit.js';
import { BASE_SHOT, SKY, skyFrame, titleFrame } from './shot.js';
import { smoothstep, track } from './tracks.js';

export const DURATION = 84;
export const SIM_RATE = 6;

/** Fraction of the frame interval during which the shutter is open. */
export const SHUTTER = 0.4;

export const CHAPTERS = [
  { id: 'approach', at: 0, numeral: 'I', title: 'Quiet Approach' },
  { id: 'scale', at: 14, numeral: 'II', title: 'Scale and Velocity' },
  { id: 'frame', at: 36, numeral: 'III', title: 'Frame Dragging' },
  { id: 'plunge', at: 59, numeral: 'IV', title: 'The Plunge' },
  { id: 'end', at: 76.5, numeral: '', title: 'End' },
];

/** Moments that the picture and the score share, in seconds. */
export const CUES = {
  ringCloses: 3.2,
  title: 5.6,
  titleFolds: 8.8,
  ignition: 10.8,
  moonClosest: 22.6,
  diskSkim: 28.5,
  eye: 40,
  spinStart: 44,
  spinEnd: 53,
  ringSkim: 57,
  dark: 62.8,
  turnOutward: 64.6,
  horizon: 74.6,
  black: 75,
  card: 77.8,
};

const simTime = (t) => 120 + SIM_RATE * t;
const moonAt = (t, offset) => moonAzimuth(0, simTime(t)) + offset;

const TITLE = { camera: 0.86, elevation: 0.012 };
const cam = { smooth: 0.45 };
const EQUATOR = Math.PI / 2;
/** Colatitude that keeps a camera at radius r the given height above the disk's midplane. */
const above = (r, height) => Math.acos(height / r);

const TRACKS = {
  r: track([[0, 88], [3.2, 80], [7, 66], [10.6, 52], [14, 40], [18, 31], [21, 26], [23.2, 22.9], [25.5, 18.4], [28, 14.6], [31, 12.6], [34, 12.4], [38, 14.2], [42, 16], [45, 15.8], [49, 14.2], [53, 11], [57, 7.4], [60, 4.6], [62.6, 2.45], [64.6, 2.05], [68, 1.62], [71.5, 1.26], [74.6, 1.068], [84, 1.068]], { log: true, ...cam }),
  theta: track([[0, 1.47], [3.2, EQUATOR - 0.06], [5.6, 1.45], [8.4, 1.453], [10.5, 1.555], [12.6, 1.505], [14.6, 1.462], [17.6, 1.515], [20.5, 1.546], [22.6, 1.552], [24, 1.535], [25.5, above(18.4, 1.25)], [28, above(14.6, 1.55)], [31, above(12.6, 1.9)], [34.6, above(12.4, 2.6)], [37, 1.13], [39.2, 0.80], [41.4, 0.46], [43.2, 0.34], [45.6, 0.48], [49, 1.02], [52.6, 1.34], [57, 1.40], [59.6, 1.22], [62.6, 0.72], [66, 0.46], [70, 0.24], [74.6, 0.1]], cam),
  phi: track([[0, -0.27], [3.2, 0], [5.6, 0.56], [7.2, 0.78], [8.8, 0.84], [10.5, 0.85], [13, moonAt(13, 0.21)], [16, moonAt(16, 0.10)], [18.5, moonAt(18.5, 0.02)], [21, moonAt(21, -0.032)], [22.8, moonAt(22.8, -0.045)], [24.2, 0.98], [27, 0.30], [29.5, -0.30], [32, -0.70], [36, -1.0], [44, -1.08], [53, -1.0], [57, -0.86], [63, -0.7], [75, -0.3]], cam),
  yaw: track([[0, -0.36], [3.2, 0], [10.5, 0], [13.5, 0.10], [16, 0.20], [20, 0.20], [21.8, 0.30], [22.9, 0.26], [25, -0.16], [27.6, -0.70], [31, -0.86], [34.4, -0.62], [37.4, -0.08], [39, 0], [43.4, 0], [49, -0.13], [53, -0.16], [57, -0.24], [60, 0.0], [62.6, 0.42], [64.2, 0.3], [66, 0]], cam),
  pitch: track([[0, -0.62], [3.2, 0], [20.5, 0], [23, -0.02], [25.5, -0.08], [28, -0.13], [31, -0.13], [34, -0.05], [37, 0], [59, 0], [63.2, 0.05], [64.8, 1.0], [66.6, 2.75], [68, Math.PI], [84, Math.PI]], cam),
  roll: track([[0, 0.62], [3.2, 0.52], [6.4, 0], [21, 0], [23.4, 0.05], [26, -0.20], [29, -0.30], [32, -0.24], [36, 0], [43, 0.28], [49, 0.10], [53, -0.12], [57, -0.20], [61, 0]], cam),
  fov: track([[0, 27], [4.2, 27.5], [7.4, 44], [10.6, 42], [14, 37], [20.5, 40], [23.2, 46], [27, 58], [32, 60], [37, 48], [43, 46], [49, 48], [57, 54], [60, 60], [62.6, 72], [66, 88], [70, 92], [74.6, 78], [84, 78]], cam),
  spin: track([[0, 0], [CUES.spinStart, 0], [46.4, 0.40], [49.4, 0.82], [CUES.spinEnd, 0.998], [84, 0.998]], cam),
  hover: track([[0, 1], [84, 1]]),
  diskFront: track([[0, 30], [CUES.ignition - 0.5, 30], [CUES.ignition, 19], [CUES.ignition + 1.7, 4.6], [84, 4.6]], { log: true }),
  diskFrontGain: track([[0, 9], [CUES.ignition, 9], [CUES.ignition + 1.5, 5], [CUES.ignition + 2.4, 0], [84, 0]]),
  diskTemperature: track([[0, 2750], [44, 2750], [53, 1050], [57, 850], [61, 640], [84, 640]]),
  diskOuter: track([[0, 18], [84, 18]]),
  exposure: track([[0, 1.0], [5, 0.9], [7, 0.8], [10.6, 0.8], [11.6, 1.5], [13.4, 0.9], [19, 0.9], [23.2, 0.7], [27, 0.42], [33, 0.38], [38, 0.48], [44, 0.46], [48, 0.32], [53, 0.15], [57, 0.10], [60, 0.085], [62.6, 0.07], [66, 0.045], [70, 0.022], [72, 0.013], [73.6, 0.009], [74.3, 0.02], [74.9, 0.2], [76, 0.2]], { log: true, smooth: 0.12 }),
  bloom: track([[0, 1], [44, 1], [50, 0.5], [70, 0.4], [73.2, 0.6], [73.9, 1.6], [74.7, 10], [84, 10]], { log: true }),
  veil: track([[0, 0.7], [44, 0.6], [50, 0.25], [70, 0.2], [73.2, 0.3], [73.8, 2], [74.3, 25], [74.75, 260], [84, 260]], { log: true }),
  streak: track([[0, 0.05], [44, 0.05], [50, 0.012], [71, 0.012], [73.4, 0.04], [74, 0.12], [84, 0.12]]),
  starGain: track([[0, 1], [11, 0.9], [16, 0.75], [44, 0.8], [53, 1.6], [66, 3.2], [84, 3.2]]),
  skyGain: track([[0, 1.7], [4.4, 1.5], [6.6, 0.6], [11, 0.6], [14, 1.5], [24, 1.6], [33, 2.0], [44, 1.6], [53, 3.2], [59, 4], [66, 9], [84, 9]]),
};

const titleSpot = titleFrame(EQUATOR - TITLE.elevation, Math.PI + TITLE.camera);
const sky = skyFrame(SKY.theta, SKY.phi, SKY.roll);

/** The film: a pure function from seconds to a complete shot. */
export function filmShot(t) {
  const shot = { ...BASE_SHOT, time: simTime(t), skyFrame: sky, titleFrame: titleSpot };
  for (const key of Object.keys(TRACKS)) shot[key] = TRACKS[key](t);
  shot.spin = Math.min(0.998, Math.max(0, shot.spin));
  shot.diskGain = t > CUES.ignition - 0.4 ? BASE_SHOT.diskGain : 0;
  if (t > CUES.ignition + 2.4) shot.diskFront = 0;
  shot.moon = t > 11.5 && t < 26.5 ? 1 : 0;
  shot.titleAlpha = smoothstep(CUES.title - 0.4, CUES.title + 1.2, t) * (1 - smoothstep(CUES.ignition - 0.1, CUES.ignition + 0.8, t));
  shot.fade = smoothstep(-0.12, 0.5, t) * (t < CUES.black ? 1 : 0);
  shot.flash = 0;
  shot.readoutLift = 0.55 * smoothstep(CUES.spinStart, CUES.spinEnd, t);
  shot.readoutAlpha = smoothstep(CUES.spinStart - 1.2, CUES.spinStart - 0.2, t) * (1 - smoothstep(CUES.spinEnd + 1.2, CUES.spinEnd + 2.4, t));
  shot.cardAlpha = smoothstep(CUES.card, CUES.card + 1.4, t) * (1 - smoothstep(DURATION - 2.2, DURATION - 0.8, t));
  return shot;
}

/** Work per displayed frame. Shots that graze the disk get a finer plasma volume, because the lens is close enough to see it. */
export function filmQuality(shot, samples) {
  const near = shot.r < 24 && shot.r > 4;
  const passing = shot.moon && shot.r < 25.5;
  const work = samples * (passing ? 3 : shot.r < 2 ? 2 : 1);
  return { samples: work, step: 0.8, maxSteps: 220, diskSampling: 1, ring: samples * 3, plasma: near ? [1536, 448] : [1024, 320] };
}
