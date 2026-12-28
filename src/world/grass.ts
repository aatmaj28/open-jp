// Short grass near the walker. Tufts stand only where the ground data says lawn and the infrared photo shows green.
import * as THREE from 'three';
import { NOISE, surface } from '../engine/shared';
import { rng } from './buildgen';
import type { Heights } from './ground';

const STEP = .15, MAX = 26000;
export class Grass {
  mesh: THREE.InstancedMesh; /** How far blades are drawn, in metres. */ R = 15; on = true; private last = new THREE.Vector3(1e9, 0, 0); private a: THREE.InstancedBufferAttribute;
  constructor(private H: Heights) {
    const r = rng(3), p: number[] = [], n: number[] = [], t: number[] = [], I: number[] = []; for (let i = 0; i < 9; i++) { const a = r() * 6.283, x = (r() - .5) * .17, z = (r() - .5) * .17, h = .045 + r() * .05, w = .0032 + r() * .0022, lx = (r() - .5) * .06, lz = (r() - .5) * .06, c = Math.cos(a) * w, s = Math.sin(a) * w, k = p.length / 3; p.push(x - c, -.01, z - s, x + c, -.01, z + s, x + lx * .4 - c * .7, h * .6, z + lz * .4 - s * .7, x + lx * .4 + c * .7, h * .6, z + lz * .4 + s * .7, x + lx, h, z + lz); for (let j = 0; j < 5; j++) { n.push(lx * 4, 1, lz * 4); t.push([0, 0, .6, .6, 1][j]); } I.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1)); g.setIndex(I); this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); g.setAttribute('aG', this.a);
    // Colours repeat the lawn's own formula so the blades grow out of the ground without a seam.
    const m = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'grass', cheap: true, vpars: 'uniform float uSnow;attribute float aT;attribute vec2 aG;varying float vT;varying vec2 vG;varying vec2 vR;', vmain: 'vT=aT;vG=aG;vR=instanceMatrix[3].xz;', vpost: 'if(uSnow>.001)wp0.y-=uSnow*(.028+.075*step(.22,fract(vR.x*7.31+vR.y*3.17)));wp0.xz+=uWind*aT*aT*.018*sin(uTime*2.1+vR.x*1.3+vR.y);', pars: 'varying float vT;varying vec2 vG;varying vec2 vR;',
      surf: `vec2 p=vR;float big=fbm(p*.09),mid=fbm(p*.7),clump=vn(p*5.5);vec3 lush=mix(vec3(.056,.098,.016),vec3(.122,.165,.030),clump*.55+big*.45);lush=mix(lush,vec3(.19,.20,.07),smoothstep(.55,.95,vn(p*.45+11.))*.28);vec3 dorm=mix(vec3(.17,.145,.075),vec3(.255,.22,.125),clump*.5+big*.5);dorm=mix(dorm,vec3(.12,.135,.055),smoothstep(.35,.75,mid)*.65);sAlb=mix(dorm,lush,uGrass)*mix(.5,1.5,vT)*(.75+.5*vG.y);sN=normalize(mix(vec3(0,1,0),vec3(sN.x,abs(sN.y),sN.z),.6));sRough=.8;sTrans=.35;sAO=mix(.55,1.,vT);` });
    this.mesh = new THREE.InstancedMesh(g, m, MAX); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 7; void NOISE;
  }
  update(cam: THREE.PerspectiveCamera, force = false) {
    const c = cam.position, gz = this.H.at(c.x, -c.z); this.mesh.visible = this.on && c.y - gz < 9; if (!this.mesh.visible || (!force && c.distanceToSquared(this.last) < 2.2)) return; this.last.copy(c); const R = this.R; const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(); let k = 0; const i0 = Math.floor((c.x - R) / STEP), j0 = Math.floor((-c.z - R) / STEP), n = Math.ceil(2 * R / STEP);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const gi = i0 + i, gj = j0 + j, r = rng((gi * 73856093) ^ (gj * 19349663)), x = (gi + r()) * STEP, y = (gj + r()) * STEP, d = Math.hypot(x - c.x, y + c.z); if (d > R || r() < Math.max(0, d / R - .25) * 1.1) continue; const u = this.H.under(x, y); if (!u || (u.m !== 0 && u.m !== 14 && u.m !== 11)) continue; const g = u.m === 14 ? .9 : u.g; if (r() > Math.min(1, Math.max(0, (g - .13) / .14)) * (.55 + .6 * g)) continue; if (Math.abs(this.H.at(x + 1, y) - this.H.at(x - 1, y)) + Math.abs(this.H.at(x, y + 1) - this.H.at(x, y - 1)) > 1.7) continue; const s = (.75 + r() * .7) * (1 - Math.max(0, d / R - .6) * 1.6) * (.7 + g * .5); m.compose(P.set(x, this.H.at(x, y) + .07, -y), q.setFromEuler(e.set(0, r() * 6.283, 0)), S.set(1, s, 1)); this.mesh.setMatrixAt(k, m); this.a.setXY(k, g, r()); if (++k >= MAX) { j = n + 1; break; } }
    this.mesh.count = k; this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true;
  }
}
