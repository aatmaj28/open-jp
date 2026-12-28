/** A very small element builder: h('p', { class: 'sub' }, 'text', node). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && typeof v !== 'string') (e as any)[k] = v; else e.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids) if (c) e.append(c); return e;
}
export const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
/** Facts as a two-column list. Rows without a value are left out. */
export const facts = (rows: [string, Node | string | null | undefined | false][]) => { const d = h('dl'); for (const [k, v] of rows) if (v) d.append(h('dt', {}, k), h('dd', {}, v)); return d; };
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayName = (n: number) => { const d = new Date(Date.UTC(2026, 0, 1 + Math.round(n))); return `${MONTH[d.getUTCMonth()]} ${d.getUTCDate()}`; };
export const feet = (m: number) => { const f = m / .3048; return f < 10 ? `${Math.round(f * 2) / 2} ft (${m.toFixed(1)} m)` : `${Math.round(f)} ft (${m < 10 ? m.toFixed(1) : Math.round(m)} m)`; };
