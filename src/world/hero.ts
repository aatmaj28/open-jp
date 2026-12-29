// The visitor's own character: a drawn person, not a portrait of anyone. x is forward, y up, z to the right, in metres, 1.75 m tall.
import * as THREE from 'three';
import { surface } from '../engine/shared';
import { A, ANK, HIP, HZ, J, LO, LOOKS, shape, SHIN, st, THIGH, UP, type Look, type Season, type Shape } from './body';
export { dress, LOOKS, type Look, type Season } from './body';

const uC = { value: Array.from({ length: 7 }, () => new THREE.Color()) }, uFade = { value: 1 }, uKind = { value: new THREE.Vector4() };      // uKind: coat (0 none, 1 puffer, 2 long), 1 when cold, 1 when warm
const mat = surface(new THREE.MeshStandardMaterial(), { key: 'hero', noWeather: true, vpars: 'attribute float aM;varying float vM;varying vec3 vL;', vmain: 'vM=aM;vL=position;', pars: 'uniform vec3 uC[7];uniform float uFade;uniform vec4 uKind;varying float vM;varying vec3 vL;',
  surf: /* glsl */`if(uFade<.995&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>uFade)discard;
 int m=int(vM+.5);vec3 c=uC[m];sRough=.84;sPorous=.3;vec2 q=vec2(atan(vL.z,vL.x),vL.y);float px=max(fwidth(vL.y),.0004),az=abs(vL.z);
 if(m==0){sRough=.56;c*=.96+.08*vn(vL.xy*60.);if(vL.y>1.5&&vL.x>.02){
   vec2 e=vec2(az-.0325,vL.y-1.6405);float lid=smoothstep(1.+px*60.,1.-px*60.,length(e/vec2(.0142,.0078))),w=length(e/vec2(.0062,.0066));vec3 eye=mix(vec3(.72,.70,.66),mix(vec3(.10,.055,.03),vec3(.008),smoothstep(.62,.5,w)),smoothstep(1.08,.92,w));eye+=.7*smoothstep(.22,.1,length(e/vec2(.0062)-vec2(.35,.4)));c=mix(c,eye,lid);sRough=mix(sRough,.12,lid);
   float lash=smoothstep(.0022+px,.0008,abs(e.y-.0068+e.x*e.x*22.))*step(abs(e.x),.0150);c=mix(c,vec3(.02,.012,.01),.85*lash);
   float br=smoothstep(.0036+px,.0014,abs(e.y-.0205-.0022*cos(e.x*110.)+.0015))*smoothstep(.0205,.0165,abs(e.x-.001));c=mix(c,uC[1]*.55,.82*br);
   float lip=smoothstep(1.15,.85,length((vL.zy-vec2(0.,1.5735))/vec2(.0225,.0088)));c=mix(c,c*vec3(.78,.46,.44),.8*lip);c=mix(c,vec3(.10,.03,.025),.75*smoothstep(.0012+px,.0004,abs(vL.y-1.5728-vL.z*vL.z*7.))*step(az,.019));
   c=mix(c,c*vec3(1.05,.80,.74),.35*smoothstep(.030,.008,length(vec2(az-.043,vL.y-1.606))));}
  if(az<.12)c*=1.-.30*smoothstep(1.558,1.52,vL.y)*step(1.4,vL.y);if(vL.y<1.0&&vL.y>.8&&az>.4)c*=.96;}
 else if(m==1){float s=vn(vec2(atan(vL.z,vL.x+.01)*34.,vL.y*11.));c*=.55+.8*s;sRough=.70+.2*step(.5,uKind.w);}
 else if(m==2){float arm=smoothstep(.17,.21,az)*step(.8,vL.y);
  if(uKind.x>.5&&uKind.x<1.5){sRough=.42;c*=.93+.1*vn(vL.xy*30.);if(vL.x>0.&&arm<.5){float z=smoothstep(.0058,.0036,az);c=mix(c,vec3(.05),z);sRough=mix(sRough,.3,z);}}
  else if(uKind.x>1.5){float t=vn(vL.zy*vec2(420.,150.)+vL.x*200.);c*=.80+.36*t;sRough=.95;if(vL.x>0.&&arm<.5){c*=1.-.45*smoothstep(.0035,.0015,abs(vL.z-.012))*step(vL.y,1.36);vec2 b=vec2(vL.z-.032,mod(vL.y-.66,.115)-.0575);float r=length(b);if(vL.y>.80&&vL.y<1.32)c=mix(c,vec3(.03),smoothstep(.0095+px,.0085,r));}if(vL.x>0.)c*=1.-.35*smoothstep(.004,.002,abs(vL.y-.86-.12*(az-.10)))*step(.075,az)*step(az,.165);}
  else{float k=vn(vL.xy*vec2(330.,240.)+vL.z*300.);c*=.93+.10*k;c*=.95+.08*vn(vL.yz*vec2(16.,9.)+vL.x*8.);sRough=.9;if(uKind.z<.5){float rib=.5+.5*sin(q.x*150.);float h=smoothstep(.925,.92,vL.y);c*=1.-.22*h*rib;if(vL.x>.06&&arm<.5){float y=vL.y-1.0,e=abs(max(abs(vL.z)-.085+max(0.,y)*.55,abs(y)-.075));c*=1.-.4*smoothstep(.004,.0015,e);}}else{c*=1.-.3*smoothstep(.004,.002,abs(vL.y-.892));}}}
 else if(m==3){float t=sin((vL.y*2.+vL.z*1.2+vL.x)*900.)*fadeTo(.007,vL.xy);c*=.90+.05*t+.14*vn(vL.yz*vec2(9.,34.));c*=1.+.22*smoothstep(.09,.0,abs(vL.y-.52))*step(0.,vL.x);c*=1.-.35*smoothstep(.0035,.0012,abs(vL.x+.004))*step(.12,az)*step(vL.y,.98);sRough=.93;}
 else if(m==4){float s=smoothstep(.0350,.0325,vL.y-max(0.,vL.x-.11)*max(0.,vL.x-.11)*1.9);vec3 sole=uKind.y>.5?vec3(.035,.03,.027):vec3(.72,.71,.68);float lace=step(.03,vL.x)*step(vL.x,.115)*step(abs(az-.101),.017)*smoothstep(.35,.6,abs(fract(vL.x*62.)-.5)*2.);c=mix(c,uKind.y>.5?vec3(.25,.17,.09):vec3(.78),lace*(1.-s)*step(.05,vL.y));c=mix(c,sole,s);sRough=mix(.6,.85,s);}
 else if(m==5){if(vL.y>1.6){float r=.5+.5*sin(atan(vL.z,vL.x+.012)*56.);c*=.72+.40*r;}else c*=.82+.30*(.5+.5*sin(vL.y*230.+vL.z*90.));if(uKind.y>.5&&vL.y<1.05)c=mix(vec3(.028,.027,.03),c,.18);sRough=.95;}
 else{c*=.86+.2*vn(vL.yz*vec2(200.,200.));float z=abs(vL.y-1.305+.25*vL.z*vL.z);if(vL.x<-.12)c=mix(c,vec3(.03),smoothstep(.005,.003,z)*step(az,.115));sRough=.72;}
 c*=c;sAlb=mix(vec3(dot(c,vec3(.3,.6,.1))),c,m==0?.86:.80)*(m==0?.92:.80);sAO=mix(.74,1.,smoothstep(0.,.9,vL.y));sPlow=1.;` });
mat.userData.uniforms = { uC, uFade, uKind };

/** The shape on its bones, ready to draw. */
function sew(s: Shape) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.n, 3)); g.setAttribute('aM', new THREE.BufferAttribute(s.m, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(s.bi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(s.bw, 4)); g.setIndex(new THREE.BufferAttribute(s.ix, 1)); return g;
}

/** Everything the character needs to know about the moment. */
export interface Pose { x: number; y: number; z: number; vx: number; vz: number; /** Which way the body faces, as a turn about the vertical. */ face: number; /** Where the eyes look, compared with the body: around and up. */ look: number; up: number }
interface Foot { q: number; down: boolean; P: THREE.Vector3; yaw: number; slope: number; A: THREE.Vector3; from: THREE.Vector3; tip: number; pitch: number; to: THREE.Vector3; toYaw: number; toSlope: number; w: number; u: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

// A soft darkening where the soles meet the ground, which the sun's shadow map is too coarse to show.
const ground = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uFade }, vertexShader: 'varying vec2 u;varying float k;void main(){u=position.xz*2.;vec4 w=instanceMatrix*vec4(position,1.);k=instanceColor.r;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'uniform float uFade;varying vec2 u;varying float k;void main(){float d=length(u);float a=k*uFade*pow(max(0.,1.-d),1.4);gl_FragColor=vec4(vec3(1.-a),1.);}' });
export class Hero {
  group = new THREE.Group(); mesh: THREE.SkinnedMesh | null = null; private key = ''; private bones = J.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); private skel = new THREE.Skeleton(this.bones, J.map(j => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2]))); private made = new Map<string, THREE.BufferGeometry>(); coarse = 1;
  private shade = (() => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ground, 3); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(9), 3); m.frustumCulled = false; m.renderOrder = 8; this.group.add(m); return m; })();
  look: Look = LOOKS[0]; season: Season = 'warm'; /** Changes as the character moves, so that shadows are drawn anew. */ stir = 0;
  private feet: Foot[] = [-1, 1].map(q => ({ q, down: true, P: V(), yaw: 0, slope: 0, A: V(), from: V(), tip: 0, pitch: 0, to: V(), toYaw: 0, toSlope: 0, w: 0, u: 0 })); private ph = 0; private base = 0; private low = 0; private going = false; private lean = 0; private roll = 0; private pv = V(); private pf = 0; private t = 0; private sw = [0, 0]; private gaze = [0, 0]; private bend = 0; private run = 0; private hush = 0;
  /** floor: the height to stand on below a given height. */
  constructor(private floor: (x: number, z: number, under: number) => number) {}
  set fade(v: number) { uFade.value = v; if (this.mesh) this.mesh.visible = v > .02; } get fade() { return uFade.value; }
  private hand: Worker | null = null; private asked = new Set<string>(); private name(L: Look, S: Season) { return `${L.id} ${S} ${this.coarse}`; }
  private keepOf(key: string, s: Shape) { const g = sew(s); this.made.set(key, g); if (this.made.size > 4) for (const [k, old] of this.made) if (k !== key && k !== this.key && old !== this.mesh?.geometry) { this.made.delete(k); old.dispose(); break; } return g; }
  /** Have the clothes of a look for a season made in the background. */
  ready(L: Look, S: Season) {
    const key = this.name(L, S); if (this.made.has(key) || this.asked.has(key)) return; this.asked.add(key);
    if (!this.hand) { this.hand = new Worker(new URL('./tailor.ts', import.meta.url), { type: 'module' }); this.hand.onmessage = e => { const { key, s } = e.data as { key: string; s: Shape }; this.asked.delete(key); if (!this.made.has(key)) this.keepOf(key, s); if (key === this.key) this.don(); }; this.hand.onerror = () => { this.hand = null; const L = this.look, S = this.season; this.asked.clear(); if (this.key && !this.made.has(this.key)) { this.keepOf(this.key, shape(L, S, this.coarse)); this.don(); } }; }
    this.hand.postMessage({ key, id: L.id, season: S, coarse: this.coarse });
  }
  /** Put on the clothes of a look for a season. Someone who is dressed keeps the old ones on until the new ones are made. */
  wear(L: Look, S: Season) {
    this.look = L; this.season = S; const key = this.name(L, S); if (key === this.key) return; this.key = key; if (this.made.has(key)) this.don(); else if (this.mesh) this.ready(L, S); else { this.keepOf(key, shape(L, S, this.coarse)); this.don(); }
  }
  private don() {
    const L = this.look, S = this.season, g = this.made.get(this.key)!;
    if (!this.mesh) { const m = this.mesh = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.bind(this.skel, new THREE.Matrix4()); this.group.add(m); } else this.mesh.geometry = g; const c = L[S], pack = new THREE.Color().setStyle(L.id === 'slate' ? '#3c3a36' : '#3d4a56', THREE.LinearSRGBColorSpace); [L.skin, L.hair, c[0], c[1], c[2], c[3]].forEach((h, i) => uC.value[i].setStyle('#' + h, THREE.LinearSRGBColorSpace)); uC.value[6].copy(pack); uKind.value.set(S === 'cold' ? L.coat === 'puffer' ? 1 : 2 : 0, S === 'cold' ? 1 : 0, S === 'warm' ? 1 : 0, L.cut === 'curls' ? 1 : 0); this.stir += 9;
  }
  /** Stand still at a spot, with both feet under the body. */
  put(p: Pose) { this.base = p.y; this.low = 0; this.going = false; this.ph = .1; this.pf = p.face; this.pv.set(0, 0, 0); this.lean = this.roll = this.run = 0; for (const f of this.feet) { const h = this.home(f, p); f.P.copy(h.p); f.yaw = h.yaw; f.slope = h.slope; f.down = true; f.u = .3; } this.step(p, 0); }
  private home(f: Foot, p: Pose) { const c = Math.cos(p.face), s = Math.sin(p.face), w = .098, a = f.q < 0 ? .03 : -.03; return this.tread(p.x - s * a + c * f.q * w, p.z - c * a - s * f.q * w, p.face - f.q * .13, p.y); }
  /** A place for a foot near x, z. On stairs it moves to where the whole sole rests on one step. */
  private tread(x: number, z: number, yaw: number, y: number) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), top = y + .62, h = (d: number) => this.floor(x + fx * d, z + fz * d, top); let a = h(-.05), b = h(.15), m = h(.04), d = 0; if (Math.abs(b - a) > .07) for (const k of [.10, -.10, .16, -.16]) { const a2 = h(k - .05), b2 = h(k + .15); if (Math.abs(b2 - a2) < .05) { d = k; a = a2; b = b2; m = h(k + .04); break; } }
    let g = Math.max(a, m, b); if (Math.abs(b - a) < .09) g = Math.max(a + (b - a) * .25, m - .02); if (g < y - .7) g = y; return { p: V(x + fx * d, g, z + fz * d), yaw, slope: Math.abs(b - a) < .09 ? Math.atan2(b - a, .20) : 0 };
  }
  /** Where the ankle is while the sole rests on the ground: first on the heel, then flat, then on the ball of the foot. */
  private rest(f: Foot, up: number) { const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw), s = f.slope; let x: number, y: number; if (up >= 0) { const c = Math.cos(up), n = Math.sin(up); x = -.06 + .06 * c - ANK * n; y = .06 * n + ANK * c; } else { const c = Math.cos(-up), n = Math.sin(-up); x = .125 - .125 * c + ANK * n; y = .125 * n + ANK * c; } const c = Math.cos(s), n = Math.sin(s); f.A.set(f.P.x + fx * (x * c - y * n), f.P.y + x * n + y * c, f.P.z + fz * (x * c - y * n)); f.pitch = up + s; f.tip = up < 0 ? -up : 0; }
  private M = new THREE.Matrix4(); private Q = J.map(() => new THREE.Quaternion()); private X = V(); private Y = V(); private Z = V(); private q1 = new THREE.Quaternion(); private e = new THREE.Euler();
  private set(i: number, p: THREE.Vector3, q: THREE.Quaternion) { this.Q[i].copy(q); this.bones[i].matrixWorld.compose(p, q, ONE); }
  /** A turn that lays the rest direction (down, or along the arm) onto d, with the front toward f. */
  private along(d: THREE.Vector3, f: THREE.Vector3, tilt: number, out: THREE.Quaternion) { const { X, Y, Z, M } = this; Y.copy(d).negate(); X.copy(f).addScaledVector(Y, -f.dot(Y)).normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); out.setFromRotationMatrix(M); if (tilt) out.multiply(this.q1.setFromAxisAngle(XA, tilt)); return out; }
  /** Move on by dt seconds. */
  step(p: Pose, dt: number) {
    const v = Math.hypot(p.vx, p.vz), F = this.feet, run = this.run += (st(2.7, 3.9, v) - this.run) * (1 - Math.exp(-dt * 9)), ease = (k: number) => 1 - Math.exp(-dt * k), step = mix(.36 + .272 * v, .34 + .278 * v, run), duty = mix(mix(.68, .595, st(.6, 2, v)), mix(.36, .285, st(3.5, 6, v)), run), go = v > (this.going ? .10 : .16), dx = v > .01 ? p.vx / v : -Math.sin(p.face), dz = v > .01 ? p.vz / v : -Math.cos(p.face); this.t += dt; const cy = Math.cos(p.face), sy = Math.sin(p.face), w = mix(.080, .045, run) * mix(1.15, 1, st(0, 1.2, v));
    if (go && !this.going) { const far = (f: Foot) => (f.P.x - p.x) * dx + (f.P.z - p.z) * dz, k = far(F[0]) < far(F[1]) ? 0 : 1; this.ph = k ? duty - .5 : duty - .001; if (F[k].down) F[k].u = 1; } this.going = go;
    const ph0 = this.ph; if (go) this.ph = (this.ph + v * dt / (2 * step)) % 1;
    F.forEach((f, i) => {
      const at = (this.ph + i * .5) % 1, was = (ph0 + i * .5) % 1;
      if (f.down) { if (go) { f.u = at < duty ? at / duty : 1; const far = Math.hypot(f.P.x - p.x, f.P.z - p.z); if (at >= duty || far > mix(.80, .92, run)) this.lift(f); } else { f.u += (.3 - f.u) * ease(12); const h = this.home(f, p), o = F[1 - i], off = Math.hypot(h.p.x - f.P.x, h.p.z - f.P.z), turn = Math.abs(wrap(h.yaw - f.yaw)); if (o.down && this.hush <= 0 && (off > .075 || turn > .42) && off + turn * .2 >= Math.hypot(this.home(o, p).p.x - o.P.x, this.home(o, p).p.z - o.P.z) + Math.abs(wrap(this.home(o, p).yaw - o.yaw)) * .2) { this.lift(f); this.hush = .05; } } }
      if (!f.down) {
        if (go) { const left = at < duty && was >= duty ? 0 : at >= duty ? 1 - at : 0, d = (left + mix(.40, .34, run) * duty) * 2 * step, yaw = Math.atan2(-dx, -dz) - f.q * mix(.10, .03, run), k = Math.abs(wrap(yaw - p.face)) > 1.6 ? p.face : yaw, t = this.tread(p.x + dx * d + cy * f.q * w, p.z + dz * d - sy * f.q * w, k, this.base); f.to.copy(t.p); f.toYaw = t.yaw; f.toSlope = t.slope; f.w = Math.max(f.w, at >= duty ? (at - duty) / (1 - duty) : 1); }
        else { const h = this.home(f, p); f.to.lerp(h.p, ease(18)); f.toYaw += wrap(h.yaw - f.toYaw) * ease(18); f.toSlope = h.slope; f.w += dt / .27; }
        const u = Math.min(1, f.w), far = Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z), a0 = this.strike(v, run); if (u >= 1) { f.P.copy(f.to); f.yaw = f.toYaw; f.slope = f.toSlope; f.down = true; f.u = go ? 0 : .3; f.w = 0; this.hush = .04; }
        else { const e = u * u * (3 - 2 * u), hi = Math.max(0, f.to.y - (f.from.y - ANK)), arc = mix(.028 + .05 * st(0, .5, far), .33 * st(2.6, 5.5, v) + .08, run) * Math.sin(Math.PI * Math.pow(u, mix(.8, .72, run))) + hi * .55 * Math.sin(Math.PI * Math.pow(u, .55)), ay = f.to.y + ANK + .05 * Math.max(0, a0); f.A.set(mix(f.from.x, f.to.x, e), mix(f.from.y, ay, e) + arc, mix(f.from.z, f.to.z, e)); const g = this.floor(f.A.x, f.A.z, f.A.y + .4) + ANK + .012; if (f.A.y < g) f.A.y = g; f.yaw += wrap(f.toYaw - f.yaw) * ease(16); const p0 = f.slope; f.pitch = u < .5 ? mix(p0, mix(-.28, -.85, run) * st(.1, .5, far), st(0, .5, u)) : mix(mix(-.28, -.85, run) * st(.1, .5, far), a0 + f.toSlope, st(.5, 1, u)); f.tip *= 1 - ease(20); }
      }
      if (f.down) { const a0 = this.strike(v, run), h0 = mix(.50, .34, run), k = go ? 1 : 0, u = f.u, up = u < .16 ? a0 * (1 - u / .16) : u > h0 ? -Math.pow((u - h0) / (1 - h0), 1.6) * mix(.95 * st(.3, 1.6, v), 1.12, run) : 0; this.rest(f, go || u > .4 ? up : up * k); }
    }); this.hush -= dt;
    // The body rides on the feet: its height follows the ground under them, and it never sits higher than the standing leg can reach.
    { let s = 0, q = 0; for (const f of F) { const h = f.down ? f.P.y : f.to.y, k = f.down ? 1 - .8 * st(.6, 1, f.u) : .2 + .8 * st(.2, 1, f.w); s += h * k; q += k; } let h = s / q; if (Math.abs(h - p.y) > .45) h = p.y; this.base += (h - this.base) * (dt ? ease(13) : 1); }
    const acc = dt ? V((p.vx - this.pv.x) / dt, 0, (p.vz - this.pv.z) / dt) : V(), fwd = V(-sy, 0, -cy), right = V(cy, 0, -sy), om = dt ? wrap(p.face - this.pf) / dt : 0; this.pv.set(p.vx, 0, p.vz); this.pf = p.face; this.lean += (clamp(acc.dot(fwd) * .022, -.16, .20) + mix(.03 + .025 * v, .15 + .01 * v, run) * (go ? 1 : .2) - this.lean) * ease(7); this.roll += (clamp(-om * v * .035, -.20, .20) - this.roll) * ease(6);
    const c2 = Math.cos((this.ph * 2 - .5 * duty * 2) * Math.PI * 2), amp = go ? mix(.017 * st(.2, 1.6, v), -.036, run) : 0, idle = Math.sin(this.t * 1.55), sway = go ? 0 : Math.sin(this.t * .42) * .014, drop = mix(.010 + .018 * st(.2, 2, v), .070, run); let y = this.base + .96 - drop + amp * c2 + (go ? 0 : -.002 + .002 * idle), side = go ? -Math.cos((this.ph - duty / 2) * Math.PI * 2) * mix(.022, .010, run) : sway;
    { let over = 0; for (const f of F) { if (!f.down) continue; const hx = p.x + right.x * (f.q * HZ + side) - f.A.x, hz = p.z + right.z * (f.q * HZ + side) - f.A.z, d2 = hx * hx + hz * hz, most = f.A.y + Math.sqrt(Math.max(.01, .834 * .834 - d2)) + .035; over = Math.max(over, y - most); } this.low += (over - this.low) * (over > this.low ? (dt ? ease(40) : 1) : ease(9)); y -= Math.max(this.low, over); }
    // Pelvis and back. The hips turn with the stride and the shoulders turn against them.
    const sn = go ? Math.sin((this.ph + .25 - duty / 2) * Math.PI * 2) : 0, twist = sn * mix(.10, .14, run) * st(.2, 1.8, v), list = go ? Math.cos((this.ph - duty / 2) * Math.PI * 2) * mix(.045, .05, run) * st(.2, 1.6, v) : -sway * 1.6, yaw = p.face + Math.PI / 2, P = V(p.x + right.x * side - fwd.x * .0, y, p.z + right.z * side), q = new THREE.Quaternion(), qy = new THREE.Quaternion().setFromAxisAngle(YA, yaw);
    const spin = (a: number, r: number, l: number) => new THREE.Quaternion().setFromEuler(this.e.set(r, a, -l, 'YXZ')); q.copy(qy).multiply(spin(-twist, list + this.roll * .5, this.lean * .55)); this.set(0, P, q); const joint = (i: number, k: number) => V(J[k][0] - J[i][0], J[k][1] - J[i][1], J[k][2] - J[i][2]).applyQuaternion(this.Q[i]).add(this.at(i));
    const breath = go ? 0 : idle * .012; q.copy(qy).multiply(spin(-twist * .2, -list * .2 + this.roll * .7, this.lean * .85)); this.set(1, joint(0, 1), q); q.copy(qy).multiply(spin(twist * 1.05, -list * .5 + this.roll, this.lean + breath + .015 + .04 * run)); this.set(2, joint(1, 2), q);
    const wander = go ? 0 : .16 * Math.sin(this.t * .31) * st(.2, .9, Math.sin(this.t * .13 + 1)); this.gaze[0] += (clamp(p.look, -1.15, 1.15) + wander - this.gaze[0]) * ease(6); this.gaze[1] += (clamp(p.up, -.45, .5) - this.gaze[1]) * ease(6); q.copy(qy).multiply(spin(this.gaze[0] * .45 + twist * .3, this.roll * .5, this.lean * .55 + .06 - this.gaze[1] * .4)); this.set(3, joint(2, 3), q); q.copy(qy).multiply(spin(this.gaze[0], this.roll * .15, -this.gaze[1] * .9 + .02)); this.set(4, joint(3, 4), q);
    // Legs: two bones that reach from the hip to the ankle, with the knee toward the front.
    F.forEach((f, i) => { const o = 11 + i * 4, H = joint(0, o), d = f.A.clone().sub(H), L = Math.min(d.length(), THIGH + SHIN - .0008), n = d.clone().normalize(), kf = V(-Math.sin(mixA(p.face, f.yaw, .5)), .12, -Math.cos(mixA(p.face, f.yaw, .5))).addScaledVector(right, f.q * .05), x = (THIGH * THIGH - SHIN * SHIN + L * L) / (2 * L), hgt = Math.sqrt(Math.max(0, THIGH * THIGH - x * x)); kf.addScaledVector(n, -kf.dot(n)).normalize(); const K = H.clone().addScaledVector(n, x).addScaledVector(kf, hgt), D = K.clone().sub(H).normalize(); this.along(D, kf, 0, q); this.set(o, H, q); D.copy(f.A).sub(K).normalize(); this.along(D, kf, 0, q); this.set(o + 1, K, q); const a = K.clone().addScaledVector(D, SHIN); f.A.copy(a); q.setFromAxisAngle(YA, f.yaw + Math.PI / 2).multiply(this.q1.setFromAxisAngle(ZA, f.pitch)); this.set(o + 2, a, q); q.multiply(this.q1.setFromAxisAngle(ZA, f.tip)); this.set(o + 3, joint(o + 2, o + 3), q); });
    // Arms swing with the opposite leg. Running folds them at the elbow.
    F.forEach((f, i) => {
      const other = F[1 - i], fore = clamp(((other.A.x - P.x) * fwd.x + (other.A.z - P.z) * fwd.z) / Math.max(.5, step * .62), -1.1, 1.1), k = st(.15, 1.5, v), o = 5 + i * 3, thick = this.season === 'cold' ? .06 : 0; this.sw[i] += ((go ? fore : 0) - this.sw[i]) * ease(14); const s = this.sw[i], a = s * mix(.42 * k, .78, run) + mix(.03, -.16, run) + (go ? 0 : .012 * idle), b = mix(.13, .16, run) + thick, el = mix(.20 + .10 * k + .20 * k * Math.max(0, s), 1.62 - .22 * s, run) + (go ? 0 : .05), S = joint(2, o), u = V(Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), f.q * Math.sin(b)), l = V(Math.sin(a + el), -Math.cos(a + el), -f.q * mix(.02, .30, run) + f.q * .06).normalize(), e = V(Math.cos(a), Math.sin(a), 0), e2 = V(Math.cos(a + el), Math.sin(a + el), 0); const C = this.Q[2]; u.applyQuaternion(C); l.applyQuaternion(C); e.applyQuaternion(C); e2.applyQuaternion(C);
      this.along(u, e, f.q * A, q); this.set(o, S, q); const E = S.clone().addScaledVector(u, UP); this.along(l, e2, f.q * A, q); this.set(o + 1, E, q); const W = E.clone().addScaledVector(l, LO), h = l.clone().addScaledVector(e2, .12 + .15 * run).normalize(); this.along(h, e2, f.q * A, q); this.set(o + 2, W, q);
    });
    F.forEach((f, i) => { const up = f.down ? Math.max(0, -f.pitch + f.slope) * .10 : f.A.y - ANK - this.base + .02, k = .62 * (1 - st(.0, .22, up)); this.M.compose(V(f.A.x - Math.sin(f.yaw) * .05, (f.down ? f.P.y : this.base) + .012, f.A.z - Math.cos(f.yaw) * .05), this.q1.setFromEuler(this.e.set(0, f.yaw + Math.PI / 2, f.down ? f.slope : 0, 'YXZ')), V(.46, 1, .27)); this.shade.setMatrixAt(i, this.M); this.shade.instanceColor!.setX(i, k); }); this.M.compose(V(p.x, this.base + .014, p.z), qy, V(1.25, 1, 1.05)); this.shade.setMatrixAt(2, this.M); this.shade.instanceColor!.setX(2, .30); this.shade.instanceMatrix.needsUpdate = this.shade.instanceColor!.needsUpdate = true;
    if (dt) this.stir += v * dt * 7 + (F.some(f => !f.down) ? .02 : .0006);
  }
  private at(i: number) { return new THREE.Vector3().setFromMatrixPosition(this.bones[i].matrixWorld); }
  /** How far the toes point up as the heel comes down. */
  private strike(v: number, run: number) { return mix(.30 * st(.4, 1.8, v), .10, run); }
  private lift(f: Foot) { f.down = false; f.w = 0; f.from.copy(f.A); f.to.copy(f.P); f.toYaw = f.yaw; f.slope = f.pitch; f.toSlope = 0; }
  /** Whether each sole rests on the ground, and the point of it that must not move. Used by the tests. */
  get soles() { return this.feet.map(f => ({ down: f.down, x: f.P.x, y: f.P.y, z: f.P.z, u: f.u, ankle: f.A.toArray(), toe: this.at(f.q < 0 ? 14 : 18).toArray(), pitch: f.pitch })); }
  /** Height of the eyes. */
  get eyes() { return this.at(4).y + .105; } get chest() { return this.at(2); }
}
const ONE = V(1, 1, 1), XA = V(1, 0, 0), YA = V(0, 1, 0), ZA = V(0, 0, 1), mixA = (a: number, b: number, t: number) => a + wrap(b - a) * t;
