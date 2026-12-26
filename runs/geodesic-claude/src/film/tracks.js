/** Monotone cubic (Fritsch-Carlson) interpolation through [time, value] keys: no overshoot between keys. */
export function track(keys, { log = false, smooth = 0 } = {}) {
  const n = keys.length;
  const t = keys.map((k) => k[0]);
  const v = keys.map((k) => (log ? Math.log(k[1]) : k[1]));
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (t[i + 1] - t[i]));
  const m = keys.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    if (d[i - 1] * d[i] <= 0) return 0;
    const h0 = t[i] - t[i - 1];
    const h1 = t[i + 1] - t[i];
    const w1 = 2 * h1 + h0;
    const w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  const at = (x) => {
    if (n === 1 || x <= t[0]) return v[0];
    if (x >= t[n - 1]) return v[n - 1];
    let i = 0;
    while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i];
    const s = (x - t[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v[i] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * v[i + 1] + (s3 - s2) * h * m[i + 1];
  };
  const eased = smooth
    ? (x) => {
        let sum = 0;
        let total = 0;
        for (let k = -4; k <= 4; k++) {
          const w = Math.exp(-0.5 * (k / 2) ** 2);
          sum += w * at(x + (k / 2) * smooth);
          total += w;
        }
        return sum / total;
      }
    : at;
  return log ? (x) => Math.exp(eased(x)) : eased;
}

export const smoothstep = (a, b, x) => {
  const s = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return s * s * (3 - 2 * s);
};
