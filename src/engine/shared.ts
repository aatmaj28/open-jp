// Uniforms and shader code every material shares: haze, night light, wetness, snow and noise.
import * as THREE from 'three';

const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
/** Smooth random values, made once. Reading them from a texture costs far less than working them out for every pixel. */
function noiseTex(n: number, octaves: number) {
  let s = 12345; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) / 16777216, a = new Float32Array(n * n), base = octaves > 1 ? n / 8 : n;
  for (let o = 0, amp = .5; o < octaves; o++, amp *= .5) { const m = base << o, g = Float32Array.from({ length: m * m }, rnd), k = m / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x * k, v = y * k, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, e = f * f * (3 - 2 * f), w = h * h * (3 - 2 * h), i1 = (i + 1) % m, j1 = (j + 1) % m; a[y * n + x] += (octaves > 1 ? amp : 1) * ((g[j * m + i] * (1 - e) + g[j * m + i1] * e) * (1 - w) + (g[j1 * m + i] * (1 - e) + g[j1 * m + i1] * e) * w); } }
  const q = Uint16Array.from(a, v => THREE.DataUtils.toHalfFloat(v)), t = new THREE.DataTexture(q, n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Without edge smoothing a leaf pixel is either drawn or not. This picks which, fixed to the leaf so it does not crawl. */
export const GRIT = 'uniform float uMs;float grit(vec2 t,float lod,float s){t=floor(t/exp2(max(0.,floor(lod+.5))));return fract(sin(dot(t,vec2(12.9898,78.233))+s*37.)*43758.5453);}';
/** The close shadow map: its first and nearer half, and how far it reaches in metres. */
export const SHADE: { first: THREE.Camera | null; far: number } = { first: null, far: 330 };
export const U = {
  uNoise: { value: noiseTex(256, 1) as THREE.Texture }, uFbm: { value: noiseTex(512, 4) as THREE.Texture },
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uKey: { value: new THREE.Vector3(0, 1, 0) },      // uKey: where the light that casts shadows comes from, the sun by day and the moon by night
  uSky: { value: black as THREE.Texture }, uHaze: { value: new THREE.Vector4(0.00022, 0.012, 0, 1) }, // density, falloff per metre, base height, strength
  uNight: { value: 0 }, uClock: { value: 10 }, uWet: { value: 0 }, uSnow: { value: 0 }, uRain: { value: 0 }, uIce: { value: 0 }, uBlow: { value: 1 }, uLeaf: { value: 1 }, uAutumn: { value: 0 }, uBloomS: { value: 0 }, uGrass: { value: 1 }, uFall: { value: 0 },
  uLamp: { value: black as THREE.Texture }, uLampBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLampF: { value: black as THREE.Texture }, uLampFBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uWind: { value: new THREE.Vector2(0.6, 0.25) },
  // Which tiles stand in full detail, how far full trees reach, and where the viewer is.
  uMask: { value: black as THREE.Texture }, uMeshR: { value: new THREE.Vector2(0, 0) }, uEye: { value: new THREE.Vector3() }, uMs: { value: 4 }, /* 1 while the camera is carried through the air: trees drawn as pictures then take their shadows as round crowns. */ uAir: { value: 0 }, uPix: { value: .001 },      // uMs: samples per pixel
  // Colored maps: one texel of ink for every building, and how far the world has turned to paper, from 0 to 1.
  uInk: { value: black as THREE.Texture }, uPaper: { value: 0 },
  // Where the walker stands who must not disappear behind leaves, and how much that matters, from 0 to 1.
  uPeek: { value: new THREE.Vector4(0, 0, 0, 0) },
  // The shade of the clouds on the ground: the picture, how far it has drifted, one over its size, and how strongly it counts.
  uFine: { value: 1 },      // 0 on Low: small surface detail is left out
  uShadeC: { value: new THREE.Vector3(1.30, 1.12, .93) },      // the color of the light in the shade by day
  uCloudS: { value: black as THREE.Texture }, uCloudD: { value: new THREE.Vector2() },      // the painted clouds themselves, for windows to reflect
  uCloudT: { value: black as THREE.Texture }, uCloudM: { value: new THREE.Vector4(0, 0, 1 / 9000, 0) },
  // The light the visitor carries: the lamps of a car or a bicycle. Where it is and how strong, then which way it points and how wide it opens.
  uBeamP: { value: new THREE.Vector4(0, 0, 0, 0) }, uBeamD: { value: new THREE.Vector4(1, 0, 0, .8) },
  // One wide shadow map for everything beyond the close, sharp one: start, end, offset along the surface, on.
  uFarS: { value: null as THREE.Texture | null }, uFarM: { value: new THREE.Matrix4() }, uFarR: { value: new THREE.Vector4(250, 320, 1.1, 0) },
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

/** The same functions for surfaces, with the random values read from the two textures above. */
export const FAST = 'uniform sampler2D uNoise,uFbm;' + NOISE.replace(/float vn\(vec2 p\)\{[^\n]*/, 'float vn(vec2 p){vec2 i=floor(p),f=p-i;return textureLod(uNoise,(i+f*f*(3.-2.*f)+.5)/256.,0.).r;}').replace(/float fbm\(vec2 p\)\{[^\n]*/, 'float fbm(vec2 p){return textureLod(uFbm,p/64.,0.).r;}');
/** The same without the parts that only work on pixels. */
export const FASTV = FAST.replace(/float grid\([^\n]*\n?/, '').replace(/float fadeTo\([^\n]*\n?/, '');
const HAZE = /* glsl */`
uniform sampler2D uSky;uniform vec4 uHaze;uniform vec3 uSun,uSunCol,uKey;uniform float uNight;
vec3 skyAt(vec3 d){return texture2D(uSky,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5)).rgb;}
vec3 haze(vec3 c,vec3 w){vec3 v=w-cameraPosition;float L=length(v);vec3 d=v/max(L,1e-4);
 float b=uHaze.y,h0=max(cameraPosition.y-uHaze.z,0.),k=b*d.y*L;float od=uHaze.x*exp(-b*h0)*L*(abs(k)<1e-3?1.:(1.-exp(-k))/k);
 od*=mix(smoothstep(60.,1500.,L),1.,uHaze.w<.99?1.:smoothstep(.00012,.0009,uHaze.x));float f=1.-exp(-od);vec3 s=skyAt(normalize(vec3(d.x,max(d.y,.035)+.02,d.z)));return mix(c,s,clamp(f*uHaze.w,0.,1.));}`;

export interface Surface { key: string; pars?: string; vpars?: string; vmain?: string; surf: string; vpost?: string; light?: string; noWeather?: boolean; cheap?: boolean; /** Snow also clings to sloping sides, as on branches. */ cling?: boolean; /** On a colored map: what a building or tree of this kind is painted with, given as ink(number). Everything else turns to paper. */ ink?: string }

export const materials: THREE.Material[] = [];

// Paper keeps the lie of the land and lets go of most color. ink() paints on it.
const PAPER = `void paper(){float y=dot(sAlb,vec3(.3,.6,.1));vec3 c=mix(vec3(1.,.985,.95),sAlb/max(y,.01),.14)*min(.88,.52+.70*sqrt(y));sAlb=mix(sAlb,c,uPaper);sEmi*=1.-uPaper;sMetal*=1.-uPaper;sRough=mix(sRough,.95,uPaper);sN=normalize(mix(sN,gN0,uPaper*.8));sAO=mix(sAO,1.,uPaper*.5);}
void ink(vec4 c,float k){if(c.a<.5){paper();return;}float y=dot(sAlb,vec3(.3,.6,.1));sAlb=mix(sAlb,pow(c.rgb,vec3(2.45))*.60*k*clamp(.88+y*.6,.88,1.1),uPaper);sEmi*=1.-uPaper;sMetal*=1.-uPaper;sRough=mix(sRough,.9,uPaper);sN=normalize(mix(sN,gN0,uPaper*.6));sAO=mix(sAO,1.,uPaper*.5);}
vec4 inkOf(float id){int i=int(id+.5)-1;return i<0?vec4(0):texelFetch(uInk,ivec2(i&127,i>>7),0);}`;

// Sunlight also passes through thin things such as leaves and awnings, using the same shadow test as the front.
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('( directLight.visible && receiveShadow ) ? getSunShadow', '( directLight.visible && receiveShadow && ( sTrans > 0. || dot( geometryNormal, directLight.direction ) > 0. ) ) ? getSunShadow').replace(/(getSunShadow[\s\S]*?RE_Direct\([^;]*;)/, `$1
 reflectedLight.directDiffuse+=sTrans*directLight.color*sAlb*RECIPROCAL_PI*(.35+.65*saturate(-dot(geometryNormal,directLight.direction)))*(1.+1.6*pow(saturate(-dot(geometryViewDir,directLight.direction)),4.));`).replace(/(getSunShadow[^;]*;)/, '$1\n directLight.color*=farSun(vViewPosition.z)*cloudSun();');

// three.js sends each vertex's place and direction along a second time for shadows. Ours are the same, so they are used instead: with millions of vertices that saves about 2 ms a frame.
const lean = (t: string) => t.replace('varying vec4 vSunShadowWorldPosition;', '').replace('varying vec3 vSunShadowWorldNormal;', '').replace('vSunShadowWorldPosition.xyz', 'vW').replace('vSunShadowWorldNormal', 'normalize( vWN )').replace('vSunShadowWorldPosition.w', 'vViewPosition.z');
// Four values of one byte each, sent along as a single number.
const BYTES = 'uint pack4(vec4 v){uvec4 u=uvec4(clamp(v,0.,1.)*255.+.5);return u.x|(u.y<<8)|(u.z<<16)|(u.w<<24);}vec4 unpack4(uint p){return vec4(uvec4(p,p>>8,p>>16,p>>24)&255u)/255.;}';
const HERE = '#define vViewPosition (-(viewMatrix*vec4(vW,1.)).xyz)';
// Softer shadow edges take several reads of the shadow map. Leaves and blades are too small to show the difference, so they take one.
const TAPS = (n: number) => { const a = THREE.ShaderChunk.shadowmap_pars_fragment, b = a.replace(/shadow = \(\s*texture\([\s\S]*?\) \* 0\.2;/, n === 1 ? 'shadow = texture( shadowMap, shadowCoord.xyz );' : `shadow = ( ${Array.from({ length: n }, (_, i) => `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${i}, ${n}, phi ) * radius, shadowCoord.z ) )`).join(' + ')} ) / ${n}.;`); if (a === b) console.warn('shadow code not found'); return lean(b); }, HARD = TAPS(1); let taps = 4, soft = TAPS(4);
/** How many times each lit pixel reads the shadow map. Fewer is faster and a little crisper. */
export function shadowTaps(n: number) { if (n === taps) return; taps = n; soft = TAPS(n); for (const m of materials) m.needsUpdate = true; }

// Leaves, bark and grass are matt: no shine is worked out for them, which also keeps sunlit leaves from bleaching.
const MATT = LIGHTS.replace(/(getSunShadow[\s\S]*?)RE_Direct\([^;]*;/, '$1reflectedLight.directDiffuse+=saturate(dot(geometryNormal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseColor);');

// Distant things never reach the close shadow map, so they read only the wide one, at any distance.
const WIDE = MATT.replace(/\(\s*directLight\.visible[^?]*\? getSunShadow\([^:]*: 1\.0/, '1.0'); if (WIDE === MATT) console.warn('sun shadow call not found');

/** Turn a standard material into one driven by a surf() function in world space. */
export function surface(mat: THREE.MeshStandardMaterial, s: Surface) { mat.userData.surface = s; materials.push(mat); wire(mat, s); return mat; }

function wire(mat: THREE.MeshStandardMaterial, s: Surface) {
  const far = /^(far|outer)/.test(s.key);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, mat.userData.uniforms ?? {});
    sh.vertexShader = sh.vertexShader.replace('varying vec3 vViewPosition;', '').replace('vViewPosition = - mvPosition.xyz;', '')
      .replace('#include <common>', `#include <common>\nuniform float uTime;uniform vec2 uWind;varying vec3 vW;varying vec3 vWN;\n${BYTES}\n${s.vpars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${s.vmain ?? ''}`)
      .replace('#include <project_vertex>', `vec4 wp0=vec4(transformed,1.);vec3 wn0=objectNormal;
#ifdef USE_INSTANCING
 wp0=instanceMatrix*wp0;wn0=mat3(instanceMatrix)*(wn0/vec3(dot(instanceMatrix[0],instanceMatrix[0]),dot(instanceMatrix[1],instanceMatrix[1]),dot(instanceMatrix[2],instanceMatrix[2])));
#endif
 wp0=modelMatrix*wp0;vWN=normalize(mat3(modelMatrix)*wn0);${s.vpost ?? ''}
 vW=wp0.xyz;vec4 mvPosition=viewMatrix*wp0;gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <shadowmap_pars_vertex>', '').replace('#include <shadowmap_vertex>', '').replace('#include <normal_pars_vertex>', '').replace('#include <normal_vertex>', '')
      .replace('#include <worldpos_vertex>', `#if defined(USE_ENVMAP)||defined(DISTANCE)||defined(USE_SHADOWMAP)||defined(USE_TRANSMISSION)||NUM_SPOT_LIGHT_COORDS>0\nvec4 worldPosition=wp0;\n#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vViewPosition;', '')
      .replace('#include <common>', `#include <common>\nuniform vec3 uShadeC;uniform float uFine,uTime,uClock,uWet,uSnow,uRain,uLeaf,uAutumn,uGrass,uFall,uPaper;uniform highp sampler2D uInk;uniform sampler2D uLamp,uLampF;uniform vec4 uLampBox,uLampFBox,uFarR,uCloudM,uBeamP,uBeamD;uniform sampler2D uCloudT;uniform highp sampler2DShadow uFarS;uniform mat4 uFarM;varying vec3 vW;varying vec3 vWN;
${HERE}
${BYTES}
${HAZE}\n${FAST}
vec3 sAlb,sN,sEmi,gN0;float sRough,sMetal,sAO,sPorous,sTrans,sPlow,sHold;
${s.pars ?? ''}
${PAPER}
// Rings where raindrops land.
vec2 rings(vec2 p){vec2 g=vec2(0);for(int i=0;i<2;i++){vec2 q=p*(i==0?3.1:4.7)+float(i)*17.3,c=floor(q),o=(h22(c)-.5)*.5,e=q-c-.5-o;float t=fract(uTime*1.3+h21(c+3.)),r=length(e),k=r-t*.42;g+=e/max(r,.02)*sin(k*70.)*smoothstep(.07,0.,abs(k))*(1.-t);}return g;}
float cloudSun(){if(uCloudM.w<.01)return 1.;vec2 u=(vW.xz+uCloudM.xy)*uCloudM.z+.5;return 1.-uCloudM.w*(1.-textureLod(uCloudT,u,0.).r);}
float farSun(float d){if(uFarR.w<.5)return 1.;float k=${far ? '1.' : 'smoothstep(uFarR.x,uFarR.y,d)'};if(k<=0.)return 1.;vec3 q=(uFarM*vec4(vW+vWN*uFarR.z,1.)).xyz;if(min(q.x,q.y)<0.||max(q.x,q.y)>1.||q.z>1.)return 1.;return mix(1.,texture(uFarS,q),k);}
vec3 lampFar(vec3 w,vec3 n){vec2 u=(w.xz-uLampFBox.xy)*uLampFBox.zw;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec3(0);vec4 c=texture2D(uLampF,u);return c.rgb*(.55+.45*clamp(n.y,0.,1.))*exp(-max(w.y-c.a-2.5,0.)*.30)*.62;}
vec3 lampAt(vec3 w,vec3 n){vec2 u=(w.xz-uLampBox.xy)*uLampBox.zw;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return lampFar(w,n);vec2 e=vec2(3.)*uLampBox.zw;vec4 c=texture2D(uLamp,u);
 float a=dot(texture2D(uLamp,u+vec2(e.x,0)).rgb-texture2D(uLamp,u-vec2(e.x,0)).rgb,vec3(.4)),b=dot(texture2D(uLamp,u+vec2(0,e.y)).rgb-texture2D(uLamp,u-vec2(0,e.y)).rgb,vec3(.4));
 vec3 l=normalize(vec3(a,.35*dot(c.rgb,vec3(.4))+.02,b)*vec3(1.,1.,1.));float hh=w.y-c.a;return c.rgb*(.25+.75*clamp(dot(n,l)*.7+.35,0.,1.))*exp(-max(hh-2.5,0.)*.30)*.62;}
vec3 beam(vec3 w,vec3 n){vec3 v=w-uBeamP.xyz;float d=length(v);v/=max(d,.01);float c=dot(v,uBeamD.xyz),k=smoothstep(uBeamD.w,mix(uBeamD.w,1.,.72),c);if(k<=0.)return vec3(0);k*=mix(.30,1.,smoothstep(.075,-.02,v.y-uBeamD.y));return vec3(1.,.93,.80)*uBeamP.w*k*(.34+.66*max(0.,dot(n,-v)))*smoothstep(.2,1.6,d)/(1.+.0045*d*d)*(1.-smoothstep(55.,90.,d));}
void surf(){${s.surf}}`)
      .replace('#include <normal_pars_fragment>', '#define vNormal vec3(0.,1.,0.)')
      .replace('#include <shadowmap_pars_fragment>', s.cheap ? HARD : soft)
      .replace('#include <map_fragment>', `sAlb=diffuseColor.rgb;sN=normalize(vWN);sEmi=vec3(0);sRough=roughness;sMetal=metalness;sAO=1.;sPorous=1.;sTrans=0.;sPlow=0.;sHold=${s.noWeather ? '0.' : '1.'};
#ifdef DOUBLE_SIDED
 sN*=gl_FrontFacing?1.:-1.;
#endif
 vec3 gN=sN;gN0=sN;surf();
${s.noWeather ? '' : `float up=clamp(gN.y,0.,1.);
 if(uWet>.001){float wetA=uWet*mix(.55,1.,up)*step(sPlow,1.5);float pd0=.80+.2*(1.-sHold),pud=uWet*smoothstep(pd0,pd0+.08,vn(vW.xz*.37)+.18*vn(vW.xz*1.3))*smoothstep(.985,.999,gN.y)*sPorous;float hd=max(sHold,pud);
 sAlb*=mix(1.,.55,wetA*sPorous);sRough=mix(sRough,mix(.44,.04,pud),wetA*.85*mix(.22,1.,hd));sN=normalize(mix(sN,gN,pud));if(uRain>.01&&up>.97&&wetA>0.){float L=distance(vW,cameraPosition);if(L<15.)sN=normalize(sN+vec3(rings(vW.xz),0.).xzy*uRain*(.07+.22*pud)*hd*smoothstep(15.,4.,L));}sHold=hd*step(sPlow,1.5)*smoothstep(.90,.96,gN.y);}
 if(uSnow>.001){float sn=max(0.,1.-sPlow)*uSnow*smoothstep(${s.cling ? '-.05,.45' : '.45,.75'},gN.y+(vn(vW.xz*1.7)-.5)*.25);sHold*=1.-.94*sn;sAlb=mix(sAlb,vec3(.86,.89,.94),sn);sRough=mix(sRough,.75,sn);sN=normalize(mix(sN,gN,sn*.85));sMetal*=1.-sn;}`}
 if(uPaper>.001){${s.ink ?? 'paper();'}}
 diffuseColor.rgb=sAlb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sRough,.03,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sMetal;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=sEmi;if(uNight>.001)totalEmissiveRadiance+=uNight*sAlb*lampAt(vW,sN);' + (s.key === 'leaf' ? '' : 'if(uBeamP.w>.0005)totalEmissiveRadiance+=sAlb*beam(vW,normalize(mix(sN,vec3(0.,1.,0.),sTrans*.5)));'))
      .replace('#include <lights_fragment_maps>', s.cheap ? THREE.ShaderChunk.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'vec3 iblRadiance = irradiance * .08;') : THREE.ShaderChunk.lights_fragment_maps)
      .replace('#include <lights_fragment_begin>', far ? WIDE : s.cheap ? MATT : LIGHTS)
      .replace('#include <lights_fragment_end>', `${s.cheap ? THREE.ShaderChunk.lights_fragment_end.replace(/#if defined\( RE_IndirectSpecular \)[\s\S]*?#endif/, '') : '#include <lights_fragment_end>'}\n reflectedLight.indirectDiffuse*=sAO*mix(uShadeC,vec3(1.),uNight);reflectedLight.indirectSpecular*=mix(1.,sAO,.7);${s.light ?? ''}`)
      .replace('#include <fog_fragment>', '')
      .replace('#include <tonemapping_fragment>', `
#if defined(BAKE) && BAKE == 1
 gl_FragColor=vec4(pow(max(sAlb*mix(.55,1.,sAO),0.),vec3(1./2.2)),diffuseColor.a);
#elif defined(BAKE)
 gl_FragColor=vec4(sN*.5+.5,diffuseColor.a);
#else
 if(uPaper<.5)gl_FragColor.rgb=haze(gl_FragColor.rgb,vW);
#ifdef OPAQUE
 gl_FragColor.a=sHold; // how much rain lies on it, for the reflections in post.ts
#endif
#endif`)
      .replace('#include <colorspace_fragment>', '');
  };
  mat.customProgramCacheKey = () => (s.cheap ? s.key : s.key + taps) + (mat.defines?.BAKE ?? '');
  mat.needsUpdate = true;
}
