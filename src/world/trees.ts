// Draws every recorded tree by instancing, at three levels of detail, with season and wind handled in the shader.
import * as THREE from 'three';
import { GRIT, SHADE, surface, U } from '../engine/shared';
import { covered, PHASE } from './season';
import { grow, KINDS, leafSheet, low as bush, young } from './treegen';
import { rng } from './buildgen';

const col = (h: string) => new THREE.Color(h), WIND = `float ph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;float gust=.55+.45*sin(uTime*.31+ph*.6);`;
const woodV = `attribute float aH;attribute vec4 aI;varying float vHt;varying float vSd;varying vec3 vO;`, leafV = `attribute vec4 aS;attribute vec4 aI;uniform float uLeaf,uBloomS;uniform float uEver,uHasBloom,uShare;uniform vec2 uFlC;varying vec4 vS;flat varying highp uint vIp;varying vec2 vU;float vGone;`;
// A spray in flower shows the flower cell of the sheet in place of its leaf cell.
const FLOWER = (o: string) => `if(aS.x<.5&&uHasBloom>.5&&uFlC.x>=0.&&fract(aS.y*13.7)<uBloomS*uShare)${o}=(uFlC+fract(uv*4.))/4.;`;
const SWAY = `${WIND} float hh=transformed.y;wp0.xz+=uWind*(hh*hh)*(.10+.10*sin(uTime*.9+ph))*gust;`;

const FLUTTER = `float fl=sin(uTime*2.6+aS.y*40.+ph*3.)*.5+sin(uTime*4.3+aS.y*71.)*.25;wp0.xyz+=vec3(uWind.x,.4,uWind.y)*fl*.05*aS.w*(aS.x>.5?.35:1.)*gust;`;
/** Leaves between the camera and the walker, and right at the lens, thin out. 1 keeps a leaf, 0 takes it away. The step that lays down depth sends such leaves to the far end instead of testing every point of them. Even switched off this costs 1 to 2 ms in thick woods, so it is a second version of the leaves (PEEK) that is only in use while somebody walks in third person. */
const PEEK = `uniform vec4 uPeek;float peek(vec3 w){if(uPeek.w<=0.)return 1.;vec3 d=uPeek.xyz-cameraPosition,v=w-cameraPosition;float L=length(d);d/=L;float t=dot(v,d);vec3 q=v-d*t;q.y*=.62;return mix(1.,min(max(smoothstep(.45,1.,length(q)),smoothstep(L-.45,L+.1,t)),smoothstep(.5,1.3,length(v))),uPeek.w);}`;
export function mats(k: number, sheet: THREE.Texture) {
  const K = KINDS[k], wood = surface(new THREE.MeshStandardMaterial({ roughness: .95 }), { key: 'bark', cheap: true, cling: true, vpars: woodV, vmain: 'vHt=aH;vSd=aI.x;vO=vec3(position.x*3.,position.y*12.,position.z*3.);', vpost: SWAY.replace('SWAY', ''), pars: 'uniform vec3 uBark;uniform float uBT;varying float vHt;varying float vSd;varying vec3 vO;',
    surf: `float a=atan(sN.z,sN.x);vec2 q=vec2(a*1.6+vSd*9.,vW.y);vec3 c=uBark*(.78+.44*vSd);float fr=fbm(vec2(q.x*4.5,q.y*1.1)),fi=vn(vec2(q.x*13.,q.y*3.));float f=fadeTo(.12,vec2(vW.y,vW.x+vW.z));
 if(uBT<1.5){float ridge=smoothstep(.35,.62,fr*.7+fi*.3);c*=mix(1.,.52+.72*ridge,f*min(uBT,1.));if(uBT<.2){c*=.78+.4*fbm(q*vec2(3.,1.3))-.18*smoothstep(.55,.62,vn(vec2(q.x*2.,q.y*7.)))*f;}c=mix(c,c*vec3(.82,.95,.74),smoothstep(.55,.8,vn(q*vec2(1.,.4)+3.))*.45);}
 else if(uBT<2.5){vec3 z=cells(vec2(q.x*1.6,q.y*2.2));c=mix(vec3(.30,.29,.21),vec3(.56,.54,.45),z.y);c=mix(c,vec3(.22,.20,.15),step(.72,h11(z.y*31.)))*(.8+.3*fr);c=mix(c,vec3(.2,.17,.13)*(.7+.5*fr),smoothstep(3.5,0.,vO.y)*.55);}
 else if(uBT<3.5){float l=smoothstep(.6,.75,vn(vec2(q.x*2.5,q.y*16.)));c*=mix(1.,1.5,l*f)*(.8+.4*fr);}
 else{float yy=q.y*15.+1.3*vn(vec2(q.x*1.3,q.y*2.)),r=floor(yy),e=abs(fract(yy)-.5),k=vn(vec2(q.x*2.3+r*7.7,r*3.1));float l=smoothstep(.62,.70,k)*smoothstep(.17,.09,e);float sc=smoothstep(.66,.72,fbm(vec2(q.x*1.1+4.,q.y*2.6)+.35*vn(q*vec2(3.,14.))));c=mix(c,vec3(.24,.21,.18),l*.75*f);c=mix(c,vec3(.085,.075,.068),sc*.9);c=mix(c,c*vec3(1.06,.97,.86),fi*.6);c*=.84+.28*fr;c=mix(c,vec3(.13,.10,.085),smoothstep(.5,1.,vHt));}
 c=mix(c,uBark*.62*vec3(1.,.93,.86)*(uBT>3.5?.3:1.),smoothstep(.8,1.8,vHt)*.6);sAlb=c;sRough=.93;sAO=mix(.72,1.,smoothstep(0.,1.2,vHt));` });
  wood.userData.uniforms = { uBark: { value: new THREE.Vector3(...K.bark).multiplyScalar(.78) }, uBT: { value: K.barkT } };
  const aut = K.aut.map(col); while (aut.length < 4) aut.push(aut[aut.length % K.aut.length]);
  const leaf = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: sheet, alphaTest: .42, alphaToCoverage: true, roughness: .7 }), { key: 'leaf', cheap: true, vpars: leafV + PEEK, vmain: `vS=aS;vIp=pack4(aI);vU=uv;${FLOWER('vU')}float on=uEver>.5?1.:(aS.x>.5?1.:step(fract(aS.y*7.13+aI.x*3.),max(uLeaf,uBloomS*uHasBloom*uShare)));vGone=1.-on;`,
    vpost: `${SWAY}${FLUTTER}\n#ifdef PEEK\nvS.w=peek(wp0.xyz);\n#endif\nif(vGone>.5)wp0.xyz=vec3(0,-1e4,0);`,
    pars: `${GRIT}uniform sampler2D uSheet;uniform vec3 uS1,uS2,uA[4],uFl;uniform float uEver,uHasBloom,uBloomS,uShare;varying vec4 vS;flat varying highp uint vIp;varying vec2 vU;vec4 vI;float sA,gSn;`,
    surf: `gSn=0.;vI=unpack4(vIp);vec2 ts=vU*2048.;vec2 dx=dFdx(ts),dy=dFdy(ts);float lod=.5*log2(max(dot(dx,dx),dot(dy,dy)));vec4 t=texture2D(uSheet,vU,-.6);float a=t.a,fw=max(fwidth(a),.02);float hard=smoothstep(.5-fw*.7,.5+fw*.7,a);sA=mix(hard,clamp(a*(vS.x>.5?1.55:1.45),0.,1.),smoothstep(1.2,3.2,lod));if(a>.49)sA=1.;if(vS.x<.5&&uNight<.5)sA*=smoothstep(.05,.10,abs(dx.x*dy.y-dx.y*dy.x)/max(dot(dx,dx)+dot(dy,dy),1e-6));if(uMs<.5)sA=step(.3+.4*grit(ts,lod,vI.x),sA);\n#ifdef PEEK\nif(vS.w<.99)sA*=uMs<.5?step(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),vS.w):vS.w;\n#endif\nif(sA<.12)discard;float v=clamp(t.r/max(t.a,.05),0.,1.2),lf=clamp(t.g/max(t.a,.05),0.,1.);
 if(vS.x>.5){sAlb=mix(vec3(.105,.092,.080),vec3(.155,.142,.128),vI.y)*(.75+.5*vI.x)*(.75+.5*v);sRough=.95;sTrans=.0;sAO=.85;if(uSnow>.001){gSn=uSnow*(.525+.225*sin(vW.x*4.1+vW.y*3.3)*sin(vW.z*3.7-vW.y*2.9))*(.6+.4*v);sAlb=mix(sAlb,vec3(.88,.89,.92),gSn);sTrans=.35*gSn;sPlow=1.;}}
 else{vec3 g=mix(uS1,uS2,clamp(vS.y*.2+lf*.6+(vI.y-.5)*.7,0.,1.));int k=int(vI.z*3.99);vec3 au=k==0?uA[0]:k==1?uA[1]:k==2?uA[2]:uA[3];float am=clamp(uAutumn*1.5-(1.-vS.z)*.35-vI.w*.35+(vS.y-.5)*.16+(lf-.5)*.4,0.,1.)*(1.-uEver);g=mix(g,au*(.75+.5*lf),am);
  sN=normalize(sN+(vec3(lf,fract(lf*7.3),fract(lf*13.7))-.5)*(1.-smoothstep(1.,3.,lod))*(uEver>.5?.3:.9));
  float fl=uHasBloom*step(fract(vS.y*13.7),uBloomS*uShare-.0001);if(fl>.5)g=mix(uFl,vec3(.93,.90,.90),vI.y*vI.y*vI.y*.55);
  g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,fl>.5?1.:mix(.84,.66,am))*mix(1.,.92,am);sAlb=g*(fl>.5?.5+.62*v:uEver>.5?.22+1.05*v:.24+.98*v)*mix(.78,1.08,vI.x);sRough=.62;sTrans=fl>.5?.4:uEver>.5?.16:.42;sAO=mix(fl>.5?.62:uEver>.5?.52:.44,1.,smoothstep(.25,.98,vS.z));
  if(uSnow>.001&&uEver>.5){float k=uSnow*.9*smoothstep(-.1,.35,normalize(vWN).y+(vn(vW.xz*1.9+vW.y*1.3)-.5)*.8)*smoothstep(.1,.55,vS.z);gSn=k;sAlb=mix(sAlb,vec3(.86,.89,.94),k);sAO=mix(sAO,1.,k*.6);sPlow=1.;}}`, light: 'reflectedLight.indirectSpecular*=.25;if(vS.x<.5)reflectedLight.indirectDiffuse*=mix(vec3(1.02,1.12,.88),vec3(1.),gSn);else reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.16,1.02,.84),gSn);' });
  leaf.userData.uniforms = { uSheet: { value: sheet }, uS1: { value: col(K.sum) }, uS2: { value: col(K.sum2) }, uA: { value: aut.slice(0, 4) }, uFl: { value: col(K.bloom ?? '#ffffff') }, uEver: { value: K.ever ? 1 : 0 }, uHasBloom: { value: K.bloom ? 1 : 0 }, uShare: { value: K.fs ?? 1 }, uFlC: { value: new THREE.Vector2(K.fl === undefined ? -1 : K.fl % 4, 3 - ((K.fl ?? 0) >> 2)) }, uLeaf: PHASE[k].leaf, uAutumn: PHASE[k].autumn, uBloomS: PHASE[k].bloom };
  // Feed the sheet's alpha to the cut-out test after the surface code has run.
  const prev = leaf.onBeforeCompile; leaf.onBeforeCompile = (sh, r) => { prev.call(leaf, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', 'if(sA<.12)discard;diffuseColor.a=sA;'); };
  // Shadows need the same wind, season and cut-outs. The step that lays down depth keeps only what the leaf itself fills completely (a > .49 above), or whatever stands behind would show through.
  const dm = (cut: boolean, first = false) => { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, ...(cut ? { map: sheet, alphaTest: first ? .5 : .3 } : {}), ...(first ? { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 } : {}) }); d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, (cut ? leaf : wood).userData.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;uniform vec2 uWind;${cut ? leafV.replace(/(flat )?varying [^;]*;/g, '') : ''}${first ? PEEK : ''}`).replace('#include <uv_vertex>', `#include <uv_vertex>\n${cut ? FLOWER('vMapUv') : ''}`).replace('#include <project_vertex>', `vec4 wp0=modelMatrix*instanceMatrix*vec4(transformed,1.);${SWAY}${first ? FLUTTER : ''}${cut ? 'float on=uEver>.5?1.:(aS.x>.5?1.:step(fract(aS.y*7.13+aI.x*3.),max(uLeaf,uBloomS*uHasBloom*uShare)));if(on<.5)wp0.xyz=vec3(0,-1e4,0);' : ''}vec4 mvPosition=viewMatrix*wp0;gl_Position=projectionMatrix*mvPosition;${first ? '\n#ifdef PEEK\nif(peek(wp0.xyz)<.99)gl_Position.z=gl_Position.w*.99999;\n#endif\n' : ''}`); if (first) sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor*=texture2D(map,vMapUv,-.6);if(uNight<.5){vec2 ex=dFdx(vMapUv),ey=dFdy(vMapUv);if(abs(ex.x*ey.y-ex.y*ey.x)<.10*(dot(ex,ex)+dot(ey,ey)))discard;}'); }; d.customProgramCacheKey = () => first ? 'leafP' : cut ? 'leafD' : 'barkD'; return d; };
  return { wood, leaf, woodD: dm(false), leafD: dm(true), leafP: dm(true, true) };
}

/** The same leaves with every second one moved to the end. In the far half of the shadow map a point covers a quarter of a metre and leaves lie many deep, so the first half of them is enough. */
function alternate(ix: THREE.BufferAttribute, twigs: number) { const a = ix.array, o = new (a.constructor as Uint32ArrayConstructor)(a.length), n = Math.floor((a.length - twigs) / 6), h = Math.ceil(n / 2); o.set(a.subarray(0, twigs) as Uint32Array); for (let i = 0; i < n; i++) { const to = twigs + (i % 2 ? h + (i >> 1) : i >> 1) * 6; for (let k = 0; k < 6; k++) o[to + k] = a[twigs + i * 6 + k]; } return new THREE.BufferAttribute(o, 1); }
/** Draw only the bare twigs in winter and mostly the leaves in summer. */
function leaves(g: THREE.BufferGeometry, k: number, twigs: number) { if (KINDS[k].ever) return; const lf = covered(k); if (lf < .01) g.setDrawRange(0, twigs); else if (lf > .97) g.setDrawRange(twigs - Math.floor(twigs / 24) * 6, Infinity); else g.setDrawRange(0, Infinity); }

interface T { x: number; y: number; z: number; h: number; c: number; k: number; v: number; m: THREE.Matrix4; i: [number, number, number, number]; ref: any }
interface Shade { wood: THREE.InstancedMesh; leaf: THREE.InstancedMesh; cap: number; n: number; near: number; list: [number, T][]; twigs: number }
interface TreeSet { k: number; v: number; d: number; wood: THREE.InstancedMesh; leaf: THREE.InstancedMesh; pre: THREE.InstancedMesh | null; iw: THREE.InstancedBufferAttribute; n: number; twigs: number; cap: number; list: T[] }
/** A tree this tall or less hands over to its picture at the same distance as one of this height. */
export const SMALL = 3;
/** Full trees near the viewer. Further off, src/world/impostor.ts draws the same trees as pictures. */
export class Trees {
  group = new THREE.Group(); sheet = leafSheet(); sets = new Map<string, TreeSet>(); private tiles = new Map<string, { x: number; y: number; l: T[] }>(); private last = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private look = new THREE.Vector3(); private M: ReturnType<typeof mats>[] = [];
  scaleLod = 1; pre = true; dirty = true; /** Laying down depth first pays off for trees in leaf. On bare branches it costs more than it saves. */ private leafy = true; /** True when more trees stand close by than can have the finest shape. */ thick = false; private queue: [number, number, number][] = [];
  private thinned = false; private fit(m: ReturnType<typeof mats>) { for (const x of [m.leaf, m.leafP]) { const d = { ...x.defines }; delete d.PEEK; x.defines = this.thinned ? { ...d, PEEK: 0 } : d; x.needsUpdate = true; } }
  /** Whether leaves thin out in front of a walker seen from behind. */
  thin(on: boolean) { if (on !== this.thinned) { this.thinned = on; for (const m of this.M) if (m) this.fit(m); } }
  private met = new Set<number>();
  /** Shapes are grown ahead of need only for kinds that stand in a loaded tile. */
  private meet(k: number) { if (this.met.has(k)) return; this.met.add(k); for (const v of bush(k) ? [0] : young(k) ? [0, 1, 2] : [0, 1]) for (let d = 0; d < (bush(k) ? 3 : 2); d++) this.queue.push([k, v, d]); }
  /** With the Arboretum's records switched off, its measured trees stay as plain trees and the rest are left out. */
  arboretum = true;
  private hides(r: any[]) { return !this.arboretum && r[7] === 1 && r[8] !== 1; }
  private kind(r: any[]) { return r[7] === 1 && !this.arboretum ? r[12] ?? r[5] : r[5]; }
  setArboretum(on: boolean) { if (this.arboretum === on) return; this.arboretum = on; for (const [key, a] of [...this.rows]) this.add(key, ...a); }
  private rows = new Map<string, [any[], any[], number[][]]>();
  add(key: string, rows: any[], species: any[], shrubs: number[][]) {
    this.rows.set(key, [rows, species, shrubs]);
    const l: T[] = [], e = new THREE.Euler(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (const r of rows) { if (this.hides(r)) continue; const R = rng(Math.round(r[0] * 100) * 7919 + Math.round(r[1] * 100)), h = Math.max(.2, r[3]), c = Math.max(.2, r[4]) * 1.06, k = this.kind(r), m = new THREE.Matrix4(); m.compose(p.set(r[0], r[2] - .03, -r[1]), q.setFromEuler(e.set((R() - .5) * .05, R() * 6.283, (R() - .5) * .05)), s.set(c, h, c)); l.push({ x: r[0], y: -r[1], z: r[2], h, c, k, v: bush(k) ? 0 : c < 3.1 && young(k) ? 2 : R() < .5 ? 0 : 1, m, i: [R(), R(), R(), R()], ref: { r, sp: species[r[9]] ?? null } }); this.meet(k); }
    // Low vegetation measured by lidar. Whether each patch stays green in winter is a guess.
    for (const [x, y, z, h] of shrubs) { const R = rng(Math.round(x * 100) * 7919 + Math.round(y * 100)), c = .62 + R() * .32, m = new THREE.Matrix4().compose(p.set(x, z - .05, -y), q.setFromEuler(e.set(0, R() * 6.283, 0)), s.set(c, h * 1.05, c)); l.push({ x, y: -y, z, h, c, k: R() < .4 ? 17 : 16, v: 0, m, i: [R(), R(), R(), R()], ref: null }); } if (shrubs.length) { this.meet(16); this.meet(17); }
    const [i, j] = key.split(',').map(Number); this.tiles.set(key, { x: i * 250 + 125, y: -(j * 250 + 125), l }); this.dirty = true;
  }
  /** The recorded tree a point belongs to: the crown or trunk the visible point lies on, or a bare crown the ray passes through before it. */
  pick(at: THREE.Vector3 | null, ray: THREE.Ray, reach: number): T | null {
    let best: T | null = null, b = 1.5; const o = ray.origin, d = ray.direction, S = (t: T) => { const up = t.h < 3 ? .5 : .58, ry = t.h * (t.h < 3 ? .55 : .46), r = Math.max(.35, t.c); return [t.z + t.h * up, ry, r]; };
    if (at) for (const t of this.all) { if (!t.ref || Math.abs(t.x - at.x) > 20 || Math.abs(t.y - at.z) > 20) continue; const [cy, ry, r] = S(t), dx = (at.x - t.x) / r, dz = (at.z - t.y) / r, dy = (at.y - cy) / ry, trunk = Math.hypot(at.x - t.x, at.z - t.y) < Math.max(.3, t.h * .03) && at.y > t.z + .25 && at.y < cy, k = trunk ? .1 : Math.hypot(dx, dy, dz) + (at.y < t.z + .3 ? .7 : 0); if (k < b) { b = k; best = t; } }
    if (best) return best; let near = Math.min(reach, 90); for (const t of this.all) { if (!t.ref || Math.hypot(t.x - o.x, t.y - o.z) > near + 12) continue; const [cy, ry, r0] = S(t), r = r0 * .8, ax = (o.x - t.x) / r, ay = (o.y - cy) / ry, az = (o.z - t.y) / r, bx = d.x / r, by = d.y / ry, bz = d.z / r, A = bx * bx + by * by + bz * bz, B = ax * bx + ay * by + az * bz, C = ax * ax + ay * ay + az * az - 1, D = B * B - A * C; if (C < 0 || D < 0) continue; const L = (-B - Math.sqrt(D)) / A; if (L > .5 && L < near) { near = L; best = t; } } return best;
  }
  remove(key: string) { this.tiles.delete(key); this.rows.delete(key); this.dirty = true; }
  /** Trees standing within a few steps of a spot. */
  *close(x: number, z: number, r: number) { for (const q of this.tiles.values()) if (Math.abs(q.x - x) < 125 + r && Math.abs(q.y - z) < 125 + r) for (const t of q.l) if (Math.abs(t.x - x) < r && Math.abs(t.y - z) < r) yield t; }
  get all() { return [...this.tiles.values()].flatMap(t => t.l); }
  /** Whether shapes are still to be grown. */ get growing() { return this.queue.length > 0; }
  /** Build one more tree shape ahead of need. Returns false when all are ready. */
  warm() { let q; while ((q = this.queue.shift())) { if (this.sets.has(q.join())) continue; this.set(...q); return true; } return false; }
  private set(k: number, v: number, d: number) {
    const key = `${k},${v},${d}`, have = this.sets.get(key); if (have) return have; if (!this.M[k]) { this.M[k] = mats(k, this.sheet); if (this.thinned) this.fit(this.M[k]); } const g = grow(KINDS[k], 1000 + k * 37 + v * 11, Math.max(0, 2 - d), v === 2), mk = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.InstancedMesh(geo, m, 1); o.frustumCulled = false; o.count = 0; o.visible = false; this.group.add(o); return o; };
    const wood = mk(g.wood, this.M[k].wood), leaf = mk(g.leaf, this.M[k].leaf), pre = d < 2 ? mk(g.leaf, this.M[k].leafP) : null; for (const o of [wood, leaf]) { o.receiveShadow = true; o.renderOrder = 1 + d; } if (pre) pre.renderOrder = .5;      // near leaves are laid down in depth first, so only the front leaf at each pixel is lit
    const s: TreeSet = { k, v, d, wood, leaf, pre, iw: null!, n: 0, twigs: g.twigs, cap: 0, list: [] }; this.sets.set(key, s); this.room(s, 32); return s;
  }
  private room(s: TreeSet, n: number) { if (n <= s.cap) return; s.cap = Math.max(n, Math.ceil(s.cap * 1.7)); s.wood.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 16), 16); s.wood.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.leaf.instanceMatrix = s.wood.instanceMatrix; if (s.pre) s.pre.instanceMatrix = s.wood.instanceMatrix; s.iw = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 4), 4); s.iw.setUsage(THREE.DynamicDrawUsage); s.wood.geometry.setAttribute('aI', s.iw); s.leaf.geometry.setAttribute('aI', s.iw); }
  private shades = new Map<string, Shade>();
  /** Shadows come from the middle detail level for every tree, and each half of the shadow map draws only the trees that can reach it. */
  private shade(k: number, v: number) {
    const key = `${k},${v}`, have = this.shades.get(key); if (have) return have; const src = this.set(k, v, 1), copy = (g: THREE.BufferGeometry) => { const q = new THREE.BufferGeometry(); q.setIndex(g.index); for (const [n, a] of Object.entries(g.attributes)) if (n !== 'aI') q.setAttribute(n, a as THREE.BufferAttribute); return q; }, s = { cap: 0, n: 0, near: 0, list: [], twigs: src.twigs } as unknown as Shade;
    for (const w of ['wood', 'leaf'] as const) { const o = s[w] = new THREE.InstancedMesh(copy(src[w].geometry), this.M[k][w], 1); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = true; o.customDepthMaterial = w === 'wood' ? this.M[k].woodD : this.M[k].leafD; const g = o.geometry; let half = false; if (w === 'leaf') g.setIndex(alternate(g.index!, src.twigs));
      o.onBeforeShadow = (_r, _o, _c, sc) => { const near = sc === SHADE.first; o.count = near ? s.near : s.n; if (w === 'wood' || near) return; const d = g.drawRange; if (d.count === Infinity) { half = true; g.setDrawRange(d.start, src.twigs - d.start + Math.floor((g.index!.count - src.twigs) / 12) * 6); } };
      o.onAfterShadow = () => { o.count = 0; if (half) { half = false; g.setDrawRange(g.drawRange.start, Infinity); } }; this.group.add(o); }
    this.shades.set(key, s); return s;
  }
  private cast(near: { t: T; L: number }[], reach: number) {
    for (const s of this.shades.values()) { s.list.length = 0; s.n = s.near = 0; } for (const { t, L } of near) { if (L > SHADE.far || (t.h < 1.6 && L > 110)) continue; this.shade(t.k, t.v).list.push([L, t]); }
    for (const [key, s] of this.shades) { const n = s.n = s.list.length, k = Number(key.split(',')[0]); s.wood.visible = s.leaf.visible = n > 0; if (!n) continue; s.list.sort((a, b) => a[0] - b[0]); s.near = s.list.findIndex(q => q[0] > reach); if (s.near < 0) s.near = n;
      if (n > s.cap) { s.cap = Math.max(n, 16, Math.ceil(s.cap * 1.7)); s.wood.instanceMatrix = s.leaf.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 16), 16); s.wood.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const i = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 4), 4); i.setUsage(THREE.DynamicDrawUsage); s.wood.geometry.setAttribute('aI', i); s.leaf.geometry.setAttribute('aI', i); }
      const M = s.wood.instanceMatrix, W = s.leaf.geometry.getAttribute('aI') as THREE.InstancedBufferAttribute; s.list.forEach(([, t], i) => { (M.array as Float32Array).set(t.m.elements, i * 16); (W.array as Float32Array).set(t.i, i * 4); }); for (const a of [M, W]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } leaves(s.leaf.geometry, k, s.twigs); }
  }
  /** Sort nearby trees into detail levels, skipping those far outside the view. */
  update(cam: THREE.PerspectiveCamera, force = false) {
    const c = cam.position, leafy = U.uLeaf.value > .15 || U.uBloomS.value > .1; if (leafy !== this.leafy) { this.leafy = leafy; this.dirty = true; } cam.getWorldDirection(this.look); if (!force && !this.dirty && c.distanceToSquared(this.last) < 9 && this.look.dot(this.dir) > .995) return; this.dirty = false; this.last.copy(c); this.dir.copy(this.look); const R = U.uMeshR.value;
    // Keep trees in view, plus nearby ones on the sun's side that can throw a shadow into view.
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.max(1, cam.aspect) * 1.12) + .12, cs = Math.cos(Math.min(3, half)), dx = this.look.x, dy = this.look.y, dz = this.look.z, su = U.uKey.value, sl = Math.min(90, 14 / Math.max(.12, su.y)), sh = Math.hypot(su.x, su.z) || 1; for (const s of this.sets.values()) { s.n = 0; s.list.length = 0; } const near: { D: number; t: T; d: number; L: number }[] = [];
    for (const q of this.tiles.values()) { if (Math.hypot(Math.max(0, Math.abs(q.x - c.x) - 125), Math.max(0, Math.abs(q.y - c.z) - 125)) > R.y) continue; for (const t of q.l) {
      const vx = t.x - c.x, vy = t.z + t.h * .5 - c.y, vz = t.y - c.z, L = Math.hypot(vx, vy, vz), D = L / this.scaleLod * (9 / Math.max(t.ref ? SMALL : 5, t.h)); if (t.ref && L > Math.min(R.x * Math.max(SMALL, t.h), R.y)) continue; const d = bush(t.k) ? (D < 42 ? 0 : D < 160 ? 1 : D < 420 ? 2 : -1) : D < 40 ? 0 : 1; if (d < 0) continue; const rad = t.h * .6 + t.c;
      const seen = (px: number, pz: number) => { const l = Math.hypot(px, vy, pz); return l < rad + 6 || (px * dx + vy * dy + pz * dz) + rad * 1.3 > cs * l; }; if (L > 25 && !seen(vx, vz) && !(L < 260 && (seen(vx - su.x / sh * sl, vz - su.z / sh * sl) || seen(vx - su.x / sh * sl * .5, vz - su.z / sh * sl * .5)))) continue; near.push({ D, t, d, L }); } }
    const f = SHADE.far, m = ((cam.near + f) / 2 + Math.sqrt(cam.near * f)) / 2; this.cast(near, m * 1.2 + sl);
    // Nearest first, so trees behind them are hidden before they are shaded.
    // In thick woods only the nearest get the finest shape, and fewer of them while the branches are bare.
    near.sort((a, b) => a.D - b.D); let fine = Math.round((this.leafy ? 48 : 30) * this.scaleLod); for (const { t, d } of near) this.set(t.k, t.v, d === 0 && fine-- <= 0 ? 1 : d).list.push(t); this.thick = fine < 0;
    for (const s of this.sets.values()) { const n = s.n = s.list.length; s.wood.visible = s.leaf.visible = n > 0; if (s.pre) s.pre.visible = n > 0 && this.pre && this.leafy; if (!n) continue; this.room(s, n); const M = s.wood.instanceMatrix.array as Float32Array, W = s.iw.array as Float32Array; s.list.forEach((t, i) => { M.set(t.m.elements, i * 16); W.set(t.i, i * 4); }); s.wood.count = s.leaf.count = n; if (s.pre) s.pre.count = n; for (const a of [s.wood.instanceMatrix, s.iw]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      leaves(s.leaf.geometry, s.k, s.twigs); }
  }
}
