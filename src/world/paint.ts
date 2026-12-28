// Colored maps: every building, or every tree with a recorded name, painted by what the records say, on a world turned to paper.
import * as THREE from 'three';
import { U } from '../engine/shared';
import type { Far } from './far';
import type { Homes } from './homes';
import kin from './species.json';
import type { Trees } from './trees';

export type Shade = 'none' | 'year' | 'use' | 'zone' | 'trees';
export interface Class { name: string; color: string; n: number }
// Checked with a color-blindness test: every pair of colors in one map stays apart, and the years run from dark to light without a turn.
const YEARS: [number, string, string][] = [[1875, 'Before 1875', '#12303a'], [1890, '1875 to 1889', '#1f4e5a'], [1900, '1890 to 1899', '#3f6685'], [1910, '1900 to 1909', '#6b72a8'], [1930, '1910 to 1929', '#a07fc2'], [1960, '1930 to 1959', '#cf86ae'], [2000, '1960 to 1999', '#ee9f86'], [9999, '2000 and later', '#f4c65a']];
const USE = ['', '#f9d89d', '#ef993d', '#bf5c00', '#7b3500', '#c9a0eb', '#aa1186', '#2e285e', '#239a96'];
const ZONE: [string, string, number[]][] = [['One-family homes', '#fbd47c', [1]], ['Two-family homes', '#ec931c', [2]], ['Three-family homes', '#b66039', [3]], ['Row houses and apartments', '#7a341a', [4, 5]], ['Shops and mixed use', '#d873c1', [6, 7]], ['Industry', '#13416d', [8]], ['Institutions and community', '#187983', [9]], ['Open space', '#7ac086', [10]]];
const TREES = ['', '#7f3500', '#d9533b', '#f8ce49', '#82be5d', '#1282c6', '#fd9fd5', '#11564c', '#9e95ac'];
export const SHADES: [Shade, string][] = [['none', 'As it looks'], ['year', 'Year built'], ['use', 'Land use'], ['zone', 'Zoning'], ['trees', 'Tree species']];

export class Paint {
  now: Shade = 'none'; only = -1; classes: Class[] = []; missing = 0; private of: Int8Array | null = null; private px = new Uint8Array(128 * 128 * 4); private tex = new THREE.DataTexture(this.px, 128, 128); changed: (() => void)[] = [];
  constructor(private homes: Homes, private far: Far, private trees: Trees) { this.tex.needsUpdate = true; U.uInk.value = this.tex; }
  /** Paint the world by one record, or give it back its own colors. */
  async set(s: Shade) {
    this.now = s; this.only = -1; if (s !== 'none' && s !== 'trees') { await this.homes.load(); if (this.now !== s) return; }
    const C = s === 'none' || s === 'trees' ? null : this.homes.columns; let names: [string, string][] = [], of: Int8Array | null = null;
    if (C) { const n = this.homes.n; of = new Int8Array(n).fill(-1);
      if (s === 'year') { names = YEARS.map(y => [y[1], y[2]]); for (let i = 0; i < n; i++) if (C.year[i] > 1600) of[i] = YEARS.findIndex(y => C.year[i] < y[0]); }
      else if (s === 'use') { names = C.groups.slice(1).map((g, i) => [g, USE[i + 1]]); for (let i = 0; i < n; i++) of[i] = C.use[i] - 1; }
      else { names = ZONE.map(z => [z[0], z[1]]); for (let i = 0; i < n; i++) of[i] = ZONE.findIndex(z => z[2].includes(C.zone[i])); }
      const main = C.flags; this.classes = names.map(([name, color], k) => ({ name, color, n: of!.reduce((a, v, i) => a + (v === k && main[i] & 8 ? 1 : 0), 0) })); this.missing = of.reduce((a, v, i) => a + (v < 0 && main[i] & 8 ? 1 : 0), 0); }
    else if (s === 'trees') { const c = this.far.kinds; this.classes = kin.groups.slice(1).map((name, k) => ({ name, color: TREES[k + 1], n: c[k + 1] })); this.missing = c[0]; } else this.classes = [];
    this.of = of; U.uPaper.value = s === 'none' ? 0 : 1; const seen = s === 'none' || s === 'trees'; this.far.trees.show(seen); this.trees.group.visible = s === 'none'; this.far.flat = s !== 'none'; this.far.shadow.dirty = true; this.draw(); for (const f of this.changed) f();
  }
  /** Show one class alone, or all of them again. */
  pick(k: number) { this.only = this.only === k ? -1 : k; this.draw(); for (const f of this.changed) f(); }
  /** What a building is painted as. */
  class(i: number) { const k = this.of?.[i] ?? -1; return k < 0 ? null : this.classes[k]; }
  private draw() {
    const rgb = this.classes.map(c => [1, 3, 5].map(i => parseInt(c.color.slice(i, i + 2), 16))); this.px.fill(0);
    if (this.of) for (let i = 0; i < this.of.length; i++) { const k = this.of[i]; if (k < 0 || (this.only >= 0 && k !== this.only)) continue; this.px.set([...rgb[k], 255], i * 4); } this.tex.needsUpdate = true;
    const K = this.far.trees.kin.value; for (let k = 1; k < 9; k++) { const c = this.now === 'trees' && (this.only < 0 || this.only === k - 1) ? rgb[k - 1] : null; if (c) K[k].set(c[0] / 255, c[1] / 255, c[2] / 255); else K[k].set(.80, .79, .77); }
  }
}
