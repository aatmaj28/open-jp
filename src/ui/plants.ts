// The card for a tree or plant. It says what is recorded, what is measured and what is only drawn.
import { KINDS } from '../world/treegen';
import { dayName, facts, feet, h, link } from './dom';

export const ARB = { name: 'Arnold Arboretum of Harvard University', link: 'https://arboretum.harvard.edu' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Scientific names in italics, with cultivar names, hybrid signs and ranks upright, as botanists write them. */
export function latin(s: string) { const e = h('span', { lang: 'la' }); for (const p of s.split(/('[^']*'|\b(?:var|subsp|ssp|f|cv|sp|spp)\.|×)/)) if (p) e.append(/^'|\.$|^×$/.test(p) ? p : h('i', {}, p)); return e; }

/** r: the tree's row from the tile. sp: common name, scientific name and family, where known. */
export function plantCard(r: any[], sp: [string, string, string] | null, on: boolean) {
  const arb = r[7] === 1 && on, [common, sci, fam] = sp && (r[7] !== 1 || on) ? sp : ['', '', ''], K = KINDS[r[7] === 1 && !on ? r[12] ?? r[5] : r[5]], b = K.bl, title = common || sci || (K.ever ? 'Evergreen tree' : 'Tree');
  const how = ['estimated from its trunk, age or kind', 'measured from the air by laser in 2021', "from the plant's own record"][r[8]] ?? 'estimated', year = arb && r[11] ? String(r[11]) : '';
  const src = arb ? h('span', {}, link(ARB.link, ARB.name)) : r[7] === 0 ? 'City of Boston street and park tree list' : r[7] === 2 ? link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors') : 'Found in the 2021 laser survey (USGS). Its species is not recorded, so its shape is a guess.';
  return { tint: 'var(--leaf)', title: cap(title), body: [
    sci && common ? h('p', { class: 'sub' }, latin(sci)) : !common && sci ? h('p', { class: 'sub' }, 'Scientific name only') : null,
    facts([['Family', fam && cap(fam)], ['Height', `${feet(r[3])}, ${how}`], ['Spread', feet(r[4] * 2)], ['Trunk', r[6] ? `${Math.round(r[6] / 2.54)} in (${r[6]} cm) across` : null], ['Planted', year], ['In flower', b && (arb || sci) ? `About ${dayName(b[0])} to ${dayName(b[3])}, typical for its kind here` : null], ['Accession', arb ? String(r[10]) : null], ['Record', src]]),
    h('p', { class: 'small' }, r[7] === 3 || (r[7] === 1 && !on) ? 'Measured: where it stands and how large it is. Drawn: branches, leaves and color.' : `Recorded: ${sci || common ? 'name and ' : ''}position. Drawn: branches, leaves, flowers and the timing of the seasons.`)] };
}
