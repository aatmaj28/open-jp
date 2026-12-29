// Walking: keys, a thumb stick, speed, the ground, steps and walls of the place, and the camera, either in the walker's eyes or behind them.
import * as THREE from 'three';
import { h } from './ui/dom';
import { U } from './engine/shared';
import type { Solid } from './world/solid';
import { Hero, LOOKS, dress, type Look, type Season } from './world/hero';

/** Metres a second. */
export const WALK = 2.2, RUN = 6;
const EYE = 1.65, R = .32, STEP = .55, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const typing = () => { const e = document.activeElement; return !!e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || (e as HTMLElement).isContentEditable); };
const keep = { get: (k: string) => { try { return localStorage.getItem('jp.' + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem('jp.' + k, v); } catch { /* private windows may not keep anything */ } } };
export type Sight = 'first' | 'third'; const LIFT = .34; /** How far down the camera looks when it stands behind someone who has just begun to walk. */
export const AHEAD = -.17;
export class Walk {
  on = false; private x = 0; private y = 0; private z = 0; private head = 0; private tilt = 0; private vx = 0; private vz = 0; private ax = 0; private az = 0; private spin = 0; private last = 0; private gait = 0; readonly keys = new Set<string>(); /** The thumb stick, also used by whatever the visitor drives. */ stick = { x: 0, y: 0 }; readonly pad = h('div', { id: 'stick', hidden: true, role: 'img', 'aria-label': 'Thumb stick: push to walk, all the way to run' }, h('i')); changed: (() => void)[] = [];
  /** Which way the camera looks from: the eyes, or behind. */ sight: Sight = keep.get('sight') === 'first' ? 'first' : 'third'; hero: Hero; look: Look = LOOKS.find(l => l.id === keep.get('look')) ?? LOOKS[1]; private back = 1; private far = 0; private side = 0; /** How much higher the camera stands where a bank or a wall behind leaves no room. */ private high = 0; private rise = 0; private look2 = 0; private face = 0; private held = false; private touched = -1e9; private foot = 0; private low = 0; private drop = 0; private wide = 0; /** How far back the visitor has scrolled the camera. */ private zoom = 1; private rolled = -1e9;
  /** Running on without Shift, after two quick taps of W. */ private dash = false; private tapped = -1e9; private full = false; /** Set while the streets ahead are still loading. */ wait = false;
  /** Day and, in live view, the real temperature. They decide what the character wears. */ day: () => { when: Date; temp?: number | null } = () => ({ when: new Date() }); /** True while something else sets the lens. */ lens: () => boolean = () => false;
  constructor(private cam: THREE.PerspectiveCamera, private canvas: HTMLElement, private solid: Solid, private leaveBy: () => void) {
    this.hero = new Hero((x, z, u) => solid.floor(x, z, u)); this.hero.group.visible = false; document.body.append(this.pad); let id = -1, px = 0, py = 0;
    canvas.addEventListener('pointerdown', e => { if (!this.on || id >= 0) return; id = e.pointerId; px = e.clientX; py = e.clientY; canvas.setPointerCapture(id); this.held = true; });
    canvas.addEventListener('pointermove', e => { if (!this.on || e.pointerId !== id) return; const k = (e.pointerType === 'mouse' ? .0032 : .0048); this.head -= (e.clientX - px) * k; this.tilt = clamp(this.tilt - (e.clientY - py) * k, -1.3, this.sight === 'third' ? .75 : 1.35); px = e.clientX; py = e.clientY; this.touched = this.last; });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if ((e as PointerEvent).pointerId === id) { id = -1; this.held = false; } });
    canvas.addEventListener('wheel', e => { if (!this.on) return; const d = e.deltaY * (e.deltaMode ? 30 : 1); if (this.sight === 'first') { if (d > 12) this.leaveBy(); return; } if (this.zoom >= 1.6 && d > 12 && e.timeStamp - this.rolled > 450) { this.leaveBy(); return; } if (d < 0 || this.zoom < 1.6) this.rolled = e.timeStamp; this.zoom = clamp(this.zoom * Math.exp(clamp(d, -80, 80) * .0022), .5, 1.6); }, { passive: true });
    const name = (e: KeyboardEvent) => e.key.length === 1 ? e.key.toLowerCase() : e.key;
    window.addEventListener('keydown', e => { if (typing() || e.metaKey || e.ctrlKey || e.altKey) return; const k = name(e); if (this.on && !e.repeat) { if (k === 'v') this.turnTo(this.sight === 'third' ? 'first' : 'third'); if (k === 'w' || k === 'ArrowUp') { if (e.timeStamp - this.tapped < 320) this.dash = true; this.tapped = e.timeStamp; } } this.keys.add(k); });
    window.addEventListener('keyup', e => { const k = name(e); this.keys.delete(k); if (k === 'w' || k === 'ArrowUp') this.dash = false; }); window.addEventListener('blur', () => { this.keys.clear(); this.dash = false; });
    // The stick stands still and the thumb pushes away from its middle.
    let sid = -1; const move = (e: PointerEvent) => { const b = this.pad.getBoundingClientRect(), r = b.width / 2, x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r, l = Math.max(1, Math.hypot(x, y)); this.stick = { x: x / l, y: y / l }; (this.pad.firstChild as HTMLElement).style.transform = `translate(${this.stick.x * r * .6}px,${this.stick.y * r * .6}px)`; }, rest = () => { sid = -1; this.stick = { x: 0, y: 0 }; this.full = false; this.pad.classList.remove('run'); (this.pad.firstChild as HTMLElement).style.transform = ''; };
    this.pad.addEventListener('pointerdown', e => { sid = e.pointerId; this.pad.setPointerCapture(sid); move(e); e.preventDefault(); }); this.pad.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); }); for (const n of ['pointerup', 'pointercancel']) this.pad.addEventListener(n, rest); this.changed.push(() => { if (!this.on) rest(); });
  }
  /** For pictures: how far the character is turned from the way the camera looks. Half a turn faces it. */ turn: number | null = null;
  /** Running on without a key held, until the walker stops. */ auto = false; /** Something that leads the walker along: the compass heading to take from a spot, in radians, or null. It gives way to any hand on the view. */ guide: ((x: number, z: number) => number | null) | null = null;
  /** Which way the keys push: across, ahead and around, from -1 to 1. */
  get push() { const k = (...n: string[]) => n.some(q => this.keys.has(q)) ? 1 : 0; return { x: k('d') - k('a'), y: k('w') - k('s'), turn: k('e') - k('q') }; }
  /** Look from the eyes or from behind. The choice is kept for the next visit. */
  turnTo(s: Sight) { if (s === this.sight) return; this.sight = s; keep.set('sight', s); if (s === 'third') { if (Math.abs(this.tilt) < .3) this.tilt = AHEAD; if (!this.moving) { this.face = this.head; this.hero.put(this.pose(0)); } } if (calm()) this.back = s === 'third' ? 1 : 0; for (const f of this.changed) f(); }
  /** Choose another character. */
  wear(l: Look) { this.look = l; keep.set('look', l.id); this.dressed(); for (const f of this.changed) f(); }
  /** Clothes for the day. */
  /** Have the character made before the first step. */
  prepare() { if (!this.on) { const d = this.day(); this.hero.ready(this.look, dress(d.when, d.temp)); } }
  dressed(s?: Season) { const d = this.day(); this.hero.wear(this.look, s ?? dress(d.when, d.temp)); }
  /** Stand here, or on the nearest free spot, facing a compass direction in radians. */
  start(x: number, z: number, head: number, tilt = 0) {
    let at: [number, number] | null = null; for (let r = 0; r < 600 && !at; r += r < 6 ? 1 : r < 60 ? 3 : 15) for (let a = 0, n = r > 60 ? 30 : 12; a < (r ? n : 1); a++) { const u = x + Math.cos(a / n * Math.PI * 2) * r, v = z + Math.sin(a / n * Math.PI * 2) * r; if (this.free(u, v)) { at = [u, v]; break; } } [this.x, this.z] = at ?? [x, z];
    this.y = this.solid.floor(this.x, this.z, 1e9); { const g = this.solid.floor(this.x, this.z, this.y - 2.2); if (this.y - g > 2.2) this.y = g; } this.head = this.face = -head; this.tilt = tilt; this.vx = this.vz = this.ax = this.az = this.spin = this.last = this.drop = 0; this.foot = this.low = this.y; this.dash = this.full = this.wait = false; this.touched = -1e9; this.dressed(); this.hero.put(this.pose(0));
    if (!this.on) { this.on = true; this.back = this.sight === 'third' && calm() ? 1 : 0; this.far = this.side = this.wide = this.high = this.rise = 0; this.pad.hidden = !matchMedia('(pointer: coarse)').matches; document.body.classList.add('walk'); for (const f of this.changed) f(); } this.hero.group.visible = true; this.place(0);
  }
  /** Not in the water, not inside a building and not against a wall. */
  free(x: number, z: number) { if (this.solid.wet(x, z)) return false; const g = this.solid.floor(x, z, this.solid.floor(x, z, 1e9) < 1e8 ? this.ground(x, z) + STEP : 1e9), [a, b] = this.solid.push(x, g, z, R); return Math.hypot(a - x, b - z) < .05 && !this.inside(x, z); }
  inside: (x: number, z: number) => boolean = () => false; private ground(x: number, z: number) { return this.solid.floor(x, z, -1e9); }
  /** Have the camera behind the walker at once, for someone who has just got off something. */
  near() { this.back = this.sight === 'third' ? 1 : 0; this.place(0); }
  /** Prepare the walls near a point for whoever moves there. */
  solidAt(x: number, z: number) { this.solid.warm(x, z); }
  stop() { if (!this.on) return; this.on = this.auto = false; this.touched = -1e9; this.pad.hidden = true; this.stick = { x: 0, y: 0 }; this.hero.group.visible = false; U.uPeek.value.w = 0; document.body.classList.remove('walk', 'going'); if (!this.lens()) { this.cam.fov = 45; this.cam.updateProjectionMatrix(); } for (const f of this.changed) f(); }
  /** Compass heading of the view in radians. */
  get heading() { return -this.head; } get pitch() { return this.tilt; } get spot() { return { x: this.x, y: this.y, z: this.z }; } get speed() { return Math.hypot(this.vx, this.vz); } /** Metres a second to the east and to the north. */ get drive(): [number, number] { return [this.vx, -this.vz]; } get moving() { return this.speed > .1; } get running() { return this.speed > (WALK + RUN) / 2; } /** Where the character faces, as a compass heading in radians. */ get facing() { return -this.face; }
  /** For links: the eyes of the walker, wherever the camera is. */
  get eyes() { return new THREE.Vector3(this.x, this.y + EYE, this.z); }
  private pose(dt: number) { return { x: this.x, y: this.y, z: this.z, vx: this.vx, vz: this.vz, face: this.face, look: this.turn === null ? wrap(this.head - this.face) : 0, up: this.turn === null ? this.tilt : .06 - this.tilt * .6, dt }; }
  tick(now: number) {
    const dt = this.last ? Math.max(0, Math.min(.05, (now - this.last) / 1000)) : 0; this.last = now; const q = this.keys, k = (...n: string[]) => n.some(v => q.has(v)) ? 1 : 0, s = this.stick, third = this.sight === 'third', L0 = Math.hypot(s.x, s.y), push = L0 < .14 ? 0 : (L0 - .14) / .86;
    // How hard and which way: keys give all or nothing, the stick anything up to a walk, and a run at its rim.
    if (L0 > .93) this.full = true; else if (L0 < .80) this.full = false; let f = k('w', 'ArrowUp') - k('s', 'ArrowDown'), a = k('d') - k('a'), turn = k('e', 'ArrowRight') - k('q', 'ArrowLeft'), v = 0; if (this.auto) { if (f < 0 || push > .3 && s.y > .5) this.auto = false; else if (!f && !push) f = 1; } const keyed = f || a; if (keyed) v = WALK; else if (push) { if (third) { f = -s.y / L0; a = s.x / L0; v = WALK * Math.min(1, push * 1.25); } else { f = Math.abs(s.y) < .14 ? 0 : -s.y; turn += Math.abs(s.x) < .14 ? 0 : s.x * .9; v = WALK * Math.min(1, Math.abs(f) * 1.25); f = Math.sign(f); } }
    const run = v > 0 && (this.auto || keyed ? this.auto || q.has('Shift') || this.dash : this.full && (third || s.y < -.6)) && (third || f > 0); this.pad.classList.toggle('run', this.full); document.body.classList.toggle('going', third && v > 0); if (run) v = RUN; else if (!third && f < 0) v *= .75; const l = Math.hypot(f, a) || 1; f /= l; a /= l;
    // Slower up steep steps, and no faster than the streets ahead can load.
    const grade = this.speed > .3 ? Math.abs(this.foot - this.low) : 0; this.low += (this.foot - this.low) * (1 - Math.exp(-dt * 3)); v = Math.min(v, Math.max(WALK * .8, v * (1 - .55 * smooth(.16, .5, grade)))); const c = Math.cos(this.head), n = Math.sin(this.head), dx = -n * f + c * a, dz = -c * f - n * a; if (v) { const d = this.solid.clear(this.x, this.z, dx, dz, 40), most = Math.sqrt(2 * 5 * Math.max(0, d - 6)); this.wait = most < .8; v = Math.min(v, most); } else this.wait = false;
    // Speed follows the wish like a weight on a soft spring, so it rises and falls without a jerk.
    { const T = v > WALK * 1.2 || this.speed > WALK * 1.3 ? .20 : .13, w = 2 / T, e = Math.exp(-w * dt), go = (p: number, a: number, to: number): [number, number] => { const d = p - to, t = (a + w * d) * dt; return [to + (d + t) * e, (a - w * t) * e]; }; [this.vx, this.ax] = go(this.vx, this.ax, dx * v); [this.vz, this.az] = go(this.vz, this.az, dz * v); if (!v && this.speed < .02) this.vx = this.vz = this.ax = this.az = 0; }
    this.spin += (turn * 1.7 - this.spin) * (1 - Math.exp(-dt * 9)); this.head -= this.spin * dt; if (this.spin > .05 || this.spin < -.05) this.touched = now - 900; if (this.guide && v && !this.held && now - this.touched > 900) { const g = this.guide(this.x, this.z); if (g !== null) { const d = wrap(-g - this.head); if (Math.abs(d) < 1.3) this.head += d * (1 - Math.exp(-dt * 2.4)); } } const x0 = this.x, z0 = this.z;
    const L = this.speed * dt; if (L > 1e-4) for (let i = 0, m = Math.ceil(L / .12); i < m; i++) { const [x, z] = this.solid.push(this.x + this.vx * dt / m, this.y, this.z + this.vz * dt / m, R), g = this.solid.floor(x, z, this.y + STEP); if (g > this.y + STEP || g < this.y - 1.6 || this.solid.wet(x, z)) { this.vx *= .5; this.vz *= .5; this.ax = this.az = 0; break; } this.x = x; this.z = z; this.foot = g; } else this.foot = this.solid.floor(this.x, this.z, this.y + STEP);
    // Whatever pushes the walker aside does it gently, not in one leap.
    { const d = Math.hypot(this.x - x0, this.z - z0), most = L * 1.02 + .3 * dt * Math.max(0, 1 - this.speed / RUN); if (d > most) { this.x = x0 + (this.x - x0) * most / d; this.z = z0 + (this.z - z0) * most / d; this.foot = this.solid.floor(this.x, this.z, this.y + STEP); } }
    // A wall takes away the speed that runs into it, so nobody runs on the spot.
    if (dt && L > 1e-4) { const rx = (this.x - x0) / dt, rz = (this.z - z0) / dt, r = Math.hypot(rx, rz), k = this.speed; if (r < k * .92) { const e = 1 - Math.exp(-dt * 14); this.vx += (rx - this.vx) * e; this.vz += (rz - this.vz) * e; } }
    // Up a step quickly, down a slope with it, and off a ledge the way things fall.
    { const e = (this.foot - this.y) * (1 - Math.exp(-dt * (this.foot > this.y ? 14 : 10) * (1 + this.speed * .12))), g = 3 + this.drop; if (e < -g * dt) { this.y -= g * dt; this.drop += 9.8 * dt; } else { this.y += e; this.drop = 0; } }
    this.gait += L; const V = this.speed;
    // The character turns the way it goes. In first person the body follows the eyes.
    if (third && V > .12) this.face += wrap(Math.atan2(-this.vx, -this.vz) - this.face) * (1 - Math.exp(-dt * (V > 3 ? 9 : 11))); else if (third && this.turn !== null) this.face += wrap(this.head + this.turn - this.face) * (1 - Math.exp(-dt * 6)); else if (!third) { const d = wrap(this.head - this.face); if (V > .12) this.face += d * (1 - Math.exp(-dt * 10)); else if (Math.abs(d) > .8) this.face += (d - Math.sign(d) * .75); }
    // Behind a walker the camera comes round by itself, unless a hand is on it.
    if (third && V > .5 && !this.held && now - this.touched > 1100) { const d = wrap(this.face - this.head); this.head += Math.sin(d) * (Math.abs(d) < 2.7 ? 1 : 0) * Math.min(1.5, V * .5) * (1 - Math.exp(-dt * 60)) * dt * 1.5; }
    if (this.hero.mesh) this.hero.step(this.pose(dt), dt); this.solid.warm(this.x, this.z); this.place(dt); return L > 1e-3 || Math.abs(this.spin) > .01;
  }
  /** How the camera stands: how far behind, and whether something keeps it closer than it would like. Used by the tests. */
  get view() { return { high: this.high, back: this.back, far: this.far, side: this.side, want: this.want }; } private want = 0; private P = new THREE.Vector3(); private D = new THREE.Vector3(); private E = new THREE.Vector3();
  private place(dt: number) {
    const { cam, P, D, E } = this, third = this.sight === 'third', goal = third ? 1 : 0; if (this.back !== goal) { const d = calm() ? 1 : dt / .55; this.back = goal ? Math.min(1, this.back + d) : Math.max(0, this.back - d); } const b = smooth(0, 1, this.back), V = this.speed, bob = calm() || V < .1 ? 0 : Math.abs(Math.sin(this.gait * 2.1)) * .022 * (1 - b), fast = smooth(WALK + .4, RUN - .4, V);
    // The lens: wider on tall screens, so that a phone shows enough of the street, and a little wider at a run.
    if (!this.lens()) { const base = clamp(2 * Math.atan(Math.tan(.36) / Math.max(.4, cam.aspect)) * 180 / Math.PI, 52, 68), want = base + 5 * this.wide; this.wide += (fast - this.wide) * (1 - Math.exp(-dt * 3)); if (Math.abs(cam.fov - want) > .02) { cam.fov = want; cam.updateProjectionMatrix(); } }
    const ct = Math.cos(this.tilt), n = Math.sin(this.head), c = Math.cos(this.head); D.set(-n * ct, Math.sin(this.tilt), -c * ct); P.set(this.x, this.y + EYE + bob, this.z);
    let dip = 0; if (b > 0) {
      const L = b * (4.7 + .8 * this.wide) * (cam.aspect < .8 ? 1.12 : 1) * this.zoom, E0 = P.y - .06 * b, off = b * .34 * smooth(.5, .9, cam.aspect), sideTo = this.solid.sweep(P.x, E0, P.z, P.x + c * off, E0, P.z - n * off, .28) * off; this.side += (sideTo - this.side) * (sideTo < this.side ? 1 : 1 - Math.exp(-dt * 5)); E.set(P.x + c * this.side, E0, P.z - n * this.side); this.want = L;
      // Straight back from the shoulder as far as nothing solid is in the way. It comes in at once and goes out slowly.
      const back = (up: number) => this.solid.sweep(E.x, E.y, E.z, E.x - D.x * L, E.y - D.y * L + (LIFT + up) * b, E.z - D.z * L, .2) * L, room = 1 - smooth(-.02, .2, this.tilt);
      // With too little room behind, it looks for a way over. Someone who looks up at the sky keeps it low.
      if (this.back === 1 && (this.look2++ % 5 === 0 || !dt)) { let u = 0, best = back(0); if (best < L * (this.rise ? .85 : .62) && room > .2) for (const k of [1, 2, 3.2]) { const f = back(k * room); if (f > best + .35) { best = f; u = k * room; } if (best > L * .85) break; } this.rise = u; } this.high += (this.rise * room - this.high) * (dt ? 1 - Math.exp(-dt * 4.5) : 1); const up = LIFT + this.high;
      const free = back(this.high); this.far = free < this.far ? free : Math.min(free, this.far + (free - this.far) * (dt ? 1 - Math.exp(-dt * (this.back < 1 ? 14 : 4.5)) : 0)); const t = L ? this.far / L : 0; P.set(E.x - D.x * this.far, E.y - D.y * this.far + up * b * t, E.z - D.z * this.far); dip = this.far > .2 ? Math.atan2(this.high * b * t, this.far) * .85 : 0;
    } else { this.far = this.side = this.want = this.high = this.rise = 0; }
    cam.position.copy(P); cam.rotation.set(this.tilt - dip, this.head, 0, 'YXZ'); this.hero.fade = smooth(.45, .95, this.far); this.hero.group.visible = this.on && b > 0; U.uPeek.value.set(this.x, this.y + 1.05, this.z, this.on ? b : 0);
  }
}
export { typing };
