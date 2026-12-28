// Search by address, street or place. Everything is looked up in the browser: nothing typed here is sent anywhere.
import { readPack, sum } from '../world/pack';
import chosen from './places.json';

export interface Hit { kind: 'address' | 'street' | 'place'; name: string; note: string; x: number; y: number; /** building number, or -1 */ b: number; /** compass direction of a street */ head: number; /** size of a place in metres */ r: number; stop?: string; /** a view chosen by hand, and the day it is best seen */ v?: number[]; t?: string }
const WORD: Record<string, string> = { street: 'st', str: 'st', avenue: 'ave', av: 'ave', road: 'rd', place: 'pl', terrace: 'ter', terr: 'ter', square: 'sq', court: 'ct', drive: 'dr', lane: 'ln', circle: 'cir', parkway: 'pkwy', highway: 'hwy', south: 's', north: 'n', east: 'e', west: 'w', center: 'centre', theatre: 'theater', saint: 'st', mount: 'mt', jp: 'jamaica plain', boulevard: 'blvd', path: 'path', way: 'way', '&': 'and' };
/** Letters and numbers only, with street words in their short form, so "Centre Street" and "center st" meet. */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’'.]/g, '').replace(/[^a-z0-9&\/-]+/g, ' ').trim().split(' ').map(w => WORD[w] ?? w).join(' ');
/** Whether two words differ by one slip of the finger. */
function near(a: string, b: string) { if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const r = (s: string, n: number) => s.slice(i + n); return r(a, 1) === r(b, 1) || r(a, 1) === r(b, 0) || r(a, 0) === r(b, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && r(a, 2) === r(b, 2)); }
export class Finder {
  private wait: Promise<void> | null = null; private streets: { n: string; p: string; x: number; y: number; head: number; len: number; hood: string; from: number; to: number }[] = []; private places: (Hit & { p: string })[] = []; private num: string[] = []; private x!: Float32Array; private y!: Float32Array; private b!: Uint16Array; ready = false;
  constructor(private base: string) {}
  load() { return this.wait ??= this.read().catch(e => { this.wait = null; throw e; }); }
  private async read() {
    const d = await readPack(this.base + 'find.bin.gz'), m = d.meta, s = sum(d.s as Uint16Array); this.x = Float32Array.from(sum(d.x as Uint16Array), v => v / 10 + m.x0); this.y = Float32Array.from(sum(d.y as Uint16Array), v => v / 10 + m.y0); this.b = sum(d.b as Uint16Array); this.num = new TextDecoder().decode(d.text).split('\n');
    this.streets = m.streets.map((q: any[]) => ({ n: q[0], p: plain(q[0]), x: q[1], y: q[2], head: q[3], len: q[4], hood: q[5], from: 0, to: 0 })); for (let i = 0; i < s.length; i++) { const q = this.streets[s[i]]; if (!q.to) q.from = i; q.to = i + 1; }
    this.places = m.places.map((q: any[]) => ({ kind: 'place', name: q[0], note: m.kinds[q[1]], x: q[2], y: q[3], r: q[4], b: q[5], stop: q[6], head: 0, p: plain(q[0]) }));
    for (const g of chosen) for (const p of g.list) this.places.push({ kind: 'place', name: p.name, note: p.note, x: p.v[0], y: p.v[1], r: 0, b: -1, head: 0, v: p.v, t: (p as any).t, p: plain(p.name) }); this.ready = true;
  }
  /** Best matches first. */
  find(text: string, eye = { x: 0, y: 0 }, max = 8): Hit[] {
    const q = plain(text); if (!q || !this.ready) return []; const out: [number, Hit][] = [], N = /^(\d+[a-z]?(?:-\d+[a-z]?)?)(?: (.*))?$/.exec(q), words = q.split(' ');
    const rate = (p: string, slip: boolean) => { if (p === q) return 0; if (p.startsWith(q)) return 1; const w = p.split(' '); let k = 0; for (const a of words) { const i = w.findIndex(b => b.startsWith(a)); if (i < 0) { if (slip && w.some(b => near(a, b) || near(a, b.slice(0, a.length)))) k += 3; else return 99; } else if (i) k += .2; } return 2 + k; };
    for (const slip of [false, true]) { if (slip && out.length) break;
      if (N?.[2]) { const want = N[1], n = parseInt(want), rest = N[2], fit = this.streets.filter(s => s.to && (s.p.startsWith(rest) || s.p.includes(' ' + rest) || slip && rest.split(' ').every((a, i) => { const b = s.p.split(' ')[i] ?? ''; return b.startsWith(a) || near(a, b) || near(a, b.slice(0, a.length)); })));
        for (const s of fit) { let best = -1, bs = 1e9; for (let i = s.from; i < s.to; i++) { const a = this.num[i].toLowerCase(), [lo, hi] = a.split('-').map(v => parseInt(v)), k = a === want ? 0 : hi && n >= lo && n <= hi && (n - lo) % 2 === 0 ? 1 : lo === n ? 2 : 10 + Math.abs(lo - n) + (lo % 2 !== n % 2 ? .5 : 0); if (k < bs) { bs = k; best = i; } }
          if (best >= 0) out.push([(bs < 10 ? 0 : 20 + Math.min(60, bs)) + (s.p.startsWith(rest) ? 0 : .5) + (s.p === rest ? -.4 : 0) - s.len / 1e5, { kind: 'address', name: `${this.num[best]} ${s.n}`, note: bs < 10 ? s.hood || 'Address' : `Nearest number to ${want}${s.hood ? `, ${s.hood}` : ''}`, x: this.x[best], y: this.y[best], b: this.b[best] - 1, head: 0, r: 0 }]); }
        const exact = out.filter(o => o[0] < 10); if (exact.length) { out.length = 0; out.push(...exact); } }
      for (const s of this.streets) { const k = rate(s.p, slip); if (k < 99) out.push([k + .3 - Math.min(.25, s.len / 8000) - (s.p.startsWith(q + ' ') ? .5 : 0), { kind: 'street', name: s.n, note: s.hood ? `Street in ${s.hood}` : 'Street', x: s.x, y: s.y, head: s.head, b: -1, r: s.len }]); }
      for (const p of this.places) { const k = Math.min(rate(p.p, slip), words.length === 1 && plain(p.note) === q ? 3.5 : 99); if (k < 99) out.push([k - (p.v ? .6 : p.stop ? .4 : p.note === 'Park' ? .1 : 0) + Math.min(.4, Math.hypot(p.x - eye.x, p.y - eye.y) / 5000), p]); } }
    const seen = new Set<string>(); return out.sort((a, b) => a[0] - b[0]).map(o => o[1]).filter(h => { const k = plain(h.name).replace(/ st$/, '') + (h.kind === 'place' && !h.v ? Math.round(h.x / 300) + ',' + Math.round(h.y / 300) : h.kind); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
  }
}
