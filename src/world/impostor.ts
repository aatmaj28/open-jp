// Distant trees as flat pictures that turn to face the viewer. The pictures are taken from our own full trees at load time,
// from four heights, with the direction each part faces, so they are lit, shadowed and coloured by season like the full ones.
import * as THREE from 'three';
import { GRIT, surface, U } from '../engine/shared';
import { covered, seasonKey, uPhase } from './season';
import { grow, KINDS, young } from './treegen';

const CELL = 160, COLS = 16, ELEV = [0, 28, 55, 84].map(d => d * Math.PI / 180);
export const NEAR = 130;      // where full trees hand over to pictures, for a tree 9 m tall

/** Quad corners for a tree: turned to the viewer and as large as the picture was framed. */
const TURN = /* glsl */`uniform vec2 uMeshR;uniform vec3 uEye;uniform highp sampler2D uMask;uniform float uPaper;uniform vec2 uPhase[32];uniform float uWide[64];flat varying vec2 vPh;attribute vec4 aT;attribute vec4 aD;varying vec2 vQ;varying vec3 vR3,vB3;varying vec4 vI;flat varying float vEver,vKin;
float r11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
bool gone(vec3 o,float h){if(uPaper>.5)return false;float D=distance(uEye,o+vec3(0,h*.5,0));if(D>min(uMeshR.x*max(3.,h),uMeshR.y))return false;return texelFetch(uMask,ivec2(floor(vec2(o.x,-o.z)/250.))+16,0).r>.5;}
vec3 turn(vec3 o,float h,float c,float kind,vec2 q,vec3 toEye){vec3 B=normalize(vec3(toEye.x,1e-4,toEye.z));float e=asin(clamp(toEye.y,0.,1.));float rnd=r11(o.x*3.1+o.z*7.7),r2=r11(o.x*5.3-o.z*2.9);
 float f=e/.489+(rnd-.5)*.35;float el=floor(clamp(f+.5,0.,3.));float be=el*.489;vec3 R=vec3(B.z,0,-B.x),up=normalize(vec3(-B.x*toEye.y,length(toEye.xz)+1e-4,-B.z*toEye.y));
 float yg=c<3.1?1.:rnd;float va=mod(kind,1.)>.25?(c<3.1?1.:0.):(rnd>.5?1.:0.);kind=floor(kind);vPh=uPhase[int(kind)];float cell=(kind*2.+va)*4.+el;float fl=r2>.5?1.:-1.;vec2 g=vec2(mod(cell,16.),floor(cell/16.));vec2 u=vec2(q.x*fl,q.y)*.5+.5;vQ=(g+mix(vec2(.006),vec2(.994),u))/16.;vR3=R*fl;vB3=B;
 float wd=uWide[int(kind*2.+va)],hw=c*wd,hh=.52*h*cos(be)+wd*c*sin(be);return o+vec3(0,h*.5,0)+R*q.x*hw+up*q.y*hh;}`;

export class Impostors {
  /** How far the leaves of each shape reach, as a share of its crown's radius, so no picture cuts its tree off. */
  private wide = { value: new Float32Array(64).fill(1.22) };
  /** Colors of the recorded species groups, for the colored map. */
  kin = { value: Array.from({ length: 9 }, () => new THREE.Vector3(.7, .7, .7)) };
  private A = this.target(); private N = this.target(); private key = ''; readonly mat: THREE.MeshStandardMaterial; readonly depth: THREE.ShaderMaterial; readonly shadow: THREE.MeshDepthMaterial; group = new THREE.Group();
  private bake: { scene: THREE.Scene; cam: THREE.OrthographicCamera; items: { k: number; v: number; o: THREE.Object3D; h: number; c: number; mats: THREE.MeshStandardMaterial[]; leaf: THREE.Mesh; twigs: number }[] } | null = null;
  private target() { const t = new THREE.WebGLRenderTarget(CELL * COLS, CELL * COLS, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); return t; }
  constructor(private r: THREE.WebGLRenderer, private mats: (k: number, bake: boolean) => { wood: THREE.MeshStandardMaterial; leaf: THREE.MeshStandardMaterial }) {
    this.mat = surface(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaToCoverage: true }), { key: 'far tree', cheap: true, noWeather: true, ink: 'ink(vec4(uKin[int(vKin+.5)],1.),1.);sTrans=0.;', vpars: TURN,
      vpost: `vec3 to3=normalize(isOrthographic?vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]):cameraPosition-aT.xyz-vec3(0,aT.w*.5,0));wp0=vec4(turn(aT.xyz,aT.w,aD.x*.1,aD.y*.5,position.xy,to3),1.);vI=vec4(r11(aT.x*1.7+aT.z),r11(aT.x*2.3-aT.z*1.1),r11(aT.z*3.7+aT.x),aD.x*.1);vEver=mod(aD.z,2.);vKin=floor(aD.z*.5);vWN=vec3(0,1,0);if(aT.w<=0.||gone(aT.xyz,aT.w)||(uPaper>.5&&vKin<.5))wp0.xyz=vec3(0,-1e5,0);`,
      pars: GRIT+'uniform vec3 uKin[9];uniform sampler2D uAt,uAn;varying vec2 vQ;varying vec3 vR3,vB3;varying vec4 vI;flat varying float vEver,vKin;flat varying vec2 vPh;uniform float uAir;float sA,gSn,gSh;',
      surf: `float lf0=vPh.x;vec4 a=texture2D(uAt,vQ,-.5),m=texture2D(uAn,vQ,-.5);vec2 ts=vQ*${CELL * COLS}.;vec2 dx=dFdx(ts),dy=dFdy(ts);float lod=.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1e-6)),fw=max(fwidth(a.a),.02);sA=mix(smoothstep(.42-fw*.7,.42+fw*.7,a.a),clamp(a.a*1.25,0.,1.),smoothstep(.6,2.2,lod));float bare=(1.-lf0)*(1.-vEver);float k0=a.a*(.9+.17*vI.x);sA=uMs<.5?step(mix(.34,.07,bare)+mix(.3,.46,bare)*grit(ts,lod,vI.y),mix(sA,k0,bare)):mix(sA,min(floor(k0*uMs+.5)/uMs,1.-.25*step(3.,uMs)),bare);if(sA<mix(.12,.07,bare))discard;
 vec3 q=m.xyz*2.-1.;sN=normalize(vR3*q.x+vec3(0,1,0)*q.y+vB3*q.z+1e-4);sN=normalize(mix(sN,vB3*.7+vec3(0,.3,0)+sN*.3,.8*bare));      // bare crowns are lit as a whole, so single twigs do not sparkle
 vec3 c=pow(a.rgb,vec3(2.2));float lf=vPh.x;c*=.82+.36*vI.x;c*=mix(vec3(1.),vec3(.80,.98,.86)+vec3(.42,.02,.10)*vI.y,.55*lf);c*=mix(vec3(1.),mix(vec3(1.18,.80,.62),vec3(1.05,1.25,1.1),vI.z),vPh.y*lf);c=mix(mix(vec3(dot(c,vec3(.35,.45,.2)))*vec3(1.06,1.,.93),c,.35)*.88,c,lf);c*=1.-.32*bare;sAlb=c;sRough=.9;sTrans=.26*lf;sAO=.92;
 /* The side of a crown away from the sun lies in its own shade. From the air the shadow of others is looked up where the leaves are, on the front of a round crown. On the flat picture it would cut every tree along straight lines. The light is then fitted to that of the full trees, by measuring both in the same view in January, June and October and in low sun. */
 {vec2 e=fract(vQ*${COLS}.)*2.-1.;vec3 o=normalize(vR3*e.x+vec3(0,1,0)*e.y+vB3*sqrt(max(0.,1.-min(1.,dot(e,e)))));sW=vW+uAir*(vB3*sqrt(max(0.,1.-min(1.,dot(e,e))))*vI.w+(q.x*vR3+q.y*vec3(0,1,0)+q.z*vB3)*vI.w*.22);gSh=mix(1.,mix(.42,1.08,smoothstep(-.45,.7,dot(o,uKey))),max(lf,vEver)*.9);float lv=uAir*max(lf,vEver),lw=lv*(1.-smoothstep(.12,.42,uKey.y));sTrans*=1.+1.2*lw;sAO*=mix(.86,1.,gSh)*(1.+.3*lv+.3*lw);}
 gSn=0.;if(uSnow>.001){gSn=uSnow*smoothstep(vEver>.5?-.1:.15,vEver>.5?.55:.75,sN.y)*(vEver>.5?.82:mix(.5,.36,bare));sAlb=mix(sAlb,vec3(.86,.89,.94),gSn);}`, light: 'reflectedLight.indirectDiffuse*=mix(vec3(1.08,1.05,.80),vec3(1.06,1.,.90),gSn);reflectedLight.directDiffuse*=gSh;' });
    this.mat.userData.uniforms = { uAt: { value: this.A.texture }, uAn: { value: this.N.texture }, uPhase, uWide: this.wide, uKin: this.kin };
    const prev = this.mat.onBeforeCompile; this.mat.onBeforeCompile = (sh, r2) => { prev.call(this.mat, sh, r2); let f = sh.fragmentShader; for (const [a, b] of [['#include <alphatest_fragment>', 'diffuseColor.a=sA;'], ['varying vec3 vW;', 'varying vec3 vW;vec3 sW;'], ['vec4( vW + normalize( vWN )', 'vec4( sW + normalize( vWN )'], ['vec4(vW+vWN*uFarR.z', 'vec4(sW+vWN*uFarR.z']]) { if (!f.includes(a)) console.warn('tree shader: not found', a); f = f.replace(a, b); } sh.fragmentShader = f; };
    const vs = (hide: boolean) => `${TURN}void main(){vec3 p=turn(aT.xyz,aT.w,aD.x*.1,aD.y*.5,position.xy,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));if(aT.w<=0.||(uPaper>.5&&aD.z<1.5))p=vec3(0,-1e5,0);${hide ? 'if(gone(aT.xyz,aT.w)||distance(uEye,aT.xyz)>420.)p=vec3(0,-1e5,0);' : ''}vI=vec4(0);vEver=vKin=0.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fs = 'uniform sampler2D uAt;varying vec2 vQ;void main(){if(texture2D(uAt,vQ).a<.4)discard;gl_FragColor=vec4(1.);}';
    this.depth = new THREE.ShaderMaterial({ uniforms: { ...U, uPhase, uWide: this.wide, uAt: { value: this.A.texture } }, vertexShader: vs(false), fragmentShader: fs, side: THREE.DoubleSide });
    this.shadow = new THREE.ShaderMaterial({ uniforms: { ...U, uPhase, uWide: this.wide, uAt: { value: this.A.texture } }, vertexShader: vs(true), fragmentShader: fs, side: THREE.DoubleSide }) as any;
  }
  private casts: THREE.Mesh[] = []; private on = true;
  /** Trees can be cleared away so a colored map of the buildings can be read. */
  show(on: boolean) { this.on = this.group.visible = on; for (const c of this.casts) c.visible = on; }
  /** One square kilometre of trees. */
  add(p: { n: number; at: Float32Array; d: Uint8Array }, sphere: THREE.Sphere, shade: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aT', new THREE.InstancedBufferAttribute(p.at, 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(p.d, 4)); g.instanceCount = p.n; g.boundingSphere = sphere;
    const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.shadow; m.renderOrder = 8; this.group.add(m); const s = new THREE.Mesh(g, this.depth); s.visible = this.on; this.casts.push(s); shade.add(s); return m;
  }
  /** Kind number for the shader: half steps mark kinds that have a separate young shape. */
  static kind(k: number) { return k * 2 + (young(k) ? 1 : 0); }
  private setup() {
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), items: NonNullable<Impostors['bake']>['items'] = []; scene.add(new THREE.HemisphereLight(0xffffff, 0xffffff, 1));
    KINDS.forEach((K, k) => { const m = this.mats(k, true); for (let v = 0; v < 2; v++) { const small = v === 1 && young(k), g = grow(K, 1000 + k * 37 + (small ? 2 : v) * 11, 1, small), iw = new THREE.InstancedBufferAttribute(new Float32Array([.5, .5, .37 + v * .4, .4]), 4); g.wood.setAttribute('aI', iw); g.leaf.setAttribute('aI', iw); this.wide.value[k * 2 + v] = Math.max(1.05, g.wide * 1.03); const o = new THREE.Group(), h = 1, c = g.C / g.H; let leaf!: THREE.Mesh;
        for (const [geo, mt] of [[g.wood, m.wood], [g.leaf, m.leaf]] as const) { const I = new THREE.InstancedMesh(geo, mt, 1); I.setMatrixAt(0, new THREE.Matrix4().makeScale(c, h, c)); I.frustumCulled = false; o.add(I); leaf = I; } o.visible = false; scene.add(o); items.push({ k, v, o, h, c, mats: [m.wood, m.leaf], leaf, twigs: g.twigs }); } });
    return this.bake = { scene, cam, items };
  }
  /** Retake the pictures when the season has moved on. */
  season() {
    const key = seasonKey(); if (key === this.key) return false; this.key = key; const { scene, cam, items } = this.bake ?? this.setup(), r = this.r, prev = r.getRenderTarget(), col = new THREE.Color(), al = r.getClearAlpha(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.getClearColor(col); r.autoClear = false; r.shadowMap.autoUpdate = false; const wind = U.uWind.value.clone(), paper = U.uPaper.value; U.uWind.value.set(0, 0); U.uPaper.value = 0;
    for (const [pass, rt] of [[1, this.A], [2, this.N]] as const) {
      for (const it of items) for (const m of it.mats) if (m.defines!.BAKE !== pass) { m.defines!.BAKE = pass; m.needsUpdate = true; } rt.scissorTest = true; r.setRenderTarget(rt); r.setClearColor(pass === 1 ? 0x4a5a34 : 0x80ff80, 0); rt.scissor.set(0, 0, CELL * COLS, CELL * COLS); rt.viewport.set(0, 0, CELL * COLS, CELL * COLS); r.setRenderTarget(rt); r.clear(); rt.texture.generateMipmaps = false; const end = items[items.length - 1];
      for (const it of items) { it.o.visible = true; const K = KINDS[it.k], lf = covered(it.k); it.leaf.geometry.setDrawRange(!K.ever && lf > .97 ? it.twigs - Math.floor(it.twigs / 24) * 6 : 0, !K.ever && lf < .01 ? it.twigs : Infinity);
        ELEV.forEach((e, i) => { const cell = (it.k * 2 + it.v) * 4 + i, x = cell % COLS, y = Math.floor(cell / COLS), hw = it.c * this.wide.value[it.k * 2 + it.v], hh = .52 * it.h * Math.cos(e) + hw * Math.sin(e); cam.left = -hw; cam.right = hw; cam.bottom = -hh; cam.top = hh; cam.near = .1; cam.far = 10; cam.position.set(0, .5 + 5 * Math.sin(e), 5 * Math.cos(e)); cam.up.set(0, 1, 0); cam.lookAt(0, .5, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
          rt.viewport.set(x * CELL, y * CELL, CELL, CELL); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); if (it === end && i === 3) rt.texture.generateMipmaps = true; r.render(scene, cam); }); it.o.visible = false; }
      rt.scissorTest = false; rt.viewport.set(0, 0, CELL * COLS, CELL * COLS); }
    U.uWind.value.copy(wind); U.uPaper.value = paper; r.setRenderTarget(prev); r.setClearColor(col, al); r.autoClear = ac; r.shadowMap.autoUpdate = sh; return true;
  }
}
