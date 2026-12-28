// Runs the proxy on this computer, to try it before it is put anywhere. usage: node proxy/local.mjs [port]
// Reads MBTA_API_KEY from .env when it is there, and works without a key too, with the MBTA's lower limit.
import fs from 'node:fs'; import http from 'node:http'; import worker from './worker.js';
export function serve(port = 8787, env = {}) {
  const s = http.createServer(async (q, a) => { try { const r = await worker.fetch(new Request(`http://localhost:${port}${q.url}`, { method: q.method, headers: q.headers }), env); a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer())); } catch { a.writeHead(500).end(); } });
  return new Promise((ok, no) => { s.on('error', no); s.listen(port, '127.0.0.1', () => ok(s)); });
}
if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  const f = new URL('../.env', import.meta.url), key = process.env.MBTA_API_KEY ?? (fs.existsSync(f) ? /^MBTA_API_KEY=(.+)$/m.exec(fs.readFileSync(f, 'utf8'))?.[1].trim() : undefined), port = Number(process.argv[2] ?? 8787);
  await serve(port, { MBTA_API_KEY: key }); console.log(`Proxy on http://localhost:${port}/ ${key ? 'with' : 'without'} a key`);
}
