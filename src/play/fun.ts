// The things to do besides looking around: the round map, the places to discover, and the ways to spend a few minutes. Fetched once the world stands, so they never delay the first view.
import type { App, World } from '../app';
import { h } from '../ui/dom';
import { U } from '../engine/shared';
import { Atlas } from './map';
import { Finds, PLACES } from './finds';
import { Docks, type Rack } from './docks';
import { Loop } from './loop';
import { Tour } from './tour';

const COLOR: Record<string, string> = { bus: '#b98a00', long: '#b98a00', orange: '#ed8b00', green7: '#00843d', green8: '#00843d', rail: '#80276c' }, NAME: Record<string, string> = { bus: 'Bus', long: 'Bus', orange: 'Orange Line', green7: 'Green Line', green8: 'Green Line', rail: 'Commuter rail' };
export class Fun {
  atlas: Atlas; finds: Finds; docks: Docks; loop: Loop; tour: Tour; private offer = h('button', { id: 'offer', type: 'button', hidden: true, onclick: () => { this.deed?.(); document.getElementById('c')?.focus({ preventScroll: true }); } }); private deed: (() => void) | null = null; private told = ''; private beat = 0;
  constructor(private app: App, private w: World) {
    const { app: a } = this; this.atlas = new Atlas({ me: () => { const s = a.spot; return { x: s.x, y: -s.z, h: s.h, mode: a.mode }; }, live: () => a.live ? a.layer.list.map(v => ({ x: v.x, y: v.y, dx: v.dx, dy: v.dy, color: COLOR[v.kind], name: NAME[v.kind] })) : [], finds: () => this.finds.all, homes: a.homes, base: w.base, say: t => a.say(t), still: () => this.tour.on, travel: (x, y, f) => this.travel(x, y, f) });
    this.finds = new Finds({ me: () => { const s = a.spot, g = w.H.at(s.x, -s.z); return { x: s.x, y: -s.z, h: s.h, mode: a.mode, up: s.y - (Number.isFinite(g) ? g : s.y) }; }, show: (c, k) => a.ui.show(c, k, k !== 'Place'), close: () => a.ui.close(), travel: (x, y, f) => this.travel(x, y, f), ground: (x, y) => w.H.at(x, y), noise: (n, v) => a.noise(n, v), say: t => a.say(t), atlas: this.atlas, busy: () => a.traveling || this.loop.on || this.tour.on }); w.scene.add(this.finds.group); this.loop = new Loop(a, w, this.atlas); this.tour = new Tour(a, w);
    this.docks = new Docks(w.stream, () => a.live ? a.layer.feeds.dock.data ?? null : null, () => this.atlas.data?.docks ?? []); w.scene.add(this.docks.group); document.body.append(this.offer); window.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'f' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) this.deed?.(); });
    a.pickers.unshift((_, ray, reach) => { const p = this.finds.pick(ray, reach); return p ? { key: 'Place', card: { tint: '#8a63ab', title: p.name, body: [h('p', { class: 'sub' }, p.where), h('p', {}, a.mode === 'air' ? 'A place to discover. Go down there to collect its stamp.' : 'A place to discover. Come a little closer to collect its stamp.')] } } : null; });
  }
  async start() { await this.atlas.load(); return this; }
  /** Go to a spot on the map. For a place to discover, arrive a few steps before it and face it. */
  travel(x: number, y: number, find?: string) {
    const a = this.app, p = find && PLACES.find(q => q.id === find), m = a.mode, now = a.spot.h * 180 / Math.PI; if (p) { if (this.finds.got[p.id]) { const q = this.atlas.snap(p.x, p.y, m === 'drive', 14); a.visit(q.x, q.y, p.h); return; } const back = p.h * Math.PI / 180, q = this.atlas.snap(p.x - Math.sin(back) * 24, p.y - Math.cos(back) * 24, m === 'drive', 0); a.visit(q.x, q.y, Math.hypot(p.x - q.x, p.y - q.y) > 3 ? Math.atan2(p.x - q.x, p.y - q.y) * 180 / Math.PI : p.h); return; }
    if (m === 'walk' || m === 'air') { const n = a.land(x, y, now); if (n.x !== x || n.y !== y) { a.visit(n.x, n.y, n.head); return; } } const bad = a.solid.wet(x, -y) || a.homes.ready && a.homes.at(x, y) >= 0, q = m === 'drone' ? { x, y, a: now } : this.atlas.snap(x, y, m === 'drive' || m === 'bike', bad ? 0 : 9); let d = q.a; if (Math.cos((d - now) * Math.PI / 180) < 0) d += 180; a.visit(q.x, q.y, d);
  }
  card() { return this.finds.card([h('h3', {}, 'Things to do'), h('ul', {}, this.tour.entry(), this.loop.entry(), h('li', {}, h('button', { type: 'button', onclick: () => { this.app.ui.close(); this.app.photo(); } }, 'Take a picture', h('small', {}, 'Lens, focus, weather, poses and a frame'))))]); }
  /** A small button over the bar for whatever is within reach. */
  private propose(text: string, note: string, deed: (() => void) | null) { this.deed = deed; const s = text + note; if (s === this.told) return; this.told = s; this.offer.hidden = !text; this.offer.disabled = !deed; this.offer.replaceChildren(...(text ? [h('b', {}, text), h('small', {}, note), ...(deed && !matchMedia('(pointer: coarse)').matches ? [h('kbd', {}, 'F')] : [])] : [])); }
  private reach() {
    const a = this.app, m = a.mode, s = a.spot, bike = a.play?.bike, d = m === 'walk' || m === 'bike' && bike?.blue && bike.speed < 2.5 ? this.docks.by(s.x, -s.z) : null; if (!d || a.traveling) { this.propose('', '', null); return; }
    if (m === 'bike') { this.propose('Return the bike', d.name, () => { this.docks.give(d); a.noise('dock', 1); void a.switch('walk'); }); return; } const n = d.n, note = d.real ? `${d.name}. ${n} ${n === 1 ? 'bike' : 'bikes'} here now` : d.name; if (d.shut || !n) this.propose('No bike to take', d.real ? `${d.name} is ${d.shut ? 'not lending now' : 'empty now'}` : d.name, null); else this.propose('Take a bike', note, () => this.ride(d));
  }
  private ride(d: Rack) { this.docks.take(d); this.app.noise('dock', 1); const a = this.app, s = a.spot, u = s.x - d.x, v = -s.z - d.y, k = u * d.fx + v * d.fy, x = s.x + d.fx * (2.1 - k), y = -s.z + d.fy * (2.1 - k); void a.switch('bike', true).then(() => { if (a.mode === 'bike') a.play!.begin('bike', x, -y, Math.atan2(d.fx, d.fy)); }); }
  tick(now: number) { this.docks.tick(now, this.w.cam.position); if (now - this.beat > 200) { this.beat = now; this.reach(); } this.loop.tick(now); this.finds.tick(now, this.w.cam, 1 / Math.max(.3, this.w.post.exposure) * (U.uNight.value > .5 ? .62 : .95)); this.atlas.tick(now); }
}
