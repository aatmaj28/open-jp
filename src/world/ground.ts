import * as THREE from 'three';
import { surface } from '../engine/shared';
import type { Pack } from './pack';

// Material numbers match pipeline/ground.py.
const SURF = /* glsl */`
int m=int(vMat+.5);vec2 p=vW.xz;float a=vAng*3.14159265;vec2 t=vec2(cos(a),-sin(a));vec2 q=vec2(dot(p,t),dot(p,vec2(-t.y,t.x)));
float big=fbm(p*.09),mid=fbm(p*.7),fine=vn(p*38.),fz=fadeTo(.03,p);float dist=vDist*8.;
if(m==1||m==4||m==6||m==13||m==9||m==7){
 // Asphalt: aggregate, tyre wear, old patches and tar-sealed cracks.
 float age=m==1?.45:m==6?.62:m==7?.7:.8;vec3 base=mix(vec3(.052,.053,.056),vec3(.128,.124,.118),age*.75+(big-.5)*.55);
 float ag=vn(p*95.)*.6+vn(p*210.)*.4;base*=mix(1.,.72+.56*ag,fadeTo(.02,p));base*=.93+.14*mid;
 if(m==1)sPlow=.30+.62*smoothstep(.5,1.6,dist)*smoothstep(.28,.60,vn(vec2(q.x*.12,q.y*2.6))*.55+vn(p*1.9)*.45);else if(m==6||m==4)sPlow=.45*smoothstep(.45,.7,mid);
 if(m==1){float w=smoothstep(.9,2.,dist)*(1.-smoothstep(2.2,3.4,dist));base*=1.+.10*w;base*=mix(.74,1.,smoothstep(.0,.55,dist));
  vec2 pc=q*vec2(.09,.22);vec2 ip=floor(pc);float ph=h21(ip+3.);if(ph>.86){vec2 f=fract(pc);float e=min(min(f.x,1.-f.x)*11.,min(f.y,1.-f.y)*4.5);base*=mix(1.,ph>.93?.72:1.2,smoothstep(.0,.05,e-.12));base*=1.-.5*(1.-smoothstep(.0,.05,abs(e-.14)));}}
 vec2 wq=p+vec2(fbm(p*.6),fbm(p*.6+9.))*2.4;float cr=abs(vn(wq*.42)-.5);float ck=(1.-smoothstep(.0,.0065+fwidth(cr),cr))*smoothstep(.42,.6,vn(p*.11+4.));base*=1.-.62*ck*fadeTo(.25,p);
 float oil=smoothstep(.76,.86,vn(p*.9+31.))*vn(p*3.);base*=1.-.3*oil*(m==6||m==4?1.:.5);
 if(m==9){base=mix(vec3(.05,.13,.085),vec3(.03,.075,.12),step(.5,fract(big*3.)))*(.9+.2*mid);}
 sAlb=base;sRough=.9-.1*ck;sN=normalize(vec3((vn(p*70.)-.5)*.22*fz,1.,(vn(p*70.+17.)-.5)*.22*fz)+vec3(sN.x,0.,sN.z));
}else if(m==2||m==12){
 // Concrete flags about five feet long, or granite kerb stone in long pieces.
 bool g=m==12;vec2 s=g?vec2(q.x/1.83,.5):q/1.52;float jx=grid(s.x,g?.004:.006),jy=g?0.:grid(s.y,.006);float j=max(jx,jy);vec2 id=floor(s);float r=h21(id+7.);
 vec3 c=g?mix(vec3(.30,.295,.29),vec3(.40,.385,.37),r):mix(vec3(.335,.325,.305),vec3(.47,.455,.425),r*.6+big*.4);if(!g&&r>.93)c*=1.18;if(!g&&r<.06)c*=.72;
 c*=.86+.22*mid+(g?.24*(vn(p*120.)-.5)*fadeTo(.016,p):.10*(fine-.5)*fz);c*=1.-.62*j;float edge=min(min(fract(s.x),1.-fract(s.x)),g?1.:min(fract(s.y),1.-fract(s.y)));c*=mix(.86,1.,smoothstep(0.,.09,edge));
 if(!g){float gum=smoothstep(.055,.03,length(fract(p*1.7+h22(floor(p*1.7)))-.5))*step(.72,h21(floor(p*1.7)+2.));c*=1.-.45*gum*fadeTo(.1,p);c*=mix(vec3(1.),vec3(.80,.79,.74),smoothstep(.55,.8,vn(p*.5+3.))*.7);
  vec3 ce=cells(p*.33+fbm(p*.8)*.35);float cx=(1.-smoothstep(0.,.006+fwidth(ce.x),ce.x))*step(.7,h21(id+1.));c*=1.-.5*cx*fadeTo(.2,p);}
 sAlb=c;sRough=.86;sN=normalize(sN+vec3((fine-.5)*.10*fz,0.,(vn(p*38.+5.)-.5)*.10*fz));
}else if(m==3){
 // Brick laid across the walk in running bond.
 vec2 b=q/vec2(.205,.102);b.x+=.5*mod(floor(b.y),2.);vec2 i=floor(b);float r=h21(i),jj=max(grid(b.x,.03),grid(b.y,.055));vec3 c=mix(vec3(.235,.088,.060),vec3(.36,.155,.105),r);c=mix(c,vec3(.17,.085,.075),step(.86,h21(i+3.)));
 c*=.82+.3*big+.12*mid;c=mix(c,vec3(.215,.20,.175)*(.8+.3*mid),jj*.85);sAlb=mix(vec3(.265,.125,.09)*(.85+.3*big),c,fadeTo(.16,p));sRough=.84;float ff=fadeTo(.1,p);sN=normalize(sN+vec3((r-.5)*.10*ff,0.,(h21(i+9.)-.5)*.10*ff));
}else if(m==5){sAlb=mix(vec3(.30,.27,.23),vec3(.42,.385,.33),vn(p*22.)*.6+big*.4);sRough=.95;
}else if(m==8){sAlb=mix(vec3(.19,.105,.065),vec3(.27,.16,.10),vn(p*16.))*(.8+.4*big);sRough=.97;
}else if(m==10){sAlb=vec3(.02,.035,.04);sRough=.06;
}else{
 // Lawn, field, planted yard or leaf litter. The infrared photograph says how green each spot is.
 float g=clamp(vGreen*1.25-.1+(mid-.5)*.7,0.,1.);if(m==14)g=max(g,.75);float bl=vn(p*vec2(46.,46.))*.55+vn(p*130.)*.45;float clump=vn(p*5.5);
 vec3 lush=mix(vec3(.052,.098,.022),vec3(.115,.165,.042),clump*.55+big*.45);lush=mix(lush,vec3(.19,.20,.07),smoothstep(.62,.9,vn(p*.45+11.))*.55);vec3 dorm=mix(vec3(.17,.145,.075),vec3(.255,.22,.125),clump*.5+big*.5);dorm=mix(dorm,vec3(.12,.135,.055),smoothstep(.35,.75,mid)*.65);
 vec3 grass=mix(dorm,lush,uGrass);vec3 dirt=mix(vec3(.105,.078,.052),vec3(.17,.132,.092),mid)*(.8+.4*vn(p*24.));vec3 litter=mix(vec3(.135,.088,.045),vec3(.24,.16,.085),vn(p*13.))*(.7+.5*vn(p*41.));
 float k=smoothstep(.10,.42,g);vec3 c=mix(mix(dirt,litter,smoothstep(.4,.7,big)*(1.-.5*uGrass)),grass,m==11?k*.35:k);c*=mix(1.,.62+.76*bl,fadeTo(.03,p));sAlb=c;sRough=.97;
 float ff=fadeTo(.05,p);sN=normalize(sN+vec3((vn(p*46.)-.5)*.75*ff,0.,(vn(p*46.+7.)-.5)*.75*ff));sPorous=.7;
}`;

export const groundMat = surface(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
  key: 'ground', vpars: 'attribute float aMat,aGreen,aAng,aDist;flat varying float vMat;flat varying float vAng;varying float vGreen,vDist;', vmain: 'vMat=aMat;vAng=aAng/255.;vGreen=aGreen/255.;vDist=aDist/255.;',
  pars: 'flat varying float vMat;flat varying float vAng;varying float vGreen,vDist;', surf: SURF,
});
export const curbMat = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'curb', surf: `float l=dot(vW.xz,normalize(vec2(-gN.z,gN.x)+1e-4));float r=h11(floor(l/1.83));vec3 c=mix(vec3(.27,.265,.26),vec3(.37,.36,.345),r);c*=.8+.3*fbm(vec2(l,vW.y)*3.)+.2*(vn(vec2(l,vW.y)*90.)-.5);c*=1.-.6*grid(l/1.83,.005);sAlb=c;sRough=.88;`.replace('gN', 'sN').replace('gN', 'sN') });
export const paintMat = surface(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), {
  key: 'paint', vpars: 'attribute float aCol;varying float vCol;', vmain: 'vCol=aCol;', pars: 'varying float vCol;',
  surf: `vec2 p=vW.xz;float w=fbm(p*2.6)*.65+vn(p*34.)*.35;float wear=smoothstep(.50,.72,w);vec3 c=mix(vec3(.66,.655,.63),vec3(.58,.385,.055),vCol);c*=.86+.2*vn(p*9.);sAlb=mix(c,vec3(.105,.103,.10),wear*.72);sRough=.72;sPlow=.55+.4*vn(p*1.9);`,
});

const geo = (p: Pack, pos: Uint16Array, idx: Uint32Array) => {
  const n = pos.length / 3, v = new Float32Array(n * 3), { x0, y0, base } = p.meta;
  for (let i = 0; i < n; i++) { v[i * 3] = x0 + pos[i * 3] / 256; v[i * 3 + 1] = base + pos[i * 3 + 2] / 256; v[i * 3 + 2] = -(y0 + pos[i * 3 + 1] / 256); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
};
export function groundMeshes(p: Pack) {
  const out: THREE.Mesh[] = [], g = geo(p, p.pos, p.idx), n = p.mat.length, nr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = p.nrm[i * 2] / 100, b = p.nrm[i * 2 + 1] / 100, l = Math.hypot(a, 1, b); nr[i * 3] = a / l; nr[i * 3 + 1] = 1 / l; nr[i * 3 + 2] = -b / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  for (const [k, a] of [['aMat', p.mat], ['aGreen', p.green], ['aAng', p.ang], ['aDist', p.dist]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), 1));
  const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; m.castShadow = true; out.push(m);
  if (p.curb) { const c = geo(p, p.curb, p.curbIdx); c.computeVertexNormals(); const q = new THREE.Mesh(c, curbMat); q.receiveShadow = true; out.push(q); }
  if (p.paint) { const c = geo(p, p.paint, p.paintIdx), k = p.paintCol.length, u = new Float32Array(k * 3); for (let i = 0; i < k; i++) u[i * 3 + 1] = 1; c.setAttribute('normal', new THREE.BufferAttribute(u, 3)); c.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(p.paintCol), 1)); const q = new THREE.Mesh(c, paintMat); q.receiveShadow = true; out.push(q); }
  return out;
}

/** Which material lies where, at half a metre, read back from the ground triangles. Filled in only for tiles you stand near. */
function raster(p: Pack) {
  const N = 500, m = new Uint8Array(N * N).fill(255), g = new Uint8Array(N * N), P = p.pos as Uint16Array, I = p.idx as Uint32Array; for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ax = P[a * 3] / 128, ay = P[a * 3 + 1] / 128, bx = P[b * 3] / 128, by = P[b * 3 + 1] / 128, cx = P[c * 3] / 128, cy = P[c * 3 + 1] / 128, det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-6) continue; const mt = p.mat[a];
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)); y <= Math.min(N - 1, Math.max(ay, by, cy) - .5); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); x <= Math.min(N - 1, Math.max(ax, bx, cx) - .5); x++) { const X = x + .5 - ax, Y = y + .5 - ay, u = (X * (cy - ay) - (cx - ax) * Y) / det, v = ((bx - ax) * Y - X * (by - ay)) / det; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) { m[y * N + x] = mt; g[y * N + x] = p.green[a] * (1 - u - v) + p.green[b] * u + p.green[c] * v; } } }
  return { m, g };
}

/** Ground height from the 2 m grids, for walking and placing. */
export class Heights {
  private t = new Map<string, Pack>();
  add(p: Pack) { this.t.set(`${p.meta.x0 / 250},${p.meta.y0 / 250}`, p); }
  private r = new Map<string, ReturnType<typeof raster>>();
  /** Material number and greenness under a point, or null off the map. */
  under(x: number, y: number) { const i = Math.floor(x / 250), j = Math.floor(y / 250), k = `${i},${j}`, p = this.t.get(k); if (!p) return null; let r = this.r.get(k); if (!r) this.r.set(k, r = raster(p)); const q = Math.min(499, Math.floor((y - j * 250) * 2)) * 500 + Math.min(499, Math.floor((x - i * 250) * 2)); return { m: r.m[q], g: r.g[q] / 255 }; }
  at(x: number, y: number) {
    const i = Math.floor(x / 250), j = Math.floor(y / 250), p = this.t.get(`${i},${j}`); if (!p) return NaN;
    const u = (x - i * 250) / 2, v = (y - j * 250) / 2, a = Math.min(124, Math.floor(u)), b = Math.min(124, Math.floor(v)), f = u - a, g = v - b, d = p.dem, q = b * 126 + a;
    return p.meta.base + ((d[q] * (1 - f) + d[q + 1] * f) * (1 - g) + (d[q + 126] * (1 - f) + d[q + 127] * f) * g) / 256;
  }
}
