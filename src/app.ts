// What the visitor does: go to places, change the time, switch layers, and pick things in the world to read about.
import * as THREE from 'three';
import type { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { instant, wall } from './engine/clock';
import type { Level, Pace } from './engine/pace';
import type { Post } from './engine/post';
import type { Weather } from './live/feed';
import { LiveLayer } from './live/live';
import { LiveCards } from './ui/live';
import type { Fall } from './world/fall';
import { plantCard } from './ui/plants';
import { Ui, type Card, type Layer } from './ui/ui';
import type { Far } from './world/far';
import type { Heights } from './world/ground';
import type { Stream } from './world/stream';
import type { Trees } from './world/trees';

export interface World { cam: THREE.PerspectiveCamera; ctl: MapControls; canvas: HTMLCanvasElement; r: THREE.WebGLRenderer; post: Post; scene: THREE.Scene; H: Heights; trees: Trees; far: Far; stream: Stream; base: string; arboretum: boolean; level(): Level; view(x: number, y: number, h: number, head: number, pitch: number): void; paint(when: Date, final: boolean): void; fall: Fall; sky(w: Weather | null): void }
/** Something that can be picked. It gets the point under the pointer and the ray to it, and answers with a card if the point is its own. */
export type Picker = (at: THREE.Vector3 | null, ray: THREE.Ray, reach: number) => { card: Card; key?: string; ring?: { x: number; y: number; r: number } } | 'done' | null;

export class App {
  ui: Ui; layer: LiveLayer; cards: LiveCards; live = false; pace: Pace | null = null; private wish: Level | null = null; pickers: Picker[] = []; layers: Layer[] = []; onLive: ((on: boolean) => void)[] = []; private fly: ((t: number) => boolean) | null = null; private ring: THREE.Mesh; private minute = -1;
  constructor(private w: World, public when: Date) {
    if (w.arboretum) this.layers.push({ id: 'arboretum', name: 'Arboretum plant records', note: 'Species, names and flowers from the Arnold Arboretum. Off: only trees the laser survey saw, with no names', on: true, set: on => { w.trees.setArboretum(on); w.far.setArboretum(on); this.ui.close(); } });
    const n = 64; this.ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb79ad0).multiplyScalar(1.6), side: THREE.DoubleSide, transparent: true, opacity: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); this.ring.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 6), 3)); const ix: number[] = []; for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); this.ring.geometry.setIndex(ix); this.ring.visible = false; this.ring.frustumCulled = false; this.ring.renderOrder = 900; w.scene.add(this.ring);
    const self = this; this.ui = new Ui({ go: (v, t) => this.go(v, t), when: () => this.when, setWhen: (d, final) => { this.setLive(false); this.when = d; w.paint(d, final); }, now: () => this.setLive(true), panel: () => this.cards.panel(), leave: () => { if (!this.layer.mode) return false; this.layer.leave(); return true; }, live: () => this.live, get layers() { return self.layers; }, arboretum: w.arboretum, base: w.base, canvas: w.canvas, quality: { get: () => self.wish, set: l => { self.wish = l; self.pace?.choose(l); }, now: () => w.level() } });
    this.pickers.push((at, ray, reach) => { const t = w.trees.pick(at, ray, reach); if (!t) return null; const c = plantCard(t.ref.r, t.ref.sp, w.trees.arboretum); return { card: c, ring: { x: t.x, y: -t.y, r: Math.max(.5, t.h < 3 ? t.c * 1.05 : Math.min(2.4, .5 + t.h * .06)) } }; });
    this.layer = new LiveLayer(this, w); this.cards = new LiveCards(this, this.layer); this.layers.unshift({ id: 'transit', name: 'Live trains and buses', note: 'Real vehicles from the MBTA. They show in live view only', on: true, set: on => this.layer.show(on) });
    this.pickers.unshift((_, ray, reach) => { const v = this.layer.on ? this.layer.pick(ray, reach) : null; if (!v) return null; this.cards.vehicle(v.id); return 'done'; }, (at, ray) => {
      if (!at || !this.layer.net.stops.length) return null; const D = at.distanceTo(ray.origin), slack = Math.min(14, D * .015), d = (this.layer.feeds.dock.data ?? []).map(q => [Math.hypot(q.x - at.x, q.y + at.z), q] as const).sort((a, b) => a[0] - b[0])[0]; if (d && d[0] < 5 + slack && at.y - this.w.H.at(at.x, -at.z) < 3) { this.cards.dock(d[1].id); this.mark({ x: d[1].x, y: d[1].y, r: 5 }); return 'done'; } const s = this.layer.stop(at.x, -at.z, slack); if (!s || s.t && at.y - this.w.H.at(at.x, -at.z) > 4 + slack) return null; this.cards.stop(s); if (s.t) this.mark({ x: s.x, y: s.y, r: 1.1 }); return 'done'; });
    // A click is a press that did not turn into a drag.
    let down: { x: number; y: number; t: number } | null = null; const c = w.canvas; c.addEventListener('pointerdown', e => { this.stop(); down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; }); c.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && e.timeStamp - down.t < 600) this.pick(e.clientX / innerWidth, e.clientY / innerHeight); down = null; }); c.addEventListener('wheel', () => this.stop(), { passive: true });
    w.ctl.listenToKeyEvents(c); c.addEventListener('keydown', e => { if (e.key === 'Enter') this.pick(.5, .5); else if (e.key.startsWith('Arrow')) { this.stop(); e.preventDefault(); } else if ('+=-_'.includes(e.key)) { this.stop(); const o = w.cam.position.clone().sub(w.ctl.target), L = o.length(); w.cam.position.copy(w.ctl.target).addScaledVector(o, Math.min(w.ctl.maxDistance, Math.max(w.ctl.minDistance, L * ('+='.includes(e.key) ? .85 : 1.18))) / L); } });
  }
  /** Where the visitor is, for lists that put the nearest first: under the camera, or what it looks at from high up. */
  get eye() { const { cam, ctl, H } = this.w, p = cam.position, g = H.at(p.x, -p.z), t = p.y - (Number.isFinite(g) ? g : 15) > 60 ? ctl.target : p; return { x: t.x, y: -t.z }; }
  /** Go and look at a spot on the ground from a few steps away, keeping the present direction. */
  see(x: number, y: number, back: number) { const d = new THREE.Vector3(); this.w.cam.getWorldDirection(d); let a = Math.atan2(d.x, -d.z); if (!Number.isFinite(a)) a = 0; const h = back > 30 ? back * .7 : 3.2; this.layer.leave(true); this.go([x - Math.sin(a) * back, y - Math.cos(a) * back, h, a * 180 / Math.PI, -Math.atan2(h - 1.5, back) * 180 / Math.PI]); }
  /** A short message at the foot of the page. */
  say(text: string) { const n = document.getElementById('note')!; n.textContent = text; clearTimeout(this.hush); this.hush = window.setTimeout(() => { if (n.textContent === text) n.textContent = ''; }, 7000); } private hush = 0;
  lost(why: string) { this.say(why); }
  setLive(on: boolean) { if (!on && this.live && this.layer.list.length) this.say('Live trains and buses are hidden while you look at another time.'); if (on) { this.when = wall(); this.minute = this.when.getMinutes(); this.w.paint(this.when, true); } if (on === this.live) return; this.live = on; void this.layer.set(on); for (const f of this.onLive) f(on); }
  /** Read what stands at a point of the screen, given from 0 to 1 across and down. */
  pick(u: number, v: number) {
    const { cam } = this.w, ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(u * 2 - 1, 1 - v * 2), cam); const far = this.w.post.distance(u, 1 - v, cam, ray.ray.direction), at = far < 6000 ? ray.ray.at(far, new THREE.Vector3()) : null;
    for (const p of this.pickers) { const hit = p(at, ray.ray, far); if (!hit) continue; if (hit === 'done') return hit; const gone = hit.card.gone; this.mark(hit.ring); hit.card.gone = () => { this.mark(); gone?.(); }; const r = hit.ring; this.ui.show(hit.card, hit.key ?? 'card'); this.mark(r); return hit; }
    if (this.ui.showing && !['Live', 'Places', 'Time', 'Layers', 'About'].includes(this.ui.showing)) this.ui.close(); return null;
  }
  /** A lilac ring on the ground around whatever has been picked. */
  mark(o?: { x: number; y: number; r: number }) { this.ring.visible = !!o; if (!o) return; const p = this.ring.geometry.getAttribute('position') as THREE.BufferAttribute, n = p.count / 2 - 1, w = Math.max(.07, o.r * .09); for (let i = 0; i <= n; i++) for (const k of [0, 1]) { const a = i / n * Math.PI * 2, r = o.r + k * w, x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r; p.setXYZ(i * 2 + k, x, this.w.H.at(x, y) + .06, -y); } p.needsUpdate = true; }
  stop() { if (this.fly) { this.fly = null; const d = new THREE.Vector3(); this.w.cam.getWorldDirection(d); this.w.ctl.target.copy(this.w.cam.position).addScaledVector(d, 30); } }
  /** Travel to a view. Visitors who ask for less motion are taken there at once. t: "MM-DDTHH:MM", a day and time worth seeing it at. */
  go(v: number[], t?: string) {
    const { cam, ctl } = this.w, V = v as [number, number, number, number, number]; if (t) { this.setLive(false); const y = this.when.getFullYear(); this.when = new Date(`${y}-${t}`); this.w.paint(this.when, true); } this.stop(); this.layer.leave(true); this.mark();
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(); this.w.view(...V); const p1 = cam.position.clone(), q1 = cam.quaternion.clone(), t1 = ctl.target.clone(), L = p0.distanceTo(p1);
    const land = () => { let n = 0; const me = this.fly = () => { if (this.fly !== me) return false; if (!this.w.stream.settled && n++ < 1200) return true; this.w.view(...V); return false; }; };      // once the ground there has loaded in full, stand exactly on it
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || L < .5) { land(); return; }
    cam.position.copy(p0); cam.quaternion.copy(q0); const T = Math.min(4600, 900 + L * 1.5), up = L < 60 ? 0 : Math.min(340, L * .2); let s0 = 0; this.fly = now => { s0 ||= now; const u = Math.min(1, (now - s0) / T), e = u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2; cam.position.lerpVectors(p0, p1, e); cam.position.y += up * Math.sin(Math.PI * e); cam.quaternion.slerpQuaternions(q0, q1, e); if (up) { const k = Math.sin(Math.PI * e) * Math.min(.5, up / 400); cam.rotateX(-k * .8); } if (u < 1) return true; ctl.target.copy(t1); land(); return true; };
  }
  /** Runs before each frame. Returns true while the camera is being carried. */
  tick(now: number) { if (this.live) { const m = new Date().getMinutes(); if (m !== this.minute) { this.minute = m; this.when = wall(); this.w.paint(this.when, true); } } if (this.layer.tick()) return true; if (!this.fly) return false; const f = this.fly; if (!f(now) && this.fly === f) this.fly = null; return !!this.fly; }
}
export { instant };
