// Parts that only the landmarks have, modelled from measured lidar positions and openly licensed photographs (listed in DECISIONS.md).
// Also the arched openings that churches share.
import { Buf, Frame, Glass, M, column, box3 } from './buildgen';

type V2 = [number, number]; type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mul = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

export interface Arch { u0: number; u1: number; z0: number; z1: number; top: string; rise: number; dep: number; splay?: number; fill: number; tint: RGB; band: number; blocks?: boolean; seed: number }
/** Outline of an arched opening, up the left side, over the top and down the right. */
export function archRing(u0: number, u1: number, z0: number, z1: number, top: string, rise: number): V2[] {
  const w = u1 - u0, m = (u0 + u1) / 2, zs = z1 - rise, N = 9, out: V2[] = [[u0, z0]]; const arc = (q: number): V2 => top === 'point' ? (() => { const a = q * Math.PI / 3; return [u1 - w * Math.cos(a), zs + rise * Math.sin(a) / .866] as V2; })() : [m - w / 2 * Math.cos(q * Math.PI / 2), zs + rise * Math.sin(q * Math.PI / 2)];
  for (let i = 0; i <= N; i++) out.push(arc(i / N)); for (let i = N - 1; i >= 0; i--) { const p = arc(i / N); out.push([2 * m - p[0], p[1]]); } out.push([u1, z0]); return out;
}
/** The same line moved outward by s. */
const grow = (r: V2[], s: number): V2[] => r.map((p, i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: V2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; const k = i === 0 || i === r.length - 1 ? 1 : 1 / Math.max(.6, (() => { const c = r[i - 1], L = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; return Math.abs(-(p[1] - c[1]) / L * n[0] + (p[0] - c[0]) / L * n[1]); })()); return [p[0] + n[0] * s * k, p[1] + n[1] * s * k]; });

export function archOpening(S: Buf, G: Glass, f: Frame, h: Arch, stone: RGB, sill = true) {
  const r = archRing(h.u0, h.u1, h.z0, h.z1, h.top, h.rise), inn = h.splay ? grow(r, -h.splay) : r, A = (p: V2, o: number) => f.at(p[0], p[1], o); if (h.splay) { inn[0][1] = h.z0; inn[inn.length - 1][1] = h.z0; }
  for (let i = 0; i + 1 < r.length; i++) { const p = r[i], q = r[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nu = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; S.q(A(p, 0), A(inn[i], -h.dep), A(inn[i + 1], -h.dep), A(q, 0), [f.d[0] * nu, f.d[1] * nu, nz], mul(stone, .92), M.granite); }
  S.q(A([h.u0, h.z0], 0), A([h.u1, h.z0], 0), A(inn[inn.length - 1], -h.dep), A(inn[0], -h.dep), [0, 0, 1], stone, M.granite);
  const s = h.splay ?? 0; G.add(f, h.u0 + s, h.u1 - s, h.z0, h.z1 - s * .6, -h.dep + .004, h.fill, h.seed, h.tint, h.rise / (h.z1 - h.z0));
  // Pale stone around the opening: long and short blocks up the sides, wedge stones over the arch.
  if (h.band > 0) { const o = .035, ou = grow(r, h.band); for (let i = 1; i + 2 < r.length; i++) { const c = mul(stone, .94 + .1 * ((i * 7) % 5) / 5); S.q(A(r[i], o), A(r[i + 1], o), A(ou[i + 1], o), A(ou[i], o), f.N, c, M.granite); const p = ou[i], q = ou[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; S.q(A(p, o), A(q, o), A(q, 0), A(p, 0), [-f.d[0] * (q[1] - p[1]) / l, -f.d[1] * (q[1] - p[1]) / l, (q[0] - p[0]) / l], c, M.granite); S.q(A(r[i + 1], o), A(r[i], o), A(r[i], 0), A(r[i + 1], 0), [0, 0, -1], c, M.granite); }
    const zs = h.z1 - h.rise, n = Math.max(1, Math.round((zs - h.z0) / .42)); for (let k = 0; k < n; k++) for (const sd of [0, 1]) { const w = h.blocks === false ? h.band : (k + sd) % 2 ? h.band * .8 : h.band * 1.35, a = h.z0 + (zs - h.z0) * k / n, b = h.z0 + (zs - h.z0) * (k + 1) / n - .012; f.box(S, sd ? h.u1 : h.u0 - w, sd ? h.u1 + w : h.u0, a, b, 0, o, mul(stone, .94 + .1 * ((k * 5 + sd * 3) % 7) / 7), M.granite); } }
  if (sill) f.box(S, h.u0 - h.band * .9, h.u1 + h.band * .9, h.z0 - .2, h.z0, -.02, .09, stone, M.granite);
}

const FILL: Record<string, number> = { glass: 7, red: 8, louvre: 9, plank: 10, door: 11, sash: 12 };
/** One planned opening from landmarks.json, as a wall hole. Heights are above the ground beside the building. */
export function planned(o: any, u: number, g: number, seed: number): any {
  const z0 = g + o.z, z1 = z0 + o.h, w = o.w / 2, base = { u0: u - w, u1: u + w, z0, z1, seed }; if (!o.top) return { ...base, k: o.k ?? 'win', glass: o.glass ?? 2 };
  const rise = (o.rise ?? (o.top === 'point' ? .866 : o.top === 'round' ? .5 : .16)) * o.w; return { ...base, k: 'arch', poly: archRing(u - w, u + w, z0, z1, o.top, rise), arch: { u0: u - w, u1: u + w, z0, z1, top: o.top, rise, dep: o.dep ?? .28, splay: o.splay, fill: FILL[o.fill ?? 'glass'], tint: hex(o.tint ?? '#2c2f30'), band: o.band ?? .28, blocks: o.blocks, seed } as Arch };
}

/** First Church's tower above its walls: string course, stepped battlements, low pyramid roof, and clocks. */
export function tower(S: Buf, D: Buf, T: any, g: number, wall: RGB, wm: number, stone: RGB) {
  const n = T.n as V2, d: V2 = [-n[1], n[0]], c = T.c as V2, hw = T.w / 2, hd = T.d / 2, sides: [V2, V2, number, number][] = [[n, d, hd, hw], [d, [-n[0], -n[1]], hw, hd], [[-n[0], -n[1]], [-d[0], -d[1]], hd, hw], [[-d[0], -d[1]], n, hw, hd]], zs = g + T.string, zl = g + T.low, zh = g + T.high, zm = (zl + zh) / 2, metal = hex(T.metal), cap = (f: Frame, a: number, b: number, z: number) => f.box(D, a, b, z, z + .09, -.6, .09, metal, M.metal, true);
  for (const [nn, dd, off, half] of sides) {
    const f = new Frame([c[0] + nn[0] * off - dd[0] * half, c[1] + nn[1] * off - dd[1] * half], dd, nn), L = half * 2;
    f.box(S, -.2, L + .2, zs, zs + .16, -.3, .2, stone, M.granite, true); f.box(S, -.1, L + .1, zs - .14, zs, -.3, .1, stone, M.granite, true);
    const s1 = L * .15, s2 = L * .27; f.box(S, 0, L, zs + .16, zl, -.5, 0, wall, wm, true); for (const [a, b, z] of [[0, s1, zh], [s1, s2, zm], [L - s2, L - s1, zm], [L - s1, L, zh]]) { f.box(S, a, b, zl, z, -.5, 0, wall, wm, true); cap(f, a - .06, b + .06, z); } cap(f, s2, L - s2, zl);
    // Low pyramid roof with a small gabled vent on each side.
    const A = f.at(.5, zl - .25, -.5), B = f.at(L - .5, zl - .25, -.5), P = [c[0], c[1], g + T.peak], v = S.nv, h = T.peak - T.low + .25, run = off - .5, ln = Math.hypot(h, run), N = [nn[0] * h / ln, nn[1] * h / ln, run / ln]; S.v(A[0], A[1], A[2], N, metal, M.metal); S.v(B[0], B[1], B[2], N, metal, M.metal); S.v(P[0], P[1], P[2], N, metal, M.metal); S.t(v, v + 1, v + 2);
    const zv = zl + .1, q = (u: number, z: number, o: number) => f.at(L / 2 + u, z, o), k = D.nv; for (const p of [q(-.5, zv, -.75), q(.5, zv, -.75), q(0, zv + .8, -.75)]) D.v(p[0], p[1], p[2], nn.concat(0) as any, mul(metal, .7), M.lattice); D.t(k, k + 1, k + 2); for (const s of [-1, 1]) { const e = [q(s * .58, zv, -.68), q(0, zv + .92, -.68), q(0, zv + .92, -2.4), q(s * .58, zv, -2.4)], m = [dd[0] * s * .8, dd[1] * s * .8, .6]; if (s > 0) D.q(e[0], e[3], e[2], e[1], m, metal, M.metal); else D.q(e[0], e[1], e[2], e[3], m, metal, M.metal); }
    if (T.clock && nn !== sides[2][0]) { // a dark dial in a pale scalloped ring; the hands follow the clock of the simulation
      const zc = g + T.clock, u = L / 2, r = T.dial / 2, K = 32; for (let i = 0; i < K; i++) { const w = (j: number) => { const a = j / K * Math.PI * 2, e = 1.36 + .07 * Math.abs(Math.cos(a * 4)); return [Math.cos(a), Math.sin(a), e]; }, [ca, sa, ea] = w(i), [cb, sb, eb] = w(i + 1), p = (x: number, y: number, k2: number, o: number) => f.at(u + x * r * k2, zc + y * r * k2, o); S.q(p(ca, sa, ea, .1), p(cb, sb, eb, .1), p(cb, sb, 1, .1), p(ca, sa, 1, .1), nn.concat(0) as any, stone, M.granite); S.q(p(ca, sa, ea, 0), p(cb, sb, eb, 0), p(cb, sb, eb, .1), p(ca, sa, ea, .1), [dd[0] * ca, dd[1] * ca, sa], stone, M.granite); S.q(p(cb, sb, 1, .02), p(ca, sa, 1, .02), p(ca, sa, 1, .1), p(cb, sb, 1, .1), [-dd[0] * ca, -dd[1] * ca, -sa], mul(stone, .8), M.granite); }
      const v2 = S.nv; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = f.at(u + x * r * 1.02, zc + y * r * 1.02, .03); S.v(p[0], p[1], p[2], nn.concat(0) as any, [x > 0 ? 255 : 0, y > 0 ? 255 : 0, 0], M.clock); } S.t(v2, v2 + 1, v2 + 2); S.t(v2, v2 + 2, v2 + 3);
    }
  }
  column(D, c[0], c[1], g + T.peak - .1, g + T.peak + .35, .16, .1, metal, M.metal, 8); column(D, c[0], c[1], g + T.peak + .35, g + T.peak + .5, .2, .2, metal, M.metal, 8, true); column(D, c[0], c[1], g + T.peak + .5, g + T.peak + 1.1, .08, .02, metal, M.metal, 8, true);
}

/** A white roof balustrade with crossed bars, on a square of given corners. */
export function balustrade(S: Buf, D: Buf, q: number[][], z: number, h: number, c: RGB) {
  for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d: V2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], f = new Frame(a as V2, d, [d[1], -d[0]]), n = Math.round(l / 1.5); f.box(S, 0, l, z - .5, z + .12, -.09, .09, c, M.trim, true); f.box(D, 0, l, z + h - .07, z + h, -.06, .06, c, M.trim, true); box3(S, a[0], a[1], z - .2, z + h + .1, .2, .2, c, M.trim, d);
    for (let k = 0; k < n; k++) { const u0 = l * k / n, u1 = l * (k + 1) / n, z0 = z + .12, z1 = z + h - .07, um = (u0 + u1) / 2, zm = (z0 + z1) / 2; f.box(D, u0 - .03, u0 + .03, z0, z1, -.03, .03, c, M.trim, true); for (const [p, r] of [[[u0, z0], [um, zm]], [[um, zm], [u1, z1]], [[u0, z1], [um, zm]], [[um, zm], [u1, z0]], [[u0, zm], [um, z1]], [[um, z1], [u1, zm]], [[u0, zm], [um, z0]], [[um, z0], [u1, zm]]] as V2[][]) { const L = Math.hypot(r[0] - p[0], r[1] - p[1]), e: V2 = [-(r[1] - p[1]) / L * .018, (r[0] - p[0]) / L * .018]; for (const o of [.02, -.02]) { const P = [f.at(p[0] - e[0], p[1] - e[1], o), f.at(r[0] - e[0], r[1] - e[1], o), f.at(r[0] + e[0], r[1] + e[1], o), f.at(p[0] + e[0], p[1] + e[1], o)]; if (o > 0) D.q(P[0], P[1], P[2], P[3], f.N, c, M.trim); else D.q(P[1], P[0], P[3], P[2], [-f.N[0], -f.N[1], 0], c, M.trim); } } } }
}

/** A small house dormer standing on the slope, facing n. */
export function dormer(S: Buf, D: Buf, G: Glass, p: V2, n: V2, z: number, w: number, h: number, back: number, wall: RGB, wm: number, trim: RGB, roof: RGB, rm: number, seed: number) {
  const d: V2 = [-n[1], n[0]], f = new Frame([p[0] - d[0] * w / 2, p[1] - d[1] * w / 2], d, n); f.box(S, 0, w, z - 1.2, z + h, -back, 0, wall, wm, true); for (const u of [0, w - .14]) f.box(D, u, u + .14, z - .3, z + h, 0, .03, trim, M.trim); G.add(f, .2, w - .2, z + .12, z + h - .16, .012, 2, seed, trim); f.box(D, .1, w - .1, z + .04, z + .12, 0, .06, trim, M.trim); f.box(D, .14, .2, z + .1, z + h - .1, 0, .035, trim, M.trim); f.box(D, w - .2, w - .14, z + .1, z + h - .1, 0, .035, trim, M.trim);
  f.box(S, -.12, w + .12, z + h, z + h + .12, -back, .14, trim, M.trim, true); const T0 = f.at(w / 2, z + h + .38, .14), T1 = f.at(w / 2, z + h + .38, -back), A = f.at(-.14, z + h + .1, .16), B = f.at(w + .14, z + h + .1, .16), A1 = f.at(-.14, z + h + .1, -back), B1 = f.at(w + .14, z + h + .1, -back); S.q(B, B1, T1, T0, [d[0] * .4, d[1] * .4, .9], roof, rm); S.q(A1, A, T0, T1, [-d[0] * .4, -d[1] * .4, .9], roof, rm); const k = S.nv; for (const q of [A, B, T0]) S.v(q[0], q[1], q[2], f.N, trim, M.trim); S.t(k, k + 1, k + 2);
}
/** Flat pilasters and a pediment around a door. */
export function pilasters(S: Buf, D: Buf, f: Frame, u: number, w: number, z0: number, h: number, c: RGB, roof: RGB) {
  const o = w / 2 + .16; for (const s of [-1, 1]) { f.box(S, u + s * o - .15, u + s * o + .15, z0 - .1, z0 + h, 0, .12, c, M.trim); f.box(D, u + s * o - .19, u + s * o + .19, z0 + h - .18, z0 + h, 0, .17, c, M.trim); f.box(D, u + s * o - .19, u + s * o + .19, z0 - .1, z0 + .2, 0, .17, c, M.trim); for (const e of [-.07, 0, .07]) f.box(D, u + s * o + e - .012, u + s * o + e + .012, z0 + .3, z0 + h - .25, .12, .13, [c[0] * .72, c[1] * .72, c[2] * .7], M.trim); }
  const e = o + .3, z = z0 + h; f.box(S, u - e + .08, u + e - .08, z, z + .3, 0, .2, c, M.trim, true); f.box(S, u - e, u + e, z + .3, z + .42, 0, .42, c, M.trim, true); const A = f.at(u - e, z + .42, .38), B = f.at(u + e, z + .42, .38), T = f.at(u, z + 1.02, .38), k = S.nv; for (const p of [A, B, T]) S.v(p[0], p[1], p[2], f.N, c, M.trim); S.t(k, k + 1, k + 2); const A1 = f.at(u - e, z + .42, 0), B1 = f.at(u + e, z + .42, 0), T1 = f.at(u, z + 1.02, 0); S.q(B, B1, T1, T, [f.d[0] * .5, f.d[1] * .5, .86], roof, M.slate); S.q(A1, A, T, T1, [-f.d[0] * .5, -f.d[1] * .5, .86], roof, M.slate); for (let i = 0; i < 9; i++) f.box(D, u - e + .15 + (e * 2 - .3) * i / 8 - .035, u - e + .15 + (e * 2 - .3) * i / 8 + .035, z + .21, z + .3, .2, .34, c, M.trim);
}
/** A deep bracketed cornice over a tall plain frieze, as on Curtis Hall. */
export function cornice(S: Buf, D: Buf, f: Frame, l: number, z: number, C: any, c: RGB) {
  f.box(S, -.04, l + .04, z - C.frieze, z - .28, 0, .07, c, M.trim, true); f.box(S, -.1, l + .1, z - C.frieze - .14, z - C.frieze, 0, .14, c, M.trim, true); f.box(S, -C.out * .55, l + C.out * .55, z - .28, z - .02, 0, C.out * .7, c, M.trim, true); f.box(S, -C.out, l + C.out, z - .02, z + .26, 0, C.out, c, M.trim, true); f.box(D, -C.out - .05, l + C.out + .05, z + .26, z + .33, -.4, C.out + .05, [70, 72, 72], M.metal, true);
  const n = Math.max(1, Math.round(l / C.every)); for (let i = 0; i < n; i++) { const u = l * (i + .5) / n; f.box(D, u - .11, u + .11, z - .34, z - .02, 0, C.out * .88, c, M.trim, true); f.box(D, u - .09, u + .09, z - .62, z - .3, 0, C.out * .42, c, M.trim, true); }
}
