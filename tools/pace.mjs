// Runs the automatic quality against made-up devices, frame by frame, and checks where each one settles and how many frames come late on the way. usage: node --experimental-transform-types tools/pace.mjs
import { guess, Pace } from '../src/engine/pace.ts';
const M = 'ANGLE (Apple, ANGLE Metal Renderer: Apple ', L = ['low', 'medium', 'high'], SCALE = [.78, 1, 1.75]; let bad = 0;
const dev = [ // name, chip, phone, pixels per point, milliseconds for Low, Medium and High at one pixel per point, where it should settle, and what is special: held (30 a second whatever it draws), cpu (pixels cost nothing)
  ['M1 laptop', M + 'M1, Unspecified Version)', false, 2, [13, 21, 34], ['low']], ['M2 laptop', M + 'M2, Unspecified Version)', false, 2, [9, 14, 24], ['medium']], ['M5 laptop', M + 'M5, Unspecified Version)', false, 2, [7, 10, 11.5], ['high']], ['M5 in thick woods', M + 'M5, Unspecified Version)', false, 2, [10, 15, 19], ['medium', 'high']],
  ['Safari on M1', 'Apple GPU', false, 2, [13, 21, 34], ['low', 'medium']], ['Safari on M5', 'Apple GPU', false, 2, [7, 10, 11.5], ['high']], ['Firefox on M1', 'Apple M1, or similar', false, 2, [13, 21, 34], ['low', 'medium']], ['Intel laptop', 'ANGLE (Intel, Intel(R) UHD Graphics 620)', false, 1, [38, 70, 120], ['low']], ['Phone', 'Apple GPU', true, 3, [12, 25, 50], ['low', 'medium']],
  ['Slow processor', M + 'M3)', false, 2, [14, 19, 24], ['low'], 'cpu'], ['Held at 30 by a battery saver', M + 'M3 Pro)', false, 2, [33, 33, 33], ['medium'], 'held']];
globalThis.document = { hidden: false };
for (const [n, chip, phone, dpr, ms, want, special] of dev) {
  const g = guess(chip, phone); let l = g.start, k = 1, late = 0, first = 0, owed = 0; const i = () => L.indexOf(l), scale = x => Math.min(dpr, SCALE[L.indexOf(x)]), px = () => scale(l) * k;
  const cost = () => special === 'held' ? 33.3 : special === 'cpu' ? ms[i()] : ms[i()] * (px() > 1 ? .5 + .5 * px() ** 2 : .6 + .4 * px() ** 2), p = new Pace({ get: () => l, set: v => l = v, shrink: v => k = v, scale, most: () => Math.min(dpr, 1.5), ready: () => true }, false, g.top); if (l === 'high') k = Math.min(1, 1.15 / scale(l)); p.start(k, false); const seen = [g.start];
  // A screen of 60 pictures a second: work that takes longer than one of its beats now and then costs a second one.
  let t = 0, last = 0; while (t < 18e4) { owed += cost(); let beats = Math.max(1, Math.ceil(owed / 16.7 - 1)); if (owed < 16.7) owed = 0; else owed = Math.max(0, owed - beats * 16.7); const d = beats * 16.67; t += d; if (d > 22) { late++; if (t < 1e4) first++; else if (t > 6e4) last++; } p.frame(d); if (seen.at(-1) !== l) seen.push(l); }
  const ok = want.includes(l) && (special || cost() < 17.5 || l === 'low' && k <= .61) && (special || n === 'Intel laptop' || last < 60); if (!ok) bad++;
  console.log(ok ? 'pass' : 'FAIL', n.padEnd(30), 'starts', g.start.padEnd(7), 'settles', l.padEnd(7), `${px().toFixed(2)} pixels per point, ${cost().toFixed(1)} ms; late: ${first} in the first 10 s, ${last} in the last two minutes`, seen.length > 9 ? `${seen.length} changes` : seen.join(' > '));
}
process.exit(bad ? 1 : 0);
