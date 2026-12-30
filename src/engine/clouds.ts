// Clouds with real depth: light is followed through a layer of drifting vapor. That is far too much work for every frame, so the
// whole sky is painted into a picture, a strip at a time, and that picture is carried along by the wind until the next one is ready.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { U } from './shared';

/** What kind of sky it is. cover: puffy clouds. high: thin ice clouds far up. gray: a closed layer. storm: dark and ragged. */
export interface Mood { cover: number; high: number; gray: number; storm: number; seed: number }

const V = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mk = (f: string, uniforms: Record<string, THREE.IUniform>, v = V) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3 });

// A block of repeating noise. Red holds billows, green and blue finer billows, alpha soft noise.
const NOISE3 = /* glsl */`precision highp float;in vec2 u;out vec4 o;uniform float z;
vec3 h3(ivec3 p,int m){p=((p%m)+m)%m;uvec3 q=uvec3(p)*uvec3(1597334673U,3812015801U,2798796415U);q=(q.x^q.y^q.z)*uvec3(1597334673U,3812015801U,2798796415U);return vec3(q)/4294967295.;}
float gn(vec3 p,int m){vec3 i=floor(p),f=p-i;vec3 w=f*f*f*(f*(f*6.-15.)+10.);ivec3 c=ivec3(i);float r=0.;for(int k=0;k<8;k++){ivec3 d=ivec3(k&1,(k>>1)&1,k>>2);vec3 fd=vec3(d),g=h3(c+d,m)*2.-1.;vec3 b=mix(1.-w,w,fd);r+=dot(g,f-fd)*b.x*b.y*b.z;}return r;}
float wo(vec3 p,int m){vec3 i=floor(p),f=p-i;ivec3 c=ivec3(i);float d=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){ivec3 g=ivec3(x,y,k);vec3 r=vec3(g)+h3(c+g,m)-f;d=min(d,dot(r,r));}return 1.-min(1.,sqrt(d));}
void main(){vec3 p=vec3(u,z);float s=0.,a=.5;int m=4;for(int i=0;i<4;i++){s+=a*gn(p*float(m),m);m*=2;a*=.55;}s=clamp(s*1.1+.5,0.,1.);
 float w4=wo(p*4.,4),w8=wo(p*8.,8),w16=wo(p*16.,16),w32=wo(p*32.,32);float b=w4*.62+w8*.26+w16*.12;
 o=vec4(clamp(b+(s-.5)*.55,0.,1.),w8*.6+w16*.28+w32*.12,w16*.62+w32*.38,s);}`;

// How dense the vapor is at a point, and how sunlight reaches it.
const SHAPE = /* glsl */`precision highp float;precision highp sampler3D;
uniform sampler3D tN;uniform sampler2D uSky;uniform vec3 sun;uniform vec4 mood;uniform vec2 off;uniform float seed,night,moonK;
const float RE=6360e3,LO=1150.,HI=2850.;
float rm(float v,float a,float b){return clamp((v-a)/(b-a),0.,1.);}
float shell(vec3 v,float h){float b=RE*v.y;return -b+sqrt(b*b+2.*RE*h+h*h);}
// Clouds stand in groups with open sky between them.
float field(vec2 q){float a=texture(tN,vec3(q/31000.,.13+seed)).a,b=texture(tN,vec3(q.yx/11500.+.3,.61+seed)).a;return clamp((a*.62+b*.38-.5)*2.1+.5,0.,1.);}
float dens(vec3 p,float h,float lod){vec2 q=p.xz+off;float f=field(q);float cv=clamp(mood.x*(.30+1.4*f),0.,1.);cv=mix(cv,.86+.14*f,mood.z);if(cv<.02)return 0.;
 // Each heap has a footprint. The middle of it rises highest, and all of them start at the same height, where the air cools enough for vapor to show.
 vec3 s=vec3(q.x,p.y*1.15,q.y)/3300.;s.z+=seed;vec4 n=textureLod(tN,s,0.);vec2 k=q+(vec2(n.a,textureLod(tN,s+.37,0.).a)-.5)*mix(1500.,2200.,h);
 float a=textureLod(tN,vec3(k/12500.,.37+seed),0.).r*.62+textureLod(tN,vec3(k.yx/5600.+.4,.77+seed),0.).a*.38;float c0=mix(.86,.30,cv);if(a<c0-.05)return 0.;
 vec4 e=lod<1.5?textureLod(tN,s*4.7+vec3(0.,h*.4,0.),0.):vec4(.5);float e2=lod<.5?textureLod(tN,s*16.,0.).b:.5;float c=rm(a+((e.g-.5)*.05+(n.r-.5)*.12+(e2-.5)*.015)*(1.-mood.z)+.012,c0,mix(1.0,.62,cv));if(c<=0.)return 0.;
 float w=min(1.,c*1.9),top=mix(sqrt(w*(2.-w))*(.16+.36*f)+.62*f*c*c,.30+.42*c,mood.z*(1.-mood.w));float g=top-h;if(g<=0.)return 0.;float lo=smoothstep(0.,mix(.03,.14,mood.z),h);
 float d=rm(g,0.,mix(.20,.34,mood.z))*lo*smoothstep(0.,mix(.05,.10,mood.z),c);d=rm(d,(1.-n.r)*mix(.70,.62,mood.z),1.);if(d<=0.)return 0.;
 d=rm(d,mix(e.g,1.-e.g,clamp(h*6.,0.,1.))*mix(.42,.30,mood.z)*(1.-d*.6),1.);
 if(lod<.5&&d<.6){d=rm(d,(1.-e2)*.34*(1.-d*1.6),1.);}
 return min(1.,d*1.7)*mix(mix(.0,1.,smoothstep(.02,.14,c)),1.,mood.z)*mix(1.,.55,mood.z*(1.-mood.w));}
`;
const ATM = /* glsl */`const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6);const vec3 BO=vec3(.65e-6,1.881e-6,.085e-6);
vec3 sunAt(float alt,vec3 s){vec3 p=vec3(0,RE+alt,0);float b=dot(p,s),c=dot(p,p)-(RE-900.)*(RE-900.);if(b<0.&&b*b-c>0.)return vec3(0);float R=6420e3,L=(-b+sqrt(b*b-dot(p,p)+R*R))/14.;vec3 o=vec3(0);for(int i=0;i<14;i++){float h=max(0.,length(p+s*L*(float(i)+.5))-RE);o+=vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.))*L;}return exp(-(BR*o.x+3.6e-6*o.y+BO*o.z));}`;

const FLATV = `${SHAPE}${ATM}out vec2 u;flat out vec3 cS,cH;uniform vec4 part;void main(){u=mix(part.xy,part.zw,uv);cS=sunAt(1900.,sun);cH=sunAt(8600.,sun);gl_Position=vec4(position.xy,0.,1.);}`.replace('precision highp float;precision highp sampler3D;', 'precision highp sampler3D;');
const PAINT = `${SHAPE}in vec2 u;flat in vec3 cS,cH;out vec4 o;uniform float dim,rough;uniform int steps;
vec3 skyAt(vec3 d){return texture(uSky,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5)).rgb;}
float hg(float m,float g){float g2=g*g;return .0795775*(1.-g2)/pow(1.+g2-2.*g*m,1.5);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){float az=(u.x-.5)*6.2831853,el=u.y*u.y*1.5707963;vec3 v=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));o=vec4(0,0,0,1);float m=dot(v,sun);
 vec3 up=skyAt(normalize(vec3(-sun.x*.25,.8,-sun.z*.25))),low=skyAt(normalize(vec3(v.x,.12,v.z)));float ug=dot(up,vec3(.3,.5,.2)),k0=max(max(cS.r,cS.g),cS.b);
 vec3 glow=night*vec3(.030,.0215,.0145)*(1.+.8*mood.z);vec3 moonC=moonK*night*vec3(.020,.025,.034);
 float t0=shell(v,LO),t1=min(shell(v,HI),t0+9000.);
 /* Long steps through clear air. Where a step ends inside a cloud, back to its start and on in short ones, so that the edges come out round and not in slices. */
 if(t0<52000.&&mood.x+mood.z>.01){float dt=(t1-t0)/float(steps),t=t0+dt*(.35+.3*mix(ign(gl_FragCoord.xy),.5,rough));float T=1.;vec3 c=vec3(0);float dist=0.,wd=0.;float ph0=mix(hg(m,.78),hg(m,-.18),.42)*1.0,ph1=mix(hg(m,.42),hg(m,-.10),.5),ph2=.0795775;
  float sig=mix(.021,.0075,mood.z*(1.-mood.w));
  float st=dt,gap=0.;for(int i=0;i<190;i++){if(t>t1||T<.012)break;vec3 p=v*t;float h=(sqrt(p.x*p.x+p.z*p.z+(p.y+RE)*(p.y+RE))-RE-LO)/(HI-LO);if(h>1.)break;float d=dens(vec3(p.x,h*(HI-LO),p.z),h,max(rough,clamp(t/26000.,0.,1.)));
   if(d>.004&&st>dt*.9){st=dt*.3;gap=0.;t-=dt-st;continue;}gap=d>.004?0.:gap+1.;if(gap>4.)st=dt;if(d>.004){/* Where the light is sampled differs from step to step, so that no edge of a sample shows. */
    float tau=0.,ls=70.*(.6+.8*fract(ign(gl_FragCoord.yx+17.)*(1.-rough)+float(i)*.618));vec3 q=vec3(p.x,h*(HI-LO),p.z);for(int j=0;j<5;j++){q+=sun*ls;float hh=q.y/(HI-LO);if(hh>1.||hh<0.)break;tau+=dens(q,hh,j<2?1.:2.)*ls;ls*=1.75;}tau*=sig;
    // Light that has bounced around inside keeps the thick parts from going black.
    float a=exp(-tau)*ph0+.50*exp(-tau*.30)*ph1+mix(.15,.24,max(h*1.4,mood.z))*exp(-tau*.075)*ph2;float pw=1.-.55*exp(-d*sig*260.)*(1.-smoothstep(-.2,.9,m));
    vec3 amb=mix(mix(up,vec3(ug),.45)*.55+low*.10,mix(up,vec3(ug),.25)*1.15,smoothstep(0.,.85,h))*mix(1.,.62,mood.z*(1.-h))*mix(vec3(1.),vec3(.34,.37,.42)+.40*h,mood.w);amb+=glow*(1.15-h*.75)+moonC*(.35+.65*h)*exp(-tau*.2);
    vec3 L=cS*dim*a*pw*mix(1.,.30,mood.w)*66.+amb*mix(mix(.34,.60,mood.z),1.,smoothstep(0.,.55,h));float s=d*sig*st,Ts=exp(-s);c+=T*(1.-Ts)*L;dist+=T*(1.-Ts)*t;wd+=T*(1.-Ts);T*=Ts;}
   t+=st;}
  if(wd>0.){float D=dist/wd,f=1.-exp(-pow(D/24000.,1.35));vec3 far=skyAt(normalize(vec3(v.x,max(v.y,.02),v.z)));c=mix(c,far*wd,f);}
  T=mix(1.,T,1.-smoothstep(36000.,52000.,t0));o=vec4(c*(1.-smoothstep(36000.,52000.,t0)),T);}
 // Ice clouds: thin veils combed out by the wind, far above the rest. The low sun still reaches them after it has left the ground.
 if(mood.y>.01&&v.y>.012){float t=shell(v,8600.);vec2 q=v.xz*t+off*2.2;q=mat2(.86,.51,-.51,.86)*q;vec2 w=vec2(texture(tN,vec3(q/64000.,.21+seed)).a,texture(tN,vec3(q/64000.,.71+seed)).a)-.5;q+=w*5200.;
  // Combed strands, thicker in some places, and here and there a field of small ripples.
  float br=smoothstep(.46,.72,texture(tN,vec3(q/71000.,.45+seed)).a);vec2 r=q+vec2(0.,900.)*sin(q.x/5200.+w.y*9.);float s1=texture(tN,vec3(r*vec2(1./46000.,1./9000.),.33+seed)).a,s2=texture(tN,vec3(r*vec2(1./21000.,1./2600.),.83)).a,s3=texture(tN,vec3(r*vec2(1./8200.,1./900.),.13)).a,rip=texture(tN,vec3(q/3900.,.55)).r;
  float d=smoothstep(.44,.80,s1*.50+s2*.30+s3*.20)*(.12+.88*br)*(.55+.9*s3);d+=.30*(1.-br)*smoothstep(.50,.62,texture(tN,vec3(q/33000.,.05+seed)).a)*smoothstep(.56,.84,rip);d*=mood.y*smoothstep(.012,.10,v.y);float a=1.-exp(-d*.95/max(.4,sqrt(v.y)));
  float ph=mix(hg(m,.70),.0795775,.62);vec3 L=cH*max(dim,.35)*ph*36.+mix(up,vec3(ug),.4)*.62+glow*.35+moonC*.5;float f=1.-exp(-t/90000.);L=mix(L,low*1.05,f*.55);o.rgb+=o.a*a*L;o.a*=1.-a;}
}`;
// The shade of the clouds on the ground: how much sunlight gets through above each spot.
const SHADOW = `${SHAPE}in vec2 u;out vec4 o;uniform float size;void main(){vec3 s=normalize(vec3(sun.x,max(sun.y,.16),sun.z));vec2 g=(u-.5)*size;float tau=0.;for(int i=0;i<14;i++){float h=(float(i)+.5)/14.;vec2 q=g+s.xz/s.y*(LO+h*(HI-LO));tau+=dens(vec3(q.x,h*(HI-LO),q.y),h,1.)*(HI-LO)/14./s.y;}o=vec4(mix(exp(-tau*.0042),1.,.02));}`;

/** Reads the painted clouds, moved along to where the wind has carried them since. Red, green and blue: their light. Alpha: how much of what lies behind shows through. */
export const CLOUD_AT = `vec4 cloudAt(sampler2D t,vec3 v,vec2 d){float b=6360e3*v.y,L=-b+sqrt(b*b+2.*6360e3*1900.);vec2 p=v.xz*L+d;vec3 w=normalize(vec3(p.x,1900.-dot(p,p)/12720e3,p.y));float e=asin(clamp(w.y,0.,1.));vec2 u=vec2(atan(w.z,w.x)*.15915494+.5,sqrt(e*.63661977));
#ifdef CLOUD_FINE
/* A smooth curve through sixteen texels, read with four samples: no grid shows, however much the picture is enlarged. */
vec2 z=vec2(textureSize(t,0)),q=u*z-.5,i=floor(q),f=q-i,g=1.-f,m=(4.-6.*f*f+3.*f*f*f)/6.,k=g*g*g/6.+m,e0=(i-.5+m/k)/z,e1=(i+1.5+f*f*f/6./(1.-k))/z;return mix(mix(texture2D(t,e1),texture2D(t,vec2(e0.x,e1.y)),k.x),mix(texture2D(t,vec2(e1.x,e0.y)),texture2D(t,e0),k.x),k.y);
#else
return texture2D(t,u);
#endif
}`;
export const SHADE_SIZE = 9000;
export class Clouds {
  /** What the sky draws: two pictures, how far to blend from one to the other, and how far each has drifted since it was painted. */
  readonly u = { cA: { value: null as THREE.Texture | null }, cB: { value: null as THREE.Texture | null }, cMix: { value: 1 }, dA: { value: new THREE.Vector2() }, dB: { value: new THREE.Vector2() }, cOn: { value: 0 } };
  mood: Mood = { cover: .35, high: .35, gray: 0, storm: 0, seed: 0 }; private noise!: THREE.WebGL3DRenderTarget; private quad = new FullScreenQuad(); private big: THREE.WebGLRenderTarget[] = []; private quick!: THREE.WebGLRenderTarget; private shade: THREE.WebGLRenderTarget[] = [];
  private paint: THREE.ShaderMaterial; private under: THREE.ShaderMaterial; private at = 0; private next = 0; private off = new THREE.Vector2(); private from = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()]; private show = [2, 2]; private blend = 1; private size = 0; private dirty = true; private wait = 0; private work = new THREE.Vector2(); private cur = 0;
  /** Strips to a picture. More strips cost less in each frame and take longer. */
  strips = 96; /** Above 1 where little sky can be seen: the next picture may take longer. */ calm = 1; private n = 96; private hurry = 1; private seen = false; private first = false;
  /** Something hides the sky, so even its first picture is painted in strips, and the film in front of it is not held up. */ hid = false;
  constructor(private r: THREE.WebGLRenderer) {
    const s = { tN: { value: null as THREE.Texture | null }, uSky: U.uSky, sun: { value: new THREE.Vector3(0, 1, 0) }, mood: { value: new THREE.Vector4() }, off: { value: new THREE.Vector2() }, seed: { value: 0 }, night: U.uNight, moonK: { value: 0 } };
    this.paint = mk(PAINT, { ...s, part: { value: new THREE.Vector4(0, 0, 1, 1) }, dim: { value: 1 }, steps: { value: 60 }, rough: { value: 0 } }, FLATV); this.under = mk(SHADOW, { ...s, size: { value: SHADE_SIZE } });
  }
  private draw(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | THREE.WebGL3DRenderTarget, layer = 0, view?: [number, number, number, number]) { const old = this.r.getRenderTarget(), auto = this.r.autoClear; this.r.autoClear = false; if (view) { t.viewport.set(...view); t.scissor.set(...view); t.scissorTest = true; } else { t.viewport.set(0, 0, t.width, t.height); t.scissorTest = false; } this.quad.material = m; this.r.setRenderTarget(t as THREE.WebGLRenderTarget, layer); this.quad.render(this.r); this.r.setRenderTarget(old); this.r.autoClear = auto; }
  /** Width of the finished picture, which goes all the way round. */
  resize(w: number) {
    if (w === this.size) return; this.size = w; for (const t of this.big) t.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping } as const; this.big = [0, 1].map(() => new THREE.WebGLRenderTarget(w, w / 4, o));
    if (!this.noise) { const n = 96; this.noise = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); const t = this.noise.texture as THREE.Data3DTexture; t.wrapR = THREE.RepeatWrapping; const m = mk(NOISE3, { z: { value: 0 } }); for (let k = 0; k < n; k++) { m.uniforms.z.value = (k + .5) / n; this.draw(m, this.noise, k); } m.dispose(); this.paint.uniforms.tN.value = t; this.quick = new THREE.WebGLRenderTarget(768, 192, o); this.shade = [0, 1].map(() => new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); }
    this.dirty = true;
  }
  /** The next picture is painted whole at once, because something hides the sky. */
  whole() { this.seen = false; }
  /** A fine picture of the sky is up. */
  get done() { return this.seen && !this.first && !this.dirty; }
  /** Put the clouds where they are so many seconds of wind before the place they were painted for. For the film and for taking over from it. */
  back(x: number, y: number) { this.off.set(x, y); }
  /** The light has changed: sun, weather or season. dim: how much of the sun a closed layer still lets through to the clouds below it. */
  light(sun: THREE.Vector3, moon: number, dim: number) { const s = this.paint.uniforms; s.sun.value.copy(sun); s.moonK.value = moon; s.dim.value = dim; this.dirty = true; }
  private set(at: THREE.Vector2) { const s = this.paint.uniforms, m = this.mood; s.mood.value.set(m.cover, m.high, m.gray, m.storm); s.seed.value = m.seed; s.off.value.copy(at); }
  private ground(at: THREE.Vector2) { this.set(at); const t = this.shade[this.cur ^= 1]; this.draw(this.under, t); U.uCloudT.value = t.texture; this.work.copy(at); }
  /** x, y: how far the wind has carried the clouds since the last frame, in metres. whole: paint everything now, for still pictures. */
  update(x: number, y: number, dt: number, whole = false) {
    if (!this.size) return; this.off.x -= x; this.off.y -= y; const P = this.paint.uniforms;
    if (this.dirty) { this.dirty = false; this.set(this.off); this.next = 0; this.at = 0;
      /* The very first picture is painted whole, before the page has shown anything. */
      if (this.hid && !whole && !this.seen) { this.from[0].copy(this.off); this.show = [0, 0]; this.blend = 1; this.wait = 0; this.hurry = 1; this.seen = this.first = true; }
      else if (whole || !this.seen) { this.first = false; const t = this.big[0]; P.steps.value = whole ? 84 : 64; P.part.value.set(0, 0, 1, 1); this.draw(this.paint, t); this.from[0].copy(this.off); this.show = [0, 0]; this.blend = 1; this.at = 1; this.wait = whole ? 1e9 : 4; this.hurry = 1; this.seen = true; }
      else { this.first = false; /* After a change of light: a soft draft at once, and the fine picture soon after. */ P.steps.value = 24; P.rough.value = 1; P.part.value.set(0, 0, 1, 1); this.draw(this.paint, this.quick); P.rough.value = 0; this.hurry = 2; this.from[2].copy(this.off); this.show = [2, 2]; this.blend = 1; this.wait = 0; }
      this.ground(this.off); }
    else if (!whole) {
      // The next picture is painted for the moment when it will be halfway through its time on show.
      if (this.wait > 0) this.wait -= dt; else { const t = this.big[this.at]; if (this.next === 0) { this.from[this.at].copy(this.off); this.n = this.first ? 28 : Math.ceil(this.strips * this.calm / this.hurry); } const n = this.n; this.set(this.from[this.at]); P.steps.value = 64; const w = this.size, a = Math.round(w * this.next / n), b = Math.round(w * (this.next + 1) / n); P.part.value.set(a / w, 0, b / w, 1); this.draw(this.paint, t, 0, [a, 0, b - a, w / 4]); if (++this.next >= n) { this.next = 0; if (this.first) this.first = false; else { this.show = [this.show[1], this.at]; this.blend = 0; } this.hurry = 1; this.at ^= 1; this.ground(this.off); this.wait = 4; } }
      if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / (this.show[0] === 2 ? 1.2 : 6));
    }
    const T = (i: number) => (i === 2 ? this.quick : this.big[i]).texture, u = this.u; u.cA.value = T(this.show[0]); u.cB.value = T(this.show[1]); u.cMix.value = this.blend; u.dA.value.subVectors(this.off, this.from[this.show[0]]); u.dB.value.subVectors(this.off, this.from[this.show[1]]); u.cOn.value = 1; U.uCloudM.value.x = this.off.x - this.work.x; U.uCloudM.value.y = this.off.y - this.work.y; U.uCloudS.value = T(this.show[1]); U.uCloudD.value = u.dB.value;
  }
}
