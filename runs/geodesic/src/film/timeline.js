import { moonAzimuth } from './orbit.js';
import { BASE_SHOT, SKY, skyFrame, titleFrame } from './shot.js';
import { smoothstep, track } from './tracks.js';

export const DURATION = 76;
export const SIM_RATE = 6;

/** Fraction of the frame interval during which the shutter is open. */
export const SHUTTER = 0.4;

export const CHAPTERS = [
  { id: 'approach', at: 0, numeral: 'I', title: 'Quiet Approach' },
  { id: 'scale', at: 13, numeral: 'II', title: 'Scale and Velocity' },
  { id: 'frame', at: 31, numeral: 'III', title: 'Frame Dragging' },
  { id: 'plunge', at: 52, numeral: 'IV', title: 'The Plunge' },
  { id: 'end', at: 69.6, numeral: '', title: 'End' },
];

/** Moments that the picture and the score share, in seconds. */
export const CUES = {
  ringCloses: 3.2,
  title: 5.6,
  titleFolds: 8.8,
  ignition: 11.2,
  moonClosest: 20.8,
  diskSkim: 25.6,
  eye: 34.9,
  spinStart: 36,
  spinEnd: 43.6,
  ringSkim: 49.7,
  dark: 54.4,
  turnOutward: 55.2,
  horizon: 68.4,
  black: 69,
  card: 70.4,
};

const simTime = (t) => 120 + SIM_RATE * t;
const moonAt = (t, offset) => moonAzimuth(0, simTime(t)) + offset;

const TITLE = { camera: 0.86, elevation: 0.012 };
const cam = { smooth: 0.45 };
const EQUATOR = Math.PI / 2;
/** Colatitude that keeps a camera at radius r the given height above the disk's midplane. */
const above = (r, height) => Math.acos(height / r);

const TRACKS = {
  r: track([[0, 86], [3.2, 80], [7, 66], [10.8, 52], [13.9, 40], [16.7, 31], [18.8, 26], [20.2, 24.05], [20.8, 23.6], [21.3, 22.2], [22, 19.4], [23, 16.4], [24.08, 14], [25.52, 12], [27.6, 9.4], [28.95, 8.6], [30.6, 9.8], [33.13, 13.8], [35.63, 16], [41.6, 15.7], [43.4, 15.2], [45.8, 14.2], [48.3, 11.6], [49.9, 8.4], [51.7, 6.2], [53.2, 4.2], [54.4, 2.7], [55.4, 2.2], [56.8, 1.95], [60.17, 1.62], [64.23, 1.26], [67, 1.078], [68.4, 1.06335], [76, 1.06335]], { log: true, ...cam }),
  theta: track([[0, 1.48], [3.2, EQUATOR - 0.06], [5.6, 1.45], [8.4, 1.453], [10.7, 1.548], [12.8, 1.50], [14.54, 1.462], [17.1, 1.478], [19.2, 1.548], [20.8, above(23.6, 0.06)], [21.3, above(22.2, 0.35)], [22, above(19.4, 0.9)], [23, above(16.4, 0.95)], [24.08, above(14, 0.85)], [25.52, above(12, 0.72)], [27.6, above(9.4, 0.72)], [28.95, above(8.6, 1.15)], [30.6, 1.36], [32.45, 1.13], [34.23, 0.78], [35.71, 0.42], [36.67, 0.34], [41, 0.34], [43, 0.74], [45, 1.24], [47.7, 1.39], [49.9, 1.39], [51.7, 1.33], [53.2, 1.16], [54.4, 0.88], [55.4, 0.72], [58.63, 0.46], [63.07, 0.24], [68.4, 0.1]], cam),
  phi: track([[0, -0.21], [2.6, -0.014], [3.4, 0.004], [4.4, 0.03], [7.2, 0.74], [8.8, 0.84], [10.7, 0.85], [13, moonAt(13, 0.21)], [15.5, moonAt(15.5, 0.10)], [17.5, moonAt(17.5, 0.045)], [19.3, moonAt(19.3, 0.03)], [20.8, moonAt(20.8, 0)], [21.6, moonAt(21.6, -0.03)], [23.2, 0.80], [25.44, 0.34], [27.6, -0.20], [30.6, -0.86], [32.79, -1.02], [38.67, -1.08], [44.27, -1.0], [49.67, -0.86], [54.97, -0.7], [67.93, -0.3]], cam),
  yaw: track([[0, -0.24], [3.2, 0], [10.7, 0], [13.5, 0.10], [15.5, 0.20], [17.9, 0.16], [20.4, 0], [23.6, 0], [25.68, -0.08], [28.4, -0.20], [30.6, -0.22], [32.96, 0], [41.8, 0], [43.84, 0.04], [45.8, 0.05], [48.3, -0.14], [49.9, -0.34], [51.1, -0.34], [52.64, -0.06], [53.8, 0.30], [54.7, 0.36], [55.7, 0.16], [57, 0]], cam),
  pitch: track([[0, -0.12], [3.2, 0], [4.6, 0], [6.4, 0.055], [9.4, 0.05], [11.4, 0], [20.4, 0], [23.1, -0.09], [26, -0.13], [28.4, -0.13], [31.95, 0], [47.44, 0], [49.67, -0.02], [51.7, 0], [54.4, 0], [55.1, 0.42], [55.95, 1.5], [57.1, 2.6], [58.4, Math.PI], [76, Math.PI]], cam),
  roll: track([[0, 0.62], [3.2, 0.52], [6.4, 0], [19.8, 0], [21.95, -0.06], [24.4, -0.16], [27.6, -0.20], [30.23, -0.10], [32.79, 0], [36.67, 0.24], [40, 0.28], [41.8, 0.28], [43.62, 0.12], [45.58, 0], [48.3, -0.08], [50.7, -0.18], [54.25, 0]], cam),
  fov: track([[0, 27], [4.4, 27.5], [7.4, 44], [10.7, 42], [13.9, 37], [17.9, 40], [20.8, 46], [21.95, 60], [23.28, 68], [25.52, 70], [27.6, 67], [30.23, 58], [33.13, 48], [37.33, 46], [41.6, 46], [43.62, 51], [47.01, 51], [48.53, 40], [50.1, 27], [51.1, 27], [53.2, 54], [54.54, 62], [55.71, 74], [58.63, 88], [63.07, 92], [67.47, 104], [68.6, 116], [76, 116]], cam),
  spin: track([[0, 0], [CUES.spinStart, 0], [37.6, 0.42], [39.3, 0.80], [41.4, 0.95], [CUES.spinEnd, 0.998], [76, 0.998]], cam),
  hover: track([[0, 1], [76, 1]]),
  diskFront: track([[0, 6], [CUES.ignition, 6], [CUES.ignition + 0.9, 7], [CUES.ignition + 2.4, 22], [76, 22]], { log: true }),
  diskFrontGain: track([[0, 5], [CUES.ignition, 5], [CUES.ignition + 1.5, 2.2], [CUES.ignition + 2.4, 0], [76, 0]]),
  diskTemperature: track([[0, 1760], [17.9, 1760], [21.18, 1180], [25.2, 980], [28.4, 900], [31.95, 1160], [36, 1280], [38.67, 840], [41, 610], [48.53, 340], [53.88, 340], [56.92, 480], [61.33, 480], [66.73, 330], [76, 330]]),
  diskDim: track([[0, 1], [55, 1], [58, 0.55], [62.47, 0.45], [66.2, 0.11], [76, 0.11]], { log: true }),
  diskOpacity: track([[0, 16], [20.3, 16], [20.8, 40], [21.6, 75], [26, 60], [29, 40], [76, 40]]),
  diskTurbulence: track([[0, 0.85], [31, 0.85], [34, 0.68], [42, 0.62], [45.5, 0.72], [52, 0.85], [76, 0.85]]),
  diskOuter: track([[0, 18], [76, 18]]),
  exposure: track([[0, 1.0], [5, 0.9], [7, 0.8], [11, 0.8], [12.2, 1.3], [13.9, 1.1], [17.9, 1.0], [20.6, 0.55], [21.95, 0.33], [23.28, 0.26], [25.52, 0.26], [27.12, 0.25], [28.77, 0.16], [32.79, 0.22], [36, 0.27], [38.33, 0.17], [41, 0.072], [43.2, 0.048], [45.8, 0.033], [48.99, 0.0095], [50.7, 0.0056], [53.2, 0.0062], [54.54, 0.0075], [56.02, 0.0075], [58.63, 0.0052], [63.07, 0.0022], [65.68, 0.0008], [67, 0.00026], [67.7, 0.00016], [68.3, 0.00022], [68.8, 0.0004], [76, 0.0004]], { log: true, smooth: 0.12 }),
  bloom: track([[0, 1], [36, 1], [41.33, 0.6], [63.07, 0.5], [76, 0.8]], { log: true }),
  readoutSide: track([[0, 0], [37.33, 0], [39.33, -0.05], [41.7, -0.08], [76, -0.08]]),
  readoutLift: track([[0, 0], [37.33, 0], [39.33, 0.07], [41.7, 0.12], [76, 0.12]]),
  veil: track([[0, 0.7], [11, 0.7], [13.9, 1.1], [18.8, 1.0], [22.72, 0.7], [36, 0.6], [41.33, 0.3], [59.65, 0.2], [76, 0.3]], { log: true }),
  streak: track([[0, 0.05], [36, 0.05], [41.33, 0.012], [65.43, 0.008], [67.93, 0], [76, 0]]),
  starGain: track([[0, 1], [5.2, 1], [6.4, 0.7], [11, 0.7], [15.5, 0.75], [36.33, 0.8], [41.7, 1.6], [51.7, 5], [56.4, 36], [60.17, 60], [63.35, 130], [66, 320], [76, 320]], { log: true }),
  skyGain: track([[0, 1.7], [4.4, 1.5], [6.6, 0.6], [11.4, 0.6], [14.38, 0.95], [19.8, 0.95], [22.24, 1.8], [29.32, 2.2], [36.33, 2.2], [41.7, 3.2], [51.7, 6], [56.4, 13], [60.17, 14], [66, 16], [76, 16]]),
};

/** How far the camera swerves off its path to round the moon, in M: outward, along the orbit, north. */
const swerve = { smooth: 0.06 };
const SWERVE = [
  track([[19.8, 0], [20.4, 0], [20.6, 0.05], [20.7, 0.185], [20.8, 0.28], [20.9, 0.28], [21.1, 0.17], [21.4, 0.04], [21.8, 0]], swerve),
  track([[19.8, 0], [20.3, -0.06], [20.6, -0.11], [20.7, -0.18], [20.8, -0.32], [20.9, -0.46], [21.1, -0.56], [21.4, -0.42], [22.2, 0]], swerve),
  track([[19.8, 0], [20.3, -0.08], [20.6, -0.11], [20.7, -0.07], [20.8, 0.03], [20.9, 0.11], [21.1, 0.16], [21.4, 0.12], [22.2, 0]], swerve),
];

function roundMoon(shot, t) {
  const [out, along, up] = SWERVE.map((offset) => offset(t));
  const azimuth = moonAzimuth(0, shot.time);
  const turn = shot.phi - azimuth;
  const across = shot.r * Math.sin(shot.theta);
  const x = across * Math.cos(turn) + out;
  const y = across * Math.sin(turn) + along;
  const z = shot.r * Math.cos(shot.theta) + up;
  shot.r = Math.hypot(x, y, z);
  shot.theta = Math.acos(z / shot.r);
  shot.phi = azimuth + Math.atan2(y, x);
}

const titleSpot = titleFrame(EQUATOR - TITLE.elevation, Math.PI + TITLE.camera);
const sky = skyFrame(SKY.theta, SKY.phi, SKY.roll);

/** The film: a pure function from seconds to a complete shot. */
export function filmShot(t) {
  const shot = { ...BASE_SHOT, time: simTime(t), skyFrame: sky, titleFrame: titleSpot };
  for (const key of Object.keys(TRACKS)) shot[key] = TRACKS[key](t);
  if (t > 19.8 && t < 22.2) roundMoon(shot, t);
  shot.spin = Math.min(0.998, Math.max(0, shot.spin));
  shot.diskGain = t > CUES.ignition ? BASE_SHOT.diskGain * shot.diskDim : 0;
  if (t > CUES.ignition + 2.4) shot.diskFront = 0;
  shot.moon = t > 11 && t < 21.8 ? 1 : 0;
  shot.moonLight = BASE_SHOT.moonLight * smoothstep(CUES.ignition + 1.2, CUES.ignition + 4.2, t) * (1 - 0.6 * smoothstep(CUES.moonClosest - 0.2, CUES.moonClosest, t));
  shot.titleAlpha = smoothstep(CUES.title - 0.4, CUES.title + 1.2, t) * (1 - smoothstep(CUES.ignition - 0.9, CUES.ignition + 0.05, t));
  shot.fade = smoothstep(-0.4, 0.4, t) * (1 - smoothstep(CUES.black - 0.35, CUES.black, t));
  shot.flash = 0;
  shot.readoutAlpha = smoothstep(CUES.spinStart - 1.2, CUES.spinStart - 0.2, t) * (1 - smoothstep(CUES.spinEnd + 0.3, CUES.spinEnd + 1.1, t));
  shot.cardAlpha = smoothstep(CUES.card, CUES.card + 1.4, t) * (1 - smoothstep(DURATION - 2.2, DURATION - 0.8, t));
  return shot;
}

/**
 * Work per displayed frame. Shots that graze the disk get a finer plasma
 * volume, because the lens is close enough to see it, and rocks that pass the
 * lens get many moments across the shutter.
 */
export function filmQuality(shot, samples) {
  const near = shot.r < 24 && shot.r > 4;
  const passing = shot.moon > 0 && shot.r < 27 && shot.r > 21;
  return {
    samples: Math.round(samples * (shot.r < 2.2 ? 2 : passing ? 1.5 : 1)),
    moments: passing ? (shot.r < 23.7 ? 40 : shot.r < 24.8 ? 10 : 2) : 1,
    step: 1.05,
    maxSteps: 220,
    diskSampling: Math.abs(shot.r * Math.cos(shot.theta)) < 1.3 ? 8 : 3,
    ring: samples * 10,
    plasma: near ? [1536, 448] : [1024, 320],
  };
}
