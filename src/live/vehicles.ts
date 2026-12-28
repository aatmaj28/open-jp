// Draws the live vehicles: each one is put together from its parts, laid along its path, and drawn in full only when it is near.
import * as THREE from 'three';
import { ROWS, SIGN, materials, shape, type Part } from './models';
import type { Live } from './motion';
import { spot, type Spot } from './routes';

/** One body of a vehicle. c: how far its middle is behind the front of the vehicle. a and b: how far the two points that follow the road are behind the front. */
interface Body { p: Part; c: number; a: number; b: number; flip?: boolean; hitch?: number; half: [number, number, number] }
const H: Record<Part, [number, number, number]> = { bus: [6.2, 1.3, 3.4], longFront: [4.7, 1.3, 3.4], longBack: [4.2, 1.3, 3.4], orange: [9.9, 1.41, 3.7], green7: [5.5, 1.32, 3.6], mid7: [.3, 1.2, 3.6], green8: [4.7, 1.32, 3.6], mid8: [1.45, 1.32, 3.6], engine: [10.45, 1.53, 4.5], coach: [12.95, 1.53, 4.7] };
export const COACHES = 6;
export function bodies(L: Pick<Live, 'kind' | 'len' | 'r'>): Body[] {
  const O: Body[] = [], add = (p: Part, c: number, a: number, b: number, flip = false, hitch?: number) => O.push({ p, c, a, b, flip, hitch, half: H[p] });
  if (L.kind === 'bus') add('bus', 6.2, 2.2, 9.39); else if (L.kind === 'long') { add('longFront', 4.7, 2.2, 8.02); add('longBack', 13.93, 9.73, 15.09, false, 9.73); }
  else if (L.kind === 'orange') for (let i = 0; i < 6; i++) add('orange', 9.9 + i * 20.1, 3 + i * 20.1, 16.8 + i * 20.1, i % 2 > 0);
  else if (L.kind === 'green7' || L.kind === 'green8') for (let i = 0; i * 23 < L.len - 1; i++) { const o = i * 23, n = parseInt((L.r.cars.length ? L.r.cars : L.r.label.split('-'))[i]) || 0, v = n ? n < 3800 : L.kind === 'green7', k = v ? 'green7' : 'green8', e = v ? 22.5 : 22.6, m = e / 2, h = H[k][0] + (v ? 0 : -.025); add(k, o + h, o + 3.4, o + m); add(v ? 'mid7' : 'mid8', o + m, o + m - 1.2, o + m + 1.2); add(k, o + e - h, o + m, o + e - 3.4, true); }
  else { const out = L.r.dir === 0, all = 21.2 + COACHES * 26.2, E = out ? 10.45 : all - 10.45; add('engine', E, E - 6.6, E + 6.6, !out); for (let i = 0; i < COACHES; i++) { const c = (out ? 21.2 : 0) + 12.95 + i * 26.2; add('coach', c, c - 9.75, c + 9.75, out); } }
  return O;
}
export interface Drawn { v: Live; part: number; m: THREE.Matrix4; half: [number, number, number]; near: boolean }
class Batch {
  mesh: THREE.InstancedMesh[] = []; n = 0; private cap = 0; private inst!: THREE.InstancedBufferAttribute; private mats!: THREE.InstancedBufferAttribute; constructor(private part: Part, private far: boolean, private group: THREE.Group) {}
  private grow() { this.cap = Math.max(8, this.cap * 2); const s = shape(this.part, this.far), a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4), m = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 16), 16); if (this.inst) { a.array.set(this.inst.array); m.array.set(this.mats.array); } a.setUsage(THREE.DynamicDrawUsage); m.setUsage(THREE.DynamicDrawUsage); this.inst = a; this.mats = m; for (const o of this.mesh) { this.group.remove(o); o.geometry.dispose(); o.dispose(); }
    this.mesh = (['o', 'g'] as const).map(k => { const g = new THREE.BufferGeometry(), q = s[k]; for (const n of ['position', 'normal', 'aC']) g.setAttribute(n, q.getAttribute(n)); g.setIndex(q.index); g.setAttribute('aI', a); const o = new THREE.InstancedMesh(g, k === 'o' ? materials.solid : materials.glass, this.cap); o.instanceMatrix = m; o.frustumCulled = false; o.castShadow = k === 'o' && !this.far; o.receiveShadow = true; o.renderOrder = k === 'o' ? 2 : 1200; o.count = 0; this.group.add(o); return o; }); }
  add(m: THREE.Matrix4, fade: number, sign: number, seed: number, lead: number) { if (this.n >= this.cap) this.grow(); m.toArray(this.mats.array, this.n * 16); (this.inst.array as Float32Array).set([fade, sign, seed, lead], this.n * 4); this.n++; }
  done() { for (const o of this.mesh) { o.count = this.n; o.visible = this.n > 0; } if (this.n) { this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, this.n * 4); this.inst.needsUpdate = true; this.mats.clearUpdateRanges(); this.mats.addUpdateRange(0, this.n * 16); this.mats.needsUpdate = true; } this.n = 0; }
}

/** The lit signs and painted numbers. Each vehicle close by has one row of a shared sheet. */
class Signs {
  private W = 512; private h = 32; private data = new Uint8Array(this.W * this.h * ROWS * 4); private tex = new THREE.DataTexture(this.data, this.W, this.h * ROWS); private row = new Map<string, { i: number; used: number }>(); private c = document.createElement('canvas'); private x: CanvasRenderingContext2D; private ready = false;
  constructor() { this.c.width = this.W; this.c.height = this.h; this.x = this.c.getContext('2d', { willReadFrequently: true })!; this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true; SIGN.value = this.tex; }
  get(route: string, to: string, num: string, now: number) {
    const k = `${route}|${to}|${num}`, had = this.row.get(k); if (had) { had.used = now; return had.i; } let i = this.row.size; if (i >= ROWS) { let old = ''; let t = Infinity; for (const [q, v] of this.row) if (v.used < t) { t = v.used; old = q; } i = this.row.get(old)!.i; this.row.delete(old); } this.row.set(k, { i, used: now });
    const { x, W, h } = this, w = W * .78; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, h); x.fillStyle = '#fff'; x.textBaseline = 'middle'; const put = (t: string, a: number, b: number, sq: number, mid = false) => { x.font = '700 27px Atkinson, sans-serif'; const m = x.measureText(t).width * sq, k = Math.min(1, (b - a) / m) * sq; x.setTransform(k, 0, 0, 1, mid ? (a + b - m * k / sq) / 2 : a, 0); x.fillText(t, 0, h / 2 + 2); x.setTransform(1, 0, 0, 1, 0, 0); };
    if (route) { put(route, 5, w * .2, 1.65); put(to, w * .23, w - 5, 1.65); } else put(to, 5, w - 5, 1.65, true); put(num, W * .8 + 3, W - 3, 1.5, true);
    const px = x.getImageData(0, 0, W, h).data; for (let y = 0; y < h; y++) { const o = (i * h + h - 1 - y) * W * 4; this.data.set(px.subarray(y * W * 4, (y + 1) * W * 4), o); if (this.ready) this.tex.addUpdateRange(o, W * 4); } this.tex.needsUpdate = true; return i;
  }
  /** After the first whole upload, only the rows that change are sent. */
  sent() { this.ready = true; }
}

export class Vehicles {
  group = new THREE.Group(); drawn: Drawn[] = []; near = 110; far = 5200; /** Changes whenever something close enough to cast a shadow has moved. */ stir = 0; private batch = new Map<string, Batch>(); private signs = new Signs(); private A = {} as Spot; private B = {} as Spot;
  private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3(); private F = new THREE.Frustum(); private S = new THREE.Sphere(); private PV = new THREE.Matrix4(); private hitch = new THREE.Vector3(); private pool: THREE.Matrix4[] = [];
  /** The front of the vehicle a distance behind its nose, on its path. */
  private put(L: Live, back: number, o: Spot) { if (L.path) { spot(L.path, L.s - L.push - back, o); o.x += L.slip[0]; o.y += L.slip[1]; o.z += L.slip[2]; } else { o.x = L.x - L.dx * back; o.y = L.y - L.dy * back; o.z = L.z; o.u = o.off = false; o.dx = L.dx; o.dy = L.dy; } return o; }
  update(list: Iterable<Live>, cam: THREE.PerspectiveCamera, now: number, ridden: string | null = null) {
    this.drawn.length = 0; let used = 0; this.F.setFromProjectionMatrix(this.PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const p = cam.position;
    for (const L of list) {
      if (L.fade <= .004) continue; const rail = L.kind !== 'bus' && L.kind !== 'long', up = rail ? (L.kind.startsWith('green') ? .02 : .20) : .02, B = bodies(L), rough = Math.hypot(L.x - p.x, L.y + p.z); if (rough > this.far) continue; let sign = -1;
      B.forEach((b, i) => {
        const a = this.put(L, b.a, this.A); if (a.off) return; const ax = a.x, ay = a.y, az = a.z, ua = a.u; const c = this.put(L, b.b, this.B); if (c.off || ua && c.u && ridden !== L.id) return; let X = this.X; const A3 = this.S.center; if (b.hitch !== undefined && i) A3.copy(this.hitch); else A3.set(ax, az + up, -ay); X.set(A3.x - c.x, A3.y - (c.z + up), A3.z + c.y); const l = X.length() || 1; X.multiplyScalar(1 / l); const m = this.pool[used] ??= new THREE.Matrix4(); used++;
        const px = A3.x - X.x * (b.c - b.a), py = A3.y - X.y * (b.c - b.a), pz = A3.z - X.z * (b.c - b.a); if (b.flip) X.negate(); this.Z.set(-X.z, 0, X.x).normalize(); this.Y.crossVectors(this.Z, X); m.makeBasis(X, this.Y, this.Z).setPosition(px, py, pz); if (L.kind === 'long' && i === 0) this.hitch.set(-b.half[0] - .33, 0, 0).applyMatrix4(m);
        const D = Math.hypot(px - p.x, py - p.y, pz - p.z), near = D < this.near + b.half[0] || ridden === L.id && D < 80; this.S.center.set(px, py + 1.8, pz); this.S.radius = b.half[0] + 3; if (!this.F.intersectsSphere(this.S) && D > 70 && ridden !== L.id) return; this.drawn.push({ v: L, part: i, m, half: b.half, near });
        if (D < 320 && sign < 0) sign = this.signs.get(L.kind === 'bus' || L.kind === 'long' ? L.r.route.length > 5 ? 'T' : L.r.route === '708' ? 'CT3' : L.r.route : L.kind.startsWith('green') ? L.r.route.slice(-1) : '', L.r.to || '', L.r.label.split('-')[0], now); const num = L.kind === 'orange' && L.r.cars[i] ? this.signs.get('', L.r.to || '', L.r.cars[i], now) : sign; const k = b.p + near; let q = this.batch.get(k); if (!q) this.batch.set(k, q = new Batch(b.p, !near, this.group)); q.add(m, L.fade, D < 320 ? num : 0, (parseInt(L.r.label) || 7) % 97 + i * 1.7, i === 0 ? 1 : 0);
        if (near && D < 130 && L.v > .05) this.stir += L.v;
      });
    }
    for (const b of this.batch.values()) b.done(); this.signs.sent();
  }
  private I = new THREE.Matrix4(); private R = new THREE.Ray(); private Bx = new THREE.Box3(); private hit = new THREE.Vector3();
  /** The vehicle a ray meets first, if it meets one before `reach`. Small and distant ones are easier to hit than they look. */
  pick(ray: THREE.Ray, reach: number, slack: number) { let best: Drawn | null = null, bd = Infinity; for (const d of this.drawn) { const D = this.hit.setFromMatrixPosition(d.m).distanceTo(ray.origin), g = Math.min(12, D * slack); this.I.copy(d.m).invert(); this.R.copy(ray).applyMatrix4(this.I); this.Bx.min.set(-d.half[0] - g, -.2, -d.half[1] - g); this.Bx.max.set(d.half[0] + g, d.half[2] + g, d.half[1] + g); const h = this.R.intersectBox(this.Bx, this.hit); if (!h) continue; const t = h.applyMatrix4(d.m).distanceTo(ray.origin); if (t < bd && t < reach + 3) { bd = t; best = d; } } return best ? { v: best.v, at: bd } : null; }
}
