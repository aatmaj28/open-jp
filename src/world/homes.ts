// What the public records say about every building: loaded once, in the order the tiles draw them, and looked up by place.
import { readPack, sum, type Pack } from './pack';

export interface Home { i: number; name: string; addr: string; year: number; remodel: number; use: string; group: number; zone: string; storeys: number; storeysRecorded: boolean; units: number; lot: number; value: number; share: number; wall: string; roof: string; main: boolean; city: boolean; ground: number; height: number; face: [number, number]; mid: [number, number] }
const CELL = 40, key = (a: number, b: number) => (a + 512) * 1024 + b + 512;
export class Homes {
  n = 0; private d!: Pack; private X!: Float32Array; private Y!: Float32Array; private from!: Uint32Array; private hash = new Map<number, number[]>(); private addr: string[] = []; private wait: Promise<Homes> | null = null; ready = false;
  constructor(private base: string) {}
  load() { return this.wait ??= this.read().catch(e => { this.wait = null; throw e; }); }
  private async read() {
    const d = this.d = await readPack(this.base + 'homes.bin.gz'), { x0, y0 } = d.meta, n = this.n = d.on.length; for (const k of ['ox', 'oy', 'yr', 'rm', 'g', 'h']) sum(d[k] as Uint16Array);
    const f = this.from = new Uint32Array(n + 1); for (let i = 0; i < n; i++) f[i + 1] = f[i] + d.on[i]; this.X = Float32Array.from(d.ox as Uint16Array, v => v / 10 + x0); this.Y = Float32Array.from(d.oy as Uint16Array, v => v / 10 + y0); this.addr = new TextDecoder().decode(d.text).split('\n');
    for (let i = 0; i < n; i++) { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let k = f[i]; k < f[i + 1]; k++) { a = Math.min(a, this.X[k]); c = Math.max(c, this.X[k]); b = Math.min(b, this.Y[k]); e = Math.max(e, this.Y[k]); } for (let p = Math.floor((a - 1) / CELL); p <= Math.floor((c + 1) / CELL); p++) for (let q = Math.floor((b - 1) / CELL); q <= Math.floor((e + 1) / CELL); q++) { const h = key(p, q), l = this.hash.get(h); if (l) l.push(i); else this.hash.set(h, [i]); } }
    this.ready = true; return this;
  }
  /** Raw columns for coloring: year built, land use group and zoning group. */
  get columns() { return { year: this.d.yr as Uint16Array, use: this.d.grp as Uint8Array, zone: this.d.zg as Uint8Array, flags: this.d.fl as Uint8Array, groups: this.d.meta.groups as string[], zones: this.d.meta.zoneGroups as string[] }; }
  ring(i: number) { const r: [number, number][] = []; for (let k = this.from[i]; k < this.from[i + 1]; k++) r.push([this.X[k], this.Y[k]]); return r; }
  /** Every building whose outline comes near a spot. */
  around(x: number, y: number) { return this.hash.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []; }
  inside(i: number, x: number, y: number) { let c = false; const { X, Y } = this; for (let a = this.from[i], b = this.from[i + 1], j = b - 1, k = a; k < b; j = k++) if ((Y[k] > y) !== (Y[j] > y) && x < (X[j] - X[k]) * (y - Y[k]) / (Y[j] - Y[k]) + X[k]) c = !c; return c; }
  /** Closest point on an outline: distance and position. */
  edge(i: number, x: number, y: number) { let best = 1e9, px = 0, py = 0; const { X, Y } = this; for (let a = this.from[i], b = this.from[i + 1], j = b - 1, k = a; k < b; j = k++) { const dx = X[k] - X[j], dy = Y[k] - Y[j], t = Math.max(0, Math.min(1, ((x - X[j]) * dx + (y - Y[j]) * dy) / (dx * dx + dy * dy || 1))), qx = X[j] + dx * t, qy = Y[j] + dy * t, d = Math.hypot(qx - x, qy - y); if (d < best) { best = d; px = qx; py = qy; } } return { d: best, x: px, y: py }; }
  /** The building at a spot, or one whose wall is within reach of it. */
  at(x: number, y: number, reach = 0) { let best = -1, b = reach + 1e-6; for (const i of this.around(x, y)) { if (this.inside(i, x, y)) return i; if (reach) { const e = this.edge(i, x, y).d; if (e < b) { b = e; best = i; } } } return best; }
  /** Whether a straight line between two spots runs through a building other than the one named. */
  crosses(ax: number, ay: number, bx: number, by: number, but = -1) { const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / .8); for (let k = 0; k <= n; k++) { const t = n ? k / n : 0, i = this.at(ax + (bx - ax) * t, ay + (by - ay) * t); if (i >= 0 && i !== but) return true; } return false; }
  get(i: number): Home {
    const d = this.d, m = d.meta, F = d.fl[i], r = this.ring(i); let A = 0, mx = 0, my = 0; r.forEach((p, k) => { const q = r[(k + 1) % r.length], c = p[0] * q[1] - q[0] * p[1]; A += c; mx += (p[0] + q[0]) * c; my += (p[1] + q[1]) * c; }); if (Math.abs(A) < .1) { A = 1 / 3; mx = r[0][0]; my = r[0][1]; }
    return { i, name: m.names[i] ?? '', addr: this.addr[i] ?? '', year: d.yr[i], remodel: d.rm[i], use: m.uses[d.use[i]], group: d.grp[i], zone: m.zones[d.zi[i]], storeys: d.st[i] / 2, storeysRecorded: !!(F & 1), units: d.un[i], lot: d.lot[i], value: d.val[i], share: d.nb[i], wall: m.walls[d.wall[i]], roof: m.roofs[d.roof[i]], main: !!(F & 8), city: !!(F & 16), ground: d.g[i] / 20 - 20, height: d.h[i] / 20, face: [d.fx[i] << 24 >> 24, d.fy[i] << 24 >> 24].map(v => v / 127) as [number, number], mid: [mx / A / 3, my / A / 3] };
  }
}
