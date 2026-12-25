import { aimAtMoon, moonAzimuth } from './orbit.js';
import { BASE_SHOT, SKY, skyFrame, titleFrame } from './shot.js';
import { smoothstep, track } from './tracks.js';

export const DURATION = 84;
export const SIM_RATE = 6;

/** Fraction of the frame interval during which the shutter is open. */
export const SHUTTER = 0.4;

export const CHAPTERS = [
  { id: 'approach', at: 0, numeral: 'I', title: 'Quiet Approach' },
  { id: 'scale', at: 20, numeral: 'II', title: 'Scale and Velocity' },
  { id: 'frame', at: 42, numeral: 'III', title: 'Frame Dragging' },
  { id: 'plunge', at: 64, numeral: 'IV', title: 'The Plunge' },
  { id: 'end', at: 77, numeral: '', title: 'End' },
];

/** Moments that the picture and the score share, in seconds. */
export const CUES = {
  ringCloses: 3.4,
  title: 6.4,
  titleFolds: 11,
  ignition: 13,
  moonClosest: 27.4,
  diskSkim: 36,
  spinStart: 45,
  spinEnd: 55,
  ringSkim: 60.5,
  turnOutward: 68.5,
  horizon: 75.6,
  black: 76.4,
  card: 77.6,
};

const simTime = (t) => 120 + SIM_RATE * t;
const moonAt = (t, offset) => moonAzimuth(0, simTime(t)) + offset;

const TITLE = { camera: 0.86, elevation: 0.012 };
const cam = { smooth: 0.45 };
const EQUATOR = Math.PI / 2;

const TRACKS = {
  r: track([[0, 88], [5, 84], [10, 78], [14, 60], [20, 33], [24, 27.6], [26.8, 25.4], [28.8, 23.4], [31, 20], [36, 13.5], [42, 14], [48, 21], [54, 24], [58, 15.5], [61, 10.4], [64, 7.2], [67, 4.4], [70, 2.55], [73, 1.55], [75.6, 1.066], [84, 1.066]], { log: true, ...cam }),
  theta: track([[0, 1.47], [3.4, EQUATOR - 0.06], [6, 1.45], [9.5, 1.453], [12.2, 1.56], [16, 1.50], [20, 1.452], [24, 1.472], [27.6, 1.499], [31, 1.500], [36, 1.488], [40, 1.42], [44, 1.1], [48, 0.42], [51, 0.16], [54, 0.30], [58, 1.12], [61, 1.40], [63.5, 1.34], [67, 0.72], [70, 0.32], [73, 0.16], [75.6, 0.1]], cam),
  phi: track([[0, -0.27], [3.4, 0], [6, 0.56], [8, 0.80], [10, 0.86], [12, 0.885], [16, 1.03], [20, moonAt(20, -0.16)], [24, moonAt(24, -0.125)], [26.8, moonAt(26.8, -0.062)], [28.8, moonAt(28.8, -0.02)], [31, moonAt(31, 0.06)], [36, moonAt(36, 0.32)], [42, moonAt(42, 0.7)], [48, moonAt(48, 1.2)], [54, moonAt(54, 1.9)], [61, moonAt(61, 2.4)], [67, moonAt(67, 2.7)], [76, moonAt(76, 2.9)]], cam),
  yaw: track([[0, -0.33], [2, -0.1], [4.2, 0], [22, 0], [28, 0], [31, -0.12], [35, -0.5], [38.5, -0.42], [43.5, 0], [58, 0], [61, 0.06], [64, 0]], cam),
  pitch: track([[0, 0], [31, 0], [35, 0.06], [38, 0.04], [43, 0], [64.4, 0], [67, 0.7], [69.4, 2.35], [71.4, Math.PI], [84, Math.PI]], cam),
  roll: track([[0, -0.10], [6, 0], [20, 0], [27.6, 0.05], [33, -0.16], [38, -0.12], [43, 0], [50, 0.35], [57, 0.1], [61, -0.07], [66, 0]], cam),
  moonLook: track([[20, 0], [23.6, 0.42], [26.2, 0.66], [28.9, 0], [84, 0]], { smooth: 0.5 }),
  fov: track([[0, 27], [4.6, 27.5], [8, 44], [12, 42], [16, 38], [20, 36], [27.6, 38], [33, 52], [38, 54], [44, 42], [54, 40], [58, 44], [61, 47], [64, 52], [67, 74], [70, 92], [73, 94], [75.6, 84], [84, 84]], cam),
  spin: track([[0, 0], [CUES.spinStart, 0], [48, 0.45], [51, 0.82], [CUES.spinEnd, 0.998], [84, 0.998]], cam),
  hover: track([[0, 1], [84, 1]]),
  diskGain: track([[0, 0], [12.2, 0], [13.6, 0.05], [16.5, 0.24], [20, 0.34], [84, 0.34]]),
  diskTemperature: track([[0, 700], [12.2, 700], [15, 1300], [19.5, 2050], [44, 2050], [55, 1500], [84, 1500]]),
  diskOuter: track([[0, 9], [12.2, 9], [19, 18], [84, 18]]),
  exposure: track([[0, 1.0], [5, 0.9], [7, 0.8], [11, 0.8], [14, 0.9], [19, 0.95], [24, 0.82], [30, 0.72], [34, 0.5], [39, 0.5], [44, 0.62], [48, 0.6], [51, 0.42], [55, 0.24], [58, 0.17], [61, 0.13], [64, 0.12], [67, 0.12], [70, 0.075], [72, 0.036], [73.5, 0.014], [75, 0.0045], [76, 0.003]], { log: true, smooth: 0.3 }),
  bloom: track([[0, 1], [55, 1], [59, 0.6], [68, 0.6], [73, 1], [84, 1]]),
  starGain: track([[0, 1], [12, 1], [20, 0.75], [30, 0.6], [44, 0.6], [66, 0.9], [84, 0.9]]),
  skyGain: track([[0, 1.7], [5, 1.5], [7.5, 0.6], [12, 0.6], [20, 0.75], [44, 0.8], [66, 1], [84, 1]]),
};

const titleSpot = titleFrame(EQUATOR - TITLE.elevation, Math.PI + TITLE.camera);
const sky = skyFrame(SKY.theta, SKY.phi, SKY.roll);

/** The film: a pure function from seconds to a complete shot. */
export function filmShot(t) {
  const shot = { ...BASE_SHOT, time: simTime(t), skyFrame: sky, titleFrame: titleSpot };
  for (const key of ['r', 'theta', 'phi', 'yaw', 'pitch', 'roll', 'fov', 'spin', 'hover', 'diskGain', 'diskTemperature', 'diskOuter', 'exposure', 'skyGain', 'starGain', 'bloom']) {
    shot[key] = TRACKS[key](t);
  }
  shot.spin = Math.min(0.998, Math.max(0, shot.spin));
  shot.moon = t > 17 && t < 33 ? 1 : 0;
  const look = TRACKS.moonLook(t);
  if (look > 1e-4) {
    const aim = aimAtMoon(shot);
    shot.yaw += aim.yaw * look;
    shot.pitch += aim.pitch * look;
  }
  shot.titleAlpha = smoothstep(CUES.title - 0.4, CUES.title + 1.4, t) * (1 - smoothstep(CUES.titleFolds + 0.4, CUES.titleFolds + 2, t));
  shot.fade = smoothstep(-0.12, 0.4, t) * (1 - smoothstep(CUES.black - 0.35, CUES.black, t));
  shot.flash = 0;
  shot.cardAlpha = smoothstep(CUES.card, CUES.card + 1.6, t) * (1 - smoothstep(DURATION - 1.3, DURATION - 0.2, t));
  return shot;
}

/** Work per displayed frame. Shots that graze the disk get a finer plasma volume, because the lens is close enough to see it. */
export function filmQuality(shot, samples) {
  const near = shot.r < 22 && shot.r > 5;
  return { samples, step: 0.8, maxSteps: 220, diskSampling: 1, ring: samples * 3, plasma: near ? [1536, 448] : [1024, 320] };
}
