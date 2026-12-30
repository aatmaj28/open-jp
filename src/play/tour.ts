// A guided flight of ninety seconds: six slow glides, one after another, through one year in the neighborhood. Any touch stops it and sets the visitor down right there.
import * as THREE from 'three';
import './tour.css';
import type { App, World } from '../app';
import { golden } from '../engine/sun';
import { h } from '../ui/dom';

/** at and to: where the camera begins and ends, in metres east, north and above sea level, and what it looks at. when: "MM-DDTHH:MM", or a day and minutes from the start of its golden hour. */
interface Shot { title: string; line: string; when: string; gold?: number; at: number[]; to: number[]; bend?: number[] }
export const SHOTS: Shot[] = [
  { title: 'Peters Hill', line: 'May in the Arnold Arboretum, with the crabapples in flower.', when: '05-10T09:20', at: [-1264, -2349, 69.4, -1160, -2150, 62], to: [-1216, -2246, 61, -1060, -1930, 57] },
  { title: 'Centre Street', line: 'June, going north from the Civil War monument.', when: '06-20T17:10', at: [-248, -570, 26, -200, -490, 25], to: [-166, -375, 29.5, -145, -284, 26.5], bend: [-196, -482, 27, -166, -388, 25.5] },
  { title: 'Jamaica Pond', line: 'July, in the last hour of sun. The path around the water is 1.46 miles long.', when: '07-12', gold: 20, at: [-860, 20, 22.5, -560, 420, 26], to: [-690, 300, 25, -500, 620, 32] },
  { title: 'Willow Pond', line: 'October in Olmsted Park. Frederick Law Olmsted planned this chain of parks.', when: '10-20T15:20', at: [-400, 985, 37, -320, 1215, 20], to: [-330, 1120, 40, -210, 1400, 16] },
  { title: 'Mission Hill', line: 'January, on a street of three-deckers.', when: '01-16T10:30', at: [614, 1902, 40, 598, 1816, 41], to: [598, 1826, 46, 578, 1738, 46.5] },
  { title: 'Mission Church', line: 'An evening in June. The two towers were added in 1910 and are 215 feet high.', when: '06-20', gold: 53, at: [912, 1862, 40, 982, 1984, 66], to: [815, 1690, 112, 1120, 2200, 80], bend: [880, 1790, 66, 1035, 2060, 70] },
];
const GLIDE = 14.2, CARD = .8, DOWN = .9, TOTAL = SHOTS.length * (GLIDE + CARD), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Tour {
  on = false; /** Which glide, and how far into it, in seconds. */ n = 0; t = 0; private root: HTMLElement | null = null; private veil = h('i', { class: 'veil' }); private words = h('div', { class: 'words' }); private line = h('i'); private P = new THREE.Vector3(); private T = new THREE.Vector3();
  constructor(private app: App, private w: World) {}
  /** The day and time a glide shows, in the year the visitor is in. */
  day(s: Shot) { const y = this.app.when.getFullYear(); if (s.gold === undefined) return new Date(`${y}-${s.when}`); const d = new Date(`${y}-${s.when}T12:00`); d.setHours(0, golden(d) + s.gold); return d; }
  /** Put the camera where it is u of the way through a glide. */
  pose(s: Shot, u: number) { const { cam, ctl } = this.w, a = s.at, b = s.to, c = s.bend ?? a.map((v, i) => (v + b[i]) / 2), k = (i: number) => (1 - u) * (1 - u) * a[i] + 2 * u * (1 - u) * (2 * c[i] - (a[i] + b[i]) / 2) + u * u * b[i]; this.P.set(k(0), k(2), -k(1)); this.T.set(k(3), k(5), -k(4)); cam.position.copy(this.P); ctl.target.copy(this.T); cam.lookAt(this.T); }
  /** from: whatever carries the camera now goes on doing so until the veil is down, and hears when it is dark. */
  start(from?: { lead(now: number): void; dark(): void }) {
    if (this.on) return; const a = this.app, w = this.w; this.on = true; w.aloft(true); a.ui.close(); a.leave(); this.n = -1; this.t = GLIDE; const stop = h('button', { type: 'button', onclick: () => this.stop() }, 'Stop here'); this.root = h('div', { id: 'tour', role: 'region', 'aria-label': 'Guided flight' }, this.veil, h('div', { class: 'foot' }, this.words, stop), h('div', { class: 'line', 'aria-hidden': 'true' }, this.line)); document.body.append(this.root); document.body.classList.add('touring'); stop.focus({ preventScroll: true }); window.addEventListener('keydown', this.key, true); this.words.setAttribute('aria-live', 'polite'); this.words.replaceChildren();
    let last = 0, dark = 0, wait = 0, still = 0, fit = 0, phase: 'out' | 'hold' | 'fly' = 'out'; const quiet = calm(), cut = (n: number) => { from?.dark(); from = undefined; w.cam.fov = 45; w.cam.zoom = 1; w.between(); still = 0; fit = 0; const s = SHOTS[n]; this.n = n; this.t = 0; a.setLive(false); a.say(''); a.when = this.day(s); w.paint(a.when, true); this.pose(s, quiet ? .5 : 0); w.stream.also = null; this.words.replaceChildren(h('h2', {}, s.title), h('p', {}, s.line)); };
    const fly = (now: number) => {
      const dt = last ? Math.min(.25, (now - last) / 1000) : 0; last = now; if (phase === 'fly') { this.t += dt; const s = SHOTS[this.n], u = Math.min(1, this.t / GLIDE); if (!quiet) this.pose(s, u); this.line.style.transform = `scaleX(${(this.n * (GLIDE + CARD) + this.t) / TOTAL})`; dark = Math.max(0, dark - dt / .55); if (this.n + 1 < SHOTS.length) { if (this.t > 4 && !w.stream.also) { const q = SHOTS[this.n + 1].at; w.stream.also = new THREE.Vector3(q[0], q[2], -q[1]); } if (this.t > GLIDE - .45) phase = 'out'; } else if (this.t >= GLIDE) { this.end(false); return false; } }
      else if (phase === 'out') { from?.lead(now); if (this.n >= 0 && !quiet) { this.t += dt; this.pose(SHOTS[this.n], Math.min(1, this.t / GLIDE)); } dark = quiet ? 1 : Math.min(1, dark + dt / (this.n < 0 ? DOWN : .45)); if (dark >= 1) { cut(this.n + 1); wait = now; phase = 'hold'; } }
      else if (w.fitting) { /* The start, the middle and the end of the way are timed, for one of them can be much heavier. */ const s = SHOTS[this.n]; w.stream.also ??= new THREE.Vector3(s.to[0], s.to[2], -s.to[1]); this.pose(s, quiet ? .5 : [0, .5, .96][fit++ % 3]); }
      else { if (fit && w.stream.also) { w.stream.also = null; this.pose(SHOTS[this.n], quiet ? .5 : 0); still = 0; } still = w.stream.settled && w.built() ? still + 1 : 0; if (!fit && still > 3) { fit = 1; still = 0; w.fit(quiet ? 1 : 3); } else if (fit && still > 3 || now - wait > 6000) phase = 'fly'; }      // the new place stands, with every shape and shader it needs, and its sharpness is chosen, before the picture comes back
      this.veil.style.opacity = String(quiet ? 0 : dark * dark * (3 - 2 * dark)); return true; };
    a.lead(fly, taken => { if (taken && this.on) this.end(true); });
  }
  private key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.stop(); } else if (!['Tab', 'Enter', ' ', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.stop(); };
  /** Leave the flight and stand on the ground below. */
  stop() { if (this.on) this.end(true); }
  private end(down: boolean) { this.on = false; this.w.aloft(false); this.w.stream.also = null; window.removeEventListener('keydown', this.key, true); this.root?.remove(); this.root = null; document.body.classList.remove('touring'); this.app.lead(null); if (down) { const p = this.w.cam.position, d = this.w.cam.getWorldDirection(new THREE.Vector3()), l = Math.hypot(d.x, d.z) || 1; this.app.visit(p.x + d.x / l * 9, -p.z - d.z / l * 9, Math.atan2(d.x, -d.z) * 180 / Math.PI); } else { this.app.say('Now it is yours. Pick a way to get around below.'); document.getElementById('c')?.focus({ preventScroll: true }); } }
  entry() { return h('li', {}, h('button', { type: 'button', onclick: () => this.start() }, 'Take the guided flight', h('small', {}, 'Ninety seconds, six places, one year. Stop anywhere and you are there'))); }
}
