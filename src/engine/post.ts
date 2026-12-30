// Post-processing: ambient occlusion from depth, soft bloom, filmic tone mapping and a light grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { U } from './shared';

const V = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** The pictures are made once at full size, and only the lower left part of them is drawn and read. So the sharpness can change from one frame to the next, and nothing has to be built for it. */
const PART = { value: new THREE.Vector2(1, 1) }, TAP = 'uniform vec2 part;vec4 T(sampler2D t,vec2 q){vec2 m=.5/vec2(textureSize(t,0));return texture2D(t,clamp(q*part,m,part-m));}\n';
const mk = (f: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 u;\n' + TAP + f.replaceAll('texture2D(', 'T('), uniforms: { ...uniforms, part: PART }, depthTest: false, depthWrite: false });
const DEPTH = `uniform sampler2D tD;uniform vec2 px;uniform mat4 iP;uniform vec2 nf;
float lin(float d){return nf.x*nf.y/((1.-d)*(nf.y-nf.x)+nf.x);}
vec3 pos(vec2 q){vec2 s=q*2.-1.;return vec3(iP[0][0]*s.x+iP[3][0],iP[1][1]*s.y+iP[3][1],-1.)*lin(texture2D(tD,q).x);}`;      // 1-d is exact, so nothing more is lost far away than the depth picture itself has lost

export class Post {
  hdr!: THREE.WebGLRenderTarget; private ao!: THREE.WebGLRenderTarget; private ao2!: THREE.WebGLRenderTarget; private chain: THREE.WebGLRenderTarget[] = []; private q = new FullScreenQuad();
  exposure = 1; bloom = 0.06; /** contrast, color, depth of shade, and warmth of the light by day */ grade = new THREE.Vector4(1.36, 1.22, 1, .8); aoOn = true; /** Its strength. At 0 the step is skipped. */ aoK = 1; samples: number; aoScale = 1.5;
  /** How many directions and steps the ambient shading looks in. */
  aoQuality(dirs: number, steps: number) { const d = this.mAO.defines ?? (this.mAO.defines = {}); if (d.DIRS === dirs && d.STEPS === steps) return; d.DIRS = dirs; d.STEPS = steps; this.mAO.needsUpdate = true; }
  private mAO = mk(`${DEPTH}uniform float asp,time;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){float d0=texture2D(tD,u).x;if(d0>.99999){gl_FragColor=vec4(1);return;}vec3 p=pos(u);
 vec3 r=pos(u+vec2(px.x,0)),l=pos(u-vec2(px.x,0)),t=pos(u+vec2(0,px.y)),b=pos(u-vec2(0,px.y));vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b;vec3 n=normalize(cross(dx,dy)),v=normalize(-p);
 float eps=.06-p.z*6e-4/max(dot(n,v),.08); // depth is coarse far off, most of all along flat ground and water, and its steps are not corners
 float j=ign(gl_FragCoord.xy),j2=fract(j*7.31+.37);float occ=0.;
 for(int s=0;s<2;s++){float R=s==0?.75:3.6;float sr=min(R/(-p.z)*.9,.22);float o=0.;
  for(int i=0;i<DIRS;i++){float a=(float(i)+j)*3.14159265/float(DIRS);vec2 dir=vec2(cos(a),sin(a)*asp);float h1=0.,h2=0.;
   for(int k=1;k<=STEPS;k++){float f=(float(k)-.5*j2)/float(STEPS);f*=f;vec2 of=dir*max(sr*f,px.y*float(k));
    vec3 q=pos(u+of)-p;float L=length(q);h1=max(h1,(dot(q,n)/L-eps)*(1.-smoothstep(R*.5,R*1.6,L)));q=pos(u-of)-p;L=length(q);h2=max(h2,(dot(q,n)/L-eps)*(1.-smoothstep(R*.5,R*1.6,L)));}
   o+=h1+h2;}occ+=o/float(2*DIRS)*(s==0?.8:.75);}
 gl_FragColor=vec4(vec3(clamp(1.-occ*1.05,0.,1.)),1.);}`, { tD: { value: null }, px: { value: new THREE.Vector2() }, iP: { value: new THREE.Matrix4() }, nf: { value: new THREE.Vector2() }, asp: { value: 1 }, time: { value: 0 } });
  private mBlur = mk(`${DEPTH}uniform sampler2D tA;uniform vec2 dir;void main(){float z=lin(texture2D(tD,u).x);float s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 q=u+dir*float(i);float g=exp(-float(i*i)*.12)*exp(-abs(lin(texture2D(tD,q).x)-z)/(z*.02+.05));s+=texture2D(tA,q).x*g;w+=g;}gl_FragColor=vec4(vec3(s/w),1.);}`,
    { tD: { value: null }, tA: { value: null }, dir: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, iP: { value: new THREE.Matrix4() }, nf: { value: new THREE.Vector2() } });
  private mDown = mk(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(t,u+o*px).rgb,vec3(24.));return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.12):c;}void main(){vec3 c=g(vec2(0))*.25+(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125+(g(vec2(2,0))+g(vec2(-2,0))+g(vec2(0,2))+g(vec2(0,-2)))*.0625;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  private mUp = mk(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){float w=(i==0?2.:1.)*(j==0?2.:1.);c+=texture2D(t,u+vec2(i,j)*px*1.2).rgb*w;}gl_FragColor=vec4(c/16.*.86,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  private mWet = mk(`${DEPTH}uniform sampler2D tC;uniform mat4 P,VI;uniform float uWet,uRain;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){gl_FragColor=vec4(0);float d0=texture2D(tD,u).x;if(d0>.99999)return;vec3 p=pos(u);if(-p.z>140.)return;vec3 r=pos(u+vec2(px.x,0)),l=pos(u-vec2(px.x,0)),t=pos(u+vec2(0,px.y)),b=pos(u-vec2(0,px.y));vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b;vec3 n=normalize(cross(dx,dy));vec3 wn=normalize(mat3(VI)*n);if(wn.y<.965)return;
 float hold=texture2D(tC,u).a;if(hold<.04)return;vec3 w=(VI*vec4(p,1.)).xyz;float pud=smoothstep(.80,.88,vn(w.xz*.37)+.18*vn(w.xz*1.3));float rough=mix(.24,.012+.045*uRain,pud);vec3 up=normalize((transpose(VI)*vec4(0,1,0,0)).xyz);vec3 bump=vec3(vn(w.xz*23.)-.5,0.,vn(w.xz*23.+9.)-.5)*rough+vec3(h21(gl_FragCoord.xy)-.5,0.,h21(gl_FragCoord.yx+7.)-.5)*rough*.8;n=normalize(up+mat3(transpose(VI))*bump);
 vec3 v=normalize(p),R=reflect(v,n);float F=.03+.97*pow(1.-max(dot(-v,n),0.),5.);float st=.35+h21(gl_FragCoord.xy+3.)*.25,L=st*.6;vec3 hit=vec3(0);float ok=0.;for(int i=0;i<34;i++){vec3 q=p+R*L;vec4 c=P*vec4(q,1.);vec2 s=c.xy/c.w*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||q.z>-.3)break;float z=lin(texture2D(tD,s).x),dz=-q.z-z;if(dz>0.&&dz<st*2.2+.25){vec2 e=smoothstep(vec2(0),vec2(.09),s)*smoothstep(vec2(1),vec2(.93),s);hit=texture2D(tC,s).rgb;ok=e.x*e.y;break;}st*=1.135;L+=st;}
 float k=ok*uWet*hold*clamp(F*mix(.42,1.7,pud)+mix(.010,.03,pud),0.,.8);gl_FragColor=vec4(min(hit,vec3(3.))*k,k);}`, { tD: { value: null }, tC: { value: null }, px: { value: new THREE.Vector2() }, iP: { value: new THREE.Matrix4() }, nf: { value: new THREE.Vector2() }, P: { value: new THREE.Matrix4() }, VI: { value: new THREE.Matrix4() }, uWet: U.uWet, uRain: U.uRain });
  /** In thick woods the corner shading is worked out at a third of the size: among leaves the difference cannot be seen, and those are the slowest views. */ thick = false; private few: THREE.WebGLRenderTarget[] = [];
  private wet!: THREE.WebGLRenderTarget; private sharp: THREE.WebGLRenderTarget | null = null; private mLens: THREE.ShaderMaterial | null = null;
  /** For pictures only. focus: metres to what is sharp. open: how far the lens is open, from 0 to 1. */ lens: { focus: number; open: number } | null = null;
  /** What lies nearer or farther than the focus spreads into soft discs. The corner shading goes in here too, so that it blurs with what it belongs to. */
  private blur(cam: THREE.PerspectiveCamera, L: { focus: number; open: number }) {
    const w = this.hdr.width, h = this.hdr.height; if (!this.sharp) { const q = { t: this.sharp = new THREE.WebGLRenderTarget(this.full.x, this.full.y, { type: THREE.HalfFloatType, depthBuffer: false }), w: this.full.x, h: this.full.y }; this.r.initRenderTarget(q.t); this.all.push(q); this.part(q); }
    const m = this.mLens ??= mk(`uniform sampler2D tC,tA;uniform float focus,open,asp,aoK;uniform float hgt;${DEPTH}
float coc(float z){return clamp(open*.085*abs(1./focus-1./z),0.,.024);}
vec3 see(vec2 q){vec3 c=min(texture2D(tC,q).rgb,vec3(30.));return c*mix(1.,texture2D(tA,q).x,aoK*.9);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){float z=lin(texture2D(tD,u).x),c=coc(z),t=1.,a=ign(gl_FragCoord.xy)*6.2831853;vec3 s=see(u);float one=1./hgt,most=.024*open+one;
 for(int i=1;i<96;i++){float r=sqrt(float(i)/96.)*most;a+=2.3999632;vec2 q=u+vec2(cos(a)*asp,sin(a))*r;float zq=lin(texture2D(tD,q).x),cq=coc(zq);if(zq>z)cq=min(cq,c*1.6);float k=smoothstep(r-one*1.5,r+one*1.5,cq);s+=mix(s/t,see(q),k);t+=1.;}
 gl_FragColor=vec4(s/t,1.);}`, { tC: { value: null }, tA: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, iP: { value: new THREE.Matrix4() }, nf: { value: new THREE.Vector2() }, focus: { value: 5 }, open: { value: 0 }, asp: { value: 1 }, aoK: { value: 1 }, hgt: { value: 1 } }), q = m.uniforms;
    q.tC.value = this.hdr.texture; q.tA.value = (this.thick ? this.few[0] : this.ao).texture; q.tD.value = this.hdr.depthTexture; q.nf.value.set(cam.near, cam.far); q.focus.value = Math.max(.4, L.focus); q.open.value = L.open; q.asp.value = h / w; q.hgt.value = h; q.aoK.value = this.aoOn ? this.aoK : 0; this.pass(m, this.sharp); return this.sharp.texture;
  }
  private mOut = mk(`uniform sampler2D tC,tA,tB,tW;uniform vec4 gr;uniform float ev,bl,aoK,uNight,asp,uWet;uniform vec2 wp;
// AgX-style curve: colours stay believable as they brighten, with no harsh clipping.
vec3 agx(vec3 v){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=m*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
vec3 agxEnd(vec3 v){const mat3 m=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return pow(max(m*v,0.),vec3(2.2));}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c=texture2D(tC,u).rgb;if(uWet>.01){vec4 w=vec4(0);for(int i=-4;i<=4;i++){float g=exp(-float(i*i)*.09)*.1735;w+=(texture2D(tW,u+vec2(.7*float(i-2*(i/2)),float(i)*2.4)*wp)+texture2D(tW,u+vec2(-1.1,float(i)*2.4+1.1)*wp))*g*.5;}if(w.a>.001)c=w.rgb+c*(1.-w.a);}float a=mix(1.,texture2D(tA,u).x,aoK);float l=dot(c,vec3(.25,.6,.15));c*=mix(vec3(a),mix(vec3(a),vec3(1.),.12),.5)*mix(1.,1.,l);c=mix(c,texture2D(tB,u).rgb,bl);
 if(uNight>.01){float l=dot(c,vec3(.25,.6,.15));c=mix(c,l*vec3(.80,.98,1.38),uNight*.66*(1.-smoothstep(.004,.065,l))*(1.-smoothstep(.35,.75,(c.r-c.b)/max(max(c.r,c.g),1e-5))*smoothstep(.22,.42,c.g/max(c.r,1e-5))));}      // in dim light eyes lose color, and what is left leans toward blue; lit windows keep theirs
 c*=ev*mix(mix(vec3(1.36),vec3(1.42,1.37,1.30),gr.w),vec3(1.),uNight);vec3 g=agx(c);float y=dot(g,vec3(.2126,.7152,.0722));g=mix(vec3(y),g,mix(gr.y,1.3,uNight));g=pow(max(g,0.),vec3(mix(gr.x,1.42,uNight)));g=agxEnd(g);
 vec2 q=(u-.5)*vec2(min(asp,1.6),1.);g*=1.-.22*smoothstep(.35,1.05,length(q)*1.15);
 g=clamp(g,0.,1.);g=mix(12.92*g,1.055*pow(g,vec3(1./2.4))-.055,step(.0031308,g));gl_FragColor=vec4(g+(h(gl_FragCoord.xy)-.5)/255.,1.);}`,
    { tC: { value: null }, tA: { value: null }, tB: { value: null }, gr: { value: new THREE.Vector4() }, ev: { value: 1 }, bl: { value: .06 }, aoK: { value: 1 }, uNight: U.uNight, asp: { value: 1 }, tW: { value: null }, wp: { value: new THREE.Vector2() }, uWet: U.uWet });
  constructor(private r: THREE.WebGLRenderer, samples = 4) { this.samples = samples; this.aoQuality(4, 4); }
  private all: { t: THREE.WebGLRenderTarget; w: number; h: number }[] = []; /** The largest picture there is room for. */ full = new THREE.Vector2();
  /** Draw at this share of the full size from now on. */
  use(k: number) {
    const W = this.full.x, H = this.full.y, w = Math.max(16, Math.min(W, Math.round(W * k))), h = Math.max(16, Math.min(H, Math.round(H * k))); PART.value.set(w / W, h / H); for (const q of this.all) this.part(q);
  }
  private part({ t, w, h }: { t: THREE.WebGLRenderTarget; w: number; h: number }) { t.width = Math.ceil(w * PART.value.x - 1e-6); t.height = Math.ceil(h * PART.value.y - 1e-6); t.viewport.set(0, 0, t.width, t.height); t.scissor.set(0, 0, t.width, t.height); if (t.depthTexture) { const i = t.depthTexture.image as { width: number; height: number }; i.width = t.width; i.height = t.height; } }
  /** Room for a picture of this size. */
  size(w: number, h: number) {
    for (const t of [this.hdr, this.ao, this.ao2, this.wet, ...this.few, ...this.chain]) t?.dispose(); this.sharp?.dispose(); this.sharp = null; const H = THREE.HalfFloatType;
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: H, samples: this.samples }); this.hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const a = Math.ceil(w / this.aoScale), b = Math.ceil(h / this.aoScale); this.ao = new THREE.WebGLRenderTarget(a, b, { depthBuffer: false }); this.ao2 = this.ao.clone(); this.few = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.ceil(w / 3), Math.ceil(h / 3), { depthBuffer: false })); this.wet = new THREE.WebGLRenderTarget(a, b, { type: H, depthBuffer: false }); this.chain = [];
    for (let i = 1; i <= 6; i++) this.chain.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), { type: H, depthBuffer: false }));
    this.full.set(w, h); PART.value.set(1, 1); this.all = [this.hdr, this.ao, this.ao2, this.wet, ...this.few, ...this.chain].map(t => { this.r.initRenderTarget(t); return { t, w: t.width, h: t.height }; });
  }
  private mAt = mk('uniform sampler2D tD;uniform vec2 at;void main(){gl_FragColor=vec4(texture2D(tD,at).x);}', { tD: { value: null }, at: { value: new THREE.Vector2() } }); private one: THREE.WebGLRenderTarget | null = null;
  /** How far along a view ray the last picture shows something. u and v run from 0 to 1, from the bottom left. */
  distance(u: number, v: number, cam: THREE.PerspectiveCamera, dir: THREE.Vector3) {
    this.one ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false }); this.mAt.uniforms.tD.value = this.hdr.depthTexture; this.mAt.uniforms.at.value.set(u, v); this.pass(this.mAt, this.one); const a = new Float32Array(4); this.r.readRenderTargetPixels(this.one, 0, 0, 1, 1, a); this.r.setRenderTarget(null);
    if (a[0] >= .9999999) return Infinity; const n = cam.near, f = cam.far, z = 2 * n * f / (f + n - (a[0] * 2 - 1) * (f - n)); return z / Math.max(.05, dir.dot(cam.getWorldDirection(new THREE.Vector3())));
  }
  /** How deep into the picture something lies at a point of it, in metres. */
  sight(u: number, v: number, cam: THREE.PerspectiveCamera) { return this.distance(u, v, cam, cam.getWorldDirection(new THREE.Vector3())); }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null, blend = false) { m.blending = blend ? THREE.AdditiveBlending : THREE.NoBlending; this.q.material = m; this.r.setRenderTarget(t); this.q.render(this.r); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r, w = this.hdr.width, h = this.hdr.height; r.autoClear = true; r.setRenderTarget(this.hdr); r.render(scene, cam); r.autoClear = false;
    const one = this.thick ? this.few[0] : this.ao, two = this.thick ? this.few[1] : this.ao2; if (this.aoOn && this.aoK > 0) {
      const A = this.mAO.uniforms; A.tD.value = this.hdr.depthTexture; A.px.value.set(1 / one.width, 1 / one.height); A.iP.value.copy(cam.projectionMatrixInverse); A.nf.value.set(cam.near, cam.far); A.asp.value = w / h; this.pass(this.mAO, one);
      const B = this.mBlur.uniforms; B.tD.value = this.hdr.depthTexture; B.nf.value.copy(A.nf.value); B.tA.value = one.texture; B.dir.value.set(1 / one.width, 0); this.pass(this.mBlur, two); B.tA.value = two.texture; B.dir.value.set(0, 1 / one.height); this.pass(this.mBlur, one);
    }
    if (U.uWet.value > .01) { const W = this.mWet.uniforms; W.tD.value = this.hdr.depthTexture; W.tC.value = this.hdr.texture; W.px.value.set(1 / this.wet.width, 1 / this.wet.height); W.iP.value.copy(cam.projectionMatrixInverse); W.nf.value.set(cam.near, cam.far); W.P.value.copy(cam.projectionMatrix); W.VI.value.copy(cam.matrixWorld); this.pass(this.mWet, this.wet); }
    const L = this.lens && this.lens.open > .01 ? this.lens : null, seen = L ? this.blur(cam, L) : this.hdr.texture; if (!L && this.sharp) { const t = this.sharp; this.all = this.all.filter(q => q.t !== t); t.dispose(); this.sharp = null; }
    let src = seen, sw = w, sh = h; const D = this.mDown.uniforms;
    for (let i = 0; i < 6; i++) { const t = this.chain[i]; D.t.value = src; D.px.value.set(1 / sw, 1 / sh); D.first.value = i ? 0 : 1; this.pass(this.mDown, t); src = t.texture; sw = t.width; sh = t.height; }
    for (let i = 5; i > 0; i--) { const a = this.chain[i]; this.mUp.uniforms.t.value = a.texture; this.mUp.uniforms.px.value.set(1 / a.width, 1 / a.height); this.pass(this.mUp, this.chain[i - 1], true); }
    const O = this.mOut.uniforms; O.tC.value = seen; O.tA.value = one.texture; O.tB.value = this.chain[0].texture; O.ev.value = this.exposure; O.gr.value.copy(this.grade); O.bl.value = this.bloom / 4.5; O.aoK.value = this.aoOn && !L ? this.aoK : 0; O.asp.value = w / h; O.tW.value = this.wet.texture; O.wp.value.set(1 / this.wet.width, 1 / this.wet.height); this.pass(this.mOut, null);
  }
}
