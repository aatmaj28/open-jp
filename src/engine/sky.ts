// The sky is computed from the sun's height by scattering light through a model atmosphere, then baked to a small
// panorama. That one picture lights the scene, colours the haze and fills the background, so they always agree.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { U, FAST } from './shared';
import { CLOUD_AT, Clouds, type Mood } from './clouds';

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
 float g=dot(c,vec3(.3,.5,.2));c=mix(c,vec3(g)*vec3(.98,1.,1.04),cloud*.80);
 c+=night*moonUp*vec3(.0022,.0030,.0050);c+=night*(vec3(.0046,.0068,.0142)*(1.-.45*q.y)+vec3(.024,.0165,.0105)*exp(-q.y*6.)*.75);
 if(d.y<0.){vec3 e=scatter(normalize(vec3(d.x,.35,d.z)),sun,mie);vec3 T=sunT(vec3(0,RE+60.,0),sun,mie);vec3 lit=ground*(e*.9+T*max(sun.y,0.)*20./3.1416)+night*vec3(.004,.004,.005);c=mix(c,lit,smoothstep(0.,-.06,d.y));}
 c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.,1.,1.02),soft*(1.-night));
 gl_FragColor=vec4(c,1.);}`, depthTest: false, depthWrite: false,
});
/** The color of sunlight after its path through the air: the same sum as sunT above, for one ray from the ground. Reading it back from the graphics chip would hold up the page until every picture before it is done. */
function sunlight(sun: THREE.Vector3, mie: number, out: THREE.Color) {
  const RE = 6360e3, P = RE + 60, y = Math.max(sun.y, -.02), s = y / Math.hypot(sun.x, y, sun.z), k = THREE.MathUtils.smoothstep(sun.y, -.03, .02), b = P * s, c = P * P - RE * RE; if (!k || b < 0 && b * b - c > 0) return out.setRGB(0, 0, 0);
  const L = (-b + Math.sqrt(b * b - P * P + 6420e3 ** 2)) / 8; let r = 0, m = 0, o = 0; for (let i = 0; i < 8; i++) { const d = L * (i + .5), h = Math.max(Math.sqrt(P * P + d * d + 2 * P * d * s) - RE, 0); r += Math.exp(-h / 8000) * L; m += Math.exp(-h / 1200) * L; o += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * L; }
  const T = (R: number, O: number) => k * Math.exp(-(R * r + mie * 1.1 * m + O * o)); return out.setRGB(T(5.8e-6, .65e-6), T(13.5e-6, 1.881e-6), T(33.1e-6, .085e-6));
}

export class Sky {
  readonly dome: THREE.Mesh; readonly env: { value: THREE.Texture | null } = { value: null };
  sunColor = new THREE.Color(); private rt: THREE.WebGLRenderTarget; private shade: THREE.WebGLRenderTarget; private quad = new FullScreenQuad(bakeMat); private pm: THREE.PMREMGenerator; private old: THREE.WebGLRenderTarget | null = null;
  readonly clouds: Clouds;
  constructor(private r: THREE.WebGLRenderer) {
    this.clouds = new Clouds(r);
    this.rt = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.shade = this.rt.clone(); this.rt.texture.mapping = this.shade.texture.mapping = THREE.EquirectangularReflectionMapping; U.uSky.value = this.rt.texture; this.pm = new THREE.PMREMGenerator(r);
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, cloud: bakeMat.uniforms.cloud, moon: { value: new THREE.Vector3(0, -1, 0) }, moonSun: { value: new THREE.Vector3(0, 1, 0) }, moonN: { value: new THREE.Vector3(0, 1, 0) }, moonLit: { value: 0 }, ...this.clouds.u }, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform sampler2D uSky;uniform vec3 uSun,uSunCol,moon,moonSun,moonN;uniform sampler2D cA,cB;uniform vec2 dA,dB;uniform float cMix,cOn;uniform vec4 uHaze;uniform float uNight,cloud,moonLit;
// The dark plains of the near side, roughly where they lie: longitude and latitude on the moon, and size.
float maria(vec2 p){float d=0.;d=max(d,1.-length((p-vec2(-.25,.52))/vec2(.30,.26)));d=max(d,1.-length((p-vec2(.27,.45))/vec2(.21,.19)));d=max(d,1.-length((p-vec2(.47,.14))/vec2(.24,.20)));d=max(d,1.-length((p-vec2(.76,.28))/vec2(.13,.12)));d=max(d,1.-length((p-vec2(.68,-.08))/vec2(.18,.22)));d=max(d,1.-length((p-vec2(-.62,.20))/vec2(.32,.55)));d=max(d,1.-length((p-vec2(-.25,-.34))/vec2(.26,.20)));d=max(d,1.-length((p-vec2(-.58,-.40))/vec2(.13,.13)));return smoothstep(0.,.45,d);}${FAST}
vec3 skyAt(vec3 d){return texture2D(uSky,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5)).rgb;}
#define CLOUD_FINE
${CLOUD_AT}
void main(){vec3 v=normalize(d);vec3 c=skyAt(vec3(v.x,max(v.y,.002),v.z));float m=dot(v,uSun);vec4 cl=vec4(0,0,0,1);
 if(cOn>.5&&v.y>0.){vec2 g=vec2(vn(v.xz/(v.y+.25)*150.),vn(v.xz/(v.y+.25)*150.+31.))-.5;vec3 q=normalize(v+vec3(g.x,g.y,g.x-g.y)*.0011);cl=cMix>=1.?cloudAt(cB,q,dB):mix(cloudAt(cA,q,dA),cloudAt(cB,q,dB),cMix);}
 c+=cl.a*uSunCol*(smoothstep(.99992,.99997,m)*60.+pow(max(m,0.),6000.)*3.+pow(max(m,0.),700.)*1.1+pow(max(m,0.),90.)*.16+pow(max(m,0.),12.)*.02)*step(-.01,v.y);
 float mm=dot(v,moon);if(moonLit>0.&&mm>.95&&v.y>-.02){vec3 e=(v-moon*mm)/.0052;float r=length(e),w=max(fwidth(r),1e-4);float disc=1.-smoothstep(1.-w,1.+w,r);if(disc>0.){float h=sqrt(max(0.,1.-min(r,1.)*min(r,1.)));vec3 n=normalize(e-moon*h);vec3 R=normalize(cross(moonN,-moon)),N=cross(-moon,R);float lit=smoothstep(-.02,.22,dot(n,moonSun));vec2 q=vec2(dot(n,R),dot(n,N));float g=(1.-.42*maria(q)*(.8+.4*vn(q*9.)))*(.88+.24*vn(q*22.));c+=disc*(lit*g*vec3(1.,.96,.88)*(.10+.95*uNight)+vec3(.006,.007,.009)*uNight*g)*cl.a;}
  c+=moonLit*uNight*(pow(max(mm,0.),1400.)*.05+pow(max(mm,0.),90.)*.006)*vec3(.9,.95,1.)*(.35+.65*cl.a)*(1.-cloud*.8);}
 c=c*cl.a+cl.rgb;
 { float od=uHaze.x*uHaze.w/uHaze.y/max(v.y,.03);c=mix(c,skyAt(normalize(vec3(v.x,.055,v.z))),(1.-exp(-od))*smoothstep(.00035,.0016,uHaze.x)); }
 gl_FragColor=vec4(c,1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m); this.dome.frustumCulled = false; this.dome.renderOrder = 1000;
  }
  /** Where the moon stands, which way its light comes from and which way its north points. lit: how much of its face is lit. The drift of the clouds follows the wind. */
  moon(at: THREE.Vector3, light: THREE.Vector3, north: THREE.Vector3, lit: number) { const u = (this.dome.material as THREE.ShaderMaterial).uniforms; u.moon.value.copy(at); u.moonSun.value.copy(light); u.moonN.value.copy(north); u.moonLit.value = Math.max(.02, lit); bakeMat.uniforms.moonUp.value = lit * THREE.MathUtils.smoothstep(at.y, 0, .5); }
  /** sun: direction to the sun. cloud: how far a closed gray layer covers the sky, from 0 to 1. haze: 0 crisp to 1 thick. */
  update(sun: THREE.Vector3, cloud: number, haze: number, ground: THREE.Color, scene: THREE.Scene, mood: Mood, moon: number) {
    const u = bakeMat.uniforms; u.sun.value.copy(sun); u.cloud.value = cloud; u.mie.value = THREE.MathUtils.lerp(3.2e-6, 16e-6, haze); u.ground.value.copy(ground);
    U.uSun.value.copy(sun); U.uNight.value = 1 - THREE.MathUtils.smoothstep(sun.y, -0.13, 0.035);
    const prev = this.r.getRenderTarget(); this.quad.material = bakeMat; this.r.setRenderTarget(this.rt); this.quad.render(this.r);
    sunlight(sun, u.mie.value, this.sunColor).multiplyScalar(1 - .985 * cloud);
    U.uSunCol.value.copy(this.sunColor).multiplyScalar(6.4); this.r.setRenderTarget(prev); this.clouds.mood = mood; this.clouds.light(sun, moon, 1);
    // The light that falls in the shade is the same sky with some of its blue taken out, as an eye or a camera set for daylight does.
    u.soft.value = .42; this.quad.material = bakeMat; this.r.setRenderTarget(this.shade); this.quad.render(this.r); u.soft.value = 0; this.r.setRenderTarget(prev);
    const e = this.pm.fromEquirectangular(this.shade.texture); scene.environment = e.texture; this.old?.dispose(); this.old = e;
  }
}
