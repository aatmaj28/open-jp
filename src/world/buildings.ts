// Materials and meshes for buildings: siding, masonry, roofing, glass with rooms behind it, and shop signs.
import * as THREE from 'three';
import { surface } from '../engine/shared';
import type { SignSpec } from './buildgen';

export const shellMat = surface(new THREE.MeshStandardMaterial({ roughness: .9 }), {
  key: 'shell', vpars: 'attribute vec4 aC;attribute float aB;flat varying float vK;varying vec3 vC;varying float vB;', vmain: 'vK=aC.w*255.;vC=aC.rgb;vB=aB;', pars: 'flat varying float vK;varying vec3 vC;varying float vB;',
  surf: `int k=int(vK+.5);vec3 c=pow(vC,vec3(2.2));vec3 n=sN;vec2 t=normalize(vec2(n.z,-n.x)+1e-5);float u=dot(vW.xz,t),v=vW.y;vec2 p=vec2(u,v);sPorous=abs(n.y)>.5?.6:.35;float up=n.y;
 if(k<=6&&v<vB&&up<.5){k=30;}
 float big=fbm(vec2(u*.35+t.x*7.,v*.3)),streak=fbm(vec2(u*3.1,v*.22+t.y*5.));
 if(k==0){ // clapboard: each board leans out over the one below
  float e=.108,f=fract(v/e),id=floor(v/e);float d=fadeTo(e*.5,vec2(v,v));float sh=smoothstep(.80,.99,f);c*=.90+.12*big+.05*(h21(vec2(id,floor(u/3.1+h11(id)*3.)))-.5);c*=mix(1.-.055,1.-.44*sh,d);sN=normalize(n+vec3(0,.11*d,0));c*=1.-.10*smoothstep(.5,.8,streak);c=mix(c,c*vec3(.86,.84,.78),smoothstep(1.4,0.,v-vB)*.45);sRough=.72;
 }else if(k==1){ // wood shingles
  float e=.135,id=floor(v/e),f=fract(v/e);float w=.13;float q=u/w+h11(id*1.7)*5.;q+=.35*sin(q*2.1+id);float ix=floor(q);float r=h21(vec2(ix,id));float d=fadeTo(e*.6,p);float sh=smoothstep(.80,.98,f+.06*(r-.5));float gp=grid(q,.05);c*=mix(1.,(.80+.38*r),d)*(.88+.2*big);c*=mix(.93,1.-.5*max(sh,gp*.8),d);sN=normalize(n+vec3(t.x*(r-.5)*.14,.10,t.y*(r-.5)*.14)*d);c*=1.-.12*smoothstep(.5,.8,streak);sRough=.88;
 }else if(k==2){ // brick in running bond with lime mortar
  vec2 b=vec2(u/.2032,v/.0677);float row=floor(b.y);b.x+=.5*mod(row,2.);vec2 i=floor(b);float r=h21(i),d=fadeTo(.05,p);float hd=step(5.5,mod(row,6.5));float j=max(grid(b.x,.028),grid(b.y,.075));vec3 bc=c*(.72+.55*r);bc=mix(bc,c*vec3(.50,.46,.52),step(.90,h21(i+7.)));bc=mix(bc,c*vec3(1.35,1.25,1.05),step(.94,h21(i+3.)));bc*=.86+.22*vn(p*42.);vec3 mo=mix(vec3(.30,.275,.24),c,.25);vec3 av=mix(c*.86,mo,.15);c=mix(av,mix(bc,mo*(.85+.25*vn(p*60.)),j),d);c*=.84+.28*big;c*=1.-.16*smoothstep(.52,.8,streak);sN=normalize(n+vec3(t.x*(r-.5),(h21(i+5.)-.5),t.y*(r-.5))*.07*d);sAO=1.-.35*j*d;sRough=.9;
 }else if(k==3){ // coursed rubble stone
  vec2 q=vec2(u/.52,v/.30);q.x+=h11(floor(q.y))*.7;vec3 z=cells(q);float d=fadeTo(.2,p);float j=1.-smoothstep(.02,.06+fwidth(z.x),z.x);vec3 sc=c*(.66+.62*z.y);sc=mix(sc,sc*vec3(1.14,1.0,.84),step(.6,h11(z.y*17.)));sc=mix(sc,sc*vec3(.9,.93,1.05),step(.75,h11(z.y*37.)));sc*=.82+.34*fbm(p*7.);c=mix(c*.95,mix(sc,vec3(.36,.34,.30),j*.75),d);c*=.84+.26*big;sN=normalize(n+vec3(t.x,.6,t.y)*(z.y-.5)*.22*d+vec3(t.x*(vn(p*9.)-.5),vn(p*9.+4.)-.5,t.y*(vn(p*9.)-.5))*.28*d);sAO=1.-.4*j*d;sRough=.93;
 }else if(k==4||k==5){c*=.86+.2*big+.10*(vn(p*24.)-.5)*fadeTo(.05,p);c*=1.-.2*smoothstep(.5,.82,streak);if(k==5){float j=max(grid(u/1.8,.004),grid(v/1.2,.005));c*=1.-.35*j*step(up,.5);}sRough=.92;
 }else if(k==6){float f=abs(fract(u/.3)-.5)*2.;float d=fadeTo(.15,p)*step(up,.5);c*=mix(1.,.86+.2*smoothstep(.75,.95,f),d);c*=.9+.14*big;sRough=.5;sMetal=.35;
 }else if(k==7){c*=.93+.10*vn(vec2(u*2.,v*2.)+vW.xz);sRough=.58;
 }else if(k==8||k==9||k==19){ // laid roofing: shingle, slate or tile, in courses running along the slope
  vec3 r=normalize(cross(vec3(0,1,0),n)+vec3(1e-5,0,0)),s=cross(n,r);vec2 q=vec2(dot(vW,r),dot(vW,s));float e=k==9?.20:.142,w=k==9?.26:.32;float id=floor(q.y/e),f=fract(q.y/e);float x=q.x/w+.5*mod(id,2.)+h11(id)*.18;float rr=h21(vec2(floor(x),id));float d=fadeTo(e*.6,q);float bb=fbm(q*.45);c*=.83+.34*bb;c*=mix(1.,(k==9?.68:.80)+(k==9?.62:.40)*rr,d);if(k==9)c=mix(c,c*vec3(1.08,.95,1.02),step(.7,h21(vec2(floor(x),id)+9.))*d);float ed=smoothstep(.86,.99,f);c*=mix(.95,1.-.52*max(ed,grid(x,.018)*.8),d);c*=1.-.22*smoothstep(.5,.85,fbm(vec2(q.x*2.6,q.y*.24)));c*=.92+.16*(vn(q*70.)-.5)*fadeTo(.02,q)*2.;sN=normalize(n+s*(.05-.10*ed)*d+r*(rr-.5)*.05*d);sRough=k==9?.55:.93;
 }else if(k==10||k==11){vec2 q=vW.xz;float bb=fbm(q*.35),pd=smoothstep(.48,.62,fbm(q*.16+5.));c*=k==10?.80+.28*bb:.75+.35*vn(q*30.)*fadeTo(.05,q)+.15*bb;c=mix(c,c*vec3(.72,.72,.70),pd*.6);if(k==10)c*=1.-.22*max(grid(q.x/3.05,.006),grid(q.y/9.,.003));sRough=k==10?.72:.95;
 }else if(k==12){float b=fract((abs(n.y)>.5?dot(vW.xz,vec2(.7071)):v)/.09);c*=(.85+.25*h11(floor(dot(vW.xz,vec2(.7071))/.09)))*mix(1.,1.-.5*step(.93,b),fadeTo(.05,vW.xz));c*=.85+.3*big;sRough=.75;
 }else if(k==13){float b=fract(dot(vW.xz,vec2(.7071))/.085);c*=mix(1.,1.-.3*step(.92,b),fadeTo(.05,vW.xz));sRough=.5;
 }else if(k==14){sRough=.32;c*=.95;}
 else if(k==15){c*=.88+.2*vn(p*vec2(1.5,3.));sRough=.95;sTrans=.35;}
 else if(k==16){float d=fadeTo(.06,p);float f=fract(v/.055);c*=mix(.62,.42+.6*smoothstep(.1,.7,f),d);sRough=.6;}
 else if(k==17){sRough=.45;sMetal=.4;c*=.8;}
 else if(k==18){c*=.80+.26*vn(p*3.)+.34*(vn(p*85.+vW.xz*31.)-.5)*fadeTo(.025,p);c*=1.-.22*smoothstep(.5,.8,streak);sN=normalize(n+vec3(vn(vW.xy*30.)-.5,vn(vW.yz*30.)-.5,vn(vW.zx*30.)-.5)*.12*fadeTo(.06,p));sRough=.82;}
 else if(k==20){c*=.72+.5*fbm(vec2(u*6.,v*.7)+vW.xz*3.);sRough=.92;}
 else if(k==21){c*=.55;sEmi=vC*vC*uNight*7.;sRough=.3;}
 else if(k==22){vec2 q=vec2(u+v,u-v)/.075;float l=max(grid(q.x,.05),grid(q.y,.05));if(l<.42*fadeTo(.12,p))discard;c*=.7;sMetal=.6;sRough=.5;}
 else if(k==23){sEmi=vC*vC*1.6;sRough=.3;}
 else if(k==30){ // foundation: rubble, brick or parged concrete under the first floor
  float h=h11(floor(vB*13.));vec3 z=cells(vec2(u/.46,v/.27));float d=fadeTo(.2,p);vec3 fs=vec3(.27,.255,.235)*(.65+.6*z.y)*(.85+.3*vn(p*8.));fs=mix(vec3(.25,.24,.22),mix(fs,vec3(.33,.315,.29),1.-smoothstep(.02,.07,z.x)),d);vec3 pg=vec3(.32,.31,.29)*(.84+.3*big);c=h<.6?fs:pg;c*=1.-.25*smoothstep(.6,0.,v-(vB-1.));sRough=.95;}
 sAlb=c;`,
});
shellMat.side = THREE.FrontSide;

const uLit = { value: .45 };
export const windowsLit = uLit;
export const glassMat = surface(new THREE.MeshStandardMaterial({ roughness: .06, envMapIntensity: 1 }), {
  key: 'glass', vpars: 'attribute vec4 aUV;attribute vec4 aS;attribute vec4 aC;varying vec4 vU;flat varying vec4 vS;flat varying vec3 vC;', vmain: 'vU=aUV;vS=aS;vC=aC.rgb;', pars: 'uniform float uLit;varying vec4 vU;flat varying vec4 vS;flat varying vec3 vC;', noWeather: true,
  surf: `float kd=vS.x,sd=vS.y,shop=vS.z;vec2 p=vU.xy,s=vU.zw;vec3 n=sN,t=vec3(n.z,0,-n.x);float pix=max(fwidth(p.x),fwidth(p.y));
 float fr=0.;float e=kd>4.5&&kd<6.5?.045:kd>5.5?.02:.052;vec2 b=min(p,s-p);fr=1.-smoothstep(e-pix*.5,e+pix*.5,min(b.x,b.y));float mid=s.y*.5;bool sash=kd<2.5;
 if(sash){float r=abs(p.y-mid);fr=max(fr,1.-smoothstep(.026-pix*.5,.026+pix*.5,r));float mw=.0125,cov=clamp(mw*2./pix,0.,1.);float nx=kd>1.5?3.:kd>.5?2.:0.,ny=kd>1.5?2.:0.;if(nx>0.){vec2 q=vec2((p.x-e)/(s.x-2.*e)*nx,mod(p.y,mid)/mid*max(ny,1.));vec2 w=vec2((s.x-2.*e)/nx,mid/max(ny,1.));float lx=abs(fract(q.x-.5)-.5)*w.x,ly=ny>0.?abs(fract(q.y-.5)-.5)*w.y:9.;fr=max(fr,(1.-smoothstep(mw-pix*.5,mw+pix*.5,min(lx,ly)))*cov);}}
 if(kd>6.5&&kd<7.5){float lx=abs(fract(p.x/s.x*3.-.5)-.5)*s.x/3.,ly=abs(fract(p.y/.62-.5)-.5)*.62;fr=max(fr,1.-smoothstep(.014,.014+pix,min(lx,ly)));}
 if(kd>4.5&&kd<5.5&&s.y>1.6)fr=max(fr,1.-smoothstep(.02,.02+pix,abs(p.y-(s.y-.52))));
 // The upper sash sits a little proud of the lower one.
 float shade=1.;if(sash){float below=mid-p.y;shade*=mix(.62,1.,smoothstep(0.,.07,below))*step(0.,below)+step(below,0.);}shade*=mix(.55,1.,smoothstep(e,e+.10,s.y-p.y))*mix(.75,1.,smoothstep(e,e+.05,b.x));
 // A room behind the glass, found by following the line of sight.
 vec3 V=normalize(vW-cameraPosition);vec3 d=vec3(dot(V,t),V.y,-dot(V,n));d.z=max(d.z,.04);bool big=kd>4.5&&kd<6.5;float D=big?6.5:3.6;vec2 rs=big?vec2(5.5,3.1):vec2(3.4,2.65);vec2 o=big?vec2(mod(dot(vW,t)+sd*3.,rs.x),p.y+.5):vec2(p.x+rs.x*.5-s.x*.5+(sd-.5),p.y+.75);
 vec2 tw=vec2((d.x>0.?rs.x-o.x:-o.x)/(abs(d.x)<1e-4?1e-4:d.x),(d.y>0.?rs.y-o.y:-o.y)/(abs(d.y)<1e-4?1e-4:d.y));float tz=D/d.z,tt=min(min(tw.x,tw.y),tz);vec3 h=vec3(o,0.)+d*tt;float r1=h11(sd*913.),r2=h11(sd*577.),r3=h11(sd*271.);
 vec3 wall=mix(mix(vec3(.62,.56,.46),vec3(.50,.54,.52),r1),vec3(.66,.60,.55),r2);if(big)wall=vec3(.62,.60,.56);vec3 rc=wall;if(tt==tw.y)rc=d.y>0.?vec3(.74,.72,.68):mix(vec3(.20,.13,.08),vec3(.26,.24,.22),r3);else if(tt==tz){rc=wall*.92;vec2 q=h.xy;float pic=step(abs(q.x-rs.x*(.3+.4*r1)),.42)*step(abs(q.y-1.6),.34);rc=mix(rc,mix(vec3(.16,.13,.12),vec3(.42,.36,.27),r3),pic*.8);rc=mix(rc,vec3(.15,.10,.07)*(.7+r2),step(q.y,.85+.4*r2)*step(.25,fract(q.x*.37+r1)));if(big){float sh=step(.5,fract(q.y/.42))*step(.25,q.y)*step(q.y,2.3);vec2 g=floor(vec2(q.x/.16,q.y/.42));float gg=h21(g+1.);rc=mix(rc,mix(vec3(.30,.21,.13),mix(vec3(.42,.12,.09),mix(vec3(.12,.22,.26),vec3(.50,.44,.32),h21(g+3.)),step(.4,gg)),.75)*(.45+.8*h21(g+7.)),sh*.8);}}
 if(big){for(int i=0;i<2;i++){float z=.55+float(i)*1.5;float tq=z/d.z;if(tq<tt){vec3 q=vec3(o,0.)+d*tq;float cx=floor(q.x/.62),r=h21(vec2(cx,sd*91.+float(i)));float hh=(i==0?.62:1.25)+(i==0?.3:.5)*r;if(q.y<hh&&r>(i==0?.62:.42)){float shelf=floor(q.y/.24);vec2 gq=vec2(floor(q.x/(.09+.12*h11(shelf+cx))),shelf);float gr=h21(gq+cx);float gh=.35+.6*h21(gq+cx+5.);{float gx=abs(fract(q.x/(.09+.12*h11(shelf+cx)))-.5)*2.,gy=fract(q.y/.24)/gh;if(gr>.45)gh*=step(gx,mix(.86,.34,smoothstep(.55,.8,gy)));else gh*=step(gx,.9);}vec3 wood=mix(vec3(.17,.12,.08),vec3(.44,.42,.38),step(.5,fract(r*7.)));vec3 good=mix(mix(vec3(.40,.38,.33),vec3(.17,.14,.12),fract(gr*13.)),mix(vec3(.30,.10,.07),vec3(.10,.17,.18),step(.5,fract(gr*57.))),step(.86,gr))*(.45+.7*fract(gr*31.));float on=step(hh-.55-.3*r,q.y);if(on>.5&&fract(q.y/.24)>gh&&q.y>hh-.24)continue;rc=mix(wood,mix(wood*.35,good,step(fract(q.y/.24),gh)),on)*(.45+.4*fract(r*17.));h=q;break;}}}}
 float dep=h.z/D;float ao=mix(1.,.45,dep)*(.55+.45*smoothstep(0.,.5,h.y));
 // Curtains and blinds hang just inside.
 float cv=0.;vec3 cc=mix(vec3(.80,.77,.70),vec3(.62,.60,.56),r2);if(r3>.85)cc=mix(vec3(.45,.30,.26),vec3(.30,.38,.42),r1);vec2 g=p/s;if(!big&&kd<3.5&&kd!=3.){if(r1<.34){float dr=.22+.5*h11(sd*31.);cv=step(1.-dr,g.y);cc*=.93+.07*step(.5,fract(p.y/.05));}else if(r1<.74){float w=.16+.20*r2;cv=step(g.x,w)+step(1.-w,g.x);cv=max(cv,step(.93,g.y));cc*=.72+.3*(.5+.5*sin(p.x*95.+sin(p.y*3.)*.6));}else if(r1<.84){cv=.62;cc*=.9+.1*sin(p.x*130.);}}cv=clamp(cv,0.,1.);
 vec3 sk=skyAt(normalize(vec3(n.x,.45,n.z)));float day=1.-uNight;float in0=dot(sk,vec3(.3,.5,.2));
 vec3 room=rc*sk*(big?mix(.30,.05,smoothstep(0.,.55,dep)):.06)*ao*mix(1.,.35,dep),cur=cc*sk*.26;
 // Evening light: some homes are lit, each with its own warm lamp. Shops stay bright.
 float want=big?.86:uLit,lit=step(h11(sd*733.+floor(sd*50.)),want)*(big?max(uNight,.5):uNight);float tone=h11(sd*389.);vec3 lamp=big?mix(vec3(1.,.72,.42),vec3(1.,.84,.62),tone):mix(vec3(1.,.47,.15),vec3(1.,.66,.34),tone);if(!big&&tone>.94)lamp=vec3(.55,.70,1.);float pw=big?.62:mix(.12,.5,h11(sd*151.));
 vec2 lp=vec2(rs.x*(.25+.5*r2),big?rs.y-.15:1.35);float ld=length(h.xy-lp)*.8+abs(h.z-D*.6)*.35;float spot=big?.42+.9*exp(-pow((fract(h.x/1.35)-.5)*3.2,2.))*mix(1.,.45,dep)*smoothstep(-.2,2.4,h.y):1.5/(1.+ld*ld*.9);if(big&&tt==tw.y&&d.y>0.)spot=.5+2.6*smoothstep(.10,.05,length(vec2(fract(h.x/1.35)-.5,fract(h.z/1.6)-.5)));room+=rc*lamp*lit*pw*spot;cur+=cc*lamp*lit*pw*.42*(1.-.35*g.y);
 vec3 inside=mix(room,cur,cv)*shade;vec3 fc=pow(vC,vec3(2.2));
 vec3 R=reflect(V,n);float az=atan(R.z,R.x);float sky=.07+.16*vn(vec2(az*3.+vW.x*.03,3.))+.07*vn(vec2(az*11.+vW.z*.05,9.))+.035*vn(vec2(az*47.,2.))+.02*vn(vec2(az*130.,R.y*40.));float vis=smoothstep(sky-.012,sky+.03,R.y);
 float wob=(vn(p*3.1+sd*50.)-.5)*.012+(sd-.5)*.012;sAlb=mix(vec3(.006),fc*.9,fr);sEmi=inside*(1.-fr)*.92;sRough=mix(.035,.55,fr);sN=normalize(n+(t*wob+vec3(0,wob*.7,0))*(1.-fr));sAO=mix(mix(.27,1.,vis),shade*.5+.5,fr);sPorous=0.;if(fr<.5)sMetal=.0;`,
  light: 'reflectedLight.indirectSpecular*=1.25;reflectedLight.directDiffuse*=mix(1.,1.,sAO);',
});
glassMat.userData.uniforms = { uLit };

/** Split a big mesh into square cells that share one vertex buffer, so cells out of view cost nothing. */
export function cells(o: any, mat: THREE.Material, make: (o: any, m: THREE.Material) => THREE.Mesh | null, size: number) {
  const whole = make(o, mat); if (!whole) return []; const by = new Map<string, number[]>(), P = o.p as Float32Array, I = o.i as Uint32Array; for (let t = 0; t < I.length; t += 3) { const v = I[t] * 3, k = `${Math.floor(P[v] / size)},${Math.floor(P[v + 2] / size)}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(I[t], I[t + 1], I[t + 2]); }
  return [...by.values()].map(l => { const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(whole.geometry.attributes)) g.setAttribute(n, a); g.setIndex(new THREE.BufferAttribute(new Uint32Array(l), 1)); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) b.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.castShadow = whole.castShadow; m.receiveShadow = true; m.userData = whole.userData; return m; });
}

export function meshFrom(o: any, mat: THREE.Material, cast = true) {
  if (!o.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.n, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(o.c, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(o.b, 1)); g.setIndex(new THREE.BufferAttribute(o.i, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.userData.id = o.id; return m;
}
export function glassFrom(o: any) {
  if (!o.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.n, 3)); g.setAttribute('aUV', new THREE.BufferAttribute(o.uv, 4)); g.setAttribute('aS', new THREE.BufferAttribute(o.s, 4)); g.setAttribute('aC', new THREE.BufferAttribute(o.c, 4, true)); g.setIndex(new THREE.BufferAttribute(o.i, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, glassMat); m.receiveShadow = true; m.userData.id = o.id; return m;
}

const signTex: THREE.CanvasTexture[] = [];
/** Shop names from OpenStreetMap in plain lettering. The lettering style is illustrative, and no logos are drawn. */
export function signMesh(list: SignSpec[]) {
  if (!list.length) return null; const W = 2048, rowH = 96, c = document.createElement('canvas'); c.width = W; const scale = 150; let x = 0, y = 0; const at: number[][] = []; for (const s of list) { const w = Math.min(W, Math.round(s.w * scale)), h = Math.min(rowH, Math.round(s.h * scale)); if (x + w > W) { x = 0; y += rowH + 4; } at.push([x, y, w, h]); x += w + 4; } c.height = Math.pow(2, Math.ceil(Math.log2(y + rowH + 4))); const g = c.getContext('2d')!; const F = ['600 {}px "Gill Sans","Avenir Next",sans-serif', '700 {}px Georgia,"Times New Roman",serif', '600 {}px "Avenir Next","Helvetica Neue",Arial,sans-serif', 'italic 600 {}px Georgia,serif', '700 {}px Futura,"Trebuchet MS",sans-serif'];
  const p: number[] = [], n: number[] = [], uv: number[] = [], i: number[] = []; list.forEach((s, k) => { const [a, b, w, h] = at[k]; g.fillStyle = `rgb(${s.bg.map(Math.round)})`; g.fillRect(a, b, w, h); g.strokeStyle = `rgba(${s.fg.map(Math.round)},.35)`; g.lineWidth = 2; if (s.font % 2) g.strokeRect(a + 6, b + 6, w - 12, h - 12); g.fillStyle = `rgb(${s.fg.map(Math.round)})`; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = h * .62; do { g.font = F[s.font].replace('{}', String(Math.round(z))); z *= .95; } while (g.measureText(s.t).width > w * .9 && z > 10); g.fillText(s.t, a + w / 2, b + h / 2 + 2);
    const q = p.length / 3, H = c.height; for (const [e, f] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { p.push(s.p[0] + s.d[0] * e * s.w, s.p[2] + f * s.h, -(s.p[1] + s.d[1] * e * s.w)); n.push(s.n[0], 0, -s.n[1]); uv.push((a + (e + .5) * w) / W, 1 - (b + (.5 - f) * h) / H); } i.push(q, q + 1, q + 2, q, q + 2, q + 3); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; signTex.push(t); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(i);
  const m = surface(new THREE.MeshStandardMaterial({ map: t }), { key: 'sign', vpars: 'varying vec2 vQ;', vmain: 'vQ=uv;', pars: 'uniform sampler2D uSign;varying vec2 vQ;', surf: 'vec3 c=texture2D(uSign,vQ).rgb;sAlb=c*.86;sRough=.5;sEmi=c*uNight*.42;' }); m.userData.uniforms = { uSign: { value: t } }; const M = new THREE.Mesh(G, m); M.receiveShadow = true; return M;
}
