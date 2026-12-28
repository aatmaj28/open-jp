// Measures frame time standing still and walking. One page load covers every camera and quality level, run one after another because they share the graphics chip.
// usage: node tools/perf.mjs [camera ...] [--level=high,medium] [--dpr=1] [--size=1440x900] [--cams=block|extra] [--q=extra&params] [--parts]
import { chromium } from 'playwright'; import { readFileSync } from 'node:fs';
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => [x.slice(2).split('=')[0], x.split('=').slice(1).join('=')])), cams = JSON.parse(readFileSync(new URL(opt.cams ? `./${opt.cams}.json` : '../cameras.json', import.meta.url))), names = a.filter(x => !x.startsWith('--')), [w, h] = (opt.size ?? '1440x900').split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'] }), p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(`${opt.url ?? 'http://localhost:5178/'}?shot=1&perf=1${opt.dpr ? '&dpr=' + opt.dpr : ''}&${opt.q ?? ''}`); await p.waitForFunction(() => window.jp?.done, null, { timeout: 90000 });
console.log(await p.evaluate(() => { const g = window.jp.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }), `${w}x${h}`);
for (const l of (opt.level ?? 'high,medium').split(',')) for (const n of names.length ? names : Object.keys(cams)) console.log(l.padEnd(7), n.padEnd(13), JSON.stringify(await p.evaluate(async c => {
  const j = window.jp; j.quality(c.level); j.view(...c.v); j.setTime(new Date(c.t), c.cloud ?? .25, c.haze ?? .3, c.wet ?? 0, c.snow ?? 0); j.cam.fov = c.fov ?? 45; j.cam.updateProjectionMatrix(); await j.settle(); j.view(...c.v); await j.settle();
  const gl = j.r.getContext(), px = new Uint8Array(4), one = () => { const t = performance.now(); j.frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }, mid = (l, f = .5) => l.sort((x, y) => x - y)[Math.floor(l.length * f)];
  // Long enough for the graphics chip to reach its working speed before anything is counted.
  const t0 = performance.now(); while (performance.now() - t0 < 900) one(); const st = []; for (let i = 0; i < 40; i++) st.push(one());
  // Walking: the camera moves and turns a little every frame, so shadows and tree sorting are paid for as well.
  const mv = []; for (let i = 0; i < 80; i++) { j.cam.rotateY(.004 * Math.sin(i * .4)); j.cam.position.x += .03; mv.push(one()); } const avg = mv.reduce((x, y) => x + y) / mv.length; const cpu = []; for (let i = 0; i < 12; i++) { const t = performance.now(); j.frame(0); cpu.push(performance.now() - t); one(); }
  return { still: +mid(st).toFixed(1), walking: +avg.toFixed(1), worst10: +mid(mv, .9).toFixed(1), script: +mid(cpu).toFixed(1), Mtri: +(j.r.info.render.triangles / 1e6).toFixed(1), calls: j.r.info.render.calls, tiles: j.stream.tiles.size, trees: [...j.trees.sets.values()].reduce((x, s) => x + s.n, 0), px: j.post.hdr.width + 'x' + j.post.hdr.height };
}, { ...cams[n], level: l })));
await b.close();
