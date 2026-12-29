// What the page adds while someone explores: the bar of ways to get around, a few small buttons, a card to choose a character, and a short list of the controls that shows itself once for each way.
import { h } from './dom';
import type { Card } from './ui';
import type { Walk } from '../walk';
import { LOOKS, type Look } from '../world/hero';

const KEY = 'jp.hint', seen = (m: string) => { try { return localStorage.getItem(m === 'walk' ? KEY : `${KEY}.${m}`) === '1'; } catch { return false; } }, touch = () => matchMedia('(pointer: coarse)').matches, NS = 'http://www.w3.org/2000/svg';
/** A small drawing of a look, in the clothes of the present season. */
function figure(l: Look, season: 'cold' | 'mild' | 'warm') {
  const [top, legs, shoe, extra] = l[season].map(c => '#' + c), skin = '#' + l.skin, hair = '#' + l.hair, s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 40 84'); s.setAttribute('width', '40'); s.setAttribute('height', '84'); s.setAttribute('aria-hidden', 'true');
  const p = (d: string, f: string) => { const e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); e.setAttribute('fill', f); s.append(e); }, cold = season === 'cold', warm = season === 'warm', long = cold && l.coat === 'long', hem = cold ? long ? 58 : 48 : 44;
  if (l.cut === 'bob') p('M12.5 10a7.5 8 0 0 1 15 0v9h-15z', hair); if (l.cut === 'tail') p('M25 6q6 2 4.500 13l-3-3z', hair); if (l.cut === 'curls') p('M20 .5a9 9 0 0 1 9 9.500q0 6-4 6h-10q-4 0-4-6a9 9 0 0 1 9-9.500z', hair);
  p('M17.500 15h5v6h-5z', skin); p('M14.500 9.500a5.500 6 0 0 1 11 0q0 7-5.500 8.500q-5.500-1.500-5.500-8.500z', skin); p('M13.800 10q-.3-8 6.200-8t6.200 8q-2-4-6.200-4t-6.200 4z', hair);
  if (warm && l.shorts) { p('M14.500 56h4.600v20h-4.600zM20.900 56h4.600v20h-4.600z', skin); p('M13.500 40h13v19h-5.800l-.7-8-.7 8h-5.800z', legs); } else p('M13.500 40h13l-.8 37h-4.700l-1-26-1 26h-4.700z', legs);
  p(`M13 20.500q7-2 14 0l1 ${hem - 20.500}h-16z`, top); const arm = warm ? 31 : 44; p(`M13 20.500q-3.500 1-4 5l-1.500 ${arm - 25.500}h4.200l1.800-14zM27 20.500q3.500 1 4 5l1.500 ${arm - 25.500}h-4.200l-1.800-14z`, top); if (warm) p('M8.200 31h3.400l-.6 14h-3zM28.400 31h3.400l.2 14h-3z', skin); else p('M7.600 44h3.600v4h-3.600zM28.800 44h3.600v4h-3.600z', cold ? '#2b2a2d' : skin);
  p('M13 76h6v5h-7.500q0-4 1.500-5zM21 76h6q1.500 1 1.500 5h-7.500z', shoe); if (cold && l.scarf) p('M14.500 18h11v4h-3.500v13h-4v-13h-3.500z', extra); if (cold && l.hat) p('M13.300 8.500q0-7.500 6.700-7.500t6.700 7.500z', extra); return s;
}
export type Mode = 'air' | 'walk' | 'bike' | 'drive' | 'drone';
/** The keys of each way to get around, and what a thumb does on a phone. */
const KEYS: Record<Exclude<Mode, 'air'>, [string[], string][]> = { walk: [[['W', 'A', 'S', 'D'], 'Walk'], [['Shift'], 'Run, or tap W twice'], [['Drag'], 'Look around'], [['V'], 'First or third person'], [['Esc'], 'Back to the air']], bike: [[['W'], 'Pedal'], [['A', 'D'], 'Turn'], [['S'], 'Brake'], [['Shift'], 'Ride hard'], [['B'], 'Ring the bell'], [['V'], 'Change the view']], drive: [[['W'], 'Go'], [['S'], 'Brake, then back up'], [['A', 'D'], 'Steer'], [['Space'], 'Hand brake'], [['H'], 'Horn'], [['V'], 'Inside or behind']], drone: [[['W', 'A', 'S', 'D'], 'Fly'], [['Space'], 'Up'], [['C'], 'Down, and land'], [['Drag'], 'Turn and look'], [['Shift'], 'Faster'], [['V'], 'Change the view']] };
const THUMB: Record<Exclude<Mode, 'air'>, [string[], string][]> = { walk: [[['Stick'], 'Push to walk, all the way to run'], [['Drag'], 'Look around'], [['View'], 'First or third person']], bike: [[['Stick'], 'Up to pedal, sideways to turn, down to brake'], [['Drag'], 'Look around']], drive: [[['Stick'], 'Up to go, sideways to steer, down to brake'], [['Drag'], 'Look around']], drone: [[['Stick'], 'Up to fly ahead, sideways to turn'], [['Up', 'Down'], 'Hold to rise or land'], [['Drag'], 'Look around']] };
const NAMES: [Exclude<Mode, 'air'>, string][] = [['walk', 'Walk'], ['bike', 'Bike'], ['drive', 'Drive'], ['drone', 'Drone']];
/** What the bar needs to know about whatever the visitor rides. */
export interface Ride { mode: Mode; go(m: Mode): void; inside(): boolean; turn(): void; /** Speed in metres a second and, in the air, height above the ground in metres. */ pace(): [number, number | null]; lift(v: number): void; call(): void; warm(): void }
export class Stroll {
  private modes: Record<string, HTMLButtonElement> = {}; private gauge = h('output', { id: 'gauge', 'aria-live': 'off' }); private told = ''; private up: HTMLButtonElement; private dn: HTMLButtonElement; private ring: HTMLButtonElement; private look: HTMLButtonElement; private now: Mode = 'air'; private bar2: HTMLElement;
  private bar: HTMLElement; private see: HTMLButtonElement; private help: HTMLButtonElement; private tip: HTMLElement | null = null; private gone = 0; private went = 0; private was = { x: 0, z: 0 };
  constructor(private walk: Walk, private host: { show(c: Card, key: string): void; open(): string; close(): void }, private ride: Ride) {
    const back = () => document.getElementById('c')?.focus({ preventScroll: true }), hold = (n: string, v: number) => { const b = h('button', { type: 'button' }, n); b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); ride.lift(v); e.preventDefault(); }); for (const k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => ride.lift(0)); b.addEventListener('contextmenu', e => e.preventDefault()); return b; };
    this.bar2 = h('div', { id: 'modes', role: 'group', 'aria-label': 'Ways to get around' }, ...NAMES.map(([m, n]) => this.modes[m] = h('button', { type: 'button', 'aria-pressed': 'false', 'data-m': m, onpointerenter: () => ride.warm(), onclick: () => { ride.go(this.ride.mode === m ? 'air' : m); back(); } }, n)), this.gauge); document.body.append(this.bar2); this.up = hold('Up', 1); this.dn = hold('Down', -1); this.ring = h('button', { type: 'button', onclick: () => { ride.call(); back(); } }, 'Bell');
    this.see = h('button', { type: 'button', onclick: () => { if (walk.on) walk.turnTo(walk.sight === 'third' ? 'first' : 'third'); else ride.turn(); back(); } }); const look = this.look = h('button', { type: 'button', onclick: () => host.open() === 'Character' ? host.close() : host.show(this.card(), 'Character') }, 'Character'); this.help = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => this.tip ? this.hide() : this.hint() }, 'Controls');
    this.bar = h('div', { id: 'stroll', role: 'group', 'aria-label': 'Controls and view', hidden: true }, this.up, this.dn, this.ring, this.see, look, this.help); document.body.append(this.bar); walk.changed.push(() => this.draw()); this.draw();
  }
  /** Bring the buttons in step with how the visitor gets around. */
  draw() {
    const w = this.walk, m = this.now = this.ride.mode, on = m !== 'air', fresh = this.told !== m; this.bar.hidden = !on; for (const [k, b] of Object.entries(this.modes)) { b.setAttribute('aria-pressed', String(k === m)); b.title = k === m ? 'Press again to rise back into the air' : ''; }
    const third = w.on ? w.sight === 'third' : !this.ride.inside(), other = m === 'drive' ? third ? 'Inside' : 'Outside' : m === 'drone' ? third ? 'Camera view' : 'Behind' : third ? 'First person' : 'Third person'; this.see.replaceChildren(touch() ? 'View' : other); this.see.setAttribute('aria-label', `Switch the view: ${other.toLowerCase()}`); this.see.title = touch() ? '' : 'V'; this.look.hidden = m === 'drive' || m === 'drone'; this.up.hidden = this.dn.hidden = m !== 'drone' || !touch(); this.ring.hidden = m !== 'bike' && m !== 'drive'; this.ring.textContent = m === 'drive' ? 'Horn' : 'Bell';
    if (!fresh) return; this.told = m; this.meter(true); this.hide(); if (this.host.open() === 'Character' && this.look.hidden || !on && this.host.open() === 'Character') this.host.close(); if (on && !seen(m)) this.hint();
  }
  /** How fast, and in the air how high. */
  private meter(now = false) { const t = performance.now(); if (!now && t - this.beat < 200) return; this.beat = t; const m = this.now; this.gauge.hidden = m !== 'bike' && m !== 'drive' && m !== 'drone'; if (this.gauge.hidden) return; const [v, up] = this.ride.pace(), s = up === null ? `${Math.round(v / .44704)} mph` : `${Math.round(up / .3048 / 5) * 5} ft`; if (this.gauge.textContent !== s) this.gauge.textContent = s; } private beat = 0;
  /** The controls, in one small strip. The first time it goes away by itself after some moving about. */
  hint() {
    const m = this.now; if (m === 'air') return; this.hide(); const list = (touch() ? THUMB : KEYS)[m].map(([k, t]) => h('li', {}, ...k.map(x => h('kbd', {}, x)), h('span', {}, t)));
    this.tip = h('div', { id: 'hint', role: 'status' }, h('ul', {}, ...list), h('button', { type: 'button', 'aria-label': 'Close the controls', onclick: () => this.hide() }, '×')); document.body.append(this.tip); this.help.setAttribute('aria-expanded', 'true'); this.went = 0; this.was = this.at(); this.gone = performance.now(); try { localStorage.setItem(m === 'walk' ? KEY : `${KEY}.${m}`, '1'); } catch { /* it will show again next time */ }
  }
  /** Where the visitor is. */ at: () => { x: number; z: number } = () => this.walk.spot;
  hide() { this.tip?.remove(); this.tip = null; this.help.setAttribute('aria-expanded', 'false'); }
  /** Called now and then while walking: the strip leaves once its reader has walked a while, or after half a minute. */
  tick() { this.meter(); if (!this.tip) return; const s = this.at(), t = performance.now() - this.gone; this.went += Math.hypot(s.x - this.was.x, s.z - this.was.z); this.was = s; if (t > 30000 || t > 7000 && this.went > 12) this.hide(); }
  get hinting() { return !!this.tip; }
  private card(): Card {
    const w = this.walk, s = w.hero.season, now = { cold: 'It is cold, so everyone wears a coat.', mild: 'It is mild, so everyone wears a hooded sweater.', warm: 'It is warm, so everyone wears light clothes.' }[s];
    return { title: 'Character', body: [h('p', {}, 'Choose who you walk as.'), h('div', { class: 'looks', role: 'group', 'aria-label': 'Characters' }, ...LOOKS.map(l => h('button', { type: 'button', 'data-k': 'look' + l.id, 'aria-pressed': String(w.look.id === l.id), onclick: () => { w.wear(l); if (w.sight === 'first') w.turnTo('third'); this.host.show(this.card(), 'Character'); document.querySelector<HTMLElement>(`#card [data-k=look${l.id}]`)?.focus({ preventScroll: true }); } }, figure(l, s), h('span', {}, l.name)))), h('p', { class: 'small' }, now, ' Clothes follow the season you are looking at. These people are drawn, not portraits of anyone.')] };
  }
}
