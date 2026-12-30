// The Census grid: reading the map data and placing squares on the map.

const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), E = Math.sqrt(E2), RAD = Math.PI / 180;

// The grid's projection, Albers equal-area with the Census Bureau's settings (Snyder 1987, p. 101).
const q = (s) => (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E));
const m2 = (s) => (1 - s * s) / (1 - E2 * s * s);
const [s1, s2, s0] = [29.5, 45.5, 23].map((d) => Math.sin(d * RAD));
const N = (m2(s1) - m2(s2)) / (q(s2) - q(s1)), C = m2(s1) + N * q(s1);
const RHO0 = A * Math.sqrt(C - N * q(s0)) / N, QP = q(1);

export function toGrid(lon, lat) {
  const rho = A * Math.sqrt(C - N * q(Math.sin(lat * RAD))) / N, theta = N * (lon + 96) * RAD;
  return [rho * Math.sin(theta), RHO0 - rho * Math.cos(theta)];
}

export function fromGrid(x, y) {
  const rho = Math.hypot(x, RHO0 - y), theta = Math.atan2(x, RHO0 - y);
  const b = Math.asin((C - (rho * N / A) ** 2) / N / QP);
  const lat = b + (E2 / 3 + 31 * E2 ** 2 / 180 + 517 * E2 ** 3 / 5040) * Math.sin(2 * b)
    + (23 * E2 ** 2 / 360 + 251 * E2 ** 3 / 3780) * Math.sin(4 * b) + 761 * E2 ** 3 / 45360 * Math.sin(6 * b);
  return [theta / N / RAD - 96, lat / RAD];
}

/** Unpack docs/data/nc.bin.gz, written by scripts/export_map.py. */
export function readGrid(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const list = (n) => new Uint16Array(buffer.slice(4 + size + n * info.cells * 2, 4 + size + (n + 1) * info.cells * 2));
  const [row, col, homes, tenths] = [0, 1, 2, 3].map(list);
  const at = new Map();
  for (let i = 0; i < info.cells; i++) at.set(row[i] * 65536 + col[i], i);
  /** The square under a place on the map, if it has homes. */
  const find = (lon, lat) => {
    const [x, y] = toGrid(lon, lat);
    return at.get(Math.floor((info.top - y) / 1000) * 65536 + Math.floor((x - info.left) / 1000));
  };
  return { info, row, col, homes, tenths, find };
}
