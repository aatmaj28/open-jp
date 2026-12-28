// Simulated people: walkers on the recorded sidewalks, crosswalks and paths, runners around the pond and cyclists on the bike paths. Never on the road, and never mixed up with the MBTA's real vehicles.
// Every one follows a walk drawn by lot from its own number, so the same people take the same walks on every visit. How many are out depends on the hour, the season and the weather. That is an estimate, not a count.
import * as THREE from 'three';
import { U } from '../engine/shared';
import { bicycle, body, figureMat, figureShade } from './figure';
import { readPack } from './pack';

const hex = (s: string) => s.split(' ').map(h => parseInt(h, 16));
const TOP = { cold: hex('23262b 2b3240 3a3f3a 4a2f2c 6b6f72 1d2b3a 7a5a3c 8a8d86 5b2433 2f4a44 9c3b2e c9c4b8'), warm: hex('d8d9d6 b9c7d2 7d9cb5 c86a5a e3d9c2 5f7f6a 33475c a9474a e7e7e4 8d86a6 d4a24c 4b4f55') }, LEGS = hex('2a3342 35435a 1f2226 4d4a45 6d675c 26303c 8b8375 3a3d42'), SKIN = hex('f0cdb4 e3b592 d6a27c b98058 8f5d3e 6b4430 50321f edc4a6'), HAIR = hex('1a1512 2a1d15 3d2a1c 5b3d24 8a6338 b9925a 8f8a84 14110f 201712 33241a 46301f 1c1613 6b4526'), BAG = hex('23272c 3a4a5c 6a3d32 54604a 8a7a5c'), BIKE = hex('1f5a78 a83a30 2c2f33 d9d6cc 3f7a58 c98a2c 6d7378');
/** How many of the people are out at each hour, from 0 to 1. */
const HOURS = [.03, .02, .01, .01, .02, .05, .18, .5, .75, .6, .6, .68, .8, .75, .75, .85, .92, 1, 1, .88, .66, .42, .24, .1];
const KIND = { walk: 0, run: 1, bike: 2 } as const, NEAR = 24, MOST = 130;
interface Person { k: number; e: number; seed: number; speed: number; x: number; y: number; reach: number; off: number; pal: boolean; walk: Float32Array | null; len: number; s0: number }
interface Out { p: Person; x: number; y: number; z: number; yaw: number; fade: number; aside: number; tight: number }
/** Someone who sits in a boat. */
export interface Guest { x: number; y: number; z: number; yaw: number; f: number; seed: number }
const rnd = (a: number) => { let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

class Batch {
  mesh: THREE.InstancedMesh; private I: THREE.InstancedBufferAttribute; private J: THREE.InstancedBufferAttribute; private K: THREE.InstancedBufferAttribute; n = 0;
  constructor(g: THREE.BufferGeometry, cap: number, shadow: boolean) { const a = () => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); q.setUsage(THREE.DynamicDrawUsage); return q; }; g.setAttribute('aI', this.I = a()); g.setAttribute('aJ', this.J = a()); g.setAttribute('aK', this.K = a()); const m = this.mesh = new THREE.InstancedMesh(g, figureMat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.customDepthMaterial = figureShade; m.count = 0; m.visible = false; }
  add(M: THREE.Matrix4, i: number[], j: number[], k: number[]) { const n = this.n; if (n >= this.mesh.instanceMatrix.count) return; M.toArray(this.mesh.instanceMatrix.array, n * 16); this.I.array.set(i, n * 4); this.J.array.set(j, n * 4); this.K.array.set(k, n * 4); this.n++; }
  done() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (this.n) for (const a of [this.I, this.J, this.K]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true; this.n = 0; }
}

export class Life {
  group = new THREE.Group(); on = true; /** How far away people are still drawn, in metres. */ R = 190; /** Changes when someone close enough to cast a sharp shadow has moved. */ stir = 0; share = 0; count = 0;
  /** Places real vehicles take up at the moment. Nobody is drawn crossing in front of one. */ keepOff: () => { x: number; y: number }[] = () => []; /** People in the boats. */ guests: Guest[] = [];
  private A: Record<string, ArrayLike<number>> | null = null; private start: number[] = []; private at: number[][] = []; private all: Person[] = []; private out = new Map<Person, Out>(); private look = -1e9; private lookAt = new THREE.Vector3(1e9, 0, 0); private near = [new Batch(body(true), 40, true), new Batch(bicycle(true), 20, true)]; private wide = [new Batch(body(false), MOST, false), new Batch(bicycle(false), 60, false)]; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private V = new THREE.Vector3(); private S = new THREE.Vector3(); private Y = new THREE.Vector3(0, 1, 0); private last = 0;
  constructor(private H: { at(x: number, y: number): number }) { for (const b of [...this.near, ...this.wide]) this.group.add(b.mesh); }
  async load(base: string) {
    const A = await readPack(base + 'walks.bin.gz'); let o = 0; const n = A.n.length, lens = new Float32Array(n);
    for (let e = 0; e < n; e++) { this.start.push(o); let l = 0; for (let k = 1; k < A.n[e]; k++) l += Math.hypot(A.p[(o + k) * 2] - A.p[(o + k - 1) * 2], A.p[(o + k) * 2 + 1] - A.p[(o + k - 1) * 2 + 1]) / 10; lens[e] = l; o += A.n[e]; for (const q of [0, 1]) (this.at[A.ab[e * 2 + q]] ??= []).push(e * 2 + q); } this.A = A;
    // One person for every so many metres of path, more where the path is busy. The share that is out at any moment is chosen later.
    const put = (k: number, per: number, ok: (f: number) => boolean, busy: (e: number) => number) => { let sum = 0; for (let e = 0; e < n; e++) { if (!ok(A.f[e])) continue; sum += lens[e] * busy(e) / per; while (sum > 1) { sum--; const seed = (this.all.length + 1) * 7919 + k * 101, q = this.start[e] * 2, u = rnd(seed), sp = k === 0 ? 1.18 + .42 * u : k === 1 ? 2.6 + .9 * u : 3.8 + 1.7 * u; this.all.push({ k, e, seed, speed: sp, x: A.p[q] / 10, y: A.p[q + 1] / 10, reach: k === 0 ? 420 : 1300, off: .12 + .34 * rnd(seed + 1), pal: k === 0 && rnd(seed + 2) < .24, walk: null, len: 0, s0: rnd(seed + 3) * 4000 }); } } };
    put(KIND.walk, 260, f => !(f & 8), e => A.w[e] / 10); put(KIND.run, 90, f => !!(f & 4), () => 1); put(KIND.run, 1500, f => !(f & 13), () => 1); put(KIND.bike, 420, f => !!(f & 2) && !(f & 1), () => 1);
  }
  /** Lay out one walk: at every corner a turn by lot, mostly straight on, and back only at a dead end. */
  private plan(p: Person) {
    const A = this.A!, out: number[] = []; let e = p.e, dir = rnd(p.seed + 9) < .5 ? 0 : 1, len = 0, px = 0, py = 0, i = 0; const ok = (f: number) => p.k === 2 ? !!(f & 2) || !!(f & 1) : p.k === 1 && A.f[p.e] & 4 ? !!(f & 4) : !(f & 8);
    for (; len < p.reach && i < 400; i++) {
      const s = this.start[e], n = A.n[e]; for (let k = 0; k < n; k++) { const q = (s + (dir ? n - 1 - k : k)) * 2, x = A.p[q] / 10, y = A.p[q + 1] / 10; if (out.length) { const d = Math.hypot(x - px, y - py); if (d < .05) continue; len += d; } out.push(x, y, len, A.f[e] & 1); px = x; py = y; }
      const m = out.length, hx = m > 4 ? px - out[m - 8] : 1, hy = m > 4 ? py - out[m - 7] : 0, h = Math.hypot(hx, hy) || 1, node = A.ab[e * 2 + (dir ? 0 : 1)]; let best = -1, bw = 0; for (const c of this.at[node]) { const e2 = c >> 1, d2 = c & 1; if (e2 === e || !ok(A.f[e2])) continue; const s2 = this.start[e2], n2 = A.n[e2], a = (s2 + (d2 ? n2 - 2 : 1)) * 2, x = A.p[a] / 10 - px, y = A.p[a + 1] / 10 - py, l = Math.hypot(x, y) || 1, w = Math.pow((x * hx + y * hy) / l / h + 1.15, p.k ? 5 : 2) * (.4 + A.w[e2] / 40) * (.1 + rnd(p.seed + 31 * i + e2)); if (w > bw) { bw = w; best = c; } }
      if (best < 0) break; e = best >> 1; dir = best & 1;
    }
    p.walk = Float32Array.from(out); p.len = len;
  }
  private f = { x: 0, y: 0, dx: 1, dy: 0, cross: false, road: 0, end: 1 }; /** Sidewalks and paths lie 7 cm above the measured ground, streets 7 cm below. */ private rise = (road: number) => .072 - .13 * road;
  /** Where someone is at a moment. Walkers turn round at the end of their walk. Runners and cyclists start again. */
  private spot(p: Person, t: number) {
    const W = p.walk!, L = p.len, f = this.f; let s = t * p.speed + p.s0, back = false; if (p.k === 0) { s %= 2 * L; if (s > L) { s = 2 * L - s; back = true; } f.end = 1; } else { s %= L; f.end = Math.min(1, s / 8, (L - s) / 8); } let a = 0, b = W.length / 4 - 1; while (b - a > 1) { const m = (a + b) >> 1; if (W[m * 4 + 2] <= s) a = m; else b = m; }
    const i = a * 4, j = b * 4, u = (s - W[i + 2]) / (W[j + 2] - W[i + 2] || 1); f.x = W[i] + (W[j] - W[i]) * u; f.y = W[i + 1] + (W[j + 1] - W[i + 1]) * u; const l = Math.hypot(W[j] - W[i], W[j + 1] - W[i + 1]) || 1, d = back ? -1 : 1; f.dx = (W[j] - W[i]) / l * d; f.dy = (W[j + 1] - W[i + 1]) / l * d; f.cross = !!W[j + 3]; const c = +f.cross, near = (k: number, d: number) => k > 0 && k < W.length / 4 ? Math.max(0, 1 - d / 1.6) * (W[k * 4 + 3] - c) : 0; f.road = THREE.MathUtils.clamp(c + .5 * near(b + 1, W[j + 2] - s) + .5 * near(a, s - W[i + 2]), 0, 1); return f;
  }
  private crowd() { const h = U.uClock.value, a = Math.floor(h) % 24, m = HOURS[a] + (HOURS[(a + 1) % 24] - HOURS[a]) * (h - Math.floor(h)); return m * (1 - .62 * U.uRain.value) * (1 - .35 * U.uSnow.value) * (.62 + .38 * U.uLeaf.value); }
  update(cam: THREE.PerspectiveCamera, t: number, up: number) {
    const A = this.A; if (!A || !this.on || up > 170 || U.uPaper.value > .3) { if (this.group.visible) { this.group.visible = false; this.out.clear(); this.look = -1e9; } this.count = 0; return; } this.group.visible = true; const p = cam.position, x = p.x, y = -p.z, dt = Math.min(.1, Math.max(0, t - this.last)), R = this.R; this.last = t;
    const fresh = this.lookAt.distanceTo(p) > 60; if (fresh || Math.abs(t - this.look) > .7) { this.look = t; this.lookAt.copy(p); this.share = this.crowd(); let n = this.out.size; for (const q of this.all) { if (this.out.has(q) || n >= MOST || Math.hypot(q.x - x, q.y - y) > q.reach + R || rnd(q.seed + 5) > this.share * (q.k ? .8 : 1)) continue; if (!q.walk) this.plan(q); if (q.len < 25) continue; const s = this.spot(q, t); if (Math.hypot(s.x - x, s.y - y) > R) continue; const z = this.H.at(s.x, s.y); if (!Number.isFinite(z)) continue; this.out.set(q, { p: q, x: s.x, y: s.y, z: z + this.rise(s.road), yaw: Math.atan2(s.dy, s.dx), fade: fresh ? 1 : 0, aside: 0, tight: 0 }); n++; this.stir += 7; } }
    const warm = U.uLeaf.value > .8 && U.uAutumn.value < .15, road = this.keepOff(); this.count = 0;
    for (const o of this.out.values()) {
      const q = o.p, s = this.spot(q, t), D = Math.hypot(s.x - x, s.y - y), seed = q.seed, r = (k: number) => rnd(seed + k); let want = D < R - 8 && r(5) <= this.share * (q.k ? .8 : 1) ? s.end : 0; if (s.cross && road.some(v => Math.hypot(v.x - s.x, v.y - s.y) < 17)) want = 0; if (D > R + 25 || want === 0 && o.fade <= 0) { this.out.delete(q); continue; } o.x = s.x; o.y = s.y; o.fade += Math.sign(want - o.fade) * Math.min(Math.abs(want - o.fade), dt * 1.6);
      const yaw = Math.atan2(s.dy, s.dx); let e = yaw - o.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); o.yaw += e * (dt > 0 ? 1 - Math.exp(-dt * 5) : 1); const cx = Math.cos(o.yaw), cy = Math.sin(o.yaw); if (D < 90) { let to = 0; for (const n of this.out.values()) { if (n === o) continue; const a = n.x - s.x, b = n.y - s.y, ahead = a * cx + b * cy, left = b * cx - a * cy, far = q.k === 2 ? 9 : 3.2; if (ahead < -1.6 || ahead > far || Math.abs(left) > 1.5) continue; to = Math.max(to, (q.k === 2 ? 1.15 : .45) * (q.k >= n.p.k ? 1 : .3)); } o.aside += (to - o.aside) * (dt > 0 ? 1 - Math.exp(-dt * 2.2) : 1); } const side = q.off * (q.k === 2 ? 1.6 : 1) - o.aside * (q.k === 2 && s.cross ? .5 : 1), X = s.x + cy * side, Y = s.y - cx * side, g = this.H.at(X, Y); if (Number.isFinite(g)) o.z += (g + this.rise(s.road) - o.z) * (dt > 0 ? 1 - Math.exp(-dt * 9) : 1);
      const d3 = Math.hypot(X - x, o.z + 1 - p.y, Y - y), solid = o.fade * THREE.MathUtils.smoothstep(d3, .7, 1.5), gait = q.k + 1, size = (q.k === 0 ? .90 : .95) + .13 * r(11), stride = q.k === 0 ? 1.45 * size : q.k === 1 ? 2.15 : 5.47, f = (t * q.speed + q.s0) / stride * Math.PI * 2 % (Math.PI * 2000), light = warm || q.k > 0, T = light ? TOP.warm : TOP.cold, pick = (a: number[], k: number) => a[Math.floor(r(k) * a.length)];
      const draw = (k: number, X: number, Y: number, f: number, sz: number) => { const near = d3 < NEAR, B = near ? this.near : this.wide; this.Q.setFromAxisAngle(this.Y, o.yaw); this.M.compose(this.V.set(X, o.z, -Y), this.Q, this.S.set(sz, sz, sz)); const i = [f, gait, solid, r(k + 1)], coat = light ? .1 * r(k + 2) : .45 + .55 * r(k + 2), cut = (warm || q.k === 1) ? (r(k + 3) < .75 ? 1 : 0) + (r(k + 4) < (q.k ? .8 : .42) ? 2 : 0) : 0, extra = (r(k + 5) < (q.k === 1 ? 0 : .28) ? 1 : 0) + (r(k + 6) < .42 ? 2 : 0); B[0].add(this.M, i, [pick(T, k + 7), pick(LEGS, k + 8), pick(SKIN, k + 9), pick(HAIR, k + 10)], [coat * (q.k ? .3 : 1), cut, extra, pick(BAG, k + 11)]); if (q.k === 2) B[1].add(this.M, i, [0, 0, 0, 0], [0, 0, 0, pick(BIKE, k + 12)]); if (near && solid > .1) this.stir += q.speed * dt * 10; this.count++; };
      draw(20, X, Y, f, size); if (q.pal) { o.tight += ((s.cross ? .3 : 0) - o.tight) * Math.min(1, dt * 2); const l = .62 - o.tight, a = X - cy * l - cx * .1, b = Y + cx * l - cy * .1; draw(60, a, b, f * 1.0 + 2.2, .90 + .13 * r(71)); }
    }
    const eye = p; for (const g of this.guests) { const D = Math.hypot(g.x - eye.x, g.y + eye.z, g.z - eye.y); if (D > R * 1.6) continue; const r = (k: number) => rnd(g.seed * 131 + k), pick = (a: number[], k: number) => a[Math.floor(r(k) * a.length)], B = D < NEAR ? this.near : this.wide; this.M.compose(this.V.set(g.x, g.z, -g.y), this.Q.setFromAxisAngle(this.Y, g.yaw), this.S.set(1, 1, 1)); B[0].add(this.M, [g.f, 4, 1, r(1)], [pick(TOP.warm, 2), pick(LEGS, 3), pick(SKIN, 4), pick(HAIR, 5)], [.5, warm ? 1 : 0, r(6) < .4 ? 2 : 0, 0]); this.count++; }
    for (const b of [...this.near, ...this.wide]) b.done();
  }
}
