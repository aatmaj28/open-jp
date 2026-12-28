import * as THREE from 'three';
import { surface } from '../engine/shared';
import { demAt } from './groundgen';

// Material numbers match pipeline/ground.py.
const SURF = /* glsl */`
int m=int(vMat+.5);vec2 p=vW.xz;float a=vAng*3.14159265;vec2 t=vec2(cos(a),-sin(a));vec2 q=vec2(dot(p,t),dot(p,vec2(-t.y,t.x)));
float big=fbm(p*.09),mid=fbm(p*.7),fz=fadeTo(.03,p),fine=fz>.01?vn(p*38.):.5;float dist=vDist*8.;
if(m==1||m==4||m==6||m==13||m==9||m==7){
 // Asphalt: aggregate, tyre wear, old patches and tar-sealed cracks.
 float age=m==1?.5:m==6?.62:m==7?.7:.8;vec3 base=mix(vec3(.070,.070,.071),vec3(.150,.146,.139),age*.75+(big-.5)*.7);
 float fa=fadeTo(.02,p);if(fa>.01)base*=mix(1.,.74+.52*(vn(p*95.)*.6+vn(p*210.)*.4),fa);base*=.90+.20*mid;base*=.88+.24*smoothstep(.3,.7,fbm(p*.31+21.));
 if(m==1)sPlow=.30+.62*smoothstep(.5,1.6,dist)*smoothstep(.28,.60,vn(p*.55+3.)*.45+vn(p*1.9)*.55);else if(m==6||m==4)sPlow=.20*smoothstep(.45,.7,mid);
 float seal=0.;
 if(m==1){float w=smoothstep(.9,2.,dist)*(1.-smoothstep(2.2,3.4,dist));base*=1.+.08*w;base*=mix(.80,1.,smoothstep(.0,.55,dist));
  // Wheels polish two lines in each lane and engines drip between them. Cars at the curb leave their own stains.
  float wv=.5*(vn(p*.06+3.)-.5),dl=dist+wv,wp=min(abs(dl-3.2),min(abs(dl-4.8),abs(dl-6.5))),wear=smoothstep(.55,.12,wp);base*=1.+.15*wear*(.5+.8*vn(p*.7+5.));base*=1.-.15*smoothstep(.55,.1,abs(dl-4.))*(.4+.9*vn(p*.9+7.));base*=1.-.14*smoothstep(2.3,1.6,dl)*smoothstep(.4,.75,vn(p*vec2(.9)+13.));
  if(uSnow>.001)sPlow=max(sPlow,wear*step(dist,7.6)*(.80+.2*vn(p*2.3)));
  // Old trench repairs and tarred joints. Where they are is not in any record, so this is illustration. Each one is laid out from its own spot: the road's stored direction is a little coarse, and measured from far away that would cut them in two.
  vec2 cp=floor(p/11.),hp=h22(cp+3.),r0=p-(cp*11.+5.5+(hp-.5)*2.)+(vec2(vn(p*.9),vn(p*.9+5.))-.5)*.16,lq=vec2(dot(r0,t),dot(r0,vec2(-t.y,t.x)));float ph=h21(cp+8.);
  if(ph<.40){float e=min(1.2+2.9*hp.x-abs(lq.x),.45+.9*hp.y-abs(lq.y));base*=mix(1.,ph<.16?.80:ph<.29?1.12:.90,smoothstep(-.02,.05,e));seal=(1.-smoothstep(.02,.07,abs(e)))*smoothstep(.30,.5,vn(p*1.7+9.))*.8;}
  else if(ph>.46)seal=(1.-smoothstep(.02,.055,abs(lq.x+(fbm(p*.45)-.47)*1.3)))*smoothstep(4.3,3.5,abs(lq.y))*smoothstep(.25,.5,vn(p*.8+2.));
  seal=max(seal,(1.-smoothstep(.02,.055,abs(dist-4.7+(fbm(p*.4+9.)-.47)*.5)))*smoothstep(.50,.62,vn(p*.045+60.))*smoothstep(.2,.45,vn(p*.8+12.)));}
 // Hairline cracks: angular, broken up, and gone a few metres away.
 float cn=fadeTo(.10,p),ck=0.;if(cn>.01){float mask=smoothstep(.52,.68,vn(p*.17+4.));if(mask>.01){vec3 ce=cells(p*.62+(vec2(fbm(p*2.1),fbm(p*2.1+7.))-.47)*.42);ck=(1.-smoothstep(.0,.0065,ce.x))*mask*smoothstep(.35,.62,vn(p*1.9+6.));}}
 base*=1.-.46*seal*(.7+.6*vn(p*9.))*fadeTo(.34,p);
 if(m==1&&fadeTo(.7,p)>.01){ // cast iron covers in the lanes, also illustration
  vec2 ci=floor(p/21.),cc=(ci+.15+.7*h22(ci+17.))*21.,r=p-cc;float d=length(r);vec2 ex=dFdx(p),ey=dFdy(p),dg=vec2(dFdx(dist),dFdy(dist));float dt=ex.x*ey.y-ex.y*ey.x,dc=dist-dot(r,vec2(dg.x*ey.y-dg.y*ex.y,dg.y*ex.x-dg.x*ey.x)/(abs(dt)>1e-9?dt:1e9));
  if(d<.62&&dc>2.5&&dc<7.4){float ring=smoothstep(.62,.55,d),lid=smoothstep(.36,.345,d),stud=step(.5,fract(r.x*9.))*step(.5,fract(r.y*9.))*fadeTo(.11,p);base*=mix(1.,.80,ring*(1.-lid));base=mix(base,vec3(.062,.058,.054)*(.8+.7*stud)*(1.-.6*smoothstep(.02,.0,abs(d-.31))),lid);}}base*=1.-.42*ck*cn;
 float oil=smoothstep(.76,.86,vn(p*.9+31.))*vn(p*3.);base*=1.-.26*oil*(m==6||m==4?1.:.5);
 if(m==9){base=vec3(.042,.112,.090)*(.88+.16*mid+.12*big);}
 sAlb=base;sRough=.9-.12*seal;if(fz>.01)sN=normalize(vec3((vn(p*70.)-.5)*.22*fz,1.,(vn(p*70.+17.)-.5)*.22*fz)+vec3(sN.x,0.,sN.z));
}else if(m==2||m==12){
 // Concrete flags about five feet long, or granite kerb stone in long pieces.
 bool g=m==12;vec2 s=g?vec2(q.x/1.83,.5):q/1.52;float jx=grid(s.x,g?.004:.006),jy=g?0.:grid(s.y,.006);float j=max(jx,jy);vec2 id=floor(s);float r=h21(id+7.);
 vec3 c=g?mix(vec3(.30,.295,.29),vec3(.40,.385,.37),r):mix(vec3(.335,.325,.305),vec3(.47,.455,.425),r*.6+big*.4);if(!g&&r>.93)c*=1.18;if(!g&&r<.06)c*=.72;
 c*=.86+.22*mid+(g?.24*(vn(p*120.)-.5)*fadeTo(.016,p):.10*(fine-.5)*fz);c*=1.-.62*j;float edge=min(min(fract(s.x),1.-fract(s.x)),g?1.:min(fract(s.y),1.-fract(s.y)));c*=mix(.86,1.,smoothstep(0.,.09,edge));
 if(!g){float gum=smoothstep(.055,.03,length(fract(p*1.7+h22(floor(p*1.7)))-.5))*step(.72,h21(floor(p*1.7)+2.));c*=1.-.45*gum*fadeTo(.1,p);c*=mix(vec3(1.),vec3(.80,.79,.74),smoothstep(.55,.8,vn(p*.5+3.))*.7);
  float cf=fadeTo(.12,p);if(cf>.01&&h21(id+1.)>.78){vec3 ce=cells(p*.33+fbm(p*.8)*.35);float cx=1.-smoothstep(0.,.0035,ce.x);c*=1.-.38*cx*cf*smoothstep(.3,.6,vn(p*2.3));}}
 sAlb=c;sRough=.86;sN=normalize(sN+vec3((fine-.5)*.10*fz,0.,(vn(p*38.+5.)-.5)*.10*fz));
}else if(m==3){
 // Brick laid across the walk in running bond.
 vec2 b=q/vec2(.205,.102);b.x+=.5*mod(floor(b.y),2.);vec2 i=floor(b);float r=h21(i),jj=max(grid(b.x,.03),grid(b.y,.055));vec3 c=mix(vec3(.235,.088,.060),vec3(.36,.155,.105),r);c=mix(c,vec3(.17,.085,.075),step(.86,h21(i+3.)));
 c*=.82+.3*big+.12*mid;c=mix(c,vec3(.215,.20,.175)*(.8+.3*mid),jj*.85);sAlb=mix(vec3(.265,.125,.09)*(.85+.3*big),c,fadeTo(.16,p));sRough=.84;float ff=fadeTo(.1,p);sN=normalize(sN+vec3((r-.5)*.10*ff,0.,(h21(i+9.)-.5)*.10*ff));
}else if(m==5){sHold=.45;sAlb=mix(vec3(.30,.27,.23),vec3(.42,.385,.33),vn(p*22.)*.6+big*.4);sRough=.95;
}else if(m==8){sHold=.12;sAlb=mix(vec3(.19,.105,.065),vec3(.27,.16,.10),vn(p*16.))*(.8+.4*big);sRough=.97;
}else if(m==16){ // the floor of the railway cut: ballast, grey-brown, with weeds along the edges
 sHold=.08; float f=fadeTo(.09,p);vec3 st=mix(vec3(.12,.105,.092),vec3(.27,.245,.215),mix(.5,vn(p*15.)*.55+vn(p*37.)*.45,f))*(.78+.36*big);st=mix(st,vec3(.20,.185,.155),smoothstep(.45,.75,mid)*.4);float wd=smoothstep(.60,.80,vn(p*.55+3.)*.6+vn(p*2.7)*.4);sAlb=mix(st,mix(vec3(.17,.14,.075),vec3(.085,.115,.028),uGrass)*(.7+.6*vn(p*21.)),wd*.7);sRough=.96;if(f>.01)sN=normalize(sN+vec3((vn(p*33.)-.5)*.8*f,0.,(vn(p*33.+9.)-.5)*.8*f));
}else if(m==10){sAlb=vec3(.02,.035,.04);sRough=.06;
}else{
 // Lawn, field, planted yard or leaf litter. The infrared photograph says how green each spot is. It was taken in early spring, when resting lawns read low but bare paving reads close to zero, so the dividing line is low.
 float g=vGreen+(mid-.5)*.12;if(m==14)g=max(g,.75);float fb=fadeTo(.03,p),bl=fb>.01?vn(p*vec2(46.,46.))*.55+vn(p*130.)*.45:.5;float clump=vn(p*5.5);
 vec3 lush=mix(vec3(.056,.098,.016),vec3(.122,.165,.030),clump*.55+big*.45);lush=mix(lush,vec3(.19,.20,.07),smoothstep(.55,.95,vn(p*.45+11.))*.28);vec3 dorm=mix(vec3(.17,.145,.075),vec3(.255,.22,.125),clump*.5+big*.5);dorm=mix(dorm,vec3(.12,.135,.055),smoothstep(.35,.75,mid)*.65);
 vec3 grass=mix(dorm,lush,uGrass);vec3 dirt=mix(vec3(.105,.078,.052),vec3(.17,.132,.092),mid)*(.8+.4*vn(p*24.));vec3 litter=mix(vec3(.135,.088,.045),vec3(.24,.16,.085),vn(p*13.))*(.7+.5*vn(p*41.));
 float k=smoothstep(.13,.27,g);vec3 c=mix(mix(dirt,litter,smoothstep(.4,.7,big)*(1.-.5*uGrass)),grass,m==11?k*.35:k);if(m==0&&uGrass>.01){float low=(1.-k)*uGrass*smoothstep(.38,.62,vn(p*.8+5.)*.55+vn(p*3.1)*.45);c=mix(c,mix(vec3(.060,.098,.026),vec3(.125,.150,.048),clump),low*.72);}      // ground that lay bare in the early spring photograph grows in by summer
 c*=mix(1.,.62+.76*bl,fb);sAlb=c;sRough=.97;
 float ff=fadeTo(.05,p);if(ff>.01)sN=normalize(sN+vec3((vn(p*46.)-.5)*.75*ff,0.,(vn(p*46.+7.)-.5)*.75*ff));sPorous=.7;sHold=.06;
}
// Fallen leaves in late October and November: thick under woods, in drifts on lawns and along the curb. Where each leaf lies is illustration.
if(uFall>.01&&(m<4||m==7||m==11||m==14)){float dn=uFall*(m==11?.9:m==0||m==14?.16+.62*smoothstep(.40,.64,fbm(p*.11+3.)):m==1?.80*smoothstep(1.1,.05,dist)+.02:.08+.25*smoothstep(.5,.75,mid)),fd=fadeTo(.05,p);vec3 av=mix(vec3(.30,.17,.05),vec3(.20,.105,.045),mid),w=mix(sAlb,av,dn*.45);
 if(fd>.01){vec2 g=p/.095,i=floor(g),e=fract(g)-.5-(h22(i)-.5)*.4;float r=h21(i+5.),an=h21(i+9.)*6.283,r2=h21(i+2.);e=vec2(e.x*cos(an)+e.y*sin(an),e.y*cos(an)-e.x*sin(an));float on=step(r,dn)*(1.-smoothstep(.27,.36,length(e*vec2(1.,1.4))*(1.+(.05+.13*r2)*sin(atan(e.y,e.x)*(r2<.5?3.:5.)+r*90.))));vec3 lc=r2<.35?vec3(.44,.29,.055):r2<.6?vec3(.36,.14,.035):r2<.75?vec3(.30,.055,.025):vec3(.20,.115,.055);w=mix(w,mix(sAlb,lc*(.75+.5*h21(i+13.)),on),fd);}
 sAlb=w;}`;

export const groundMat = surface(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
  key: 'ground', vpars: 'attribute vec4 aM;flat varying float vMat;flat varying float vAng;varying float vGreen,vDist;', vmain: 'vMat=aM.x;vGreen=aM.y/255.;vAng=aM.z/255.;vDist=aM.w/255.;',
  pars: 'flat varying float vMat;flat varying float vAng;varying float vGreen,vDist;', surf: SURF,
});
export const curbMat = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'curb', surf: `float l=dot(vW.xz,normalize(vec2(-gN.z,gN.x)+1e-4));float r=h11(floor(l/1.83));vec3 c=mix(vec3(.27,.265,.26),vec3(.37,.36,.345),r);c*=.8+.3*fbm(vec2(l,vW.y)*3.)+.2*(vn(vec2(l,vW.y)*90.)-.5);c*=1.-.6*grid(l/1.83,.005);sAlb=c;sRough=.88;`.replace('gN', 'sN').replace('gN', 'sN') });
export const paintMat = surface(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), {
  key: 'paint', vpars: 'attribute vec4 aCol;varying float vCol;', vmain: 'vCol=aCol.x;', pars: 'varying float vCol;',
  surf: `vec2 p=vW.xz;if(vCol>1.5){ // iron utility covers: a cast grid of raised squares inside a worn rim
  vec2 g=abs(fract(p*mat2(.88,.47,-.47,.88)/.062)-.5);float d=fadeTo(.05,p),r=vCol<2.5?smoothstep(.36,.28,max(g.x,g.y)):.7;vec3 c=mix(vec3(.030,.029,.028),vec3(.085,.080,.075),mix(.5,r,d))*(.8+.5*vn(p*7.));sAlb=mix(c,vec3(.10,.062,.04),.35*smoothstep(.55,.8,vn(p*4.+3.)));sRough=mix(.75,.5,r);sMetal=.25;sPlow=.5;return;}
 float w=fbm(p*2.6)*.65+vn(p*34.)*.35;float wear=smoothstep(.50,.72,w);vec3 c=mix(vec3(.66,.655,.63),vec3(.58,.385,.055),vCol);c*=.86+.2*vn(p*9.);sAlb=mix(c,vec3(.105,.103,.10),wear*.72);sRough=.72;sPlow=.55+.4*vn(p*1.9);`,
});

const attr = (a: any, n: number, norm = false) => new THREE.BufferAttribute(a, n, norm);
/** Meshes for one tile from the arrays the worker prepared. */
export function groundMeshes(o: any) {
  const mk = (q: any, mat: THREE.Material, order: number, extra: [string, any, number, boolean][] = []) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(q.p, 3)); g.setAttribute('normal', attr(q.n, 4, true)); for (const [k, a, n, w] of extra) g.setAttribute(k, attr(a, n, w)); g.setIndex(attr(q.i, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = order; return m; };
  const out = [mk(o.land, groundMat, 6, [['aM', o.land.m, 4, false]])]; out[0].castShadow = true; if (o.curb) out.push(mk(o.curb, curbMat, 6)); if (o.paint) out.push(mk(o.paint, paintMat, 7, [['aCol', o.paint.c, 4, false]])); return out;
}

export interface Patch { x0: number; y0: number; base: number; dem: Uint16Array; m: Uint8Array; g: Uint8Array }
/** Ground height and material from the loaded tiles, for walking and placing. Beyond them the 10 m grid answers. */
export class Heights {
  private t = new Map<string, Patch>(); far: (x: number, y: number) => number = () => NaN;
  add(k: string, p: Patch) { this.t.set(k, p); } remove(k: string) { this.t.delete(k); }
  /** Material number and greenness under a point, or null where no full tile is loaded. */
  under(x: number, y: number) { const i = Math.floor(x / 250), j = Math.floor(y / 250), p = this.t.get(`${i},${j}`); if (!p) return null; const q = Math.min(499, Math.floor((y - j * 250) * 2)) * 500 + Math.min(499, Math.floor((x - i * 250) * 2)); return { m: p.m[q], g: p.g[q] / 255 }; }
  at(x: number, y: number) { const p = this.t.get(`${Math.floor(x / 250)},${Math.floor(y / 250)}`); return p ? demAt(p, x, y) : this.far(x, y); }
}
