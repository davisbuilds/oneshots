import { photonFromFrame, tracePhoton } from '../src/physics/geodesic.js';
import { azimuthOffset } from '../src/physics/kerr.js';
import { cameraLegs } from '../src/physics/observer.js';

/** Compares every sampled GPU ray with the double-precision CPU integrator, and measures the shadow the GPU drew. */
export async function gpuParity(page, { spin, r, theta, fov, hover = 1, width = 480, height = 480, stride = 7 }) {
  const { data, orientation } = await page.evaluate(
    ({ spin, r, theta, fov, hover, width, height }) => {
      const { engine, BASE_SHOT, orientation } = window.geodesic;
      engine.setSize(width, height, 1);
      const shot = { ...BASE_SHOT, spin, r, theta, fov, hover };
      const out = engine.readDirections(shot, { samples: 1, step: 0.7, maxSteps: 260, diskSampling: 1 });
      return { data: Array.from(out.data), orientation: orientation(shot) };
    },
    { spin, r, theta, fov, hover, width, height },
  );
  const legs = cameraLegs({ a: spin, r, theta, hover, beta: [0, 0, 0] }, orientation);
  const tan = Math.tan((fov * Math.PI) / 360);
  const offset = azimuthOffset(spin, r);
  const errors = [];
  let mismatched = 0;
  let compared = 0;
  const rayAt = (px, py) => {
    const x = ((px + 0.5 - 0.5 * width) / (0.5 * height)) * tan;
    const y = ((py + 0.5 - 0.5 * height) / (0.5 * height)) * tan;
    const l = Math.hypot(x, y, 1);
    const k = legs.e0.map((v, i) => v - (x * legs.right[i] + y * legs.up[i] + legs.forward[i]) / l);
    return tracePhoton(photonFromFrame(spin, r, theta, k), { quality: 0.25 });
  };
  const flag = (px, py) => data[(py * width + px) * 4 + 3] > 0.5;
  for (let py = 3; py < height; py += stride) {
    for (let px = 3; px < width; px += stride) {
      const cpu = rayAt(px, py);
      compared += 1;
      if ((cpu.outcome === 'escaped') !== flag(px, py)) {
        mismatched += 1;
        continue;
      }
      if (cpu.outcome !== 'escaped') continue;
      const c = Math.cos(offset);
      const s = Math.sin(offset);
      const [dx, dy, dz] = cpu.direction;
      const i = (py * width + px) * 4;
      errors.push(Math.hypot(data[i] - (c * dx - s * dy), data[i + 1] - (s * dx + c * dy), data[i + 2] - dz));
    }
  }
  errors.sort((p, q) => p - q);
  let captured = 0;
  let sumX = 0;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      if (flag(px, py)) continue;
      captured += 1;
      sumX += px + 0.5 - 0.5 * width;
    }
  }
  return {
    compared,
    mismatched,
    median: errors[errors.length >> 1],
    p99: errors[Math.floor(errors.length * 0.99)],
    captured,
    shadowRadiusPx: Math.sqrt(captured / Math.PI),
    centroidPx: sumX / captured,
    pixelTan: tan / (0.5 * height),
  };
}
