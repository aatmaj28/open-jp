// Uniforms and shader code every material shares: haze, night light, wetness, snow and noise.
import * as THREE from 'three';

const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
export const U = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uSky: { value: black as THREE.Texture }, uHaze: { value: new THREE.Vector4(0.00022, 0.012, 0, 1) }, // density, falloff per metre, base height, strength
  uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uLeaf: { value: 1 }, uAutumn: { value: 0 }, uBloomS: { value: 0 }, uGrass: { value: 1 },
  uLamp: { value: black as THREE.Texture }, uLampBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uWind: { value: new THREE.Vector2(0.6, 0.25) },
};
export type Shared = typeof U;

export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
// Distance to the border between random cells, for cracks and stonework.
vec3 cells(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr;float md=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),o=h22(n+g)*.8+.1,r=g+o-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 float id=h21(n+mg);md=8.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),o=h22(n+g)*.8+.1,r=g+o-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}return vec3(md,id,0.);}
// A line of half width w at every whole number of x, filtered so it never shimmers far away.
float grid(float x,float w){float f=fwidth(x),d=abs(fract(x-.5)-.5);return clamp((w+f*.5-d)/max(f,1e-5),0.,1.)*clamp(w*2./max(f,1e-5),0.,1.)*step(f,1.2)+step(1.2,f)*w*2.;}
float fadeTo(float period,vec2 p){return 1.-smoothstep(.25,.75,max(length(dFdx(p)),length(dFdy(p)))/period);}
`;

const HAZE = /* glsl */`
uniform sampler2D uSky;uniform vec4 uHaze;uniform vec3 uSun,uSunCol;uniform float uNight;
vec3 skyAt(vec3 d){return texture2D(uSky,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5)).rgb;}
vec3 haze(vec3 c,vec3 w){vec3 v=w-cameraPosition;float L=length(v);vec3 d=v/max(L,1e-4);
 float b=uHaze.y,h0=max(cameraPosition.y-uHaze.z,0.),k=b*d.y*L;float od=uHaze.x*exp(-b*h0)*L*(abs(k)<1e-3?1.:(1.-exp(-k))/k);
 float f=1.-exp(-od);vec3 s=skyAt(normalize(vec3(d.x,max(d.y,.035)+.02,d.z)));return mix(c,s,clamp(f*uHaze.w,0.,1.));}`;

export interface Surface { key: string; pars?: string; vpars?: string; vmain?: string; surf: string; vpost?: string; light?: string; noWeather?: boolean }

export const materials: THREE.Material[] = [];

// Sunlight also passes through thin things such as leaves and awnings, using the same shadow test as the front.
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(/(getSunShadow[\s\S]*?RE_Direct\([^;]*;)/, `$1
 reflectedLight.directDiffuse+=sTrans*directLight.color*sAlb*RECIPROCAL_PI*(.35+.65*saturate(-dot(geometryNormal,directLight.direction)))*(1.+1.6*pow(saturate(-dot(geometryViewDir,directLight.direction)),4.));`);

/** Turn a standard material into one driven by a surf() function in world space. */
export function surface(mat: THREE.MeshStandardMaterial, s: Surface) { mat.userData.surface = s; materials.push(mat); wire(mat, s); return mat; }

function wire(mat: THREE.MeshStandardMaterial, s: Surface) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, mat.userData.uniforms ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;uniform vec2 uWind;varying vec3 vW;varying vec3 vWN;\n${s.vpars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${s.vmain ?? ''}`)
      .replace('#include <project_vertex>', `vec4 wp0=vec4(transformed,1.);vec3 wn0=objectNormal;
#ifdef USE_INSTANCING
 wp0=instanceMatrix*wp0;wn0=mat3(instanceMatrix)*(wn0/vec3(dot(instanceMatrix[0],instanceMatrix[0]),dot(instanceMatrix[1],instanceMatrix[1]),dot(instanceMatrix[2],instanceMatrix[2])));
#endif
 wp0=modelMatrix*wp0;vWN=normalize(mat3(modelMatrix)*wn0);${s.vpost ?? ''}
 vW=wp0.xyz;vec4 mvPosition=viewMatrix*wp0;gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', `#if defined(USE_ENVMAP)||defined(DISTANCE)||defined(USE_SHADOWMAP)||defined(USE_TRANSMISSION)||NUM_SPOT_LIGHT_COORDS>0\nvec4 worldPosition=wp0;\n#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime,uWet,uSnow,uLeaf,uAutumn,uGrass;uniform sampler2D uLamp;uniform vec4 uLampBox;varying vec3 vW;varying vec3 vWN;
${HAZE}\n${NOISE}
vec3 sAlb,sN,sEmi;float sRough,sMetal,sAO,sPorous,sTrans,sPlow;
${s.pars ?? ''}
void surf(){${s.surf}}
vec3 lampAt(vec3 w,vec3 n){vec2 u=(w.xz-uLampBox.xy)*uLampBox.zw;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec3(0);vec2 e=vec2(3.)*uLampBox.zw;vec4 c=texture2D(uLamp,u);
 float a=dot(texture2D(uLamp,u+vec2(e.x,0)).rgb-texture2D(uLamp,u-vec2(e.x,0)).rgb,vec3(.4)),b=dot(texture2D(uLamp,u+vec2(0,e.y)).rgb-texture2D(uLamp,u-vec2(0,e.y)).rgb,vec3(.4));
 vec3 l=normalize(vec3(a,.35*dot(c.rgb,vec3(.4))+.02,b)*vec3(1.,1.,1.));float hh=w.y-c.a;return c.rgb*(.25+.75*clamp(dot(n,l)*.7+.35,0.,1.))*exp(-max(hh-2.5,0.)*.30)*.62;}`)
      .replace('#include <map_fragment>', `sAlb=diffuseColor.rgb;sN=normalize(vWN);sEmi=vec3(0);sRough=roughness;sMetal=metalness;sAO=1.;sPorous=1.;sTrans=0.;sPlow=0.;
#ifdef DOUBLE_SIDED
 sN*=gl_FrontFacing?1.:-1.;
#endif
 vec3 gN=sN;surf();
${s.noWeather ? '' : `float up=clamp(gN.y,0.,1.);
 float wetA=uWet*mix(.55,1.,up);float pud=uWet*smoothstep(.62,.72,vn(vW.xz*.22)+.18*vn(vW.xz*1.3))*smoothstep(.985,.999,gN.y)*sPorous;
 sAlb*=mix(1.,.55,wetA*sPorous);sRough=mix(sRough,mix(.28,.04,pud),wetA*.85);sN=normalize(mix(sN,gN,pud));
 float sn=(1.-sPlow)*uSnow*smoothstep(.45,.75,gN.y+(vn(vW.xz*1.7)-.5)*.25);sAlb=mix(sAlb,vec3(.86,.89,.94),sn);sRough=mix(sRough,.75,sn);sN=normalize(mix(sN,gN,sn*.85));sMetal*=1.-sn;`}
 diffuseColor.rgb=sAlb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sRough,.03,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sMetal;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=sEmi+uNight*sAlb*lampAt(vW,sN);')
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n reflectedLight.indirectDiffuse*=sAO*mix(vec3(1.13,1.02,.84),vec3(1.),uNight);reflectedLight.indirectSpecular*=mix(1.,sAO,.7);${s.light ?? ''}`)
      .replace('#include <fog_fragment>', '')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=haze(gl_FragColor.rgb,vW);')
      .replace('#include <colorspace_fragment>', '');
  };
  mat.customProgramCacheKey = () => s.key;
  mat.needsUpdate = true;
}
