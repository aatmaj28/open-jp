// The live layer: real trains, buses, bike docks and weather, and the ways to follow or ride one.
import * as THREE from 'three';
import type { App } from '../app';
import type { Heights } from '../world/ground';
import type { Fall } from '../world/fall';
import { alerts, docks, every, pace, Source, vehicles, weather, type Alert, type Dock, type Report, type Weather } from './feed';
import { DELAY, Fleet, type Kind, type Live as Moving } from './motion';
import { Net, type Stop } from './routes';
import { Vehicles } from './vehicles';

export interface Seat { part: number; at: [number, number, number]; yaw: number; name: string }
const R = (p: number, x: number, y: number, z: number, yaw: number, name: string): Seat => ({ part: p, at: [x, y, z], yaw, name });
/** Where a visitor can sit: the part of the vehicle, the place of their eyes in it, and which way they look at first. Angles in degrees, left is positive. */
const SEATS: Record<Kind, Seat[]> = { bus: [R(0, 1.12, -.90, 1.62, -48, 'Curb side window'), R(0, 1.12, .90, 1.62, 48, 'Street side window'), R(0, 3.1, -.25, 1.85, 0, 'Front')], long: [R(0, .80, -.90, 1.62, -48, 'Curb side window'), R(0, .80, .90, 1.62, 48, 'Street side window'), R(1, -2.6, -.90, 2.04, -40, 'Back of the bus')], orange: [R(1, 1.7, -.86, 2.36, -52, 'Right side window'), R(1, 1.7, .86, 2.36, 128, 'Left side window'), R(0, 9.0, .35, 2.55, 0, 'Front window')], green7: [R(0, -1.2, -.86, 2.12, -48, 'Right side window'), R(0, -1.2, .86, 2.12, 48, 'Left side window'), R(0, 3.9, -.3, 2.35, 0, 'Front')], green8: [R(0, -2.3, -.86, 2.10, -48, 'Right side window'), R(0, -2.3, .86, 2.10, 48, 'Left side window'), R(0, 3.1, -.3, 2.35, 0, 'Front')], rail: [R(2, -.45, -1.0, 3.55, -50, 'Upper level, right side'), R(2, -.45, 1.0, 3.55, 50, 'Upper level, left side'), R(2, -.45, -1.0, 1.92, -50, 'Lower level')] };
export type Mode = { kind: 'follow' | 'ride'; id: string; seat: number };

export class LiveLayer {
  net = new Net(); fleet!: Fleet; vehicles = new Vehicles(); on = false; shown = true; mode: Mode | null = null; chosen: string | null = null; near = .3; private ready: Promise<void> | null = null; feeds!: { move: Source<Report[]>; alert: Source<Alert[]>; dock: Source<Dock[]>; sky: Source<Weather> }; changed: (() => void)[] = []; private pins = document.createElement('div'); private pin = new Map<string, HTMLElement>(); private at = new THREE.Vector3(); private start = 0; private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion(); private look = { yaw: 0, pitch: -.05 }; private tube: THREE.Mesh; private route: string[] = [];
  constructor(private app: App, private w: { cam: THREE.PerspectiveCamera; ctl: any; canvas: HTMLCanvasElement; scene: THREE.Scene; H: Heights; far: { blocked(a: THREE.Vector3, b: THREE.Vector3): boolean }; base: string; fall: Fall; sky(w: Weather | null): void }) {
    w.scene.add(this.vehicles.group); this.pins.id = 'pins'; this.pins.setAttribute('aria-hidden', 'true'); document.body.append(this.pins); const ask = () => this.route, tell = () => { for (const f of this.changed) f(); };
    this.feeds = { move: new Source('Trains and buses', every, s => vehicles(ask(), s), s => { if (s.state === 'ok' && s.data) this.fleet.take(s.data, s.at); tell(); }), alert: new Source('Service alerts', () => pace.alerts, s => alerts(ask(), s), tell), dock: new Source('Bikes', 60000, s => docks(this.net.ll, s), tell), sky: new Source('Weather', 600000, s => weather(s), s => { if (s.data) w.sky(s.data); tell(); }) };
    this.tube = tunnel(); w.scene.add(this.tube); let last: PointerEvent | null = null; const c = w.canvas; c.addEventListener('pointerdown', e => { last = e; }); c.addEventListener('pointermove', e => { if (this.mode?.kind !== 'ride' || !last || !e.buttons) return; const k = w.cam.fov / innerHeight * Math.PI / 180; this.turn((e.clientX - last.clientX) * k, (e.clientY - last.clientY) * k); last = e; }); c.addEventListener('pointerup', () => last = null);
    c.addEventListener('keydown', e => { if (this.mode?.kind !== 'ride') return; const s = .09, k = ({ ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] } as Record<string, number[]>)[e.key]; if (k) { this.turn(k[0], k[1]); e.preventDefault(); } });
  }
  private turn(x: number, y: number) { this.look.yaw += x; this.look.pitch = Math.max(-1.1, Math.min(1.1, this.look.pitch + y)); }
  private load() { return this.ready ??= this.net.load(this.w.base).then(() => { this.route = Object.keys(this.net.routes); this.fleet = new Fleet(this.net, this.net.ll, (x, y) => this.w.H.at(x, y)); }).catch(e => { this.ready = null; throw e; }); }
  /** The lines and stops, for the map of routes. */
  async routes() { await this.load(); return this.net; }
  trouble = '';
  async set(on: boolean) { this.on = on; if (!on) { this.leave(); this.choose(null); for (const f of Object.values(this.feeds)) f.stop(); if (this.fleet) { this.fleet.all.clear(); this.vehicles.update([], this.w.cam, 0); } this.w.sky(null); this.draw(); return; } this.trouble = ''; this.feeds.sky.start(); try { await this.load(); } catch { this.trouble = 'The list of routes could not be loaded.'; for (const f of this.changed) f(); return; } if (!this.on) return; for (const f of Object.values(this.feeds)) f.start(); for (const f of this.changed) f(); }
  /** Hide or show the vehicles without leaving live time. */
  show(on: boolean) { this.shown = on; if (!on) { this.leave(); this.choose(null); this.vehicles.update([], this.w.cam, 0); this.draw(); } }
  get list(): Moving[] { return this.fleet && this.shown ? [...this.fleet.all.values()].filter(v => v.shown && !v.gone) : []; }
  get(id: string) { return this.fleet?.all.get(id); }
  choose(id: string | null) { this.chosen = id; }
  /** Travel along with a vehicle, seen from behind and above. */
  follow(id: string) { const v = this.get(id); if (!v) return; this.leave(true); this.app.stop(); this.mode = { kind: 'follow', id, seat: 0 }; this.begin(); this.w.ctl.enabled = true; this.w.cam.fov = this.fov; }
  ride(id: string, seat = 0) { const v = this.get(id); if (!v) return; const same = this.mode?.kind === 'ride' && this.mode.id === id; this.app.stop(); this.mode = { kind: 'ride', id, seat }; const s = SEATS[v.kind][seat]; this.look = { yaw: s.yaw * Math.PI / 180, pitch: -.05 }; if (!same) this.begin(); this.w.ctl.enabled = false; }
  seats(id: string) { const v = this.get(id); return v ? SEATS[v.kind] : []; }
  private fov = 45;
  private begin() { if (this.w.cam.fov < 60) this.fov = this.w.cam.fov; this.start = 0; this.seat = null; this.from.copy(this.w.cam.position); this.fromQ.copy(this.w.cam.quaternion); }
  private seat: [number, number, number] | null = null;
  /** A place behind the vehicle from which no building hides it. Tried once when a trip starts: behind and right, behind and left, then higher and higher. */
  private behind(v: Moving, P: THREE.Vector3, big: boolean) { const at = ([b, s, u]: [number, number, number]) => new THREE.Vector3(P.x - v.dx * b + v.dy * s, P.y + u, P.z + v.dy * b + v.dx * s), k = big ? 1.75 : v.len > 20 ? 1.5 : 1; if (!this.seat) { const l = ([[19, 5, 6.5], [19, -5, 6.5], [15, -9, 12], [15, 9, 12], [16, 3, 1.9], [16, -3, 1.9], [11, 2.2, 1.7], [11, -2.2, 1.7], [12, 0, 26], [4, 0, 48]] as [number, number, number][]).map(q => q.map(x => x * k) as [number, number, number]), top = P.clone(); top.y += 1.9; this.seat = l.find(q => { const C = at(q), g = this.w.H.at(C.x, -C.z); return !(C.y < g + 1.5) && !this.w.far.blocked(top, C); }) ?? l[l.length - 1]; } return at(this.seat); }
  /** Step off. The view stays beside the vehicle. */
  leave(quiet = false) {
    const m = this.mode; this.mode = null; this.w.ctl.enabled = true; this.near = .3; this.w.cam.fov = this.fov; this.w.fall.cab = null; this.tube.visible = false; if (!m || quiet) return; if (m.kind === 'ride') { const v = this.get(m.id), c = this.w.cam; if (v) { const x = v.x + v.dy * 7 - v.dx * 2, y = v.y - v.dx * 7 - v.dy * 2, g = this.w.H.at(x, y), z = Math.max(Number.isFinite(g) ? g : v.z, v.z) + (v.kind === 'bus' || v.kind === 'long' ? 1.8 : 6); c.position.set(x, z, -y); this.w.ctl.target.set(v.x, v.z + 1.6, -v.y); c.lookAt(this.w.ctl.target); } } for (const f of this.changed) f();
  }
  /** Runs before each frame. Returns true while the camera is being carried. */
  tick(): boolean {
    if (!this.on || !this.fleet || !this.shown) return false; const now = Date.now(), { cam, ctl } = this.w, m = this.mode; this.fleet.lag = Math.min(75, Math.max(DELAY, every() / 1000 + 10)); this.fleet.update(now); this.vehicles.update(this.fleet.all.values(), cam, now, m?.kind === 'ride' ? m.id : null); this.draw(); this.tube.visible = false; if (!m) return false;
    const v = this.get(m.id); if (!v || !v.shown) { this.leave(); this.app.lost(v ? 'It has left the area of the map.' : 'The MBTA no longer lists this vehicle.'); return false; }
    const T = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1700; this.start ||= now; const u = Math.min(1, (now - this.start) / T), e = u * u * (3 - 2 * u);
    if (m.kind === 'follow') {
      const mid = Math.min(9, v.len / 2), P = new THREE.Vector3(v.x - v.dx * mid, v.z + 1.8, -(v.y - v.dy * mid)), big = v.len > 60; if (u < 1) { const C = this.behind(v, P, big); cam.position.lerpVectors(this.from, C, e); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(C, P, cam.up)); cam.quaternion.slerpQuaternions(this.fromQ, q, e); ctl.target.copy(P); this.at.copy(P); return true; }
      const d = P.clone().sub(this.at); this.at.copy(P); cam.position.add(d); ctl.target.add(d); return false;
    }
    const s = SEATS[v.kind][m.seat], D = this.vehicles.drawn.find(d => d.v === v && d.part === s.part); if (!D) { if (u >= 1) { this.leave(); this.app.lost('It has left the area of the map.'); } return true; }
    const E = new THREE.Vector3(s.at[0], s.at[2], -s.at[1]).applyMatrix4(D.m), { yaw, pitch } = this.look, f = new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch)).transformDirection(D.m), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(E, E.clone().add(f), cam.up)); cam.position.lerpVectors(this.from, E, e); cam.quaternion.slerpQuaternions(this.fromQ, q, e); ctl.target.copy(E).addScaledVector(f, 12); this.near = e > .97 ? .15 : .3; cam.fov = this.fov + (62 - this.fov) * e; if (e > .97) { const M = D.m.clone().invert(); this.w.fall.cab = { m: M, half: D.half }; if (v.under) { this.tube.visible = true; this.tube.position.setFromMatrixPosition(D.m); this.tube.quaternion.setFromRotationMatrix(D.m); (this.tube.material as THREE.ShaderMaterial).uniforms.s.value = v.s; } } return true;
  }
  /** Small route tags over the vehicles, for views from above, where a bus is only a few pixels long. */
  private draw() {
    const cam = this.w.cam, g = this.w.H.at(cam.position.x, -cam.position.z), up = cam.position.y - (Number.isFinite(g) ? g : 15), seen = new Set<string>(); if (this.on && this.shown && this.fleet && this.mode?.kind !== 'ride') { const near: [number, Moving, THREE.Vector3][] = []; for (const v of this.fleet.all.values()) { if (!v.shown || v.fade < .05 || v.under) continue; const p = new THREE.Vector3(v.x, v.z + 6, -v.y), D = p.distanceTo(cam.position); if (v.id !== this.chosen && (up < 26 || D < 45 || D > 4600)) continue; p.project(cam); if (p.z > 1 || Math.abs(p.x) > 1.02 || Math.abs(p.y) > 1.02) continue; near.push([v.id === this.chosen ? -1 : D, v, p]); } near.sort((a, b) => a[0] - b[0]);
      near.slice(0, 48).forEach(([, v, p], i) => { let e = this.pin.get(v.id); const r = this.net.routes[v.r.route], t = tag(r.id, r.n), c = '#' + r.c; if (!e) { e = document.createElement('span'); this.pins.append(e); this.pin.set(v.id, e); } if (e.textContent !== t) { e.textContent = t; e.style.background = c; e.style.color = r.t === 3 ? '#1c1c1c' : '#fff'; } e.className = (v.id === this.chosen ? 'on' : '') + (v.old ? ' old' : ''); e.style.zIndex = String(60 - i); e.style.transform = `translate(${((p.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - p.y * .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; seen.add(v.id); }); }
    for (const [id, e] of this.pin) if (!seen.has(id)) { e.remove(); this.pin.delete(id); }
  }
  /** The vehicle at a point of the screen: the one the ray meets, or the one whose tag is there. */
  pick(ray: THREE.Ray, reach: number): Moving | null { const h = this.vehicles.pick(ray, reach, .012); if (h) return h.v; const p = new THREE.Vector3().copy(ray.origin).add(ray.direction).project(this.w.cam), x = (p.x * .5 + .5) * innerWidth, y = (.5 - p.y * .5) * innerHeight; let best: string | null = null, bd = 18; for (const [id, e] of this.pin) { const b = e.getBoundingClientRect(), d = Math.hypot(Math.max(0, b.left - x, x - b.right), Math.max(0, b.top - y, y - b.bottom)); if (d < bd) { bd = d; best = id; } } return best ? this.get(best) ?? null : null; }
  /** The stop whose sign, or the station whose platform, is at a point of the ground. */
  stop(x: number, y: number, slack: number): Stop | null { let best: Stop | null = null, bd = 1; for (const s of this.net.stops) { const d = Math.min(Math.hypot(s.x - x, s.y - y) / (s.t ? 2.2 + slack : 24), ...(s.k || []).map(k => Math.hypot(k[0] - x, k[1] - y) / (7 + slack))); if (d < bd) { bd = d; best = s; } } return best; }
  alertsFor(route: string | null, stop: Stop | null) { const all = this.feeds.alert.data ?? []; return all.filter(a => stop ? a.stops.has(stop.id) || [...a.stops].some(s => this.net.child[s] === stop.id) || (!a.stops.size && stop.r.some(r => a.routes.has(r))) : route ? a.routes.has(route) : true); }
}
export const tag = (id: string, n: string) => id === 'Orange' ? 'Orange' : id.startsWith('CR') ? 'Rail' : id.startsWith('Shuttle') ? 'Shuttle' : n;

/** A plain dark tube with lamps going by, for the stretches underground. Drawn: no record of the tunnel walls was used. */
function tunnel() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(260, 5.4, 6.2), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { s: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform float s;void main(){float x=p.x+s,k=x/15.,d=(fract(k)-.5)*15.,l=exp(-(d*d+(p.y-1.4)*(p.y-1.4)*2.)*.10);float lamp=step(abs(d),.45)*step(abs(p.y-1.5),.07)*step(2.9,abs(p.z));float rib=.8+.2*step(.06,fract(x/3.));gl_FragColor=vec4(vec3(.012,.0115,.0105)*rib+vec3(1.,.84,.58)*(l*.05*rib+lamp*1.6),1.);}' }));
  m.geometry.translate(0, 2.2, 0); m.visible = false; m.frustumCulled = false; return m;
}
