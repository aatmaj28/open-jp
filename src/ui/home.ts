// The card for a building: what the City's records say, what was measured from the air, and what is only drawn.
import type { Home } from '../world/homes';
import type { Class } from '../world/paint';
import { facts, feet, h, link } from './dom';
import type { Card } from './ui';

const RECORD = 'https://data.boston.gov/dataset/property-assessment', money = (n: number) => '$' + n.toLocaleString('en-US'), num = (n: number) => n.toLocaleString('en-US');
/** half storeys as people say them: 2½. */
const floors = (n: number) => `${Math.floor(n) || ''}${n % 1 ? '½' : ''}`;
const plural = (n: number, w: string) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
export function homeCard(b: Home, look: Class | null, more: () => void, open: [string, string][] = []): Card {
  const title = b.name || b.addr || (b.main ? 'Building' : 'Side building'), known = b.year > 0 || !!b.use, shops = open.length ? h('section', {}, h('h3', {}, 'Open hours'), facts(open), h('p', { class: 'small' }, 'Hours from OpenStreetMap, at the time shown. They can be out of date.')) : null, whole = b.share > 1 ? `, for ${b.share} buildings on this lot` : '';
  if (!known) return { title, body: [b.name && b.addr ? h('p', { class: 'sub' }, b.addr) : null, facts([['Height', `${feet(b.height)}, measured from the air by laser in 2021`]]),
    h('p', {}, b.city ? 'The City’s property list has no entry that matches this building.' : 'This building is outside Boston’s property list, so its age and use are not shown.'), shops, h('p', { class: 'small' }, `Outline: ${b.city ? 'City of Boston building models' : 'MassGIS and OpenStreetMap'}. Drawn: windows, doors and colors.`)] };
  return { title, body: [
    h('p', { class: 'sub' }, b.name && b.addr ? b.addr : null, b.name && b.addr && b.use ? h('br') : null, b.use || null, !b.main ? '. A side building on the same lot' : null),
    facts([
      ['Built', b.year ? `${b.year}${b.remodel > b.year ? `, remodeled ${b.remodel}` : ''}` : 'Not recorded'],
      ['Stories', b.storeys && (b.storeysRecorded || b.group !== 8 && b.height < 70) ? `${floors(b.storeys)}${b.storeysRecorded ? '' : ', estimated from its height'}` : null],
      ['Height', `${feet(b.height)}, measured`],
      ['Homes', b.units > 1 ? num(b.units) + whole : null],
      ['Lot', b.lot ? `${num(b.lot)} sq ft (${num(Math.round(b.lot * .092903))} m²)` : null],
      ['Assessed', b.value ? `${money(b.value)}${whole}` : null],
      ['Walls', b.wall || null], ['Roof', b.roof || null], ['Zoning', b.zone || null],
      ['On the map', look && h('span', {}, h('i', { class: 'chip', style: `background:${look.color}` }), look.name)]]),
    shops,
    b.year && b.year < 1930 && b.year % 10 === 0 ? h('p', { class: 'small' }, 'Older years that end in 0 are often the City’s estimate.') : null,
    h('p', { class: 'small' }, 'Recorded: ', link(RECORD, 'City of Boston property assessment'), ', fiscal year 2026, which values property as of January 1, 2025. Measured: height, by laser in 2021. Drawn: windows, doors, porch details and most colors.'),
    h('div', {}, h('button', { type: 'button', class: 'do', 'data-k': 'front', onclick: more }, 'See it from the street'))] };
}
