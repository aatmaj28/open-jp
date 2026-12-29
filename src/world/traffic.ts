// Simulated traffic: cars and cyclists on the lanes of roads.bin. Nothing is drawn here, so the same code can be tested without a browser.
// Recorded: the streets, their directions and lanes, which junctions have lights, where stop signs stand, and how busy a street is. Simulated: every car and cyclist, where they turn, and how long a light stays green.
import type { Pack } from './pack';

/** Someone on foot. cross: they are on a crosswalk. */
export interface Foot { x: number; y: number; vx: number; vy: number; r: number; cross?: boolean }
/** A crosswalk with somebody on it or waiting to step onto it. */
export interface Zebra { ax: number; ay: number; bx: number; by: number }
/** A box on the ground: middle, direction, half length, half width and speed. */
export interface Box { x: number; y: number; dx: number; dy: number; l: number; w: number; v: number; /** The visitor's own car or bicycle: everyone reacts to it, and nobody is taken away to make room for it. */ me?: boolean }
export interface Env {
  /** Where the viewer is, how far the traffic reaches around them, and the most cars and cyclists at once. */ x: number; y: number; R: number; cars: number; bikes: number;
  /** Clock time in hours, Saturday or Sunday, and from 0 to 1 how wet and how snowy it is and how good for cycling. */ hour: number; weekend: boolean; slip: number; ride: number;
  feet: Foot[]; zebras: Zebra[]; /** Real MBTA vehicles. They follow their own reports, so everything simulated gives way to them. */ real: Box[];
  /** Whether the viewer could not see something that appears or goes at a point. */ hidden(x: number, y: number, z: number): boolean;
}
export interface Track { lane: number; turn: number; from: number; to: number; ds: number; n: number; L: number; P: Float32Array; /** Direction at every point. */ T: Float32Array; cap: Float32Array; v: number; /** How far before its end a car waits. */ hold: number }
export interface Mover extends Box {
  /** The visitor's own car: its paint, how it sits on the road (height, rise and lean), and whether it is seen from inside. */ paint?: number[]; pose?: [number, number, number]; within?: boolean;
  id: number; bike: boolean; /** Shape and paint, by lot. */ shape: number; seed: number; a: number; b: number; z: number; dz: number; steer: number; roll: number; fade: number; going: boolean; brake: boolean; /** Turn signal: −1 left, 1 right. */ sig: number;
  way: Track[]; k: number; s: number; acc: number; keen: number; got: Track[]; /** When it came to rest at its line. */ rest: number; still: number; held: string; gap: number; /** Metres from the front to the line ahead. */ line: number;
}
interface Spot { x: number; y: number; z: number; dx: number; dy: number }
interface Meet { a: number; b: number }

const MPH = .44704, A = 1.7, B = 2.6, HEAD = 1.15, clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
/** Half length, half width, front and rear axle for a sedan, a crossover, a hatchback, a pickup truck and a van. The same numbers shape the models in cars.ts. */
export const SIZE: [number, number, number, number][] = [[2.40, .92, 1.41, 1.39], [2.36, .94, 1.36, 1.36], [2.10, .89, 1.29, 1.27], [2.86, 1.0, 1.84, 1.80], [2.92, 1.01, 1.80, 1.70]];
const MIX = [.30, .68, .82, .93, 1];
/** Share of a day's traffic in each hour, in percent: weekdays with two rush hours, weekends with one long afternoon. A usual city pattern, not a count of these streets. */
const WEEK = [.7, .4, .3, .3, .6, 1.8, 4.2, 6.6, 7.2, 5.6, 4.9, 5, 5.3, 5.4, 6, 6.9, 7.5, 7.9, 7, 5.3, 4.1, 3.3, 2.4, 1.5], END = [1.4, .9, .6, .4, .4, .7, 1.4, 2.3, 3.6, 4.8, 5.7, 6.2, 6.5, 6.5, 6.3, 6.1, 6, 5.8, 5.4, 4.6, 3.8, 3.2, 2.5, 1.9];
export const share = (hour: number, weekend: boolean) => { const c = weekend ? END : WEEK, i = Math.floor(hour) % 24, f = hour - Math.floor(hour); return (c[i] + (c[(i + 1) % 24] - c[i]) * f) / 100; };
/** One light: green, yellow, then a moment in which every side has red. */
const GREEN = 19, YELLOW = 3.5, CLEAR = 2.2, HALF = GREEN + YELLOW + CLEAR;

export class Traffic {
  movers: Mover[] = []; t = 0; ready = false; /** What happened since the start, for the tests. */ log = { born: 0, seen: 0, bumped: 0, swept: 0, stuck: 0, red: 0, rolled: 0, stops: 0, passed: 0 };
  private A!: Pack; private first!: Uint32Array; private own!: Uint32Array; private out: number[][] = []; private into: number[][] = []; private lanes: (Track | undefined)[] = []; private turns: (Track | undefined)[] = []; private meets = new Map<number, Meet | null>(); private shift!: Float32Array; private near: { l: number; w: number; x: number; y: number }[] = []; private at0: [number, number, number] = [1e9, 0, 0]; private ids = 1; private S = new Float32Array(400); private p: Spot = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }; private q: Spot = { x: 0, y: 0, z: 0, dx: 1, dy: 0 };
  /** Movers by the lane or turn they are on. */ private on = new Map<Track, Mover[]>(); private rnd: () => number;
  constructor(seed = 1) { let s = seed * 48271 >>> 0; this.rnd = () => { s = Math.imul(s ^ s >>> 15, 1 | s); s = s + Math.imul(s ^ s >>> 7, 61 | s) ^ s; s = s + 0x6d2b79f5 | 0; return ((s ^ s >>> 14) >>> 0) / 4294967296; }; }
  load(A: Pack) {
    this.A = A; const n = A.n.length; this.first = new Uint32Array(n + 1); for (let i = 0; i < n; i++) this.first[i + 1] = this.first[i] + A.n[i] - 1; this.own = new Uint32Array(A.ta.length + 1); for (let i = 0; i < A.ta.length; i++) this.own[i + 1] = this.own[i] + A.tn[i];
    for (let i = 0; i < n; i++) { this.out.push([]); (this.into[A.b[i]] ??= []).push(i); } for (let i = 0; i < A.ta.length; i++) this.out[A.ta[i]].push(i); this.shift = new Float32Array(A.jk.length).map((_, j) => Math.abs(Math.sin(j * 12.9898) * 43758.5453 % 1) * HALF * 2); this.ready = true;
  }
  get size() { return this.A.n.length; }
  /** A lane as evenly spaced points, with the speed its bends allow. */
  lane(i: number): Track {
    const had = this.lanes[i]; if (had) return had; const { s, d, n, v, f } = this.A, m = n[i], X = [s[i * 3]], Y = [s[i * 3 + 1]], Z = [s[i * 3 + 2]]; for (let k = 0, o = this.first[i] * 3; k < m - 1; k++, o += 3) { X.push(X[k] + d[o] / 100); Y.push(Y[k] + d[o + 1] / 100); Z.push(Z[k] + d[o + 2] / 100); }
    const t = this.even(X, Y, Z, 2, 3); Object.assign(t, { lane: i, turn: -1, from: i, to: i, v: v[i] * MPH * (f[i] & 1 ? .72 : .92) }); this.lanes[i] = t; t.hold = this.back(i, t); return t;
  }
  /** The way through a junction from one lane into another. */
  turn(i: number): Track {
    const had = this.turns[i]; if (had) return had; const { ta, tb, th, tn, tp, tz } = this.A, a = this.lane(ta[i]), b = this.lane(tb[i]), p = this.at(a, a.L, { ...this.p }), q = this.at(b, 0, { ...this.q }), X: number[] = [], Y: number[] = [], Z: number[] = [];
    if (tn[i]) for (let k = 0, o = this.own[i] * 2; k < tn[i]; k++, o += 2) { X.push(p.x + tp[o] / 100); Y.push(p.y + tp[o + 1] / 100); } else { const D = Math.hypot(q.x - p.x, q.y - p.y) * [.42, .5, .36, .58, .3][th[i]], n = Math.max(6, Math.ceil(D * 1.6)); for (let k = 0; k <= n; k++) { const u = k / n, w = 1 - u, c = [w * w * w, 3 * u * w * w, 3 * u * u * w, u * u * u]; X.push(c[0] * p.x + c[1] * (p.x + p.dx * D) + c[2] * (q.x - q.dx * D) + c[3] * q.x); Y.push(c[0] * p.y + c[1] * (p.y + p.dy * D) + c[2] * (q.y - q.dy * D) + c[3] * q.y); } }
    const n = X.length - 1; for (let k = 0; k <= n; k++) Z.push(p.z + (q.z - p.z) * k / n + tz[i] / 50 * 4 * (k / n) * (1 - k / n)); X[n] = q.x; Y[n] = q.y; const t = this.even(X, Y, Z, .8, 0), e = t.n * 2; t.T[0] = p.dx; t.T[1] = p.dy; t.T[e - 2] = q.dx; t.T[e - 1] = q.dy; return this.turns[i] = Object.assign(t, { lane: -1, turn: i, from: ta[i], to: tb[i], v: Math.min(a.v, b.v), hold: 0 });
  }
  private even(X: number[], Y: number[], Z: number[], step: number, soft: number): Track {
    const S = [0]; for (let k = 1; k < X.length; k++) S.push(S[k - 1] + Math.hypot(X[k] - X[k - 1], Y[k] - Y[k - 1])); const L = Math.max(.2, S[S.length - 1]), n = Math.max(3, Math.ceil(L / step) + 1), ds = L / (n - 1), P = new Float32Array(n * 3), cap = new Float32Array(n);
    for (let i = 0, k = 0; i < n; i++) { const s = i * ds; while (k < S.length - 2 && S[k + 1] < s) k++; const u = clamp((s - S[k]) / (S[k + 1] - S[k] || 1), 0, 1); P[i * 3] = X[k] + (X[k + 1] - X[k]) * u; P[i * 3 + 1] = Y[k] + (Y[k + 1] - Y[k]) * u; P[i * 3 + 2] = Z[k] + (Z[k + 1] - Z[k]) * u; }
    for (let r = 0; r < soft; r++) { const Q = P.slice(); for (let i = 1; i < n - 1; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = (Q[i * 3 - 3 + c] + 2 * Q[i * 3 + c] + Q[i * 3 + 3 + c]) / 4; }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), m = clamp(i, a + 1, b - 1), h = (u: number, v: number) => Math.atan2(P[v * 3 + 1] - P[u * 3 + 1], P[v * 3] - P[u * 3]); let e = h(m, b) - h(a, m); e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) / ((b - a) / 2 * ds); cap[i] = Math.max(2.6, Math.sqrt(2.3 / Math.max(e, 1e-3))); }
    for (let i = n - 2; i >= 0; i--) cap[i] = Math.min(cap[i], Math.sqrt(cap[i + 1] ** 2 + 2 * 1.7 * ds)); const T = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], l = Math.hypot(x, y) || 1; T[i * 2] = x / l; T[i * 2 + 1] = y / l; }
    return { lane: -1, turn: -1, from: 0, to: 0, ds, n, L, P, T, cap, v: 10, hold: 0 };
  }
  private at(t: Track, s: number, o: Spot) { const u = clamp(s / t.ds, 0, t.n - 1), i = Math.min(t.n - 2, Math.floor(u)), f = s / t.ds - i, g = u - i, k = i * 3, q = i * 2, P = t.P, T = t.T, X = T[q] + (T[q + 2] - T[q]) * g, Y = T[q + 1] + (T[q + 3] - T[q + 1]) * g, l = Math.hypot(X, Y) || 1; o.x = P[k] + (P[k + 3] - P[k]) * f; o.y = P[k + 1] + (P[k + 4] - P[k + 1]) * f; o.z = P[k + 2] + (P[k + 5] - P[k + 2]) * f; o.dx = X / l; o.dy = Y / l; return o; }
  /** How far back from the end of a lane a car has to wait so that everyone turning past it has room. */
  private back(i: number, t: Track) {
    const J = this.into[this.A.b[i]] ?? [], pose = (h: number): Box => { const f = this.at(t, t.L - h - .9, { ...this.p }), r = this.at(t, t.L - h - 4.6, { ...this.q }), l = Math.hypot(f.x - r.x, f.y - r.y) || 1, dx = (f.x - r.x) / l, dy = (f.y - r.y) / l; return { x: (f.x + r.x) / 2, y: (f.y + r.y) / 2, dx, dy, l: 2.75, w: .98, v: 0 }; }, most = Math.min(8, Math.max(0, t.L - 7)); let h = 0, me = pose(0);
    for (const l of J) for (const k of this.out[l]) { if (l === i) continue; const T = this.sketch(k), n = T.length / 2, car: Box = { x: 0, y: 0, dx: 1, dy: 0, l: 2.6, w: .97, v: 0 }; for (let q = 0; q < n; q++) { const a = Math.max(0, q - 1), b = Math.min(n - 1, q + 1), X = T[b * 2] - T[a * 2], Y = T[b * 2 + 1] - T[a * 2 + 1], L = Math.hypot(X, Y) || 1; car.x = T[q * 2]; car.y = T[q * 2 + 1]; car.dx = X / L; car.dy = Y / L; while (h < most && over(car, me, .3)) me = pose(h += .5); if (!this.A.tn[k] && this.A.bike[l]) { const w = this.A.bo[l] / 10; car.x += car.dy * w; car.y -= car.dx * w; car.l = .9; car.w = .32; while (h < most && over(car, me, .3)) me = pose(h += .5); car.l = 2.6; car.w = .97; } } } return Math.min(h, most);
  }
  /** Rough points of a turn, without needing the lanes to have been laid out. */
  private sketch(i: number) { const { ta, tb, tn, tp, th } = this.A, p = this.end(ta[i]), q = this.start(tb[i]), o: number[] = []; if (tn[i]) { for (let k = 0, w = this.own[i] * 2; k < tn[i]; k++, w += 2) o.push(p[0] + tp[w] / 100, p[1] + tp[w + 1] / 100); return o; } const D = Math.hypot(q[0] - p[0], q[1] - p[1]) * [.42, .5, .36, .58, .3][th[i]]; for (let k = 0; k <= 12; k++) { const u = k / 12, w = 1 - u; for (const c of [0, 1]) o.push(w * w * w * p[c] + 3 * u * w * w * (p[c] + p[c + 2] * D) + 3 * u * u * w * (q[c] - q[c + 2] * D) + u * u * u * q[c]); } return o; }
  private end(i: number) { const { s, d, n } = this.A; let x = s[i * 3], y = s[i * 3 + 1], a = 1, b = 0; for (let k = 0, o = this.first[i] * 3; k < n[i] - 1; k++, o += 3) { x += d[o] / 100; y += d[o + 1] / 100; if (d[o] || d[o + 1]) { a = d[o]; b = d[o + 1]; } } const l = Math.hypot(a, b) || 1; return [x, y, a / l, b / l]; }
  private start(i: number) { const { s, d } = this.A, o = this.first[i] * 3, l = Math.hypot(d[o], d[o + 1]) || 1; return [s[i * 3], s[i * 3 + 1], d[o] / l, d[o + 1] / l]; }
  /** A light: 0 green, 1 yellow, 2 red, and the seconds until it changes. Group 0 and group 1 take turns. */
  light(j: number, g: number): [number, number] { let u = (this.t + this.shift[j] + (g ? HALF : 0)) % (HALF * 2); if (u < GREEN) return [0, GREEN - u]; if (u < GREEN + YELLOW) return [1, GREEN + YELLOW - u]; return [2, HALF * 2 - u]; }
  signal(j: number) { return this.A.jk[j] === 1; }
  /** The best places on the lanes near a point to put a car down, nearest first. A lane that runs the way the visitor looks is worth a few steps more. */
  berths(x: number, y: number, dx: number, dy: number, most = 600): { x: number; y: number; z: number; dx: number; dy: number; d: number }[] {
    const o: { x: number; y: number; z: number; dx: number; dy: number; d: number; q: number }[] = [], { s, f, n } = this.A; for (let i = 0; i < n.length; i++) { if (f[i] & 1 || Math.abs(s[i * 3] - x) > most + 700 || Math.abs(s[i * 3 + 1] - y) > most + 700) continue; const t = this.lane(i); if (t.L < 7) continue; const step = Math.max(1, Math.round(3 / t.ds)); for (let k = 1; k < t.n - 1; k += step) { const X = t.P[k * 3], Y = t.P[k * 3 + 1], d = Math.hypot(X - x, Y - y); if (d > most || k * t.ds < 3 || (t.n - k) * t.ds < 3) continue; const a = t.T[k * 2], b = t.T[k * 2 + 1]; o.push({ x: X, y: Y, z: t.P[k * 3 + 2], dx: a, dy: b, d, q: d + 7 * (1 - a * dx - b * dy) + (this.A.day[i] < 60 ? 6 : 0) }); } } return o.sort((a, b) => a.q - b.q).slice(0, 60);
  }
  /** The signals near a point: junction, group and direction of travel of every lane that has to obey one. */
  heads(x: number, y: number, r: number) { const o: { j: number; g: number; x: number; y: number; dx: number; dy: number }[] = []; for (let i = 0; i < this.size; i++) { if (this.A.c[i] !== 1) continue; const e = this.end(i); if (Math.hypot(e[0] - x, e[1] - y) < r) o.push({ j: this.A.b[i], g: this.A.g[i], x: e[0], y: e[1], dx: e[2], dy: e[3] }); } return o; }
  /** A point on someone's way, d metres ahead of their middle. Cyclists keep to their side of the lane. */
  private along(m: Mover, d: number, o: Spot) {
    let k = m.k, s = m.s + d; while (s < 0 && k > 0) s += m.way[--k].L; while (s > m.way[k].L && k + 1 < m.way.length) s -= m.way[k++].L; const t = m.way[k]; this.at(t, s, o); if (m.bike) { const w = this.beside(t, s); o.x += o.dy * w; o.y -= o.dx * w; } return o;
  }
  /** How far right of the middle of the lane a cyclist rides. Around a small rotary they take the lane, as cyclists should. */
  private beside(t: Track, s: number) { const { bo, tn } = this.A; if (t.lane >= 0) return bo[t.lane] / 10; const u = clamp(s / t.L, 0, 1), w = (bo[t.from] + (bo[t.to] - bo[t.from]) * u) / 10; return tn[t.turn] ? w + (.2 - w) * Math.min(1, Math.min(s, t.L - s) / 7) : w; }
  private pose(m: Mover) { const f = this.along(m, m.a, this.p), r = this.along(m, -m.b, this.q), X = f.x - r.x, Y = f.y - r.y, l = Math.hypot(X, Y) || 1; m.dx = X / l; m.dy = Y / l; m.dz = (f.z - r.z) / l; const u = m.b / (m.a + m.b); m.x = r.x + X * u; m.y = r.y + Y * u; m.z = r.z + (f.z - r.z) * u; const e = clamp(Math.atan2(m.dx * f.dy - m.dy * f.dx, m.dx * f.dx + m.dy * f.dy), -.62, .62); m.steer += (e - m.steer) * .2; }
  /** Choose the way ahead: busy streets more often, straight on more often than a turn. */
  private plan(m: Mover, need: number) {
    let L = m.way[m.k].L - m.s; for (let i = m.k + 1; i < m.way.length; i++) L += m.way[i].L; while (L < need || m.way.length < m.k + 2) { const e = m.way[m.way.length - 1].to, O = this.out[e]; if (!O.length) return; let best = -1, sum = 0; const { tb, tk, day, bike, f } = this.A; for (const k of O) { const b = tb[k], w = Math.pow(40 + day[b], .75) * [1, .34, .42][tk[k]] * (m.bike && bike[b] ? 5 : 1) * (f[b] & 2 && !this.out[b].length ? .15 : 1) * (f[b] & 1 ? .4 : 1); sum += w; if (this.rnd() * sum < w) best = k; } const t = this.turn(best), n = this.lane(t.to); m.way.push(t, n); L += t.L + n.L; }
  }
  /** Where two ways through a junction come too close for two cars: from a to b along the first. Once two ways have become one, the second car simply follows the first, so the conflict ends there. null when they keep clear of each other. */
  private meet(o: Track, m: Track): Meet | null { const key = o.turn * 8192 + m.turn; let r = this.meets.get(key); if (r !== undefined) return r; r = null; const box = (t: Track, i: number): Box => ({ x: t.P[i * 3], y: t.P[i * 3 + 1], dx: t.T[i * 2], dy: t.T[i * 2 + 1], l: 2.55, w: .98, v: 0 }); if (o.from !== m.from) for (let i = 0, one = false; i < o.n && !one; i++) { const a = box(o, i); let hit = false; for (let k = 0; k < m.n; k++) { const D = Math.hypot(a.x - m.P[k * 3], a.y - m.P[k * 3 + 1]); if (D > 5.6) continue; hit ||= over(a, box(m, k), .16); if (D < .7 && a.dx * m.T[k * 2] + a.dy * m.T[k * 2 + 1] > .93) { one = true; break; } } if (hit) { const s = i * o.ds; r = r ? { a: r.a, b: s } : { a: s, b: s }; } } this.meets.set(key, r); return r; }
  /** How far someone's middle is along a turn they mean to take, or have taken. */
  private rel(m: Mover, t: Track) { const i = m.way.indexOf(t); if (i < 0) return 1e9; let s = m.s; for (let k = m.k; k < i; k++) s -= m.way[k].L; for (let k = i; k < m.k; k++) s += m.way[k].L; return s; }
  private rank(t: Track) { const c = this.A.c[t.from]; return (c === 2 ? 0 : c === 3 ? 1 : 2) - (this.A.tk[t.turn] === 1 ? .5 : 0); }
  /** Whether someone may enter a junction now. The reason if not. d: metres to the line. */
  private may(m: Mover, t: Track, d: number): string {
    const { A } = this, j = A.b[t.from], c = A.c[t.from]; if (c === 1) { const [on] = this.light(j, A.g[t.from]); if (on === 2 || on === 1 && d > m.v * m.v / 6) return 'light'; } if (c === 2) { if (!m.rest) return 'stop'; if (this.t - m.rest < .7 + (m.seed % 7) * .1) return 'stop'; }
    const mine = this.rank(t), clear = (Math.max(0, d) + t.L + m.l * 2) / Math.max(m.v, 3.6) + 1; let room = this.lane(t.to).L; const to = this.lane(t.to);
    for (const o of this.movers) {
      if (o === m || o.going) continue; const n = o.way[o.k]; if (n === to) { if (o.v < 2.2) room = Math.min(room, o.s - o.l); }
      if (n.lane === t.from && A.tk[t.turn] === 2 && !m.bike && o.bike && o.s > m.s - 11 && o.s < m.s + 6 && o.v > .6) return 'bicycle';
      for (const g of o.got) { if (A.b[g.from] !== j) continue; if (g.to === t.to && g !== t && this.rel(o, g) < g.L) room -= o.l * 2 + 2; const x = this.meet(g, t); if (!x) continue; const at = this.rel(o, g); if (at - o.l > x.b + .3) continue; const y = this.meet(t, g)!, mine = (Math.max(0, d) + m.l * 2 + y.b) / Math.max(m.v, 3.2) + 1.6; if ((x.a - at - o.l) / Math.max(o.v, 4) < mine) return 'taken'; }
      const u = this.next(o); if (n.lane === t.from && m.way[m.k] === n && o.s > m.s && u && !o.got.includes(u) && (!o.bike || m.bike)) return 'queue'; if (!u || u.from === t.from || A.b[u.from] !== j || o.got.includes(u)) continue; const x = this.meet(u, t); if (!x) continue; const r = this.rank(u), far = -this.rel(o, u) - o.l; if (o.still > 9 && o.still > m.still + 1 && o.line < 2 && c !== 1 && !['full', 'ahead', 'light', 'queue'].includes(o.held)) return 'turn'; if (A.c[u.from] === 1 && this.light(j, A.g[u.from])[0] > 0) continue;
      if (r > mine && o.v > 1 && far / Math.max(o.v, 2) < clear) return 'waits'; if (r === mine && c === 2 && o.rest && o.rest < m.rest && o.held !== 'full' && o.held !== 'ahead') return 'turn';
    }
    if (room < Math.min(m.l * 2 + 1.5, to.L - .1)) return 'full'; return '';
  }
  /** The next junction someone has not entered yet. */
  private next(m: Mover): Track | null { for (let k = m.k; k < m.way.length; k++) if (m.way[k].turn >= 0 && (k > m.k || m.s < 0)) return m.way[k]; return null; }

  step(dt: number, e: Env) {
    if (!this.ready || dt <= 0) return; dt = Math.min(dt, .1); this.t += dt; this.people(e, dt); const M = this.movers; this.on.clear(); for (const m of M) { const t = m.way[m.k], l = this.on.get(t); if (l) l.push(m); else this.on.set(t, [m]); }
    this.priority(e.real, dt);
    for (const m of M) {
      const lim = m.way[m.k], V = (m.bike ? Math.min(lim.v, 5.4) : lim.v) * m.keen * (1 - .22 * e.slip), v = m.v; this.plan(m, 24 + v * 5); let top = Math.min(V, lim.cap[clamp(Math.round(m.s / lim.ds), 0, lim.n - 1)]), D = lim.L - m.s, a = 0; m.held = '';
      for (let k = m.k + 1; k < m.way.length && D < 60; k++) { const t = m.way[k]; top = Math.min(top, Math.sqrt(Math.min(t.cap[0], t.v * m.keen) ** 2 + 2 * 1.5 * Math.max(0, D - 1))); D += t.L; }
      a = v < top ? A * (1 - (v / Math.max(top, .5)) ** 4) : -Math.min(3.2, (v - top) * 1.8); const stopAt = (d: number) => { const g = Math.max(.02, d); if (d < .25 && v < .8) { a = Math.min(a, -v * 6 - .5); return; } const n = v * v / (2 * g); if (n > 1.25) a = Math.min(a, -n * 1.04); else if (d < 1.4) a = Math.min(a, (Math.min(.9, d * .8) - v) * 2); };
      // Ask to enter each junction that lies within reach, in order. Until the answer is yes, its line is as solid as a wall.
      D = lim.L - m.s; for (let k = m.k + 1; k < m.way.length; k++) { const t = m.way[k]; if (t.turn >= 0) { const d = D - m.l - this.lane(t.from).hold; if (d > 9 + v * 4.6) break; const c = this.A.c[t.from], j = this.A.b[t.from]; if (c === 2 && !m.rest && v < .12 && d < 1.3) m.rest = this.t; let ok = m.got.includes(t); if (ok && c === 1 && d > -.7) { const on = this.light(j, this.A.g[t.from])[0]; if (on === 2 || on === 1 && d > v * v / 6) { m.got.splice(m.got.indexOf(t), 1); ok = false; } } if (!ok) { const why = this.may(m, t, d); if (!why) { m.got.push(t); ok = true; } else m.held = why; } if (!ok) { stopAt(d - .12); break; } } D += t.L; }
      if (m.way[m.way.length - 1].to === m.way[m.k].to && !this.out[m.way[m.k].to].length && lim.L - m.s < m.l + 3) m.going = true;      // the street leaves the map here
      const g = this.ahead(m, e); m.gap = g[0]; if (g[0] < 90) { const s0 = m.bike ? .9 : 1.7, want = s0 + Math.max(0, v * HEAD + v * (v - g[1]) / (2 * Math.sqrt(A * B))), q = A * (1 - (v / Math.max(top, 1)) ** 4 - (want / Math.max(g[0], .05)) ** 2); if (q < a) { a = q; if (v < 1) m.held = 'ahead'; } if (g[0] < s0 * .6) a = Math.min(a, -4); }
      a = clamp(a, -7.5, A); m.acc += (a - m.acc) * Math.min(1, dt * (a < m.acc ? 14 : 5)); m.brake = m.acc < -.55 || v < .25 && a <= .05; const n = this.next(m) ?? lim, tk = lim.turn >= 0 ? this.A.tk[lim.turn] : n.turn >= 0 && lim.L - m.s < 38 ? this.A.tk[n.turn] : 0; m.sig = tk === 1 ? -1 : tk === 2 ? 1 : 0;
    }
    for (const m of M) this.move(m, dt, e); this.movers = M.filter(m => m.fade > 0 || !m.going);
  }
  /** Drive on, unless that would end inside something. */
  private move(m: Mover, dt: number, e: Env) {
    m.fade = clamp(m.fade + (m.going ? -1 : 1) * dt / .7, 0, 1); m.v = Math.max(0, m.v + m.acc * dt); if (m.v < .02 && m.acc <= 0) m.v = 0; const d = m.v * dt; if (d <= 0) { m.still += dt; m.steer *= .999; return; } const o = [m.k, m.s, m.x, m.y, m.z, m.dx, m.dy, m.dz] as const, line = m.way[m.k];
    m.s += d; while (m.s > m.way[m.k].L && m.k + 1 < m.way.length) { m.s -= m.way[m.k].L; m.k++; } this.pose(m); const hit = this.bump(m, e, o[2], o[3], o[5], o[6]), at = m.way[m.k]; if (hit) { [m.k, m.s, m.x, m.y, m.z, m.dx, m.dy, m.dz] = o; m.v = 0; m.acc = 0; m.still += dt; m.brake = true; this.log.bumped++; return; }
    m.still = m.v > .3 ? 0 : m.still + dt; m.roll += d; if (at.lane >= 0) { const c = this.A.c[at.lane], u = at.L - m.s - m.l - at.hold; if (line === at && m.line > 0 && u <= 0) { this.log.passed++; if (c === 1 && this.light(this.A.b[at.lane], this.A.g[at.lane])[0] === 2) this.log.red++; if (c === 2) { this.log.stops++; if (!m.rest) this.log.rolled++; } } m.line = u; } else { m.line = 99; m.rest = 0; }
    m.got = m.got.filter(t => this.rel(m, t) - m.l < t.L); let behind = 0; for (let k = m.k - 1; k >= 0; k--) { behind += m.way[k].L; if (behind > 12 && k > 0) { m.way.splice(0, k); m.k -= k; break; } }
  }
  /** Whether a car stands in anything it did not already stand in. */
  private bump(m: Mover, e: Env, x: number, y: number, dx: number, dy: number) {
    const was = { x, y, dx, dy, l: m.l, w: m.w, v: 0 }, near = (o: Box) => Math.abs(o.x - m.x) < o.l + m.l + 1 && Math.abs(o.y - m.y) < o.l + m.l + 1, pad = .06; for (const o of this.movers) if (o !== m && near(o) && over(m, o, pad) && (!over(was, o, pad) || Math.hypot(o.x - m.x, o.y - m.y) < Math.hypot(o.x - x, o.y - y))) return true; for (const o of e.real) if (near(o) && over(m, o, pad) && !over(was, o, pad)) return true;
    for (const f of e.feet) { if (Math.abs(f.x - m.x) > 5 || Math.abs(f.y - m.y) > 5) continue; const o = { x: f.x, y: f.y, dx: 1, dy: 0, l: f.r, w: f.r, v: 0 }; if (over(m, o, .1) && (!over(was, o, .1) || (f.x - m.x) * m.dx + (f.y - m.y) * m.dy > 0)) return true; } return false;
  }
  /** Metres to the first thing in the way, and how fast it is going the same way. */
  private ahead(m: Mover, e: Env): [number, number] {
    const v = m.v, far = Math.min(58, 7 + v * 1.6 + v * v / 4.4), n = Math.ceil(far), S = this.S, p = this.p; for (let i = 0; i < n; i++) { this.along(m, m.l + i + .5, p); S[i * 4] = p.x; S[i * 4 + 1] = p.y; S[i * 4 + 2] = p.dx; S[i * 4 + 3] = p.dy; } let best = 99, sp = 0;
    const look = (x: number, y: number, dx: number, dy: number, l: number, w: number, vel: number, pad: number) => { if (Math.hypot(x - m.x, y - m.y) > far + m.l + l + 2) return; for (let i = 0; i < n && i < best; i++) { const k = i * 4, X = x - S[k], Y = y - S[k + 1], a = S[k + 2], b = S[k + 3], c = Math.abs(a * dx + b * dy), s = Math.abs(a * dy - b * dx), W = m.w + pad; if (Math.abs(X * a + Y * b) < .5 + l * c + w * s && Math.abs(X * b - Y * a) < W + l * s + w * c && Math.abs(X * dx + Y * dy) < l + .5 * c + W * s && Math.abs(X * dy - Y * dx) < w + .5 * s + W * c) { best = i; sp = Math.max(0, vel * (a * dx + b * dy)); return; } } };
    for (const o of this.movers) if (o !== m) look(o.x, o.y, o.dx, o.dy, o.l, o.w, o.v, o.bike !== m.bike ? m.bike ? .3 : .55 : .14); for (const o of e.real) look(o.x, o.y, o.dx, o.dy, o.l, o.w, o.v, .2);
    // People who are crossing count from where they are to where they will be in two seconds.
    for (const f of e.feet) { const q = Math.hypot(f.vx, f.vy), go = q > .2 ? 1 : 0, r = go * Math.min(2.6, q); look(f.x + (go ? f.vx / q * r : 0), f.y + (go ? f.vy / q * r : 0), go ? f.vx / q : 1, go ? f.vy / q : 0, r + f.r, f.r, 0, .32); }
    // Give way at a crosswalk where somebody waits, if there is still room to stop gently. Signals decide where there are any.
    for (const z of e.zebras) { const ux = z.bx - z.ax, uy = z.by - z.ay, L = Math.hypot(ux, uy) || 1; if (Math.hypot((z.ax + z.bx) / 2 - m.x, (z.ay + z.by) / 2 - m.y) > far + L) continue; for (let i = 0; i < n && i < best; i++) { const X = S[i * 4] - z.ax, Y = S[i * 4 + 1] - z.ay, a = (X * ux + Y * uy) / L, b = Math.abs(X * uy - Y * ux) / L; if (b < 1.9 && a > -.5 && a < L + .5) { if (i > 1 && i > v * v / 5.4) { best = i; sp = 0; } break; } } }
    return [best, sp];
  }
  /** Signals favor a real bus or trolley, and a car that one is about to run through is taken away. The real vehicle knows nothing of the simulated ones. */
  private priority(real: Box[], dt: number) {
    if (!real.length) return; for (const r of real) for (const m of this.movers) { if (r.me) break; const D = Math.hypot(r.x - m.x, r.y - m.y); if (D > 45 || m.going) continue; for (const u of [.4, .8, 1.2]) { const o = { ...m, x: m.x + m.dx * m.v * u, y: m.y + m.dy * m.v * u }, q = { ...r, x: r.x + r.dx * r.v * u, y: r.y + r.dy * r.v * u }; if (r.v > .4 && over(o, q, .15) && (m.x - r.x) * r.dx + (m.y - r.y) * r.dy > 0) { m.going = true; this.log.swept++; break; } } if (m.going || D > 32) continue;
      const t = this.next(m); if (t && this.A.c[t.from] === 1 && m.dx * r.dx + m.dy * r.dy > .8 && (m.x - r.x) * r.dx + (m.y - r.y) * r.dy > 0) { const j = this.A.b[t.from], [on, left] = this.light(j, this.A.g[t.from]); if (on === 0 && left < 3) this.shift[j] -= dt; else if (on === 2) { const [no, l2] = this.light(j, 1 - this.A.g[t.from]); if (no === 0 && l2 < GREEN - 5) this.shift[j] += l2; } } }
  }
  /** Bring people in and take them away around the viewer, only where nobody can see it happen. */
  private people(e: Env, dt: number) {
    const fresh = Math.hypot(e.x - this.at0[0], e.y - this.at0[1]) > 170; if (fresh) this.movers = []; if (fresh || Math.hypot(e.x - this.at0[0], e.y - this.at0[1]) > 22 || this.at0[2] !== e.R) { this.at0 = [e.x, e.y, e.R]; this.near = []; const { s, d, day, n } = this.A; for (let i = 0; i < n.length; i++) { const o = this.first[i] * 3; if (Math.abs(s[i * 3] - e.x) > e.R + 900 || Math.abs(s[i * 3 + 1] - e.y) > e.R + 900) continue; const t = this.lane(i); let c = 0; for (let k = 0; k < t.n; k++) if (Math.hypot(t.P[k * 3] - e.x, t.P[k * 3 + 1] - e.y) < e.R) c++; if (c) this.near.push({ l: i, w: c * t.ds * day[i], x: d[o], y: 0 }); } }
    for (const m of this.movers) { const D = Math.hypot(m.x - e.x, m.y - e.y); if (!m.going && (D > e.R + 25 && e.hidden(m.x, m.y, m.z) || D > e.R + 110 || m.still > 50 && D > 40 && e.hidden(m.x, m.y, m.z) && ++this.log.stuck)) { m.going = true; m.fade = Math.min(m.fade, D > e.R + 110 ? 1 : .01); } }
    const h = share(e.hour, e.weekend); let sum = 0; for (const q of this.near) sum += q.w; const flow = sum * h / 3600 / 7.5, cars = Math.min(e.cars, flow), bikes = Math.min(e.bikes, this.near.reduce((a, q) => a + (this.A.bike[q.l] ? this.lane(q.l).L : 0), 0) / 260 * h / .07 * e.ride); let c = 0, b = 0; for (const m of this.movers) if (!m.going) m.bike ? b++ : c++;
    for (let i = fresh ? 700 : 5; i > 0 && (c < cars - .5 || b < bikes - .5); i--) { const bike = b < bikes - .5 && (c >= cars - .5 || this.rnd() < .3), l = this.lot(bike); if (l < 0) return; if (this.born(l, bike, e, fresh)) bike ? b++ : c++; }
  }
  private lot(bike: boolean) { let sum = 0, best = -1; for (const q of this.near) { const w = bike ? this.A.bike[q.l] ? this.lane(q.l).L : 0 : q.w; if (!w) continue; sum += w; if (this.rnd() * sum < w) best = q.l; } return best; }
  private born(l: number, bike: boolean, e: Env, fresh: boolean) {
    const t = this.lane(l), seed = Math.floor(this.rnd() * 1e6), r = this.rnd(), shape = MIX.findIndex(q => r < q), [L, W, a, b] = bike ? [.9, .32, .52, .52] : SIZE[shape]; if (t.L < L * 2 + 2) return false; const s = L + .5 + this.rnd() * (t.L - L * 2 - 1), m: Mover = { id: this.ids++, bike, shape, seed, a, b, l: L, w: W, x: 0, y: 0, z: 0, dx: 1, dy: 0, dz: 0, v: 0, steer: 0, roll: this.rnd() * 9, fade: 0, going: false, brake: false, sig: 0, way: [t], k: 0, s, acc: 0, keen: .86 + .22 * this.rnd(), got: [], rest: 0, still: 0, held: '', gap: 99, line: 99 };
    this.pose(m); const D = Math.hypot(m.x - e.x, m.y - e.y); if (D > e.R || !fresh && !e.hidden(m.x, m.y, m.z)) return false; const free = (o: Box, g: number) => !over({ ...m, l: L + g }, o, .4); for (const o of this.movers) if (Math.abs(o.x - m.x) < 24 && Math.abs(o.y - m.y) < 24 && !free(o, o.bike || bike ? 3 : 6)) return false; for (const o of e.real) if (Math.abs(o.x - m.x) < 60 && Math.abs(o.y - m.y) < 60 && !free(o, 22)) return false; for (const f of e.feet) if (Math.abs(f.x - m.x) < 14 && Math.abs(f.y - m.y) < 14 && !free({ x: f.x, y: f.y, dx: 1, dy: 0, l: f.r, w: f.r, v: 0 }, 7)) return false;
    const left = t.L - s - L - t.hold; m.v = Math.min(t.v * m.keen, bike ? 5 : 20, t.cap[Math.round(s / t.ds)] ?? 9, this.A.c[l] ? Math.sqrt(Math.max(0, left - 1) * 2.4) : 20) * (fresh ? .85 : .9); if (left < 0) return false; m.fade = 1; this.movers.push(m); this.log.born++; if (!fresh && !e.hidden(m.x, m.y, m.z)) this.log.seen++; return true;
  }
  private walks = new Map<string, { j: number; g: number }[]>();
  /** Whether somebody may step onto a crosswalk that takes them `need` seconds. Where a signal rules it they wait for the cars' red. Elsewhere they wait until every car near has stopped or is far enough away. */
  cross(z: Zebra, need: number, real: Box[]): boolean {
    if (!this.ready) return true; const key = `${z.ax.toFixed(0)},${z.ay.toFixed(0)},${z.bx.toFixed(0)},${z.by.toFixed(0)}`; let l = this.walks.get(key); if (!l) { l = []; const mx = (z.ax + z.bx) / 2, my = (z.ay + z.by) / 2; for (const h of this.heads(mx, my, 34)) { let hit = false; for (let k = -10; k < 17; k += 1) if (side(z, h.x + h.dx * k, h.y + h.dy * k) !== side(z, h.x + h.dx * (k + 1), h.y + h.dy * (k + 1)) && within(z, h.x + h.dx * (k + .5), h.y + h.dy * (k + .5))) hit = true; if (hit && !l.some(q => q.j === h.j && q.g === h.g)) l.push({ j: h.j, g: h.g }); } this.walks.set(key, l); }
    for (const q of l) { const [on, left] = this.light(q.j, q.g); if (on < 2 || left < Math.min(need * .8, 13)) return false; } const ux = z.bx - z.ax, uy = z.by - z.ay, L = Math.hypot(ux, uy) || 1;
    for (const o of [...this.movers, ...real]) { const X = o.x - z.ax, Y = o.y - z.ay, a = (X * ux + Y * uy) / L, b = Math.abs(X * uy - Y * ux) / L; if (b > 48 || a < -25 || a > L + 25) continue; const to = o.dx * uy / L - o.dy * ux / L, s = (X * uy - Y * ux) / L, near = s * to < 0, d = b - o.l; if (b < o.l + 1.2 && a > -2 && a < L + 2) return false; if (near && Math.abs(to) > .5 && a > -4 && a < L + 4 && o.v > .8 && !l.length && d / o.v < need + .5) return false; if (near && o.v > .8 && l.length && d < 9 && a > -3 && a < L + 3) return false; } return true;
  }
}
const side = (z: Zebra, x: number, y: number) => (z.bx - z.ax) * (y - z.ay) - (z.by - z.ay) * (x - z.ax) > 0, within = (z: Zebra, x: number, y: number) => { const ux = z.bx - z.ax, uy = z.by - z.ay, k = ((x - z.ax) * ux + (y - z.ay) * uy) / (ux * ux + uy * uy || 1); return k > -.1 && k < 1.1; };
/** Whether two boxes come closer than a hand's width. */
export function over(a: Box, b: Box, pad: number) { const X = b.x - a.x, Y = b.y - a.y, c = Math.abs(a.dx * b.dx + a.dy * b.dy), s = Math.abs(a.dx * b.dy - a.dy * b.dx); return Math.abs(X * a.dx + Y * a.dy) < a.l + b.l * c + b.w * s + pad && Math.abs(X * a.dy - Y * a.dx) < a.w + b.l * s + b.w * c + pad && Math.abs(X * b.dx + Y * b.dy) < b.l + a.l * c + a.w * s + pad && Math.abs(X * b.dy - Y * b.dx) < b.w + a.l * s + a.w * c + pad; }
