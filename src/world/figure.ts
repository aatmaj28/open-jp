// The simulated people: one body and one bicycle, posed in the vertex shader. x is forward, y up, z to the right, in metres, for someone 1.75 m tall.
// Nobody here is real. The places they walk are recorded, the people are drawn.
import * as THREE from 'three';
import { surface } from '../engine/shared';

type Ring = [y: number, x: number, z: number, fore: number, side: number];
/** What a point belongs to: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 head, 6 back pack, 7 wheel in front, 8 wheel behind, 9 cranks, 10 the rest of the bicycle. */
const P = { body: 0, legL: 1, legR: 2, armL: 3, armR: 4, head: 5, pack: 6, front: 7, back: 8, crank: 9, frame: 10 };
/** What it is made of: 0 top, 1 trousers, 2 skin, 3 hair, 4 shoe, 5 bag, 6 rubber, 7 painted metal, 8 bare metal. */
const M = { top: 0, legs: 1, skin: 2, hair: 3, shoe: 4, bag: 5, rubber: 6, paint: 7, metal: 8 };

class Shape {
  p: number[] = []; n: number[] = []; b: number[] = []; i: number[] = []; get at() { return this.p.length / 3; }
  v(x: number, y: number, z: number, part: number, mat: number, hem = 0) { this.p.push(x, y, z); this.n.push(0, 0, 0); this.b.push(part, mat, hem, 0); return this.at - 1; }
  /** A tube through rings that lie flat. low(angle) may raise the first ring, as hair does over the face. */
  loft(R: Ring[], seg: number, part: number, mat: number | ((k: number) => number), ends = [true, true], low?: (a: number) => number, hem = 0) {
    const a0 = this.at, m = (k: number) => typeof mat === 'number' ? mat : mat(k); R.forEach(([y, x, z, f, s], k) => { for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, y0 = low ? low(a) : y, t = low ? k / (R.length - 1) : 0, yy = low ? Math.max(y, y0) * (1 - t) + y * t : y; if (low && y < y0) { const q = R.findIndex(r => r[0] >= yy), hi = R[Math.max(1, q)], lo = R[Math.max(1, q) - 1], u = (yy - lo[0]) / (hi[0] - lo[0] || 1), F = lo[3] + (hi[3] - lo[3]) * u, S = lo[4] + (hi[4] - lo[4]) * u, X = lo[1] + (hi[1] - lo[1]) * u; this.v(X + Math.cos(a) * F, yy, z + Math.sin(a) * S, part, m(k), k === 0 ? hem : 0); } else this.v(x + Math.cos(a) * f, y, z + Math.sin(a) * s, part, m(k), k === 0 ? hem : 0); } });
    for (let k = 0; k + 1 < R.length; k++) for (let j = 0; j < seg; j++) { const q = (j + 1) % seg, a = a0 + k * seg + j, b = a0 + k * seg + q, c = a + seg, d = b + seg; if (R[k + 1][0] > R[k][0]) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c); }
    for (const e of [0, 1]) if (ends[e]) { const k = e ? R.length - 1 : 0, [y, x, z] = R[k], up = (R[R.length - 1][0] > R[0][0]) === !!e, c = this.v(x, y + (up ? .004 : -.004), z, part, m(k)); for (let j = 0; j < seg; j++) { const a = a0 + k * seg + j, b = a0 + k * seg + (j + 1) % seg; if (up) this.i.push(c, b, a); else this.i.push(c, a, b); } }
  }
  /** A round bar between two points. */
  bar(a: number[], b: number[], r: number, part: number, mat: number, seg = 5) { const A = new THREE.Vector3(...a as [number, number, number]), B = new THREE.Vector3(...b as [number, number, number]), d = B.clone().sub(A).normalize(), u = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), w = d.clone().cross(u), o = this.at; for (const q of [A, B]) for (let j = 0; j < seg; j++) { const t = j / seg * Math.PI * 2; this.v(q.x + (u.x * Math.cos(t) + w.x * Math.sin(t)) * r, q.y + (u.y * Math.cos(t) + w.y * Math.sin(t)) * r, q.z + (u.z * Math.cos(t) + w.z * Math.sin(t)) * r, part, mat); } for (let j = 0; j < seg; j++) { const q = (j + 1) % seg; this.i.push(o + j, o + q, o + seg + j, o + q, o + seg + q, o + seg + j); } }
  /** A tire: a ring that stands along the way of travel. */
  tire(x: number, y: number, r: number, t: number, seg: number, part: number) { const o = this.at, k = 5; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; for (let j = 0; j < k; j++) { const b = j / k * Math.PI * 2, R = r + Math.cos(b) * t; this.v(x + Math.cos(a) * R, y + Math.sin(a) * R, Math.sin(b) * t, part, M.rubber); } } for (let i = 0; i < seg; i++) for (let j = 0; j < k; j++) { const a = o + i * k + j, b = o + i * k + (j + 1) % k, c = o + (i + 1) % seg * k + j, d = o + (i + 1) % seg * k + (j + 1) % k; this.i.push(a, b, c, b, d, c); } }
  done() { const { p, n, i } = this; for (let k = 0; k < i.length; k += 3) { const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3], u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const s of [a, b, c]) for (let e = 0; e < 3; e++) n[s + e] += q[e]; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; } g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aB', new THREE.Uint8BufferAttribute(this.b, 4)); g.setIndex(i); return g; }
}

/** fine: for people a few steps away. The other one has a third of the triangles. */
export function body(fine: boolean) {
  const S = new Shape(), s = fine ? 14 : 7, l = fine ? 10 : 5, thin = <T,>(a: T[], keep: number[]) => fine ? a : keep.map(k => a[k]);
  // Body from the hem of the shirt to the neck.
  S.loft(thin<Ring>([[.84, -.012, 0, .122, .170], [.92, -.012, 0, .124, .172], [1.02, -.004, 0, .108, .150], [1.12, .004, 0, .106, .146], [1.24, .006, 0, .118, .166], [1.33, .002, 0, .118, .186], [1.385, -.006, 0, .106, .196], [1.430, -.012, 0, .084, .160], [1.462, -.012, 0, .068, .100]], [0, 2, 4, 6, 8]), s, P.body, M.top, [true, false], undefined, 1);
  S.loft([[1.44, -.012, 0, .058, .060], [1.50, -.002, 0, .052, .053], [1.56, .004, 0, .050, .052]], fine ? 10 : 5, P.head, M.skin, [false, false]);
  const head: Ring[] = [[1.518, .040, 0, .036, .030], [1.532, .030, 0, .055, .046], [1.560, .016, 0, .074, .060], [1.600, .006, 0, .087, .070], [1.640, 0, 0, .094, .075], [1.680, -.004, 0, .096, .076], [1.715, -.006, 0, .086, .068], [1.742, -.008, 0, .060, .048], [1.756, -.008, 0, .024, .020]];
  S.loft(thin(head, [0, 2, 4, 6, 8]), fine ? 14 : 7, P.head, M.skin); if (fine) { S.loft([[1.598, .088, 0, .016, .016], [1.612, .096, 0, .016, .013], [1.650, .086, 0, .010, .008]], 6, P.head, M.skin); for (const z of [-1, 1]) S.loft([[1.600, -.004, z * .072, .010, .006], [1.625, -.006, z * .078, .018, .008], [1.655, -.008, z * .076, .012, .006]], 6, P.head, M.skin); }
  // Hair: a shell over the head that leaves the face free. The hem at the back can fall to the shoulders.
  const H = head.slice(2).map(([y, x, z, f, d]): Ring => [y + (y > 1.7 ? .020 : 0), x - .010, z, f + (y > 1.7 ? .022 : .013), d + (y > 1.7 ? .022 : .012)]); S.loft(thin(H, [0, 2, 4, 6]), fine ? 16 : 7, P.head, M.hair, [false, true], a => { const c = Math.cos(a), w = fine ? .006 * Math.sin(a * 5 + 1) + .004 * Math.sin(a * 9) : 0; return w + (c > .35 ? 1.60 + .105 * Math.min(1, (c - .35) / .3) : c > -.1 ? 1.585 + .015 * (c + .1) / .45 : 1.555 + .03 * (c + 1) / .9); }, 1);
  for (const q of [-1, 1]) {      // left is -z
    const leg = q < 0 ? P.legL : P.legR, arm = q < 0 ? P.armL : P.armR, z = q * .092;
    S.loft(thin<Ring>([[.075, -.012, z, .044, .040], [.12, -.012, z, .050, .044], [.24, -.018, z, .062, .054], [.36, -.014, z, .066, .058], [.47, .002, z, .062, .058], [.54, .006, z, .066, .062], [.66, .004, z, .079, .074], [.80, -.004, z, .088, .079], [.93, -.010, z * .9, .086, .076]], [0, 2, 4, 6, 8]), l, leg, M.legs, [false, true]);
    S.loft(fine ? [[.0, .052, z, .128, .040], [.018, .052, z, .136, .046], [.045, .046, z, .128, .045], [.075, .016, z, .086, .040], [.105, -.010, z, .050, .038]] : [[.0, .052, z, .134, .044], [.05, .046, z, .126, .044], [.10, -.008, z, .052, .038]], fine ? 12 : 6, leg, M.shoe, [true, false]);
    const w = (y: number) => q * (.206 + (1.40 - y) * .085); S.loft(thin<Ring>([[.905, .012, w(.905), .030, .024], [.95, .010, w(.95), .034, .030], [1.05, .004, w(1.05), .042, .038], [1.13, 0, w(1.13), .044, .042], [1.25, -.004, w(1.25), .050, .048], [1.34, -.008, q * .200, .060, .052], [1.385, -.010, q * .186, .060, .052], [1.420, -.012, q * .160, .044, .040]], [0, 2, 4, 7]), fine ? 10 : 5, arm, M.top, [true, true]);
    S.loft(fine ? [[.785, .030, w(.79), .020, .011], [.82, .026, w(.82), .034, .017], [.86, .018, w(.86), .036, .019], [.915, .012, w(.915), .025, .020]] : [[.79, .030, w(.79), .024, .014], [.85, .02, w(.85), .036, .019], [.915, .012, w(.915), .025, .020]], fine ? 8 : 4, arm, M.skin, [true, false]);
  }
  S.loft([[1.05, -.175, 0, .055, .120], [1.09, -.195, 0, .085, .140], [1.25, -.200, 0, .090, .145], [1.38, -.180, 0, .075, .130], [1.43, -.150, 0, .045, .100]], fine ? 12 : 6, P.pack, M.bag);
  return S.done();
}
/** Where the bicycle keeps its middle, its cranks and its bars. The pose below reaches for the same places. */
const BIKE = { r: .335, back: -.40, front: .64, crank: [.03, .27], bar: [.50, 1.00], seat: [-.17, .93] };
export function bicycle(fine: boolean) {
  const S = new Shape(), { r, back, front, crank: [cx, cy], bar: [bx, by], seat: [sx, sy] } = BIKE, n = fine ? 26 : 12, F = P.frame;
  for (const [x, p] of [[front, P.front], [back, P.back]]) { S.tire(x, r, r - .014, .016, n, p); const k = fine ? 14 : 6; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2; S.bar([x, r, (i % 2 - .5) * .05], [x + Math.cos(a) * (r - .02), r + Math.sin(a) * (r - .02), 0], .0016, p, M.metal, 3); } }
  const h = [front - .10, .88, 0], b = [cx, cy, 0], t = [sx + .035, .80, 0]; S.bar(b, [h[0] + .02, h[1] - .10, 0], .019, F, M.paint); S.bar(b, t, .017, F, M.paint); S.bar(t, [h[0], h[1], 0], .015, F, M.paint); S.bar([h[0] + .025, h[1] - .12, 0], [h[0] - .015, h[1] + .06, 0], .02, F, M.paint);
  for (const z of [-.045, .045]) { S.bar([back, r, z], [cx, cy, z * .6], .009, F, M.paint); S.bar([back, r, z], [t[0], t[1] - .03, z * .3], .008, F, M.paint); S.bar([front, r, z], [h[0] + .03, h[1] - .14, z * .8], .011, F, M.paint); }
  S.bar(t, [sx, sy, 0], .013, F, M.metal); S.bar([h[0] - .015, h[1] + .06, 0], [bx - .06, by + .01, 0], .012, F, M.metal); S.bar([bx - .05, by + .01, -.27], [bx - .05, by + .01, .27], .011, F, M.metal); for (const z of [-1, 1]) S.bar([bx - .05, by + .01, z * .17], [bx - .05, by + .01, z * .29], .016, F, M.rubber);
  S.loft([[sy, sx + .02, 0, .125, .060], [sy + .03, sx + .02, 0, .130, .070], [sy + .045, sx + .01, 0, .110, .060]], fine ? 10 : 6, F, M.rubber); for (const q of [-1, 1]) { S.bar([cx, cy, q * .06], [cx, cy - q * .17, q * .07], .010, P.crank, M.metal); S.bar([cx, cy - q * .17, q * .07], [cx, cy - q * .17, q * .16], .013, P.crank, M.rubber); } S.bar([cx, cy, .05], [cx, cy, .056], .085, P.crank, M.metal, fine ? 14 : 8);
  return S.done();
}

/** aI: step of the stride in radians, way of moving (0 stands, 1 walks, between the two they set off or stop, 2 runs, 3 cycles, 4 sits in a boat), how solid, a number of one's own.
 *  aJ: colors of top, trousers, skin and hair, each packed in one number. aK: thickness of the coat, 1 for short sleeves + 2 for short trousers, 1 for a back pack + 2 for long hair, color of the bag or bicycle. */
const POSE = /* glsl */`attribute vec4 aB;attribute vec4 aI,aJ,aK;
vec2 rt(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
// Two bones that reach from a to b. Returns the turn of the first bone from hanging down, and the bend between them.
vec2 reach(vec2 a,vec2 b,float l1,float l2,float way){vec2 d=b-a;float L=clamp(length(d),abs(l1-l2)+.01,l1+l2-.004),h=atan(d.x,-d.y),k=acos(clamp((l1*l1+L*L-l2*l2)/(2.*l1*L),-1.,1.)),e=3.14159-acos(clamp((l1*l1+l2*l2-L*L)/(2.*l1*l2),-1.,1.));return vec2(h+way*k,e);}
// Hip, knee and foot of one leg at a moment of the stride.
vec3 leg(float f,float g,float k){if(g<.01)return vec3(.02*k,.05,-.0);if(g<1.5)return mix(vec3(.02*k,.05,0.),vec3(.36*sin(f)+.05,.08+.88*pow(max(0.,cos(f+.55)),1.6),.26*pow(max(0.,sin(f)),6.)-.85*pow(max(0.,-sin(f)),5.)),min(g,1.));return vec3(.16+.47*sin(f),.30+1.12*pow(max(0.,cos(f+.35)),1.3),.12*max(0.,sin(f))-.85*pow(max(0.,-sin(f)),3.));}
float sole(vec3 q){vec2 a=vec2(0.,.92)+rt(vec2(0.,-.42),q.x)+rt(vec2(0.,-.41),q.x-q.y);return a.y+min(rt(vec2(-.07,-.09),q.z).y,rt(vec2(.17,-.09),q.z).y);}
void pose(inout vec3 p,inout vec3 n){
 float part=aB.x,g=aI.y,f=aI.x,side=(part==1.||part==3.)?0.:3.14159,own=aI.w;int flags=int(aK.z+.5);bool thick=aB.y<.5;
 if(part>6.5){      // the bicycle
  if(part<8.5){vec2 c=vec2(part<7.5?${BIKE.front.toFixed(2)}:${BIKE.back.toFixed(2)},${BIKE.r});p.xy=c+rt(p.xy-c,-f*2.6);n.xy=rt(n.xy,-f*2.6);}else if(part<9.5){vec2 c=vec2(${BIKE.crank.join(',')});p.xy=c+rt(p.xy-c,-f);n.xy=rt(n.xy,-f);}return;}
 if(part==6.&&(flags&1)==0){p=vec3(0.,1.2,0.);return;}
 if(thick){p+=n*aK.x*.022;if(aB.z>.5&&part==0.)p.y-=.02+aK.x*.16;}
 if(aB.y==1.)p+=n*.012*step(.5,fract(own*7.3));
 if(aB.y==3.&&aB.z>.5&&(flags&2)>0&&p.x<.02)p+=vec3(-.012,-.16,0.);
 vec2 hip=vec2(0.,.92),sh=vec2(-.010,1.395);float lean=g<1.5?mix(.015,.035,min(g,1.)):g<2.5?.14:g<3.5?.60:.10+.26*sin(f),up=0.,tilt=lean;vec2 seat=vec2(0.);
 if(g<2.5){vec3 A=leg(f,g,1.),B=leg(f+3.14159,g,-1.);up=-min(sole(A),sole(B));if(g>1.5)up+=.045*pow(abs(cos(f)),2.);}
 else if(g<3.5)seat=vec2(${(BIKE.seat[0] + .02).toFixed(3)},${(BIKE.seat[1] + .075).toFixed(3)})-hip;else seat=vec2(0.,-.50);
 if(part==1.||part==2.){
  vec3 q;if(g<2.5)q=leg(f+side,g,side>0.?-1.:1.);else if(g<3.5){float c=-f+side;vec2 t=vec2(${BIKE.crank.join(',')})+.17*vec2(-sin(c),cos(c))+vec2(-.09,.105);vec2 r=reach(hip+seat,t,.42,.41,1.);q=vec3(r.x,r.y,-.25);}else q=vec3(1.30,.75+.25*sin(f),.55);
  float k=smoothstep(.57,.43,p.y);if(aB.y==4.||p.y<.09){vec2 a=vec2(-.012,.09);float e=q.z-q.x+q.y;p.xy=a+rt(p.xy-a,e);n.xy=rt(n.xy,e);k=1.;}
  vec2 kn=vec2(0.,.50);p.xy=kn+rt(p.xy-kn,-q.y*k);n.xy=rt(n.xy,-q.y*k);p.xy=hip+rt(p.xy-hip,q.x);n.xy=rt(n.xy,q.x);p.xy+=seat;p.y+=up;return;}
 if(part==3.||part==4.){
  vec2 q;vec2 S=hip+rt(sh-hip,-lean)+seat;float o=g<.5?.0:1.;
  if(g<1.5)q=mix(vec2(.02,.22+.5*step(.6,fract(own*3.7))*step(part,3.5)),vec2(-.34*sin(f+side)-.02,.24-.16*sin(f+side)),min(g,1.));else if(g<2.5)q=vec2(-.62*sin(f+side)-.18,1.55-.25*sin(f+side));else if(g<3.5)q=reach(S,vec2(${(BIKE.bar[0] - .05).toFixed(2)},${(BIKE.bar[1] + .05).toFixed(2)}),.275,.31,-1.);else q=reach(S,vec2(.42-.16*sin(f),.72+.05*cos(f)),.275,.31,-1.);
  float k=smoothstep(1.18,1.07,p.y);vec2 el=vec2(0.,1.12);p.xy=el+rt(p.xy-el,q.y*k);n.xy=rt(n.xy,q.y*k);p.xy=sh+rt(p.xy-sh,q.x);n.xy=rt(n.xy,q.x);if(g>2.5&&g<3.5)p.z*=1.02;p.xy+=S-sh;p.y+=up;return;}
 if(part==0.&&p.y<.99){if(g>2.5)p.y=max(p.y,.90);else{float r=smoothstep(-.07,.07,p.z),a=mix(leg(f,g,1.).x,leg(f+3.14159,g,-1.).x,r)*.92*smoothstep(.99,.84,p.y);p.xy=hip+rt(p.xy-hip,a);n.xy=rt(n.xy,a);p.xz*=1.+.13*smoothstep(.96,.86,p.y);}}
 float w=part==0.?smoothstep(.80,1.0,p.y):1.;if(part==5.){float a=lean*(g>2.5?.85:.6);vec2 c=vec2(-.005,1.47);p.xy=c+rt(p.xy-c,a);n.xy=rt(n.xy,a);if(g<.99){float t=(1.-g)*.5*sin(own*40.+uTime*.35);vec2 e=rt(p.xz,t);p.xz=e;n.xz=rt(n.xz,t);}}
 p.xy=hip+rt(p.xy-hip,-lean*w);n.xy=rt(n.xy,-lean*w);if(g>.01&&g<2.5){float t=.09*min(g,1.)*sin(f)*smoothstep(1.,1.4,p.y);p.xz=rt(p.xz,t);n.xz=rt(n.xz,t);}
 p.xy+=seat;p.y+=up;}`;

const LOOK = /* glsl */`flat varying vec4 vJ,vK;flat varying vec3 vB;varying vec3 vL;varying float vF;
vec3 rgb(float c){vec3 v=vec3(floor(c/65536.),floor(mod(c,65536.)/256.),mod(c,256.))/255.;return v*v;}`;
export const figureMat = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), {
  key: 'figure', noWeather: true, vpars: `${POSE}flat varying vec4 vJ,vK;flat varying vec3 vB;varying vec3 vL;varying float vF;`, vmain: 'vJ=aJ;vK=aK;vB=aB.xyz;vL=position;vF=aI.z;pose(transformed,objectNormal);', pars: LOOK,
  surf: /* glsl */`if(vF<.995&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vF)discard;
 int m=int(vB.y+.5),cut=int(vK.y+.5);vec3 c;sRough=.86;sPorous=.3;bool arm=vB.x>2.5&&vB.x<4.5;if(m==0&&arm&&(cut&1)>0&&vL.y<1.20)m=2;if(m==1&&(cut&2)>0&&vL.y<.52)m=2;
 if(m==0){c=rgb(vJ.x);float z=abs(vL.z);if(vK.x>.35&&!arm&&vL.x>.02)c*=1.-.5*smoothstep(.007,.003,z);c*=.92+.14*vn(vL.xy*vec2(9.,5.)+vJ.x*.01);if(!arm)c*=1.-.25*smoothstep(1.43,1.47,vL.y);}
 else if(m==1){c=rgb(vJ.y);c*=.90+.18*vn(vL.yz*vec2(6.,22.)+vJ.y*.01);}
 else if(m==2){c=rgb(vJ.z);c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.82);sRough=.6;if(vB.x>4.5&&vL.x>.045){vec2 e=vec2(abs(vL.z)-.031,vL.y-1.642);float w=max(fwidth(vL.y),.001);c=mix(c,vec3(.02,.014,.01),.85*smoothstep(1.+w*90.,1.-w*90.,length(e/vec2(.0135,.0062))));c=mix(c,rgb(vJ.w)*.6,.55*smoothstep(1.+w*90.,1.-w*90.,length((e-vec2(.002,.021))/vec2(.019,.0042))));c=mix(c,c*vec3(.72,.42,.40),.7*smoothstep(1.+w*80.,1.-w*80.,length((vL.zy-vec2(0.,1.571))/vec2(.024,.0065))));}c*=1.-.22*smoothstep(1.54,1.49,vL.y)*step(4.5,vB.x);}
 else if(m==3){c=rgb(vJ.w);float st=vn(vec2(atan(vL.z,vL.x+.01)*22.,vL.y*9.));c*=.55+.75*st;sRough=.62;}
 else if(m==4){c=mix(vec3(.75),vec3(.03),step(.35,fract(vJ.y*.013)));c=mix(vec3(.55),c,smoothstep(.016,.020,vL.y));sRough=.6;}
 else if(m==5){c=rgb(vK.w);sRough=.7;}else if(m==6){c=vec3(.018);sRough=.8;}else if(m==7){c=rgb(vK.w);sRough=.3;}else{c=vec3(.45);sRough=.35;sMetal=.8;}
 sAlb=c;sAO=mix(.72,1.,smoothstep(.0,.9,vL.y));sPlow=1.;` });
/** The same pose for the shadow. */
export const figureShade = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); figureShade.onBeforeCompile = s => { s.uniforms.uTime = { value: 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;${POSE}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 nn=normal;pose(transformed,nn);if(aI.z<.5)transformed=vec3(0.);'); };
