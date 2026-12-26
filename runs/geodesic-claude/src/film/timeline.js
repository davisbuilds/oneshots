import { moonAzimuth } from './orbit.js';
import { BASE_SHOT, SKY, skyFrame, titleFrame } from './shot.js';
import { smoothstep, track } from './tracks.js';

export const DURATION = 76;
export const SIM_RATE = 6;

/** Fraction of the frame interval during which the shutter is open. */
export const SHUTTER = 0.4;

export const CHAPTERS = [
  { id: 'approach', at: 0, numeral: 'I', title: 'Quiet Approach' },
  { id: 'scale', at: 13.4, numeral: 'II', title: 'Scale and Velocity' },
  { id: 'frame', at: 30.4, numeral: 'III', title: 'Frame Dragging' },
  { id: 'plunge', at: 50.6, numeral: 'IV', title: 'The Plunge' },
  { id: 'end', at: 68.7, numeral: '', title: 'End' },
];

/** Moments that the picture and the score share, in seconds. */
export const CUES = {
  ringCloses: 3.2,
  title: 5.8,
  titleFolds: 9.2,
  ignition: 11.6,
  moonClosest: 20.4,
  diskSkim: 24.8,
  eye: 34.8,
  spinStart: 35.9,
  spinEnd: 41.4,
  ringSkim: 48,
  dark: 52.8,
  turnOutward: 54,
  horizon: 67.6,
  black: 68.2,
  card: 69.2,
};

const simTime = (t) => 120 + SIM_RATE * t;
const moonAt = (t, offset) => moonAzimuth(0, simTime(t)) + offset;

const TITLE = { camera: 0.86, elevation: 0.012 };
const cam = { smooth: 0.45 };
const EQUATOR = Math.PI / 2;
/** Colatitude that keeps a camera at radius r the given height above the disk's midplane. */
const above = (r, height) => Math.acos(height / r);

const TRACKS = {
  r: track([[0, 86], [3.2, 80], [7.4, 66], [11.2, 52], [14.23, 40], [16.57, 31], [18.4, 26], [19.8, 24.05], [20.4, 23.6], [20.9, 22.2], [21.6, 19.4], [22.3, 16.4], [23.33, 14], [24.7, 12], [26.79, 9.4], [28.21, 8.6], [30.04, 9.8], [32.84, 13.8], [35.53, 16], [39.95, 15.7], [41.26, 15.2], [43.55, 14.2], [46.08, 11.6], [47.88, 8.4], [49.91, 6.2], [51.6, 4.2], [52.8, 2.7], [54.3, 2.2], [55.84, 1.95], [58.73, 1.62], [62.65, 1.26], [65.94, 1.078], [67.6, 1.06335], [76, 1.06335]], { log: true, ...cam }),
  theta: track([[0, 1.48], [3.2, EQUATOR - 0.06], [5.84, 1.45], [8.8, 1.453], [11.1, 1.548], [13.2, 1.50], [14.77, 1.462], [16.9, 1.478], [18.8, 1.548], [20.4, above(23.6, 0.06)], [20.9, above(22.2, 0.5)], [21.5, above(19.8, 1.8)], [22.4, above(16.2, 1.5)], [23.4, above(13.9, 0.95)], [24.7, above(12, 0.72)], [26.79, above(9.4, 0.72)], [28.21, above(8.6, 1.15)], [30.04, 1.36], [32.09, 1.13], [34.06, 0.78], [35.61, 0.42], [36.38, 0.34], [39.52, 0.34], [40.97, 0.74], [42.77, 1.24], [45.4, 1.39], [47.88, 1.39], [49.91, 1.33], [51.6, 1.16], [52.8, 0.88], [54.3, 0.72], [57.49, 0.46], [61.28, 0.24], [67.6, 0.1]], cam),
  phi: track([[0, -0.21], [2.6, -0.014], [3.4, 0.004], [4.4, 0.03], [7.6, 0.74], [9.2, 0.84], [11.1, 0.85], [13.4, moonAt(13.4, 0.21)], [15.57, moonAt(15.57, 0.10)], [17.23, moonAt(17.23, 0.045)], [18.9, moonAt(18.9, 0.03)], [20.4, moonAt(20.4, 0)], [21.2, moonAt(21.2, -0.03)], [22.49, 0.80], [24.62, 0.34], [26.79, -0.20], [30.04, -0.86], [32.46, -1.02], [37.83, -1.08], [42.05, -1.0], [47.62, -0.86], [53.66, -0.7], [67.04, -0.3]], cam),
  yaw: track([[0, -0.24], [3.2, 0], [11.1, 0], [13.9, 0.10], [15.57, 0.20], [17.57, 0.16], [20, 0], [22.87, 0], [24.86, -0.08], [27.6, -0.20], [30.04, -0.22], [32.65, 0], [40.1, 0], [41.63, 0.04], [43.55, 0.05], [46.08, -0.14], [47.88, -0.34], [49.23, -0.34], [50.97, -0.06], [52, 0.34], [52.9, 0.72], [53.7, 0.74], [54.7, 0.32], [55.9, 0]], cam),
  pitch: track([[0, -0.12], [3.2, 0], [4.6, 0], [6.8, 0.055], [9.8, 0.05], [11.8, 0], [20, 0], [22.4, -0.09], [25.18, -0.13], [27.6, -0.13], [31.53, 0], [45.15, 0], [47.62, -0.02], [49.91, 0], [53.2, 0], [53.95, 0.34], [54.95, 1.5], [56.17, 2.6], [57.3, Math.PI], [76, Math.PI]], cam),
  roll: track([[0, 0.62], [3.2, 0.52], [6.8, 0], [19.4, 0], [21.55, -0.06], [23.63, -0.16], [26.79, -0.20], [29.63, -0.10], [32.46, 0], [36.38, 0.24], [38.79, 0.28], [40.1, 0.28], [41.42, 0.12], [43.33, 0], [46.08, -0.08], [48.78, -0.18], [52.65, 0]], cam),
  fov: track([[0, 27], [4.4, 27.5], [7.8, 44], [11.1, 42], [14.23, 37], [17.57, 40], [20.4, 46], [21.55, 60], [22.57, 68], [24.7, 70], [26.79, 67], [29.63, 58], [32.84, 48], [36.86, 46], [39.95, 46], [41.42, 51], [44.73, 51], [46.34, 40], [48.11, 27], [49.23, 27], [51.6, 54], [53.01, 62], [54.64, 74], [57.49, 88], [61.28, 92], [66.5, 104], [67.8, 116], [76, 116]], cam),
  spin: track([[0, 0], [CUES.spinStart, 0], [37.06, 0.42], [38.29, 0.80], [39.81, 0.95], [CUES.spinEnd, 0.998], [76, 0.998]], cam),
  hover: track([[0, 1], [76, 1]]),
  diskFront: track([[0, 6], [CUES.ignition, 6], [CUES.ignition + 0.9, 7], [CUES.ignition + 2.4, 22], [76, 22]], { log: true }),
  diskFrontGain: track([[0, 5], [CUES.ignition, 5], [CUES.ignition + 1.5, 2.2], [CUES.ignition + 2.4, 0], [76, 0]]),
  diskTemperature: track([[0, 1760], [17.57, 1760], [20.78, 1380], [22.4, 1260], [24.8, 980], [27.6, 900], [31.53, 1160], [35.9, 1280], [37.83, 840], [39.52, 610], [46.34, 340], [52.28, 340], [55.97, 480], [59.66, 480], [65.62, 330], [76, 330]]),
  diskDim: track([[0, 1], [53.7, 1], [56.98, 0.55], [60.58, 0.45], [64, 0.13], [65.2, 0.05], [66, 0.011], [66.7, 0.0022], [67.3, 0.0005], [76, 0.0005]], { log: true }),
  diskOpacity: track([[0, 16], [19.9, 16], [20.4, 60], [20.9, 190], [22.4, 170], [25.18, 70], [28.26, 40], [76, 40]]),
  diskTurbulence: track([[0, 0.85], [30.48, 0.85], [33.8, 0.68], [40.24, 0.62], [43.25, 0.72], [50.25, 0.85], [76, 0.85]]),
  diskOuter: track([[0, 18], [76, 18]]),
  exposure: track([[0, 1.0], [5, 0.9], [7.4, 0.8], [11.4, 0.8], [12.6, 1.3], [14.23, 1.1], [17.57, 1.0], [20.2, 0.62], [21.55, 0.5], [22.57, 0.36], [24.7, 0.27], [26.31, 0.25], [28.01, 0.16], [32.46, 0.22], [35.9, 0.27], [37.59, 0.17], [39.52, 0.072], [41.11, 0.048], [43.55, 0.033], [46.85, 0.0095], [48.78, 0.0056], [51.6, 0.0062], [53.01, 0.0075], [54.98, 0.0075], [57.49, 0.0052], [61.28, 0.0020], [64.37, 0.00052], [65.94, 0.000105], [66.77, 0.000045], [67.48, 0.000035], [76, 0.000035]], { log: true, smooth: 0.12 }),
  bloom: track([[0, 1], [35.9, 1], [39.76, 0.6], [61.28, 0.5], [76, 0.8]], { log: true }),
  readoutSide: track([[0, 0], [36.86, 0], [38.31, -0.05], [40.02, -0.08], [76, -0.08]]),
  readoutLift: track([[0, 0], [36.86, 0], [38.31, 0.07], [40.02, 0.12], [76, 0.12]]),
  veil: track([[0, 0.7], [11.4, 0.7], [14.23, 1.1], [18.4, 1.0], [22.12, 0.7], [35.9, 0.6], [39.76, 0.3], [58.31, 0.2], [76, 0.3]], { log: true }),
  streak: track([[0, 0.05], [35.9, 0.05], [39.76, 0.012], [64.08, 0.008], [67.04, 0], [76, 0]]),
  starGain: track([[0, 1], [5.28, 1], [6.8, 0.7], [11.4, 0.7], [15.57, 0.75], [36.14, 0.8], [40.02, 1.6], [49.91, 5], [55.4, 36], [58.73, 60], [61.61, 130], [64, 330], [65.94, 900], [76, 1400]], { log: true }),
  skyGain: track([[0, 1.7], [4.4, 1.5], [7, 0.6], [11.8, 0.6], [13.8, 0.8], [16, 0.6], [19.4, 0.7], [21.82, 1.6], [28.62, 2.2], [36.14, 2.2], [40.02, 3.2], [49.91, 6], [55.4, 13], [58.73, 13], [62, 9], [64.4, 8], [65.4, 14], [66.2, 34], [67, 80], [67.8, 110], [76, 110]]),
};

/** How far the camera swerves off its path to round the moon, in M: outward, along the orbit, north. */
const swerve = { smooth: 0.06 };
const SWERVE = [
  track([[19.4, 0], [20, 0], [20.2, 0.05], [20.3, 0.185], [20.4, 0.28], [20.5, 0.28], [20.7, 0.17], [21, 0.04], [21.4, 0]], swerve),
  track([[19.4, 0], [19.9, -0.06], [20.2, -0.11], [20.3, -0.18], [20.4, -0.32], [20.5, -0.46], [20.7, -0.56], [21, -0.42], [21.8, 0]], swerve),
  track([[19.4, 0], [19.9, -0.08], [20.2, -0.11], [20.3, -0.07], [20.4, 0.03], [20.5, 0.11], [20.7, 0.16], [21, 0.12], [21.8, 0]], swerve),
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
  if (t > 19.4 && t < 21.8) roundMoon(shot, t);
  shot.spin = Math.min(0.998, Math.max(0, shot.spin));
  shot.diskGain = t > CUES.ignition ? BASE_SHOT.diskGain * shot.diskDim : 0;
  if (t > CUES.ignition + 2.4) shot.diskFront = 0;
  shot.moon = t > 11 && t < 21.4 ? 1 : 0;
  shot.moonLight = BASE_SHOT.moonLight * smoothstep(CUES.ignition + 1.2, CUES.ignition + 4.2, t) * (1 - 0.72 * smoothstep(CUES.moonClosest - 2, CUES.moonClosest - 0.7, t)) * (1 - 0.75 * smoothstep(CUES.moonClosest - 0.4, CUES.moonClosest, t));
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
 * lens get many moments across the shutter. Next to the hole the integration
 * step is halved, which keeps the rim of the sky window clean.
 */
export function filmQuality(shot, samples) {
  const near = shot.r < 24 && shot.r > 4;
  const moon = shot.moon > 0;
  const passing = moon && shot.r < 27 && shot.r > 21;
  const deep = shot.r < 2.6;
  return {
    samples: Math.round(samples * (deep || (moon && !passing) ? 2 : passing ? 1.5 : 1)),
    moments: passing ? (shot.r < 23.7 ? 40 : shot.r < 24.8 ? 10 : 2) : 1,
    step: deep ? 0.55 : 1.05,
    maxSteps: deep ? 420 : 220,
    diskSampling: Math.abs(shot.r * Math.cos(shot.theta)) < 1.3 ? 8 : 3,
    ring: samples * 10,
    plasma: near ? [1536, 448] : [1024, 320],
  };
}
