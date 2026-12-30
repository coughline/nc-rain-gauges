// The rain map's sums: ordinary kriging, a weighted average that trusts nearby gauges most.
// scripts/prepare_helene.py does the same in Python.

/** Turn a square matrix inside out, by Gauss-Jordan elimination. */
function invert(matrix, n) {
  const a = Float64Array.from(matrix), out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) out[i * n + i] = 1;
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]) > Math.abs(a[pivot * n + c])) pivot = r;
    if (pivot !== c) for (let k = 0; k < n; k++) for (const m of [a, out]) {
      const keep = m[c * n + k]; m[c * n + k] = m[pivot * n + k]; m[pivot * n + k] = keep;
    }
    const scale = 1 / a[c * n + c];
    for (let k = 0; k < n; k++) { a[c * n + k] *= scale; out[c * n + k] *= scale; }
    for (let r = 0; r < n; r++) {
      const f = a[r * n + c];
      if (r === c || f === 0) continue;
      for (let k = 0; k < n; k++) { a[r * n + k] -= f * a[c * n + k]; out[r * n + k] -= f * out[c * n + k]; }
    }
  }
  return out;
}

/** Fit a map to some gauges. Positions are km on the Census grid. */
export function fit(gauges, { reach, noise }) {
  const n = gauges.length, size = n + 1, system = new Float64Array(size * size).fill(1);
  system[size * size - 1] = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    system[i * size + j] = Math.exp(-Math.hypot(gauges[i].x - gauges[j].x, gauges[i].y - gauges[j].y) / reach) + (i === j ? noise : 0);
  }
  const inverse = invert(system, size), weights = new Float64Array(size);
  for (let i = 0; i < size; i++) for (let j = 0; j < n; j++) weights[i] += inverse[i * size + j] * gauges[j].inches;
  const at = (x, y) => {
    let sum = weights[n];
    for (let j = 0; j < n; j++) sum += weights[j] * Math.exp(-Math.hypot(x - gauges[j].x, y - gauges[j].y) / reach);
    return sum;
  };
  const place = new Map(gauges.map((g, i) => [g, i]));
  /** What the map says at a gauge when that gauge is hidden. */
  const hidden = (gauge) => {
    const i = place.get(gauge);
    return i === undefined ? at(gauge.x, gauge.y) : gauge.inches - weights[i] / inverse[i * size + i];
  };
  return { at, hidden };
}

export const BIG = 20;    // inches

/** Score a map on every volunteer gauge, each hidden in turn. */
export function score(map, volunteers) {
  let off = 0, found = 0;
  for (const gauge of volunteers) {
    const guess = map.hidden(gauge);
    off += Math.abs(guess - gauge.inches);
    found += gauge.inches >= BIG && guess >= BIG;
  }
  return { miss: off / volunteers.length, found };
}
