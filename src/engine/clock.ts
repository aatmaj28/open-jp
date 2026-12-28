// Clock time in Boston, wherever the visitor is. A "wall" date shows Boston's date and time through its ordinary local getters.
const ZONE = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
const parts = (t: number) => { const o: Record<string, number> = {}; for (const p of ZONE.formatToParts(t)) o[p.type] = Number(p.value); return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second); };
/** What a clock on Centre Street shows at this moment. */
export function wall(t = Date.now()) { const d = new Date(parts(t)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()); }
/** The true moment at which a clock on Centre Street shows this. */
export function instant(w: Date) { const u = Date.UTC(w.getFullYear(), w.getMonth(), w.getDate(), w.getHours(), w.getMinutes(), w.getSeconds()); let t = u - (parts(u) - u); t = u - (parts(t) - t); return new Date(t); }
