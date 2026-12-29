// Turns a packed ground tile into plain arrays. Pure functions, so they run in a worker.
import type { Pack } from './pack';

export const demAt = (p: { x0: number; y0: number; base: number; dem: Uint16Array }, x: number, y: number) => {
  const u = (x - p.x0) / 2, v = (y - p.y0) / 2, a = Math.max(0, Math.min(124, Math.floor(u))), b = Math.max(0, Math.min(124, Math.floor(v))), f = u - a, g = v - b, d = p.dem, q = b * 126 + a;
  return p.base + ((d[q] * (1 - f) + d[q + 1] * f) * (1 - g) + (d[q + 126] * (1 - f) + d[q + 127] * f) * g) / 256;
};

const WATER = 10, EDGE = 250 * 256, SKIRT = 1.2;
export function groundArrays(p: Pack) {
  const { x0, y0, base } = p.meta, P = p.pos as Uint16Array, I0 = p.idx as Uint32Array, n = p.mat.length;
  // Water is left out: ponds are drawn once for the whole map, so they never show a tile edge.
  const I: number[] = []; for (let t = 0; t < I0.length; t += 3) if (p.mat[I0[t]] !== WATER) I.push(I0[t], I0[t + 1], I0[t + 2]);
  // A short skirt hangs from the tile's outer edge, so no crack shows where it meets the lighter version of its neighbour.
  const side = (a: number, b: number) => { const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1]; return (ax === 0 && bx === 0) || (ax === EDGE && bx === EDGE) || (ay === 0 && by === 0) || (ay === EDGE && by === EDGE); };
  const E: number[] = []; for (let t = 0, m = I.length; t < m; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (side(a, b)) E.push(a, b); }
  // Where a driveway or a parking lot meets paving at another height, a small face closes the step. Curbs have their own stone.
  const drop: number[] = E.map(() => SKIRT); { const xy = (i: number) => P[i * 3] * 65536 + P[i * 3 + 1], from = new Map<number, number[]>(), M = p.mat as Uint8Array, m = I.length, PAVED = new Set([2, 3, 4, 6, 12]); for (let t = 0; t < m; t += 3) if (M[I[t]] === 1 || PAVED.has(M[I[t]])) for (let e = 0; e < 3; e++) { const k = xy(I[t + e]), l = from.get(k); if (l) l.push(t + e); else from.set(k, [t + e]); }
    for (let t = 0; t < m; t += 3) { const ma = M[I[t]]; if (!PAVED.has(ma)) continue; for (let e = 0; e < 3; e++) { let met = false; const a = I[t + e], b = I[t + (e + 1) % 3], ka = xy(a); for (const q of from.get(xy(b)) ?? []) { const c = I[q], d = I[q - q % 3 + (q % 3 + 1) % 3], mo = M[c]; if (xy(d) !== ka) continue; met = true; if (mo === ma || mo === 1 && ma !== 4 && ma !== 6) continue; const da = (P[a * 3 + 2] - P[d * 3 + 2]) / 256, db = (P[b * 3 + 2] - P[c * 3 + 2]) / 256; if (da + db < .008 || Math.max(da, db) > .6) continue; E.push(a, b); drop.push(Math.max(0, da) + .015, Math.max(0, db) + .015); break; } if (!met && (ma === 4 || ma === 6) && !side(a, b)) { E.push(a, b); drop.push(.12, .12); } } } }
  const N = n + E.length, v = new Float32Array(N * 3), nr = new Int8Array(N * 4), m = new Uint8Array(N * 4);
  const put = (i: number, s: number, dz: number) => { v[i * 3] = x0 + P[s * 3] / 256; v[i * 3 + 1] = base + P[s * 3 + 2] / 256 - dz; v[i * 3 + 2] = -(y0 + P[s * 3 + 1] / 256); const a = p.nrm[s * 2] / 100, b = p.nrm[s * 2 + 1] / 100, l = 127 / Math.hypot(a, 1, b); nr[i * 4] = a * l; nr[i * 4 + 1] = l; nr[i * 4 + 2] = -b * l; m[i * 4] = p.mat[s]; m[i * 4 + 1] = p.green[s]; m[i * 4 + 2] = p.ang[s]; m[i * 4 + 3] = p.dist[s]; };
  for (let i = 0; i < n; i++) put(i, i, 0); for (let k = 0; k < E.length; k += 2) { put(n + k, E[k], drop[k]); put(n + k + 1, E[k + 1], drop[k + 1]); I.push(E[k + 1], E[k], n + k, E[k + 1], n + k, n + k + 1); }
  const loose = (pos: Uint16Array) => { const k = pos.length / 3, q = new Float32Array(k * 3); for (let i = 0; i < k; i++) { q[i * 3] = x0 + pos[i * 3] / 256; q[i * 3 + 1] = base + pos[i * 3 + 2] / 256; q[i * 3 + 2] = -(y0 + pos[i * 3 + 1] / 256); } return q; };
  let curb = null, paint = null;
  if (p.curb) { const q = loose(p.curb), i = p.curbIdx as Uint32Array, k = new Int8Array(q.length / 3 * 4); for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], wx = q[c] - q[a], wy = q[c + 1] - q[a + 1], wz = q[c + 2] - q[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = 127 / (Math.hypot(nx, ny, nz) || 1); for (const s of [i[t], i[t + 1], i[t + 2]]) { k[s * 4] = nx * l; k[s * 4 + 1] = ny * l; k[s * 4 + 2] = nz * l; } } curb = { p: q, n: k, i: new Uint32Array(i) }; }
  if (p.paint) { const q = loose(p.paint), k = q.length / 3, a = new Int8Array(k * 4), c = new Uint8Array(k * 4); for (let i = 0; i < k; i++) { a[i * 4 + 1] = 127; c[i * 4] = p.paintCol[i]; } paint = { p: q, n: a, c, i: new Uint32Array(p.paintIdx) }; }
  return { land: { p: v, n: nr, m, i: new Uint32Array(I) }, curb, paint, patch: { x0, y0, base, dem: new Uint16Array(p.dem), ...raster(p) } };
}

/** Which material lies where, at half a metre, read back from the ground triangles. */
function raster(p: Pack) {
  const N = 500, m = new Uint8Array(N * N).fill(255), g = new Uint8Array(N * N), P = p.pos as Uint16Array, I = p.idx as Uint32Array; for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ax = P[a * 3] / 128, ay = P[a * 3 + 1] / 128, bx = P[b * 3] / 128, by = P[b * 3 + 1] / 128, cx = P[c * 3] / 128, cy = P[c * 3 + 1] / 128, det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-6) continue; const mt = p.mat[a];
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)); y <= Math.min(N - 1, Math.max(ay, by, cy) - .5); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); x <= Math.min(N - 1, Math.max(ax, bx, cx) - .5); x++) { const X = x + .5 - ax, Y = y + .5 - ay, u = (X * (cy - ay) - (cx - ax) * Y) / det, v = ((bx - ax) * Y - X * (by - ay)) / det; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) { m[y * N + x] = mt; g[y * N + x] = p.green[a] * (1 - u - v) + p.green[b] * u + p.green[c] * v; } } }
  return { m, g };
}
