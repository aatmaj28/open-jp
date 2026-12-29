import * as THREE from 'three';
import { surface } from '../engine/shared';
import { demAt } from './groundgen';

// Material numbers match pipeline/ground.py.
const SURF = /* glsl */`
int m=int(vMat+.5);vec2 p=vW.xz;float a=vAng*3.14159265;vec2 t=vec2(cos(a),-sin(a));vec2 q=vec2(dot(p,t),dot(p,vec2(-t.y,t.x)));
float big=fbm(p*.09),mid=fbm(p*.7),fz=fadeTo(.03,p),fine=fz>.01?vn(p*38.):.5;float dist=vDist*8.;
if(m==1||m==4||m==6||m==13||m==9||m==7){
 // Asphalt: stones in tar, wheel polish, old repairs, sealed and open cracks. The kind of surface is recorded. Its wear is illustration.
 float px=max(length(dFdx(p)),length(dFdy(p)))*(uFine>.5?1.:1.5),blot=uFine>.5?fbm(p*.23+21.):mid,old=vn(p*.031+40.);float age=m==1?.42:m==6?.55:m==7?.66:.72;
 vec3 base=mix(vec3(.047,.048,.051),vec3(.128,.125,.119),clamp(age*.50+(big-.5)*.75+(old-.5)*.65+.02,0.,1.));base*=(.80+.40*blot)*(.90+.20*mid);
 float fa=1.-smoothstep(.005,.020,px);if(fa>.01){float s1=vn(p*118.),s2=vn(p*251.+7.);base*=mix(1.,.80+.30*s2+.80*smoothstep(.64,.90,s1)*(.35+.65*s2)-.30*smoothstep(.34,.10,s1),fa);}
 float fm=1.-smoothstep(.02,.07,px);if(fm>.01)base*=mix(1.,.90+.20*vn(p*31.),fm);
 if(m==1)sPlow=.30+.62*smoothstep(.5,1.6,dist)*smoothstep(.28,.60,vn(p*.55+3.)*.45+vn(p*1.9)*.55);else if(m==6||m==4)sPlow=.20*smoothstep(.45,.7,mid);
 float seal=0.,rough=.92,dip=0.;
 if(m==1){base*=1.+.10*smoothstep(.9,2.,dist)*(1.-smoothstep(2.2,3.4,dist));
  // Grit and fine dirt gather in the gutter.
  float gut=smoothstep(.85,.10,dist+(vn(p*1.3)-.5)*.35);base=mix(base,vec3(.115,.102,.083)*(.55+.55*vn(p*23.)),gut*.45);base*=1.-.35*smoothstep(.16,.02,dist);
  // Wheels polish two lines in each lane and engines drip between them. Cars at the curb leave their own stains.
  float wv=.5*(vn(p*.06+3.)-.5),dl=dist+wv,wp=min(abs(dl-3.2),min(abs(dl-4.8),abs(dl-6.5))),wear=smoothstep(.62,.10,wp)*mix(.12,1.,smoothstep(24.,5.,cameraPosition.y-vW.y));base*=1.+.20*wear*(.45+.8*vn(p*.7+5.));rough-=.20*wear;base*=1.-.26*smoothstep(.55,.08,abs(dl-4.))*(.35+.9*vn(p*.9+7.));
  if(uFine>.5){float drip=smoothstep(.50,.80,vn(p*.62+13.)*.6+vn(p*2.7+3.)*.4)*smoothstep(2.4,1.7,dl)*smoothstep(.45,.9,dl);base*=1.-.50*drip;rough-=.25*drip;}
  if(uSnow>.001)sPlow=max(sPlow,wear*step(dist,7.6)*(.80+.2*vn(p*2.3)));
  // Trench repairs and tarred joints. Where they are is not in any record. Each one is laid out from its own spot: the road's stored direction is a little coarse, and measured from far away that would cut them in two.
  if(uFine>.5){vec2 cp=floor(p/11.),hp=h22(cp+3.),r0=p-(cp*11.+5.5+(hp-.5)*2.)+(vec2(vn(p*.9),vn(p*.9+5.))-.5)*.10,lq=vec2(dot(r0,t),dot(r0,vec2(-t.y,t.x)));float ph=h21(cp+8.);
  if(ph<.46){float e=min(.9+3.4*hp.x*hp.x-abs(lq.x),.40+1.1*hp.y-abs(lq.y)),in1=smoothstep(-px*.5,px*.5+.01,e);float tone=ph<.20?.60:ph<.34?1.34:.80;vec3 pc=base*tone*(ph<.20?vec3(.96,.98,1.04):vec3(1.));base=mix(base,mix(pc,vec3(dot(pc,vec3(.33))),.3),in1);rough=mix(rough,ph<.20?.80:.94,in1);
   float bd=(1.-smoothstep(.030,.045+px*.6,abs(e-.005)))*min(1.,.075/max(px,.02));seal=bd*smoothstep(.22,.42,vn(p*1.7+9.));dip=in1*.0+bd;}
  else if(ph>.50)seal=(1.-smoothstep(.022,.040+px*.6,abs(lq.x+(fbm(p*.45)-.47)*1.7)))*min(1.,.06/max(px,.02))*smoothstep(4.6,3.9,abs(lq.y))*smoothstep(.22,.42,vn(p*.8+2.));
  seal=max(seal,(1.-smoothstep(.022,.040+px*.6,abs(dist-4.7+(fbm(p*.4+9.)-.47)*.6)))*min(1.,.06/max(px,.02))*smoothstep(.44,.56,vn(p*.045+60.))*smoothstep(.2,.42,vn(p*.8+12.)));}}
 // Open cracks wander for tens of metres. Where the road has worn most they join into a net.
 float near=1.-smoothstep(.03,.14,px),ck=0.;if(near>.01){float f=fbm(p*.155+3.)+.045*fbm(p*2.9)-.49,gd=fwidth(f)/max(px,1e-4);float d=abs(f)/max(gd,.012),w=.007+.010*vn(p*.8);float on=smoothstep(.28,.50,vn(p*.10+(m==1?9.:4.)))*smoothstep(.22,.46,vn(p*1.6+6.));ck=clamp((w+px*.5-d)/max(px,.004),0.,1.)*min(1.,w*2.6/max(px,.004))*on;
  float net=smoothstep(.50,.68,vn(p*.17+4.));float n2=1.-smoothstep(.010,.034,px);if(net*n2>.01){vec3 ce=cells(p*1.55+(vec2(vn(p*3.1),vn(p*3.1+7.))-.5)*.5);ck=max(ck,(1.-smoothstep(.0,.030+px*1.2,ce.x))*net*n2*smoothstep(.30,.60,vn(p*1.9+6.))*.8);}}
 base=mix(base,vec3(.022,.022,.024)*(.8+.5*vn(p*9.)),clamp(seal*.85,0.,1.));rough=mix(rough,.55,seal*.8);
 if(m==1&&px<.35){ // cast iron covers in the lanes and grates along the curb, also illustration
  vec2 ci=floor(p/21.),cc=(ci+.15+.7*h22(ci+17.))*21.,r=p-cc;float d=length(r);vec2 ex=dFdx(p),ey=dFdy(p),dg=vec2(dFdx(dist),dFdy(dist));float dt=ex.x*ey.y-ex.y*ey.x;dg=abs(dt)>1e-9?vec2(dg.x*ey.y-dg.y*ex.y,dg.y*ex.x-dg.x*ey.x)/dt:vec2(0);float dc=dist-dot(r,dg);
  if(d<.62&&dc>2.5&&dc<7.4){float ring=smoothstep(.62,.55,d),lid=smoothstep(.36,.345,d),stud=step(.5,fract(r.x*9.))*step(.5,fract(r.y*9.))*fadeTo(.11,p);base*=mix(1.,.72,ring*(1.-lid));base=mix(base,vec3(.062,.058,.054)*(.8+.7*stud)*(1.-.6*smoothstep(.02,.0,abs(d-.31))),lid);ck*=1.-lid;seal*=1.-lid;}
  float mv=.40-dc;if(abs(mv)<6.5&&h21(ci+29.)<.8){vec2 g2=normalize(dg+1e-6),rr=r-g2*mv;vec2 l2=vec2(dot(rr,vec2(-g2.y,g2.x)),dot(rr,g2));float bx=max(abs(l2.x)-.36,abs(l2.y)-.24);if(bx<.12){float ins=smoothstep(.004+px*.5,-.004-px*.5,bx);float bar=mix(.45,smoothstep(.30,.42,abs(fract(l2.x/.058)-.5))*step(abs(l2.y),.205),1.-smoothstep(.008,.03,px));base=mix(base*mix(.70,1.,smoothstep(0.,.12,bx)),mix(vec3(.075,.068,.060),vec3(.006),1.-bar),ins);ck*=1.-ins;}}}
 base*=1.-.72*ck;
 if(m!=1){float oil=smoothstep(.70,.86,vn(p*.9+31.))*vn(p*3.);base*=1.-.50*oil*(m==6||m==4?1.:.4);rough-=.2*oil;}
 // Dried road salt in the cold months.
 float salt=smoothstep(.40,.16,uGrass)*(m==1?1.:.6);if(salt>.01){float sl=salt*(.28+.5*smoothstep(.35,.7,blot))*(.45+.55*vn(p*vec2(7.3)))*(m==1?1.-.55*smoothstep(.5,.1,abs(fract(dist/1.7)-.5)):1.);base=mix(base,vec3(.30,.31,.32),sl*.42*(1.-.7*uWet));}
 if(m==9){base=vec3(.030,.150,.082)*(.80+.22*mid+.20*big);if(fa>.01)base*=mix(1.,.78+.42*vn(p*118.),fa);base=mix(base,vec3(.09,.092,.09),smoothstep(.60,.80,vn(p*2.2+3.)*.55+vn(p*9.)*.45)*.75);base*=1.-.6*ck;}
 sAlb=base;sRough=clamp(rough,.42,.96);{float nz=1.-smoothstep(.004,.018,px);if(nz>.01)sN=normalize(vec3((vn(p*96.)-.5)*.55*nz,1.,(vn(p*96.+17.)-.5)*.55*nz)+vec3(sN.x,0.,sN.z));}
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
