// Splits the cost of the light version of the map into its parts. usage: JP_URL=... node tools/farcost.mjs [camera ...]
import { chromium } from 'playwright'; import { readFileSync } from 'node:fs';
const names = process.argv.slice(2), cams = JSON.parse(readFileSync(new URL('../cameras.json', import.meta.url)));
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto((process.env.JP_URL ?? 'http://localhost:5178/') + '?shot=1&perf=1&dpr=1'); await p.waitForFunction(() => window.jp?.done, null, { timeout: 90000 });
for (const n of names.length ? names : ['aerial', 'decker']) console.log(n, JSON.stringify(await p.evaluate(async c => {
  const j = window.jp, gl = j.r.getContext(), px = new Uint8Array(4), one = () => { const t = performance.now(); j.frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }, med = () => { const t0 = performance.now(); while (performance.now() - t0 < 250) one(); const t = []; for (let i = 0; i < 20; i++) t.push(one()); t.sort((x, y) => x - y); return +t[8].toFixed(1); };
  j.quality('medium'); j.setTime(new Date(c.t)); j.cam.fov = c.fov ?? 45; j.view(...c.v); await j.settle(); j.view(...c.v); await j.settle(); const M = {}; j.scene.traverse(q => { if (q.isMesh) (M[q.material.userData?.surface?.key ?? 'other'] ??= []).push(q); });
  const o = { all: med() }; for (const k of ['far house', 'far land', 'outer land', 'outer house', 'water', 'far tree']) { const L = (M[k] ?? []).filter(q => q.visible), t0 = (med(), j.r.info.render.triangles), m = L.map(q => q.layers.mask); L.forEach(q => q.layers.mask = 0); o['no ' + k] = [med(), +((t0 - j.r.info.render.triangles) / 1e6).toFixed(2) + 'M', L.length]; L.forEach((q, i) => q.layers.mask = m[i]); } o.again = med(); return o;
}, cams[n])));
await b.close();
