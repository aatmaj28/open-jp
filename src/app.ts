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
import { Finder, type Hit } from './ui/find';
import { h } from './ui/dom';
import { homeCard } from './ui/home';
import { placesIn, tell } from './world/hours';
import { golden } from './engine/sun';
import { read, write, type View } from './link';
import { AHEAD, Walk } from './walk';
import { Stroll } from './ui/stroll';
import { Homes } from './world/homes';
import { BIKE, Lines } from './world/lines';
import { Paint, SHADES, type Shade } from './world/paint';
import { Solid } from './world/solid';
import type { Far } from './world/far';
import type { Heights } from './world/ground';
import type { Road } from './world/road';
import type { Stream } from './world/stream';
import type { Trees } from './world/trees';

export interface World { cam: THREE.PerspectiveCamera; ctl: MapControls; canvas: HTMLCanvasElement; r: THREE.WebGLRenderer; post: Post; scene: THREE.Scene; H: Heights; trees: Trees; far: Far; stream: Stream; base: string; arboretum: boolean; crowd(on: boolean): void; road: Road; level(): Level; view(x: number, y: number, h: number, head: number, pitch: number): void; paint(when: Date, final: boolean): void; fall: Fall; sky(w: Weather | null): void; /** Whether winter snow lies outside live view, or a wish for it. null when it is not winter. */ snow(on?: boolean): boolean | null; /** Stand at an exact spot: metres east, north and up, compass direction and tilt. */ place(at: number[]): void; /** Draw one large picture, so many pixels along its longer side. */ shot(long: number): HTMLCanvasElement }
/** Something that can be picked. It gets the point under the pointer and the ray to it, and answers with a card if the point is its own. */
export type Picker = (at: THREE.Vector3 | null, ray: THREE.Ray, reach: number) => { card: Card; key?: string; ring?: { x: number; y: number; r: number } } | 'done' | null;

export class App {
  ui: Ui; layer: LiveLayer; cards: LiveCards; live = false; pace: Pace | null = null; private wish: Level | null = null; pickers: Picker[] = []; layers: Layer[] = []; onLive: ((on: boolean) => void)[] = []; private fly: ((t: number) => boolean) | null = null; private ring: THREE.Mesh; private minute = -1; homes: Homes; paint: Paint; finder: Finder; lines: Lines; solid: Solid; walk: Walk; stroller: Stroll; private edge: THREE.Mesh;
  constructor(private w: World, public when: Date) {
    if (w.arboretum) this.layers.push({ id: 'arboretum', name: 'Arboretum plant records', note: 'Species, names and flowers from the Arnold Arboretum. Off: only trees the laser survey saw, with no names', on: true, set: on => { w.trees.setArboretum(on); w.far.setArboretum(on); this.ui.close(); } });
    const n = 64; this.ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb79ad0).multiplyScalar(1.6), side: THREE.DoubleSide, transparent: true, opacity: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); this.ring.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 6), 3)); const ix: number[] = []; for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); this.ring.geometry.setIndex(ix); this.ring.visible = false; this.ring.frustumCulled = false; this.ring.renderOrder = 900; w.scene.add(this.ring);
    this.edge = new THREE.Mesh(new THREE.BufferGeometry(), this.ring.material); this.edge.visible = false; this.edge.frustumCulled = false; this.edge.renderOrder = 900; w.scene.add(this.edge);
    this.homes = new Homes(w.base); this.finder = new Finder(w.base); this.paint = new Paint(this.homes, w.far, w.trees); this.solid = new Solid(w.H, w.stream, w.trees); this.lines = new Lines(w.base, () => this.layer.routes()); w.scene.add(this.lines.group);
    this.walk = new Walk(w.cam, w.canvas, this.solid, () => this.rise()); this.walk.inside = (x, z) => this.homes.ready && this.homes.at(x, -z) >= 0; this.walk.lens = () => document.body.classList.contains('photo'); this.walk.day = () => ({ when: this.when, temp: this.live ? this.layer.feeds.sky.data?.temp ?? null : null }); w.scene.add(this.walk.hero.group); this.walk.changed.push(() => { if (!this.walk.on) this.say(''); this.ui.walking(this.walk.on); w.ctl.enabled = !this.walk.on; });
    this.layers.push({ id: 'lots', name: 'Lot lines', note: 'Property lines from the City of Boston', on: false, set: on => this.lines.show('lots', on) }, { id: 'routes', name: 'Train and bus routes', note: 'MBTA lines and stops in this area', on: false, set: on => this.lines.show('routes', on), key: [['Orange Line', '#ed8b00'], ['Green Line', '#00843d'], ['Commuter rail', '#80276c'], ['Buses', '#ffc72c']] }, { id: 'bikes', name: 'Bike lanes and paths', note: 'From the City’s bike network', on: false, set: on => this.lines.show('bikes', on), key: BIKE });
    this.layers.push({ id: 'people', name: 'People and boats', note: 'Simulated: walkers, runners, cyclists on paths, and boats on the pond in season. Nobody here is real', on: true, set: on => w.crowd(on) }, { id: 'traffic', name: 'Cars and cyclists', note: 'Simulated traffic on the real lanes, stop signs and signals. No car here is a real one', on: true, set: on => { w.road.on = on; } });
    const self = this; this.ui = new Ui({ go: (v, t) => this.go(v, t), when: () => this.when, setWhen: (d, final) => { this.setLive(false); this.when = d; w.paint(d, final); }, now: () => this.setLive(true), panel: () => this.cards.panel(), leave: () => { if (this.walk.on) { this.rise(); return true; } if (!this.layer.mode) return false; this.layer.leave(); return true; }, live: () => this.live, snow: on => w.snow(on), get layers() { return self.layers; }, arboretum: w.arboretum, base: w.base, canvas: w.canvas, finder: this.finder, paint: this.paint, color: k => this.color(k), eye: () => this.eye, hit: x => void this.hit(x), walk: () => this.stroll(), walking: () => this.walk.on, photo: () => this.photo(), link: () => this.link(), say: t => this.say(t), quality: { get: () => self.wish, set: l => { self.wish = l; self.pace?.choose(l); }, now: () => w.level() } });
    this.stroller = new Stroll(this.walk, { show: (c, k) => this.ui.show(c, k), open: () => this.ui.showing, close: () => this.ui.close() });
    // Someone who clicks their own character has not asked about the tree behind it.
    this.pickers.push((at, ray) => { if (!this.walk.on || this.walk.sight === 'first') return null; const p = this.walk.spot, a = ray.origin, d = ray.direction, k = Math.hypot(d.x, d.z) || 1e-6, u = ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / (k * k), y = a.y + d.y * u; return u > 0 && Math.hypot(a.x + d.x * u - p.x, a.z + d.z * u - p.z) < .3 && y > p.y - .1 && y < p.y + 1.85 && (!at || at.distanceTo(a) > u * .8) ? 'done' : null; });
    this.pickers.push((at, ray, reach) => { const m = w.road.pick(ray, reach); if (!m || at && at.distanceTo(ray.origin) < Math.hypot(m.x - ray.origin.x, m.z - ray.origin.y, m.y + ray.origin.z) - 5) return null; const what = m.bike ? 'cyclist' : 'car'; return { key: 'traffic', card: { title: `Simulated ${what}`, body: [h('p', {}, m.bike ? 'This cyclist is not real. Simulated cyclists keep to streets on the City’s bike network, on the right side, and stop where cars have to.' : 'This car is not real. Simulated cars follow the recorded lanes, one way streets, stop signs and signals, and wait for people, buses and you.'), h('p', { class: 'small' }, 'How many are out is an estimate for the hour. Trains and buses in live view are the real ones.')] } }; });
    this.pickers.push((at, ray, reach) => { if (this.paint.now !== 'none' && this.paint.now !== 'trees') return null; const t = w.trees.pick(at, ray, reach); if (!t) return null; const c = plantCard(t.ref.r, t.ref.sp, w.trees.arboretum); return { card: c, ring: { x: t.x, y: -t.y, r: Math.max(.5, t.h < 3 ? t.c * 1.05 : Math.min(2.4, .5 + t.h * .06)) } }; });
    this.layer = new LiveLayer(this, w); this.cards = new LiveCards(this, this.layer); this.layers.unshift({ id: 'transit', name: 'Live trains and buses', note: 'Real vehicles from the MBTA. They show in live view only', on: true, set: on => this.layer.show(on) });
    this.pickers.unshift((_, ray, reach) => { const v = this.layer.on ? this.layer.pick(ray, reach) : null; if (!v) return null; this.cards.vehicle(v.id); return 'done'; }, (at, ray) => {
      if (!at || !this.layer.net.stops.length) return null; const D = at.distanceTo(ray.origin), slack = Math.min(14, D * .015), d = (this.layer.feeds.dock.data ?? []).map(q => [Math.hypot(q.x - at.x, q.y + at.z), q] as const).sort((a, b) => a[0] - b[0])[0]; if (d && d[0] < 5 + slack && at.y - this.w.H.at(at.x, -at.z) < 3) { this.cards.dock(d[1].id); this.mark({ x: d[1].x, y: d[1].y, r: 5 }); return 'done'; } const s = this.layer.stop(at.x, -at.z, slack); if (!s || s.t && at.y - this.w.H.at(at.x, -at.z) > 4 + slack) return null; this.cards.stop(s); if (s.t) this.mark({ x: s.x, y: s.y, r: 1.1 }); return 'done'; });
    this.pickers.push(at => { if (!at) return null; if (!this.homes.ready) { const [u, v] = this.touched, t = performance.now(); this.homes.load().then(() => { if (this.touched[0] === u && this.touched[1] === v && performance.now() - t < 4000) this.pick(u, v); }).catch(() => this.say('The building records could not be loaded.')); return null; } const i = this.homes.at(at.x, -at.z, .75); if (i < 0) return null; const b = this.homes.get(i), over = at.y - this.w.H.at(at.x, -at.z); return over < .35 && !this.homes.inside(i, at.x, -at.z) || at.y > b.ground + b.height + 6 ? null : { card: this.home(i), key: 'home' }; });
    // A click is a press that did not turn into a drag.
    let down: { x: number; y: number; t: number } | null = null, wait = 0, tap = { x: 0, y: 0, t: -1e9 }, hold = -1, hx = 0, hy = 0, moved = false; const c = w.canvas; this.toe = () => { clearTimeout(wait); };
    c.addEventListener('pointerdown', e => {
      this.stop(); down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
      // One thumb is enough: tap twice and hold, then slide up or down to zoom and sideways to turn.
      if (e.pointerType === 'touch' && e.isPrimary && !this.walk.on && this.layer.mode?.kind !== 'ride' && e.timeStamp - tap.t < 330 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 40) { clearTimeout(wait); hold = e.pointerId; hx = e.clientX; hy = e.clientY; moved = false; down = null; w.ctl.enabled = false; }
    });
    c.addEventListener('pointermove', e => { if (e.pointerId !== hold) return; const dx = e.clientX - hx, dy = e.clientY - hy; if (!moved && Math.hypot(dx, dy) < 8) return; moved = true; hx = e.clientX; hy = e.clientY; this.swing(Math.exp(-dy * .008), -dx * .007); });
    c.addEventListener('pointerup', e => {
      if (e.pointerId === hold) { hold = -1; w.ctl.enabled = !this.walk.on; if (!moved) this.nearer(); tap.t = -1e9; return; }
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && e.timeStamp - down.t < 600) { const u = e.clientX / innerWidth, v = e.clientY / innerHeight; if (e.pointerType === 'touch') { tap = { x: e.clientX, y: e.clientY, t: e.timeStamp }; clearTimeout(wait); wait = window.setTimeout(() => this.pick(u, v), 250); } else this.pick(u, v); } down = null; });
    c.addEventListener('pointercancel', e => { if (e.pointerId === hold) { hold = -1; w.ctl.enabled = !this.walk.on; } down = null; }); c.addEventListener('wheel', () => this.stop(), { passive: true });
    w.ctl.listenToKeyEvents(c); c.addEventListener('keydown', e => { if (this.walk.on && e.key !== 'Enter') { if (e.key.startsWith('Arrow')) e.preventDefault(); return; } if (e.key === 'Enter') this.pick(.5, .5); else if (e.key.startsWith('Arrow')) { this.stop(); e.preventDefault(); } else if ('+=-_'.includes(e.key)) { this.stop(); const o = w.cam.position.clone().sub(w.ctl.target), L = o.length(); w.cam.position.copy(w.ctl.target).addScaledVector(o, Math.min(w.ctl.maxDistance, Math.max(w.ctl.minDistance, L * ('+='.includes(e.key) ? .85 : 1.18))) / L); } });
  }
  /** Where the visitor is, for lists that put the nearest first: under the camera, or what it looks at from high up. */
  get eye() { const { cam, ctl, H } = this.w, p = cam.position, g = H.at(p.x, -p.z), t = p.y - (Number.isFinite(g) ? g : 15) > 60 ? ctl.target : p; return { x: t.x, y: -t.z }; }
  /** Go and look at a spot on the ground from a few steps away, keeping the present direction. */
  see(x: number, y: number, back: number) { const d = new THREE.Vector3(); this.w.cam.getWorldDirection(d); let a = Math.atan2(d.x, -d.z); if (!Number.isFinite(a)) a = 0; const h = back > 30 ? back * .7 : 3.2; this.layer.leave(true); this.go([x - Math.sin(a) * back, y - Math.cos(a) * back, h, a * 180 / Math.PI, -Math.atan2(h - 1.5, back) * 180 / Math.PI]); }
  /** A short message at the foot of the page. */
  say(text: string) { const n = document.getElementById('note')!; n.textContent = text; clearTimeout(this.hush); this.hush = window.setTimeout(() => { if (n.textContent === text) n.textContent = ''; }, 7000); } private hush = 0;
  lost(why: string) { this.say(why); }
  setLive(on: boolean) { const was = this.live; if (!on && was && this.layer.list.length) this.say('Live trains and buses are hidden while you look at another time.'); this.live = on; if (on) { this.when = wall(); this.minute = this.when.getMinutes(); this.w.paint(this.when, true); } if (on === was) return; void this.layer.set(on); for (const f of this.onLive) f(on); }
  private touched = [0, 0];
  /** Read what stands at a point of the screen, given from 0 to 1 across and down. */
  pick(u: number, v: number) { this.touched = [u, v];
    const { cam } = this.w, ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(u * 2 - 1, 1 - v * 2), cam); const far = this.w.post.distance(u, 1 - v, cam, ray.ray.direction), at = far < 6000 ? ray.ray.at(far, new THREE.Vector3()) : null;
    for (const p of this.pickers) { const hit = p(at, ray.ray, far); if (!hit) continue; if (hit === 'done') return hit; const gone = hit.card.gone; this.mark(hit.ring); hit.card.gone = () => { this.mark(); gone?.(); }; const r = hit.ring; this.ui.show(hit.card, hit.key ?? 'card'); this.mark(r); return hit; }
    if (this.ui.showing && !['Live', 'Search', 'Time', 'Layers', 'More'].includes(this.ui.showing)) this.ui.close(); return null;
  }
  /** A lilac ring on the ground around whatever has been picked. */
  mark(o?: { x: number; y: number; r: number }) { this.edge.visible = false; this.ring.visible = !!o; if (!o) return; const p = this.ring.geometry.getAttribute('position') as THREE.BufferAttribute, n = p.count / 2 - 1, w = Math.max(.07, o.r * .09); for (let i = 0; i <= n; i++) for (const k of [0, 1]) { const a = i / n * Math.PI * 2, r = o.r + k * w, x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r; p.setXYZ(i * 2 + k, x, this.w.H.at(x, y) + .06, -y); } p.needsUpdate = true; }
  stop() { if (this.fly) { this.fly = null; const d = new THREE.Vector3(); this.w.cam.getWorldDirection(d); this.aim(d); } this.greet(false); }
  /** Travel to a view. Visitors who ask for less motion are taken there at once. t: "MM-DDTHH:MM", a day and time worth seeing it at. */
  go(v: number[], t?: string, better?: () => number[] | null) {
    const { cam, ctl } = this.w, V = v as [number, number, number, number, number]; if (t) { this.setLive(false); const y = this.when.getFullYear(); this.when = new Date(`${y}-${t}`); this.w.paint(this.when, true); } const on = this.walk.on && V[2] < 3; this.walk.stop(); this.stop(); this.layer.leave(true); this.mark();
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(); this.w.view(...V); const p1 = cam.position.clone(), q1 = cam.quaternion.clone(), t1 = ctl.target.clone(), L = p0.distanceTo(p1);
    const land = () => { let n = 0; const me = this.fly = () => { if (this.fly !== me) return false; if (n++ < 4 || !this.w.stream.settled && n < 1200) return true; this.w.view(...V); if (on) this.step(); const b = better?.(); if (b) this.go(b); return false; }; };      // once the ground there has loaded in full, stand exactly on it
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || L < .5) { land(); return; }
    cam.position.copy(p0); cam.quaternion.copy(q0); const T = Math.min(4600, 900 + L * 1.5), up = L < 60 ? 0 : Math.min(340, L * .2); let s0 = 0; this.fly = now => { s0 ||= now; const u = Math.min(1, (now - s0) / T), e = u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2; cam.position.lerpVectors(p0, p1, e); cam.position.y += up * Math.sin(Math.PI * e); cam.quaternion.slerpQuaternions(q0, q1, e); if (up) { const k = Math.sin(Math.PI * e) * Math.min(.5, up / 400); cam.rotateX(-k * .8); } if (u < 1) return true; ctl.target.copy(t1); land(); return true; };
  }
  /** A lilac line on the ground around a building. */
  private outline(i: number) {
    const r = this.homes.ring(i), n = r.length, A = r.reduce((a, p, k) => a + p[0] * r[(k + 1) % n][1] - r[(k + 1) % n][0] * p[1], 0) < 0 ? -1 : 1, w = Math.max(.14, Math.min(.8, this.w.cam.position.distanceTo(new THREE.Vector3(r[0][0], this.w.cam.position.y - 20, -r[0][1])) * .004)), at = (x: number, y: number) => [x, this.w.H.at(x, y) + .1, -y], out = (k: number, d: number) => { const a = r[(k + n - 1) % n], b = r[k], c = r[(k + 1) % n], u = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, v = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, nx = (b[1] - a[1]) / u + (c[1] - b[1]) / v, ny = -(b[0] - a[0]) / u - (c[0] - b[0]) / v, l = Math.max(.7, Math.hypot(nx, ny)); return [b[0] + nx / l * d * A, b[1] + ny / l * d * A]; };
    const p: number[] = [], ix: number[] = []; for (let k = 0; k < n; k++) { const L = Math.hypot(r[(k + 1) % n][0] - r[k][0], r[(k + 1) % n][1] - r[k][1]), m = Math.max(1, Math.ceil(L / 3)), a = out(k, .12), b = out(k, .12 + w), c = out((k + 1) % n, .12), d = out((k + 1) % n, .12 + w); for (let q = 0; q < m; q++) { const s = p.length / 3; for (const t of [q / m, (q + 1) / m]) p.push(...at(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t), ...at(b[0] + (d[0] - b[0]) * t, b[1] + (d[1] - b[1]) * t)); ix.push(s, s + 1, s + 2, s + 2, s + 1, s + 3); } }
    const g = this.edge.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.ring.visible = false; this.edge.visible = true;
  }
  /** The card of a building, with its outline marked. */
  home(i: number): Card { const c = homeCard(this.homes.get(i), this.paint.class(i), () => this.front(i), placesIn((x, y) => this.homes.inside(i, x, y)).slice(0, 6).map(p => [p.name, tell(p.id, (this.when.getDay() + 6) % 7, this.when.getHours() + this.when.getMinutes() / 60)])); queueMicrotask(() => this.outline(i)); return { ...c, gone: () => { this.edge.visible = false; } }; }
  /** Stand across from the front of a building, on the first spot with a clear line to it. */
  front(i: number) {
    const b = this.homes.get(i), r = this.homes.ring(i); let [fx, fy] = b.face; if (!fx && !fy) { fx = 0; fy = -1; } const F = Math.max(...r.map(p => (p[0] - b.mid[0]) * fx + (p[1] - b.mid[1]) * fy)), half = Math.max(...r.map(p => Math.abs(-(p[0] - b.mid[0]) * fy + (p[1] - b.mid[1]) * fx))), ex = b.mid[0] + fx * (F + .6), ey = b.mid[1] + fy * (F + .6), D = Math.min(48, Math.max(11, b.height * 1.15 + 3, half * Math.min(2.8, Math.max(1.5, 2.4 / this.w.cam.aspect)))), clear = (x: number, y: number) => this.homes.at(x, y, .8) < 0 && !this.homes.crosses(ex, ey, x, y, i) && !this.solid.wet(x, -y);
    // The best spot has no trunk in the way and few leaves, and is close to straight ahead.
    const T = [...this.w.far.treesBy(ex + fx * D * .5, ey + fy * D * .5, D * 1.3)]; let v: number[] | null = null, best = 1e9; for (const k of [1, .82, 1.2, .66, .5]) for (const a of [0, .16, -.16, .32, -.32, .5, -.5, .75, -.75]) { const c = Math.cos(a), s = Math.sin(a), x = ex + (fx * c - fy * s) * D * k, y = ey + (fx * s + fy * c) * D * k; let q = Math.abs(a) * 1.6 + Math.abs(k - 1) * 1.5; if (q >= best) continue; if (!clear(x, y)) continue; const lx = ex - x, ly = ey - y, L = Math.hypot(lx, ly); for (const [tx, ty, th, tr] of T) { const u = ((tx - x) * lx + (ty - y) * ly) / L, w = Math.abs((tx - x) * ly - (ty - y) * lx) / L; if (u < -1 || u > L + 1) continue; if (Math.hypot(tx - x, ty - y) < 1.5) q += 4; if (w < u * .16 + .3) q += .8 + (th < 7 ? .5 : 0) + 3 / (u + 2); if (th < 9 && w < tr * .8) q += .5; } if (q < best) { best = q; v = [x, y, 1.7]; } } v ??= [ex + fx * D * .7, ey + fy * D * .7, b.height + 7];
    const g = this.w.H.at(v[0], v[1]), dx = b.mid[0] + fx * F * .5 - v[0], dy = b.mid[1] + fy * F * .5 - v[1], L = Math.hypot(dx, dy); const to = (h: number, k = .8) => [v![0], v![1], h, Math.atan2(dx, dy) * 180 / Math.PI, Math.atan2(b.ground + b.height * .46 - (Number.isFinite(g) ? g : b.ground) - h, L) * 180 / Math.PI * k];
    // Once everything there is drawn, rise over whatever still hides the house, such as a garden wall.
    this.go(to(v[2]), undefined, () => { const e = this.w.H.at(v![0], v![1]), see = (h: number) => [-.5, 0, .5].filter(s => this.solid.open(v![0], e + h, -v![1], ex - fy * half * s, b.ground + Math.min(6, b.height * .5), -(ey + fx * half * s))).length > 1; if (see(v![2])) return null; for (const h of [2.6, 3.6, 5, 7, 10, 14, 19, 26]) if (h > v![2] && see(h)) return to(h, 1); return null; }); return v;
  }
  /** Go to something found by searching, and say what it is. */
  async hit(x: Hit) {
    if (x.v) { this.go(x.v, x.t); return; } if (x.kind === 'street') { this.go([x.x, x.y, 1.7, x.head, 2]); this.say(`${x.name}${x.note.startsWith('Street in') ? `, ${x.note.slice(10)}` : ''}`); return; }
    if (x.b >= 0) { try { await this.homes.load(); this.front(x.b); const c = this.home(x.b); if (x.kind === 'place') { c.title = x.name; const s = c.body[0] as HTMLElement; if (s instanceof HTMLElement && s.className === 'sub') s.prepend(`${x.note}, `); } this.ui.show(c, 'home', false); return; } catch { /* the place itself is still known */ } }
    this.see(x.x, x.y, x.stop ? 26 : x.r > 25 ? Math.min(420, Math.max(40, x.r * 1.3)) : 16); this.say(`${x.name}. ${x.note}.`);
  }
  /** Color the map by one record. */
  async color(s: Shade) { const was = this.paint.now; await this.paint.set(s); this.lines.paper(s !== 'none'); if ((was === 'none') !== (s === 'none')) this.w.paint(this.when, true); }
  // Walking
  /** Down to the street where the visitor is looking, or back up into the air. */
  stroll() {
    if (this.walk.on) { this.rise(); return; } this.stop(); this.layer.leave(true); void this.homes.load().catch(() => {}); const { cam, H } = this.w, p = cam.position, d = cam.getWorldDirection(new THREE.Vector3()), g = H.at(p.x, -p.z), up = p.y - (Number.isFinite(g) ? g : 15), head = Math.atan2(d.x, -d.z) * 180 / Math.PI; if (up < 4) { this.step(); return; }
    const t = this.sight(d); this.go([t.x, -t.z, 1.65, head, 2]); this.then = () => this.step();
  }
  private then: (() => void) | null = null;
  private step() { const { cam } = this.w, d = cam.getWorldDirection(new THREE.Vector3()); const a = Math.atan2(d.x, -d.z), t = this.walk.sight === 'third' ? AHEAD : Math.max(-.5, Math.min(.5, Math.asin(d.y))); this.walk.start(cam.position.x, cam.position.z, a, t); const f = this.clearing(a); if (f !== a) this.walk.start(this.walk.spot.x, this.walk.spot.z, f, this.walk.sight === 'third' ? AHEAD : 0);
    // The outlines of the houses tell whether this spot is indoors. They load the first time someone walks.
    if (!this.homes.ready) this.homes.load().then(() => { const s = this.walk.spot; if (this.walk.on && this.walk.inside(s.x, s.z)) this.walk.start(s.x, s.z, this.walk.heading, this.walk.pitch); }).catch(() => {}); }
  /** The way to face from here: straight on, unless that is a wall. Then the nearest direction with some street ahead. */
  private clearing(a: number) { const p = this.walk.eyes, free = (h: number) => { let L = 0; for (const q of [4, 8, 14, 22]) { if (!this.solid.open(p.x, p.y - .3, p.z, p.x + Math.sin(h) * q, p.y - .3, p.z - Math.cos(h) * q)) break; L = q; } return L; }; if (free(a) >= 8) return a; let b = a, best = -1e9; for (let i = -8; i < 8; i++) { const h = a + i * Math.PI / 8, v = free(h) - Math.abs(i) * .9; if (v > best) { best = v; b = h; } } return b; }
  /** Leave the street and look down on it from a little above. */
  private rise() { if (!this.walk.on) return; const { x, z } = this.walk.spot, a = this.walk.heading; this.walk.stop(); this.go([x - Math.sin(a) * 26, -z - Math.cos(a) * 26, 20, a * 180 / Math.PI, -24]); }
  /** Where a line of sight meets the ground, or a point ahead when it never does. */
  private sight(d: THREE.Vector3) { const p = this.w.cam.position, H = this.w.H; let L = 4; for (; L < 2600; L *= 1.06) { const g = H.at(p.x + d.x * L, -(p.z + d.z * L)); if (Number.isFinite(g) && p.y + d.y * L < g + .3) break; } if (L >= 2600) L = Math.max(30, Math.min(300, (p.y - 15) * 2)); return p.clone().addScaledVector(d, L); }
  private aim(d: THREE.Vector3) { const { cam, ctl } = this.w; ctl.target.copy(d.y < -.05 ? this.sight(d) : cam.position.clone().addScaledVector(d, 30)); }
  /** Zoom by a factor and turn by an angle about the point being looked at. */
  private swing(k: number, a: number) { const { cam, ctl } = this.w, o = cam.position.clone().sub(ctl.target); o.applyAxisAngle(cam.up, a).multiplyScalar(Math.min(ctl.maxDistance, Math.max(ctl.minDistance, o.length() * k)) / o.length()); cam.position.copy(ctl.target).add(o); cam.lookAt(ctl.target); }
  private nearer() { const { cam, ctl } = this.w, a = cam.position.clone(), b = ctl.target.clone().lerp(a, .5); let s = 0; this.fly = now => { s ||= now; const u = Math.min(1, (now - s) / 380); cam.position.lerpVectors(a, b, 1 - (1 - u) ** 3); return u < 1; }; }
  private toe = () => {};
  /** W, A, S and D also move the view from the air, faster the higher it is. */
  private drift(now: number) { const dt = Math.min(.05, (now - this.was) / 1000); this.was = now; const k = this.walk.push; if (!k.x && !k.y && !k.turn || this.walk.on || this.layer.mode) return; const { cam, ctl, H } = this.w, g = H.at(cam.position.x, -cam.position.z), up = cam.position.y - (Number.isFinite(g) ? g : 15); if (up < 6 && !this.fly) { this.stroll(); return; } this.stop(); const d = cam.getWorldDirection(new THREE.Vector3()); d.y = 0; d.normalize(); const v = Math.max(8, up * .9) * dt * (this.walk.keys.has('Shift') ? 2.2 : 1), m = new THREE.Vector3(d.x * k.y - d.z * k.x, 0, d.z * k.y + d.x * k.x).multiplyScalar(v); cam.position.add(m); ctl.target.add(m); if (k.turn) this.swing(1, k.turn * dt); } private was = 0;
  // Links
  private get here() { const { cam } = this.w, d = cam.getWorldDirection(new THREE.Vector3()), p = this.walk.on ? this.walk.eyes : cam.position; return [p.x, -p.z, p.y, ((Math.atan2(d.x, -d.z) * 180 / Math.PI) + 360) % 360, Math.asin(Math.max(-1, Math.min(1, d.y))) * 180 / Math.PI]; }
  link() { const plain: Record<string, boolean> = { transit: true, arboretum: true }, L = this.layers.filter(l => l.on !== !!plain[l.id]); return write({ at: this.here, when: this.when, live: this.live, walk: this.walk.on, map: this.paint.now, only: this.paint.only, show: L.filter(l => l.on).map(l => l.id), hide: [...L.filter(l => !l.on).map(l => l.id), ...(this.w.snow() === false ? ['snow'] : [])] }); }
  /** Put back everything a link holds. */
  async open(v: View) {
    if (v.live) this.setLive(true); for (const l of this.layers) { const on = v.show.includes(l.id) ? true : v.hide.includes(l.id) ? false : l.on; if (on !== l.on) { l.on = on; try { await l.set(on); } catch { l.on = !on; } } } this.w.place(v.at); if (v.map !== 'none') try { await this.color(v.map); if (v.only >= 0) this.paint.pick(v.only); } catch { this.say('The building records could not be loaded.'); }
    this.w.place(v.at); if (v.walk) { await this.homes.load().catch(() => {}); const me = this.fly = () => { if (this.fly !== me) return false; if (!this.w.stream.settled) return true; this.w.place(v.at); this.walk.start(v.at[0], -v.at[1], v.at[3] * Math.PI / 180, v.at[4] * Math.PI / 180); return false; }; }
  }
  private url = ''; private seen = '';
  /** Keep the address bar in step with the view once it has come to rest, so copying it is enough to share. */
  private note() { if (this.fly || document.body.classList.contains('arrive')) return; const u = this.link(); if (u === this.seen && u !== this.url) { this.url = u; try { history.replaceState(null, '', u); } catch { /* some embedded pages do not allow it */ } } this.seen = u; }
  // Arriving
  private hello: HTMLElement | null = null;
  /** A slow glide over the pond toward Centre Street and Mission Hill. Any touch, key or scroll takes over at once. */
  arrive() {
    const y = this.when.getFullYear(), d = new Date(y, 5, 20); d.setHours(0, golden(d) + 10); this.when = d; this.w.paint(d, true); const P = new THREE.CatmullRomCurve3(PATH.map(p => new THREE.Vector3(p[0], p[2], -p[1]))), T = new THREE.CatmullRomCurve3(PATH.map(p => new THREE.Vector3(p[3], p[5], -p[4]))), { cam, ctl } = this.w, put = (u: number) => { P.getPoint(u, cam.position); T.getPoint(u, ctl.target); cam.lookAt(ctl.target); };
    this.hello = h('div', { id: 'hello' }, h('p', {}, 'Jamaica Plain and Mission Hill, built from public records.'), h('button', { type: 'button', onclick: () => { this.greet(false); if (this.fly) this.stop(); this.setLive(true); this.cards.panel(); } }, 'Go live')); document.body.append(this.hello); document.body.classList.add('arrive'); const key = (e: KeyboardEvent) => { if (!this.hello) { window.removeEventListener('keydown', key); return; } if (['Shift', 'Control', 'Alt', 'Meta', 'Enter', ' '].includes(e.key) || e.key === 'Tab' && document.activeElement === document.body) return; this.stop(); }; window.addEventListener('keydown', key);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { put(.3); return; } put(0); let s0 = 0; const A = .06, B = .3; this.fly = now => { s0 ||= now; const t = Math.min(1, (now - s0) / 75000), r = t - 1 + B; put((t < A ? t * t / A / 2 : t < 1 - B ? t - A / 2 : 1 - A / 2 - B + r - r * r / B / 2) / (1 - A / 2 - B / 2)); if (t < 1) return true; document.body.classList.remove('arrive'); return false; };
  }
  private greet(on: boolean) { if (on || !this.hello) return; this.hello.remove(); this.hello = null; document.body.classList.remove('arrive'); }
  // Pictures
  /** Clear the page away and offer to save what is left. */
  photo() {
    const w = this.w, fov = w.cam.fov, done = () => { document.body.classList.remove('photo'); bar.remove(); window.removeEventListener('keydown', key); w.cam.fov = fov; w.canvas.focus({ preventScroll: true }); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') done(); }, zoom = h('input', { type: 'range', min: '20', max: '75', step: '1', 'aria-label': 'Lens, from close to wide' }); zoom.value = String(fov); zoom.addEventListener('input', () => { w.cam.fov = Number(zoom.value); w.cam.updateProjectionMatrix(); });
    const save = h('button', { type: 'button', onclick: async () => { save.disabled = true; save.textContent = 'Saving'; await new Promise(o => setTimeout(o, 60)); try { await this.save(); } catch { this.say('The picture could not be saved.'); } save.disabled = false; save.textContent = 'Save picture'; } }, 'Save picture'), bar = h('div', { id: 'photo', role: 'group', 'aria-label': 'Take a picture' }, h('label', {}, 'Lens', zoom), save, h('button', { type: 'button', class: 'off', onclick: done }, 'Done')); document.body.append(bar); document.body.classList.add('photo'); window.addEventListener('keydown', key); save.focus({ preventScroll: true });
  }
  /** The picture as a file, with a small credit line. A colored map also gets its title and key, like a poster. */
  async picture(long = matchMedia('(pointer: coarse)').matches ? 2560 : 3840) {
    const src = this.w.shot(long), c = document.createElement('canvas'), g = c.getContext('2d')!, W = c.width = src.width, H = c.height = src.height, u = Math.min(W, H) / 100, P = this.paint; g.drawImage(src, 0, 0); await document.fonts.ready; g.textBaseline = 'alphabetic';
    if (P.now !== 'none') { const pad = 3.2 * u, rows = P.classes, tall = W < H, col = tall ? 2 : 1, n = Math.ceil(rows.length / col), bh = pad * 2 + 5.6 * u + n * 3.3 * u, bw = (tall ? 62 : 34) * u; g.fillStyle = '#fbfcfa'; g.fillRect(pad, H - pad - bh, bw, bh); g.fillStyle = '#1f4e5a'; g.font = `${3.5 * u}px YoungSerif, Georgia, serif`; g.fillText(SHADES.find(s => s[0] === P.now)![1], pad * 2, H - bh + pad * .9 + .6 * u); g.font = `${1.75 * u}px Atkinson, sans-serif`; g.fillStyle = '#54474c'; g.fillText('Jamaica Plain and Mission Hill, Boston', pad * 2, H - bh + pad * .9 + 3.5 * u); rows.forEach((r, i) => { const x = pad * 2 + Math.floor(i / n) * 29 * u, y = H - bh + pad * .9 + (7.3 + (i % n) * 3.3) * u; g.fillStyle = r.color; g.beginPath(); g.arc(x + .95 * u, y - .7 * u, .95 * u, 0, 7); g.fill(); g.fillStyle = '#20302f'; g.font = `${2 * u}px Atkinson, sans-serif`; g.fillText(r.name, x + 3 * u, y); }); }
    g.font = `${1.35 * u}px Atkinson, sans-serif`; g.textAlign = 'right'; g.fillStyle = '#fbfcfae0'; g.shadowColor = '#000a'; g.shadowBlur = u * .6; g.fillText('Open JP. Made from public records and © OpenStreetMap contributors', W - 1.6 * u, H - 1.6 * u); return new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('empty')), 'image/jpeg', .94));
  }
  private async save() { const b = await this.picture(), d = this.when, name = `open-jp-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}${this.paint.now === 'none' ? '' : '-' + this.paint.now}.jpg`, f = new File([b], name, { type: b.type }); if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } } const a = h('a', { href: URL.createObjectURL(b), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  /** Runs before each frame. Returns true while the camera is being carried. */
  tick(now: number) {
    if (this.live) { const m = new Date().getMinutes(); if (m !== this.minute) { this.minute = m; this.when = wall(); this.w.paint(this.when, true); } } this.drift(now); if (now - this.beat > 900) { this.beat = now; this.note(); } if (this.layer.tick()) return true; if (this.walk.on) { this.walk.tick(now); this.stroller.tick(); if (this.walk.wait) this.say('Loading the next streets'); else if (this.waited) this.say(''); this.waited = this.walk.wait; return true; }
    if (!this.fly) { const t = this.then; this.then = null; t?.(); return this.walk.on; } const f = this.fly; if (!f(now) && this.fly === f) { this.fly = null; const t = this.then; this.then = null; if (t) t(); } return !!this.fly || this.walk.on;
  }
  private beat = 0; private waited = false;
}
/** The way in: where the camera is and what it looks at, in metres east, north and up. */
const PATH: number[][] = [[-985, -215, 84, -520, 420, -28], [-800, 60, 70, -250, 700, -20], [-590, 330, 70, 160, 1010, -28], [-320, 590, 86, 560, 1440, -36], [-20, 800, 108, 900, 1800, -44]];
export { instant, read };
