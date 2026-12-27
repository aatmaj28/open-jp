// Dresses recorded building shells with openings, trim, porches and shopfronts. Pure functions, so it can run in a worker.
// Recorded: walls, roofs, heights, chimneys, material classes, shop names. Illustrated: window layout, paint, trim, porch detail.
import earcut from 'earcut';
import LAND from './landmarks.json';

export const M = { clapboard: 0, shingle: 1, brick: 2, stone: 3, stucco: 4, concrete: 5, metal: 6, trim: 7, asphalt: 8, slate: 9, rubber: 10, gravel: 11, deck: 12, ceiling: 13, door: 14, awning: 15, lattice: 16, dark: 17, granite: 18, tile: 19, wood: 20 } as const;
type V2 = [number, number]; type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function rng(s: number) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// House colours seen on New England streets. The first group is what vinyl comes in, the second is painted wood.
const PALE = ['#e6e3da', '#dcd8cb', '#e2d9bd', '#d6cba6', '#c4c6c1', '#b4bab9', '#c9bea6', '#b9c0b3', '#d9d2c4', '#a8b0b3'].map(hex);
const DEEP = ['#7b8a96', '#8d9a84', '#4e5e50', '#7a3b31', '#aa9a7e', '#8f8378', '#595c5e', '#434f5d', '#b08a4c', '#8e8a98', '#5d7a79', '#c9a866', '#6d7468', '#93604a', '#d5c79c', '#a3a9a6'].map(hex);
const TRIM = ['#eeece4', '#eae5d6', '#f1f0ec', '#dcd6c6'].map(hex), DOOR = ['#5a2320', '#22362f', '#23303f', '#3a2a20', '#1f1f20', '#6b3a22', '#e4e0d4', '#7d2b22', '#2f4a57'].map(hex);
const BRICK = ['#7d4436', '#8a4a38', '#74382d', '#8f5a45', '#6d3b32', '#955f4a'].map(hex), AWN = ['#24452f', '#5b1f22', '#1f2c40', '#2a2a2b', '#7a6a4a', '#3d4a4f'].map(hex), SIGN = ['#20302b', '#1f2733', '#4a1f1d', '#2a2725', '#e9e4d6', '#35261c', '#17384a', '#efece2'].map(hex);

export class Buf {
  p = new Float32Array(3 << 12); n = new Int8Array(4 << 12); c = new Uint8Array(4 << 12); b = new Float32Array(1 << 12); id = new Uint16Array(1 << 12); i = new Uint32Array(1 << 14); nv = 0; ni = 0; cur = 0; base = -999;
  v(x: number, y: number, z: number, n: number[], c: RGB, m: number) {
    const k = this.nv++; if (k * 3 + 3 > this.p.length) { const g = <T extends any>(a: any): T => { const o = new a.constructor(a.length * 2); o.set(a); return o; }; this.p = g(this.p); this.n = g(this.n); this.c = g(this.c); this.b = g(this.b); this.id = g(this.id); }
    this.p[k * 3] = x; this.p[k * 3 + 1] = z; this.p[k * 3 + 2] = -y; this.n[k * 4] = n[0] * 127; this.n[k * 4 + 1] = n[2] * 127; this.n[k * 4 + 2] = -n[1] * 127; this.c[k * 4] = c[0]; this.c[k * 4 + 1] = c[1]; this.c[k * 4 + 2] = c[2]; this.c[k * 4 + 3] = m; this.b[k] = this.base; this.id[k] = this.cur; return k;
  }
  t(a: number, b: number, c: number) { if (this.ni + 3 > this.i.length) { const o = new Uint32Array(this.i.length * 2); o.set(this.i); this.i = o; } this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
  /** Four corners, counter-clockwise seen from outside. */
  q(a: number[], b: number[], c: number[], d: number[], n: number[], col: RGB, m: number) { const k = this.v(a[0], a[1], a[2], n, col, m); this.v(b[0], b[1], b[2], n, col, m); this.v(c[0], c[1], c[2], n, col, m); this.v(d[0], d[1], d[2], n, col, m); this.t(k, k + 1, k + 2); this.t(k, k + 2, k + 3); }
  done() { return { p: this.p.slice(0, this.nv * 3), n: this.n.slice(0, this.nv * 4), c: this.c.slice(0, this.nv * 4), b: this.b.slice(0, this.nv), id: this.id.slice(0, this.nv), i: this.i.slice(0, this.ni) }; }
}
export class Glass {
  p: number[] = []; n: number[] = []; uv: number[] = []; s: number[] = []; c: number[] = []; i: number[] = []; id: number[] = []; cur = 0;
  add(f: Frame, u0: number, u1: number, z0: number, z1: number, off: number, kind: number, seed: number, frame: RGB, top = 0) {
    const k = this.p.length / 3, w = u1 - u0, h = z1 - z0; for (const [u, z] of [[u0, z0], [u1, z0], [u1, z1], [u0, z1]]) { const q = f.at(u, z, off); this.p.push(q[0], q[2], -q[1]); this.n.push(f.n[0], 0, -f.n[1]); this.uv.push(u - u0, z - z0, w, h); this.s.push(kind, seed, top, 0); this.c.push(...frame, 255); this.id.push(this.cur); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  done() { return { p: new Float32Array(this.p), n: new Float32Array(this.n), uv: new Float32Array(this.uv), s: new Float32Array(this.s), c: new Uint8Array(this.c), i: new Uint32Array(this.i), id: new Uint16Array(this.id) }; }
}
/** A vertical plane with u to the right, z up and n outward. */
export class Frame {
  N: number[]; D: number[]; constructor(public o: V2, public d: V2, public n: V2) { this.N = [n[0], n[1], 0]; this.D = [d[0], d[1], 0]; }
  at(u: number, z: number, f = 0): number[] { return [this.o[0] + this.d[0] * u + this.n[0] * f, this.o[1] + this.d[1] * u + this.n[1] * f, z]; }
  /** Box standing on the plane from depth f0 to f1. sides: draw ends, top, bottom. */
  box(b: Buf, u0: number, u1: number, z0: number, z1: number, f0: number, f1: number, c: RGB, m: number, back = false) {
    const A = (u: number, z: number, f: number) => this.at(u, z, f), D = this.D, N = this.N, d = [-D[0], -D[1], 0];
    b.q(A(u0, z0, f1), A(u1, z0, f1), A(u1, z1, f1), A(u0, z1, f1), N, c, m); b.q(A(u1, z0, f1), A(u1, z0, f0), A(u1, z1, f0), A(u1, z1, f1), D, c, m); b.q(A(u0, z0, f0), A(u0, z0, f1), A(u0, z1, f1), A(u0, z1, f0), d, c, m);
    b.q(A(u0, z1, f1), A(u1, z1, f1), A(u1, z1, f0), A(u0, z1, f0), [0, 0, 1], c, m); b.q(A(u0, z0, f0), A(u1, z0, f0), A(u1, z0, f1), A(u0, z0, f1), [0, 0, -1], c, m); if (back) b.q(A(u1, z0, f0), A(u0, z0, f0), A(u0, z1, f0), A(u1, z1, f0), [-N[0], -N[1], 0], c, m);
  }
  /** Quad on the plane. */
  pane(b: Buf, u0: number, u1: number, z0: number, z1: number, f: number, c: RGB, m: number) { b.q(this.at(u0, z0, f), this.at(u1, z0, f), this.at(u1, z1, f), this.at(u0, z1, f), this.N, c, m); }
}
function column(b: Buf, x: number, y: number, z0: number, z1: number, r: number, r2: number, c: RGB, m: number, k = 10, capped = false) {
  const s = b.nv; for (let i = 0; i <= k; i++) { const a = i / k * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); b.v(x + u * r, y + v * r, z0, [u, v, 0], c, m); b.v(x + u * r2, y + v * r2, z1, [u, v, 0], c, m); }
  for (let i = 0; i < k; i++) { const a = s + i * 2; b.t(a, a + 2, a + 3); b.t(a, a + 3, a + 1); }
  if (capped) { const t = b.v(x, y, z1, [0, 0, 1], c, m); for (let i = 0; i <= k; i++) { const a = i / k * Math.PI * 2; b.v(x + Math.cos(a) * r2, y + Math.sin(a) * r2, z1, [0, 0, 1], c, m); } for (let i = 0; i < k; i++) b.t(t, t + 1 + i, t + 2 + i); }
}
const box3 = (b: Buf, x: number, y: number, z0: number, z1: number, w: number, d: number, c: RGB, m: number, dir: V2 = [1, 0]) => new Frame([x - dir[0] * w / 2, y - dir[1] * w / 2], dir, [dir[1], -dir[0]]).box(b, 0, w, z0, z1, -d / 2, d / 2, c, m, true);
const area = (r: number[][]) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (r: number[][], x: number, y: number) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const fits = (R: number[][][], u0: number, u1: number, z0: number, z1: number, m: number) => {
  for (const u of [u0 - m, (u0 + u1) / 2, u1 + m]) for (const z of [z0 - m, (z0 + z1) / 2, z1 + m]) if (!inside(R[0], u, z)) return false;
  for (let k = 0; k < R.length; k++) { for (const p of R[k]) if (p[0] > u0 - m && p[0] < u1 + m && p[1] > z0 - m && p[1] < z1 + m) return false; if (k && inside(R[k], (u0 + u1) / 2, (z0 + z1) / 2)) return false; } return true;
};

interface Hole { u0: number; u1: number; z0: number; z1: number; k: string; glass?: number; seed: number }
export interface SignSpec { t: string; p: number[]; d: V2; n: V2; w: number; h: number; bg: RGB; fg: RGB; font: number; id: number }

export function buildTile(tile: any) {
  const S = new Buf(), D = new Buf(), G = new Glass(), signs: SignSpec[] = [], info: any[] = [];
  tile.buildings.forEach((B: any, ix: number) => { S.cur = D.cur = G.cur = ix; info.push(B.a); try { one(B, S, D, G, signs, ix); } catch (e) { console.warn('building', B.a.id, e); } });
  return { shell: S.done(), detail: D.done(), glass: G.done(), signs, info };
}

function one(B: any, S: Buf, D: Buf, G: Glass, signs: SignSpec[], ix: number) {
  const a = { ...B.a }, L: any = (LAND as any)[a.id] ?? {}; Object.assign(a, L.set ?? {}); const R = rng(a.seed), pick = <T,>(l: T[]) => l[Math.floor(R() * l.length)];
  const wood = ['clapboard', 'shingle', 'stucco'].includes(a.wall), shop = a.style === 'shop' || (a.style === 'commercial' && B.signs.length > 0), shed = a.style === 'shed', resid = ['house', 'victorian', 'decker'].includes(a.style), old = (a.yr ?? 1905) < 1945;
  // Paint and materials.
  const vinyl = /Vinyl|Alum/.test(a.wallRec ?? ''), r0 = R(); let wc: RGB = wood ? (r0 < (vinyl ? .8 : .4) ? pick(PALE) : pick(DEEP)) : a.wall === 'brick' ? pick(BRICK) : a.wall === 'stone' ? hex('#8b8780') : a.wall === 'metal' ? hex('#a9adae') : pick([hex('#b8b0a2'), hex('#a8a49b'), hex('#c2b8a6')]);
  if (wood && a.wall === 'shingle' && R() < .35) wc = pick(['#8b7560', '#7d6f60', '#6f665b', '#94826a'].map(hex)); wc = mixc(wc, [wc[0] * (.92 + R() * .16), wc[1] * (.92 + R() * .16), wc[2] * (.92 + R() * .16)], .5); if (L.colour) wc = hex(L.colour);
  let tc: RGB = pick(TRIM); const pale = wc[0] + wc[1] + wc[2] > 600; if (wood && pale && R() < .16) tc = pick(['#4d5a4c', '#5b3a34', '#47525c', '#6b6156'].map(hex)); if (L.trim) tc = hex(L.trim);
  const wm = (M as any)[a.wall] ?? (a.wall === 'glass' ? M.metal : M.clapboard), stone: RGB = L.stone ? hex(L.stone) : pick(['#b9b1a1', '#a9a498', '#c3bba9'].map(hex)), fc: RGB = pick(['#8b857b', '#7c776f', '#96796a', '#8f8b84'].map(hex)), dc: RGB = L.door ? hex(L.door) : pick(DOOR), sash: RGB = wood ? (R() < .85 ? tc : [40, 42, 44]) : old && !shop ? pick([tc, [58, 52, 46], [38, 44, 42]] as RGB[]) : [62, 64, 66];
  let rc: RGB = a.roofRgb ? a.roofRgb.map((v: number) => Math.min(235, v * .84 + 4)) as RGB : [92, 92, 94]; const rl = (rc[0] + rc[1] + rc[2]) / 3; rc = mixc([rl, rl, rl], rc, .8);
  const rm = (M as any)[a.roof] ?? M.asphalt;
  // Walls as frames with u to the right.
  const W = B.walls.map((w: any) => { let d = w.d as V2, r = w.r as number[][][], t = w.t || null; if (d[1] * w.n[0] - d[0] * w.n[1] < 0) { d = [-d[0], -d[1]]; r = r.map(q => q.map(p => [-p[0], p[1]])); t = t && t.map((p: number[]) => [-p[0], p[1]]); } r = r.map((q, i) => (area(q) > 0) === (i === 0) ? q : q.slice().reverse()); if (t && area(t) < 0) t = t.slice().reverse();
    const us = r[0].map(p => p[0]), zs = r[0].map(p => p[1]); return { f: new Frame(w.o, d, w.n), q: w.q ? new Frame(w.q, d, w.n) : null, r, t, u0: Math.min(...us), u1: Math.max(...us), z0: Math.min(...zs), z1: Math.max(...zs), k: w.f, g: w.g, lg: w.lg, b: w.b }; }); if (L.front) for (const w of W) { const d = w.f.n[0] * L.front[0] + w.f.n[1] * L.front[1]; w.k = (w.k & ~96) | (d > .8 ? 32 : d < -.8 ? 64 : 0); }
  type Wl = (typeof W)[number]; const has = (w: Wl, bit: number) => (w.k & bit) !== 0, len = (w: Wl) => w.u1 - w.u0;
  const fr = W.filter((w: Wl) => has(w, 32) && has(w, 2) && len(w) > .8), gf = fr.length ? fr.map((w: Wl) => w.g).sort((p: number, q: number) => p - q)[fr.length >> 1] : a.g + .15;
  // Floors: first floor height, then an even storey height that fits under the eaves.
  const topOf = (w: Wl) => { const r = w.r[0]; let m = 1e9; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (q[0] < p[0] - .15) m = Math.min(m, p[1], q[1]); } return m; };
  const ev = W.filter((w: Wl) => has(w, 1) && has(w, 2) && len(w) > 1.5).map((w: Wl) => [topOf(w), len(w)]).filter((e: number[]) => e[0] < 1e8 && e[0] > gf + 2).sort((p: number[], q: number[]) => p[0] - q[0]); let half = ev.reduce((s: number, e: number[]) => s + e[1], 0) * (a.flat > .6 ? .7 : .5), eave = a.top; for (const e of ev) { half -= e[1]; if (half <= 0) { eave = e[0]; break; } }
  if (L.eave) eave = gf + L.eave; const raise = L.raise ?? (shed ? .05 : shop ? .12 : a.style === 'commercial' ? .15 : resid ? .7 + R() * .4 : a.style === 'church' ? .7 : old ? 1 : .3), f1 = Math.min(gf + raise, eave - 2.1), ground = shop ? Math.min(3.75, eave - gf - .35) : 0; const ideal = a.style === 'institution' || a.style === 'church' ? 4.1 : a.style === 'apartment' || a.style === 'commercial' ? 3.3 : 2.95; const span = eave - f1 - (shop ? ground : 0) - (a.flat > .6 && !shed ? .35 : .05);
  let nf = L.floors ?? (shop ? Math.max(0, Math.round(span / 3.15)) : Math.max(1, Math.round(span / ideal))); if (!shop && !L.floors && Math.abs(a.levels - nf) === 1) { const h = span / a.levels; if (h > 2.55 && h < 3.75) nf = a.levels; } const sh = nf ? span / nf : 3.1, floorZ = (k: number) => shop ? (k === 0 ? f1 : f1 + ground + (k - 1) * sh) : f1 + k * sh, rows = shop ? nf + 1 : nf;
  S.base = D.base = shed || shop ? -999 : f1 - .12; const church = a.style === 'church', big = a.style === 'institution' || church;
  const ww = L.winW ?? (wood ? .78 + R() * .14 : big ? 1.1 : .95), wh = L.winH ?? Math.min(sh - 1.05, wood ? 1.42 + R() * .24 : big ? 2.3 : 1.65), sill = L.sill ?? Math.max(.55, Math.min(.82, sh - wh - .5)), gap = L.gap ?? (a.style === 'decker' ? 2.25 : resid ? 2.35 + R() * .5 : big ? 2.9 : 2.35), muntin = L.muntin ?? (big && old ? 2 : resid ? ((a.yr ?? 1900) < 1870 ? 2 : R() < .3 ? 1 : 0) : R() < .3 ? 1 : 0), shut = L.shutters ? hex(L.shutters) : resid && (a.type ?? '').startsWith('CL') && R() < .22 ? pick(['#24342c', '#23262b', '#4a2322', '#2b3b4a'].map(hex)) : null, arch = L.arch ?? (!wood && old && (a.yr ?? 1900) < 1905);
  const wd = (w: Wl) => ({ w, holes: [] as Hole[] }), WW = W.map(wd); type Wd = (typeof WW)[number];
  // Where the front door goes: behind the front porch if there is one, else in the widest street wall.
  const doorWall = !shop && !shed ? (WW.filter((q: Wd) => has(q.w, 16) && has(q.w, 32) && len(q.w) > 1.5).sort((p: Wd, q: Wd) => len(q.w) - len(p.w))[0] ?? WW.filter((q: Wd) => has(q.w, 32) && has(q.w, 2) && !has(q.w, 4) && len(q.w) > 1.8).sort((p: Wd, q: Wd) => len(q.w) - len(p.w))[0] ?? WW.filter((q: Wd) => has(q.w, 2) && has(q.w, 128) && len(q.w) > 1.8)[0]) : undefined; const doorSide = big || a.type?.startsWith?.('CL') ? .5 : R() < .5 ? 0 : 1; let doorAt: { f: Frame; u: number; w: number } | null = null;
  for (const X of WW) {
    const w = X.w, l = len(w), add = (h: Hole, m = .1, gp = .12) => { if (!fits(w.r, h.u0, h.u1, h.z0, h.z1, m)) return false; for (const q of X.holes) if (h.u0 < q.u1 + gp && h.u1 > q.u0 - gp && h.z0 < q.z1 + gp && h.z1 > q.z0 - gp) return false; X.holes.push(h); return true; };
    if (has(w, 8) || l < .62) continue; const seed = () => Math.floor(R() * 1e6) / 1e6;
    if (shed) { if (has(w, 32) && l > 2.6) add({ u0: w.u0 + l / 2 - Math.min(1.2, l / 2 - .3), u1: w.u0 + l / 2 + Math.min(1.2, l / 2 - .3), z0: w.g + .02, z1: w.g + 2.1, k: 'garage', seed: 0 }, .0); continue; }
    if (!has(w, 1) && !has(w, 16)) { const h = w.z1 - w.z0; if (h > 1.15 && l > 1) { const wh2 = Math.min(wh, h - .55), n = Math.max(1, Math.floor(l / 2.1)); for (let i = 0; i < n; i++) { const c = w.u0 + l * (i + .5) / n; add({ u0: c - Math.min(ww, l - .35) / 2, u1: c + Math.min(ww, l - .35) / 2, z0: w.z1 - wh2 - .26, z1: w.z1 - .26, k: 'win', glass: muntin, seed: seed() }, .06) || add({ u0: c - Math.min(ww, l - .35) / 2, u1: c + Math.min(ww, l - .35) / 2, z0: w.z0 + .35, z1: w.z0 + .35 + wh2 * .8, k: 'win', glass: muntin, seed: seed() }, .06); } } continue; }
    const front = has(w, 32), street = has(w, 128), bay = has(w, 4), n = bay ? Math.max(1, Math.floor(l / 1.35)) : Math.max(1, Math.floor((l - .35) / gap)), col = (i: number) => w.u0 + l * (i + .5) / n, W1 = Math.min(ww, l - .3);
    const di = X === doorWall ? Math.min(n - 1, Math.floor(doorSide * n)) : -1; if (shop && has(w, 2) && (street || front) && l > 2.2) shopfront(X.w, X.holes, add);
    for (let k = -1; k <= rows; k++) {
      if (shop && k <= 0 && (street || front)) continue; const fz = k < 0 ? f1 - 2.5 : floorZ(k), attic = k === rows;
      if (k < 0) { if (raise > .65 && has(w, 2) && !front) for (let i = 0; i < n; i += 2) add({ u0: col(i) - .38, u1: col(i) + .38, z0: Math.max(w.g + .08, f1 - .62), z1: f1 - .24, k: 'cellar', glass: 3, seed: seed() }, .05); if (w.lg < f1 - 2.5) for (let i = 0; i < n; i++) if (fz + sill > w.g + .5) add({ u0: col(i) - W1 / 2, u1: col(i) + W1 / 2, z0: fz + sill, z1: fz + sill + wh * .8, k: 'win', glass: muntin, seed: seed() }); continue; }
      if (attic) { if (a.flat > .75) continue; let zt = -1, ut = 0; for (const p of w.r[0]) if (p[1] > zt) { zt = p[1]; ut = p[0]; } const h = Math.min(wh * .86, zt - fz - 1.35); if (h > .55) { const two = zt - fz > 3.4 && l > 6; for (const s of two ? [-.75, .75] : [0]) add({ u0: ut + s - ww * .44, u1: ut + s + ww * .44, z0: fz + .55, z1: fz + .55 + h, k: 'win', glass: muntin, seed: seed() }, .16); } continue; }
      for (let i = 0; i < n; i++) {
        const c = col(i); if (i === di && k === 0) { const dw = big ? 1.7 : L.doorW ?? .96, dh = Math.min(big ? 2.9 : 2.35, sh - .35); if (add({ u0: c - dw / 2, u1: c + dw / 2, z0: f1, z1: f1 + dh, k: 'door', seed: seed() }, .0)) { doorAt = { f: w.f, u: c, w: dw }; if (a.style === 'decker' && n > 1) add({ u0: c + (i ? -1 : 1) * 1.25 - dw / 2, u1: c + (i ? -1 : 1) * 1.25 + dw / 2, z0: f1, z1: f1 + dh, k: 'door', seed: seed() }, .0); } continue; }
        if (has(w, 16) && i === di && k > 0 && k < rows) { add({ u0: c - .43, u1: c + .43, z0: fz + .02, z1: fz + 2.1, k: 'door', seed: seed() }, .0); continue; }
        if (!front && !bay && resid && R() < .17) continue; let h = wh * (k === rows - 1 && a.style === 'victorian' ? .94 : 1), z0 = fz + sill; if (church && k === 0) { h = Math.min(eave - z0 - .7, 5.5); } if (church && k > 0) { if (w.z1 - fz < 4 || a.top - fz < 5) continue; }
        if (z0 < w.b - .5 || z0 < w.lg + .5) continue; const pair = !bay && resid && front && l / n > 3 && k === 0;
        for (const s of pair ? [-ww * .56, ww * .56] : [0]) add({ u0: c + s - W1 / 2, u1: c + s + W1 / 2, z0, z1: z0 + h, k: 'win', glass: church ? 7 : muntin, seed: seed() });
      }
    }
    if (a.wall === 'glass' && !shop) for (const h of X.holes) h.glass = 4;
  }
  // Shopfronts: one per recorded shop, in the order they stand along the wall.
  function shopfront(w: Wl, holes: Hole[], add: (h: Hole, m?: number, g?: number) => boolean) {
    const f = w.f, mine = B.signs.filter((s: any) => !s.up && s.n[0] * f.n[0] + s.n[1] * f.n[1] > .7).map((s: any) => ({ s, u: (s.p[0] - f.o[0]) * f.d[0] + (s.p[1] - f.o[1]) * f.d[1] })).filter((q: any) => q.u > w.u0 - 3 && q.u < w.u1 + 3).sort((p: any, q: any) => p.u - q.u);
    const l = w.u1 - w.u0, cut = [w.u0 + .18]; const uniq = mine.filter((q: any, i: number) => !mine.slice(0, i).some((p: any) => p.s.name.slice(0, 8) === q.s.name.slice(0, 8))); const N = uniq.length || (has(w, 128) ? Math.max(1, Math.round(l / 7)) : 0); if (!N) return; const even = l / N;
    for (let i = 1; i < N; i++) { const e = w.u0 + even * i, m = uniq.length ? (uniq[i - 1].u + uniq[i].u) / 2 : e; cut.push(Math.max(cut[i - 1] + Math.min(2.6, even * .7), Math.min(m * .45 + e * .55, w.u1 - (N - i) * Math.min(2.6, even * .7)))); } cut.push(w.u1 - .18);
    const zg = w.g + .02, zt = Math.min(zg + 2.75, w.z1 - 1.0), band = Math.min(.62, w.z1 - zt - .28), hasBand = band > .28;
    for (let i = 0; i < N; i++) {
      const u0 = cut[i] + .16, u1 = cut[i + 1] - .16, W0 = u1 - u0; if (W0 < 1.3) continue; const col = pick(DOOR), dw = .95, dpos = W0 > 4.2 && R() < .55 ? u0 + W0 / 2 - dw / 2 : R() < .5 ? u0 + .05 : u1 - dw - .05, seed = R();
      const seg: [number, number][] = [[u0, dpos - .09], [dpos + dw + .09, u1]]; add({ u0: dpos, u1: dpos + dw, z0: zg + .03, z1: zt, k: 'shopdoor', seed }, 0);
      for (const [s0, s1] of seg) { if (s1 - s0 < .5) continue; const m = Math.max(1, Math.round((s1 - s0) / 1.9)); for (let j = 0; j < m; j++) add({ u0: s0 + (s1 - s0) * j / m + (j ? .035 : 0), u1: s0 + (s1 - s0) * (j + 1) / m - (j < m - 1 ? .035 : 0), z0: zg + .52, z1: zt, k: 'shop', glass: 5, seed }, 0, 0); }
      f.box(S, u0 - .1, u1 + .1, zg - .3, zg + .5, 0, .05, col, M.trim); for (const u of [u0 - .15, u1 + .03]) f.box(S, u, u + .12, zg - .3, zt + .1, 0, .09, mixc(col, tc, .12), M.trim);
      const q = uniq[i]?.s, bg = pick(SIGN), awn = R() < .38 && zt > zg + 2.3; if (hasBand) { f.box(S, u0 - .12, u1 + .12, zt + .12, zt + .12 + band, 0, .13, q ? bg : tc, M.trim); f.box(S, u0 - .16, u1 + .16, zt + .12 + band, zt + .2 + band, 0, .2, tc, M.trim); f.box(D, u0 - .14, u1 + .14, zt + .04, zt + .12, 0, .16, tc, M.trim); }
      if (q && hasBand) { const lum = bg[0] + bg[1] + bg[2]; const c = (u0 + u1) / 2, sw = Math.min(W0 - .1, 8.5), p = f.at(c, zt + .12 + band / 2, .137); signs.push({ t: q.name.length > 34 ? q.name.slice(0, 33) + '…' : q.name, p, d: f.d, n: f.n, w: sw, h: band * .94, bg, fg: lum > 500 ? pick(['#22302b', '#5a1f1c', '#1f2c3c'].map(hex)) : pick(['#f0ead8', '#e8c97a', '#f4f2ec', '#e9ddc0'].map(hex)), font: Math.floor(R() * 5), id: ix }); }
      if (awn) { const c = pick(AWN), z1 = zt + .1, z0 = zt - .52, e = 1.05, A = f.at(u0, z1, .14), B0 = f.at(u1, z1, .14), C = f.at(u1, z0, e), E0 = f.at(u0, z0, e), nn = [f.n[0] * .55, f.n[1] * .55, .83]; S.q(E0, C, B0, A, nn, c, M.awning); S.q(A, B0, C, E0, [-nn[0], -nn[1], -.83], mixc(c, [0, 0, 0], .35), M.awning); f.box(S, u0, u1, z0 - .2, z0, e - .012, e, c, M.awning, true); for (const u of [u0, u1]) { const s = u === u0 ? -1 : 1, k = S.nv, N2 = [f.d[0] * s, f.d[1] * s, 0]; for (const q2 of [f.at(u, z1, .14), f.at(u, z0, e), f.at(u, z0, .14)]) S.v(q2[0], q2[1], q2[2], N2, c, M.awning); if (s > 0) S.t(k, k + 2, k + 1); else S.t(k, k + 1, k + 2); } }
    }
  }
  // Walls with their openings, then trim.
  const inn = wood ? .06 : .13;
  for (const X of WW) {
    const w = X.w, f = w.f, beam = has(w, 8), rings = [...w.r, ...X.holes.map((h: Hole) => [[h.u0, h.z0], [h.u0, h.z1], [h.u1, h.z1], [h.u1, h.z0]])], flat: number[] = [], hi: number[] = []; for (const r of rings) { if (flat.length) hi.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]); }
    const s = S.nv, col = beam ? tc : wc, m = beam ? M.trim : wm; for (let i = 0; i < flat.length; i += 2) { const q = f.at(flat[i], flat[i + 1]); S.v(q[0], q[1], q[2], f.N, col, m); } const T = earcut(flat, hi); for (let i = 0; i < T.length; i += 3) S.t(s + T[i], s + T[i + 1], s + T[i + 2]);
    for (const h of X.holes) opening(f, h, has(w, 32) || has(w, 128), has(w, 4) || len(w) < 1.4);
    if (wood && !beam && !shed && has(w, 1)) { const r = w.r[0]; if (len(w) > 1.05) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (Math.abs(p[0] - q[0]) < .03 && Math.abs(p[1] - q[1]) > 1.6) { const z0 = Math.max(Math.min(p[1], q[1]), f1 - .12), z1 = Math.max(p[1], q[1]), up = q[1] > p[1]; if (z1 - z0 > 1) f.box(D, up ? p[0] - .12 : p[0] - .026, up ? p[0] + .026 : p[0] + .12, z0, z1, 0, .026, tc, M.trim); } } if (has(w, 2)) f.box(D, w.u0, w.u1, f1 - .2, f1 - .02, 0, .035, tc, M.trim); }
    if (L.quoins && has(w, 1) && len(w) > 2.5) for (const e of [w.u0, w.u1]) for (let z = f1 - .1, k = 0; z < Math.min(w.z1, eave) - .4; z += .46, k++) { const q = k % 2 ? .42 : .68; f.box(S, e === w.u0 ? e - .05 : e - q, e === w.u0 ? e + q : e + .05, z, z + .43, 0, .05, stone, M.granite); }
    if (!wood && old && !shed && has(w, 1) && (has(w, 128) || has(w, 32)) && a.wall === 'brick' && !shop && len(w) > 2) for (let k = 0; k <= Math.min(1, rows - 1); k++) { const z = floorZ(k) - .1; if (fits(w.r, w.u0 + .2, w.u1 - .2, z, z + .1, .05)) f.box(S, w.u0, w.u1, z, z + (k ? .16 : .22), 0, .045, stone, M.granite); }
  }
  function opening(f: Frame, h: Hole, street: boolean, narrow: boolean) {
    const { u0, u1, z0, z1 } = h, A = (u: number, z: number, o: number) => f.at(u, z, o), dn = [-f.D[0], -f.D[1], 0], c: RGB = wood || h.k.startsWith('shop') ? tc : mixc(wc, stone, .25), m = wood || h.k.startsWith('shop') ? M.trim : a.wall === 'brick' ? M.trim : wm, dep = h.k === 'shopdoor' ? .5 : h.k === 'door' && !wood ? .28 : h.k === 'shop' ? .1 : inn;
    S.q(A(u0, z0, 0), A(u0, z0, -dep), A(u0, z1, -dep), A(u0, z1, 0), f.D, c, m); S.q(A(u1, z0, -dep), A(u1, z0, 0), A(u1, z1, 0), A(u1, z1, -dep), dn, c, m); S.q(A(u0, z1, -dep), A(u1, z1, -dep), A(u1, z1, 0), A(u0, z1, 0), [0, 0, -1], c, m); S.q(A(u0, z0, 0), A(u1, z0, 0), A(u1, z0, -dep), A(u0, z0, -dep), [0, 0, 1], wood ? c : stone, wood ? M.trim : M.granite);
    if (h.k === 'garage') { f.pane(S, u0, u1, z0, z1, -dep, mixc(tc, wc, .2), M.trim); for (let i = 1; i < 4; i++) f.box(D, u0, u1, z0 + (z1 - z0) * i / 4 - .012, z0 + (z1 - z0) * i / 4 + .012, -dep, -dep + .015, mixc(tc, [90, 90, 90], .5), M.trim); f.box(D, u0 - .11, u1 + .11, z1, z1 + .13, 0, .03, tc, M.trim); return; }
    if (h.k === 'door' || h.k === 'shopdoor') {
      const sd = h.k === 'shopdoor', tz = sd ? Math.min(z0 + 2.15, z1 - .1) : z1 - z0 > 2.25 ? z0 + 2.08 : z1; if (tz < z1 - .08) { G.add(f, u0 + .03, u1 - .03, tz + .05, z1 - .02, -dep + .01, 3, h.seed, sd ? dc : tc); f.box(S, u0, u1, tz, tz + .06, -dep - .02, -dep + .04, sd ? dc : tc, M.trim); f.pane(S, u0, u1, tz, z1, -dep - .01, tc, M.trim); }
      if (sd) { f.pane(S, u0, u1, z0, tz, -dep - .01, dc, M.trim); G.add(f, u0 + .11, u1 - .11, z0 + .25, tz - .1, -dep + .006, 6, h.seed, dc); f.box(D, u1 - .16, u1 - .13, z0 + .85, z0 + 1.25, -dep, -dep + .05, [150, 140, 120], M.dark); f.pane(S, u0, u1, z0, z0 + .01, -dep, [120, 116, 110], M.concrete); return; }
      const two = u1 - u0 > 1.3; for (const [d0, d1] of two ? [[u0, (u0 + u1) / 2], [(u0 + u1) / 2, u1]] : [[u0, u1]]) { f.pane(S, d0, d1, z0, tz, -dep, dc, M.door); const wd2 = d1 - d0; for (const [a0, a1, b0, b1] of [[.14, .46, .1, .42], [.54, .86, .1, .42]]) f.box(D, d0 + wd2 * a0, d0 + wd2 * a1, z0 + (tz - z0) * b0, z0 + (tz - z0) * b1, -dep, -dep + .012, mixc(dc, [255, 255, 255], .06), M.door); if (h.seed > .25) G.add(f, d0 + wd2 * .16, d1 - wd2 * .16, z0 + (tz - z0) * .52, tz - .16, -dep + .012, 3, h.seed, dc); f.box(D, d1 - .1, d1 - .06, z0 + .95, z0 + 1.02, -dep, -dep + .06, [170, 145, 90], M.dark); }
      if (wood || L.doorCase) { f.box(S, u0 - .15, u0, z0, z1, 0, .045, tc, M.trim); f.box(S, u1, u1 + .15, z0, z1, 0, .045, tc, M.trim); f.box(S, u0 - .2, u1 + .2, z1, z1 + .2, 0, .06, tc, M.trim); f.box(S, u0 - .25, u1 + .25, z1 + .2, z1 + .26, 0, .13, tc, M.trim); } else { f.box(S, u0 - .15, u1 + .15, z1, z1 + .26, 0, .04, stone, M.granite); } return;
    }
    const kind = h.glass ?? 0; G.add(f, u0, u1, z0, z1, -dep + .004, kind, h.seed, h.k === 'shop' ? dc : church ? [52, 48, 44] : sash, h.k === 'shop' ? 1 : 0); if (h.k === 'shop') return; if (h.k === 'cellar') return;
    if (wood) {
      const cw = narrow ? .08 : .115; f.box(D, u0 - cw, u0, z0 - .02, z1, 0, .032, tc, M.trim); f.box(D, u1, u1 + cw, z0 - .02, z1, 0, .032, tc, M.trim); f.box(D, u0 - cw - .015, u1 + cw + .015, z1, z1 + .135, 0, .038, tc, M.trim); f.box(D, u0 - cw - .05, u1 + cw + .05, z1 + .135, z1 + .175, 0, .085, tc, M.trim); f.box(D, u0 - cw - .035, u1 + cw + .035, z0 - .07, z0 - .015, -.02, .075, tc, M.trim);
      if (shut && !narrow) for (const s of [u0 - cw - .4, u1 + cw + .04]) f.box(D, s, s + .36, z0 - .02, z1 + .03, 0, .045, shut, M.lattice);
    } else { f.box(S, u0 - .09, u1 + .09, z0 - .13, z0, -.02, .06, stone, M.granite); const ar = arch && !narrow; f.box(S, u0 - (ar ? .06 : .14), u1 + (ar ? .06 : .14), z1, z1 + (ar ? .27 : .22), -.01, ar ? .028 : .022, ar ? (L.quoins ? stone : mixc(wc, [30, 12, 8], .22)) : stone, ar && !L.quoins ? M.trim : M.granite); if (L.quoins) f.box(S, (u0 + u1) / 2 - .11, (u0 + u1) / 2 + .11, z1 - .03, z1 + .34, 0, .075, stone, M.granite); }
  }
  // Roof planes, then the edges: fascia and soffit, brackets, or a parapet with a stone cap.
  for (const rings of B.roofs as number[][][][] as any as number[][][][]) {
    const r = rings as any as number[][][]; const o = r[0]; let n = [0, 0, 0]; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); } let l = Math.hypot(...n); if (l < 1e-5) continue; n = n.map(v => v / l); if (n[2] < 0) n = n.map(v => -v);
    const flat: number[] = [], hi: number[] = []; for (const q of r) { if (flat.length) hi.push(flat.length / 2); for (const p of q) flat.push(p[0], p[1]); } const T = earcut(flat, hi), s = S.nv, steep = n[2] < .97, m = steep && (rm === M.rubber || rm === M.gravel) ? M.asphalt : !steep && (rm === M.asphalt || rm === M.slate) ? M.rubber : rm; for (const q of r) for (const p of q) S.v(p[0], p[1], p[2], n, L.roof ? hex(L.roof) : rc, m);
    for (let i = 0; i < T.length; i += 3) { const [i0, i1, i2] = [T[i], T[i + 1], T[i + 2]], ar = (flat[i1 * 2] - flat[i0 * 2]) * (flat[i2 * 2 + 1] - flat[i0 * 2 + 1]) - (flat[i2 * 2] - flat[i0 * 2]) * (flat[i1 * 2 + 1] - flat[i0 * 2 + 1]); if (ar > 0) S.t(s + i0, s + i1, s + i2); else S.t(s + i0, s + i2, s + i1); }
  }
  for (const w of W as Wl[]) {
    if (!has(w, 1)) continue; const src = w.t ?? w.r[0], f = w.q ?? w.f, off = a.inset;
    for (let i = 0; i < src.length; i++) {
      const p = src[i], q = src[(i + 1) % src.length]; if (q[0] > p[0] - .06) continue; const [r, l] = [p, q]; if (Math.max(l[1], r[1]) < gf + 1.7) continue; const slope = Math.abs(l[1] - r[1]) > .12, L0 = r[0] - l[0];
      if (off > 0) {
        const decker = !slope && a.flat > .6, h = decker ? .34 : .19, A = (e: number[], dz: number, o: number) => f.at(e[0], e[1] + dz, o), nd = [0, 0, -1];
        S.q(A(l, -h, .02), A(r, -h, .02), A(r, .025, .02), A(l, .025, .02), f.N, tc, M.trim); S.q(A(l, -h, -off - .02), A(r, -h, -off - .02), A(r, -h, .02), A(l, -h, .02), nd, mixc(tc, wc, .1), M.trim); S.q(A(l, .025, .02), A(r, .025, .02), A(r, .03, -.12), A(l, .03, -.12), [0, 0, 1], decker ? tc : rc, M.trim);
        if (wood && !shed) { S.q(A(l, -h - .2, -off + .025), A(r, -h - .2, -off + .025), A(r, -h, -off + .025), A(l, -h, -off + .025), f.N, tc, M.trim); if (decker && old && L0 > 2 && (has(w, 32) || has(w, 128) || has(w, 4))) { const k = Math.max(2, Math.round(L0 / .62)); for (let j = 0; j <= k; j++) { const u = l[0] + .32 + (L0 - .64) * j / k; f.box(D, u - .05, u + .05, l[1] - h - .22, l[1] - h, -off, -.08, tc, M.trim); } } }
        if (!slope && !decker && resid && L0 > 2.5 && has(w, 1)) f.box(D, l[0], r[0], l[1] - .1, l[1] + .03, .02, .13, mixc(tc, [150, 150, 150], .25), M.trim);
      } else if (!slope && a.flat > .5 && !shed && L0 > .4) {
        const z = Math.max(l[1], r[1]), ph = L.parapet ?? (shop || a.style === 'commercial' ? .5 : .38), pt = .26; f.box(S, l[0], r[0], z - .02, z + ph, -pt, 0, wc, wm, true); f.box(S, l[0] - .03, r[0] + .03, z + ph, z + ph + .08, -pt - .04, .05, stone, M.granite, true);
        if (old && (has(w, 128) || has(w, 32)) && L0 > 2.5) { f.box(S, l[0], r[0], z - .28, z - .12, 0, .1, L.trim ? tc : shop ? stone : tc, M.trim); f.box(S, l[0] - .02, r[0] + .02, z - .12, z + .02, 0, .22, L.trim ? tc : shop ? stone : tc, M.trim); const k = Math.round(L0 / .38); for (let j = 0; j < k; j++) { const u = l[0] + L0 * (j + .5) / k; f.box(D, u - .07, u + .07, z - .24, z - .12, .1, .19, L.trim ? tc : stone, M.trim); } }
      }
    }
  }
  if (!L.noPorch) for (const P of B.porches) porch(P);
  if (doorAt && !L.portico) { const { f, u, w } = doorAt as { f: Frame; u: number; w: number }; const onPorch = B.porches.some((P: any) => inside(P.ring, ...(f.at(u, 0, .6).slice(0, 2) as V2))); if (!onPorch) stoop(f, u, w); }
  function stairs(b: Buf, f: Frame, u0: number, u1: number, zt: number, zg: number, o0: number, c: RGB, m: number, rail: boolean) {
    const n = Math.max(1, Math.round((zt - zg) / .18)), r = (zt - zg) / n, t = .28; for (let i = 0; i < n - 1 + 1; i++) { const z = zt - r * (i + 1); if (i === n - 1) break; f.box(b, u0, u1, zg - .5, z, o0 + t * i, o0 + t * (i + 1), c, m); if (m !== M.granite) f.box(D, u0 - .02, u1 + .02, z, z + .035, o0 + t * i - .01, o0 + t * (i + 1) + .025, mixc(c, [150, 145, 138], .4), M.deck); }
    const run = t * (n - 1); if (rail && n > 2) for (const u of [u0 + .05, u1 - .05]) { const A = f.at(u, zt + .86, o0), B0 = f.at(u, zg + .92 + r, o0 + run), k = D.nv; const iron = m === M.granite, cc: RGB = iron ? [28, 29, 30] : tc, mm = iron ? M.dark : M.trim, w2 = iron ? .02 : .035; for (const [e, z] of [[-w2, 0], [w2, 0], [w2, w2 * 2], [-w2, w2 * 2]]) { const p = f.at(u + e, 0, 0), q = [p[0] - f.at(u, 0, 0)[0], p[1] - f.at(u, 0, 0)[1]]; D.v(A[0] + q[0], A[1] + q[1], A[2] + z, [0, 0, 1], cc, mm); D.v(B0[0] + q[0], B0[1] + q[1], B0[2] + z, [0, 0, 1], cc, mm); } for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; D.t(k + j * 2, k + e * 2, k + e * 2 + 1); D.t(k + j * 2, k + e * 2 + 1, k + j * 2 + 1); D.t(k + j * 2, k + e * 2 + 1, k + e * 2); D.t(k + j * 2, k + j * 2 + 1, k + e * 2 + 1); } const nb = Math.max(2, Math.round(run / (iron ? .14 : .13))); for (let j = 0; j <= nb; j++) { const s = j / nb, o = o0 + run * s, zz = zt + (zg + r - zt) * s, pst = j === 0 || j === nb; const e = pst ? (iron ? .018 : .05) : iron ? .008 : .017; f.box(D, u - e, u + e, zz - (pst ? .3 : 0), zz + (pst ? .98 : .88), o - e, o + e, cc, mm, true); } }
  }
  function stoop(f: Frame, u: number, w: number) { const zg = gf, h = f1 - zg; if (h < .12) return; const hw = w / 2 + (big ? .9 : .32), dp = big ? 1.8 : 1.05, wd3 = wood && R() < .5; f.box(S, u - hw, u + hw, zg - .5, f1 - .02, 0, dp, wd3 ? mixc(tc, [130, 125, 118], .5) : stone, wd3 ? M.deck : M.granite); stairs(S, f, u - hw, u + hw, f1 - .02, zg, dp, wd3 ? mixc(tc, [130, 125, 118], .5) : stone, wd3 ? M.deck : M.granite, true); if (resid && R() < .55 && sh > 2.7) { const z = f1 + 2.62; f.box(S, u - hw - .15, u + hw + .15, z, z + .16, 0, 1.15, tc, M.trim, true); f.box(S, u - hw - .2, u + hw + .2, z + .16, z + .2, 0, 1.2, rc, M.asphalt, true); for (const s of [-1, 1]) f.box(D, u + s * (hw + .02) - .04, u + s * (hw + .02) + .04, z - .75, z, 0, .09, tc, M.trim), f.box(D, u + s * (hw + .02) - .035, u + s * (hw + .02) + .035, z - .09, z, 0, .95, tc, M.trim); } }
  function porch(P: any) {
    let r = (P.ring as number[][]).map(p => p.slice(0, 2)), ou = P.outer as number[]; if (area(r) < 0) { r = r.slice().reverse(); ou = ou.slice().reverse(); ou.push(ou.shift()!); } const N = r.length; if (N < 3) return; const e = a.inset + .07;
    // Pull the open edges in under the roof.
    const ln = r.map((p, i) => { const q = r[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: V2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n: V2 = [d[1], -d[0]], k = ou[i] ? e : -.0; return { d, n, c: (p[0] - n[0] * k) * n[0] + (p[1] - n[1] * k) * n[1] }; });
    const ins = r.map((p, i) => { const A = ln[(i + N - 1) % N], B0 = ln[i], det = A.n[0] * B0.n[1] - A.n[1] * B0.n[0]; if (Math.abs(det) < .15) return [p[0] - B0.n[0] * (ou[i] ? e : 0), p[1] - B0.n[1] * (ou[i] ? e : 0)]; return [(A.c * B0.n[1] - B0.c * A.n[1]) / det, (A.n[0] * B0.c - B0.n[0] * A.c) / det]; });
    let lv = 1; while (lv < Math.min(P.levels, rows) && floorZ(lv) + 1.95 < P.top) lv++; const z1 = P.top - .38, fancy = old && P.side === 'front', round = fancy && R() < .55, pc = tc, slab: RGB = mixc(hex('#7f8481'), wc, .15), stairN: V2 = P.n; const flat = ins.flat(), T = earcut(flat);
    let stE = -1, best = .6; ins.forEach((p, i) => { if (!ou[i]) return; const q = ins[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]), s = (ln[i].n[0] * stairN[0] + ln[i].n[1] * stairN[1]) * Math.min(1, l / 1.4); if (s > best) { best = s; stE = i; } });
    for (let k = 0; k < lv; k++) {
      const z = k === 0 ? f1 - .04 : floorZ(k) - .02, zt = k === lv - 1 ? Math.max(z + 2.1, z1) : floorZ(k + 1) - .28;
      for (const [zz, n, m, c] of [[z, 1, M.deck, slab], [zt + (k === lv - 1 ? .04 : .03), -1, M.ceiling, [176, 196, 198] as RGB]] as [number, number, number, RGB][]) { const s = S.nv; for (const p of ins) S.v(p[0], p[1], zz, [0, 0, n], c, m); for (let i = 0; i < T.length; i += 3) if (n > 0) S.t(s + T[i], s + T[i + 1], s + T[i + 2]); else S.t(s + T[i], s + T[i + 2], s + T[i + 1]); if (n > 0 && area(ins) < 0) return; }
      ins.forEach((p, i) => {
        if (!ou[i]) return; const q = ins[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < .25) return; const d: V2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], f = new Frame(p as V2, d, [d[1], -d[0]]); f.box(S, -.02, l + .02, z - .24, z + .005, -.04, .05, pc, M.trim, true); if (k < lv - 1) f.box(S, 0, l, zt - .02, zt + .06, -.12, .03, pc, M.trim, true);
        if (k === 0 && z - P.z > .35) { f.pane(S, 0, l, P.z - .6, z - .24, -.05, mixc(pc, wc, .3), M.lattice); }
        const np = Math.max(1, Math.round(l / 2.5)), isSt = k === 0 && i === stE; let g0 = -1, g1 = -1; if (isSt) { const gw = Math.min(1.5, l - .3); let c = l / 2; if (doorAt) { const D0 = doorAt as any, q2 = D0.f.at(D0.u, 0, 0); c = (q2[0] - p[0]) * d[0] + (q2[1] - p[1]) * d[1]; } c = Math.max(gw / 2 + .12, Math.min(l - gw / 2 - .12, c)); g0 = c - gw / 2; g1 = c + gw / 2; stairs(S, f, g0 + .04, g1 - .04, z, P.z, .05, mixc(slab, [140, 138, 132], .4), M.deck, true); }
        const posts: number[] = []; for (let j = 0; j <= np; j++) posts.push(l * j / np); if (isSt) for (const g of [g0, g1]) if (!posts.some(v => Math.abs(v - g) < .5)) posts.push(g); posts.sort((x, y) => x - y);
        posts.forEach((u, j) => { if (j === posts.length - 1 && ou[(i + 1) % N]) return; const c = f.at(u, 0, -.04); if (isSt && u > g0 + .1 && u < g1 - .1) return; if (round) { column(S, c[0], c[1], z + .14, zt - .12, .105, .085, pc, M.trim, 12); box3(S, c[0], c[1], z, z + .14, .28, .28, pc, M.trim, d); box3(S, c[0], c[1], zt - .12, zt + .03, .27, .27, pc, M.trim, d); } else { box3(S, c[0], c[1], z, zt + .03, .135, .135, pc, M.trim, d); if (fancy) { box3(D, c[0], c[1], z, z + .95, .17, .17, pc, M.trim, d); box3(D, c[0], c[1], zt - .16, zt, .2, .2, pc, M.trim, d); } } });
        for (let j = 0; j + 1 < posts.length; j++) { const u0 = posts[j] + .07, u1 = posts[j + 1] - .07, mid = (u0 + u1) / 2; if (u1 - u0 < .2 || (isSt && mid > g0 && mid < g1)) continue; const o = -.04, H = k ? 1.02 : .86; f.box(S, u0, u1, z + H - .055, z + H, o - .04, o + .04, pc, M.trim, true); f.box(S, u0, u1, z + .1, z + .15, o - .025, o + .025, pc, M.trim, true); const nb = Math.round((u1 - u0) / .125); for (let b = 0; b < nb; b++) { const u = u0 + (u1 - u0) * (b + .5) / nb; f.box(D, u - .017, u + .017, z + .15, z + H - .055, o - .017, o + .017, pc, M.trim, true); } }
      });
    }
  }
  if (L.portico && doorAt) { const { f, u } = doorAt as any, q = L.portico, hw = q.w / 2, zc = f1 + q.h, dp = q.d; f.box(S, u - hw - .3, u + hw + .3, gf - .5, f1 - .02, 0, dp + .3, stone, M.granite); stairs(S, f, u - hw * .6, u + hw * .6, f1 - .02, gf, dp + .3, stone, M.granite, false); f.box(S, u - hw, u + hw, zc, zc + .75, 0, dp, tc, M.trim, true); f.box(S, u - hw - .18, u + hw + .18, zc + .75, zc + .95, 0, dp + .18, tc, M.trim, true); const n = q.n; for (let i = 0; i < n; i++) { const s = u - hw + .35 + (q.w - .7) * i / (n - 1), c = f.at(s, 0, dp - .38); column(S, c[0], c[1], f1 + .2, zc - .22, .3 * (q.r ?? 1), .25 * (q.r ?? 1), tc, M.trim, 18); box3(S, c[0], c[1], f1 - .02, f1 + .2, .74, .74, tc, M.trim, f.d); box3(S, c[0], c[1], zc - .22, zc, .7, .7, tc, M.trim, f.d); }
    if (!q.balustrade) { const A = f.at(u - hw - .18, zc + .95, dp + .18), B1 = f.at(u + hw + .18, zc + .95, dp + .18), T = f.at(u, zc + 1.75, dp + .18), T0 = f.at(u, zc + 1.75, 0), A0 = f.at(u - hw - .18, zc + .95, 0), B2 = f.at(u + hw + .18, zc + .95, 0), k = S.nv; S.v(A[0], A[1], A[2], f.N, tc, M.trim); S.v(B1[0], B1[1], B1[2], f.N, tc, M.trim); S.v(T[0], T[1], T[2], f.N, tc, M.trim); S.t(k, k + 1, k + 2); S.q(B1, B2, T0, T, [f.d[0] * .4, f.d[1] * .4, .9], rc, M.slate); S.q(A0, A, T, T0, [-f.d[0] * .4, -f.d[1] * .4, .9], rc, M.slate); } if (q.balustrade) { const rail = (F: Frame, l: number) => { F.box(S, 0, l, zc + 1.75, zc + 1.87, -.24, 0, tc, M.trim, true); F.box(S, 0, l, zc + .95, zc + 1.05, -.24, 0, tc, M.trim, true); const k = Math.round(l / .24); for (let j = 0; j <= k; j++) { const p = F.at(l * j / k, 0, -.12); if (j % 9 === 0) box3(S, p[0], p[1], zc + .95, zc + 1.95, .3, .3, tc, M.trim, F.d); else column(D, p[0], p[1], zc + 1.05, zc + 1.75, .06, .045, tc, M.trim, 7); } }; rail(new Frame(f.at(u - hw, 0, dp).slice(0, 2) as V2, f.d, f.n), q.w); rail(new Frame(f.at(u + hw, 0, dp).slice(0, 2) as V2, [-f.n[0], -f.n[1]], f.d), dp); rail(new Frame(f.at(u - hw, 0, 0).slice(0, 2) as V2, f.n, [-f.d[0], -f.d[1]]), dp); } }
  const AX = (a.axis ?? [1, 0]) as V2;
  for (const [k, x, y, z0, z1, w, d] of B.ex as [string, number, number, number, number, number, number][]) {
    if (k === 'chimney') { const c: RGB = a.wall === 'stone' ? stone : pick(BRICK); box3(S, x, y, z0 - .6, z1, w, d, c, M.brick, AX); box3(S, x, y, z1 - .22, z1 - .1, w + .1, d + .1, c, M.brick, AX); box3(S, x, y, z1, z1 + .07, w + .06, d + .06, stone, M.concrete, AX); const n = Math.max(1, Math.round(Math.max(w, d) / .5)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * .42; column(D, x + (w >= d ? AX[0] : -AX[1]) * o, y + (w >= d ? AX[1] : AX[0]) * o, z1 + .05, z1 + .36, .11, .1, hex('#8a5a44'), M.trim, 10, true); } }
    else if (Math.min(w, d) > .35) { const c: RGB = pick([[150, 153, 154], [172, 173, 170], [128, 131, 132]] as RGB[]); if (Math.max(w, d) > 3.2 && z1 - z0 > 1.7) { box3(S, x, y, z0 - .2, z1, w, d, mixc(wc, c, .5), wm === M.brick ? M.brick : M.metal, AX); box3(S, x, y, z1, z1 + .06, w + .1, d + .1, c, M.metal, AX); } else { box3(S, x, y, z0 + .1, z1, w * .92, d * .92, c, M.metal, AX); box3(D, x, y, z0 - .1, z0 + .1, w * .8, d * .8, [90, 90, 90], M.dark, AX); if (w > 1) column(D, x, y, z1, z1 + .1, Math.min(w, d) * .32, Math.min(w, d) * .32, [70, 72, 74], M.dark, 14, true); } }
  }
}
