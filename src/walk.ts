// Walking: eye height, keys, a thumb stick, and the ground, steps and walls of the place.
import * as THREE from 'three';
import { h } from './ui/dom';
import type { Solid } from './world/solid';

const EYE = 1.65, R = .32, STEP = .55, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const typing = () => { const e = document.activeElement; return !!e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || (e as HTMLElement).isContentEditable); };
export class Walk {
  on = false; private x = 0; private y = 0; private z = 0; private head = 0; private tilt = 0; private vx = 0; private vz = 0; private spin = 0; private last = 0; private gait = 0; readonly keys = new Set<string>(); private stick = { x: 0, y: 0 }; private pad = h('div', { id: 'stick', hidden: true, role: 'img', 'aria-label': 'Thumb stick: push to walk, sideways to turn' }, h('i')); changed: (() => void)[] = [];
  constructor(private cam: THREE.PerspectiveCamera, private canvas: HTMLElement, private solid: Solid, private leaveBy: () => void) {
    document.body.append(this.pad); let id = -1, px = 0, py = 0;
    canvas.addEventListener('pointerdown', e => { if (!this.on || id >= 0) return; id = e.pointerId; px = e.clientX; py = e.clientY; canvas.setPointerCapture(id); });
    canvas.addEventListener('pointermove', e => { if (!this.on || e.pointerId !== id) return; const k = (e.pointerType === 'mouse' ? .0032 : .0048); this.head -= (e.clientX - px) * k; this.tilt = Math.max(-1.3, Math.min(1.35, this.tilt + (e.clientY - py) * k)); px = e.clientX; py = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if ((e as PointerEvent).pointerId === id) id = -1; });
    canvas.addEventListener('wheel', e => { if (this.on && e.deltaY > 12) this.leaveBy(); }, { passive: true });
    window.addEventListener('keydown', e => { if (!typing() && !e.metaKey && !e.ctrlKey && !e.altKey) this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key); }); window.addEventListener('keyup', e => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); window.addEventListener('blur', () => this.keys.clear());
    // The stick stands still and the thumb pushes away from its middle.
    let sid = -1; const move = (e: PointerEvent) => { const b = this.pad.getBoundingClientRect(), r = b.width / 2, x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r, l = Math.max(1, Math.hypot(x, y)); this.stick = { x: x / l, y: y / l }; (this.pad.firstChild as HTMLElement).style.transform = `translate(${this.stick.x * r * .6}px,${this.stick.y * r * .6}px)`; };
    this.pad.addEventListener('pointerdown', e => { sid = e.pointerId; this.pad.setPointerCapture(sid); move(e); e.preventDefault(); }); this.pad.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); }); for (const n of ['pointerup', 'pointercancel']) this.pad.addEventListener(n, () => { sid = -1; this.stick = { x: 0, y: 0 }; (this.pad.firstChild as HTMLElement).style.transform = ''; });
  }
  /** Which way the keys push: across, ahead and around, from -1 to 1. */
  get push() { const k = (...n: string[]) => n.some(q => this.keys.has(q)) ? 1 : 0; return { x: k('d') - k('a'), y: k('w') - k('s'), turn: k('e') - k('q') }; }
  /** Stand here, or on the nearest free spot, facing a compass direction in radians. */
  start(x: number, z: number, head: number, tilt = 0) {
    let at: [number, number] | null = null; for (let r = 0; r < 60 && !at; r += r < 6 ? 1 : 3) for (let a = 0; a < (r ? 12 : 1); a++) { const u = x + Math.cos(a * .5236) * r, v = z + Math.sin(a * .5236) * r; if (this.free(u, v)) { at = [u, v]; break; } } [this.x, this.z] = at ?? [x, z];
    this.y = this.solid.floor(this.x, this.z, 1e9); { const g = this.solid.floor(this.x, this.z, this.y - 2.2); if (this.y - g > 2.2) this.y = g; } this.head = -head; this.tilt = tilt; this.vx = this.vz = this.spin = this.last = 0; if (!this.on) { this.on = true; this.pad.hidden = !matchMedia('(pointer: coarse)').matches; document.body.classList.add('walk'); for (const f of this.changed) f(); } this.place(0);
  }
  /** Not in the water, not inside a building and not against a wall. */
  free(x: number, z: number) { if (this.solid.wet(x, z)) return false; const g = this.solid.floor(x, z, this.solid.floor(x, z, 1e9) < 1e8 ? this.ground(x, z) + STEP : 1e9), [a, b] = this.solid.push(x, g, z, R); return Math.hypot(a - x, b - z) < .05 && !this.inside(x, z); }
  inside: (x: number, z: number) => boolean = () => false; private ground(x: number, z: number) { return this.solid.floor(x, z, -1e9); }
  stop() { if (!this.on) return; this.on = false; this.pad.hidden = true; this.stick = { x: 0, y: 0 }; document.body.classList.remove('walk'); for (const f of this.changed) f(); }
  /** Compass heading in radians. */
  get heading() { return -this.head; } get pitch() { return this.tilt; } get spot() { return { x: this.x, y: this.y, z: this.z }; }
  tick(now: number) {
    const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : 0; this.last = now; const q = this.keys, k = (...n: string[]) => n.some(v => q.has(v)) ? 1 : 0, s = this.stick, dead = (v: number) => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86;
    const f = Math.max(-1, Math.min(1, k('w', 'ArrowUp') - k('s', 'ArrowDown') - dead(s.y))), a = k('d') - k('a'), turn = k('e', 'ArrowRight') - k('q', 'ArrowLeft') + dead(s.x) * .9, run = q.has('Shift') || Math.hypot(s.x, s.y) > .97 && s.y < -.9 ? 2.3 : 1, v = 2.1 * run / Math.max(1, Math.hypot(f, a));
    const ease = 1 - Math.exp(-dt * 9); this.spin += (turn * 1.5 - this.spin) * ease; this.head -= this.spin * dt; const c = Math.cos(this.head), n = Math.sin(this.head); this.vx += ((-n * f + c * a) * v - this.vx) * ease; this.vz += ((-c * f - n * a) * v - this.vz) * ease;
    const L = Math.hypot(this.vx, this.vz) * dt; if (L > 1e-4) for (let i = 0, m = Math.ceil(L / .12); i < m; i++) { const [x, z] = this.solid.push(this.x + this.vx * dt / m, this.y, this.z + this.vz * dt / m, R), g = this.solid.floor(x, z, this.y + STEP); if (g > this.y + STEP || g < this.y - 1.6 || this.solid.wet(x, z)) { this.vx *= .5; this.vz *= .5; break; } this.x = x; this.z = z; this.foot = g; }
    if (!L) this.foot = this.solid.floor(this.x, this.z, this.y + STEP); this.y += (this.foot - this.y) * (1 - Math.exp(-dt * (this.foot > this.y ? 14 : 10))); this.gait += L; this.place(L); return L > 1e-3 || Math.abs(this.spin) > .01;
  }
  private foot = 0;
  private place(L: number) { const bob = calm() || L < 1e-3 ? 0 : Math.abs(Math.sin(this.gait * 2.1)) * .022; this.cam.position.set(this.x, this.y + EYE + bob, this.z); this.cam.rotation.set(this.tilt, this.head, 0, 'YXZ'); }
}
export { typing };
