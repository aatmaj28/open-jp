// Pools of light on the ground from lamps and shop windows, drawn into small maps that every surface reads at night.
import * as THREE from 'three';
import { U } from './shared';
import type { Lamp } from '../world/street';

const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation,
  uniforms: { box: { value: new THREE.Vector4() } },
  vertexShader: 'attribute vec4 aL;attribute vec4 aC;uniform vec4 box;varying vec2 q;varying vec4 vL;varying vec3 vC;void main(){q=position.xy*aL.z;vL=aL;vC=aC.rgb;gl_Position=vec4(((aL.xy+q-box.xy)*box.zw)*2.-1.,0.,1.);vL.w=aC.w;}',
  fragmentShader: 'varying vec2 q;varying vec4 vL;varying vec3 vC;void main(){float d=length(q),r=vL.z;if(d>r)discard;float h=max(1.2,abs(vL.w)>0.?fract(vL.w)*20.:8.);float k=d/(h*(h>5.?.52:1.35));float t=1.-pow(d/r,4.);gl_FragColor=vec4(vC*(h>5.?1.5:1.)*pow(1.+k*k,-1.75)*t*t,floor(vL.w));}' });

/** box: west, south, east, north in local metres. */
export class LampMap {
  rt: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.Camera(); private mesh: THREE.Mesh | null = null;
  constructor(private r: THREE.WebGLRenderer, w: number, h: number) { this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
  draw(lamps: Lamp[], box: [number, number, number, number]) {
    const [x0, y0, x1, y1] = box, L = lamps.filter(l => l.i > 0 && l.x > x0 - l.r && l.x < x1 + l.r && l.y > y0 - l.r && l.y < y1 + l.r), a = new Float32Array(L.length * 4), c = new Float32Array(L.length * 4);
    // Ground height sits in the whole part of the last number, lamp height above it in the fraction.
    L.forEach((l, i) => { a.set([l.x, -l.y, l.r, 0], i * 4); c.set([l.c[0] * l.i, l.c[1] * l.i, l.c[2] * l.i, Math.max(1, Math.round(l.g)) + Math.min(.98, Math.max(.06, (l.z - l.g) / 20))], i * 4); });
    this.mesh?.geometry.dispose(); if (this.mesh) this.scene.remove(this.mesh); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aL', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = L.length;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); mat.uniforms.box.value.set(x0, -y1, 1 / (x1 - x0), 1 / (y1 - y0));
    const prev = this.r.getRenderTarget(), col = new THREE.Color(), al = this.r.getClearAlpha(); this.r.getClearColor(col); this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.scene, this.cam); this.r.setRenderTarget(prev); this.r.setClearColor(col, al);
  }
  static box(b: [number, number, number, number]) { return new THREE.Vector4(b[0], -b[3], 1 / (b[2] - b[0]), 1 / (b[3] - b[1])); }
}
export const useNear = (m: LampMap, b: [number, number, number, number]) => { U.uLamp.value = m.rt.texture; U.uLampBox.value.copy(LampMap.box(b)); };
export const useFar = (m: LampMap, b: [number, number, number, number]) => { U.uLampF.value = m.rt.texture; U.uLampFBox.value.copy(LampMap.box(b)); };

/** Every street lamp as a point of light, seen from far off where the lamp itself is smaller than a pixel. */
export class LampGlow {
  points: THREE.Points; private m = new THREE.ShaderMaterial({ uniforms: { uNight: U.uNight, uHaze: U.uHaze, uPx: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // Drawn a few metres nearer than it is, because lamps under street trees still glint between the leaves.
    vertexShader: 'attribute vec3 aC;uniform float uPx,uNight;uniform vec4 uHaze;varying vec3 vC;void main(){vec3 v=cameraPosition-position;float d=length(v);vec3 p=position+v/d*min(7.,d*.06);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);float s=uPx*.55/d;gl_PointSize=clamp(s,2.2,7.);vC=aC*uNight*smoothstep(70.,190.,d)*clamp(s*s*1.6,.34,1.)*exp(-uHaze.x*d*.6);}',
    fragmentShader: 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*pow(max(1.-r,0.),1.6)*2.4,1.);}' });
  constructor(lamps: Lamp[]) { const g = new THREE.BufferGeometry(), L = lamps.filter(l => l.i > 0); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(l => [l.x, l.z, -l.y]), 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(L.flatMap(l => l.c.map(c => c * Math.min(1, l.i))), 3)); this.points = new THREE.Points(g, this.m); this.points.renderOrder = 1001; this.points.frustumCulled = false; }
  update(px: number) { this.points.visible = U.uNight.value > .02; this.m.uniforms.uPx.value = px; }
}
