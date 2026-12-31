// Brings full-detail tiles in around the viewer and lets them go again, a little work at a time so the picture never stalls.
import * as THREE from 'three';
import { cellMeshes, signMesh } from './buildings';
import type { Far } from './far';
import { groundMeshes, type Heights } from './ground';
import { parked } from './cars';
import type { Lamp } from './street';
import type { Trees } from './trees';

interface Tile { key: string; i: number; j: number; state: 'loading' | 'mounting' | 'ready'; group: THREE.Group; detail: THREE.Mesh[]; lamps: Lamp[]; cars: { x: number; z: number; c: number; s: number; l: number; w: number }[]; info: any[]; stops: any[]; docks: number[][]; todo: (() => THREE.Object3D[])[]; hidden: THREE.Object3D[] }
export class Stream {
  group = new THREE.Group(); tiles = new Map<string, Tile>(); radius = 330; version = 0; /** A second spot to make ready ahead of time, for a cut to it. */ also: THREE.Vector3 | null = null; /** Tiles that stay in full from much further off, because the eye rests on them. */ held = new Set<string>(); failed = new Set<string>(); private idle: Worker[] = []; private queue: Tile[] = []; private box = new THREE.Vector3();
  constructor(private base: string, private far: Far, private H: Heights, private trees: Trees, workers = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2))) {
    for (let k = 0; k < workers; k++) { const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); w.onmessage = e => { this.idle.push(w); this.got(e.data); this.pump(); }; this.idle.push(w); }
  }
  private dist(i: number, j: number, c: THREE.Vector3) { const x = Math.max(i * 250 - c.x, 0, c.x - i * 250 - 250), z = Math.max(-(j + 1) * 250 - c.z, 0, c.z + j * 250), g = this.far.height(c.x, -c.z), y = Math.max(0, c.y - (Number.isFinite(g) ? g : 20) - 12); return Math.hypot(x, y, z); }
  /** True once everything wanted here is standing. */
  get settled() { return ![...this.tiles.values()].some(t => t.state !== 'ready'); }
  /** Whether the ground under a point stands in full. Places outside the map never will, so they count as ready. */
  has(x: number, z: number) { const k = `${Math.floor(x / 250)},${Math.floor(-z / 250)}`; return this.tiles.get(k)?.state === 'ready' || !this.far.full.has(k) || this.failed.has(k); }
  private want(key: string, i: number, j: number) { const t: Tile = { key, i, j, state: 'loading', group: new THREE.Group(), detail: [], lamps: [], cars: [], info: [], stops: [], docks: [], todo: [], hidden: [] }; this.tiles.set(key, t); this.queue.push(t); }
  update(cam: THREE.Camera) {
    const c = this.box.copy(cam.position), R = this.radius, n = Math.ceil((R + 60) / 250), A = this.also;
    for (const s of A ? [c, A] : [c]) { const ci = Math.floor(s.x / 250), cj = Math.floor(-s.z / 250); for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { const key = `${i},${j}`; if (this.tiles.has(key) || this.failed.has(key) || !this.far.full.has(key) || this.dist(i, j, s) > R + 40) continue; this.want(key, i, j); } }
    for (const key of this.held) { const [i, j] = key.split(',').map(Number); if (this.dist(i, j, c) > 900) this.held.delete(key); else if (!this.tiles.has(key) && !this.failed.has(key) && this.far.full.has(key)) this.want(key, i, j); }
    for (const t of [...this.tiles.values()]) if (!this.held.has(t.key) && this.dist(t.i, t.j, c) > R + 150 && (!A || this.dist(t.i, t.j, A) > R + 150)) this.drop(t);
    if (this.queue.length) { const d = new THREE.Vector3(); cam.getWorldDirection(d); const near = (t: Tile) => this.dist(t.i, t.j, c) - 90 * ((t.i * 250 + 125 - c.x) * d.x + (-(t.j * 250 + 125) - c.z) * d.z) / (Math.hypot(t.i * 250 + 125 - c.x, -(t.j * 250 + 125) - c.z) || 1); this.queue.sort((a, b) => near(a) - near(b)); this.pump(); }
    this.mount();
  }
  private pump() { while (this.idle.length && this.queue.length) { const t = this.queue.shift()!; if (this.tiles.get(t.key) !== t) continue; this.idle.pop()!.postMessage({ key: t.key, url: new URL(`${this.base}full/${t.i}_${t.j}.bin.gz`, location.href).href }); } }
  private got({ key, o, error }: any) {
    const t = this.tiles.get(key); if (!t || t.state !== 'loading') return; if (error) { console.warn('tile', key, error); this.failed.add(key); this.tiles.delete(key); return; }
    t.state = 'mounting'; t.lamps = o.lamps; t.info = o.info; t.stops = o.stops; t.docks = o.docks; t.cars = (o.cars as number[][]).map(c => ({ x: c[0], z: -c[1], c: c[3], s: -c[4], l: 2.3, w: .95 }));
    // Shop windows spill light onto the sidewalk in their own colour and strength.
    for (const g of o.signs) { const [i, c] = ([[0, [1, 1, 1]], [.55, [1, .62, .32]], [.7, [1, .82, .58]], [1.5, [.88, .96, 1]], [.9, [1, .92, .8]], [.35, [.93, .96, 1]], [.4, [1, .4, .2]]] as [number, [number, number, number]][])[(g.use ?? 0) % 16]; for (const q of g.w > 5 ? [-.28, .28] : [0]) t.lamps.push({ x: g.p[0] + g.n[0] * 1.3 + g.d[0] * q * g.w, y: g.p[1] + g.n[1] * 1.3 + g.d[1] * q * g.w, z: g.p[2] - .4, g: g.p[2] - 3, c, r: 8, i }); }
    const own = this.far.first(t.key), det = (l: THREE.Mesh[]) => { t.detail.push(...l); return l; };
    t.todo = [() => groundMeshes(o), () => cellMeshes(o.shell, false, own), () => cellMeshes(o.glass, true, own), () => cellMeshes(o.street), () => det([...cellMeshes(o.detail, false, own)]), () => { const s = signMesh(o.signs); return [...det([...cellMeshes(o.streetD)]), ...parked(o.cars), ...(s ? [s] : []), ...(o.monument ? cellMeshes(o.monument) : [])]; }];
    t.group.userData.finish = () => { this.H.add(t.key, o.patch); this.trees.add(t.key, o.trees, o.species, o.shrubs); };
  }
  /** Hand one buffer a frame to the graphics chip, then show the whole tile at once in place of its light version. */
  /** While something hides the world: as many buffers as fit into so many milliseconds. */
  rush(ms: number) { const t = performance.now(); while (performance.now() - t < ms && this.mount()); }
  private mount() {
    for (const t of this.tiles.values()) { if (t.state !== 'mounting') continue; const f = t.todo.shift();
      if (f) { const l = f(); for (const m of l) { const g = (m as THREE.Mesh).geometry; m.userData.range = g.drawRange.count; m.userData.cull = m.frustumCulled; m.userData.casts = m.castShadow; m.castShadow = false; m.frustumCulled = false; g.setDrawRange(0, 0); m.matrixAutoUpdate = false; m.updateMatrix(); t.group.add(m); t.hidden.push(m); } if (!t.group.parent) this.group.add(t.group); return true; }
      for (const m of t.hidden) { (m as THREE.Mesh).geometry.setDrawRange(0, m.userData.range); m.frustumCulled = m.userData.cull; m.castShadow = m.userData.casts; } t.hidden = []; t.group.userData.finish(); t.state = 'ready'; this.far.setFull(t.i, t.j, true); this.version++; return true; }
    return false;
  }
  private drop(t: Tile) {
    this.tiles.delete(t.key); if (t.state === 'ready') { this.far.setFull(t.i, t.j, false); this.H.remove(t.key); this.trees.remove(t.key); this.version++; } this.group.remove(t.group);
    t.group.traverse(m => { const g = (m as THREE.Mesh).geometry; if (!g) return; if (m.userData.shared) { for (const k of m.userData.shared as string[]) g.deleteAttribute(k); g.setIndex(null); (m as THREE.InstancedMesh).dispose(); } g.dispose(); const s = (m as THREE.Mesh).material as THREE.Material; if (s?.userData.own) { s.userData.own(); s.dispose(); } });
  }
}
