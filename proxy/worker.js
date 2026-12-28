// A small go-between for the MBTA feed, for a host that runs fetch handlers (such as Cloudflare Workers).
// Only needed when the site is busy enough to want an MBTA key: the key stays here and never reaches a browser.
//
// Settings on the host:
//   MBTA_API_KEY  the key, stored as a secret
//   ALLOW         the address of the site, such as https://example.org (leave it out to allow any site)
//
// Build the site with  VITE_MBTA_PROXY=https://your-proxy.example/ npm run build
const OPEN = new Set(['vehicles', 'alerts', 'predictions', 'schedules']);
export default {
  async fetch(request, env) {
    const cors = { 'access-control-allow-origin': env.ALLOW || '*', vary: 'origin' }, no = (status, why) => new Response(why, { status, headers: cors });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'accept', 'access-control-max-age': '86400' } });
    if (request.method !== 'GET') return no(405, 'Only reading is allowed.');
    if (env.ALLOW && request.headers.get('origin') !== env.ALLOW) return no(403, 'This proxy serves another site.');
    const url = new URL(request.url), what = url.pathname.replace(/^\/+|\/+$/g, ''); if (!OPEN.has(what)) return no(404, 'Not a live feed of this site.');
    // Only the filters the page uses are passed on. A key sent by a browser is dropped.
    const q = new URLSearchParams(); for (const [k, v] of url.searchParams) if (/^(filter|fields|page)\[[a-z_]+\]$|^(include|sort)$/.test(k)) q.append(k, v.slice(0, 2000));
    const r = await fetch(`https://api-v3.mbta.com/${what}?${q}`, { headers: { accept: 'application/vnd.api+json', ...(env.MBTA_API_KEY ? { 'x-api-key': env.MBTA_API_KEY } : {}) }, cf: { cacheEverything: true, cacheTtl: what === 'vehicles' ? 5 : 20 } });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/vnd.api+json', 'cache-control': 'public, max-age=5' } });
  },
};
