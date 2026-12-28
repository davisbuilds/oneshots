import { DURATION } from '../timeline.js';
import { LENS_AZ, SCATTER } from '../director.js';
import { EVENTS } from '../photon.js';

export function scoreCues() {
  const rate = 50;
  const n = Math.ceil(DURATION * rate) + 2;
  const lens = new Float32Array(n);
  for (let i = 0; i < n; i++) lens[i] = LENS_AZ(i / rate);
  return { rate, tracks: { lens }, scatter: SCATTER.map(({ t, w }) => ({ t, pan: w[0] })), events: EVENTS };
}
