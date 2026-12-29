// Run the Pond: once around Jamaica Pond on the real path, against the clock and the visitor's own best run. Times stay in this browser and nowhere else.
import * as THREE from 'three';
import './loop.css';
import type { App, World } from '../app';
import type { Atlas } from './map';
import type { Hero } from '../world/hero';
import { h } from '../ui/dom';
import { give, sheet } from './give';

const KEY = 'jp.pond', START = [-468, 108], EVERY = .5, AWAY = 14, MILE = 1609.344, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** p: where the runner was every half second, in tenths of a metre, x and y by turns. */
interface Best { t: number; day: string; p: number[] }
export const clock = (t: number, tenths = true) => { const v = tenths ? Math.floor(t * 10) / 10 : Math.round(t), m = Math.floor(v / 60), s = v - m * 60; return `${m}:${s < 10 ? '0' : ''}${tenths ? s.toFixed(1) : Math.floor(s)}`; };
const lead = (d: number) => Math.abs(d) < .5 ? 'level with your best run' : `${Math.abs(d) < 60 ? `${Math.round(Math.abs(d))} s` : clock(Math.abs(d), false)} ${d < 0 ? 'ahead of' : 'behind'} your best run`;

export class Loop {
  state: 'off' | 'go' | 'set' | 'run' = 'off'; best: Best | null = null; /** Length of the path in metres. */ L = 0; /** Metres done, and seconds taken. */ s = 0; t = 0; off = 0;
  private x = new Float32Array(0); private y = this.x; private z = this.x; private at = this.x; private last = 0; private since = 0; private told = 0; private rec: number[] = []; private bestS: number[] = []; private ghost: Hero | null = null; private band: THREE.Mesh | null = null; private lost = false; private bar: HTMLElement | null = null; private clockAt = h('b'); private way = h('span'); private note = h('small'); private keep: HTMLButtonElement | null = null;
  constructor(private app: App, private w: World, private atlas: Atlas) { try { const b = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (b && b.t > 60 && Array.isArray(b.p) && b.p.length > 20 && b.p.every(Number.isFinite)) this.best = b; } catch { /* nobody has run here yet */ } window.addEventListener('keydown', e => { if (this.on && e.key.toLowerCase() === 'r' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) this.hold(); }); }
  get on() { return this.state !== 'off'; }
  async load() {
    if (this.L) return; const d = await fetch(this.w.base + 'pond.json').then(r => { if (!r.ok) throw Error('pond'); return r.json(); }) as { length: number; way: number[][] }, W = d.way.slice(0, -1); let k = 0, b = 1e9; W.forEach((p, i) => { const q = Math.hypot(p[0] - START[0], p[1] - START[1]); if (q < b) { b = q; k = i; } });
    const P = [...W.slice(k), ...W.slice(0, k + 1)], n = P.length; this.x = Float32Array.from(P, p => p[0]); this.y = Float32Array.from(P, p => p[1]); this.z = Float32Array.from(P, p => p[2]); this.at = new Float32Array(n); for (let i = 1; i < n; i++) this.at[i] = this.at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const f = d.length / this.at[n - 1]; for (let i = 0; i < n; i++) this.at[i] *= f; this.L = d.length;
  }
  /** A point of the path, so many metres after the start, with its compass heading. */
  point(s: number) { const L = this.L, q = ((s % L) + L) % L, A = this.at; let a = 0, b = A.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (A[m] <= q) a = m; else b = m; } const u = (q - A[a]) / (A[b] - A[a] || 1), dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a]; return { x: this.x[a] + dx * u, y: this.y[a] + dy * u, h: Math.atan2(dx, dy) }; }
  /** The point of the path nearest to a spot, looked for only a little behind and ahead of s. */
  private near(x: number, y: number, s: number, back = 25, on = 45) {
    const L = this.L, n = this.at.length - 1; let best = 1e9, at = s; for (const turn of [-1, 0, 1]) for (let i = 0; i < n; i++) { const a = this.at[i] + turn * L, b = this.at[i + 1] + turn * L; if (b < s - back || a > s + on) continue; const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], u = Math.max(0, Math.min(1, ((x - this.x[i]) * dx + (y - this.y[i]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(this.x[i] + dx * u - x, this.y[i] + dy * u - y); if (d < best) { best = d; at = a + (b - a) * u; } } return { s: at, off: best };
  }
  /** Go to the start and wait there for the first step over the line. */
  async begin() {
    const a = this.app; try { await this.load(); } catch { a.say('The path could not be loaded. Try again in a moment.'); return; } this.stop(); a.ui.close(); if (a.mode !== 'walk' && a.mode !== 'air') await a.switch('walk'); const p = this.point(-4.5); this.state = 'go'; this.since = performance.now(); a.visit(p.x, p.y, p.h * 180 / Math.PI); this.show(); this.draw(); this.w.canvas.focus({ preventScroll: true });
  }
  private show() {
    this.bar?.remove(); this.keep = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { this.hold(); document.getElementById('c')?.focus({ preventScroll: true }); } }, 'Keep running'); this.bar = h('div', { id: 'run', role: 'group', 'aria-label': 'Run the Pond' }, h('div', {}, this.clockAt, this.way, this.note), this.keep, h('button', { type: 'button', class: 'off', 'aria-label': 'Stop the run', onclick: () => { this.stop(); document.getElementById('c')?.focus({ preventScroll: true }); } }, '×')); document.body.append(this.bar); document.body.classList.add('pond'); this.said = ''; }
  /** Run on by itself, or stop doing so. The visitor still steers. */
  private hold() { if (this.state === 'go') return; this.app.walk.auto = !this.app.walk.auto; }
  private said = '';
  private draw() {
    const s = Math.max(0, Math.min(this.L, this.s)), touch = matchMedia('(pointer: coarse)').matches, say = this.state === 'go' ? 'Going to the start' : this.state === 'set' ? touch ? 'Cross the line to start. Push the stick to its rim to run' : 'Cross the line to start. Hold W and Shift to run, or press R to keep running' : this.lost ? 'Back to the path, please' : this.best && this.t > 3 ? lead(this.gap) : 'The path leads you gently. You can always steer'; const auto = this.app.walk.auto; this.clockAt.textContent = clock(this.t, false); this.way.textContent = `${(s / MILE).toFixed(2)} of ${(this.L / MILE).toFixed(2)} miles`; if (say !== this.said) { this.said = say; this.note.textContent = say; } if (this.keep) { this.keep.hidden = this.state === 'go'; if (this.keep.getAttribute('aria-pressed') !== String(auto)) this.keep.setAttribute('aria-pressed', String(auto)); }
  }
  private gap = 0;
  /** When the best run was this far along. */
  private when(s: number) { const B = this.bestS; let a = 0, b = B.length - 1; if (b < 1 || s <= 0) return 0; if (s >= B[b]) return this.best!.t; while (b - a > 1) { const m = (a + b) >> 1; if (B[m] <= s) a = m; else b = m; } return (a + (s - B[a]) / Math.max(.01, B[b] - B[a])) * EVERY; }
  /** The line on the ground, and the pale runner who repeats the best run. */
  private set() {
    const p = this.point(0), H = this.w.H, nx = Math.cos(p.h), ny = -Math.sin(p.h), fx = Math.sin(p.h), fy = Math.cos(p.h), v: number[] = [], c: number[] = [], ix: number[] = [], N = 10, wide = 1.9; for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const q = v.length / 3; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const u = ((i + a) / N * 2 - 1) * wide, w = (j + b) * .36 - .36, x = p.x + nx * u + fx * w, y = p.y + ny * u + fy * w; v.push(x, this.app.solid.floor(x, -y, H.at(x, y) + .8) + .03, -y); const k = (i + j) % 2 ? [.86, .86, .82] : [.20, .11, .30]; c.push(...k); } ix.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); this.band = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); this.band.receiveShadow = true; this.w.scene.add(this.band);
    if (this.best) { const B = this.best.p, S = this.bestS = [0]; let s = 0; for (let i = 0; i < B.length; i += 2) { s = this.near(B[i] / 10, B[i + 1] / 10, s, 12, 14).s; S[i / 2] = Math.max(S[i / 2 - 1] ?? 0, s); } const one = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb79ad0).multiplyScalar(1.15), transparent: true, opacity: .66, depthWrite: false }), under = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }); this.ghost = this.app.walk.hero.twin(one, under); this.ghost.group.visible = false; this.w.scene.add(this.ghost.group); }
  }
  /** The best run, t seconds in. */
  private haunt(t: number, dt: number) {
    const g = this.ghost, b = this.best; if (!g || !b) return; const B = b.p, n = B.length / 2 - 1, f = t / EVERY, i = Math.floor(f), show = t > .05 && i < n, me = this.app.spot; if (!show) { g.group.visible = false; return; } const q = (k: number): [number, number] => { const j = Math.max(0, Math.min(n, k)); return [B[j * 2] / 10, B[j * 2 + 1] / 10]; }, u = f - i, P = [q(i - 1), q(i), q(i + 1), q(i + 2)], at = (k: 0 | 1) => { const [a, c, d, e] = P.map(p => p[k]); return [.5 * (2 * c + (d - a) * u + (2 * a - 5 * c + 4 * d - e) * u * u + (3 * c - a - 3 * d + e) * u * u * u), .5 * ((d - a) + 2 * (2 * a - 5 * c + 4 * d - e) * u + 3 * (3 * c - a - 3 * d + e) * u * u) / EVERY]; }, [x, vx] = at(0), [y, vy] = at(1), far = Math.hypot(x - me.x, y + me.z); g.group.visible = far < 160; if (far > 160) { this.near0 = true; return; }
    const y0 = this.app.solid.floor(x, -y, this.w.H.at(x, y) + .7), face = Math.hypot(vx, vy) > .3 ? Math.atan2(-vx, vy) : this.face; this.face += wrap(face - this.face) * (this.near0 ? 1 : 1 - Math.exp(-dt * 9)); const pose = { x, y: y0, z: -y, vx, vz: -vy, face: this.face, look: 0, up: 0 }; if (this.near0) { g.put(pose); this.near0 = false; } else g.step(pose, dt);
  }
  private face = 0; private near0 = true;
  tick(now: number) {
    if (this.state === 'off') return; const a = this.app, dt = this.last ? Math.max(0, Math.min(.05, (now - this.last) / 1000)) : 0; this.last = now;
    if (this.state === 'go') { if (a.traveling || a.mode !== 'walk') { if (performance.now() - this.since > 40000) this.stop(); return; } if (Math.hypot(a.spot.x - this.x[0], -a.spot.z - this.y[0]) > 60) { this.stop(); return; } this.state = 'set'; this.s = -4.5; this.t = 0; this.rec = []; this.near0 = true; this.lost = false; this.gap = 0; this.set(); a.walk.guide = (x, z) => { if (this.lost) { const p = this.point(this.s + 3); return Math.atan2(p.x - x, p.y + z); } const p = this.point(this.s + 6 + a.walk.speed * .6); return Math.atan2(p.x - x, p.y + z); }; }
    if (a.mode !== 'walk') { this.stop(); a.say('The run is over. It counts only on foot.'); return; }
    const m = a.spot, q = this.near(m.x, -m.z, this.s); this.off = q.off; const was = this.s; if (q.off < AWAY) this.s = q.s; const lost = q.off >= AWAY; if (lost !== this.lost) { this.lost = lost; this.draw(); }
    if (this.state === 'set') { if (this.s > 0 && this.s < 30) { this.state = 'run'; this.t = 0; this.rec = [Math.round(m.x * 10), Math.round(-m.z * 10)]; a.noise('start', 1); this.draw(); } else if (now - this.told > 300) { this.told = now; this.draw(); } return; }
    this.t += dt; while (this.rec.length / 2 * EVERY <= this.t) this.rec.push(Math.round(m.x * 10), Math.round(-m.z * 10)); this.haunt(this.t, dt);
    if (this.s >= this.L) { const over = this.s - was > .01 ? (this.s - this.L) / (this.s - was) : 0; this.finish(this.t - Math.max(0, Math.min(1, over)) * dt); return; } if (now - this.told > 250) { this.told = now; if (this.best) this.gap = this.t - this.when(this.s); this.draw(); }
  }
  private finish(t: number) {
    const a = this.app, old = this.best, d = new Date(), two = (n: number) => String(n).padStart(2, '0'), run: Best = { t: Math.round(t * 100) / 100, day: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, p: this.rec }, first = !old, better = !old || run.t < old.t; if (better) { this.best = run; try { localStorage.setItem(KEY, JSON.stringify(run)); } catch { /* it lasts until the page is closed */ } } a.noise('finish', 1); this.stop(); void this.result(run, old, first, better);
  }
  private async result(run: Best, old: Best | null, first: boolean, better: boolean) {
    const c = await this.picture(run, old, better), a = this.app, d = old ? run.t - old.t : 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Once around Jamaica Pond in ${clock(run.t)}`); a.ui.show({ tint: '#8a63ab', title: 'Once around the pond', body: [h('p', { class: 'sub' }, first ? 'Your first time around, and so your best.' : better ? `A new best run, ${clock(-d)} faster than before.` : `${clock(d)} slower than your best run.`), h('div', { class: 'result' }, c), h('button', { type: 'button', class: 'do', onclick: (e: Event) => void give(e.currentTarget as HTMLButtonElement, () => sheet(c), 'jamaica-pond-run.jpg', t => a.say(t)) }, matchMedia('(pointer: coarse)').matches ? 'Share' : 'Save the card'), h('button', { type: 'button', class: 'do', onclick: () => void this.begin() }, 'Run again'), h('p', { class: 'small' }, 'Your best time is kept in this browser only. A lilac runner repeats it beside you next time.')] }, 'Run');
  }
  /** The result as a picture: the route around the water, the time and the distance. */
  private async picture(run: Best, old: Best | null, better: boolean) {
    const W = 1200, H = 1500, c = document.createElement('canvas'), g = c.getContext('2d')!, m = document.createElement('canvas'), mw = W - 120, mh = 900; c.width = W; c.height = H; await document.fonts.ready; await Promise.all([document.fonts.load('100px YoungSerif'), document.fonts.load('30px Atkinson')]).catch(() => {}); g.fillStyle = '#fbfcfa'; g.fillRect(0, 0, W, H); m.width = mw; m.height = mh; const a = m.getContext('2d')!, x0 = Math.min(...this.x), x1 = Math.max(...this.x), y0 = Math.min(...this.y), y1 = Math.max(...this.y), k = Math.min((mw - 150) / (x1 - x0), (mh - 130) / (y1 - y0)), w = mw / k, hh = mh / k, ox = (x0 + x1) / 2 - w / 2, oy = (y0 + y1) / 2 - hh / 2; this.atlas.paint(a, ox, oy, w, hh, k, true); const at = (x: number, y: number): [number, number] => [(x - ox) * k, (oy + hh - y) * k]; a.lineJoin = a.lineCap = 'round'; for (const [col, wd] of [['#fbfcfa', 17], ['#8a63ab', 10]] as [string, number][]) { a.strokeStyle = col; a.lineWidth = wd; a.beginPath(); for (let i = 0; i < run.p.length; i += 2) a[i ? 'lineTo' : 'moveTo'](...at(run.p[i] / 10, run.p[i + 1] / 10)); a.stroke(); }
    { const [x, y] = at(this.x[0], this.y[0]); a.beginPath(); a.arc(x, y, 17, 0, 7); a.fillStyle = '#fbfcfa'; a.fill(); a.lineWidth = 7; a.strokeStyle = '#1f4e5a'; a.stroke(); a.save(); a.translate(x + 92, y + 2); this.atlas.word(a, 'Boathouse', 27, '#1f4e5a', true); a.restore(); a.save(); a.translate(...at((x0 + x1) / 2, (y0 + y1) / 2)); this.atlas.word(a, 'Jamaica Pond', 40, '#2b6577'); a.restore(); }
    g.drawImage(m, 60, 60); g.strokeStyle = '#1f4e5a'; g.lineWidth = 2; g.strokeRect(60, 60, mw, mh); g.fillStyle = '#1f4e5a'; g.textAlign = 'left'; g.font = '190px YoungSerif, Georgia, serif'; g.fillText(clock(run.t), 54, 1170); g.font = '54px YoungSerif, Georgia, serif'; g.fillText('Once around Jamaica Pond', 60, 1265); g.fillStyle = '#54474c'; g.font = '34px Atkinson, sans-serif'; const day = new Date(run.day + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); g.fillText(`${(this.L / MILE).toFixed(2)} miles on the path around the water. ${day}`, 60, 1322); g.fillText(!old ? 'First run' : better ? `Best run so far, ${clock(old.t - run.t)} faster` : `${clock(run.t - old.t)} behind the best run`, 60, 1370); g.font = '25px Atkinson, sans-serif'; g.fillText('Run on a screen, in Open JP. Map from public records and © OpenStreetMap contributors', 60, 1446); return c;
  }
  stop() {
    this.state = 'off'; this.bar?.remove(); this.bar = null; document.body.classList.remove('pond'); const W = this.app.walk; W.guide = null; W.auto = false; this.last = 0; this.t = this.s = 0; if (this.band) { this.band.removeFromParent(); this.band.geometry.dispose(); (this.band.material as THREE.Material).dispose(); this.band = null; } if (this.ghost) { this.ghost.group.removeFromParent(); (this.ghost.mesh!.material as THREE.Material).dispose(); this.ghost = null; }
  }
  /** The entry on the Discover card. */
  entry() { return h('li', {}, h('button', { type: 'button', onclick: () => void this.begin() }, 'Run the Pond', h('small', {}, `Once around Jamaica Pond, 1.46 miles, against the clock.${this.best ? ` Your best is ${clock(this.best.t)}` : ''}`))); }
}
