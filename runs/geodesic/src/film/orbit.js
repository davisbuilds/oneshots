import { azimuthOffset, keplerOmega } from '../physics/kerr.js';
import { dot, normalize } from './shot.js';

/** The shepherd moon's circular equatorial geodesic. */
export const MOON_ORBIT = { radius: 23, phase: -1.27 };

/** Boyer-Lindquist azimuth of the moon on its orbit. */
export const moonAzimuth = (spin, time) => MOON_ORBIT.phase + keplerOmega(spin, MOON_ORBIT.radius) * time;

/** Yaw and pitch that point a camera at a drawing-space point given in cylindrical coordinates (radius, azimuth, height). */
export function aimAt({ spin, r, theta, phi }, { radius, azimuth, height = 0 }) {
  const turn = azimuth + azimuthOffset(spin, radius) - phi - azimuthOffset(spin, r);
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const d = normalize([radius * Math.cos(turn) - r * s, radius * Math.sin(turn), height - r * c]);
  const radial = dot(d, [s, 0, c]);
  const polar = dot(d, [c, 0, -s]);
  return { yaw: Math.atan2(d[1], -radial), pitch: Math.asin(-polar) };
}

export const aimAtMoon = (shot) =>
  aimAt(shot, { radius: MOON_ORBIT.radius, azimuth: moonAzimuth(shot.spin, shot.time) });
