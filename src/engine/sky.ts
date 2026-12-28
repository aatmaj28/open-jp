// The sky is computed from the sun's height by scattering light through a model atmosphere, then baked to a small
// panorama. That one picture lights the scene, colours the haze and fills the background, so they always agree.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { U, FAST } from './shared';

const ATM = /* glsl */`
const float RE=6360e3,RA=6420e3;const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6);const vec3 BO=vec3(.65e-6,1.881e-6,.085e-6);
float hit(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
vec3 dens(vec3 p){float h=max(length(p)-RE,0.);return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 sunT(vec3 p,vec3 s,float bm){float b=dot(p,s),c=dot(p,p)-RE*RE;if(b<0.&&b*b-c>0.)return vec3(0);float L=hit(p,s,RA)/8.;vec3 o=vec3(0);for(int i=0;i<8;i++)o+=dens(p+s*L*(float(i)+.5))*L;return exp(-(BR*o.x+bm*1.1*o.y+BO*o.z));}
vec3 scatter(vec3 d,vec3 s,float bm){vec3 o=vec3(0,RE+60.,0);float g0=dot(o,d);float gr=g0*g0-dot(o,o)+RE*RE;float L=(g0<0.&&gr>0.)?-g0-sqrt(gr):hit(o,d,RA);L/=28.;
 float m=dot(d,s),pr=.0597*(1.+m*m),g=.78,pm=.1194*(1.-g*g)*(1.+m*m)/((2.+g*g)*pow(1.+g*g-2.*g*m,1.5));vec3 od=vec3(0),c=vec3(0);
 for(int i=0;i<28;i++){vec3 p=o+d*L*(float(i)+.5),q=dens(p)*L;od+=q*.5;vec3 T=exp(-(BR*od.x+bm*1.1*od.y+BO*od.z)),S=sunT(p,s,bm);c+=T*(S*(BR*q.x*pr+bm*q.y*pm)+(BR*q.x+bm*q.y)*.060*mix(vec3(.34,.62,1.12),S,.30)*smoothstep(-.18,.12,s.y));od+=q*.5;}return c*20.;}`;

const bakeMat = new THREE.ShaderMaterial({
  uniforms: { sun: { value: new THREE.Vector3() }, night: U.uNight, cloud: { value: 0.3 }, mie: { value: 4.5e-6 }, moonUp: { value: 0 }, ground: { value: new THREE.Color(0.2, 0.2, 0.18) }, soft: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u;uniform vec3 sun,ground;uniform float night,cloud,mie,moonUp,soft;${ATM}
void main(){float a=(u.x-.5)*6.2831853,b=(u.y-.5)*3.14159265;vec3 d=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));vec3 q=normalize(vec3(d.x,max(d.y,.004),d.z));
 vec3 c=scatter(q,sun,mie);float day=smoothstep(-.12,.1,sun.y);
 float g=dot(c,vec3(.3,.5,.2));c=mix(c,vec3(g)*vec3(.98,1.,1.04),cloud*.72);
 c+=night*moonUp*vec3(.0022,.0030,.0050);c+=night*(vec3(.0046,.0068,.0142)*(1.-.45*q.y)+vec3(.024,.0165,.0105)*exp(-q.y*6.)*.75);
 if(d.y<0.){vec3 e=scatter(normalize(vec3(d.x,.35,d.z)),sun,mie);vec3 T=sunT(vec3(0,RE+60.,0),sun,mie);vec3 lit=ground*(e*.9+T*max(sun.y,0.)*20./3.1416)+night*vec3(.004,.004,.005);c=mix(c,lit,smoothstep(0.,-.06,d.y));}
 c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.,1.,1.02),soft*(1.-night));
 gl_FragColor=vec4(c,1.);}`, depthTest: false, depthWrite: false,
});
const probeMat = new THREE.ShaderMaterial({ uniforms: bakeMat.uniforms, vertexShader: bakeMat.vertexShader,
  fragmentShader: `varying vec2 u;uniform vec3 sun;uniform float mie;${ATM}void main(){vec3 s=normalize(vec3(sun.x,max(sun.y,-.02),sun.z));gl_FragColor=vec4(sunT(vec3(0,RE+60.,0),s,mie)*smoothstep(-.03,.02,sun.y),1.);}`, depthTest: false, depthWrite: false });

export class Sky {
  readonly dome: THREE.Mesh; readonly env: { value: THREE.Texture | null } = { value: null };
  sunColor = new THREE.Color(); private rt: THREE.WebGLRenderTarget; private shade: THREE.WebGLRenderTarget; private quad = new FullScreenQuad(bakeMat); private pm: THREE.PMREMGenerator; private old: THREE.WebGLRenderTarget | null = null;
  constructor(private r: THREE.WebGLRenderer) {
    this.rt = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.shade = this.rt.clone(); this.rt.texture.mapping = this.shade.texture.mapping = THREE.EquirectangularReflectionMapping; U.uSky.value = this.rt.texture; this.pm = new THREE.PMREMGenerator(r);
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, cloud: bakeMat.uniforms.cloud, moon: { value: new THREE.Vector3(0, -1, 0) }, moonSun: { value: new THREE.Vector3(0, 1, 0) }, moonN: { value: new THREE.Vector3(0, 1, 0) }, moonLit: { value: 0 }, drift: { value: new THREE.Vector2() } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform sampler2D uSky;uniform vec3 uSun,uSunCol,moon,moonSun,moonN;uniform vec2 drift;uniform vec4 uHaze;uniform float uNight,cloud,moonLit;
// The dark plains of the near side, roughly where they lie: longitude and latitude on the moon, and size.
float maria(vec2 p){float d=0.;d=max(d,1.-length((p-vec2(-.25,.52))/vec2(.30,.26)));d=max(d,1.-length((p-vec2(.27,.45))/vec2(.21,.19)));d=max(d,1.-length((p-vec2(.47,.14))/vec2(.24,.20)));d=max(d,1.-length((p-vec2(.76,.28))/vec2(.13,.12)));d=max(d,1.-length((p-vec2(.68,-.08))/vec2(.18,.22)));d=max(d,1.-length((p-vec2(-.62,.20))/vec2(.32,.55)));d=max(d,1.-length((p-vec2(-.25,-.34))/vec2(.26,.20)));d=max(d,1.-length((p-vec2(-.58,-.40))/vec2(.13,.13)));return smoothstep(0.,.45,d);}${FAST}
vec3 skyAt(vec3 d){return texture2D(uSky,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5)).rgb;}
float cf(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.52;}return s;}
void main(){vec3 v=normalize(d);vec3 c=skyAt(vec3(v.x,max(v.y,.002),v.z));float m=dot(v,uSun);
 c+=uSunCol*(smoothstep(.99992,.99997,m)*60.+pow(max(m,0.),6000.)*3.+pow(max(m,0.),700.)*1.1+pow(max(m,0.),90.)*.16+pow(max(m,0.),12.)*.02)*step(-.01,v.y);
 float mm=dot(v,moon);if(moonLit>0.&&mm>.95&&v.y>-.02){vec3 e=(v-moon*mm)/.0052;float r=length(e),w=max(fwidth(r),1e-4);float disc=1.-smoothstep(1.-w,1.+w,r);if(disc>0.){float h=sqrt(max(0.,1.-min(r,1.)*min(r,1.)));vec3 n=normalize(e-moon*h);vec3 R=normalize(cross(moonN,-moon)),N=cross(-moon,R);float lit=smoothstep(-.02,.22,dot(n,moonSun));vec2 q=vec2(dot(n,R),dot(n,N));float g=(1.-.42*maria(q)*(.8+.4*vn(q*9.)))*(.88+.24*vn(q*22.));c+=disc*(lit*g*vec3(1.,.96,.88)*(.10+.95*uNight)+vec3(.006,.007,.009)*uNight*g)*(1.-smoothstep(.6,.95,cloud));}
  c+=moonLit*uNight*(pow(max(mm,0.),1400.)*.05+pow(max(mm,0.),90.)*.006)*vec3(.9,.95,1.)*(1.-smoothstep(.7,1.,cloud));}
 if(v.y>.015&&cloud>.01){vec2 p=v.xz/(v.y+.12);vec2 w=-drift;float n=cf(p*1.15+w),n2=cf(p*1.15+w+uSun.xz*.12);float few=1.-smoothstep(.45,.85,cloud),field=vn(p*.36+w*.31+5.),cov=mix(.74,.32,cloud)+few*(.13-.30*smoothstep(.35,.8,field));float a=smoothstep(cov,cov+mix(.3,.17,few),n);float t=smoothstep(cov,cov+.5,n2);
  vec3 amb=skyAt(normalize(vec3(-uSun.x*.2,.75,-uSun.z*.2)))*1.15;vec3 lit=uSunCol*(.16+.5*pow(max(m,0.),6.))*(1.-t*.72);amb=mix(amb,vec3(dot(amb,vec3(.3,.5,.2))),.55);vec3 cc=amb*(1.15-t*.45)+lit*1.25+uNight*vec3(.012,.0095,.008);c=mix(c,cc,a*smoothstep(.015,.2,v.y)*.92);}
 { float od=uHaze.x*uHaze.w/uHaze.y/max(v.y,.03);c=mix(c,skyAt(normalize(vec3(v.x,.055,v.z))),(1.-exp(-od))*smoothstep(.00035,.0016,uHaze.x)); }
 gl_FragColor=vec4(c,1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m); this.dome.frustumCulled = false; this.dome.renderOrder = 1000;
  }
  /** Where the moon stands, which way its light comes from and which way its north points. lit: how much of its face is lit. The drift of the clouds follows the wind. */
  moon(at: THREE.Vector3, light: THREE.Vector3, north: THREE.Vector3, lit: number) { const u = (this.dome.material as THREE.ShaderMaterial).uniforms; u.moon.value.copy(at); u.moonSun.value.copy(light); u.moonN.value.copy(north); u.moonLit.value = Math.max(.02, lit); bakeMat.uniforms.moonUp.value = lit * THREE.MathUtils.smoothstep(at.y, 0, .5); }
  blow(x: number, y: number) { const d = (this.dome.material as THREE.ShaderMaterial).uniforms.drift.value as THREE.Vector2; d.x = (d.x + x) % 256; d.y = (d.y + y) % 256; }
  /** sun: direction to the sun. cloud: 0 clear to 1 overcast. haze: 0 crisp to 1 thick. */
  update(sun: THREE.Vector3, cloud: number, haze: number, ground: THREE.Color, scene: THREE.Scene) {
    const u = bakeMat.uniforms; u.sun.value.copy(sun); u.cloud.value = cloud; u.mie.value = THREE.MathUtils.lerp(3.2e-6, 16e-6, haze); u.ground.value.copy(ground);
    U.uSun.value.copy(sun); U.uNight.value = 1 - THREE.MathUtils.smoothstep(sun.y, -0.13, 0.035);
    const prev = this.r.getRenderTarget(); this.quad.material = bakeMat; this.r.setRenderTarget(this.rt); this.quad.render(this.r);
    // Read back the colour of sunlight after its path through the air.
    const p = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false }); this.quad.material = probeMat; this.r.setRenderTarget(p); this.quad.render(this.r);
    const a = new Float32Array(4); this.r.readRenderTargetPixels(p, 0, 0, 1, 1, a); p.dispose(); this.sunColor.setRGB(a[0], a[1], a[2]).multiplyScalar((1 - cloud * .86) * (1 - .9 * THREE.MathUtils.smoothstep(cloud, .75, 1)));
    U.uSunCol.value.copy(this.sunColor).multiplyScalar(6.4); this.r.setRenderTarget(prev);
    // The light that falls in the shade is the same sky with some of its blue taken out, as an eye or a camera set for daylight does.
    u.soft.value = .42; this.quad.material = bakeMat; this.r.setRenderTarget(this.shade); this.quad.render(this.r); u.soft.value = 0; this.r.setRenderTarget(prev);
    const e = this.pm.fromEquirectangular(this.shade.texture); scene.environment = e.texture; this.old?.dispose(); this.old = e;
  }
}
