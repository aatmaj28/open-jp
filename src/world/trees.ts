// Draws every recorded tree by instancing, at three levels of detail, with season and wind handled in the shader.
import * as THREE from 'three';
import { GRIT, surface, U } from '../engine/shared';
import { grow, KINDS, leafSheet } from './treegen';
import { rng } from './buildgen';

const col = (h: string) => new THREE.Color(h), WIND = `float ph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;float gust=.55+.45*sin(uTime*.31+ph*.6);`;
const woodV = `attribute float aH;attribute vec4 aI;varying float vHt;varying float vSd;varying vec3 vO;`, leafV = `attribute vec4 aS;attribute vec4 aI;uniform float uLeaf,uBloomS;uniform float uEver,uHasBloom;varying vec4 vS;flat varying highp uint vIp;varying vec2 vU;float vGone;`;
const SWAY = `${WIND} float hh=transformed.y;wp0.xz+=uWind*(hh*hh)*(.10+.10*sin(uTime*.9+ph))*gust;`;

const FLUTTER = `float fl=sin(uTime*2.6+aS.y*40.+ph*3.)*.5+sin(uTime*4.3+aS.y*71.)*.25;wp0.xyz+=vec3(uWind.x,.4,uWind.y)*fl*.05*aS.w*(aS.x>.5?.35:1.)*gust;`;
export function mats(k: number, sheet: THREE.Texture) {
  const K = KINDS[k], wood = surface(new THREE.MeshStandardMaterial({ roughness: .95 }), { key: 'bark', cheap: true, vpars: woodV, vmain: 'vHt=aH;vSd=aI.x;vO=vec3(position.x*3.,position.y*12.,position.z*3.);', vpost: SWAY.replace('SWAY', ''), pars: 'uniform vec3 uBark;uniform float uBT;varying float vHt;varying float vSd;varying vec3 vO;',
    surf: `float a=atan(sN.z,sN.x);vec2 q=vec2(a*1.6+vSd*9.,vW.y);vec3 c=uBark*(.78+.44*vSd);float fr=fbm(vec2(q.x*4.5,q.y*1.1)),fi=vn(vec2(q.x*13.,q.y*3.));float f=fadeTo(.12,vec2(vW.y,vW.x+vW.z));
 if(uBT<1.5){float ridge=smoothstep(.35,.62,fr*.7+fi*.3);c*=mix(1.,.52+.72*ridge,f*min(uBT,1.));if(uBT<.2){c*=.78+.4*fbm(q*vec2(3.,1.3))-.18*smoothstep(.55,.62,vn(vec2(q.x*2.,q.y*7.)))*f;}c=mix(c,c*vec3(.82,.95,.74),smoothstep(.55,.8,vn(q*vec2(1.,.4)+3.))*.45);}
 else if(uBT<2.5){vec3 z=cells(vec2(q.x*1.6,q.y*2.2));c=mix(vec3(.30,.29,.21),vec3(.56,.54,.45),z.y);c=mix(c,vec3(.22,.20,.15),step(.72,h11(z.y*31.)))*(.8+.3*fr);c=mix(c,vec3(.2,.17,.13)*(.7+.5*fr),smoothstep(3.5,0.,vO.y)*.55);}
 else if(uBT<3.5){float l=smoothstep(.6,.75,vn(vec2(q.x*2.5,q.y*16.)));c*=mix(1.,1.5,l*f)*(.8+.4*fr);}
 else{float l=smoothstep(.62,.74,vn(vec2(q.x*1.6,q.y*9.)));c=mix(c,vec3(.10,.09,.08),l*.8*f);c*=.86+.25*fr;c=mix(c,vec3(.13,.10,.085),smoothstep(.5,1.,vHt));}
 c=mix(c,uBark*.62*vec3(1.,.93,.86)*(uBT>3.5?.3:1.),smoothstep(.8,1.8,vHt)*.6);sAlb=c;sRough=.93;sAO=mix(.72,1.,smoothstep(0.,1.2,vHt));` });
  wood.userData.uniforms = { uBark: { value: new THREE.Vector3(...K.bark).multiplyScalar(.78) }, uBT: { value: K.barkT } };
  const aut = K.aut.map(col); while (aut.length < 4) aut.push(aut[aut.length % K.aut.length]);
  const leaf = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: sheet, alphaTest: .42, alphaToCoverage: true, roughness: .7 }), { key: 'leaf', cheap: true, vpars: leafV, vmain: `vS=aS;vIp=pack4(aI);vU=uv;float on=uEver>.5?1.:(aS.x>.5?1.:step(fract(aS.y*7.13+aI.x*3.),max(uLeaf,uBloomS*uHasBloom)));vGone=1.-on;`,
    vpost: `${SWAY}${FLUTTER}if(vGone>.5)wp0.xyz=vec3(0,-1e4,0);`,
    pars: `${GRIT}uniform sampler2D uSheet;uniform vec3 uS1,uS2,uA[4],uFl;uniform float uEver,uHasBloom,uBloomS;varying vec4 vS;flat varying highp uint vIp;varying vec2 vU;vec4 vI;float sA;`,
    surf: `vI=unpack4(vIp);vec2 ts=vU*2048.;vec2 dx=dFdx(ts),dy=dFdy(ts);float lod=.5*log2(max(dot(dx,dx),dot(dy,dy)));vec4 t=texture2D(uSheet,vU,-.6);float a=t.a,fw=max(fwidth(a),.02);float hard=smoothstep(.5-fw*.7,.5+fw*.7,a);sA=mix(hard,clamp(a*(vS.x>.5?1.55:1.45),0.,1.),smoothstep(1.2,3.2,lod));if(uMs<.5)sA=step(.3+.4*grit(ts,lod,vI.x),sA);if(sA<.12)discard;float v=clamp(t.r/max(t.a,.05),0.,1.2),lf=clamp(t.g/max(t.a,.05),0.,1.);
 if(vS.x>.5){sAlb=mix(vec3(.105,.092,.080),vec3(.155,.142,.128),vI.y)*(.75+.5*vI.x)*(.75+.5*v);sRough=.95;sTrans=.0;sAO=.85;}
 else{vec3 g=mix(uS1,uS2,clamp(vS.y*.2+lf*.6+(vI.y-.5)*.7,0.,1.));int k=int(vI.z*3.99);vec3 au=k==0?uA[0]:k==1?uA[1]:k==2?uA[2]:uA[3];float am=clamp(uAutumn*1.5-(1.-vS.z)*.35-vI.w*.35+(vS.y-.5)*.16+(lf-.5)*.4,0.,1.)*(1.-uEver);g=mix(g,au*(.75+.5*lf),am);
  sN=normalize(sN+(vec3(lf,fract(lf*7.3),fract(lf*13.7))-.5)*(1.-smoothstep(1.,3.,lod))*(uEver>.5?.3:.9));
  float fl=uHasBloom*uBloomS*step(fract(vS.y*13.7),uBloomS*.96);if(fl>.5)g=mix(uFl,vec3(.95,.93,.92),vI.y*.55);
  g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,mix(.84,.80,am))*mix(1.,.86,am);sAlb=g*(.36+.8*v)*mix(.78,1.08,vI.x);sRough=.62;sTrans=fl>.5?.4:uEver>.5?.08:.38;sAO=mix(.34,1.,smoothstep(.25,.98,vS.z));}`, light: 'reflectedLight.indirectSpecular*=.25;if(vS.x<.5)reflectedLight.indirectDiffuse*=vec3(1.1,1.06,.72);' });
  leaf.userData.uniforms = { uSheet: { value: sheet }, uS1: { value: col(K.sum) }, uS2: { value: col(K.sum2) }, uA: { value: aut.slice(0, 4) }, uFl: { value: col(K.bloom ?? '#ffffff') }, uEver: { value: K.ever ? 1 : 0 }, uHasBloom: { value: K.bloom ? 1 : 0 } };
  // Feed the sheet's alpha to the cut-out test after the surface code has run.
  const prev = leaf.onBeforeCompile; leaf.onBeforeCompile = (sh, r) => { prev.call(leaf, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', 'if(sA<.12)discard;diffuseColor.a=sA;'); };
  // Shadows need the same wind, season and cut-outs.
  const dm = (cut: boolean, first = false) => { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, ...(cut ? { map: sheet, alphaTest: first ? .5 : .3 } : {}), ...(first ? { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 } : {}) }); d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, (cut ? leaf : wood).userData.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;uniform vec2 uWind;${cut ? leafV.replace(/(flat )?varying [^;]*;/g, '') : ''}`).replace('#include <project_vertex>', `vec4 wp0=modelMatrix*instanceMatrix*vec4(transformed,1.);${SWAY}${first ? FLUTTER : ''}${cut ? 'float on=uEver>.5?1.:(aS.x>.5?1.:step(fract(aS.y*7.13+aI.x*3.),max(uLeaf,uBloomS*uHasBloom)));if(on<.5)wp0.xyz=vec3(0,-1e4,0);' : ''}vec4 mvPosition=viewMatrix*wp0;gl_Position=projectionMatrix*mvPosition;`); }; d.customProgramCacheKey = () => first ? 'leafP' : cut ? 'leafD' : 'barkD'; return d; };
  return { wood, leaf, woodD: dm(false), leafD: dm(true), leafP: dm(true, true) };
}

interface T { x: number; y: number; z: number; h: number; c: number; k: number; v: number; m: THREE.Matrix4; i: [number, number, number, number]; ref: any }
interface TreeSet { k: number; v: number; d: number; wood: THREE.InstancedMesh; leaf: THREE.InstancedMesh; pre: THREE.InstancedMesh | null; iw: THREE.InstancedBufferAttribute; n: number; twigs: number; cap: number; list: T[] }
const LAST = 17, bush = (k: number) => k > 15;
/** Full trees near the viewer. Further off, src/world/impostor.ts draws the same trees as pictures. */
export class Trees {
  group = new THREE.Group(); sheet = leafSheet(); sets = new Map<string, TreeSet>(); private tiles = new Map<string, { x: number; y: number; l: T[] }>(); private last = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private look = new THREE.Vector3(); private M: ReturnType<typeof mats>[] = [];
  scaleLod = 1; pre = true; dirty = true; private queue: [number, number, number][] = [];
  constructor() { for (let k = 0; k <= LAST; k++) for (const v of bush(k) ? [0] : KINDS[k].lead > 1 && !['lilac', 'yew'].includes(KINDS[k].n) ? [0, 1, 2] : [0, 1]) for (let d = 0; d < (bush(k) ? 3 : 2); d++) this.queue.push([k, v, d]); }
  add(key: string, rows: any[], species: string[], shrubs: number[][]) {
    const l: T[] = [], e = new THREE.Euler(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (const r of rows) { const R = rng(Math.round(r[0] * 100) * 7919 + Math.round(r[1] * 100)), h = Math.max(1.2, r[3]), c = Math.max(.5, r[4]) * 1.06, m = new THREE.Matrix4(); m.compose(p.set(r[0], r[2] - .03, -r[1]), q.setFromEuler(e.set((R() - .5) * .05, R() * 6.283, (R() - .5) * .05)), s.set(c, h, c)); l.push({ x: r[0], y: -r[1], z: r[2], h, c, k: r[5], v: c < 3.1 && KINDS[r[5]].lead > 1 && !['lilac', 'yew'].includes(KINDS[r[5]].n) ? 2 : R() < .5 ? 0 : 1, m, i: [R(), R(), R(), R()], ref: { sp: species[r[9]] ?? null, dbh: r[6], src: r[7], measured: r[8] } }); }
    // Low vegetation measured by lidar. Whether each patch stays green in winter is a guess.
    for (const [x, y, z, h] of shrubs) { const R = rng(Math.round(x * 100) * 7919 + Math.round(y * 100)), c = .62 + R() * .32, m = new THREE.Matrix4().compose(p.set(x, z - .05, -y), q.setFromEuler(e.set(0, R() * 6.283, 0)), s.set(c, h * 1.05, c)); l.push({ x, y: -y, z, h, c, k: R() < .4 ? 17 : 16, v: 0, m, i: [R(), R(), R(), R()], ref: null }); }
    const [i, j] = key.split(',').map(Number); this.tiles.set(key, { x: i * 250 + 125, y: -(j * 250 + 125), l }); this.dirty = true;
  }
  remove(key: string) { this.tiles.delete(key); this.dirty = true; }
  get all() { return [...this.tiles.values()].flatMap(t => t.l); }
  /** Build one more tree shape ahead of need. Returns false when all are ready. */
  warm() { let q; while ((q = this.queue.shift())) { if (this.sets.has(q.join())) continue; this.set(...q); return true; } return false; }
  private set(k: number, v: number, d: number) {
    const key = `${k},${v},${d}`, have = this.sets.get(key); if (have) return have; this.M[k] ??= mats(k, this.sheet); const g = grow(KINDS[k], 1000 + k * 37 + v * 11, Math.max(0, 2 - d), v === 2), mk = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.InstancedMesh(geo, m, 1); o.frustumCulled = false; o.count = 0; o.visible = false; this.group.add(o); return o; };
    const wood = mk(g.wood, this.M[k].wood), leaf = mk(g.leaf, this.M[k].leaf), pre = d < 2 ? mk(g.leaf, this.M[k].leafP) : null; for (const o of [wood, leaf]) { o.castShadow = d < 2 || o === leaf; o.receiveShadow = true; o.renderOrder = 1 + d; } if (pre) pre.renderOrder = .5;      // near leaves are laid down in depth first, so only the front leaf at each pixel is lit
    wood.customDepthMaterial = this.M[k].woodD; leaf.customDepthMaterial = this.M[k].leafD; const s: TreeSet = { k, v, d, wood, leaf, pre, iw: null!, n: 0, twigs: g.twigs, cap: 0, list: [] }; this.sets.set(key, s); this.room(s, 32); return s;
  }
  private room(s: TreeSet, n: number) { if (n <= s.cap) return; s.cap = Math.max(n, Math.ceil(s.cap * 1.7)); s.wood.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 16), 16); s.wood.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.leaf.instanceMatrix = s.wood.instanceMatrix; if (s.pre) s.pre.instanceMatrix = s.wood.instanceMatrix; s.iw = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 4), 4); s.iw.setUsage(THREE.DynamicDrawUsage); s.wood.geometry.setAttribute('aI', s.iw); s.leaf.geometry.setAttribute('aI', s.iw); }
  /** Sort nearby trees into detail levels, skipping those far outside the view. */
  update(cam: THREE.PerspectiveCamera, force = false) {
    const c = cam.position; cam.getWorldDirection(this.look); if (!force && !this.dirty && c.distanceToSquared(this.last) < 9 && this.look.dot(this.dir) > .995) return; this.dirty = false; this.last.copy(c); this.dir.copy(this.look); const R = U.uMeshR.value;
    // Keep trees in view, plus nearby ones on the sun's side that can throw a shadow into view.
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.max(1, cam.aspect) * 1.12) + .12, cs = Math.cos(Math.min(3, half)), dx = this.look.x, dy = this.look.y, dz = this.look.z, su = U.uSun.value, sl = Math.min(90, 14 / Math.max(.12, su.y)), sh = Math.hypot(su.x, su.z) || 1; for (const s of this.sets.values()) { s.n = 0; s.list.length = 0; } const near: { D: number; t: T; d: number }[] = [];
    for (const q of this.tiles.values()) { if (Math.hypot(Math.max(0, Math.abs(q.x - c.x) - 125), Math.max(0, Math.abs(q.y - c.z) - 125)) > R.y) continue; for (const t of q.l) {
      const vx = t.x - c.x, vy = t.z + t.h * .5 - c.y, vz = t.y - c.z, L = Math.hypot(vx, vy, vz), D = L / this.scaleLod * (9 / Math.max(5, t.h)); if (!bush(t.k) && L > Math.min(R.x * Math.max(5, t.h), R.y)) continue; const d = bush(t.k) ? (D < 60 ? 0 : D < 160 ? 1 : D < 420 ? 2 : -1) : D < 40 ? 0 : 1; if (d < 0) continue; const rad = t.h * .6 + t.c;
      const seen = (px: number, pz: number) => { const l = Math.hypot(px, vy, pz); return l < rad + 6 || (px * dx + vy * dy + pz * dz) + rad * 1.3 > cs * l; }; if (L > 25 && !seen(vx, vz) && !(L < 260 && (seen(vx - su.x / sh * sl, vz - su.z / sh * sl) || seen(vx - su.x / sh * sl * .5, vz - su.z / sh * sl * .5)))) continue; near.push({ D, t, d }); } }
    // Nearest first, so trees behind them are hidden before they are shaded.
    near.sort((a, b) => a.D - b.D); for (const { t, d } of near) this.set(t.k, t.v, d).list.push(t);
    for (const s of this.sets.values()) { const n = s.n = s.list.length; s.wood.visible = s.leaf.visible = n > 0; if (s.pre) s.pre.visible = n > 0 && this.pre; if (!n) continue; this.room(s, n); const M = s.wood.instanceMatrix.array as Float32Array, W = s.iw.array as Float32Array; s.list.forEach((t, i) => { M.set(t.m.elements, i * 16); W.set(t.i, i * 4); }); s.wood.count = s.leaf.count = n; if (s.pre) s.pre.count = n; for (const a of [s.wood.instanceMatrix, s.iw]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      const ever = KINDS[s.k].ever, lf = Math.max(U.uLeaf.value, KINDS[s.k].bloom ? U.uBloomS.value : 0); if (!ever) { if (lf < .01) s.leaf.geometry.setDrawRange(0, s.twigs); else if (lf > .97) s.leaf.geometry.setDrawRange(s.twigs - Math.floor(s.twigs / 24) * 6, Infinity); else s.leaf.geometry.setDrawRange(0, Infinity); } }
  }
}
