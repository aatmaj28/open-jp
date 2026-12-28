// Smooth movement from reports that come every ten seconds or so. Each vehicle is drawn a little in the past, between two places it was really reported at.
import type { Report } from './feed';
import { nearest, spot, type Net, type Path, type Spot } from './routes';

/** How far behind the clock vehicles are drawn, in seconds, when reports come every ten seconds. Nine in ten arrive within this. */
export const DELAY = 20;
/** A report older than this many seconds is no longer trusted: the vehicle fades and its card says so. */
export const OLD = 90;
export type Kind = 'bus' | 'long' | 'orange' | 'green7' | 'green8' | 'rail';
interface Fix { t: number; s: number; x: number; y: number }
export interface Live { id: string; r: Report; kind: Kind; len: number; path: Path | null; fixes: Fix[]; s: number; x: number; y: number; dx: number; dy: number; z: number; v: number; push: number; want: number; /** metres driven in the last frame */ went: number; slip: [number, number, number]; fade: number; old: boolean; under: boolean; shown: boolean; gone: boolean; seen: number }

/** What kind of vehicle this is, from the route and the number painted on it. Lengths in metres. */
export function kindOf(type: number, route: string, r: Report): [Kind, number] {
  const n = parseInt(r.label) || 0; if (route === 'Orange') return ['orange', 6 * 20.1]; if (route.startsWith('Green')) { const c = r.cars.length ? r.cars : r.label.split('-'), k = Math.max(1, Math.min(3, c.length)); return [(parseInt(c[0]) || 0) >= 3800 ? 'green8' : 'green7', k * 23]; } if (type === 2) return ['rail', 21.2 + 6 * 26.2]; return n >= 1200 && n <= 1344 ? ['long', 18.5] : ['bus', 12.4];
}

/** Position at time t between the reports, without overshooting. Past the last report the vehicle rolls on for a few seconds and stops. */
export function between(F: Fix[], t: number): { s: number; x: number; y: number; v: number } {
  const n = F.length; if (n === 1 || t <= F[0].t) return { ...F[0], v: 0 }; const slope = (i: number) => (F[i + 1].s - F[i].s) / Math.max(.5, F[i + 1].t - F[i].t);
  if (t >= F[n - 1].t) { const v = Math.min(20, Math.max(0, slope(n - 2))), e = t - F[n - 1].t, go = v * 4 * (1 - Math.exp(-e / 4)); return { s: F[n - 1].s + go, x: F[n - 1].x, y: F[n - 1].y, v: v * Math.exp(-e / 4) }; }
  let i = n - 2; while (i > 0 && F[i].t > t) i--; const a = F[i], b = F[i + 1], h = Math.max(.5, b.t - a.t), u = (t - a.t) / h, d = slope(i), m = (k: number) => { if (k <= 0 || k >= n - 1) return d; const p = slope(k - 1), q = slope(k); return p * q <= 0 ? 0 : 2 * p * q / (p + q); }, m0 = Math.min(3 * d, Math.max(0, m(i))), m1 = Math.min(3 * d, Math.max(0, m(i + 1))), u2 = u * u, u3 = u2 * u; // slopes that never let the curve turn back
  const s = (2 * u3 - 3 * u2 + 1) * a.s + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * b.s + (u3 - u2) * h * m1, v = ((6 * u2 - 6 * u) * (a.s - b.s)) / h + (3 * u2 - 4 * u + 1) * m0 + (3 * u2 - 2 * u) * m1; return { s, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, v: Math.max(0, v) };
}

export class Fleet {
  all = new Map<string, Live>(); /** How far behind the clock vehicles are drawn now, and how far they should be. It grows when reports come less often. */ delay = DELAY; lag = DELAY; private last = 0; private tidy = 0;
  constructor(private net: Net, private ll: (lon: number, lat: number) => [number, number], private ground: (x: number, y: number) => number) {}
  /** Take in one answer from the feed. Vehicles that are no longer listed are let go. */
  take(list: Report[], now = Date.now()) {
    const here = new Set<string>(); for (const r of list) {
      const R = this.net.routes[r.route]; if (!R) continue; const [x, y] = this.ll(r.lon, r.lat); if (x < -2600 || x > 2900 || y < -3700 || y > 3700) continue; here.add(r.id); const [kind, len] = kindOf(R.t, r.route, r), head: [number, number] | null = r.head === null ? null : [Math.sin(r.head * Math.PI / 180), Math.cos(r.head * Math.PI / 180)]; let L = this.all.get(r.id);
      if (L && L.fixes[L.fixes.length - 1].t * 1000 >= r.at && L.r.trip === r.trip) { L.r = r; L.seen = now; continue; }
      const ids = r.shape ? this.net.shapes[r.shape] : undefined, pool = ids?.length ? ids.map(i => this.net.paths[i]) : this.net.of.get(r.route + '|' + r.dir) ?? []; let P: Path | null = null, at = { s: 0, d: 1e9, cost: 1e9 }; for (const q of pool) { const n = nearest(q, x, y, head, L?.path === q ? L.fixes[L.fixes.length - 1].s : undefined); if (n.cost - (L?.path === q ? 8 : 0) < at.cost) { at = n; P = q; } } if (at.d > (R.t === 3 ? 45 : 90)) P = null;
      const rail = R.t !== 3; if (rail && !P) { if (L) L.gone = true; continue; }       // a train off its tracks is outside the map
      const f: Fix = { t: r.at / 1000, s: P ? at.s : 0, x, y };
      if (!L) { L = { id: r.id, r, kind, len, path: P, fixes: [f], s: f.s, x, y, dx: head?.[0] ?? 0, dy: head?.[1] ?? 1, z: 0, v: 0, push: 0, want: 0, went: 0, slip: [0, 0, 0], fade: 0, old: false, under: false, shown: false, gone: false, seen: now }; this.all.set(r.id, L); this.pose(L, now, 0); L.slip = [0, 0, 0]; }
      else if (L.path !== P) { const o = [L.x, L.y, L.z]; L.path = P; L.fixes = [f]; L.push = 0; const n = P && nearest(P, L.x, L.y, [L.dx, L.dy], f.s), on = n && n.d < 30 && Math.abs(n.s - f.s) < 90 ? n.s : f.s; L.s = f.s; this.pose(L, now, 0); L.s = on; if (P) { const q = spot(P, on, this.o); L.x = q.x; L.y = q.y; L.z = q.z; }   // it starts on the new route where it was drawn, and drives or waits from there
        const far = Math.hypot(o[0] - L.x, o[1] - L.y); L.slip = far < 70 ? [o[0] - L.x, o[1] - L.y, o[2] - L.z] : [0, 0, 0]; if (far >= 70) L.fade = 0; }
      else { const p = L.fixes[L.fixes.length - 1]; if (P && f.s < p.s && p.s - f.s < 45) f.s = p.s; if (P && (f.s < p.s || f.s - p.s > 45 * (f.t - p.t) + 60 || f.s - L.s > 900)) { L.fixes = [f]; L.s = f.s; L.fade = 0; } else { if (!P && Math.hypot(f.x - p.x, f.y - p.y) > 2) { f.s = p.s + Math.hypot(f.x - p.x, f.y - p.y); } else if (!P) f.s = p.s; L.fixes.push(f); if (L.fixes.length > 8) L.fixes.shift(); } }
      L.r = r; L.kind = kind; L.len = len; L.seen = now; L.gone = false;
    }
    for (const L of this.all.values()) if (!here.has(L.id)) L.gone = true;
  }
  private o = {} as Spot;
  private pose(L: Live, now: number, dt: number) {
    // A late report can put the vehicle far ahead of where it is drawn. It then hurries there, at most 22 m a second faster than it really goes, and does not jump. One that rolled on
    // further than its next report says stands and waits for its reports to catch up. It never backs up.
    const b = between(L.fixes, now / 1000 - this.delay), step = (e: number) => Math.sign(e) * Math.min(Math.abs(e) * (1 - Math.exp(-dt / .9)), (22 + b.v) * dt); let s = b.s; L.v = b.v; if (dt > 0) { if (b.s >= L.s || !L.path) s = L.s + step(s - L.s); else if (L.s - b.s < 90) { s = L.s; L.v = 0; } else L.fade = 0; } L.went = Math.max(0, s - L.s); L.s = s; const k = dt > 0 ? Math.exp(-dt / 1.6) : 1, was = L.slip; L.slip = [was[0] * k, was[1] * k, was[2] * k];
    if (L.path) { const o = spot(L.path, L.s - L.push, this.o); L.x = o.x + L.slip[0]; L.y = o.y + L.slip[1]; L.z = o.z + L.slip[2]; L.dx = o.dx; L.dy = o.dy; L.under = o.u; L.shown = !o.off; }
    else { const x = L.x - was[0], y = L.y - was[1], e = Math.hypot(b.x - x, b.y - y), q = dt > 0 && e > .01 ? step(e) / e : 1; L.x = x + (b.x - x) * q + L.slip[0]; L.y = y + (b.y - y) * q + L.slip[1]; const g = this.ground(L.x, L.y); const ground = Number.isFinite(g); L.z = ground ? g : L.z; const h = L.r.head; if (h !== null) { const a = h * Math.PI / 180, q = dt > 0 ? 1 - Math.exp(-dt / .8) : 1; L.dx += (Math.sin(a) - L.dx) * q; L.dy += (Math.cos(a) - L.dy) * q; const l = Math.hypot(L.dx, L.dy) || 1; L.dx /= l; L.dy /= l; } L.under = false; L.shown = ground; }
  }
  /** Move everything to the present moment. */
  update(now = Date.now()) {
    const dt = this.last ? Math.min(1, Math.max(0, (now - this.last) / 1000)) : 0; this.last = now; const e = this.lag - this.delay; this.delay += Math.sign(e) * Math.min(Math.abs(e), dt * .35);   // time runs a little slower or faster for them until it fits
    for (const L of this.all.values()) { L.old = now - L.fixes[L.fixes.length - 1].t * 1000 > OLD * 1000 && now - L.r.at > OLD * 1000; const aim = L.gone ? 0 : L.old ? .42 : 1; L.fade += Math.sign(aim - L.fade) * Math.min(Math.abs(aim - L.fade), dt / 1.2); { const e = (L.want - L.push) * (1 - Math.exp(-dt / 1.2)); L.push += L.fade < .15 ? L.want - L.push : Math.min(e, L.went + .4 * dt); } this.pose(L, now, dt); if (L.gone && L.fade <= .001 || now - L.r.at > 6e5) this.all.delete(L.id); }
    if (now - this.tidy > 400) { this.tidy = now; this.apart(); }
  }
  /** Reports are only good to a few metres, so two buses at one stop can land on the same spot. The one behind waits behind: it stands still until there is room, and does not reverse. */
  private apart() {
    const V = [...this.all.values()].filter(v => v.path && !v.gone && v.shown), B = V.filter(v => v.kind === 'bus' || v.kind === 'long'); for (const v of V) v.want = 0;
    for (const a of B) for (const b of B) { if (a === b) continue; const x = b.x - a.x, y = b.y - a.y; if (x * x + y * y > 900 || a.dx * b.dx + a.dy * b.dy < .75) continue; const along = x * a.dx + y * a.dy, side = Math.abs(x * a.dy - y * a.dx); if (side > 2.3) continue; if (along < 0 || along === 0 && a.id > b.id) continue; const need = b.len + 1.4 - along; if (need > 0) a.want = Math.max(a.want, Math.min(30, a.push + need)); }   // a is behind b
    for (const v of B) if (!v.want && v.push > .05) { const free = B.every(b => { if (b === v) return true; const x = b.x - v.x, y = b.y - v.y, along = x * v.dx + y * v.dy; return Math.abs(x * v.dy - y * v.dx) > 2.3 || along < 0 || along > b.len + 1.9; }); if (!free) v.want = v.push; }
  }
}
