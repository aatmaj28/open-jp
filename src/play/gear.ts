// A small kit for the things a visitor uses: tubes, boxes and turned shapes in one mesh, with a color and a material for every corner. x is forward, y up, z to the right, in metres.
import * as THREE from 'three';
import { surface } from '../engine/shared';

export type P3 = [number, number, number];
/** rubber and plastic, bare metal, gloss paint, cloth and leather, light, dark glass */
export const K = { soft: 0, metal: 1, paint: 2, cloth: 3, light: 4, glass: 5, dial: 6 } as const;
const hex = (h: string) => { const c = new THREE.Color().setStyle('#' + h, THREE.LinearSRGBColorSpace); return [c.r * c.r, c.g * c.g, c.b * c.b]; };
const V = (p: P3) => new THREE.Vector3(...p);
export class Gear {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = []; private col = [0, 0, 0, 0];
  use(color: string, kind: number) { this.col = [...hex(color), kind]; return this; }
  v(p: THREE.Vector3 | P3, n: THREE.Vector3 | P3) { const a = Array.isArray(p) ? p : p.toArray(), b = Array.isArray(n) ? n : n.toArray(), l = Math.hypot(...b) || 1; this.p.push(...a); this.n.push(b[0] / l, b[1] / l, b[2] / l); this.c.push(...this.col); return this.p.length / 3 - 1; }
  tri(a: number, b: number, c: number) { const { p, n } = this, q = (k: number, e: number) => p[k * 3 + e], u = [0, 1, 2].map(e => q(b, e) - q(a, e)), v = [0, 1, 2].map(e => q(c, e) - q(a, e)), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = [0, 1, 2].reduce((t, e) => t + g[e] * (n[a * 3 + e] + n[b * 3 + e] + n[c * 3 + e]), 0); if (s < 0) this.i.push(a, c, b); else this.i.push(a, b, c); }
  /** A bent tube through points. r may change along it, and flat squeezes it sideways. */
  tube(pts: P3[], r: number | number[], seg = 8, smooth = 0, closed = false, flat = 1) {
    const L = smooth ? new THREE.CatmullRomCurve3(pts.map(V), closed, 'centripetal').getPoints(smooth) : pts.map(V), n = L.length, R = (k: number) => { if (typeof r === 'number') return r; const u = k / (n - 1) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(u)); return r[i] + (r[i + 1] - r[i]) * (u - i); }, rows: number[][] = []; let N = new THREE.Vector3();
    L.forEach((p, k) => { const t = L[Math.min(n - 1, k + 1)].clone().sub(L[Math.max(0, k - 1)]).normalize(); if (!k) N = Math.abs(t.z) < .9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); N.addScaledVector(t, -N.dot(t)).normalize(); const B = t.clone().cross(N), row: number[] = []; for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, d = N.clone().multiplyScalar(Math.cos(a) * flat).addScaledVector(B, Math.sin(a)); row.push(this.v(p.clone().addScaledVector(d, R(k)), d)); } rows.push(row); });
    for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < seg; j++) { const q = (j + 1) % seg; this.tri(rows[k][j], rows[k][q], rows[k + 1][q]); this.tri(rows[k][j], rows[k + 1][q], rows[k + 1][j]); }
    if (!closed) for (const e of [0, n - 1]) { const t = e ? L[e].clone().sub(L[e - 1]) : L[0].clone().sub(L[1]), c = this.v(L[e], t), ring = Array.from({ length: seg }, (_, j) => this.v(new THREE.Vector3().fromArray(this.p, rows[e][j] * 3), t)); for (let j = 0; j < seg; j++) this.tri(c, ring[j], ring[(j + 1) % seg]); } return this;
  }
  /** A ring that stands along the way of travel, turned from a profile of [radius, z]. */
  wheel(x: number, y: number, z: number, prof: [number, number][], seg: number) { const rows = prof.map(([r, w], k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], nr = b[1] - a[1], nz = -(b[0] - a[0]); return Array.from({ length: seg }, (_, j) => { const t = j / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return this.v([x + c * r, y + s * r, z + w], [c * nr, s * nr, nz]); }); }); for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < seg; j++) { const q = (j + 1) % seg; this.tri(rows[k][j], rows[k][q], rows[k + 1][q]); this.tri(rows[k][j], rows[k + 1][q], rows[k + 1][j]); } return this; }
  /** A flat disc that faces back toward the driver. */
  wheelX(x: number, y: number, z: number, r: number, seg = 28) { const c = this.v([x, y, z], [-1, 0, 0]), e = Array.from({ length: seg }, (_, j) => { const a = j / seg * Math.PI * 2; return this.v([x, y + Math.cos(a) * r, z + Math.sin(a) * r], [-1, 0, 0]); }); for (let j = 0; j < seg; j++) this.tri(c, e[j], e[(j + 1) % seg]); return this; }
  /** A box, turned about z by tilt, with its middle at c. */
  box(c: P3, h: P3, tilt = 0, yaw = 0) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, yaw, tilt, 'YZX')).setPosition(...c); for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const a = (k + 1) % 3, b = (k + 2) % 3, n: P3 = [0, 0, 0]; n[k] = s; const N = V(n).transformDirection(m), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const p: P3 = [0, 0, 0]; p[k] = s * h[k]; p[a] = u * h[a]; p[b] = v * h[b]; return this.v(V(p).applyMatrix4(m), N); }); this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]); } return this; }
  /** A skin over rows of points. Normals come from the points themselves. */
  skin(P: P3[][], flip = false) { const R = P.length, C = P[0].length, at = P.map((r, i) => r.map((p, j) => { const u = V(P[i][Math.min(C - 1, j + 1)]).sub(V(P[i][Math.max(0, j - 1)])), v = V(P[Math.min(R - 1, i + 1)][j]).sub(V(P[Math.max(0, i - 1)][j])), n = u.cross(v); if (flip) n.negate(); return this.v(p, n); })); for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) { this.tri(at[i][j], at[i + 1][j], at[i + 1][j + 1]); this.tri(at[i][j], at[i + 1][j + 1], at[i][j + 1]); } return this; }
  egg(c: P3, r: P3, k = 12, q = 8, pow = 1) { const at: number[][] = [], e = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), pow); for (let i = 0; i <= q; i++) { const t = i / q * Math.PI, row: number[] = []; for (let j = 0; j <= k; j++) { const a = j / k * Math.PI * 2, n: P3 = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]; row.push(this.v([c[0] + e(n[0]) * r[0], c[1] + e(n[1]) * r[1], c[2] + e(n[2]) * r[2]], [n[0] / r[0], n[1] / r[1], n[2] / r[2]])); } at.push(row); } for (let i = 0; i < q; i++) for (let j = 0; j < k; j++) { this.tri(at[i][j], at[i + 1][j], at[i + 1][j + 1]); this.tri(at[i][j], at[i + 1][j + 1], at[i][j + 1]); } return this; }
  mesh(shadow = true) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); const m = new THREE.Mesh(g, gearMat); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; return m; }
}
export const uGlow = { value: 0 };      // how bright the lamps and dials shine
export const gearMat = surface(new THREE.MeshStandardMaterial(), { key: 'gear', noWeather: true, vpars: 'attribute vec4 aC;varying vec4 vC;varying vec3 vL;', vmain: 'vC=aC;vL=position;', pars: 'varying vec4 vC;varying vec3 vL;uniform float uGlow;', surf: /* glsl */`int k=int(vC.w+.5);sAlb=vC.rgb;sPlow=1.;sPorous=.2;
 if(k==0){sRough=.72;sAlb*=.93+.14*vn(vL.xz*90.+vL.y*60.);}
 else if(k==1){sRough=.30;sMetal=.85;}
 else if(k==2){sRough=.22;sMetal=.05;}
 else if(k==3){sRough=.9;sAlb*=.80+.35*vn(vL.xz*220.+vL.y*170.)*fadeTo(.01,vL.xz+vL.y);}
 else if(k==4){sRough=.4;sEmi=vC.rgb*(.25+uGlow*2.2);}
 else if(k==6){sRough=.35;sEmi=vC.rgb*(.10+uGlow*.22);}
 else{sRough=.06;}` });
gearMat.userData.uniforms = { uGlow };
/** Give back the memory of a group of meshes. */
export const toss = (o: THREE.Object3D) => { o.removeFromParent(); o.traverse(m => (m as THREE.Mesh).geometry?.dispose()); };
