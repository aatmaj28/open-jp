// The page around the world: one slim bar, one card at a time, everything else on demand.
import './ui.css';
import serif from '@fontsource/young-serif/files/young-serif-latin-400-normal.woff2?url';
import sans from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2?url';
import bold from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2?url';
import { dayName, h, link } from './dom';
import { ARB } from './plants';
import places from './places.json';

for (const [n, u, w] of [['YoungSerif', serif, '400'], ['Atkinson', sans, '400'], ['Atkinson', bold, '700']]) document.fonts.add(new FontFace(n, `url(${u})`, { weight: w, display: 'swap' }));

export interface Card { tint?: string; title: string; body: (Node | string | null | undefined | false)[]; /** Called when the card is replaced or closed. */ gone?: () => void }
export interface Layer { id: string; name: string; note: string; on: boolean; set(on: boolean): void }
export interface Host { go(v: number[], when?: string): void; when(): Date; setWhen(d: Date, final: boolean): void; now(): void; panel(): void; leave(): boolean; live(): boolean; layers: Layer[]; arboretum: boolean; base: string; canvas: HTMLCanvasElement; quality: { get(): Q | null; set(l: Q | null): void; now(): Q } }
type Q = 'low' | 'medium' | 'high';

export class Ui {
  private card = h('aside', { id: 'card', hidden: true, tabindex: '-1', 'aria-live': 'polite' }); private open = ''; private gone: (() => void) | undefined; private btn: Record<string, HTMLButtonElement> = {}; private back: HTMLElement | null = null;
  constructor(private host: Host) {
    const nav = h('nav', { 'aria-label': 'Open JP' }), panels: [string, () => Card][] = [['Places', () => this.places()], ['Time', () => this.time()], ['Layers', () => this.layers()], ['About', () => this.about()]];
    nav.append(this.btn.Live = h('button', { type: 'button', id: 'live', 'aria-expanded': 'false', 'aria-controls': 'card', onclick: () => { if (this.open === 'Live') return this.close(); if (!host.live()) host.now(); host.panel(); } }, 'Go live'));
    for (const [n, f] of panels) nav.append(this.btn[n] = h('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'card', onclick: () => this.open === n ? this.close() : this.show(f(), n) }, n));
    document.body.append(h('header', { id: 'bar' }, h('h1', {}, 'Open JP'), nav), this.card); window.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!this.card.hidden) this.close(); else this.host.leave(); });
  }
  /** Put a card up in place of whatever is there. key marks the bar button it belongs to, or names a card that refreshes itself. */
  show(c: Card, key = 'card', focus = true) {
    this.gone?.(); this.gone = c.gone; if (this.card.hidden) this.back = document.activeElement as HTMLElement; const top = key === this.open ? this.card.scrollTop : 0; this.open = key; for (const [n, b] of Object.entries(this.btn)) b.setAttribute('aria-expanded', String(n === key));
    this.card.style.setProperty('--tint', c.tint ?? 'var(--pond)'); this.card.setAttribute('aria-label', c.title); this.card.replaceChildren(h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: () => this.close() }, '×'), h('h2', {}, c.title), ...c.body.filter(Boolean) as Node[]); this.card.hidden = false; this.card.scrollTop = top; if (focus) this.card.focus({ preventScroll: true });
  }
  /** Put newer facts into the card that is open. Scroll, focus and opened parts stay as they were. */
  refresh(c: Card) {
    const k = this.card.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k ?? (document.activeElement as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k : undefined, top = this.card.scrollTop, open = new Set([...this.card.querySelectorAll<HTMLElement>('details[open]')].map(d => d.dataset.k)), shut = this.card.querySelector('.close')!, had = document.activeElement !== document.body && this.card.contains(document.activeElement);
    this.card.style.setProperty('--tint', c.tint ?? 'var(--pond)'); this.card.setAttribute('aria-label', c.title); const t = this.card.querySelector('h2')!; if (t.textContent !== c.title) t.textContent = c.title; for (const n of [...this.card.childNodes]) if (n !== shut && n !== t) n.remove(); this.card.append(...c.body.filter(Boolean) as Node[]); for (const d of this.card.querySelectorAll<HTMLDetailsElement>('details')) if (open.has(d.dataset.k)) d.open = true; this.card.scrollTop = top;
    if (k) (this.card.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"] summary, [data-k="${CSS.escape(k)}"]`) ?? this.card).focus({ preventScroll: true }); else if (had && !this.card.contains(document.activeElement)) this.card.focus({ preventScroll: true });
  }
  close() { this.gone?.(); this.gone = undefined; this.card.hidden = true; this.open = ''; for (const b of Object.values(this.btn)) b.setAttribute('aria-expanded', 'false'); (this.back?.isConnected ? this.back : this.host.canvas).focus({ preventScroll: true }); }
  get showing() { return this.open; }
  private places(): Card {
    const parts: Node[] = []; for (const g of places) { if (g.arboretum && !this.host.arboretum) continue; parts.push(h('h3', {}, g.name), h('ul', {}, ...g.list.map(p => h('li', {}, h('button', { type: 'button', onclick: () => { this.host.go(p.v, (p as any).t); if (innerWidth <= 560) this.close(); } }, p.name, h('small', {}, p.note)))))); }
    return { title: 'Places', body: parts };
  }
  private time(): Card {
    const d = this.host.when(), y = d.getFullYear(), day = Math.round((Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / 864e5), say = h('strong', {}), clock = h('strong', {}), live = h('button', { type: 'button', class: 'do', 'aria-pressed': String(this.host.live()), onclick: () => { this.host.now(); this.show(this.time(), 'Time', false); } }, 'Live now');
    const a = h('input', { type: 'range', min: '0', max: '364', step: '1', 'aria-label': 'Day of the year' }), b = h('input', { type: 'range', min: '0', max: '1439', step: '5', 'aria-label': 'Time of day' }); a.value = String(day); b.value = String(d.getHours() * 60 + d.getMinutes());
    const read = () => new Date(y, 0, 1 + Number(a.value), 0, Number(b.value)), tell = () => { const t = read(); say.textContent = dayName(Number(a.value)); clock.textContent = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); a.setAttribute('aria-valuetext', say.textContent); b.setAttribute('aria-valuetext', clock.textContent); }, set = (final: boolean) => { tell(); live.setAttribute('aria-pressed', 'false'); this.host.setWhen(read(), final); };
    a.addEventListener('input', () => tell()); a.addEventListener('change', () => set(true)); b.addEventListener('input', () => set(false)); b.addEventListener('change', () => set(true)); tell();
    const jump = (n: string, k: number, m: number) => h('button', { type: 'button', class: 'do', onclick: () => { a.value = String(k); b.value = String(m); set(true); } }, n);
    return { title: 'Time and season', body: [h('div', { class: 'row' }, h('span', {}, 'Day'), say), a, h('div', { class: 'row' }, h('span', {}, 'Time'), clock), b, h('div', {}, live, jump('Lilacs in May', 133, 960), jump('October color', 291, 930), jump('January morning', 19, 505)), h('p', { class: 'small' }, 'Sun, moon and stars stand where they do in the real sky. Leaves and flowers follow dates typical for Boston.')] };
  }
  private layers(): Card { const list = this.host.layers.map(l => h('label', {}, h('input', { type: 'checkbox', checked: l.on, onchange: (e: Event) => { l.on = (e.target as HTMLInputElement).checked; l.set(l.on); } }), h('span', {}, l.name, h('small', {}, l.note)))); const q = this.host.quality, name = (l: Q) => l[0].toUpperCase() + l.slice(1), pick = (l: Q | null, n: string) => h('button', { type: 'button', class: 'do', 'aria-pressed': String(q.get() === l), onclick: () => { q.set(l); this.show(this.layers(), 'Layers', false); } }, n);
    return { title: 'Layers', body: [...list, h('h3', {}, 'Picture quality'), h('div', {}, pick(null, 'Automatic'), pick('low', 'Low'), pick('medium', 'Medium'), pick('high', 'High')), h('p', { class: 'small' }, q.get() ? 'Automatic keeps the picture moving smoothly on this device.' : `Now ${name(q.now()).toLowerCase()}. It changes by itself to keep the picture moving smoothly.`)] }; }
  private about(): Card {
    const src = h('div', {}); fetch(this.host.base + 'sources.json').then(r => r.json()).then((l: { name: string; what: string; licence: string; link: string; date: string }[]) => src.append(...l.map(s => h('p', { class: 'small' }, link(s.link, s.name), `: ${s.what}. ${s.licence}. ${s.date ? `Downloaded ${s.date}` : 'Read live by your browser'}.`)))).catch(() => src.append('The list of sources could not be loaded.'));
    return { title: 'About Open JP', body: [
      h('p', {}, 'Jamaica Plain and Mission Hill in 3D, made from public records and laser surveys.'),
      this.host.arboretum && h('h3', {}, 'Arnold Arboretum'), this.host.arboretum && h('p', {}, 'Plant, path and boundary records: ', link(ARB.link, ARB.name), '. Used with written permission.'),
      h('h3', {}, 'What is real, and what is drawn'), h('p', {}, 'Building outlines, heights and roof shapes, the ground, streets, and the position of trees, lamps and tracks come from records and laser surveys. Window layout, most paint colors, porch details, branches, leaves and the wires between poles are estimated or drawn. Parked cars are simulated. In live view, trains, buses, bikes and weather are real and of this moment, and the shapes of the vehicles are drawn. Buildings across the Brookline line are shown in less detail.'),
      h('p', {}, h('strong', {}, 'Not for navigation, surveying or digging.')), h('h3', {}, 'Moving around'), h('p', {}, 'Drag to move. Turn with the right button or two fingers. Scroll or pinch to zoom. Click or tap a tree, a stop, a bike dock or a live bus or train to read about it. By keyboard: arrow keys move, Shift and arrow keys turn, plus and minus zoom, Enter reads what is at the centre.'), h('h3', {}, 'Sources'), src, h('p', { class: 'small' }, 'Stars and planets: Yale Bright Star Catalogue and astronomy-engine, MIT licence. Typefaces: Young Serif and Atkinson Hyperlegible, SIL Open Font License. 3D drawing: three.js, MIT licence.')] };
  }
}
