// Traffic lights: the post, and the three lamps in their housing. Drawn dark here; road.ts lights the lamp that is on. Which junctions have lights is recorded. How many posts there are and where they stand along the curb is estimated (pipeline/signals.py).
import * as THREE from 'three';
import { surface } from '../engine/shared';

const IRON = [.030, .034, .032], CASE = [.016, .018, .017], DARK = [[.012, .075, .045], [.11, .062, .010], [.10, .012, .010]];
/** Height of the lowest lamp, the step to the next, and how far the glass is from the middle of the post. */
export const LENS = [3.24, .32, .383];

function join(parts: [THREE.BufferGeometry, number[], number][]) {
  const p: number[] = [], n: number[] = [], c: number[] = []; for (const [g0, col, rough] of parts) { const g = g0.index ? g0.toNonIndexed() : g0, a = g.getAttribute('position'), b = g.getAttribute('normal'); for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i), a.getZ(i)); n.push(b.getX(i), b.getY(i), b.getZ(i)); c.push(...col, rough); } g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4)); return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export function shapes() {
  const post = join([[new THREE.LatheGeometry([[.20, -.12], [.20, .10], [.17, .14], [.15, .34], [.10, .44], [.075, .50]].map(([r, y]) => new THREE.Vector2(r, y)), 14), IRON, .5], [new THREE.CylinderGeometry(.058, .072, 3.7, 12, 1, true).translate(0, 2.32, 0), IRON, .45], [new THREE.SphereGeometry(.075, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 4.16, 0), IRON, .45], [new THREE.CylinderGeometry(.075, .075, .05, 12).translate(0, 4.14, 0), IRON, .45]]);
  const [low, step, out] = LENS, H: Parameters<typeof join>[0] = [[box(.07, .06, .10, 0, low + .06, .09), IRON, .5], [box(.07, .06, .10, 0, low + step * 2 - .06, .09), IRON, .5]];
  for (let i = 0; i < 3; i++) {
    const y = low + step * i; H.push([box(.32, step - .012, .22, 0, y, .24), CASE, .55], [new THREE.CylinderGeometry(.108, .108, .012, 20).rotateX(Math.PI / 2).translate(0, y, out - .012), DARK[i], .18]);
    // A hood over each lamp, open at the bottom.
    const r = .124, L = .19, n = 14, a0 = -.62, a1 = Math.PI + .62, P: number[] = [], ix: number[] = []; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, c = Math.cos(a), s = Math.sin(a), l = L * (.42 + .58 * Math.min(1, Math.max(0, (s + .62) / 1.1))); P.push(c * r, y + s * r, out - .034, c * r, y + s * r, out - .034 + l, c * (r - .008), y + s * (r - .008), out - .034, c * (r - .008), y + s * (r - .008), out - .034 + l); if (k) { const o = k * 4; ix.push(o - 4, o - 3, o + 1, o - 4, o + 1, o, o - 2, o + 3, o - 1, o - 2, o + 2, o + 3, o - 3, o - 1, o + 3, o - 3, o + 3, o + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); const f = g.toNonIndexed(); f.computeVertexNormals(); g.dispose(); H.push([f, CASE, .6]);
  }
  const m = new THREE.MeshStandardMaterial(); surface(m, { key: 'signal', vpars: 'attribute vec4 aC;varying vec4 vC4;', vmain: 'vC4=aC;', pars: 'varying vec4 vC4;', surf: 'sPorous=.1;sPlow=1.;sAlb=vC4.rgb;sRough=vC4.a;' }); return { post, head: join(H), mat: m };
}
