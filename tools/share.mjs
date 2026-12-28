// How many people can use the live view behind one internet address? Runs the page's own pacing code for many people against a clock that counts like the MBTA: 20 questions in each whole minute.
// usage: node tools/share.mjs   writes data/share.json
import fs from 'node:fs'; import { Busy, Pace } from '../src/live/pace.ts';
void Busy; const LIMIT = 20, SKEW = 1000 * (process.env.SKEW ?? 3), MIN = 40;
function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** n people arrive within the first two minutes and stay 40. Each also opens a stop now and then. The first ten minutes, while they find their share, are counted apart. */
function run(n, seed) {
  const r = rng(seed); let now = 0, used = 0, minute = -1; const P = Array.from({ length: n }, () => { const skew = (r() - .5) * 2 * SKEW; return { p: new Pace(() => now + skew + 6e6, r), move: r() * 120000, alert: 0, stop: 0, got: [], no: 0, all: 0, first: null, come: 0 }; }); for (const c of P) { c.come = c.move; c.alert = c.move + 200; c.stop = c.move + r() * 120000; }
  const ask = (c, keep) => { const w = c.p.wait(keep); if (w > 0) return w; c.p.ask(); c.all++; const m = Math.floor(now / 60000); if (m !== minute) { minute = m; used = 0; } if (used >= LIMIT) { c.no++; c.p.no(); return c.p.wait(); } used++; c.p.yes(); return 0; };
  for (now = 0; now < MIN * 60000; now += 100) for (const c of P) {
    if (now >= c.move) { const w = ask(c, 0); if (!w) { c.got.push(now); c.first ??= now - c.come; } c.move = now + (w || c.p.every); }
    if (now >= c.alert) { const w = ask(c, 2); c.alert = now + (w ? w + 2000 : c.p.alerts); }
    if (now >= c.stop) { const w = ask(c, 7); c.stop = now + (w ? w + 3000 : 60000 + r() * 180000); }
  }
  const gaps = P.flatMap(c => { const g = c.got.filter(t => t > 6e5); return g.slice(1).map((t, i) => (t - g[i]) / 1000); }), each = P.map(c => { const g = c.got.filter(t => t > 6e5); return (MIN - 10) * 60 / Math.max(1, g.length); });
  return { gaps, each, first: P.map(c => (c.first ?? MIN * 60000) / 1000), no: P.reduce((a, c) => a + c.no, 0) / P.reduce((a, c) => a + c.all, 0) };
}
const at = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }, rows = [];
for (const n of [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30, 40]) { const R = Array.from({ length: 12 }, (_, i) => run(n, 1000 * n + i)), gaps = R.flatMap(x => x.gaps), each = R.flatMap(x => x.each), first = R.flatMap(x => x.first); rows.push({ people: n, typical: +at(gaps, .5).toFixed(0), slow: +at(gaps, .95).toFixed(0), unlucky: +Math.max(...each).toFixed(0), faded: +(gaps.filter(g => g > 80).reduce((a, g) => a + g - 80, 0) / gaps.reduce((a, g) => a + g, 0) * 100).toFixed(1), first: +at(first, .95).toFixed(0), refused: +(R.reduce((a, x) => a + x.no, 0) / R.length * 100).toFixed(0) }); }
console.log('people | usual gap s | 1 in 20 gaps s | slowest person, mean gap s | time faded % | first answer, 1 in 20 waits s | refused %'); for (const r of rows) console.log(Object.values(r).map(x => String(x).padStart(6)).join(' |'));
if (!process.env.DRY) fs.writeFileSync('data/share.json', JSON.stringify({ limit: LIMIT, rows }, null, 1));
