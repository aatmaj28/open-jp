// Lines laid on the ground when asked for: lot lines, bike lanes, and the routes of trains and buses.
import * as THREE from 'three';
import { U } from '../engine/shared';
import type { Net } from '../live/routes';
import { readPack, sum } from './pack';

const FRAG = 'uniform float uNight,uExp;uniform vec3 col;uniform float op,rim;varying vec3 vC;varying float vE;void main(){float w=max(fwidth(vE),.01),e=rim*smoothstep(.62-w,.62+w,abs(vE));gl_FragColor=vec4(mix(vC*col,vec3(.96),e)/uExp*.62,op*(1.-smoothstep(1.-w,1.+w*.2,abs(vE))*.6));}';
/** Flat color, the same by day and by night, lifted a little off the ground, more so when seen from far away. */
const mat = (rim: number, least: number, col: string, op: number) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uExp: EXP, uNight: U.uNight, col: { value: new THREE.Color(col) }, op: { value: op }, rim: { value: rim } }, fragmentShader: FRAG,
  vertexShader: `attribute vec3 aCol,aSide;attribute float aE;varying vec3 vC;varying float vE;void main(){vC=aCol;vE=aE;vec3 p=position;float D=distance(p,cameraPosition);p+=vec3(aSide.x,0.,aSide.y)*max(aSide.z,D*${least});p.y+=.12+D*.0035;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_Position.z-=.00002*gl_Position.w;}` });
export const EXP = { value: 1 };
type P3 = [number, number, number];
/** Under trees and roofs the same line shows through faintly. Not on a colored map, where nothing covers the streets. */
function ribbon(lines: { p: P3[]; w: number; c: THREE.Color }[], m: THREE.ShaderMaterial, k = .5) {
  const pos: number[] = [], side: number[] = [], col: number[] = [], e: number[] = [], ix: number[] = []; for (const { p, w, c } of lines) for (let i = 0; i < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, k = pos.length / 3; for (const s of [-1, 1]) { pos.push(...p[i]); side.push(-dz / l * s, dx / l * s, w / 2); col.push(c.r, c.g, c.b); e.push(s); } if (i) ix.push(k - 2, k - 1, k, k, k - 1, k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 1)); g.setIndex(ix); const o = new THREE.Mesh(g, m); o.renderOrder = 7; o.frustumCulled = false; const u = m.clone(); u.uniforms = { ...m.uniforms, op: { value: m.uniforms.op.value * k } }; u.depthFunc = THREE.GreaterDepth; const b = new THREE.Mesh(g, u); b.renderOrder = 7; b.frustumCulled = false; b.onBeforeRender = () => { u.uniforms.op.value = U.uPaper.value > .5 ? 0 : (m.uniforms.op.value as number) * k; }; const G = new THREE.Group(); G.add(o, b); return G;
}
export class Lines {
  group = new THREE.Group(); private made = new Map<string, Promise<THREE.Object3D>>(); private want = new Map<string, boolean>();
  constructor(private base: string, private net: () => Promise<Net>) { this.paper(false); }
  /** Show or hide one set of lines, reading it the first time. */
  async show(id: 'lots' | 'bikes' | 'routes', on: boolean) { this.want.set(id, on); if (!on && !this.made.has(id)) return; if (!this.made.has(id)) { const p = this[id]().then(o => { this.group.add(o); return o; }); this.made.set(id, p); p.catch(() => this.made.delete(id)); } (await this.made.get(id)!).visible = !!this.want.get(id); }
  /** On paper the lot lines turn dark. */
  paper(on: boolean) { (this.lot.uniforms.col.value as THREE.Color).set(on ? '#7a6a70' : '#fbfcfa').multiplyScalar(on ? 1 : 2.2); this.lot.uniforms.op.value = on ? .75 : .9; }
  private lot = mat(0, .001, '#fbfcfa', .9);
  private async pack(name: string) { const d = await readPack(this.base + name), { x0, y0 } = d.meta; for (const k of 'xyz') sum(d[k] as Uint16Array); const at = (i: number): P3 => [d.x[i] / 10 + x0, d.z[i] / 50 - 20, -(d.y[i] / 10 + y0)]; return { n: d.n as Uint16Array, k: d.k as Uint8Array | undefined, at }; }
  private async lots() { const { n, at } = await this.pack('lots.bin.gz'), L: { p: P3[]; w: number; c: THREE.Color }[] = [], c = new THREE.Color(1, 1, 1); let q = 0; for (const v of n) { L.push({ p: Array.from({ length: v }, (_, j) => at(q + j)), w: .16, c }); q += v; } return ribbon(L, this.lot); }
  private async bikes() { const { n, k, at } = await this.pack('bikes.bin.gz'), C = [BIKE[0][1], BIKE[1][1], BIKE[2][1]].map(c => new THREE.Color(c)), L: { p: P3[]; w: number; c: THREE.Color }[] = []; let q = 0; n.forEach((v, i) => { L.push({ p: Array.from({ length: v }, (_, j) => at(q + j)), w: [3.4, 2.4, 1.6][k![i] - 1], c: C[k![i] - 1] }); q += v; }); return ribbon(L, mat(1, .0032, '#ffffff', .95)); }
  private async routes() {
    const net = await this.net(), L: { p: P3[]; w: number; c: THREE.Color }[] = [], bus: typeof L = []; for (const P of net.paths) { const r = net.routes[P.r]; if (/^Shuttle/.test(P.r)) continue; const rail = r.t !== 3, c = new THREE.Color('#' + r.c); let p: P3[] = []; const end = () => { if (p.length > 1) (rail ? L : bus).push({ p, w: rail ? 5 : 2.2, c }); p = []; }; for (let i = 0; i < P.s.length; i++) { p.push([P.p[i * 3], P.p[i * 3 + 2], -P.p[i * 3 + 1]]); } end(); }
    const g = new THREE.Group(), a = ribbon(bus, mat(0, .0016, '#ffffff', .8)), b = ribbon(L, mat(0, .0016, '#ffffff', .9)); for (const q of b.children) q.renderOrder = 7.1; g.add(a, b); return g;
  }
}
/** The City's three kinds of bike route, and how each is drawn. */
export const BIKE: [string, string][] = [['Path or lane kept apart from cars', '#2f8f3e'], ['Painted bike lane', '#7dbb5a'], ['Lane shared with cars', '#b9c98a']];
