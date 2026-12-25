import { moonAzimuth } from './orbit.js';
import { BASE_SHOT, SKY, skyFrame, titleFrame } from './shot.js';
import { smoothstep, track } from './tracks.js';

export const DURATION = 82;
export const SIM_RATE = 6;

/** Fraction of the frame interval during which the shutter is open. */
export const SHUTTER = 0.4;

export const CHAPTERS = [
  { id: 'approach', at: 0, numeral: 'I', title: 'Quiet Approach' },
  { id: 'scale', at: 13, numeral: 'II', title: 'Scale and Velocity' },
  { id: 'frame', at: 34, numeral: 'III', title: 'Frame Dragging' },
  { id: 'plunge', at: 57.5, numeral: 'IV', title: 'The Plunge' },
  { id: 'end', at: 75, numeral: '', title: 'End' },
];

/** Moments that the picture and the score share, in seconds. */
export const CUES = {
  ringCloses: 3.2,
  title: 5.6,
  titleFolds: 8.8,
  ignition: 11.2,
  moonClosest: 22,
  diskSkim: 27.4,
  eye: 38.5,
  spinStart: 40,
  spinEnd: 47.5,
  ringSkim: 55,
  dark: 60.2,
  turnOutward: 61.4,
  horizon: 73.4,
  black: 74,
  card: 76,
};

const simTime = (t) => 120 + SIM_RATE * t;
const moonAt = (t, offset) => moonAzimuth(0, simTime(t)) + offset;

const TITLE = { camera: 0.86, elevation: 0.012 };
const cam = { smooth: 0.45 };
const EQUATOR = Math.PI / 2;
/** Colatitude that keeps a camera at radius r the given height above the disk's midplane. */
const above = (r, height) => Math.acos(height / r);

const TRACKS = {
  r: track([[0, 86], [3.2, 80], [7, 66], [10.8, 52], [14, 40], [17.5, 31], [20, 26], [21.4, 24.05], [22, 23.6], [22.5, 22.2], [23.2, 19.4], [24.2, 16.4], [25.6, 14], [27.4, 12], [30, 9.4], [31.6, 8.6], [33.4, 9.8], [36.4, 13.8], [39.5, 16], [48.4, 15.7], [50.2, 15.2], [52.4, 14.2], [53.8, 11.6], [55.2, 8.4], [57, 6.2], [58.6, 4.2], [60.2, 2.7], [61.6, 2.2], [63.4, 1.95], [66.5, 1.62], [70, 1.26], [72.2, 1.078], [73.4, 1.06335], [82, 1.06335]], { log: true, ...cam }),
  theta: track([[0, 1.48], [3.2, EQUATOR - 0.06], [5.6, 1.45], [8.4, 1.453], [10.7, 1.548], [12.8, 1.50], [14.8, 1.462], [18, 1.478], [20.4, 1.548], [22, above(23.6, 0.06)], [22.5, above(22.2, 0.35)], [23.2, above(19.4, 0.9)], [24.2, above(16.4, 0.95)], [25.6, above(14, 0.85)], [27.4, above(12, 0.72)], [30, above(9.4, 0.72)], [31.6, above(8.6, 1.15)], [33.4, 1.36], [35.6, 1.13], [37.7, 0.78], [39.6, 0.42], [41, 0.34], [48.4, 0.34], [50.2, 0.80], [51.8, 1.24], [53.4, 1.39], [55.2, 1.39], [57, 1.33], [58.6, 1.16], [60.2, 0.88], [61.6, 0.72], [65, 0.46], [69, 0.24], [73.4, 0.1]], cam),
  phi: track([[0, -0.21], [2.6, -0.014], [3.4, 0.004], [4.4, 0.03], [7.2, 0.74], [8.8, 0.84], [10.7, 0.85], [13, moonAt(13, 0.21)], [16, moonAt(16, 0.10)], [18.5, moonAt(18.5, 0.045)], [20.5, moonAt(20.5, 0.03)], [22, moonAt(22, 0)], [22.8, moonAt(22.8, -0.03)], [24.4, 0.80], [27.3, 0.34], [30, -0.20], [33.4, -0.86], [36, -1.02], [44, -1.08], [51, -1.0], [55, -0.86], [61, -0.7], [73, -0.3]], cam),
  yaw: track([[0, -0.24], [3.2, 0], [10.7, 0], [13.5, 0.10], [16, 0.20], [19, 0.16], [21.6, 0], [25, 0], [27.6, -0.08], [31, -0.20], [33.4, -0.22], [36.2, 0], [48.6, 0], [50.6, 0.04], [52.4, 0.05], [53.8, -0.14], [55.2, -0.34], [56.4, -0.34], [58, -0.06], [59.4, 0.30], [60.8, 0.36], [62.4, 0.16], [64, 0]], cam),
  pitch: track([[0, -0.12], [3.2, 0], [4.6, 0], [6.4, 0.055], [9.4, 0.05], [11.4, 0], [21.6, 0], [24.4, -0.09], [28, -0.13], [31, -0.13], [35, 0], [53, 0], [55, -0.02], [57, 0], [60.7, 0], [61.6, 0.4], [63, 1.45], [64.6, 2.6], [66, Math.PI], [82, Math.PI]], cam),
  roll: track([[0, 0.62], [3.2, 0.52], [6.4, 0], [21, 0], [23.2, -0.06], [26, -0.16], [30, -0.20], [33, -0.10], [36, 0], [41, 0.24], [46, 0.28], [48.6, 0.28], [50.4, 0.12], [52.2, 0], [53.8, -0.08], [56, -0.18], [60, 0]], cam),
  fov: track([[0, 27], [4.4, 27.5], [7.4, 44], [10.7, 42], [14, 37], [19, 40], [22, 46], [23.2, 60], [24.6, 68], [27.4, 70], [30, 67], [33, 58], [36.4, 48], [42, 46], [48.4, 46], [50.4, 51], [52.6, 51], [54, 40], [55.4, 27], [56.4, 27], [58.6, 54], [60.4, 62], [62, 74], [65, 88], [69, 92], [72.6, 104], [73.6, 116], [82, 116]], cam),
  spin: track([[0, 0], [CUES.spinStart, 0], [42.0, 0.42], [44.3, 0.82], [CUES.spinEnd, 0.998], [82, 0.998]], cam),
  hover: track([[0, 1], [82, 1]]),
  diskFront: track([[0, 6], [CUES.ignition, 6], [CUES.ignition + 0.9, 7], [CUES.ignition + 2.4, 22], [82, 22]], { log: true }),
  diskFrontGain: track([[0, 5], [CUES.ignition, 5], [CUES.ignition + 1.5, 2.2], [CUES.ignition + 2.4, 0], [82, 0]]),
  diskTemperature: track([[0, 1760], [19, 1760], [22.4, 1180], [27, 980], [31, 900], [35, 1160], [40, 1280], [44, 840], [47.5, 610], [54, 340], [59.5, 340], [63.5, 480], [67.5, 480], [72, 330], [82, 330]]),
  diskDim: track([[0, 1], [66, 1], [71.6, 0.16], [82, 0.16]], { log: true }),
  diskOpacity: track([[0, 16], [21.5, 16], [22, 40], [82, 40]]),
  diskOuter: track([[0, 18], [82, 18]]),
  exposure: track([[0, 1.0], [5, 0.9], [7, 0.8], [11, 0.8], [12.2, 1.3], [14, 1.1], [19, 1.0], [21.8, 0.55], [23.2, 0.33], [24.6, 0.26], [27.4, 0.26], [29.4, 0.25], [31.4, 0.16], [36, 0.24], [40, 0.30], [43.5, 0.18], [47.5, 0.08], [50, 0.058], [52.4, 0.038], [54.4, 0.0115], [56, 0.0072], [58.6, 0.0075], [60.4, 0.0075], [62.4, 0.0075], [65, 0.0052], [69, 0.0022], [71.2, 0.0008], [72.2, 0.00034], [72.8, 0.00026], [73.2, 0.0006], [73.7, 0.004], [82, 0.004]], { log: true, smooth: 0.12 }),
  bloom: track([[0, 1], [40, 1], [48, 0.6], [69, 0.5], [82, 0.8]], { log: true }),
  readoutSide: track([[0, 0], [42, 0], [45, -0.05], [48.5, -0.08], [82, -0.08]]),
  readoutLift: track([[0, 0], [42, 0], [45, 0.07], [48.5, 0.12], [82, 0.12]]),
  veil: track([[0, 0.7], [11, 0.7], [14, 1.1], [20, 1.0], [24, 0.7], [40, 0.6], [48, 0.3], [66, 0.2], [82, 0.3]], { log: true }),
  streak: track([[0, 0.05], [40, 0.05], [48, 0.012], [71, 0.008], [73, 0], [82, 0]]),
  starGain: track([[0, 1], [5.2, 1], [6.4, 0.7], [11, 0.7], [16, 0.75], [40.5, 0.8], [48.5, 1.6], [57, 4], [63, 16], [82, 20]]),
  skyGain: track([[0, 1.7], [4.4, 1.5], [6.6, 0.6], [11.4, 0.6], [14.6, 0.95], [21, 0.95], [23.5, 1.8], [32, 2.2], [40.5, 2.2], [48.5, 3.2], [57, 8], [63, 42], [69, 54], [82, 54]]),
};

const titleSpot = titleFrame(EQUATOR - TITLE.elevation, Math.PI + TITLE.camera);
const sky = skyFrame(SKY.theta, SKY.phi, SKY.roll);

/** The film: a pure function from seconds to a complete shot. */
export function filmShot(t) {
  const shot = { ...BASE_SHOT, time: simTime(t), skyFrame: sky, titleFrame: titleSpot };
  for (const key of Object.keys(TRACKS)) shot[key] = TRACKS[key](t);
  shot.spin = Math.min(0.998, Math.max(0, shot.spin));
  shot.diskGain = t > CUES.ignition ? BASE_SHOT.diskGain * shot.diskDim : 0;
  if (t > CUES.ignition + 2.4) shot.diskFront = 0;
  shot.moon = t > 11 && t < 25.5 ? 1 : 0;
  shot.moonLight = BASE_SHOT.moonLight * smoothstep(CUES.ignition + 1.2, CUES.ignition + 4.2, t);
  shot.titleAlpha = smoothstep(CUES.title - 0.4, CUES.title + 1.2, t) * (1 - smoothstep(CUES.ignition - 0.9, CUES.ignition + 0.05, t));
  shot.fade = smoothstep(-0.12, 0.5, t) * (t < CUES.black ? 1 : 0);
  shot.flash = 0;
  shot.readoutAlpha = smoothstep(CUES.spinStart - 1.2, CUES.spinStart - 0.2, t) * (1 - smoothstep(CUES.spinEnd + 0.9, CUES.spinEnd + 1.7, t));
  shot.cardAlpha = smoothstep(CUES.card, CUES.card + 1.4, t) * (1 - smoothstep(DURATION - 2.2, DURATION - 0.8, t));
  return shot;
}

/**
 * Work per displayed frame. Shots that graze the disk get a finer plasma
 * volume, because the lens is close enough to see it, and rocks that pass the
 * lens get 30 moments across the shutter.
 */
export function filmQuality(shot, samples) {
  const near = shot.r < 24 && shot.r > 4;
  const passing = shot.moon > 0 && shot.r < 27 && shot.r > 21;
  return {
    samples: Math.round(samples * (shot.r < 2.2 ? 2 : passing ? 1.5 : 1)),
    moments: passing ? (shot.r < 24.8 ? 5 : 2) : 1,
    step: 0.8,
    maxSteps: 220,
    diskSampling: 8,
    ring: samples * 8,
    plasma: near ? [1536, 448] : [1024, 320],
  };
}
