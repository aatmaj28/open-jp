// A small go-between for the MBTA feed, for a host that runs fetch handlers (such as Cloudflare Workers). See proxy/README.md.
// The site works without it. The page asks the MBTA itself and turns to this proxy only when the people on one network have used up their 20 questions a minute.
//
// Settings on the host:
//   MBTA_API_KEY  the key, stored as a secret. It stays here and never reaches a browser.
//   ALLOW         the address of the site, such as https://example.org. Leave it out to allow any site. More than one: separate them with commas.

/** Seconds an answer is kept and given to everyone who asks the same. */
const KEEP = { vehicles: 5, alerts: 60, predictions: 15, schedules: 600 };
/** An old answer is better than none while the MBTA is in trouble, up to this many seconds. */
const STALE = 60;
/** Questions a minute to the MBTA from one running copy of this proxy. A key allows 1,000 for all copies together. */
const MOST = 300;
const store = new Map(), going = new Map(); let minute = 0, count = 0;

async function ask(what, q, env) {
  const m = Math.floor(Date.now() / 60000); if (m !== minute) { minute = m; count = 0; } if (++count > MOST) return { status: 429, body: '' };
  const r = await fetch(`https://api-v3.mbta.com/${what}?${q}`, { signal: AbortSignal.timeout(10000), headers: { accept: 'application/vnd.api+json', ...(env.MBTA_API_KEY ? { 'x-api-key': env.MBTA_API_KEY } : {}) } });
  return { status: r.status, body: r.ok ? await r.text() : '' };
}

export default {
  async fetch(request, env, ctx) {
    const from = request.headers.get('origin'), sites = (env.ALLOW || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean), cors = { 'access-control-allow-origin': sites.length ? sites.includes(from) ? from : sites[0] : '*', vary: 'origin' };
    const no = (status, why) => new Response(why, { status, headers: { ...cors, 'cache-control': 'no-store' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'accept', 'access-control-max-age': '86400' } });
    if (request.method !== 'GET') return no(405, 'Only reading is allowed.');
    if (sites.length && !sites.includes(from)) return no(403, 'This proxy serves another site.');
    const url = new URL(request.url), what = url.pathname.replace(/^\/+|\/+$/g, ''); if (!Object.hasOwn(KEEP, what)) return no(404, 'Not a live feed of this site.');
    // Only the filters the page uses are passed on, always in the same order, so that equal questions share an answer. A key sent by a browser is dropped.
    const q = new URLSearchParams(); for (const [k, v] of [...url.searchParams].sort((a, b) => a[0] < b[0] ? -1 : 1)) if (/^(filter|fields|page)\[[a-z_]+\]$|^(include|sort)$/.test(k)) q.append(k, v.slice(0, 2000)); if (![...q.keys()].some(k => k.startsWith('filter['))) return no(400, 'Ask for a route, a stop or a trip.');
    const key = `${what}?${q}`, now = Date.now(), old = store.get(key), fresh = (h, extra) => new Response(h.body, { headers: { ...cors, 'content-type': 'application/vnd.api+json', 'cache-control': `public, max-age=${KEEP[what]}`, age: String(Math.round((Date.now() - h.at) / 1000)), ...extra } });
    if (old && now - old.at < KEEP[what] * 1000) return fresh(old);
    let wait = going.get(key); if (!wait) { wait = ask(what, q, env).catch(() => ({ status: 502, body: '' })).finally(() => going.delete(key)); going.set(key, wait); ctx?.waitUntil?.(wait); }   // many people, one question, and it goes on when the first of them leaves
    const r = await Promise.race([wait, new Promise(k => setTimeout(k, 12000, { status: 504, body: '' }))]); if (r.status === 200) { const h = { at: Date.now(), body: r.body }; store.delete(key); store.set(key, h); while (store.size > 200) store.delete(store.keys().next().value); return fresh(h); }
    return old && now - old.at < STALE * 1000 ? fresh(old, { warning: '110 - "Response is Stale"' }) : no(r.status === 429 ? 429 : 502, 'The MBTA is not answering.');
  },
};
/** For tests. */
export const forget = () => { store.clear(); going.clear(); minute = count = 0; };
