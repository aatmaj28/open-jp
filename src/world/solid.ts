// What a walker can stand on and what stops them: the walls, fences, steps and porches that are drawn, read from the same meshes.
import * as THREE from 'three';
import type { Heights } from './ground';
import type { Stream } from './stream';
import type { Trees } from './trees';

const C = 2;                                                     // side of a lookup square, in metres
interface Index { x0: number; z0: number; w: number; floor: Map<number, number[]>; wall: Map<number, number[]> }
export class Solid {
  private ix = new WeakMap<THREE.BufferGeometry, Index>(); water: THREE.Mesh | null = null; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3();
  constructor(private H: Heights, private stream: Stream, private trees: Trees) {}
  /** Sort a mesh's triangles into squares once, when somebody first walks near it. Only the lowest six metres matter. */
  private index(g: THREE.BufferGeometry) {
    let q = this.ix.get(g); if (q) return q; const p = g.getAttribute('position').array, i = g.index!.array, b = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox!), w = Math.ceil((b.max.x - b.min.x) / C) + 2; q = { x0: b.min.x - .01, z0: b.min.z - .01, w, floor: new Map(), wall: new Map() }; this.ix.set(g, q); let top = -1e9, tx = 1e9, tz = 1e9;
    for (let t = 0; t < i.length; t += 3) { const A = i[t] * 3, B = i[t + 1] * 3, D = i[t + 2] * 3, ax = p[A], ay = p[A + 1], az = p[A + 2], bx = p[B], by = p[B + 1], bz = p[B + 2], dx = p[D], dy = p[D + 1], dz = p[D + 2], lo = Math.min(ay, by, dy); if (Math.abs(ax - tx) + Math.abs(az - tz) > 6) { top = this.H.at(ax, -az) + 6; tx = ax; tz = az; } if (lo > top) continue;
      const nx = (by - ay) * (dz - az) - (bz - az) * (dy - ay), ny = (bz - az) * (dx - ax) - (bx - ax) * (dz - az), nz = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax), l = Math.hypot(nx, ny, nz); if (l < 1e-5) continue; const up = Math.abs(ny) / l, into = up > .55 ? q.floor : up < .4 ? q.wall : null; if (!into) continue;
      const i0 = Math.floor((Math.min(ax, bx, dx) - q.x0) / C), i1 = Math.floor((Math.max(ax, bx, dx) - q.x0) / C), j0 = Math.floor((Math.min(az, bz, dz) - q.z0) / C), j1 = Math.floor((Math.max(az, bz, dz) - q.z0) / C); for (let v = j0; v <= j1; v++) for (let u = i0; u <= i1; u++) { const k = v * w + u, s = into.get(k); if (s) s.push(t); else into.set(k, [t]); } }
    return q;
  }
  private *meshes(x: number, z: number, r: number) { for (const t of this.stream.tiles.values()) { if (t.state !== 'ready') continue; for (const m of t.group.children as THREE.Mesh[]) { const g = m.geometry, b = g.boundingBox; if (!b || !g.index || m.userData.id === undefined || x < b.min.x - r || x > b.max.x + r || z < b.min.z - r || z > b.max.z + r) continue; yield g; } } }
  /** Height of the highest thing to stand on below a given height: a step, a porch, a bridge or the ground. */
  floor(x: number, z: number, under: number) {
    let h = this.H.at(x, -z); if (!Number.isFinite(h)) h = 15; for (const g of this.meshes(x, z, 0)) { const q = this.index(g), l = q.floor.get(Math.floor((z - q.z0) / C) * q.w + Math.floor((x - q.x0) / C)); if (!l) continue; const p = g.getAttribute('position').array, i = g.index!.array; for (const t of l) { const y = over(p, i, t, x, z); if (y > h && y < under) h = y; } } return h;
  }
  /** Whether a spot lies on open water. */
  wet(x: number, z: number) { const m = this.water; if (!m) return false; const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const q = this.index(g), l = q.floor.get(Math.floor((z - q.z0) / C) * q.w + Math.floor((x - q.x0) / C)); if (!l) return false; const p = g.getAttribute('position').array, i = g.index!.array, y0 = this.H.at(x, -z); return l.some(t => over(p, i, t, x, z) > y0 - .04); }
  /** Push a person of radius r, standing at y, out of whatever they have walked into. */
  push(x: number, y: number, z: number, r: number): [number, number] {
    for (let n = 0; n < 3; n++) { let hit = false; const out = (px: number, pz: number, R: number) => { const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz); if (d >= R || d < 1e-6) return; x = px + dx / d * R; z = pz + dz / d * R; hit = true; };
      for (const g of this.meshes(x, z, r)) { const q = this.index(g), p = g.getAttribute('position').array, i = g.index!.array, seen = new Set<number>(); for (let v = Math.floor((z - r - q.z0) / C); v <= Math.floor((z + r - q.z0) / C); v++) for (let u = Math.floor((x - r - q.x0) / C); u <= Math.floor((x + r - q.x0) / C); u++) for (const t of q.wall.get(v * q.w + u) ?? []) { if (seen.has(t)) continue; seen.add(t);
        // Where the triangle is cut by knee and chest height, it is a line on the ground.
        for (const h of [y + .6, y + 1.3]) { const s = cut(p, i, t, h); if (!s) continue; const ex = s[2] - s[0], ez = s[3] - s[1], k = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1))); out(s[0] + ex * k, s[1] + ez * k, r); } } }
      for (const c of this.cars(x, z)) { const dx = x - c.x, dz = z - c.z, a = dx * c.c + dz * c.s, b = -dx * c.s + dz * c.c, qa = Math.max(-c.l, Math.min(c.l, a)), qb = Math.max(-c.w, Math.min(c.w, b)); if (Math.abs(a) < c.l && Math.abs(b) < c.w) { const e = c.w + r, s = b < 0 ? -1 : 1; x += -c.s * (s * e - b); z += c.c * (s * e - b); hit = true; } else out(c.x + qa * c.c - qb * c.s, c.z + qa * c.s + qb * c.c, r); }
      for (const t of this.trees.close(x, z, 3)) if (t.h > 3) out(t.x, t.y, r + Math.min(.6, .06 + t.h * .013)); if (!hit) break; }
    return [x, z];
  }
  /** Whether nothing solid stands on the straight line between two points: a garden wall, a hedge fence, a neighbour. */
  open(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / .5)), X = (bx - ax) / n, Y = (by - ay) / n, Z = (bz - az) / n; for (let k = 0; k < n; k++) { const x = ax + X * k, y = ay + Y * (k + .5), z = az + Z * k; if (y < this.H.at(x + X / 2, -(z + Z / 2))) return false;
      for (const g of this.meshes(x + X / 2, z + Z / 2, 0)) { const q = this.index(g), p = g.getAttribute('position').array, i = g.index!.array; for (const t of q.wall.get(Math.floor((z + Z / 2 - q.z0) / C) * q.w + Math.floor((x + X / 2 - q.x0) / C)) ?? []) { const s = cut(p, i, t, y); if (!s) continue; const ex = s[2] - s[0], ez = s[3] - s[1], d = X * ez - Z * ex; if (Math.abs(d) < 1e-9) continue; const u = ((s[0] - x) * ez - (s[1] - z) * ex) / d, v = ((s[0] - x) * Z - (s[1] - z) * X) / d; if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return false; } } } return true;
  }
  private *cars(x: number, z: number) { for (const t of this.stream.tiles.values()) for (const c of t.cars) if (Math.abs(c.x - x) < 5 && Math.abs(c.z - z) < 5) yield c; }
}
function over(p: ArrayLike<number>, i: ArrayLike<number>, t: number, x: number, z: number) { const A = i[t] * 3, B = i[t + 1] * 3, D = i[t + 2] * 3, ax = p[A], az = p[A + 2], e = p[B] - ax, f = p[B + 2] - az, g = p[D] - ax, h = p[D + 2] - az, k = e * h - g * f; if (Math.abs(k) < 1e-9) return -1e9; const u = ((x - ax) * h - g * (z - az)) / k, v = (e * (z - az) - (x - ax) * f) / k; return u < -1e-4 || v < -1e-4 || u + v > 1.0001 ? -1e9 : p[A + 1] + u * (p[B + 1] - p[A + 1]) + v * (p[D + 1] - p[A + 1]); }
function cut(p: ArrayLike<number>, i: ArrayLike<number>, t: number, y: number): [number, number, number, number] | null { const o: number[] = []; for (let k = 0; k < 3; k++) { const A = i[t + k] * 3, B = i[t + (k + 1) % 3] * 3, a = p[A + 1] - y, b = p[B + 1] - y; if (a < 0 === b < 0) continue; const s = a / (a - b); o.push(p[A] + (p[B] - p[A]) * s, p[A + 2] + (p[B + 2] - p[A + 2]) * s); } return o.length === 4 ? o as [number, number, number, number] : null; }
