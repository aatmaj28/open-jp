// Opening hours as OpenStreetMap has them (pipeline/hours.py). A shop without recorded hours follows an estimate made from its kind.
import HOURS from './hours.json';

type Row = [string, number, number, number[][][]];
const ROWS = HOURS as unknown as Row[], DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Which recorded place this is, counted from 1, or 0. Names repeat, so the nearest one of that name is taken. */
export function hoursOf(name: string | undefined, x: number, y: number) { if (!name) return 0; const n = plain(name).slice(0, 10); let best = 0, d = 70; ROWS.forEach((r, i) => { const m = plain(r[0]); if (!n || !(m.startsWith(n) || n.length > 5 && plain(name).startsWith(m) && m.length > 5)) return; const e = Math.hypot(r[1] - x, r[2] - y); if (e < d) { d = e; best = i + 1; } }); return best; }
/** Whether a place is open. day: 0 is Monday. Late hours belong to the evening before. */
export function isOpen(id: number, day: number, h: number) { const w = ROWS[id - 1]?.[3]; return !!w && (w[day].some(([a, b]) => h >= a && h < b) || w[(day + 6) % 7].some(([a, b]) => h + 24 >= a && h + 24 < b)); }
const clock = (h: number) => { const m = Math.round(h % 1 * 60), k = Math.floor(h) % 24; return h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : `${(k + 11) % 12 + 1}${m ? ':' + String(m).padStart(2, '0') : ''} ${k < 12 ? 'am' : 'pm'}`; };
/** One line for a card, such as "Open until 9 pm on Monday". */
export function tell(id: number, day: number, h: number) { const w = ROWS[id - 1]?.[3]; if (!w) return ''; for (const [d, k] of [[day, 0], [(day + 6) % 7, 24]]) for (const [a, b] of w[d]) if (h + k >= a && h + k < b) return b - a >= 24 ? 'Open all day' : `Open until ${clock(b)}`; for (let i = 0; i < 8; i++) { const d = (day + i) % 7, s = w[d].find(([a]) => i || a > h); if (s) return `Closed, opens ${clock(s[0])}${i ? ' on ' + DAYS[d] : ''}`; } return 'Closed'; }
export const COUNT = ROWS.length;
/** The recorded places inside a building, given a test for its outline. */
export const placesIn = (inside: (x: number, y: number) => boolean) => ROWS.flatMap((r, i) => inside(r[1], r[2]) ? [{ id: i + 1, name: r[0] }] : []);
