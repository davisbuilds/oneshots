import {
  kerrHorizonRadius,
  sphericalToKerrSchild,
  kerrToWorld,
} from './physics.js';

export const FILM_DURATION = 84.0;
export const ORBIT_TIME_SCALE = 1.8;

export const FILM_ACTS = [
  { id: 1, name: 'Act I', subtitle: 'Quiet Approach & Lensing', start: 0.0, end: 20.0 },
  { id: 2, name: 'Act II', subtitle: 'Scale & Velocity', start: 20.0, end: 44.0 },
  { id: 3, name: 'Act III', subtitle: 'Frame Dragging & Photon Ring', start: 44.0, end: 65.0 },
  { id: 4, name: 'Act IV', subtitle: 'The Plunge', start: 65.0, end: 84.0 },
];

export const CAMERA_PRESETS = {
  'deep-field': {
    label: 'Deep Field',
    r: 25.0,
    theta: 1.44,
    phi: -1.62,
    fov: 38,
    spin: 0.0,
    infallBlend: 0.0,
    diskIntensity: 0.95,
    diskOpacity: 1.0,
    skyBoost: 1.35,
  },
  'disk-plane': {
    label: 'Disk Plane',
    r: 13.0,
    theta: 1.49,
    phi: -1.15,
    fov: 46,
    spin: 0.65,
    infallBlend: 0.0,
    diskIntensity: 1.05,
    diskOpacity: 1.0,
    skyBoost: 1.0,
  },
  polar: {
    label: 'Polar View',
    r: 22.0,
    theta: 0.28,
    phi: -1.57,
    fov: 44,
    spin: 0.96,
    infallBlend: 0.0,
    diskIntensity: 1.05,
    diskOpacity: 1.0,
    skyBoost: 1.0,
  },
  'photon-skim': {
    label: 'Photon Skim',
    r: 4.5,
    theta: 1.38,
    phi: -1.52,
    fov: 54,
    spin: 0.998,
    infallBlend: 0.0,
    diskIntensity: 1.0,
    diskOpacity: 1.0,
    skyBoost: 1.05,
  },
  plunge: {
    label: 'Plunge',
    r: 1.32,
    theta: 1.36,
    phi: -1.42,
    fov: 90,
    spin: 0.998,
    infallBlend: 0.08,
    diskIntensity: 0.65,
    diskOpacity: 0.82,
    skyBoost: 1.45,
  },
};

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function smootherstep(a, b, x) {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function sampleSpline(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys.length - 1;
  if (t >= keys[last][0]) return keys[last][1];
  let i = 0;
  while (i < last - 1 && t > keys[i + 1][0]) i++;

  const t0 = keys[i][0];
  const t1 = keys[i + 1][0];
  const p0 = keys[i][1];
  const p1 = keys[i + 1][1];
  const dt = t1 - t0;
  const u = (t - t0) / dt;

  const m0 = i === 0
    ? (p1 - p0) / dt
    : (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  const m1 = i + 1 === last
    ? (p1 - p0) / dt
    : (keys[i + 2][1] - keys[i][1]) / (keys[i + 2][0] - keys[i][0]);

  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0 + h10 * dt * m0 + h01 * p1 + h11 * dt * m1;
}

export function getProbeWorldPosition(time, spin) {
  const r = 11.4;
  const om = 1 / (Math.pow(r, 1.5) + spin);
  const phi = 0.62 + time * om * ORBIT_TIME_SCALE;
  const inc = 0.13;
  return [
    r * Math.cos(phi),
    r * Math.sin(inc) * Math.sin(phi) + 0.42,
    r * Math.sin(phi),
  ];
}

export function getMoonWorldPosition(time, spin) {
  const r = 14.2;
  const om = 1 / (Math.pow(r, 1.5) + spin);
  const phi = 0.34 + time * om * ORBIT_TIME_SCALE;
  const inc = -0.10;
  return [
    r * Math.cos(phi),
    r * Math.sin(inc) * Math.sin(phi) - 0.38,
    r * Math.sin(phi),
  ];
}

export function getActForTime(t) {
  for (const act of FILM_ACTS) {
    if (t >= act.start && t < act.end) return act;
  }
  return FILM_ACTS[FILM_ACTS.length - 1];
}

const KEY_R = [
  [0, 29.0],
  [5, 25.4],
  [12, 20.6],
  [20, 16.0],
  [25, 13.4],
  [30, 12.6],
  [38, 10.6],
  [44, 11.6],
  [51, 13.2],
  [57, 26.8],
  [61, 11.8],
  [65, 4.4],
  [69, 2.7],
  [73, 1.56],
  [76.4, 1.13],
  [78.5, 1.115],
  [84, 1.115],
];

const KEY_THETA = [
  [0, 1.44],
  [6, 1.40],
  [14, 1.36],
  [20, 1.40],
  [27, 1.44],
  [36, 1.495],
  [44, 1.43],
  [51, 1.38],
  [57, 0.28],
  [62, 1.24],
  [65, 1.39],
  [71, 1.36],
  [77, 1.34],
  [84, 1.34],
];

const KEY_PHI = [
  [0, -1.96],
  [5, -1.72],
  [12, -1.42],
  [20, -1.06],
  [27, -0.68],
  [36, -0.18],
  [44, 0.26],
  [51, 0.56],
  [57, 0.96],
  [62, 1.36],
  [65, 1.62],
  [72, 2.02],
  [78, 2.38],
  [84, 2.52],
];

const KEY_FOV = [
  [0, 35],
  [8, 39],
  [20, 44],
  [30, 46],
  [40, 50],
  [48, 45],
  [57, 44],
  [65, 56],
  [71, 68],
  [76.8, 96],
  [79, 104],
  [84, 104],
];

const KEY_SPIN = [
  [0, 0.0],
  [18, 0.04],
  [36, 0.16],
  [44, 0.20],
  [51.5, 0.998],
  [65, 0.998],
  [84, 0.998],
];

const KEY_ROLL = [
  [0, -0.04],
  [10, 0.02],
  [20, 0.06],
  [27, 0.12],
  [37, -0.18],
  [44, -0.06],
  [51, 0.04],
  [57, 0.08],
  [65, -0.07],
  [72, 0.06],
  [78, 0.16],
  [84, 0.16],
];

const KEY_YAW = [
  [0, -0.06],
  [8, -0.03],
  [20, 0.05],
  [26, 0.09],
  [35, -0.06],
  [44, 0.04],
  [51, 0.05],
  [57, 0.0],
  [65, 0.11],
  [69.0, 0.14],
  [73.5, Math.PI - 0.16],
  [77.2, Math.PI - 0.16],
  [84, Math.PI - 0.16],
];

const KEY_PITCH = [
  [0, 0.02],
  [12, 0.0],
  [26, -0.02],
  [38, -0.04],
  [51, 0.0],
  [57, 0.0],
  [65, -0.03],
  [70, 0.02],
  [73.5, 0.10],
  [77.2, 0.12],
  [84, 0.12],
];

const KEY_EXPOSURE = [
  [0, 1.18],
  [8, 1.08],
  [20, 1.04],
  [38, 0.86],
  [46, 0.98],
  [57, 1.04],
  [65, 0.92],
  [72, 0.98],
  [76.8, 1.16],
  [84, 1.16],
];

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function rotateAroundAxis(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const cr = cross3(axis, v);
  return [
    v[0] * c + cr[0] * s + axis[0] * dot * (1 - c),
    v[1] * c + cr[1] * s + axis[1] * dot * (1 - c),
    v[2] * c + cr[2] * s + axis[2] * dot * (1 - c),
  ];
}

export function evaluateFilmTimeline(rawTime) {
  const t = Math.max(0, Math.min(FILM_DURATION, rawTime));
  const act = getActForTime(t);

  const spin = Math.max(0, Math.min(0.998, sampleSpline(KEY_SPIN, t)));
  const rPlus = kerrHorizonRadius(spin);
  const r = Math.max(rPlus + 0.04, sampleSpline(KEY_R, t));
  const theta = Math.max(0.14, Math.min(Math.PI - 0.14, sampleSpline(KEY_THETA, t)));
  const phi = sampleSpline(KEY_PHI, t);
  const fov = Math.max(28, Math.min(110, sampleSpline(KEY_FOV, t)));
  const roll = sampleSpline(KEY_ROLL, t);
  const yaw = sampleSpline(KEY_YAW, t);
  const pitch = sampleSpline(KEY_PITCH, t);
  const exposure = Math.max(0.65, sampleSpline(KEY_EXPOSURE, t));

  const baseK = sphericalToKerrSchild(r, theta, phi, spin);
  let camPos = kerrToWorld(baseK);

  if (t > 20.0 && t < 34.0) {
    const pWorld = getProbeWorldPosition(t, spin);
    const bell = smootherstep(20.0, 26.5, t) * (1.0 - smootherstep(27.5, 34.0, t));
    const pDir = normalize3(pWorld);
    const tan = normalize3([-pDir[2], 0, pDir[0]]);
    const probeCam = [
      pWorld[0] + pDir[0] * 0.34 + tan[0] * 0.56,
      pWorld[1] + 0.14,
      pWorld[2] + pDir[2] * 0.34 + tan[2] * 0.56,
    ];
    camPos = [
      camPos[0] + (probeCam[0] - camPos[0]) * bell * 0.92,
      camPos[1] + (probeCam[1] - camPos[1]) * bell * 0.92,
      camPos[2] + (probeCam[2] - camPos[2]) * bell * 0.92,
    ];
  }

  const radialIn = normalize3([-camPos[0], -camPos[1], -camPos[2]]);
  const worldUp = [0, 1, 0];
  let baseRight = cross3(radialIn, worldUp);
  if (Math.hypot(baseRight[0], baseRight[1], baseRight[2]) < 1e-4) {
    baseRight = [1, 0, 0];
  } else {
    baseRight = normalize3(baseRight);
  }
  const baseUp = normalize3(cross3(baseRight, radialIn));

  let viewDir = rotateAroundAxis(radialIn, baseUp, yaw);
  const viewRight0 = normalize3(cross3(viewDir, baseUp));
  viewDir = normalize3(rotateAroundAxis(viewDir, viewRight0, pitch));

  if (t > 21.0 && t < 33.0) {
    const pWorld = getProbeWorldPosition(t, spin);
    const bell = smootherstep(21.0, 26.5, t) * (1.0 - smootherstep(27.5, 33.0, t));
    const toProbe = normalize3([pWorld[0] - camPos[0], pWorld[1] - camPos[1], pWorld[2] - camPos[2]]);
    const offsetRight = normalize3(cross3(toProbe, baseUp));
    const framedDir = normalize3([
      toProbe[0] - offsetRight[0] * 0.36,
      toProbe[1] - offsetRight[1] * 0.36 - 0.04,
      toProbe[2] - offsetRight[2] * 0.36,
    ]);
    const mixW = bell * 0.82;
    viewDir = normalize3([
      viewDir[0] * (1 - mixW) + framedDir[0] * mixW,
      viewDir[1] * (1 - mixW) + framedDir[1] * mixW,
      viewDir[2] * (1 - mixW) + framedDir[2] * mixW,
    ]);
  }

  const finalRight = normalize3(cross3(viewDir, baseUp));
  const unrolledUp = normalize3(cross3(finalRight, viewDir));
  const camUp = normalize3(rotateAroundAxis(unrolledUp, viewDir, roll));
  const camTarget = [
    camPos[0] + viewDir[0] * 10.0,
    camPos[1] + viewDir[1] * 10.0,
    camPos[2] + viewDir[2] * 10.0,
  ];

  const diskOpacity = smootherstep(4.6, 8.8, t);
  const diskRadiusFrac = smootherstep(4.4, 10.2, t);
  const diskIntensity = (1.02 + 0.08 * smootherstep(10.0, 44.0, t)) * (1.0 - 0.38 * smootherstep(71.5, 76.4, t));
  const skyBoost = 1.55 - 0.50 * smootherstep(2.0, 12.0, t) + 0.45 * smootherstep(71.0, 76.2, t);
  const bloomStrength = 0.46 + 0.14 * smootherstep(56.0, 65.0, t) + 0.16 * smootherstep(71.0, 76.2, t);

  const infallBlend = 0.05 * smootherstep(68.0, 76.2, t) + 0.25 * smootherstep(76.4, 78.0, t);
  const plungeFade = (1.0 - smootherstep(0.0, 0.75, t)) + smootherstep(76.3, 77.25, t);

  const openTitleAlpha =
    smootherstep(6.2, 7.4, t) * (1.0 - smootherstep(9.6, 11.0, t));
  const closeTitleAlpha =
    smootherstep(79.3, 80.3, t) * (1.0 - smootherstep(82.7, 83.95, t));

  return {
    time: t,
    act,
    spin,
    fov,
    camPos,
    camTarget,
    camUp,
    viewDir,
    infallBlend: clamp01(infallBlend),
    diskTemp: 6400,
    diskTurb: 0.86,
    diskIntensity,
    diskOpacity: clamp01(diskOpacity),
    diskRadiusFrac: clamp01(diskRadiusFrac),
    skyBoost,
    exposure,
    bloomStrength,
    plungeFade: clamp01(plungeFade),
    openTitleAlpha,
    closeTitleAlpha,
  };
}
