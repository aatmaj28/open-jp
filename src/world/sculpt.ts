// Soft shapes for the visitor's own character. Each piece of body or clothing is a distance field, and a net of vertices is drawn over its surface.
export type F = (x: number, y: number, z: number) => number; export type P3 = [number, number, number];

/** A limb: thick at a, thinner at b. */
export const limb = (a: P3, b: P3, ra: number, rb: number): F => { const [ax, ay, az] = a, dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, q = 1 / (dx * dx + dy * dy + dz * dz || 1); return (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az; let t = (px * dx + py * dy + pz * dz) * q; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = px - dx * t, v = py - dy * t, w = pz - dz * t; return Math.sqrt(u * u + v * v + w * w) - ra - (rb - ra) * t; }; };
/** An egg shape with three half widths. */
export const egg = (c: P3, r: P3): F => { const [cx, cy, cz] = c, a = 1 / r[0], b = 1 / r[1], d = 1 / r[2]; return (x, y, z) => { const u = (x - cx) * a, v = (y - cy) * b, w = (z - cz) * d, k = Math.sqrt(u * u + v * v + w * w), g = Math.sqrt(u * u * a * a + v * v * b * b + w * w * d * d); return g < 1e-9 ? -Math.min(...r) : k * (k - 1) / g; }; };
/** A ring that lies flat, drawn out by sx and sz, and thicker upward by k. */
export const ring = (c: P3, sx: number, sz: number, t: number, k = 1): F => (x, y, z) => { const u = (x - c[0]) / sx, w = (z - c[2]) / sz, l = Math.sqrt(u * u + w * w) || 1e-9, m = (sx + sz) / 2, d = (l - 1) * m, v = (y - c[1]) / k; return Math.sqrt(d * d + v * v) - t; };
export const box = (c: P3, h: P3, r: number): F => (x, y, z) => { const u = Math.abs(x - c[0]) - h[0] + r, v = Math.abs(y - c[1]) - h[1] + r, w = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) + Math.min(0, Math.max(u, v, w)) - r; };
export const smin = (a: number, b: number, k: number) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h / (4 * k) : Math.min(a, b); };
export const join = (k: number, ...f: F[]): F => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const less = (k: number, a: F, b: F): F => (x, y, z) => -smin(-a(x, y, z), b(x, y, z), k);
export const grow = (f: F, by: number | F): F => typeof by === 'number' ? (x, y, z) => f(x, y, z) - by : (x, y, z) => f(x, y, z) - by(x, y, z);
/** Keep only what lies above, or below, a height. */
export const above = (f: F, y0: number, k = .012): F => (x, y, z) => -smin(-f(x, y, z), y - y0, k); export const below = (f: F, y0: number, k = .012): F => (x, y, z) => -smin(-f(x, y, z), y0 - y, k);
export const both = (f: F): F => (x, y, z) => f(x, y, Math.abs(z));

export interface Net { p: number[]; n: number[]; i: number[] }
/** A net over the surface of f inside a box from a to b, with one vertex in every small cube of side s that the surface passes through. Each vertex is then moved onto the surface itself. */
export function net(f: F, a: P3, b: P3, s: number): Net {
  const N = [0, 1, 2].map(k => Math.ceil((b[k] - a[k]) / s) + 1), [nx, ny, nz] = N, V = new Float32Array(nx * ny * nz).fill(9), B = 4, D = B * s * .87 + s;
  // Whole blocks far from the surface are skipped.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const m = (B - 1) / 2, v = f(a[0] + (i + m) * s, a[1] + (j + m) * s, a[2] + (k + m) * s), far = Math.abs(v) > D * 1.5; for (let w = k; w < Math.min(nz, k + B); w++) for (let v2 = j; v2 < Math.min(ny, j + B); v2++) for (let u = i; u < Math.min(nx, i + B); u++) V[(w * ny + v2) * nx + u] = far ? v : f(a[0] + u * s, a[1] + v2 * s, a[2] + w * s); }
  const id = new Int32Array(nx * ny * nz).fill(-1), o: Net = { p: [], n: [], i: [] }, e = s * .3, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i, g: P3 = [0, 0, 0], grad = (x: number, y: number, z: number) => { g[0] = f(x + e, y, z) - f(x - e, y, z); g[1] = f(x, y + e, z) - f(x, y - e, z); g[2] = f(x, y, z + e) - f(x, y, z - e); };
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let m = 0; for (let c = 0; c < 8; c++) if (V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))] < 0) m |= 1 << c; if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, n = 0;
    for (let c = 0; c < 8; c++) for (let q = 0; q < 3; q++) { const d = c | 1 << q; if (d === c || (m >> c & 1) === (m >> d & 1)) continue; const p = V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))], r = V[at(i + (d & 1), j + (d >> 1 & 1), k + (d >> 2))], t = p / (p - r); x += (c & 1) + (q === 0 ? t : 0); y += (c >> 1 & 1) + (q === 1 ? t : 0); z += (c >> 2) + (q === 2 ? t : 0); n++; }
    x = a[0] + (i + x / n) * s; y = a[1] + (j + y / n) * s; z = a[2] + (k + z / n) * s; for (let q = 0; q < 2; q++) { grad(x, y, z); const l = Math.hypot(...g) || 1, v = f(x, y, z), d = Math.max(-s * .5, Math.min(s * .5, v * 2 * e / l)); x -= g[0] / l * d; y -= g[1] / l * d; z -= g[2] / l * d; } grad(x, y, z); const l = Math.hypot(...g) || 1;
    id[at(i, j, k)] = o.p.length / 3; o.p.push(x, y, z); o.n.push(g[0] / l, g[1] / l, g[2] / l);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) o.i.push(a, c, b, a, d, c); else o.i.push(a, b, c, a, c, d); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) { const v = V[at(i, j, k)] < 0; if (v !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v); if (v !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v); if (v !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v); }
  return o;
}
