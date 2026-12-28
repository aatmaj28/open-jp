// The address of the page holds the exact view: where the camera is, the time, and what is switched on.
import type { Shade } from './world/paint';

export interface View { at: [number, number, number, number, number]; t: string | null; live: boolean; walk: boolean; map: Shade; only: number; show: string[]; hide: string[] }
const two = (n: number) => String(n).padStart(2, '0'), stamp = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
const MAPS = ['year', 'use', 'zone', 'trees'], MINE = ['at', 't', 'live', 'walk', 'map', 'only', 'show', 'hide', 'v'];
/** at: metres east, north and up, then compass direction and tilt in degrees. */
export function write(v: { at: number[]; when: Date; live: boolean; walk: boolean; map: Shade; only: number; show: string[]; hide: string[] }) {
  const q = new URLSearchParams(location.search); for (const k of MINE) q.delete(k); const p = [`at=${v.at.map((n, i) => n.toFixed(i < 3 ? 2 : 3).replace(/\.?0+$/, '')).join(',')}`]; if (v.live) p.push('live=1'); else p.push(`t=${stamp(v.when)}`); if (v.walk) p.push('walk=1'); if (v.map !== 'none') p.push(`map=${v.map}`); if (v.only >= 0) p.push(`only=${v.only}`); if (v.show.length) p.push(`show=${v.show.join(',')}`); if (v.hide.length) p.push(`hide=${v.hide.join(',')}`);
  const keep = q.toString(); return `${location.origin}${location.pathname}?${p.join('&')}${keep ? '&' + keep : ''}`;
}
/** Reads a link. Anything that makes no sense is left out, so a broken link still opens the map. */
export function read(s: string): View | null {
  const q = new URLSearchParams(s), at = (q.get('at') ?? '').split(',').map(Number); if (at.length !== 5 || !at.every(Number.isFinite) || Math.abs(at[0]) > 9000 || Math.abs(at[1]) > 9000 || at[2] < -30 || at[2] > 6000) return null; at[4] = Math.max(-89.9, Math.min(89.9, at[4]));
  const t = q.get('t'), list = (k: string) => (q.get(k) ?? '').split(',').filter(x => /^[a-z]+$/.test(x)), m = q.get('map') ?? '', o = Number(q.get('only') ?? -1); return { at: at as View['at'], t: t && !Number.isNaN(+new Date(t)) ? t : null, live: q.get('live') === '1', walk: q.has('walk'), map: MAPS.includes(m) ? m as Shade : 'none', only: Number.isInteger(o) && o >= 0 && o < 12 ? o : -1, show: list('show'), hide: list('hide') };
}
