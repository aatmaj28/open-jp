// The lines vehicles run on, from public/data/transit.json (made by pipeline/transit.py), and how to stand something on them.
export interface Route { id: string; n: string; l: string; t: number; c: string; d: [string, string] }
export interface Stop { id: string; n: string; x: number; y: number; r: string[]; t: 0 | 1; a: boolean; k: [number, number][] | 0 }
/** p: x, y, z in metres, three to a point. s: distance along. u: 1 where it runs underground. e: whether each end is a real terminus, and not only the edge of the map. */
export interface Path { i: number; r: string; d: number; p: Float32Array; s: Float32Array; u: Uint8Array | null; L: number; e: [number, number] }
export interface Spot { x: number; y: number; z: number; dx: number; dy: number; u: boolean; off: boolean }

export class Net {
  routes: Record<string, Route> = {}; paths: Path[] = []; shapes: Record<string, number[]> = {}; stops: Stop[] = []; child: Record<string, string> = {}; byId = new Map<string, Stop>(); of = new Map<string, Path[]>(); start = ''; private c: number[] = [];
  /** Longitude and latitude to metres east and north on the map. */
  ll = (lon: number, lat: number): [number, number] => { const c = this.c, u = lon - c[0], v = lat - c[1], k = [1, u, v, u * u, u * v, v * v]; let x = 0, y = 0; for (let i = 0; i < 6; i++) { x += k[i] * c[2 + i]; y += k[i] * c[8 + i]; } return [x, y]; };
  async load(base: string) {
    const j = await (await fetch(base + 'transit.json')).json(); this.start = j.start; this.c = j.ll; for (const [id, r] of Object.entries(j.routes as Record<string, Omit<Route, 'id'>>)) this.routes[id] = { id, ...r }; this.shapes = j.shapes; this.stops = j.stops; this.child = j.child; for (const s of this.stops) this.byId.set(s.id, s);
    this.paths = j.paths.map((o: any, i: number) => { const n = o.p.length / 3, p = new Float32Array(n * 3), s = new Float32Array(n), c = [0, 0, 0]; for (let k = 0; k < n; k++) { for (let e = 0; e < 3; e++) p[k * 3 + e] = (c[e] += o.p[k * 3 + e]) / 100; if (k) s[k] = s[k - 1] + Math.hypot(p[k * 3] - p[k * 3 - 3], p[k * 3 + 1] - p[k * 3 - 2]); } const P: Path = { i, r: o.r, d: o.d, p, s, u: o.u ? Uint8Array.from(o.u) : null, L: s[n - 1], e: o.e }; const key = o.r + '|' + o.d, l = this.of.get(key); if (l) l.push(P); else this.of.set(key, [P]); return P; }); return this;
  }
  /** The stop on the map a feed id belongs to. Platforms answer for their station. */
  stop(id?: string | null) { return id ? this.byId.get(this.child[id] ?? id) : undefined; }
}
/** The place s metres along a path. Beyond a terminus the line goes straight on. off is true beyond the edge of the map. */
export function spot(P: Path, s: number, o: Spot = {} as Spot): Spot {
  const n = P.s.length; let a = 0, b = n - 1; if (s >= P.L) a = n - 2; else if (s > 0) { while (b - a > 1) { const m = (a + b) >> 1; if (P.s[m] <= s) a = m; else b = m; } } const i = a * 3, l = P.s[a + 1] - P.s[a] || 1, k = (s - P.s[a]) / l, p = P.p; o.dx = (p[i + 3] - p[i]) / l; o.dy = (p[i + 4] - p[i + 1]) / l; o.x = p[i] + (p[i + 3] - p[i]) * k; o.y = p[i + 1] + (p[i + 4] - p[i + 1]) * k; const q = Math.min(1, Math.max(0, k)); o.z = p[i + 2] + (p[i + 5] - p[i + 2]) * q; o.u = !!P.u && !!P.u[Math.min(n - 1, q > .5 ? a + 1 : a)]; o.off = s < -.5 && !P.e[0] || s > P.L + .5 && !P.e[1]; return o;
}
/** Where a path passes nearest to a point. When it passes more than once, the pass that fits the heading and the last known place wins. */
export function nearest(P: Path, x: number, y: number, head?: [number, number] | null, last?: number) {
  let best = 1e9, bs = 0, bd = 1e9; const p = P.p; for (let k = 0; k + 1 < P.s.length; k++) { const i = k * 3, vx = p[i + 3] - p[i], vy = p[i + 4] - p[i + 1], q = vx * vx + vy * vy || 1, t = Math.min(1, Math.max(0, ((x - p[i]) * vx + (y - p[i + 1]) * vy) / q)), D = Math.hypot(p[i] + vx * t - x, p[i + 1] + vy * t - y), s = P.s[k] + Math.sqrt(q) * t; let c = D; if (D > best + 60) continue; if (head && (vx * head[0] + vy * head[1]) / Math.sqrt(q) < -.2) c += 40; if (last !== undefined) c += s < last - 30 ? 25 : Math.min(30, Math.abs(s - last) * .04); if (c < best) { best = c; bs = s; bd = D; } }
  return { s: bs, d: bd, cost: best };
}
