// The way in: a short film drawn from this same world, then the world itself, taken over at the very same picture. The markup, its styles and the first lines of script stand in index.html, so that they work before this file has arrived.
import * as THREE from 'three';
import type { App, World } from '../app';
import { h } from './dom';
import { FILM, LAST, pose, soft, TALL, WIDE } from './film';

/** What the visitor asked for. look: they touched the picture and want to steer themselves. */
type Want = 'explore' | 'flight' | 'look';
export interface Stage { /** Everything in sight stands, every shader is built and the sharpness suits this machine. */ ready(): boolean; /** How much has arrived, from 0 to 1. */ share(): number; /** Set the clock of the world going at a second of its own time, with the clouds where they are then. */ begin(at: number, now: number): void; /** The present picture, for a dissolve. */ snap(): HTMLCanvasElement; /** The sky of the next light is painted behind something that hides the world. */ whole(): void; /** That sky is finished. */ painted(): boolean; /** It is dark outside right now. */ night(): boolean }

/** Where somebody who wants to explore is set down: a little lower and closer to the houses. East, north and up, compass direction and tilt. */
const IN = [-586, 334, 61, 47.8, -7];
/** After dark they arrive on Centre Street instead, between Costello's Tavern and Galway House. Going by the recorded opening hours, no other block on the map has more places open from Monday to Saturday until 11 at night. A tall narrow screen looks more toward the row of shops, as it would otherwise show little but the street. Where the camera comes in and where it stops: east, north, height above the street, compass direction and tilt. */
export const STREET = { wide: { from: [-190, -452, 8, 15, -9], to: [-181, -428, 3.2, 10, 0] }, tall: { from: [-184, -434, 8, 25, -9], to: [-179, -408, 3.2, 30, 0] } };
/** The film goes first on a slow line: the world is asked for once the film has arrived, or at once when somebody is in a hurry. A line too slow for the film gives it up, and the live world makes the same move. */
export async function filmFirst() {
  const box = document.getElementById('opening') as HTMLElement & { want?: Want }, v = box.querySelector('video'); if (!v) return; const got = () => v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
  while (!v.error && !v.ended && !box.want && got() < FILM - .3 && !(got() > 1 && v.networkState === 1)) { if (performance.now() > 9000 && got() < FILM * .6) { v.removeAttribute('src'); v.load(); v.remove(); return; } await new Promise(o => setTimeout(o, 40)); }
}
export class Opening {
  /** Something still hides the world. */ covered = true; /** The world is drawn in every frame, whether it can be seen yet or not. */ open = false; private fitted = false;
  private box = document.getElementById('opening') as HTMLElement & { want?: Want; go?: (w: Want) => void }; private text = document.getElementById('hello')!; private film = this.box.querySelector('video'); private tall = this.box.classList.contains('tall'); private plain = this.box.classList.contains('plain'); private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private want: Want | null = null; private wait: HTMLElement | null = null; private step: 'film' | 'draw' | 'path' | 'glide' | 'done' = 'film'; private n = 0; /** When the hidden drawing began, and its last frame. */ private d0 = 0; private d1 = 0; /** Where on the film's way the live camera set off, and when. */ private from = FILM; private t0 = 0; /** How much closer the held film had come, and when the live world took over from it. */ private near = 1; private shown = 0;
  private frame = { t: -1, at: 0 }; private stuck = 0; private v = new THREE.Vector3(); private was = { p: new THREE.Vector3(), t: 0 }; private A = { p: new THREE.Vector3(), q: new THREE.Quaternion(), lens: 45, zoom: 1, t: 0, T: 3600 }; private Z = { p: new THREE.Vector3(IN[0], IN[2], -IN[1]), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(IN[4] * Math.PI / 180, -IN[3] * Math.PI / 180, 0, 'YXZ')) }; private lens: { t: number; fov: number; zoom: number } | null = null; /** Pictures until the light changes: first the one that hides the world has to be on the screen. */ private due = 0; /** Where the arrival after dark begins. */ private street: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  constructor(private app: App, private w: World, private stage: Stage) {
    window.addEventListener('keydown', this.key, true); for (const k of ['pointerdown', 'wheel']) this.box.addEventListener(k, () => this.go('look'), { passive: true }); this.film?.addEventListener('ended', () => this.box.classList.add('held')); this.put(FILM); this.box.go = w => this.go(w); if (this.box.want) this.go(this.box.want);
  }
  /** The camera of the film at a second of it. The film fills the window and loses what stands out, so the live picture is cropped in the same way. */
  private put(t: number, near = 1) { const { cam } = this.w; cam.fov = pose(t, this.tall, cam.position, cam.quaternion); cam.zoom = Math.max(1, innerWidth / innerHeight / (this.tall ? TALL : WIDE)) * near; }
  /** Where the film is, in seconds. Between two of its pictures the time goes on, so the live camera does not fall behind. */
  private time(now: number) { const f = this.film; if (!f) return this.plain ? FILM : 0; if (f.ended) return FILM; if (f.currentTime !== this.frame.t) this.frame = { t: f.currentTime, at: now }; return Math.min(FILM, f.currentTime + (f.paused || !f.currentTime ? 0 : Math.min(.05, (now - this.frame.at) / 1000))); }
  private key = (e: KeyboardEvent) => { if (['Shift', 'Control', 'Alt', 'Meta', 'Enter', ' ', 'Tab'].includes(e.key) || e.metaKey || e.ctrlKey) return; if (this.covered) { e.stopImmediatePropagation(); this.go('look'); } else this.leave(); };

  /** A button or a touch. The words make way at once, and the world follows as soon as it stands. */
  go(want: Want) {
    const ready = this.stage.ready(); if (this.want || this.step === 'done' || want === 'look' && !ready) return; this.want = want; this.text.classList.add('gone'); this.text.querySelectorAll('button').forEach(b => b.disabled = true); if (want === 'flight') void this.app.more().catch(() => {});
    if (!ready) this.busy();
    // The film is over and the live world is about to show: the press is taken up right there.
    if (this.step === 'draw') { if (want === 'explore') { this.due = 2; this.n = this.d0 = 0; } else if (want === 'flight') { this.fly(); this.n = -1e9; } return; }
    if (this.step !== 'path') return; if (want === 'look') { this.leave(); return; } if (want === 'flight') { this.fly(); return; }
    // The light changes to that of this moment. The old picture stays a little longer, coming closer, and dissolves.
    const c = this.stage.snap(); this.box = h('div', { id: 'opening', class: 'fast', 'aria-hidden': 'true' }, c); c.className = 'old'; document.body.append(this.box); this.covered = true; this.due = 3; this.step = 'draw'; this.n = this.d0 = 0;
  }
  private busy() { this.wait = h('div', { id: 'wait', role: 'status' }, 'Getting the neighborhood ready', h('i', {}, h('b', { style: `transform:scaleX(${this.stage.share()})` }))); document.body.append(this.wait); }
  /** The light of this moment, and after dark another place to arrive at. */
  private light() {
    this.due = 0; this.stage.whole(); this.app.setLive(true); if (!this.stage.night()) return; const at = ([x, y, h, a, t]: number[]) => ({ p: new THREE.Vector3(x, (this.w.H.at(x, y) || 20) + h, -y), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(t * Math.PI / 180, -a * Math.PI / 180, 0, 'YXZ')) });
    const s = innerHeight > innerWidth ? STREET.tall : STREET.wide; this.Z = at(s.to); this.street = this.calm ? this.Z : at(s.from); this.w.stream.also = null;
  }
  /** Out of sight on Centre Street, ready to come in, already moving a little. */
  private stand(now: number) { const { cam } = this.w, s = this.street!; cam.position.copy(s.p); cam.quaternion.copy(s.q); cam.fov = 45; cam.zoom = 1; this.v.copy(this.Z.p).sub(s.p).multiplyScalar(.2); this.was.p.copy(s.p); this.was.t = now; }
  /** Carries the camera, frame by frame, by the time that has passed. Returns false when the visitor has it. */
  carry(now: number): boolean {
    const { cam } = this.w, S = this.stage, f = this.film;
    if (this.step === 'film') {
      this.put(FILM); if (this.wait) (this.wait.querySelector('b') as HTMLElement).style.transform = `scaleX(${S.share()})`; const t = this.time(now), runs = !!f && !f.ended && now - this.frame.at < 400; if (!S.ready() || runs) this.stuck = now; if (!S.ready()) return true;
      // The film has the stage until it ends, unless somebody is in a hurry or it cannot play here. With less motion asked for, the still picture stays until a button is pressed.
      const over = this.calm ? false : this.plain || !!f?.ended || now - this.stuck > 1500; if (!this.want && !over) return true; this.wait?.remove(); this.wait = null; if (this.want === 'flight') { this.fly(); this.step = 'draw'; this.n = -1e9; return true; }
      if (f && this.box.classList.contains('held')) { this.near = new DOMMatrix(getComputedStyle(f).transform).a; f.style.cssText = `animation:none;transform:scale(${this.near})`; } this.from = t; this.t0 = now; this.step = 'draw'; this.n = 0; this.open = true; S.begin(LAST - FILM + t, now); if (this.want === 'explore') this.due = 1;
    }
    if (this.step === 'draw') {      // out of sight, from the exact place, until everything new is built and pictures come without a pause
      this.d0 ||= now; if (this.due && !--this.due) this.light(); const even = now - this.d1 < 25 || now - this.d0 > 2600, sky = this.want === 'explore' && (this.due > 0 || this.app.layer.feeds.sky.state === 'wait' && now - this.d0 < 1800 || !(S.painted() && (!this.street || this.w.stream.settled && this.w.built())) && now - this.d0 < 12000);      // the weather of this moment is on its way: it comes before the picture shows, or once the camera has arrived
      this.d1 = now;
      if (f) { this.from = this.time(now); this.t0 = now; } if (this.street) this.stand(now); else this.walk(now); if (sky && this.street && !this.wait && now - this.d0 > 1500) this.busy(); if (this.w.fitting) return true; this.n = sky ? 0 : even ? this.n + 1 : this.want ? -4 : 0; if (this.n < 5) return true; if (this.want === 'explore' && !this.fitted) { this.fitted = true; this.w.fit(); this.n = 0; return true; } this.shown ||= now; this.uncover(); if (this.want === 'look') { this.leave(); return false; } if (this.want) this.glide(3600); else this.step = 'path'; return true;
    }
    if (this.step === 'path') { this.walk(now); return true; } if (this.step === 'done') return false;
    const A = this.A, u = this.calm ? 1 : Math.min(1, (now - (A.t ||= now)) / A.T), e = soft(u);      // it leaves with the speed it had and arrives at rest
    cam.position.lerpVectors(A.p, this.Z.p, u * u * (3 - 2 * u)).addScaledVector(this.v, u * (1 - u) * (1 - u) * A.T / 1000); cam.quaternion.slerpQuaternions(A.q, this.Z.q, e); cam.fov = A.lens + (45 - A.lens) * e; cam.zoom = A.zoom + (1 - A.zoom) * e; if (u < 1) return true; if (this.want === 'explore') { this.finish(); this.app.cards.panel(); } return false;
  }
  /** The live camera goes on with the film's own move, comes to rest with it, and then sways a little, so that the picture never stands still. */
  private walk(now: number) {
    const { cam } = this.w, s = (now - this.t0) / 1000, r = this.from + s - FILM; this.put(this.from + s, this.shown ? 1 + (this.near - 1) * (1 - soft((now - this.shown - 1400) / 6000)) : this.near); if (r > 1.5 && !this.calm) { const k = (1 - Math.cos((r - 1.5) * Math.PI / 27)) / 2; cam.position.x += 13 * k; cam.position.y -= 2.2 * k; cam.position.z += 5 * k; cam.rotateY(.028 * k); }
    const W = this.was, d = now - W.t; if (d > 0) { if (d < 120) this.v.copy(cam.position).sub(W.p).multiplyScalar(1000 / d); else this.v.set(0, 0, 0); W.p.copy(cam.position); W.t = now; }
  }
  /** From here into the neighborhood. */
  private glide(T: number) { const { cam } = this.w, A = this.A; A.p.copy(cam.position); A.q.copy(cam.quaternion); A.lens = cam.fov; A.zoom = cam.zoom; A.t = this.was.t; A.T = T; this.step = 'glide'; }
  /** Off on the guided flight. Its veil comes down over whatever shows now, and the camera keeps moving until then. */
  private fly() { const live = !this.covered; if (live) this.glide(5200); void this.app.tour({ lead: t => { if (live) this.carry(t); }, dark: () => { this.drop(); this.finish(); this.lens = null; } }); }
  /** Take away what hides the world. */
  private uncover() { this.wait?.remove(); this.wait = null; const b = this.box, quick = !!this.want; this.covered = false; this.text.classList.add('rolling'); b.style.pointerEvents = 'none'; b.classList.toggle('fast', quick); b.classList.add('gone'); setTimeout(() => { if (b === this.box) this.drop(); else b.remove(); }, quick ? 900 : 1500); }
  private drop() { this.covered = false; this.open = true; const f = this.film; if (f) { f.pause(); f.removeAttribute('src'); f.load(); this.film = null; } this.box.remove(); }
  /** The visitor steers from here. */
  leave() { if (this.step === 'done' || this.want === 'flight') return; if (this.want === 'explore') { if (this.step === 'glide') { this.finish(); this.app.cards.panel(); } return; } this.want = 'look'; this.text.classList.add('gone'); if (this.covered) this.uncover(); this.app.aim(this.w.cam.getWorldDirection(new THREE.Vector3())); this.finish(); }
  private finish() { const { cam } = this.w; this.w.stream.also = null; if (this.want === 'explore') this.app.aim(cam.getWorldDirection(new THREE.Vector3())); this.step = 'done'; this.open = true; document.body.classList.remove('arrive'); setTimeout(() => this.text.remove(), 500); this.wait?.remove(); window.removeEventListener('keydown', this.key, true); if (cam.fov !== 45 || cam.zoom !== 1) this.lens = { t: performance.now(), fov: cam.fov, zoom: cam.zoom }; }
  /** Once the opening is over the lens goes back to its usual width, gently. */
  after(now: number) { const l = this.lens, { cam } = this.w; if (!l) return; const u = this.calm ? 1 : soft((now - l.t) / 900); cam.fov = l.fov + (45 - l.fov) * u; cam.zoom = l.zoom + (1 - l.zoom) * u; if (u >= 1) this.lens = null; }
  /** The camera is on its way in, and nothing heavy should change. */
  get gliding() { return this.step === 'glide' && !this.covered; }
  /** Seconds of the film still to come. */ get left() { return this.film && !this.film.ended ? FILM - this.film.currentTime : 0; }
  /** Whether it is over, for good. */
  get over() { return this.step === 'done' && !this.lens; }
}
