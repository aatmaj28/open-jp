// Materials and meshes for buildings: siding, masonry, roofing, glass with rooms behind it, and shop signs.
import * as THREE from 'three';
import { CLOUD_AT } from '../engine/clouds';
import { materials, surface } from '../engine/shared';
import type { SignSpec } from './buildgen';
import { COUNT, isOpen } from './hours';

export const shellMat = surface(new THREE.MeshStandardMaterial({ roughness: .9 }), {
  key: 'shell', ink: 'ink(inkOf(vI0),1.);', vpost: 'if(aB<-776.&&aB>-778.){float d=distance(wp0.xyz,cameraPosition),r=-777.-aB,m=max(r,.55*d*uPix*(1.-smoothstep(90.,170.,d)));wp0.xyz+=vWN*(m-r);vC=mix(vec3(.62,.66,.70),vC,.25+.75*r/m);}', vpars: 'uniform float uPix;attribute vec4 aC;attribute float aB,aI;flat varying float vK;varying vec3 vC;flat varying float vB;flat varying highp float vI0;', vmain: 'vK=aC.w*255.;vC=aC.rgb;vB=aB;vI0=aI;', pars: 'flat varying float vK;varying vec3 vC;flat varying float vB;flat varying highp float vI0;',
  surf: `int k=int(vK+.5);vec3 c=pow(vC,vec3(2.2));vec3 n=sN;vec2 t=normalize(vec2(n.z,-n.x)+1e-5);float u=dot(vW.xz,t),v=vW.y;vec2 p=vec2(u,v);sPorous=abs(n.y)>.5?.6:.35;float up=n.y;
 if(k<=6&&v<vB&&up<.5){k=30;}
 float big=fbm(vec2(u*.35+t.x*7.,v*.3)),streak=fbm(vec2(u*3.1,v*.22+t.y*5.));
 // How far the shadow of a small ledge falls down the wall, in metres for each metre it stands out.
 float lit=dot(uKey,n),fall=lit>.02?clamp(max(uKey.y,0.)/max(lit,.12),0.,3.):.9;
 if(k==0){ // clapboard: each board leans out over the one below, and its lower edge throws a line of shade
  float e=.108,f=fract(v/e),id=floor(v/e),pv=fwidth(v),d=1.-smoothstep(.018,.075,pv);float tn=h21(vec2(id,floor(u/3.1+h11(id)*3.)));c*=.92+.10*big+.07*(tn-.5);
  float dr=clamp(.009*fall/e,.06,.17)*(lit>.02?1.:1.6),sh=smoothstep(1.-dr-pv/e*.6,1.-dr+pv/e*.6,f),ln=1.-smoothstep(0.,.05+pv/e*.7,f);float avg=1.-dr*.50;c*=mix(avg,(1.-(lit>.02?.56:.30)*sh)*(1.-.30*ln)*(.97+.07*f),d);
  float jn=(1.-smoothstep(.002,.004+pv*.5,min(fract(u/3.1+h11(id)*3.),1.-fract(u/3.1+h11(id)*3.))*3.1));c*=1.-.35*jn*(1.-smoothstep(.004,.02,pv));
  float gr=1.-smoothstep(.002,.007,pv);if(gr>.01&&uFine>.5)c*=1.+(vn(vec2(u*7.,v*160.))-.5)*.12*gr;sN=normalize(n+vec3(0,mix(0.,.16,d)*(1.-sh),0));c*=1.-.12*smoothstep(.5,.8,streak);c=mix(c,c*vec3(.84,.82,.76),smoothstep(1.2,0.,v-vB)*.45);sRough=.66;
 }else if(k==1){ // wood shingles, each one a little different, with shade under every butt
  float e=.135,id=floor(v/e),f=fract(v/e),pv=fwidth(v);float w=.13;float q=u/w+h11(id*1.7)*5.;q+=.35*sin(q*2.1+id);float ix=floor(q);float r=h21(vec2(ix,id)),r2=h21(vec2(ix+31.,id));float d=1.-smoothstep(.022,.085,pv);float dr=clamp(.011*fall/e,.07,.19)*(lit>.02?1.:1.5),ed=.05*(r2-.5),sh=smoothstep(1.-dr-pv/e*.6,1.-dr+pv/e*.6,f+ed);float gp=grid(q,.045);c*=mix(vec3(1.-dr*.45),(.76+.46*r)*mix(vec3(1.),vec3(1.06,1.,.92),r2),d)*(.88+.2*big);c*=mix(1.,(1.-(lit>.02?.58:.34)*max(sh,gp*.85))*(1.-.22*smoothstep(.06,0.,f)),d);
  float gr=1.-smoothstep(.002,.007,pv);if(gr>.01&&uFine>.5)c*=1.+(vn(vec2(u*150.,v*6.+r*9.))-.5)*.26*gr;sN=normalize(n+vec3(t.x*(r-.5)*.22,.10,t.y*(r-.5)*.22)*d*(1.-sh));c*=1.-.14*smoothstep(.5,.8,streak);sRough=.86;
 }else if(k==2){ // brick in running bond with lime mortar
  // Close up each brick shows. Further off, what the eye keeps is the darker header courses, clouded firing and weathering, so those carry on at larger sizes.
  vec2 b=vec2(u/.2032,v/.0677);float row=floor(b.y);b.x+=.5*mod(row,2.);vec2 i=floor(b);float r=h21(i),d=fadeTo(.085,p),j=max(grid(b.x,.028),grid(b.y,.075));c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.86)*.92;
  vec3 bc=c*(.72+.55*r);bc=mix(bc,c*vec3(.50,.46,.52),step(.90,h21(i+7.)));bc=mix(bc,c*vec3(1.35,1.25,1.05),step(.94,h21(i+3.)));vec3 mo=mix(vec3(.30,.275,.24),c,.25);if(fadeTo(.02,p)>.01){bc*=.86+.22*vn(p*42.);mo*=.85+.25*vn(p*60.);}
  float hd=abs(fract(b.y/6.+.08)-.5)*2.,d2=fadeTo(.30,p),d3=fadeTo(1.1,p);vec3 av=mix(c*.90,mo,.17);av*=1.+(.34*(vn(vec2(u/.42,v/.0677))-.5)*fadeTo(.14,p)+.30*(vn(vec2(u/.9+3.,v/.21))-.5))*d2+.24*(vn(vec2(u/2.6,v/.55+9.))-.5)*d3;av*=1.-.17*smoothstep(.80,.92,hd)*d2;
  c=mix(av,mix(bc,mo,j)*(1.-.12*smoothstep(.80,.92,hd)),d);c*=.80+.36*big;c*=1.-.20*smoothstep(.50,.8,streak);sN=normalize(n+vec3(t.x*(r-.5),(h21(i+5.)-.5),t.y*(r-.5))*.07*d);sAO=1.-.35*j*d;sRough=.9;
 }else if(k==3){ // coursed rubble stone
  vec2 q=vec2(u/.52,v/.30);q.x+=h11(floor(q.y))*.7;float d=fadeTo(.2,p);vec3 z=d>.01?cells(q):vec3(.3,.5,0.);float j=1.-smoothstep(.02,.06+fwidth(z.x),z.x);vec3 sc=c*(.66+.62*z.y);sc=mix(sc,sc*vec3(1.14,1.0,.84),step(.6,h11(z.y*17.)));sc=mix(sc,sc*vec3(.9,.93,1.05),step(.75,h11(z.y*37.)));sc*=.82+.34*fbm(p*7.);c=mix(c*.95,mix(sc,vec3(.36,.34,.30),j*.75),d);c*=.84+.26*big;sN=normalize(n+vec3(t.x,.6,t.y)*(z.y-.5)*.22*d+vec3(t.x*(vn(p*9.)-.5),vn(p*9.+4.)-.5,t.y*(vn(p*9.)-.5))*.28*d);sAO=1.-.4*j*d;sRough=.93;
 }else if(k==24){ // squared granite laid in courses, close in colour, with paler joints
  float ch=.36,row=floor(v/ch),r0=h11(row*1.31),bl=mix(.55,.95,r0),x=u/bl+r0*7.;x+=.22*sin(x*2.3+row);float ix=floor(x),r=h21(vec2(ix,row)),r2=h21(vec2(ix+9.,row)),d=fadeTo(.22,p);float j=max(grid(x,.016),grid(v/ch,.035));vec3 sc=c*(.84+.32*r)*mix(vec3(1.03,1.,.94),vec3(.97,1.,1.04),r2);sc*=.88+.24*vn(p*11.+r*9.)*fadeTo(.09,p)+.12*(1.-fadeTo(.09,p));c=mix(c*1.03,mix(sc,c*1.28+.02,j*.8),d);c*=.90+.18*big;c*=1.-.16*smoothstep(.5,.8,streak);sN=normalize(n+(vec3(t.x,0,t.y)*(vn(p*7.+r*5.)-.5)+vec3(0,vn(p*7.+3.)-.5,0))*.30*d*fadeTo(.1,p));sAO=1.-.25*j*d;sRough=.9;
 }else if(k==4||k==5){c*=.86+.2*big+.10*(vn(p*24.)-.5)*fadeTo(.05,p);c*=1.-.2*smoothstep(.5,.82,streak);if(k==5){float j=max(grid(u/1.8,.004),grid(v/1.2,.005));c*=1.-.35*j*step(up,.5);}sRough=.92;
 }else if(k==6){float f=abs(fract(u/.3)-.5)*2.;float d=fadeTo(.15,p)*step(up,.5);c*=mix(1.,.86+.2*smoothstep(.75,.95,f),d);c*=.9+.14*big;sRough=.5;sMetal=.35;
 }else if(k==7){c*=.95+.08*vn(vec2(u*2.,v*2.)+vW.xz);float gr=1.-smoothstep(.002,.008,fwidth(v)+fwidth(u));if(gr>.01&&uFine>.5)c*=1.+(vn(vec2(u*9.+vW.y*3.,v*9.)*vec2(12.,1.5))-.5)*.07*gr;sRough=.48;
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
 else if(k==26){ // carved granite of the Soldiers' Monument: large blocks with tight joints, darkened by a century and a half of rain
  float ch=.52,row=floor(vW.y/ch),r0=h11(row*1.7),x=u/(.8+.3*r0)+r0*5.,ix=floor(x),r=h21(vec2(ix,row)),d=fadeTo(.05,p),up=smoothstep(.75,.9,abs(n.y));float j=max(grid(x,.007)*(1.-up),grid(vW.y/ch,.011)*(1.-up));vec3 q=vW*1.;float run=vn(vec2((vW.x+vW.z)*3.1,vW.y*.45))*.6+vn(vec2((vW.x-vW.z)*7.,vW.y*.8+3.))*.4;c*=.86;c*=.90+.18*r;c*=mix(1.,.60,smoothstep(.42,.80,run)*(1.-.6*up));c*=mix(1.,.80,smoothstep(.45,.7,vn(q.xz*2.1+q.y*1.7)));c*=.84+.32*mix(.5,vn(q.xy*70.+q.zx*53.),fadeTo(.03,p));c=mix(c,c*vec3(.86,.93,.78),smoothstep(.55,.8,vn(q.zx*1.3+q.y*.6))*.5);c*=1.-.5*j*d;sRough=.88;}
 else if(k==20){c*=.72+.5*fbm(vec2(u*6.,v*.7)+vW.xz*3.);sRough=.92;}
 else if(k==21){c*=.55;sEmi=vC*vC*uNight*7.;sRough=.3;}
 else if(k==25){ // tower clock: gold strokes on a dark dial, showing the time of the scene
  vec2 q=vC.xy*2.-1.;float r=length(q),px=max(fwidth(q.x),fwidth(q.y)),a=atan(q.x,q.y)*.15915494;if(r>1.01)discard;float sg=abs(fract(a*12.-.5)-.5)/12.*6.2832*r,g=(1.-smoothstep(.028,.028+px,sg))*step(.66,r)*step(r,.88);g=max(g,1.-smoothstep(.012,.012+px,abs(r-.93)));float hd=0.;float hr=uClock/12.,mn=fract(uClock);for(int i=0;i<2;i++){float t2=(i==0?hr:mn)*6.2832;vec2 e=vec2(sin(t2),cos(t2));float al=dot(q,e),ac=abs(q.x*e.y-q.y*e.x);hd=max(hd,(1.-smoothstep(i==0?.045:.03,(i==0?.045:.03)+px,ac+max(al,0.)*.02))*step(-.14,al)*step(al,i==0?.5:.8));}if(vC.z>.5){c=mix(mix(vec3(.72,.71,.68),vec3(.03),g),vec3(.62,.05,.03),hd);sRough=.4;sEmi=c*uNight*1.1;}else{g=max(g,hd);c=mix(vec3(.018,.019,.022),vec3(.62,.45,.16),g);sRough=mix(.5,.35,g);sMetal=.3*g;sEmi=c*uNight*.5;}}
 else if(k==22){vec2 q=vec2(u+v,u-v)/.075;float l=max(grid(q.x,.05),grid(q.y,.05));if(l<.42*fadeTo(.12,p))discard;c*=.7;sMetal=.6;sRough=.5;}
 else if(k==23){sEmi=vC*vC*1.6;sRough=.3;}
 else if(k==28){ // the raised dots of a curb ramp
  vec2 q=vW.xz/.061,e=fract(q)-.5;float r=length(e),d=fadeTo(.05,vW.xz);c*=.80+.25*vn(vW.xz*3.);c=mix(c,vec3(.20,.18,.14),.45*smoothstep(.45,.8,vn(vW.xz*5.+3.)));c*=mix(.9,mix(.74,1.12,smoothstep(.34,.22,r)),d);sN=normalize(n+vec3(e.x,0.,e.y)*1.6*smoothstep(.36,.28,r)*step(.12,r)*d);sRough=.8;sPlow=.6;}
 else if(k==29){ // soil and bark around a street tree
  c*=.62+.75*vn(vW.xz*34.)*(.5+vn(vW.xz*11.));c=mix(c,vec3(.075,.11,.03),uGrass*.55*smoothstep(.52,.72,vn(vW.xz*4.+7.)));sN=normalize(n+vec3(vn(vW.xz*30.)-.5,0.,vn(vW.xz*30.+9.)-.5)*.9*fadeTo(.06,vW.xz));sRough=.97;}
 else if(k==31){if(uGrass<.45)discard;sRough=.6;}
 else if(k==27){ // plants in pots and window boxes: leaves in summer, gone in the cold months
  if(uGrass<.45)discard;vec3 q3=vW*1.;float a1=vn(q3.xy*34.+q3.z*21.),a2=vn(q3.zy*61.+q3.x*17.);if(a1*.6+a2*.4<.36)discard;bool fl=vC.r>vC.g*1.05;vec3 lf=mix(vec3(.035,.085,.018),vec3(.10,.19,.04),a2);c=fl?mix(lf,c,step(.52,a1)):lf*(.6+c.g*2.2);sN=normalize(n+vec3(a1-.5,a2-.2,h11(floor(a1*40.))-.5)*1.1);sTrans=.25;sRough=.8;}
 else if(k==30){ // foundation: rubble, brick or parged concrete under the first floor
  float h=h11(floor(vB*13.));float d=fadeTo(.14,p);
  if(h<.40){vec3 z=d>.01?cells(vec2(u/.40,v/.25)+vec2(0.,h*9.)):vec3(.3,.5,0.);float j=1.-smoothstep(.015,.055+fwidth(z.x),z.x);vec3 fs=mix(vec3(.23,.215,.20),vec3(.36,.335,.30),z.y);fs=mix(fs,fs*vec3(1.16,.96,.80),step(.7,h11(z.y*17.)));fs*=.74+.42*vn(p*11.)+.12*(vn(p*47.)-.5)*fadeTo(.03,p);c=mix(vec3(.265,.25,.225),mix(fs,vec3(.36,.345,.32),j*.8),d);c*=mix(1.,.72+.28*smoothstep(0.,.20,z.x),d);sN=normalize(n+(vec3(t.x,0.,t.y)*(vn(p*8.)-.5)+vec3(0.,vn(p*8.+4.)-.35,0.))*.55*d);}
  else if(h<.74){vec2 b=vec2(u/.2032,v/.0677);float row=floor(b.y);b.x+=.5*mod(row,2.);vec2 i=floor(b);float r=h21(i),d2=fadeTo(.085,p),j=max(grid(b.x,.03),grid(b.y,.08));vec3 bc=mix(vec3(.20,.070,.045),vec3(.34,.135,.088),r)*mix(vec3(1.),vec3(.60,.56,.62),step(.88,h21(i+7.)));bc*=.86+.24*vn(p*42.);c=mix(vec3(.235,.105,.075),mix(bc,vec3(.30,.275,.24),j),d2)*(.84+.3*big);c=mix(c,vec3(.36,.33,.30),smoothstep(.62,.85,vn(p*1.7+5.))*.30);sN=normalize(n+vec3(t.x*(r-.5),(h21(i+5.)-.5),t.y*(r-.5))*.09*d2);sAO=1.-.35*j*d2;}
  else{c=vec3(.33,.32,.30)*(.80+.34*big)*(.93+.14*vn(p*26.));float cr=abs(fbm(p*vec2(.9,.5)+h*40.)-.47);c*=1.-.35*(1.-smoothstep(.002,.007,cr))*fadeTo(.2,p);}
  c*=1.-.30*smoothstep(.6,0.,v-(vB-1.));c*=mix(1.,.62,smoothstep(vB-.07*fall-.02,vB-.01,v));sRough=.95;}
 sAlb=c;`,
});
shellMat.side = THREE.FrontSide;

// One dot for each place with recorded hours, lit when it is open.
const openNow = new Uint8Array(256), uOpen = { value: new THREE.DataTexture(openNow, 256, 1, THREE.RedFormat) }; let minute = -1;
/** Opens and closes the shops. day: 0 is Monday. */
export function setHours(day: number, h: number) { const k = day * 1440 + Math.floor(h * 60); if (k === minute) return; minute = k; for (let i = 1; i <= COUNT; i++) openNow[i] = isOpen(i, day, h) ? 255 : 0; uOpen.value.needsUpdate = true; }

const uLit = { value: .45 };
export const windowsLit = uLit;
export const glassMat = surface(new THREE.MeshStandardMaterial({ roughness: .06, envMapIntensity: 1 }), {
  key: 'glass', ink: 'ink(inkOf(vI0),.62);', vpars: 'attribute float aI;flat varying highp float vI0;attribute vec4 aUV;attribute vec4 aS;attribute vec4 aC;varying vec4 vU;flat varying vec4 vS;flat varying vec3 vC;', vmain: 'vI0=aI;vU=aUV;vS=aS;vC=aC.rgb;', pars: 'uniform sampler2D uOpen;uniform sampler2D uCloudS;uniform vec2 uCloudD;flat varying highp float vI0;uniform float uLit;varying vec4 vU;flat varying vec4 vS;flat varying vec3 vC;' + CLOUD_AT, noWeather: true,
  surf: `float kd=vS.x,sd=vS.y,shop=vS.z;vec2 p=vU.xy,s=vU.zw;vec3 n=sN,t=vec3(n.z,0,-n.x);float pix=max(fwidth(p.x),fwidth(p.y));
 float fr=0.;float e=kd>4.5&&kd<6.5?.045:kd>5.5?.02:.052;vec2 b=min(p,s-p);fr=1.-smoothstep(e-pix*.5,e+pix*.5,min(b.x,b.y));float mid=s.y*.5;bool sash=kd<2.5||kd>11.5;vec3 fcol=pow(vC,vec3(2.2));
 if(sash){float r=abs(p.y-mid);fr=max(fr,1.-smoothstep(.026-pix*.5,.026+pix*.5,r));float mw=.0125,cov=clamp(mw*2./pix,0.,1.);float nx=kd>1.5?3.:kd>.5?2.:0.,ny=kd>1.5?2.:0.;if(nx>0.){vec2 q=vec2((p.x-e)/(s.x-2.*e)*nx,mod(p.y,mid)/mid*max(ny,1.));vec2 w=vec2((s.x-2.*e)/nx,mid/max(ny,1.));float lx=abs(fract(q.x-.5)-.5)*w.x,ly=ny>0.?abs(fract(q.y-.5)-.5)*w.y:9.;fr=max(fr,(1.-smoothstep(mw-pix*.5,mw+pix*.5,min(lx,ly)))*cov);}}
 if(kd>6.5){ // arched openings: distance to the curved edge, then what fills them
  float hw=s.x*.5,ax=abs(p.x-hw),rh=shop*s.y,rz=s.y-rh,ed=hw-ax;if(rh>0.&&p.y>rz){float y=(p.y-rz)/rh;ed=kd<10.5?s.x-length(vec2(ax+hw,y*.866*s.x)):hw-length(vec2(ax,y*hw));}
  if(rh>0.)fr=1.-smoothstep(.055-pix*.5,.055+pix*.5,min(ed,p.y));
  if(kd>7.5&&kd<8.5){float bd=1.-smoothstep(.13-pix*.5,.13+pix*.5,min(ed,p.y)),mx=abs(fract(p.x/s.x*3.-.5)-.5)*s.x/3.,ml=(1.-smoothstep(.05-pix*.5,.05+pix*.5,mx))*step(p.y,rz+.4*rh);float tq=abs(length(vec2(ax,p.y-rz-.42*rh))-.42);ml=max(ml,(1.-smoothstep(.045-pix*.5,.045+pix*.5,tq)));ml=max(ml,1.-smoothstep(.05,.05+pix,abs(p.y-rz*.52)));vec2 q=vec2(p.x+p.y*.6,p.x-p.y*.6)/.21;float la=max(grid(q.x,.045),grid(q.y,.045));fr=max(max(bd,ml),la);fcol=mix(vec3(.028,.027,.026),fcol*mix(.55,1.,bd),max(bd,ml));}
  else if(kd>8.5&&kd<9.5){fr=1.;float f=fract(p.y/.17),d=fadeTo(.1,p);fcol*=mix(.55,mix(.18,1.2,smoothstep(.15,.95,f)),d);float mu=1.-smoothstep(.06,.06+pix,ax);fcol=mix(fcol,pow(vC,vec3(2.2))*1.1,max(mu,1.-smoothstep(.09,.09+pix,ed)));n=normalize(n+vec3(0,.35*d,0));}
  else if(kd>9.5&&kd<10.5){fr=1.;float d=fadeTo(.05,p),j=grid(p.x/.19,.05);fcol*=(.82+.3*h11(floor(p.x/.19)))*(.9+.2*vn(p*vec2(30.,2.)));fcol*=1.-.6*j*d;float gap=1.-smoothstep(.012,.012+pix,ax);for(int i=0;i<3;i++){float y=.45+float(i)*1.15;gap=max(gap,(1.-smoothstep(.035,.035+pix,abs(p.y-y)))*step(.12,ax)*step(ax,hw-.06));}fcol=mix(fcol,vec3(.012),gap);}
  else if(kd>10.5&&kd<11.5){float y1=2.35;if(p.y>y1){float an=atan(p.y-y1,ax);fr=max(fr,1.-smoothstep(.05,.05+pix,p.y-y1));fr=max(fr,1.-smoothstep(.02,.02+pix,abs(fract(an/.5236-.5)-.5)*.5236*length(vec2(ax,p.y-y1))));}else{float lx=ax/hw;fr=1.;float pn=step(.14,lx)*step(lx,.86);float gl=pn*step(.95,p.y)*step(p.y,y1-.18);fr-=gl;fcol*=1.-.35*pn*step(.2,p.y)*step(p.y,.8);fcol*=1.-.7*(1.-smoothstep(.008,.008+pix,ax));}}
 }
 if(kd>6.5&&kd<7.5){float lx=abs(fract(p.x/s.x*3.-.5)-.5)*s.x/3.,ly=abs(fract(p.y/.62-.5)-.5)*.62;fr=max(fr,1.-smoothstep(.014,.014+pix,min(lx,ly)));}
 if(kd>4.5&&kd<5.5&&s.y>1.6)fr=max(fr,1.-smoothstep(.02,.02+pix,abs(p.y-(s.y-.52))));
 // The upper sash sits a little proud of the lower one.
 float shade=1.;if(sash){float below=mid-p.y;shade*=mix(.62,1.,smoothstep(0.,.07,below))*step(0.,below)+step(below,0.);}shade*=mix(.55,1.,smoothstep(e,e+.10,s.y-p.y))*mix(.75,1.,smoothstep(e,e+.05,b.x));
 // A room behind the glass, found by following the line of sight.
 vec3 V=normalize(vW-cameraPosition);vec3 d=vec3(dot(V,t),V.y,-dot(V,n));d.z=max(d.z,.04);d.xy+=vec2(d.x<0.?-1e-4:1e-4,d.y<0.?-1e-4:1e-4);bool big=kd>4.5&&kd<6.5;float r1=h11(sd*913.),r2=h11(sd*577.),r3=h11(sd*271.),r4=h11(sd*1291.);float D=big?4.5+4.*r4:3.6;float along=dot(vW,t);vec2 rs=big?vec2(5.5,3.1):vec2(3.4,2.65);vec2 o=big?vec2(mod(along+sd*3.,rs.x),p.y+.5):vec2(p.x+rs.x*.5-s.x*.5+(sd-.5),p.y+.75);
 vec2 tw=vec2((d.x>0.?rs.x-o.x:-o.x)/(abs(d.x)<1e-4?1e-4:d.x),(d.y>0.?rs.y-o.y:-o.y)/(abs(d.y)<1e-4?1e-4:d.y));float tz=D/d.z,tt=min(min(tw.x,tw.y),tz);if(big)tt=min(tw.y,tz);vec3 h=vec3(o,0.)+d*tt;
 vec3 sk=skyAt(normalize(vec3(n.x,.45,n.z)));float day=1.-uNight,cv=0.;vec3 room,cur,cc;vec2 g=p/s;
 if(!big){
  float kind=h11(sd*1733.);vec3 wall=mix(mix(vec3(.64,.56,.43),vec3(.44,.52,.50),r1),mix(vec3(.68,.61,.53),vec3(.52,.30,.22),step(.8,r4)),r2);vec3 rc=wall;float gl2=0.;
  if(tt==tw.y)rc=d.y>0.?vec3(.76,.74,.70):mix(vec3(.24,.14,.075),vec3(.28,.24,.21),r3)*(.85+.3*step(.5,fract(h.x*4.)));
  else if(tt==tz){vec2 q=h.xy;rc=wall*.94;
   if(kind<.30){float bx=step(abs(q.x-rs.x*(.32+.36*r1)),.62)*step(q.y,2.1);float rw=floor(q.y/.33);float bk=step(fract(q.y/.33),.50+.35*h21(vec2(floor(q.x/.055),rw)))*step(.10,fract(q.y/.33));rc=mix(rc,mix(vec3(.085,.052,.032),mix(mix(vec3(.38,.12,.09),vec3(.10,.20,.26),h21(vec2(floor(q.x/.055),rw+3.))),vec3(.50,.42,.28),step(.6,h21(vec2(floor(q.x/.055),rw+9.)))),bk*.9),bx);}      // a bookcase
   else if(kind<.52){float up=step(1.45,q.y)*step(q.y,2.2),dn=step(q.y,.92);vec3 cb=mix(vec3(.70,.69,.65),vec3(.30,.40,.42),r3);float dj=step(.03,fract(q.x/.5));rc=mix(rc,cb*(.7+.3*dj),max(up,dn));rc=mix(rc,vec3(.80,.80,.78),step(.92,q.y)*step(q.y,1.45)*.6);}      // kitchen cupboards
   else{float pic=step(abs(q.x-rs.x*(.28+.40*r1)),.40+.2*r3)*step(abs(q.y-1.62),.32);float mat=step(abs(q.x-rs.x*(.28+.40*r1)),.28+.2*r3)*step(abs(q.y-1.62),.22);rc=mix(rc,vec3(.09,.07,.055),pic);rc=mix(rc,mix(vec3(.62,.58,.50),mix(vec3(.16,.28,.34),vec3(.50,.24,.12),r3),mat),pic*step(.03,.4-abs(q.y-1.62)));float dx=q.x-rs.x*(.78-.5*r3);float dw=step(abs(dx),.42)*step(q.y,2.05);if(r2>.6){rc=mix(rc,vec3(.55,.42,.25),dw);gl2=dw*.5;}rc=mix(rc,vec3(.15,.10,.07)*(.7+r2),step(q.y,.78)*step(abs(q.x-rs.x*(.3+.4*r1)),.85));}      // a picture over a sofa, sometimes a door to a lit hall
  }else{rc=wall*.86;float qz=h.z;rc=mix(rc,vec3(.12,.10,.08),step(abs(qz-D*.5),.33)*step(abs(h.y-1.6),.3)*step(.5,r1));}
  float dep=h.z/D;float ao=mix(1.,.45,dep)*(.55+.45*smoothstep(0.,.5,h.y));
  // Curtains and blinds hang just inside.
  cc=mix(vec3(.80,.77,.70),vec3(.62,.60,.56),r2);if(r3>.85)cc=mix(vec3(.45,.30,.26),vec3(.30,.38,.42),r1);if((kd<3.5&&kd!=3.)||kd>11.5){if(r1<.34){float dr=.22+.5*h11(sd*31.);cv=step(1.-dr,g.y);cc*=.93+.07*step(.5,fract(p.y/.05));}else if(r1<.74){float w=.16+.20*r2;cv=step(g.x,w)+step(1.-w,g.x);cv=max(cv,step(.93,g.y));cc*=.72+.3*(.5+.5*sin(p.x*95.+sin(p.y*3.)*.6));}else if(r1<.84){cv=.62;cc*=.9+.1*sin(p.x*130.);}}cv=clamp(cv,0.,1.);
  room=rc*sk*.06*ao*mix(1.,.35,dep);cur=cc*sk*.26;
  // Evening light: some homes are lit, each with its own warm lamp.
  float lit=step(h11(sd*733.+floor(sd*50.)),uLit)*uNight;if(lit>.0){float tone=h11(sd*389.);bool kit=kind>=.30&&kind<.52;vec3 lamp=kit?mix(vec3(1.,.78,.54),vec3(.92,.94,1.),tone):mix(vec3(1.,.50,.19),vec3(1.,.68,.38),tone);float pw=mix(.55,1.5,h11(sd*151.));
   float tv=step(.90,h11(sd*977.));if(tv>.5){float fl=.6+.4*h11(floor(uTime*2.3+sd*40.))+.25*h11(floor(uTime*7.+sd*9.));lamp=vec3(.36,.56,1.)*fl;pw*=.55;}
   // A floor or table lamp with a glowing shade stands in most rooms, a light on the ceiling in kitchens.
   vec3 lp=kit?vec3(rs.x*.5,2.45,D*.45):vec3(rs.x*(.22+.56*r2),1.18+.42*r3,D*(.42+.3*r4));vec3 to=h-lp;float dd=dot(to,to);room+=rc*lamp*lit*pw*(.85/(.35+dd)+.10)*mix(1.,.75,dep);room+=rc*vec3(1.,.72,.42)*gl2*lit*.9;
   float tq=lp.z/d.z;if(uFine>.5&&!kit&&tv<.5&&tq<tt+.05){vec2 e=o+d.xy*tq-lp.xy;float sh=step(abs(e.y),.15)*step(abs(e.x),.17-.24*(e.y)*.5);room=mix(room,lamp*pw*2.6*(1.-.35*abs(e.y)/.15),sh);float st=step(abs(e.x),.012)*step(e.y,-.15);room=mix(room,vec3(.02),st);room+=lamp*pw*.10*exp(-dot(e,e)*7.);}
   if(kit&&tt==tw.y&&d.y>0.)room+=lamp*pw*1.8*exp(-dot(h.xz-lp.xz,h.xz-lp.xz)*6.);
   // Cloth lit from behind glows, most of all near the lamp.
   vec2 cq=p+vec2(rs.x*.5-s.x*.5+(sd-.5),.75)-lp.xy;cur+=cc*lamp*lit*pw*(.16+.42*exp(-dot(cq,cq)*.9));}
 }else{
  // Shops, by the kind recorded for them. Hours are the recorded ones where OpenStreetMap has them, else an estimate by kind. What stands inside is illustration.
  float st=floor(vS.w+.5),rec=floor(st/16.);st-=rec*16.;float hr=uClock<5.?uClock+24.:uClock,open=1.,pw=.5,panel=0.,pane=h11(floor((along-p.x)*7.)*.37+sd*91.);vec3 wall=vec3(.45,.43,.40),flo=mix(vec3(.20,.12,.07),vec3(.30,.20,.12),r2),lamp=vec3(1.,.80,.56);
  if(st==1.){wall=r1<.3?vec3(.30,.105,.07):r1<.55?vec3(.55,.45,.31):r1<.8?vec3(.10,.17,.125):vec3(.42,.26,.10);lamp=vec3(1.,.58,.27);pw=.34+.3*r2;open=step(hr,21.+2.5*r3);}
  else if(st==2.){wall=r1<.4?vec3(.60,.58,.54):r1<.6?vec3(.30,.38,.42):r1<.8?vec3(.52,.36,.27):vec3(.22,.24,.22);lamp=mix(vec3(1.,.74,.48),vec3(1.,.90,.76),r2);pw=.45+.4*r3;open=step(hr,18.2+2.2*r2);}
  else if(st==3.){wall=vec3(.62,.63,.62);flo=vec3(.42,.42,.40);lamp=mix(vec3(.84,.95,1.),vec3(1.,.95,.86),r2);pw=.95;panel=1.;open=step(hr,21.5+2.*r1);}
  else if(st==4.){wall=r1<.5?vec3(.66,.64,.61):vec3(.42,.55,.54);flo=vec3(.36,.35,.33);lamp=vec3(1.,.91,.80);pw=.72;panel=step(.5,r3);open=step(hr,18.3+1.8*r2);}
  else if(st==5.){wall=mix(vec3(.50,.52,.53),vec3(.44,.40,.35),r1);flo=vec3(.14,.16,.19);lamp=vec3(.93,.96,1.);pw=.5;panel=1.;open=step(hr,17.2+1.6*r3);}
  else if(st==6.){wall=vec3(.12,.065,.05);flo=vec3(.10,.06,.04);lamp=r1<.6?vec3(1.,.36,.13):vec3(.75,.32,.55);pw=.26;open=step(hr,25.);}
  else{open=0.;}
  open*=step(6.5+3.*r3,hr);if(rec>.5)open=st>0.?step(.5,texelFetch(uOpen,ivec2(int(rec),0),0).r):0.;vec3 rc=wall;vec2 q=h.xy;float glow=0.;
  if(tt==tw.y)rc=d.y>0.?vec3(.70,.69,.66)*(st==6.?.15:1.):flo*(.85+.3*step(.5,fract(h.x/.6))*step(.5,fract(h.z/.6)));
  else{rc*=.92;float x=mod(q.x,2.75);
   if(st==2.||st==3.){float row=floor(q.y/.36),gw=.05+.11*h11(row*3.1+sd*17.+floor(q.x/1.1));vec2 gi=vec2(floor(q.x/gw),row);float sh=step(.2,q.y)*step(q.y,2.35)*step(fract(q.y/.36),.42+.42*h21(gi+11.))*step(.06,fract(q.x/1.1));vec3 pk=mix(vec3(.30,.21,.13),mix(vec3(.42,.12,.09),mix(vec3(.12,.22,.26),vec3(.50,.44,.32),h21(gi+3.)),step(.4,h21(gi+1.))),.8);rc=mix(rc*(1.-.45*step(.2,q.y)*step(q.y,2.35)),pk*(.35+.7*h21(gi+7.))*(st==3.?1.3:.9),sh*.9);}
   else if(st==1.){float bd=step(abs(x-1.4),.95)*step(abs(q.y-2.15),.42);rc=mix(rc,vec3(.03,.032,.03),bd);rc=mix(rc,vec3(.45,.43,.38),bd*step(.55,fract(q.y/.115))*step(.35,h21(floor(vec2(q.x/.07,q.y/.115))))*.8);rc=mix(rc,vec3(.22,.14,.08),step(q.y,1.1)*step(.25,fract(q.x*.18+r1)));}
   else if(st==4.){float mr=step(abs(x-1.4),.42)*step(abs(q.y-1.5),.62);rc=mix(rc,vec3(.40,.45,.47),mr);glow=.6*step(abs(abs(x-1.4)-.47),.03)*step(abs(q.y-1.5),.62);}
   else if(st==5.){rc=mix(rc,r1<.5?vec3(.06,.13,.26):vec3(.09,.20,.13),step(abs(q.x-2.6),1.1)*step(abs(q.y-1.7),.45));}
   else if(st==6.){float sh=step(.2,fract(q.y/.4))*step(1.05,q.y)*step(q.y,2.3);vec2 gi=floor(vec2(q.x/.09,q.y/.4));float bh=step(fract(q.y/.4),.45+.4*h21(gi));rc=mix(rc,mix(vec3(.10,.22,.07),mix(vec3(.34,.13,.03),vec3(.30,.32,.30),h21(gi+4.)),step(.4,h21(gi+2.))),sh*bh*step(.3,fract(q.x/.09)));glow=.5*sh*(1.-bh);rc=mix(rc,vec3(.10,.05,.03),step(q.y,1.05));}
  }
  for(int i=0;i<2;i++){float z=.55+float(i)*(1.2+r4);float tq=z/d.z;if(tq<tt){vec3 e=vec3(o,0.)+d*tq;
   if(st==2.||st==3.){float cx=floor(e.x/.62),r=h21(vec2(cx,sd*91.+float(i)));float hh=(i==0?.55:1.15)+(i==0?.35:.55)*r+(st==3.?.25:0.);if(e.y<hh&&r>(st==3.?.22:i==0?.55:.38)){float ph=.24,shelf=floor(e.y/ph),gw=.09+.12*h11(shelf+cx);vec2 gq=vec2(floor(e.x/gw),shelf);float gr=h21(gq+cx),gh=.35+.6*h21(gq+cx+5.);{float gx=abs(fract(e.x/gw)-.5)*2.,gy=fract(e.y/ph)/gh;if(gr>.45)gh*=step(gx,mix(.86,.34,smoothstep(.55,.8,gy)));else gh*=step(gx,.9);}vec3 wood=mix(vec3(.17,.12,.08),vec3(.44,.42,.38),step(.5,fract(r*7.)));vec3 good=mix(mix(vec3(.40,.38,.33),vec3(.17,.14,.12),fract(gr*13.)),mix(vec3(.34,.10,.07),vec3(.09,.17,.20),step(.5,fract(gr*57.))),step(st==3.?.35:.8,gr))*(.45+.7*fract(gr*31.));float on=step(hh-.55-.3*r,e.y);if(on>.5&&fract(e.y/ph)>gh&&e.y>hh-ph)continue;rc=mix(wood,mix(wood*.35,good,step(fract(e.y/ph),gh)),on)*(.45+.4*fract(r*17.));glow=0.;h=e;break;}}
   else{float w=st==5.?2.3:st==4.?1.7:1.35,cx=floor(e.x/w),x=(fract(e.x/w)-.5)*w,r=h21(vec2(cx,sd*77.+float(i))),hit=0.;vec3 c2=vec3(.12,.08,.05)*(.6+r);float ax=abs(x);
    if(st==1.||st==6.){if(r>.2){hit=step(ax,.36)*step(abs(e.y-.74),.022)+step(ax,.028)*step(e.y,.74)+step(abs(ax-.52),.13)*step(abs(e.y-.45),.024)+step(abs(ax-.64),.02)*step(e.y,.9)+step(abs(ax-.40),.014)*step(e.y,.45);float lampY=step(length(vec2(ax,(e.y-2.05)*1.3)),.13);if(i==0&&lampY>.5){hit=1.;glow=1.6;c2=vec3(.6,.5,.35);}}}
    else if(st==4.){hit=step(ax,.29)*step(abs(e.y-.52),.07)+step(ax,.25)*step(abs(e.y-.86),.26)+step(ax,.05)*step(e.y,.5);c2=vec3(.035,.035,.04);}
    else if(st==5.){hit=step(ax,.8)*step(abs(e.y-.73),.025)+step(ax,.78)*step(e.y,.73)*step(.3,e.y);c2=vec3(.30,.24,.17);if(step(abs(x-.2),.27)*step(abs(e.y-1.02),.17)>.5){hit=1.;c2=vec3(.02);glow=.0;}}
    if(hit>.5){rc=c2;h=e;break;}}}}
  float dep=h.z/D,ao=mix(1.,.5,dep)*(.55+.45*smoothstep(0.,.5,h.y));cc=vec3(.55,.54,.51);
  // What hangs in the window itself: posters, frosted bands, paper over an empty shop, or a blind after hours.
  if(kd<5.5){if(st==3.&&pane>.35){vec2 u=vec2(p.x-.12-.25*pane,p.y-.12);vec2 id=floor(u/vec2(.52,.72));if(id.x>=0.&&id.x<2.&&id.y>=0.&&id.y<1.){vec2 f=fract(u/vec2(.52,.72));if(f.x<.9&&f.y<.93){float k=h21(id+pane*37.);cv=1.;cc=k<.35?vec3(.55,.06,.04):k<.6?vec3(.62,.48,.08):k<.8?vec3(.62,.62,.60):vec3(.05,.16,.34);cc=mix(cc,vec3(.7),step(.55,f.y)*step(f.y,.75)*step(.15,f.x)*step(f.x,.8)*.8);}}}
   else if(st==5.){cv=step(abs(p.y-.95),.30)*.62;cc=vec3(.60,.62,.62);}else if(st==4.&&r2>.45){cv=step(p.y,.85)*.7;}else if(st==1.&&pane>.6){float k=step(abs(p.y-1.25),.055)*step(abs(p.x-s.x*.5),s.x*.28)*step(.4,h21(floor(vec2(p.x/.035,p.y/.055))));cv=k*.9;cc=vec3(.55,.42,.16);}else if(st==0.){cv=r1<.35?1.:r1<.6?step(.45+.3*r2,g.y):0.;cc=r1<.2?vec3(.42,.30,.18)*(.9+.15*vn(p*3.)):vec3(.50,.49,.46)*(.9+.1*step(.5,fract(p.y/.05)));}
   if(open<.5&&st>0.&&r4>.62){cv=1.;cc=mix(vec3(.40,.39,.37),vec3(.22,.23,.24),r1)*(.86+.14*step(.35,fract(p.y/.075)));}}
  room=rc*sk*mix(.62,.16,smoothstep(0.,.7,dep))*ao*mix(1.,.5,dep);cur=cc*sk*.26;
  float after=step(.45,r2)*(.05+.10*r1)*uNight,lit=mix(after,max(uNight,.5),open);float spot;
  if(panel>.5){spot=.55+.55*smoothstep(-.2,2.6,h.y);if(tt==tw.y&&d.y>0.)spot=.35+2.6*step(abs(fract(h.x/1.8)-.5),.17)*step(abs(fract(h.z/1.5)-.5),.36);}
  else{spot=.34+1.0*exp(-pow((fract(h.x/1.35)-.5)*3.2,2.))*mix(1.,.45,dep)*smoothstep(-.2,2.4,h.y);if(tt==tw.y&&d.y>0.)spot=.35+3.2*smoothstep(.09,.05,length(vec2(fract(h.x/1.35)-.5,fract(h.z/1.6)-.5)));}
  room+=(rc*spot+glow*.9)*lamp*lit*pw*mix(2.6,1.,uNight);cur+=cc*lamp*lit*pw*.40;
  // A lit OPEN sign in some windows.
  if(open>.5&&pane>.66&&kd<5.5&&(st==1.||st==3.||st==6.||st==4.)){vec2 u=(p-vec2(s.x*.5,s.y-.86))/.034;float bx=max(abs(u.x)-9.5,abs(u.y)-4.2);float gl=exp(-max(bx,0.)*.35)*.10;vec2 c=floor(u+vec2(7.5,2.5));float k=floor(c.x/4.),m=c.x-k*4.;if(k>=0.&&k<4.&&m<3.&&c.y>=0.&&c.y<5.){int bits=k<.5?31599:k<1.5?31716:k<2.5?31143:27501;float on=float((bits>>int(c.y*3.+(2.-m)))&1);room=mix(room,vec3(1.,.07,.04)*2.2,on);cv*=1.-on;}else if(abs(bx)<.5){room=vec3(.10,.25,1.)*2.;cv=0.;}room+=vec3(1.,.15,.12)*gl*max(uNight,.3);}
 }
 if(uNight>.001){vec3 sl=uNight*lampAt(vW,n);room+=(big?vec3(.30,.27,.23):vec3(.24))*sl*.55*exp(-h.z*.5)*(.35+.65*smoothstep(2.4,.2,h.y));cur+=cc*sl*.6;}
 vec3 inside=mix(room,cur,cv)*shade;vec3 fc=fcol;
 vec3 R=reflect(V,n);float az=atan(R.z,R.x);float sky=.07+.16*vn(vec2(az*3.+vW.x*.03,3.))+.07*vn(vec2(az*11.+vW.z*.05,9.))+.035*vn(vec2(az*47.,2.))+.02*vn(vec2(az*130.,R.y*40.));float vis=smoothstep(sky-.012,sky+.03,R.y);
 float wob=(vn(p*3.1+sd*50.)-.5)*.012+(sd-.5)*.012;sAlb=mix(vec3(.006),fc*.9,fr);sEmi=inside*(1.-fr)*.92;if(uNight>.001&&fr<.99){float up=smoothstep(sky+.02,sky-.10,R.y)*smoothstep(-.55,-.02,R.y);sEmi+=(1.-fr)*uNight*lampAt(vW,n)*up*(.05+.22*vn(vec2(az*23.,R.y*5.))*vn(vec2(az*5.,R.y*2.)))*(.35+.65*pow(1.-abs(dot(V,n)),3.));}sRough=mix(.035,.55,fr);sN=normalize(n+(t*wob+vec3(0,wob*.7,0))*(1.-fr));sAO=mix(mix(.27,1.,vis),shade*.5+.5,fr);sPorous=0.;if(fr<.5)sMetal=.0;`,
  light: `reflectedLight.indirectSpecular*=1.25;{vec3 V0=normalize(vW-cameraPosition),R0=reflect(V0,sN);if(uFine>.5&&R0.y>.01&&sRough<.3){vec4 cl=cloudAt(uCloudS,R0,uCloudD);float F=.045+.955*pow(1.-saturate(-dot(V0,sN)),5.);reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*mix(1.,cl.a,.85)+cl.rgb*F*sAO*(1.-uNight*.7);}}`,
});
glassMat.userData.uniforms = { uLit, uOpen };

const G = (o: any, list: [string, number, boolean][]) => (l: any) => { const g = new THREE.BufferGeometry(); for (const [n, k, q] of list) g.setAttribute(n, o.attr[n] ??= new THREE.BufferAttribute(o[{ position: 'p', normal: 'n', aC: 'c', aB: 'b', aUV: 'uv', aS: 's' }[n]!], k, q)); if (o.attr.aI) g.setAttribute('aI', o.attr.aI); g.setIndex(new THREE.BufferAttribute(l.i, 1)); const b = new THREE.Box3(new THREE.Vector3(l.b[0], l.b[1], l.b[2]), new THREE.Vector3(l.b[3], l.b[4], l.b[5])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return g; };
/** Meshes for the square cells a worker cut a tile into. All cells of a tile share one vertex buffer. first: number of the tile's first building, so each vertex knows whose it is. */
export function cellMeshes(o: any, glass = false, first = -1) {
  o.attr ??= {}; if (first >= 0 && o.id && !o.attr.aI) { const id = o.id as Uint16Array, n = id.length, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = id[i] + first + 1; o.attr.aI = new THREE.BufferAttribute(a, 1); } const mk = G(o, glass ? [['position', 3, false], ['normal', 3, false], ['aUV', 4, false], ['aS', 4, false], ['aC', 4, true]] : [['position', 3, false], ['normal', 4, true], ['aC', 4, true], ['aB', 1, false]]);
  return (o.cells as any[]).map(l => { const m = new THREE.Mesh(mk(l), glass ? glassMat : shellMat); m.castShadow = !glass; m.receiveShadow = true; m.userData.id = o.id; return m; });
}

/** Shop names from OpenStreetMap in plain lettering. The lettering style is illustrative, and no logos are drawn. */
export function signMesh(list: SignSpec[]) {
  if (!list.length) return null; const W = 2048, rowH = 96, c = document.createElement('canvas'); c.width = W; const scale = 150; let x = 0, y = 0; const at: number[][] = []; for (const s of list) { const w = Math.min(W, Math.round(s.w * scale)), h = Math.min(rowH, Math.round(s.h * scale)); if (x + w > W) { x = 0; y += rowH + 4; } at.push([x, y, w, h]); x += w + 4; } c.height = Math.pow(2, Math.ceil(Math.log2(y + rowH + 4))); const g = c.getContext('2d')!; const F = ['600 {}px "Gill Sans","Avenir Next",sans-serif', '700 {}px Georgia,"Times New Roman",serif', '600 {}px "Avenir Next","Helvetica Neue",Arial,sans-serif', 'italic 600 {}px Georgia,serif', '700 {}px Futura,"Trebuchet MS",sans-serif'];
  const p: number[] = [], n: number[] = [], uv: number[] = [], i: number[] = [], gl: number[] = []; list.forEach((s, k) => { const [a, b, w, h] = at[k]; g.fillStyle = `rgb(${s.bg.map(Math.round)})`; g.fillRect(a, b, w, h); g.strokeStyle = `rgba(${s.fg.map(Math.round)},.35)`; g.lineWidth = 2; if (s.font % 2) g.strokeRect(a + 6, b + 6, w - 12, h - 12); g.fillStyle = `rgb(${s.fg.map(Math.round)})`; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = h * .62; do { g.font = F[s.font].replace('{}', String(Math.round(z))); z *= .95; } while (g.measureText(s.t).width > w * .9 && z > 10); g.fillText(s.t, a + w / 2, b + h / 2 + 2);
    const q = p.length / 3, H = c.height; for (const [e, f] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { p.push(s.p[0] + s.d[0] * e * s.w, s.p[2] + f * s.h, -(s.p[1] + s.d[1] * e * s.w)); n.push(s.n[0], 0, -s.n[1]); gl.push(s.glow ?? 1); uv.push((a + (e + .5) * w) / W, 1 - (b + (.5 - f) * h) / H); } i.push(q, q + 1, q + 2, q, q + 2, q + 3); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('aG', new THREE.Float32BufferAttribute(gl, 1)); G.setIndex(i);
  const m = surface(new THREE.MeshStandardMaterial({ map: t }), { key: 'sign', vpars: 'attribute float aG;varying vec2 vQ;varying float vG;', vmain: 'vQ=uv;vG=aG;', pars: 'uniform sampler2D uSign;varying vec2 vQ;varying float vG;', surf: 'vec3 c=texture2D(uSign,vQ).rgb;sAlb=c*.86;sRough=.5;sEmi=c*uNight*.42*vG;' }); m.userData.uniforms = { uSign: { value: t } }; m.userData.own = () => { t.dispose(); materials.splice(materials.indexOf(m), 1); }; const M = new THREE.Mesh(G, m); M.receiveShadow = true; return M;
}
