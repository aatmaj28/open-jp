// Opens the built site and reports what is really on the map. usage: node tools/count.mjs url
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }), err = [];
p.on('pageerror', e => err.push(e.message)); p.on('response', r => { if (r.status() >= 400) err.push(`${r.status()} ${r.url()}`); });
await p.goto(process.argv[2] + '?shot=1&dpr=1'); await p.waitForFunction(() => window.jp?.done, null, { timeout: 60000 });
console.log(JSON.stringify({ trees: await p.evaluate(() => window.jp.far.counts.trees), buildings: await p.evaluate(() => window.jp.far.counts.buildings), lost: await p.evaluate(() => window.jp.stream.failed.size), errors: err })); await b.close();
