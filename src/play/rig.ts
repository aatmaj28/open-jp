// What a car, a bicycle and a drone have in common: the visitor's hands on them, and the camera that follows.
import * as THREE from 'three';
import type { Solid } from '../world/solid';
import type { Heights } from '../world/ground';
import type { Road } from '../world/road';
import type { Walk } from '../walk';

export interface Kit { cam: THREE.PerspectiveCamera; canvas: HTMLElement; scene: THREE.Scene; solid: Solid; H: Heights; road: Road; walk: Walk; /** Leave the ground view, as scrolling out does. */ leave(): void; say(t: string): void; /** The lens is in other hands, as while a picture is taken. */ lens(): boolean; inside(x: number, z: number): boolean; /** The roof of a building the streets do not show in full yet. */ roof(x: number, z: number): number; night(): number; wet(): number; snow(): number }
export type Name = 'bike' | 'drive' | 'drone';
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Something that happened and can be heard: a knock against a wall, a bell, a landing. */
export type Noise = (what: 'knock' | 'bell' | 'horn' | 'land' | 'scrape', how: number) => void;

export abstract class Rig {
  abstract id: Name; on = false; x = 0; y = 0; z = 0; /** Compass heading in radians. */ h = 0; v = 0; /** Seen from inside, or from behind. */ inside = false; noise: Noise = () => {}; changed: (() => void)[] = []; protected last = 0; protected yaw = 0; protected tilt = 0; protected held = false; protected touched = -1e9; protected zoom = 1; protected ch = 0; private from: { p: THREE.Vector3; q: THREE.Quaternion; f: number; t: number } | null = null; private far = 0; protected wide = 0; private T = new THREE.Vector3(); private rolled = -1e9; protected fast = 1;
  constructor(protected k: Kit) {
    const c = k.canvas; let id = -1, px = 0, py = 0;
    c.addEventListener('pointerdown', e => { if (!this.on || id >= 0) return; id = e.pointerId; px = e.clientX; py = e.clientY; c.setPointerCapture(id); this.held = true; });
    c.addEventListener('pointermove', e => { if (!this.on || e.pointerId !== id) return; const q = e.pointerType === 'mouse' ? .0032 : .0048; this.turn(-(e.clientX - px) * q, -(e.clientY - py) * q); px = e.clientX; py = e.clientY; this.touched = this.last; });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { if ((e as PointerEvent).pointerId === id) { id = -1; this.held = false; } });
    c.addEventListener('wheel', e => { if (!this.on) return; const d = e.deltaY * (e.deltaMode ? 30 : 1); if (this.zoom >= 1.7 && d > 12 && e.timeStamp - this.rolled > 450) { k.leave(); return; } if (d < 0 || this.zoom < 1.7) this.rolled = e.timeStamp; this.zoom = clamp(this.zoom * Math.exp(clamp(d, -80, 80) * .0022), .6, 1.7); }, { passive: true });
    window.addEventListener('keydown', e => { if (!this.on || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) return; if (e.key.toLowerCase() === 'v') this.look(!this.inside); this.press(e.key); });
  }
  protected press(_key: string) { /* a bell or a horn */ }
  protected turn(x: number, y: number) { this.yaw = clamp(this.yaw + x, -2.6, 2.6); this.tilt = clamp(this.tilt + y, -.9, .6); }
  look(inside: boolean) { this.inside = inside; this.yaw = this.tilt = 0; this.blend(.35); for (const f of this.changed) f(); }
  /** Glide from where the camera is now to where this rig wants it. */
  protected blend(sec: number) { const c = this.k.cam; this.from = calm() ? null : { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov, t: sec }; this.age = 0; } private age = 0;
  /** x: to the right, y: ahead, both from -1 to 1. The thumb stick counts as well as the keys. */
  protected get hands() { const q = this.k.walk.keys, s = this.k.walk.stick, k = (...n: string[]) => n.some(v => q.has(v)) ? 1 : 0, L = Math.hypot(s.x, s.y), dead = L < .12 ? 0 : 1; return { x: clamp(k('d', 'ArrowRight') - k('a', 'ArrowLeft') + s.x * dead, -1, 1), y: clamp(k('w', 'ArrowUp') - k('s', 'ArrowDown') - s.y * dead, -1, 1), turn: k('e') - k('q'), space: q.has(' '), shift: q.has('Shift'), stick: dead > 0 }; }
  get eyes() { return new THREE.Vector3(this.x, this.y + 1.5, this.z); }
  protected begin(x: number, z: number, h: number) { this.x = x; this.z = z; this.h = this.ch = wrap(h); this.v = this.yaw = this.tilt = this.last = this.wide = 0; this.zoom = 1; this.on = true; this.far = 0; this.blend(.55); this.k.walk.pad.hidden = !matchMedia('(pointer: coarse)').matches; document.body.classList.add('ride'); for (const f of this.changed) f(); }
  stop() { if (!this.on) return; this.on = false; this.held = false; this.k.walk.pad.hidden = true; document.body.classList.remove('ride'); if (!this.k.lens()) { this.k.cam.fov = 45; this.k.cam.updateProjectionMatrix(); } for (const f of this.changed) f(); }
  /** Put the camera at P, looking along a compass heading and up or down, rolled to one side. */
  protected shoot(P: THREE.Vector3, head: number, tilt: number, roll: number, fov: number, dt: number) {
    const { cam } = this.k; cam.position.copy(P); cam.rotation.set(tilt, -head, -roll, 'YXZ'); const f = this.from; this.age += dt; let lens = fov; if (f) { const u = Math.min(1, this.age / f.t), e = 1 - (1 - u) ** 3; if (u >= 1) this.from = null; else { const q = cam.quaternion.clone(); cam.position.lerpVectors(f.p, P, e); cam.quaternion.slerpQuaternions(f.q, q, e); lens = f.f + (fov - f.f) * e; } }
    if (!this.k.lens() && Math.abs(cam.fov - lens) > .02) { cam.fov = lens; cam.updateProjectionMatrix(); }
  }
  /** Follow from behind: L metres back and up metres above a point over the ground, no nearer than walls and trees allow. */
  protected chase(over: number, L: number, up: number, dt: number, head: number, roll = 0, low = 0) {
    const { cam, solid } = this.k, tall = cam.aspect < .8 ? 1.25 : 1, hh = head + -this.yaw, t = this.tilt, c = Math.cos(t), E = this.T.set(this.x, this.y + over, this.z), l = L * this.zoom * tall, bx = -Math.sin(hh) * l * c, bz = Math.cos(hh) * l * c, by = (up - over) * this.zoom * tall - Math.sin(t) * l, k = solid.sweep(E.x, E.y, E.z, E.x + bx, E.y + by, E.z + bz, .25); this.far = k < this.far || !dt ? k : Math.min(k, this.far + (k - this.far) * (1 - Math.exp(-dt * (this.age < .7 ? 14 : 3.5))));
    const P = new THREE.Vector3(E.x + bx * this.far, E.y + by * this.far + (1 - this.far) * .5, E.z + bz * this.far), ax = E.x + Math.sin(hh) * 5 - P.x, ay = E.y - low - P.y, az = E.z - Math.cos(hh) * 5 - P.z, tl = Math.atan2(ay + Math.sin(t) * 5, Math.hypot(ax, az)), base = clamp(2 * Math.atan(Math.tan(.38) / Math.max(.4, cam.aspect)) * 180 / Math.PI, 52, 68); this.shoot(P, hh, tl, roll, base + 9 * this.wide, dt);
  }
  /** After a while without a hand on it the view swings back to straight ahead. */
  protected settle(dt: number, now: number) { if (this.held || now - this.touched < 1400 || Math.abs(this.v) < .8) return; const e = Math.exp(-dt * 2.6); this.yaw *= e; this.tilt *= e; }
  abstract start(x: number, z: number, h: number): boolean; abstract tick(now: number): boolean;
  /** Metres a second, for the small readout. */ get speed() { return Math.abs(this.v); }
  /** Where someone who gets off stands. */ get off(): { x: number; z: number; h: number } { return { x: this.x, z: this.z, h: this.h }; }
}
